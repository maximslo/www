/**
 * Redraws the Keepsakes carousel's pictures at the size they're shown, lightly
 * sharpened. The files are 5 to 14 times bigger than that, and a browser
 * shrinking them that far while they tilt and scale leaves them soft, most of
 * all on screens with one pixel per CSS pixel.
 *
 * Done here rather than as more files because the right size depends on the
 * tile and the screen.
 */

// Browsers shrink by halves, then blur the rest of the way. At 1.4 times the
// size of the middle item, neither it nor its neighbours (0.74 of it) lands
// just past a halving, which is where the most detail goes.
const OVERSIZE = 1.4;

const SVG_NS = "http://www.w3.org/2000/svg";

/** Every source pixel averaged into the one it lands on, by its alpha. */
function shrink(source: ImageData, width: number, height: number) {
	const { data, width: sw, height: sh } = source;
	const out = new ImageData(width, height);
	for (let y = 0; y < height; y++) {
		const top = (y * sh) / height;
		const bottom = ((y + 1) * sh) / height;
		for (let x = 0; x < width; x++) {
			const left = (x * sw) / width;
			const right = ((x + 1) * sw) / width;
			let r = 0, g = 0, b = 0, a = 0, area = 0;
			for (let sy = Math.floor(top); sy < Math.min(Math.ceil(bottom), sh); sy++) {
				const h = Math.min(bottom, sy + 1) - Math.max(top, sy);
				for (let sx = Math.floor(left); sx < Math.min(Math.ceil(right), sw); sx++) {
					const part = h * (Math.min(right, sx + 1) - Math.max(left, sx));
					const i = (sy * sw + sx) * 4;
					const weight = part * data[i + 3];
					r += data[i] * weight;
					g += data[i + 1] * weight;
					b += data[i + 2] * weight;
					a += weight;
					area += part;
				}
			}
			const o = (y * width + x) * 4;
			if (a) out.data.set([r / a, g / a, b / a, a / area], o);
		}
	}
	return out;
}

/** An unsharp mask over the pixel next door. */
function sharpen(image: ImageData, amount: number) {
	const { data, width, height } = image;
	const out = new ImageData(width, height);
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const o = (y * width + x) * 4;
			for (let channel = 0; channel < 3; channel++) {
				const here = data[o + channel];
				let blurred = 0;
				for (let dy = -1; dy <= 1; dy++) {
					for (let dx = -1; dx <= 1; dx++) {
						const i = (Math.min(Math.max(y + dy, 0), height - 1) * width + Math.min(Math.max(x + dx, 0), width - 1)) * 4;
						// Nothing to compare with past a cut-out edge.
						blurred += (data[i + 3] < 128 ? here : data[i + channel]) * (2 - Math.abs(dx)) * (2 - Math.abs(dy));
					}
				}
				out.data[o + channel] = here + amount * (here - blurred / 16);
			}
			out.data[o + 3] = data[o + 3];
		}
	}
	return out;
}

/** `scale`: how much smaller than its layout the carousel is drawn. The result redraws, for when that changes. */
export function sharpenItems(page: Document, carousel: HTMLElement, scale: () => number) {
	const view = page.defaultView!;
	type Picture = { url: string; elements: Element[]; width: number; blob?: string };
	const pictures = new Map<string, Picture>();
	for (const element of carousel.querySelectorAll(".item img, .item image")) {
		const url = new URL(element.getAttribute("src") ?? element.getAttribute("href")!, page.baseURI).href;
		const picture = pictures.get(url) ?? { url, elements: [], width: 0 };
		picture.elements.push(element);
		pictures.set(url, picture);
	}

	/** How wide the whole picture is drawn, in CSS pixels, in the middle of the carousel. */
	const drawnWidth = (element: Element, ratio: number) => {
		if (element.namespaceURI !== SVG_NS) {
			const style = view.getComputedStyle(element);
			return (element as HTMLElement).clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
		}
		// Drawn to cover its box (`slice`), in the SVG's own units.
		const svg = (element as SVGImageElement).ownerSVGElement!;
		const unit = parseFloat(view.getComputedStyle(svg).width) / svg.viewBox.baseVal.width;
		const box = (element as SVGImageElement).getBBox();
		return Math.max(box.width, box.height * ratio) * unit;
	};

	const redraw = async (picture: Picture) => {
		const file = new Image();
		file.src = picture.url;
		await file.decode();
		const { naturalWidth, naturalHeight } = file;
		const density = view.devicePixelRatio;
		const width = Math.round(drawnWidth(picture.elements[0], naturalWidth / naturalHeight) * scale() * density * OVERSIZE);
		if (!width || width === picture.width) return;
		picture.width = width;

		let blob: string | undefined;
		if (width < naturalWidth) {
			const canvas = document.createElement("canvas");
			const context = canvas.getContext("2d", { willReadFrequently: true })!;
			canvas.width = naturalWidth;
			canvas.height = naturalHeight;
			context.drawImage(file, 0, 0);
			const small = shrink(context.getImageData(0, 0, naturalWidth, naturalHeight), width, Math.round((width * naturalHeight) / naturalWidth));
			canvas.width = small.width;
			canvas.height = small.height;
			// Denser screens lose less, so need less back.
			context.putImageData(sharpen(small, density < 1.5 ? 1.1 : 0.5), 0, 0);
			const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
			if (!png) return;
			blob = URL.createObjectURL(png);
			const ready = new Image();
			ready.src = blob;
			await ready.decode();
		}
		for (const element of picture.elements) element.setAttribute(element.namespaceURI === SVG_NS ? "href" : "src", blob ?? picture.url);
		const old = picture.blob;
		picture.blob = blob;
		if (old) setTimeout(() => URL.revokeObjectURL(old), 1000);
	};

	let running = Promise.resolve();
	const redrawAll = () => {
		for (const picture of pictures.values()) {
			// One at a time with a breath between, so nothing on the page waits.
			// One that fails just stays as it was.
			running = running.then(() => redraw(picture)).catch(() => {}).then(() => new Promise((resolve) => setTimeout(resolve, 16)));
		}
	};
	redrawAll();

	// Moving to another screen, or the tile changing size with the window.
	let timer = 0;
	view.addEventListener("resize", () => {
		clearTimeout(timer);
		timer = window.setTimeout(redrawAll, 300);
	});

	return redrawAll;
}

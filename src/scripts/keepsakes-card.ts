/**
 * Click something in the Keepsakes mock's carousel and it lifts out and grows
 * in the middle of the tile while everything else in there fades. Click again,
 * or Esc, and it goes back to its place.
 *
 * The mock's own files are big enough for that. Three aren't a file of their
 * own in there but drawn from a few parts, so they have one here, rendered from
 * the mock. The yellow and red card has a better one, rebuilt from a photo of
 * the printed postcard to line up with the mock's card.webp exactly.
 *
 * They're loaded ahead of time and painted on a canvas on the click, before the
 * one in the carousel goes. A new <img> would have to be checked with the
 * server and decoded first, with nothing to see in the meantime. And a view
 * kept in the page unseen isn't safe either: Chrome sometimes leaves what's
 * inside hidden when it's shown and animated at once.
 */

/** By the first picture in the item. */
const LARGE: Record<string, string> = {
	card: "/images/keepsakes-card.webp",
	photobooth: "/images/keepsakes-photobooth.webp",
	"joy-1": "/images/keepsakes-joy.webp",
	wavy: "/images/keepsakes-wavy.webp",
};
const CARD = ".item[data-card]";

// The same motion as the other projects' enlarged view (lab-lightbox.ts).
const DURATION = 680;
const CLOSE_DURATION = DURATION * 0.7;
const EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
// A press that travels further than this is a swipe.
const TAP_PX = 6;

// 72% of a square tile across, or 76% down, with room to breathe around it.
const STYLE = `
	.carousel:not(.drag) ${CARD} { cursor: zoom-in }
	.fades { transition: opacity ${CLOSE_DURATION}ms ease }
	.card-open .fades { opacity: 0; pointer-events: none; transition-duration: 320ms }
	.card-view { position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; cursor: zoom-out; outline: none }
	.card-view div { position: relative; width: min(72vw, 76vh * var(--ratio)); aspect-ratio: var(--ratio) }
	.card-view canvas { position: absolute; inset: 0; width: 100%; height: 100% }
	.card-view canvas + canvas { animation: card-sharpens 200ms }
	@keyframes card-sharpens { from { opacity: 0 } }`;

type Picture = { file: HTMLImageElement; loaded: boolean; load: () => Promise<void> };

/** `only`: just that one of them can be enlarged. */
export function enlargeItems(page: Document, carousel: HTMLElement, fades: Element[], only?: string) {
	const style = page.createElement("style");
	style.textContent = STYLE;
	page.head.append(style);
	const pictures = new Map<string, Picture>();
	for (const item of carousel.querySelectorAll<HTMLElement>(".item")) {
		const image = item.querySelector("img, image")!;
		// Read now: they're swapped for sharper ones (keepsakes-sharpen.ts).
		const url = new URL(image.getAttribute("src") ?? image.getAttribute("href")!, page.baseURI).href;
		const name = url.split("/").pop()!.replace(/\.\w+$/, "");
		if (only && name !== only) continue;
		item.dataset.card = name;
		// The mock holds two of everything.
		if (pictures.has(name)) continue;
		const picture: Picture = {
			file: new Image(),
			loaded: false,
			load: async () => {
				picture.file.src = LARGE[name] ?? url;
				await picture.file.decode();
				picture.loaded = true;
			},
		};
		pictures.set(name, picture);
	}
	fades.forEach((element) => element.classList.add("fades"));

	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const root = page.documentElement;
	let view: HTMLElement | null = null;
	let item: HTMLElement | null = null;
	let closing = false;
	let byKeyboard = false;

	/** Painted at the size it's shown. This waits for the picture's decoding, so it's never blank. */
	const paint = (card: HTMLElement, picture: HTMLImageElement) => {
		const canvas = page.createElement("canvas");
		canvas.width = Math.round(card.offsetWidth * page.defaultView!.devicePixelRatio);
		canvas.height = Math.round((canvas.width * card.offsetHeight) / card.offsetWidth);
		// Kept in ordinary memory: the graphics card's can be lost, on waking for one.
		const context = canvas.getContext("2d", { willReadFrequently: true })!;
		context.imageSmoothingQuality = "high";
		context.drawImage(picture, 0, 0, canvas.width, canvas.height);
		card.append(canvas);
	};
	const loadAll = async () => {
		// One that fails gets another go when it's clicked.
		for (const picture of pictures.values()) await picture.load().catch(() => {});
	};
	// The page itself comes first.
	if (document.readyState === "complete") loadAll();
	else window.addEventListener("load", loadAll, { once: true });

	/**
	 * The enlarged card exactly over the one in the carousel, wearing the same
	 * shadow (the mock's drop-shadow on .item). Enlarged it has none, so the
	 * shadow goes as it grows and is back by the time it lands.
	 */
	const inPlace = (card: HTMLElement, from: HTMLElement): Keyframe => {
		const { a, b } = new DOMMatrix(getComputedStyle(from).transform);
		// Turned or not, a box's bounds share its centre.
		const rect = from.getBoundingClientRect();
		const x = rect.left + rect.width / 2 - root.clientWidth / 2;
		const y = rect.top + rect.height / 2 - root.clientHeight / 2;
		const scale = (Math.hypot(a, b) * from.offsetWidth) / card.offsetWidth;
		const rem = (parseFloat(getComputedStyle(root).fontSize) * card.offsetWidth) / from.offsetWidth;
		return {
			transform: `translate(${x}px, ${y}px) rotate(${Math.atan2(b, a)}rad) scale(${scale})`,
			boxShadow: `0 ${0.36 * rem}px ${1.2 * rem}px rgba(60, 10, 15, 0.36)`,
		};
	};

	/**
	 * The carousel's own sides (the phone's screen, where there is a phone). A
	 * card half out of view is cut off there, so it has to be on the way out
	 * and back too: it's drawn over the phone, not in it.
	 */
	const clipped = (): Keyframe => {
		const { left, right } = carousel.getBoundingClientRect();
		return { clipPath: `inset(0px ${root.clientWidth - right}px 0px ${left}px)` };
	};
	const UNCLIPPED = "inset(0px 0px 0px 0px)";

	const open = (from: HTMLElement) => {
		if (view) return;
		const large = pictures.get(from.dataset.card!)!;
		const shown = from.querySelector("img");
		// Never without something to show: the one in the carousel until the large
		// one gets here, or if it's drawn from parts, nothing happens until then.
		const ready = !!shown?.complete && shown.naturalWidth > 0;
		if (!large.loaded) {
			large.load().then(
				() => {
					if (!ready) open(from);
					else if (item === from && view && !closing) paint(view.firstElementChild as HTMLElement, large.file);
				},
				() => {},
			);
			if (!ready) return;
		}
		item = from;
		view = page.createElement("div");
		view.className = "card-view";
		view.tabIndex = -1;
		view.setAttribute("role", "dialog");
		view.setAttribute("aria-label", shown?.alt ?? from.querySelector("svg")?.getAttribute("aria-label") ?? "");
		const card = page.createElement("div");
		card.style.setProperty("--ratio", String(from.offsetWidth / from.offsetHeight));
		view.append(card);
		page.body.append(view);
		paint(card, large.loaded ? large.file : shown!);
		view.addEventListener("click", close);
		view.focus({ preventScroll: true });

		const timing = { duration: still.matches ? 0 : DURATION, easing: EASING };
		card.animate([inPlace(card, from), { transform: "none", boxShadow: "none" }], timing);
		view.animate([clipped(), { clipPath: UNCLIPPED }], timing);
		// Not visibility: the mock sets that itself as the carousel moves.
		from.style.opacity = "0";
		root.classList.add("card-open");
	};

	const close = () => {
		if (!view || !item || closing) return;
		closing = true;
		const card = view.firstElementChild as HTMLElement;
		// The mock holds two of everything, and may have put the other one here as
		// it came to rest behind the enlarged card.
		if (item.style.visibility === "hidden") {
			const other = [...carousel.querySelectorAll<HTMLElement>(CARD)].find(
				(element) => element.dataset.card === item!.dataset.card && element.style.visibility !== "hidden",
			);
			if (other) {
				item.style.opacity = "";
				item = other;
				item.style.opacity = "0";
			}
		}
		// From wherever it is, should it still be growing.
		const { transform, boxShadow } = getComputedStyle(card);
		const { clipPath } = getComputedStyle(view);
		for (const element of [view, card]) element.getAnimations().forEach((animation) => animation.cancel());
		root.classList.remove("card-open");
		const timing: KeyframeAnimationOptions = { duration: still.matches ? 0 : CLOSE_DURATION, easing: EASING, fill: "forwards" };
		// Quicker than the card, so it slips in behind the phone's edge instead of
		// sliding over it on the last stretch.
		view.animate([{ clipPath: clipPath === "none" ? UNCLIPPED : clipPath }, clipped()], { ...timing, duration: Number(timing.duration) / 2 });
		const shrink = card.animate([{ transform, boxShadow }, inPlace(card, item)], timing);
		shrink.finished.finally(() => {
			item!.style.opacity = "";
			view!.remove();
			view = item = null;
			closing = false;
			if (byKeyboard) carousel.focus({ preventScroll: true });
		});
	};

	// Presses rather than clicks: the mock captures the pointer to follow a
	// swipe, so a click only ever lands on the carousel as a whole.
	let press: { id: number; x: number; y: number; card: HTMLElement } | null = null;
	carousel.addEventListener("pointerdown", (event) => {
		const card = (event.target as Element).closest<HTMLElement>(CARD);
		press = card && event.isPrimary && !event.button ? { id: event.pointerId, x: event.clientX, y: event.clientY, card } : null;
	});
	carousel.addEventListener("pointermove", (event) => {
		if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > TAP_PX) press = null;
	});
	carousel.addEventListener("pointercancel", () => (press = null));
	carousel.addEventListener("pointerup", (event) => {
		if (press?.id !== event.pointerId) return;
		const { card } = press;
		press = null;
		byKeyboard = false;
		// After the click that follows, which would land on the enlarged card.
		setTimeout(() => open(card));
	});

	page.addEventListener("keydown", (event) => {
		if (view) {
			if (["Escape", "Enter", " "].includes(event.key)) {
				event.preventDefault();
				close();
			}
			return;
		}
		if (event.target !== carousel || (event.key !== "Enter" && event.key !== " ")) return;
		// Whichever is in the middle, if it's one of them.
		const middle = root.clientWidth / 2;
		const card = [...carousel.querySelectorAll<HTMLElement>(CARD)].find((element) => {
			const rect = element.getBoundingClientRect();
			return rect.left < middle && rect.right > middle && getComputedStyle(element).visibility !== "hidden";
		});
		if (!card) return;
		event.preventDefault();
		byKeyboard = true;
		open(card);
	});
}

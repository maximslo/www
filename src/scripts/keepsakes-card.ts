/**
 * Click something in the Keepsakes mock's carousel and it lifts out and grows
 * in the middle of the tile while everything else in there fades. Click again,
 * or Esc, and it goes back to its place. With `above`, there's a back arrow or
 * a Customize button above it, and Apple's own Buy with Apple Pay button under
 * it. Neither Customize nor Buy does anything yet.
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

// 72% of a square tile across, or less if that makes it too tall. Just above the
// middle of the tile, midway between Customize and the button from 80% down, or
// as much higher as it takes to clear that one.
const STYLE = `
	.carousel:not(.drag) ${CARD} { cursor: zoom-in }
	.fades { transition: opacity ${CLOSE_DURATION}ms ease }
	.card-open .fades { opacity: 0; pointer-events: none; transition-duration: 320ms }
	.card-view { position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; cursor: zoom-out; outline: none }
	.card-view div { --width: min(72vw, 56vh * var(--ratio)); position: relative; top: min(-1.1vh, 24vh - var(--width) / var(--ratio) / 2); width: var(--width); aspect-ratio: var(--ratio) }
	.card-view button { position: absolute; margin: 0; padding: 0; border: 0; color: #000; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent }
	.card-view button::after { content: ""; position: absolute; inset: -5px }
	.card-view button:focus-visible { outline: 2px solid #000; outline-offset: 3px }
	.card-view.customizes div { --width: min(72vw, 50vh * var(--ratio)) }
	/* Both like the mock's own Customize button, at the size it has in the tile (.915). */
	.card-view .back, .card-view .customize { border: .0915rem solid rgba(70, 35, 40, .36); border-radius: 9rem; background: #fcd7d7; height: 3.294rem }
	.card-view .customize:active { filter: brightness(.96) }
	.card-view .back { left: 3.125rem; top: 9.97vh; width: 3.294rem; background: none }
	.card-view .back:active { background: rgb(70 35 40 / .08) }
	.card-view .back::after { inset: -8px; border-radius: 50% }
	.card-view .back svg { display: block; width: 100%; height: 100%; fill: none; stroke: currentColor; stroke-width: 4.6; stroke-linecap: round; stroke-linejoin: round }
	.card-view .customize { left: calc(50% - 6.13rem); top: 9vh; width: 12.26rem; display: flex; align-items: center; justify-content: center; gap: .732rem; font: 600 1.256rem Geist, system-ui, sans-serif }
	.card-view .customize svg { width: 1.83rem !important }
	.card-view .buy { position: absolute; left: 22.5vw; top: 80.4vh; width: 55vw; height: 10.6vh; cursor: pointer }
	.card-view apple-pay-button { display: block; --apple-pay-button-width: 55vw; --apple-pay-button-height: 10.6vh; --apple-pay-button-border-radius: 99px; --apple-pay-button-padding: 0px; --apple-pay-button-box-sizing: border-box }
	.card-view button.buy { display: flex; align-items: center; justify-content: center; border-radius: 99px; background: #fff; font: 500 5.3vw/1 -apple-system, "SF Pro Display", "SF Pro", Geist, system-ui, sans-serif; letter-spacing: -.01em; white-space: pre }
	.card-view .buy svg { width: .86em; height: 1.05em; margin: -.14em .06em 0 0; fill: currentColor }
	.card-view button.buy:active { background: #f1eeee }
	.card-view canvas { position: absolute; inset: 0; width: 100%; height: 100% }
	.card-view canvas + canvas { animation: card-sharpens 200ms }
	@keyframes card-sharpens { from { opacity: 0 } }`;

// Apple's button, for any site to use. Loaded in the mock's page, where
// it's shown.
const APPLE_PAY = "https://applepay.cdn-apple.com/jsapi/1.latest/apple-pay-sdk.js";
const APPLE_BUTTON = `<apple-pay-button class="buy" buttonstyle="white" type="buy" locale="en-US"></apple-pay-button>`;
const BACK = `
	<button type="button" class="back" aria-label="Back"><svg viewBox="0 0 107 107" aria-hidden="true"><path d="M61 34 41 53.5 61 73"/></svg></button>`;
// Until Apple's gets here, or if it doesn't.
const DRAWN_BUTTON = `
	<button type="button" class="buy" aria-label="Buy with Apple Pay">Buy with <svg viewBox="0 0 24 24" preserveAspectRatio="xMidYMid meet" aria-hidden="true"><path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701"/></svg>Pay</button>`;

type Picture = { file: HTMLImageElement; loaded: boolean; load: () => Promise<void> };

/** `only`: just that one of them can be enlarged. `above`: what's over the item, with a buy button under it. */
export function enlargeItems(page: Document, carousel: HTMLElement, fades: Element[], { only, above }: { only?: string; above?: "back" | "customize" }) {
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
		if (above) {
			const script = page.createElement("script");
			script.src = APPLE_PAY;
			script.crossOrigin = "anonymous";
			script.async = true;
			page.head.append(script);
		}
		// One that fails gets another go when it's clicked.
		for (const picture of pictures.values()) await picture.load().catch(() => {});
	};
	// The page itself comes first.
	if (document.readyState === "complete") loadAll();
	else window.addEventListener("load", loadAll, { once: true });

	/**
	 * The enlarged card (not animating) exactly over the one in the carousel, wearing the same
	 * shadow (the mock's drop-shadow on .item). Enlarged it has none, so the
	 * shadow goes as it grows and is back by the time it lands.
	 */
	const inPlace = (card: HTMLElement, from: HTMLElement): Keyframe => {
		const { a, b } = new DOMMatrix(getComputedStyle(from).transform);
		// Turned or not, a box's bounds share its centre.
		const rect = from.getBoundingClientRect();
		const own = card.getBoundingClientRect();
		const x = rect.left + rect.width / 2 - own.left - own.width / 2;
		const y = rect.top + rect.height / 2 - own.top - own.height / 2;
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
		if (above) {
			const apple = !!page.defaultView!.customElements.get("apple-pay-button");
			view.insertAdjacentHTML("beforeend", (above === "back" ? BACK : "") + (apple ? APPLE_BUTTON : DRAWN_BUTTON));
			if (above === "customize") {
				const customize = page.createElement("button");
				customize.type = "button";
				customize.className = "customize";
				// The mock's own icon and word.
				customize.innerHTML = [...page.querySelectorAll(".pill")].find((pill) => pill.textContent?.trim() === "Customize")!.innerHTML;
				view.classList.add("customizes");
				view.firstElementChild!.after(customize);
				customize.addEventListener("click", (event) => event.stopPropagation());
			}
			// Apple's hides itself where there's no Apple Pay. Here it's for show.
			for (const name of ["hidden", "aria-hidden", "disabled"]) view.querySelector(".buy")!.removeAttribute(name);
			// Back goes on to the view, which closes on any click but these.
			view.querySelector(".buy")!.addEventListener("click", (event) => event.stopPropagation());
			if (!still.matches) {
				for (const button of view.querySelectorAll(".back, .customize, .buy")) {
					button.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 180, easing: "ease", fill: "backwards" });
				}
			}
		}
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
		for (const button of view.querySelectorAll(".back, .customize, .buy")) {
			const { opacity } = getComputedStyle(button);
			button.getAnimations().forEach((animation) => animation.cancel());
			button.animate([{ opacity }, { opacity: 0 }], { duration: still.matches ? 0 : 140, easing: "ease", fill: "forwards" });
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
			// A button's own keys.
			if (event.key !== "Escape" && (event.target as Element).closest(".back, .customize, .buy")) return;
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

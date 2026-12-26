/**
 * Click the yellow and red card in the Keepsakes mock's carousel and it lifts
 * out and grows in the middle of the tile while everything else in there fades. Click
 * again, or Esc, and it goes back to its place.
 *
 * Only that card: it's the one there's a high-resolution version of. That was
 * rebuilt from a photo of the printed postcard to line up with the mock's own
 * card.webp exactly, so it can fade in over it once it has loaded.
 */

const LARGE = "/images/keepsakes-card.webp";
// Holds the card's own file: what its <img> shows is redrawn (keepsakes-sharpen.ts).
const CARD = ".item[data-card]";

// The same motion as the other projects' enlarged view (lab-lightbox.ts).
const DURATION = 680;
const CLOSE_DURATION = DURATION * 0.7;
const EASING = "cubic-bezier(0.16, 1, 0.3, 1)";
// A press that travels further than this is a swipe.
const TAP_PX = 6;

// 72% of a square tile, with room to breathe around it.
const STYLE = `
	.carousel:not(.drag) ${CARD} { cursor: zoom-in }
	.fades { transition: opacity ${CLOSE_DURATION}ms ease }
	.card-open .fades { opacity: 0; pointer-events: none; transition-duration: 320ms }
	.card-view { position: fixed; inset: 0; z-index: 10; display: grid; place-items: center; cursor: zoom-out; outline: none }
	.card-view div { position: relative; width: min(72vw, 108vh); aspect-ratio: 3 / 2 }
	.card-view img { position: absolute; inset: 0; width: 100%; height: 100%; -webkit-user-drag: none }
	.card-view img + img { opacity: 0; transition: opacity 200ms }
	.card-view img + img.is-loaded { opacity: 1 }`;

export function enlargeCard(page: Document, carousel: HTMLElement, fades: Element[]) {
	const style = page.createElement("style");
	style.textContent = STYLE;
	page.head.append(style);
	for (const image of carousel.querySelectorAll<HTMLImageElement>('.item img[src$="/card.webp"]')) {
		image.closest<HTMLElement>(".item")!.dataset.card = image.src;
	}
	fades.forEach((element) => element.classList.add("fades"));

	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const root = page.documentElement;
	let view: HTMLElement | null = null;
	let item: HTMLElement | null = null;
	let closing = false;
	let byKeyboard = false;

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
		item = from;
		view = page.createElement("div");
		view.className = "card-view";
		view.tabIndex = -1;
		view.setAttribute("role", "dialog");
		view.setAttribute("aria-label", from.querySelector("img")!.alt);
		const card = page.createElement("div");
		const small = page.createElement("img");
		small.src = from.dataset.card!;
		const large = page.createElement("img");
		large.src = LARGE;
		large.decode().then(
			() => large.classList.add("is-loaded"),
			() => large.remove(),
		);
		card.append(small, large);
		view.append(card);
		page.body.append(view);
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
	carousel.addEventListener("pointerenter", () => (new Image().src = LARGE), { once: true });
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
		// Whichever is in the middle, if that's the card.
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

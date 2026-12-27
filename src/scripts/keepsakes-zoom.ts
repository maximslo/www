/**
 * How the Keepsakes mock sits in its tile, a square. Its phone's screen fills
 * the tile, edge to edge, from just above "Keepsakes" to just under "You
 * Went!". A click on "You Went!" or the chat button on it zooms out to the
 * whole phone on its table; the same again, or a click on the table, or Esc,
 * and it's back. `closeOnly` is just the first, with a smaller
 * carousel and everything else a bit bigger.
 *
 * It's one layout for both, the close one, and the phone is scaled down from
 * there: everything the mock has is sized in rem, and changing that would lay
 * it all out again on every frame.
 */

// The mock's rem zoomed out, 1.42% of the tile, against 100% / 39 close up.
const SCALE = 0.5538;
// `closeOnly`: the carousel's size, so the small items at both ends show whole
// whichever's in the middle, with a bit less between them (the mock's 2.3rem).
// And how much bigger everything else is.
const ITEMS = 0.84;
const GAP = 1.8;
const REST = 1.13;
const DURATION = 850;
const EASING = "cubic-bezier(0.5, 0, 0.1, 1)";

const STYLE = `
	/* Between the mock's own SemiBold and Bold: cut from the variable Geist. */
	@font-face { font-family: Geist; font-weight: 650; src: url(/fonts/geist-650.woff2) format("woff2") }
	.h { font-weight: 650 }
	/* One tone, midway in the mock's gradient. The same as an enlarged
	   item's back button (keepsakes-card.ts). */
	.pill { background: #fcd7d7 }
	html { font-size: calc(100vw / 39) }
	.phone { left: -1rem; top: -44.5rem; bottom: auto; margin: 0; transform-origin: 0 0 }
	/* Or its black edge could show as a hairline around the tile. */
	html:not([data-out], [data-zooming]) .phone { background: #f2a1a1; box-shadow: none }
	/* To the middle, 13% up from the bottom. */
	[data-out] .phone { transform: translate(23.454vw, 78.41vw) scale(${SCALE}) }
	/* The table, sized for the phone zoomed out (the mock's 107 by 108rem). It
	   comes closer too, by less: it's further away. */
	.bg { width: 152vh; height: 153.4vh; bottom: -3.7vh; transform-origin: 50% 72.6%; scale: 1.3 }
	[data-out] .bg { scale: 1 }

	/* Close up, all but the carousel is scaled so its outer edges sit 3.125rem in
	   from the tile's sides: the chat's own 35px inset (its 32px --screen-pad
	   at 1.1) when the tile is its full 439px. Except up and down: the header
	   sits 2.5rem lower, by the carousel, and "You Went!" 1.75rem lower, where
	   the tab bar was. */
	.group { inset: 0; pointer-events: none }
	.group > * { position: absolute }
	.group.above { transform-origin: 50% 48.66rem }
	.group.below { transform-origin: 50% 79.4rem }
	html:not([data-out]) .group.above { transform: translateY(.465rem) scale(.915) }
	html:not([data-out]) .group.below { transform: translateY(1.75rem) scale(.8757) }
	/* 2.42rem lower: midway between "Ship or pick-up" and "You Went!". */
	html:not([data-out]) .carousel { translate: 0 2.42rem }
	/* Without the button above the header, the tab bar (its icons, and my face as
	   the last of them) and the fade to white under it, which would lose that
	   edge on the white page. */
	html:not([data-out]) :is(.add, .fade, .home, .group.below > svg, .group.below > img) { opacity: 0 }
	/* As wide as the screen all the way, whatever its group's scale. */
	html:not([data-out]) .fade { scale: 1.142 1 }

	.went { left: .8rem; top: 68.2rem; width: 37.4rem; height: 7.2rem; padding: 0; border: 0; border-radius: 3.6rem; background: none; pointer-events: auto; cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent }
	.went:active { background: rgb(60 30 80 / .06) }
	.went:focus-visible { outline: 2px solid #000; outline-offset: 2px }
	[data-out] :is(body, .bg) { cursor: zoom-in }

	@media (prefers-reduced-motion: no-preference) {
		[data-zooming] :is(.phone, .group, .carousel, .bg) { transition: transform ${DURATION}ms ${EASING}, translate ${DURATION}ms ${EASING}, scale ${DURATION}ms ${EASING} }
		[data-zooming] :is(.add, .fade, .home, .group.below > svg, .group.below > img) { transition: opacity ${DURATION * 0.6}ms ease, scale ${DURATION}ms ${EASING} }
	}`;

// The header and "You Went!" grow from the tile's side margins, so those stay
// (`grow`, below). The header's 0.8rem higher and "You Went!" 0.27rem lower to
// make room, with the carousel midway again.
const CLOSE_ONLY = `
	.bg { display: none }
	html:not([data-out]) .group.above { transform: translateY(-.335rem) scale(.915) }
	html:not([data-out]) .group.below { transform: translateY(2.02rem) scale(.8757) }
	/* Still as wide as the tile once it's scaled. */
	html:not([data-out]) .carousel { left: ${50 - 50 / ITEMS}%; width: ${100 / ITEMS}%; translate: 0 2.176rem; scale: ${ITEMS} }
	.bar { top: ${71.8 - 3.6 * REST}rem; height: ${7.2 * REST}rem; border-radius: ${3.6 * REST}rem }`;

export function zoomable(page: Document, carousel: HTMLElement, onSettled: () => void, closeOnly: boolean) {
	const root = page.documentElement;
	const style = page.createElement("style");
	style.textContent = STYLE + (closeOnly ? CLOSE_ONLY : "");
	page.head.append(style);

	const parts = [...carousel.parentElement!.children];
	const split = parts.indexOf(carousel);
	const group = (name: string, elements: Element[]) => {
		const box = page.createElement("div");
		box.className = `group ${name}`;
		box.append(...elements);
		return box;
	};
	const above = group("above", parts.slice(0, split));
	const below = group("below", parts.slice(split + 1));
	carousel.before(above);
	carousel.after(below);

	if (closeOnly) {
		const rem = parseFloat(getComputedStyle(root).fontSize);
		/** Bigger, from a point given in the mock's rem. */
		const grow = (element: HTMLElement, x: number, y: number) => {
			element.style.transformOrigin = `${x - element.offsetLeft / rem}rem ${y - element.offsetTop / rem}rem`;
			element.style.scale = String(REST);
		};
		const saying = (box: HTMLElement, words: string) => [...box.children].find((element) => element.textContent?.trim() === words) as HTMLElement;
		for (const words of ["Keepsakes", "New", "Ship or pick-up"]) grow(saying(above, words), 1.6, 48.66);
		grow(saying(above, "Customize"), 37.4, 48.66);
		for (const element of [below.querySelector<HTMLElement>(".tulip")!, saying(below, "You Went!"), saying(below, "Event ended")]) grow(element, 0.8, 71.8);
		grow(below.querySelector<HTMLElement>(".chat")!, 38.2, 71.8);
		// For the mock's own sums: how far a drag moves the carousel.
		root.dataset.zoom = String(ITEMS);
		root.dataset.gap = String(GAP);
		// How far out items are drawn.
		root.dataset.reach = String(1 / ITEMS);
		(page.defaultView as Window & { draw?: () => void }).draw?.();
		return { isOut: () => false, scale: () => ITEMS };
	}

	const went = page.createElement("button");
	went.type = "button";
	went.className = "went";
	below.append(went);

	const isOut = () => root.hasAttribute("data-out");
	const label = () => went.setAttribute("aria-label", isOut() ? "You went! Back to the keepsakes" : "You went! Show the whole phone");
	label();

	let timer = 0;
	const toggle = () => {
		root.toggleAttribute("data-zooming", true);
		// The transitions have to be there before what they're for.
		void root.offsetWidth;
		root.toggleAttribute("data-out");
		if (isOut()) root.dataset.zoom = String(SCALE);
		else delete root.dataset.zoom;
		label();
		clearTimeout(timer);
		timer = window.setTimeout(() => {
			root.removeAttribute("data-zooming");
			onSettled();
		}, DURATION + 50);
	};
	went.addEventListener("click", toggle);
	page.addEventListener("click", (event) => {
		if (isOut() && !(event.target as Element).closest(".phone, .card-view")) toggle();
	});
	page.addEventListener("keydown", (event) => {
		if (event.key === "Escape" && isOut() && !page.querySelector(".card-view")) toggle();
	});

	return { isOut, scale: () => (isOut() ? SCALE : 1) };
}

/**
 * An up-and-down wheel or swipe moves the home page's row sideways, 1:1, as on
 * by.jero.zone. Sideways swipes already scroll it natively.
 *
 * With the cursor over the chat, the row holds still: sideways swipes do
 * nothing, and up and down belongs to the thread, even at its ends. Only while
 * the thread is too short to scroll does up and down move the row from there.
 *
 * Whichever of them a gesture starts on keeps it until it ends, so the chat
 * sliding under the cursor mid-swipe doesn't stop the row.
 */

import { enlargeItems } from "./keepsakes-card";
import { sharpenItems } from "./keepsakes-sharpen";

// A pause this long between wheel events means a new gesture.
const GESTURE_GAP_MS = 150;
const LINE_PX = 16;

// Phones, and windows as narrow: the chat and the projects are two screens that
// snap, so a wheel goes from one to the other instead of moving by degrees.
const twoScreens = window.matchMedia("(width <= 768px)");

const stage = document.querySelector<HTMLElement>("[data-phone-stage]");

if (stage) {
	let lastWheel = 0;
	let innerHasIt = false;

	const chat = stage.querySelector<HTMLElement>(".phone");
	let overChat = false;
	let holdTimer = 0;

	// Holding is the stage not being scrollable by hand (PhoneFrame's
	// [data-hold]) rather than cancelling events: a swipe up the thread always
	// drifts a little sideways, and cancelling that would cancel the scroll.
	// Scripts can still scroll it.
	const updateHold = () => {
		clearTimeout(holdTimer);
		const rest = lastWheel ? GESTURE_GAP_MS - (performance.now() - lastWheel) : 0;
		if (rest > 0) holdTimer = window.setTimeout(updateHold, rest + 1);
		else stage.toggleAttribute("data-hold", overChat && !twoScreens.matches);
	};
	// Mouse and trackpad only: a finger on a tablet can still swipe the row.
	const track = (over: boolean) => (event: PointerEvent) => {
		overChat = over && event.pointerType === "mouse";
		updateHold();
	};
	chat?.addEventListener("pointerenter", track(true));
	chat?.addEventListener("pointerleave", track(false));

	const innerCanScroll = (target: EventTarget | null, deltaY: number) => {
		if (!twoScreens.matches) {
			const thread = chat?.contains(target as Node) ? chat.querySelector<HTMLElement>("[data-ask-log]") : null;
			return !!thread && thread.scrollHeight - thread.clientHeight > 1;
		}
		// The chat thread or the stack of projects.
		const inner = (target as Element | null)?.closest?.<HTMLElement>("[data-ask-log], .lab-row");
		if (!inner) return false;
		const max = inner.scrollHeight - inner.clientHeight;
		return deltaY < 0 ? inner.scrollTop > 1 : inner.scrollTop < max - 1;
	};

	stage.addEventListener(
		"wheel",
		(event) => {
			// A project is open over the page: the row holds still behind it, so
			// the project shrinks back to where it came from.
			if (document.documentElement.classList.contains("is-lightbox-open")) {
				event.preventDefault();
				return;
			}

			const newGesture = event.timeStamp - lastWheel > GESTURE_GAP_MS;
			lastWheel = event.timeStamp;
			if (newGesture) {
				innerHasIt = innerCanScroll(event.target, event.deltaY);
				// The pointer events above normally got there first; this is
				// for a page that loaded with the cursor already on the chat.
				if (!twoScreens.matches) stage.toggleAttribute("data-hold", !!chat?.contains(event.target as Node));
			}

			// Taken already (the suggestions scroll sideways too), a pinch zoom,
			// or a sideways swipe the browser handles.
			if (event.defaultPrevented || event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
			if (innerHasIt || stage.scrollWidth <= stage.clientWidth) return;

			event.preventDefault();
			if (twoScreens.matches) {
				if (newGesture) stage.scrollTo({ left: event.deltaY > 0 ? stage.scrollWidth : 0, behavior: "smooth" });
				return;
			}
			const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? stage.clientWidth : 1;
			stage.scrollLeft += event.deltaY * unit;
		},
		{ passive: false },
	);

	// How the Keepsakes mock sits in its tile (`framing` in lab-tiles.json).
	// "customize" is "screen" with a Customize button over an enlarged item
	// instead of a back arrow.
	// Everything in it is sized in rem.
	const FRAMING: Record<string, string> = {
		// Zoomed out a little from the mock's own framing (1.674vh, 9.5vh), for
		// more room around the phone.
		phone: `
			html { font-size: min(1.42vh, 1.9vw) }
			.phone { bottom: 13vh }`,
		// No phone: its 39rem wide screen is the tile, edge to edge, from just
		// above "Keepsakes" to just under "You Went!", without the tab bar. The fade to white at the
		// bottom goes too, or that edge would be lost on the white page.
		screen: `
			/* Between the mock's own SemiBold and Bold: cut from the variable Geist. */
			@font-face { font-family: Geist; font-weight: 650; src: url(/fonts/geist-650.woff2) format("woff2") }
			.h { font-weight: 650 }
			/* One tone, midway in the mock's gradient. The same as over an enlarged
			   item (keepsakes-card.ts). */
			.pill { background: #fcd7d7 }
			html { font-size: calc(100vw / 39) }
			body { background: #fbe3e4 }
			.bg, .btn, .add, .fade, .home { display: none }
			.phone { left: -1rem; top: -44.5rem; bottom: auto; margin: 0; border-radius: 0; background: none; box-shadow: none }
			.screen { border-radius: 0 }
			/* All but the carousel, scaled so its outer edges sit 3.125rem in
			   from the tile's sides: the chat's own 35px inset
			   (its 32px --screen-pad at 1.1) when the tile is its full 439px.
			   Except up and down: the header sits 2.5rem lower, by the carousel,
			   and "You Went!" 1.75rem lower, where the tab bar was. */
			.group { inset: 0; pointer-events: none }
			.group > * { position: absolute }
			.group.above { transform: translateY(.465rem) scale(.915); transform-origin: 50% 48.66rem }
			.group.below { transform: translateY(1.75rem) scale(.8757); transform-origin: 50% 79.4rem }
			/* 2.42rem lower: midway between "Ship or pick-up" and "You Went!". */
			.carousel { top: 54.22rem }
			/* The tab bar: its icons, and my face as the last of them. */
			.group.below > svg, .group.below > img { display: none }`,
	};

	// A live page in a tile (the Keepsakes mock) gets its own wheel events, which
	// never reach the stage. Its carousel takes sideways swipes that start on it;
	// everything else moves the row, as over any other project. That includes up
	// and down over the carousel: it never ends, so the row would be stuck there.
	const share = (frame: HTMLIFrameElement) => {
		const page = frame.contentDocument;
		const carousel = page?.querySelector<HTMLElement>(".carousel");
		if (!page || !carousel || frame.dataset.shared === page.URL) return;
		frame.dataset.shared = page.URL;
		// Chrome hands a frame's animations a time that lags its own
		// performance.now(), by up to a second depending on when it loaded. The
		// mock measures one against the other, so after a drag the carousel froze
		// for that long before gliding on.
		const view = page.defaultView!;
		const nextFrame = view.requestAnimationFrame.bind(view);
		view.requestAnimationFrame = (callback) => nextFrame(() => callback(view.performance.now()));

		// The mock keeps every touch that starts on the carousel. In the stack on
		// phones, up and down has to scroll the projects.
		const framing = frame.dataset.framing === "customize" ? "screen" : frame.dataset.framing;
		const style = page.createElement("style");
		style.textContent = `.carousel { touch-action: pan-y pinch-zoom !important } ${FRAMING[framing ?? ""] ?? FRAMING.phone}`;
		page.head.append(style);
		if (framing === "screen") {
			const parts = [...carousel.parentElement!.children];
			const split = parts.indexOf(carousel);
			const group = (name: string, elements: Element[]) => {
				const box = page.createElement("div");
				box.className = `group ${name}`;
				box.append(...elements);
				return box;
			};
			carousel.before(group("above", parts.slice(0, split)));
			carousel.after(group("below", parts.slice(split + 1)));
		}
		// What's left behind the item is the tile's own background: pink, or the
		// table the phone is on.
		if (framing === "screen") {
			const above = frame.dataset.framing === "customize" ? "customize" : "back";
			enlargeItems(page, carousel, [...page.querySelectorAll(".group, .carousel")], { above });
		} else enlargeItems(page, carousel, [...page.querySelectorAll(".phone")], { only: "card" });
		sharpenItems(page, carousel);

		let carouselHasIt = false;
		page.addEventListener(
			"wheel",
			(event) => {
				if (event.ctrlKey) return;
				const vertical = Math.abs(event.deltaY) > Math.abs(event.deltaX);
				// The page's clock, not the event's: a frame's starts at its own load.
				const now = performance.now();
				if (now - lastWheel > GESTURE_GAP_MS) carouselHasIt = !vertical && carousel.contains(event.target as Node);
				lastWheel = now;
				// Should the tile slide out from under the cursor mid-gesture: on
				// phones the stack keeps it, elsewhere the row does.
				innerHasIt = twoScreens.matches;
				if (carouselHasIt && !vertical) return;

				// Not for the mock's own handler.
				event.stopImmediatePropagation();
				if (carouselHasIt) event.preventDefault();
				// Sideways scrolls the row by itself. Up and down is done here on
				// phones too: Safari stopped passing it on to the stack once the
				// carousel had been swiped.
				else if (vertical) {
					event.preventDefault();
					const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1);
					if (twoScreens.matches) frame.closest(".lab-row")!.scrollTop += delta;
					else stage.scrollLeft += delta;
				}
			},
			{ capture: true, passive: false },
		);
	};
	stage.querySelectorAll<HTMLIFrameElement>("[data-lab-embed]").forEach((frame) => {
		frame.addEventListener("load", () => share(frame));
		share(frame);
	});

	// My name sits over the row, not in it, so nothing scrolls natively there:
	// wheels and swipes either way are passed on.
	document.querySelector<HTMLElement>("[data-row-wheel]")?.addEventListener(
		"wheel",
		(event) => {
			if (event.ctrlKey) return;
			event.preventDefault();
			const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
			stage.scrollLeft += delta * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_PX : 1);
		},
		{ passive: false },
	);

	const projects = document.getElementById("projects");
	const goToProjects = (behavior: ScrollBehavior) => {
		if (!projects) return;
		const left = stage.scrollLeft + projects.getBoundingClientRect().left - stage.getBoundingClientRect().left;
		stage.scrollTo({ left, behavior });
	};

	// The link the chat sends when someone asks for my portfolio (AskMe).
	document.addEventListener("click", (event) => {
		if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		if (!(event.target as Element | null)?.closest?.('a[href="/#projects"]')) return;
		event.preventDefault();
		goToProjects(window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
	});

	// Old /portfolio links land on /#projects. Safari doesn't follow the hash
	// sideways by itself.
	if (location.hash === "#projects") goToProjects("auto");
}

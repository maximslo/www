/**
 * An up-and-down wheel or swipe moves the home page's row sideways, 1:1, as on
 * by.jero.zone. Sideways swipes already scroll it natively.
 *
 * The chat thread scrolls up and down itself, so whichever of the two a gesture
 * starts on keeps it until it ends: the thread if it has room to go that way,
 * otherwise the row. Without that, reaching the end of the thread mid-swipe
 * would send the whole page sliding off.
 */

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

	const innerCanScroll = (target: EventTarget | null, deltaY: number) => {
		// The chat thread, or on phones the stack of projects.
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
			if (newGesture) innerHasIt = innerCanScroll(event.target, event.deltaY);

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

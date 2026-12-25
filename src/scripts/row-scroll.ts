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

/**
 * iOS 26's segmented control: at rest the selection is flat, and while it's
 * touched or moving it lifts into a clear glass lens that bends the options
 * under it. Tap an option, or drag the lens.
 *
 * A page can't bend what's live on it (Safari), so the lens is a small canvas
 * over the switch, drawing its own copy of the picture and the words. With
 * `rest` the selection is glass when it's lying still too, just not lifted.
 *
 * All lengths are in the tile's units, 880 across. The styles get `--at` (where
 * the selection is, in options) and `--lift` (0 flat, 1 glass) on the list.
 */
type Options = {
	/** The options' container, and the options. */
	list: HTMLElement;
	tabs: HTMLElement[];
	/** The whole tile, and what's behind the switch, filling it. */
	tile: HTMLElement;
	scene: HTMLImageElement | HTMLCanvasElement;
	/** Where the canvas goes; `--u` is known there. */
	host: HTMLElement;
	/** The selection's margin in the list, and the track's outside it. */
	inset: number;
	outset: number;
	first: number;
	/** Glass even at rest. */
	rest?: boolean;
	/** How far its edges reach for the colours they bend, sideways and up. */
	pull?: [number, number];
	/** An option was chosen. */
	pick: (index: number) => void;
};

// Room round the track for the lens's overhang and its shadow.
const ROOM = 40;
// And round that, for the colours the edges reach.
const REACH = 90;
// How much the lens outgrows the track, and the option.
const TALLER = 16;
const WIDER = 26;

const VERTEX = "#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.), 0., 1.); }";
const FRAGMENT = `#version 300 es
precision highp float;
const float REACH = ${REACH}.;
uniform sampler2D under, words; uniform vec4 lens; uniform vec2 size, pull; uniform float scale, lift, alpha;
out vec4 result;
// How far outside the capsule p is (negative: inside), and which way is out.
vec3 edge(vec2 p) {
	vec2 v = p - lens.xy; float r = min(lens.z, lens.w);
	vec2 q = v - clamp(v, r - lens.zw, lens.zw - r);
	float l = length(q);
	return vec3(l - r, l > 1e-4 ? q / l : vec2(0.));
}
vec3 bent(vec2 p) {
	vec3 e = edge(p);
	float t = clamp(-e.x / (lens.w * .62), 0., 1.), bend = 1. - sqrt(1. - (1. - t) * (1. - t) + 1e-6);
	vec2 from = lens.xy + (p - lens.xy) / mix(1., 1.1, lift);
	vec2 far = e.yz * pull * bend;
	// The words far less, least of all up and down, so they never reach the
	// long edges, nor any edge at rest.
	vec2 near = e.yz * vec2(mix(24., 58., lift), 20.) * min(lens.w / 46., 1.) * bend;
	vec3 c;
	for (int i = 0; i < 3; i++) {
		float split = .84 + .16 * float(i);
		c[i] = texture(under, (from - far * split + REACH) / (size + 2. * REACH))[i];
	}
	// Richer where it bends, as the card's edges are.
	c = clamp(mix(vec3(dot(c, vec3(.33))), c, 1. + .7 * bend), 0., 1.);
	for (int i = 0; i < 3; i++) {
		float split = .84 + .16 * float(i);
		vec4 word = texture(words, (from - near * split) / size);
		c[i] = c[i] * (1. - word.a) + word[i];
	}
	return c;
}
void main() {
	vec2 p = vec2(gl_FragCoord.x, size.y * scale - gl_FragCoord.y) / scale;
	vec3 e = edge(p); float d = e.x;
	float inside = clamp(.5 - d * scale, 0., 1.);
	float shade = .1 * lift * exp(-pow(max(edge(p - vec2(0., 7.)).x, 0.) / 11., 1.4));
	shade = max(shade, .16 * lift * exp(-pow(d / 1.4, 2.)));
	vec3 c = vec3(0.);
	if (inside > 0.) {
		float s = .25 / scale;
		c = (bent(p + vec2(s, 2. * s) * .5) + bent(p + vec2(-2. * s, s) * .5) + bent(p + vec2(2. * s, -s) * .5) + bent(p + vec2(-s, -2. * s) * .5)) / 4.;
		// Lit from the top left, and through to the bottom right. No line all
		// round: it's the light that shows the edge, and where there's none
		// it's a touch darker.
		float lit = dot(e.yz, vec2(-.6, -.8)), side = abs(lit);
		float rim = exp(-pow((-d - 1.2) / 1.1, 2.)) * (.2 + .65 * pow(side, 3.));
		float glow = exp(min(d, 0.) / 6.) * (lit > 0. ? .42 : .26) * side * side;
		c *= 1. - .05 * exp(min(d, 0.) / 5.) * (1. - side);
		c = mix(c, vec3(1.), clamp(rim + glow + .05 * lift, 0., 1.));
	}
	float a = inside + (1. - inside) * shade;
	result = vec4(c * inside + vec3(.06, .08, .14) * shade * (1. - inside), a) * alpha;
}`;

export function glassSwitch({ list, tabs, tile, scene, host, inset, outset, first, rest = false, pull = [58, 20], pick }: Options) {
	const still = window.matchMedia("(prefers-reduced-motion: reduce)");
	const canvas = document.createElement("canvas");
	canvas.setAttribute("aria-hidden", "true");
	canvas.style.cssText = "position: absolute; pointer-events: none; visibility: hidden";
	host.append(canvas);

	let gl: WebGL2RenderingContext | null = null;
	let uniforms: Record<string, WebGLUniformLocation | null> = {};
	const picture = document.createElement("canvas");
	let selected = first, behind = "";
	list.style.setProperty("--at", String(first));
	list.style.setProperty("--lift", "0");

	const start = () => {
		if (gl) return;
		gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
		if (!gl) return;
		const program = gl.createProgram()!;
		for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
			const part = gl.createShader(type)!;
			gl.shaderSource(part, source);
			gl.compileShader(part);
			gl.attachShader(program, part);
		}
		gl.linkProgram(program);
		if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
			gl = null;
			return;
		}
		gl.useProgram(program);
		uniforms = Object.fromEntries(["under", "words", "lens", "size", "pull", "scale", "lift", "alpha"].map((name) => [name, gl!.getUniformLocation(program, name)]));
		gl.uniform2f(uniforms.pull, ...pull);
		gl.uniform1i(uniforms.under, 0);
		gl.uniform1i(uniforms.words, 1);
		gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
		for (const slot of [gl.TEXTURE0, gl.TEXTURE1]) {
			gl.activeTexture(slot);
			gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
			for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
		}
		behind = "";
	};
	// The browser may take the drawing away; without it the switch stays flat.
	canvas.addEventListener("webglcontextlost", (event) => {
		event.preventDefault();
		gl = null;
		land();
	});
	canvas.addEventListener("webglcontextrestored", () => {
		start();
		if (!moving) land();
	});

	/* Where everything is, and a copy of it for the lens to bend. */
	let unit = 1, wide = 0, tall = 0, option = 0, height = 0;
	const middle = (index: number) => ROOM + outset + inset + option * (index + 0.5);
	const measure = () => {
		const frame = tile.getBoundingClientRect(), box = list.getBoundingClientRect(), about = host.getBoundingClientRect();
		unit = frame.width / 880;
		const width = box.width / unit;
		height = box.height / unit;
		option = (width - 2 * inset) / tabs.length;
		wide = width + 2 * (outset + ROOM);
		tall = height + 2 * (outset + ROOM);
		const left = box.left - (outset + ROOM) * unit, top = box.top - (outset + ROOM) * unit;
		const place = { left: (left - about.left) / unit, top: (top - about.top) / unit, width: wide, height: tall };
		for (const [side, value] of Object.entries(place)) canvas.style.setProperty(side, `calc(${value.toFixed(2)} * var(--u))`);
		return { frame, left, top };
	};
	const copy = () => {
		const ready = scene instanceof HTMLImageElement ? scene.complete && scene.naturalWidth : scene.width;
		if (!gl || !ready) return false;
		const { frame, left, top } = measure();
		const sharp = Math.min(devicePixelRatio, 3);
		canvas.width = Math.round(wide * unit * sharp);
		canvas.height = Math.round(tall * unit * sharp);
		const pen = picture.getContext("2d")!;
		const area = (room: number, fine: number) => {
			picture.width = Math.round((wide + 2 * room) * unit * fine);
			picture.height = Math.round((tall + 2 * room) * unit * fine);
			pen.setTransform(fine, 0, 0, fine, (room * unit - left) * fine, (room * unit - top) * fine);
		};
		// A picture doesn't change, so it's only copied again at another size.
		const size = `${canvas.width} ${canvas.height}`;
		if (behind !== size || scene instanceof HTMLCanvasElement) {
			behind = size;
			area(REACH, sharp);
			const [w, h] = scene instanceof HTMLImageElement ? [scene.naturalWidth, scene.naturalHeight] : [scene.width, scene.height];
			const cover = Math.max(frame.width / w, frame.height / h);
			pen.drawImage(scene, frame.left + (frame.width - w * cover) / 2, frame.top + (frame.height - h * cover) / 2, w * cover, h * cover);
			gl.activeTexture(gl.TEXTURE0);
			gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
		}
		// The lens enlarges the words, so there's some to spare.
		area(0, sharp * 1.5);
		for (const tab of tabs) {
			const style = getComputedStyle(tab), words = tab.textContent!.trim();
			const range = document.createRange();
			range.selectNodeContents(tab);
			const box = range.getBoundingClientRect();
			pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
			pen.fillStyle = style.color;
			const base = box.top + pen.measureText(words).fontBoundingBoxAscent;
			// Letter by letter: not every Safari spaces letters on a canvas.
			const space = parseFloat(style.letterSpacing) || 0;
			[...words].forEach((letter, i) => pen.fillText(letter, box.left + pen.measureText(words.slice(0, i + 1)).width - pen.measureText(letter).width + i * space, base));
		}
		gl.activeTexture(gl.TEXTURE1);
		gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
		gl.viewport(0, 0, canvas.width, canvas.height);
		gl.uniform2f(uniforms.size, wide, tall);
		gl.uniform1f(uniforms.scale, canvas.width / wide);
		return true;
	};

	/* Two springs: where the lens is, and how far it's lifted. */
	const at = { x: 0, speed: 0, to: 0 };
	const up = { x: 0, speed: 0, to: 0 };
	let held = false, moving = 0, last = 0;
	const spring = (s: typeof at, stiff: number, damp: number, time: number) => {
		s.speed += ((s.to - s.x) * stiff - s.speed * damp) * time;
		s.x += s.speed * time;
	};
	const land = () => {
		cancelAnimationFrame(moving);
		moving = 0;
		held = false;
		up.x = up.speed = up.to = at.speed = 0;
		list.style.setProperty("--at", String(selected));
		const glass = rest && copy();
		if (glass) {
			at.x = at.to = middle(selected);
			paint();
		}
		// Not "visible": the whole box may be hidden (ElectionVersions.astro).
		canvas.style.visibility = glass ? "inherit" : "hidden";
		if (!glass) list.style.setProperty("--lift", "0");
		// Settle there before the styles' own transitions come back.
		void list.offsetWidth;
		delete list.dataset.lifted;
	};
	const paint = () => {
		if (!gl) return;
		const lift = Math.max(up.x, 0), shown = rest ? 1 : Math.min(lift / 0.3, 1);
		// Speed draws it out, and thinner, like a drop.
		const drawn = Math.min(Math.abs(at.speed) / 90, 26) * Math.min(lift, 1);
		const flat = height - 2 * inset;
		const w = option + WIDER * lift + drawn;
		const h = flat + (height + 2 * outset + TALLER - flat) * lift - drawn * 0.35;
		list.style.setProperty("--lift", shown.toFixed(3));
		list.style.setProperty("--at", ((at.x - middle(0)) / option).toFixed(4));
		gl.uniform4f(uniforms.lens, at.x, tall / 2, w / 2, h / 2);
		gl.uniform1f(uniforms.lift, Math.min(lift, 1));
		gl.uniform1f(uniforms.alpha, shown);
		gl.drawArrays(gl.TRIANGLES, 0, 3);
	};
	const step = (now: number) => {
		let time = Math.min((now - last) / 1000, 0.05);
		last = now;
		// It comes down once it's nearly there.
		if (!held && Math.abs(at.to - at.x) < option * 0.12) up.to = 0;
		for (; time > 0; time -= 0.004) {
			const slice = Math.min(time, 0.004);
			spring(at, held ? 900 : 330, held ? 52 : 30, slice);
			spring(up, 420, 30, slice);
		}
		if (!held && up.to === 0 && up.x < 0.01 && Math.abs(at.to - at.x) < 0.3 && Math.abs(at.speed) < 8) return land();
		paint();
		moving = requestAnimationFrame(step);
	};
	const rise = () => {
		if (still.matches) return false;
		start();
		if (!copy()) return false;
		up.to = 1;
		if (!moving) {
			at.x = middle(selected);
			list.dataset.lifted = "";
			last = performance.now();
			paint();
			canvas.style.visibility = "inherit";
			moving = requestAnimationFrame(step);
		}
		return true;
	};

	const go = (index: number) => {
		const lifted = rise();
		if (index !== selected) {
			list.dataset.going = index < selected ? "left" : "right";
			selected = index;
			pick(index);
			// The chosen word may have changed weight.
			if (lifted) copy();
		}
		held = false;
		if (lifted) at.to = middle(index);
		else land();
	};

	/* Pressing lifts it, dragging takes it along, letting go drops it. */
	let grip = 0, pointer = -1, released = -1e9;
	const finger = (event: PointerEvent) => (event.clientX - canvas.getBoundingClientRect().left) / unit;
	const nearest = () => Math.min(Math.max(Math.round((at.to - middle(0)) / option), 0), tabs.length - 1);
	list.addEventListener("pointerdown", (event) => {
		if (event.button || pointer >= 0) return;
		measure();
		pointer = event.pointerId;
		list.setPointerCapture(pointer);
		const x = finger(event);
		const pressed = Math.min(Math.max(Math.floor((x - middle(0)) / option + 0.5), 0), tabs.length - 1);
		grip = middle(pressed) - x;
		at.to = middle(pressed);
		held = rise();
	});
	list.addEventListener("pointermove", (event) => {
		if (event.pointerId !== pointer) return;
		const x = finger(event) + grip, low = middle(0), high = middle(tabs.length - 1);
		// Past the ends it gives a little.
		const past = x < low ? x - low : x > high ? x - high : 0;
		at.to = x - past + Math.sign(past) * 12 * (1 - Math.exp(-Math.abs(past) / 90));
	});
	const drop = (event: PointerEvent) => {
		if (event.pointerId !== pointer) return;
		pointer = -1;
		released = event.timeStamp;
		// Cancelled: the page took the gesture for a scroll.
		go(event.type === "pointerup" ? nearest() : selected);
	};
	list.addEventListener("pointerup", drop);
	list.addEventListener("pointercancel", drop);
	// Clicks that come without a pointer: screen readers, Enter, scripts.
	tabs.forEach((tab, index) => tab.addEventListener("click", (event) => {
		if (event.detail === 0 || event.timeStamp - released > 400) go(index);
	}));

	// Ready before it's first touched, but not before it's near.
	new IntersectionObserver((entries, watch) => {
		if (!entries.some((entry) => entry.isIntersecting)) return;
		watch.disconnect();
		setTimeout(async () => {
			if (scene instanceof HTMLImageElement) await scene.decode().catch(() => {});
			start();
			if (rest && !moving) land();
			else if (!moving && copy()) {
				at.x = middle(selected);
				gl!.uniform1f(uniforms.alpha, 0);
				gl!.drawArrays(gl!.TRIANGLES, 0, 3);
			}
		}, 300);
	}, { rootMargin: "200px" }).observe(list);

	// Lying still it's drawn once, so again when what it copied has changed.
	if (rest) {
		let queued = 0;
		const again = () => {
			cancelAnimationFrame(queued);
			queued = requestAnimationFrame(() => gl && !moving && land());
		};
		new ResizeObserver(again).observe(list);
		scene.addEventListener("redrawn", again);
		document.fonts.addEventListener("loadingdone", again);
	}

	return { go };
}

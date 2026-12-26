// Writes every site icon into public/: `node scripts/favicons.mjs`. After
// changing how they look, raise ICON_VERSION in BaseLayout.astro, or browsers
// keep showing the old one.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const BLACK = "#111111";
const WHITE = "#fafafa";

// The classic squircle, |x|^4 + |y|^4 = 1. Rounder than the site's tiles (6.4),
// which look like plain squares at 16px.
const EXPONENT = 4;
const STEPS = 128;
const squircle = (size) => {
	const at = (t) => (size / 2) * (1 + Math.sign(t) * Math.abs(t) ** (2 / EXPONENT));
	const points = Array.from({ length: STEPS }, (_, i) => {
		const angle = (2 * Math.PI * i) / STEPS;
		return `${+at(Math.cos(angle)).toFixed(2)} ${+at(Math.sin(angle)).toFixed(2)}`;
	});
	return `M${points.join("L")}Z`;
};

const png = (size, svg) => sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
const shape = (size) => png(size, `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><path fill="${BLACK}" d="${squircle(size)}"/></svg>`);
// Edge to edge and opaque, for systems that cut the icon to their own shape.
// iOS would fill see-through corners in by itself; Android would shrink it.
const full = (size) => sharp({ create: { width: size, height: size, channels: 3, background: BLACK } }).png({ compressionLevel: 9 }).toBuffer();

const ico = (images) => {
	const header = Buffer.alloc(6 + 16 * images.length);
	header.writeUInt16LE(1, 2);
	header.writeUInt16LE(images.length, 4);
	let offset = header.length;
	images.forEach(({ size, data }, i) => {
		const entry = 6 + 16 * i;
		header.writeUInt8(size, entry);
		header.writeUInt8(size, entry + 1);
		header.writeUInt16LE(1, entry + 4);
		header.writeUInt16LE(32, entry + 6);
		header.writeUInt32LE(data.length, entry + 8);
		header.writeUInt32LE(offset, entry + 12);
		offset += data.length;
	});
	return Buffer.concat([header, ...images.map(({ data }) => data)]);
};

const files = {
	// Tabs in current browsers. White where the browser is dark, or it vanishes.
	"favicon.svg": `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
	<style>
		path { fill: ${BLACK}; }
		@media (prefers-color-scheme: dark) {
			path { fill: ${WHITE}; }
		}
	</style>
	<path d="${squircle(32)}" />
</svg>
`,
	// Older Safari, search engines and apps that only ever ask for /favicon.ico.
	"favicon.ico": ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await shape(size) })))),
	// iPhone and iPad home screens, Safari's favourites, link previews in apps.
	"apple-touch-icon.png": await full(180),
	// Android, through site.webmanifest.
	"icon-192.png": await shape(192),
	"icon-512.png": await shape(512),
	"icon-maskable-512.png": await full(512),
};

for (const [name, data] of Object.entries(files)) {
	await writeFile(new URL(`../public/${name}`, import.meta.url), data);
	console.log(name, `${Buffer.byteLength(data)} bytes`);
}

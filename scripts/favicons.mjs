// Writes every site icon into public/: `node scripts/favicons.mjs`. After
// changing how they look, raise ICON_VERSION in BaseLayout.astro and the ?v= in
// site.webmanifest, or browsers keep showing the old ones.
import { writeFile } from "node:fs/promises";
import sharp from "sharp";

const BLACK = "#000000";
const WHITE = "#fafafa";

// One curve per corner, each running from the middle of one side to the middle
// of the next, so no part of a side is straight. HANDLE is how far along the
// half side its control points reach: 0.82 traces the picture I picked. The
// site's tiles are boxier, and look like rounded rectangles this small.
const HANDLE = 0.82;
// How much of a tab icon it fills, the rest being empty: 20 of 32 pixels, which
// is whole pixels at 16 and 48 too.
const TAB_FILL = 20 / 32;
const squircle = (size, fill = 1) => {
	const at = (t) => +((size / 2) * (1 + t * fill)).toFixed(3);
	const corner = (x1, y1, x2, y2, x, y) => `C${at(x1)} ${at(y1)} ${at(x2)} ${at(y2)} ${at(x)} ${at(y)}`;
	const h = HANDLE;
	return `M${at(0)} ${at(-1)}${corner(h, -1, 1, -h, 1, 0)}${corner(1, h, h, 1, 0, 1)}${corner(-h, 1, -1, h, -1, 0)}${corner(-1, -h, -h, -1, 0, -1)}Z`;
};

const png = (size, svg) => sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
const shape = (size, fill) => png(size, `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><path fill="${BLACK}" d="${squircle(size, fill)}"/></svg>`);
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
	<path d="${squircle(32, TAB_FILL)}" />
</svg>
`,
	// Older Safari, search engines and apps that only ever ask for /favicon.ico.
	"favicon.ico": ico(await Promise.all([16, 32, 48].map(async (size) => ({ size, data: await shape(size, TAB_FILL) })))),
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

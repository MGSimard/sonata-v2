// Builds public/metadata/ icons from docs/logo.svg: the blush logomark on a navy tile.
// Run with `node scripts/metadata-icons.mjs`. Needs Chrome or Edge installed, for headless rendering.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const NAVY = "#17142D";
const BLUSH = "#F1D5D4";
const root = resolve(import.meta.dirname, "..");
const out = join(root, "public/metadata");
mkdirSync(out, { recursive: true });

const logo = readFileSync(join(root, "docs/logo.svg"), "utf8");
const [, vw, vh] = logo.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);
const paths = logo.match(/<path[^>]*\/>/g).join("");

// The logomark is centred optically, not by its box: 33 units right and 21.5 up (docs/logo.md).
const OPTICAL = { x: 33, y: -21.5 };

// One square tile. `markWidth` is the logomark's width as a share of the tile, `radius` the corner as a share.
function tile({ markWidth, radius }) {
  const size = 512;
  const w = size * markWidth;
  const h = (w * vh) / vw;
  const s = w / vw;
  const x = (size - w) / 2 + OPTICAL.x * s;
  const y = (size - h) / 2 + OPTICAL.y * s;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${size * radius}" fill="${NAVY}"/><g fill="${BLUSH}" transform="translate(${x} ${y}) scale(${s})">${paths}</g></svg>`;
}

// Rounded for browser tabs, square and full-bleed where the platform applies its own mask.
const rounded = tile({ markWidth: 0.8, radius: 0.22 });
const square = tile({ markWidth: 0.8, radius: 0 });
const maskable = tile({ markWidth: 0.64, radius: 0 }); // Inside the 80% safe zone.

writeFileSync(join(out, "icon.svg"), rounded + "\n");

const browser = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find(existsSync);
if (!browser) throw new Error("Chrome or Edge is needed to render the PNGs.");
const work = mkdtempSync(join(tmpdir(), "sonata-icons-"));

function png(svg, size, name) {
  const page = join(work, `${name}.html`);
  writeFileSync(
    page,
    `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  const file = join(out, name);
  execFileSync(browser, [
    "--headless",
    "--disable-gpu",
    "--hide-scrollbars",
    "--default-background-color=00000000",
    `--window-size=${size},${size}`,
    `--screenshot=${file}`,
    pathToFileURL(page).href,
  ], { stdio: "ignore" });
  return readFileSync(file);
}

png(rounded, 96, "icon.png");
png(square, 180, "apple-icon.png"); // iOS rounds the corners itself.
png(maskable, 192, "icon-192.png");
png(maskable, 512, "icon-512.png");
png(rounded, 192, "icon-any-192.png");
png(rounded, 512, "icon-any-512.png");

// favicon.ico: PNG entries at 16, 32 and 48.
const entries = [16, 32, 48].map((size) => ({ size, data: png(rounded, size, `ico-${size}.png`) }));
const header = Buffer.alloc(6 + 16 * entries.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(entries.length, 4);
let offset = header.length;
entries.forEach(({ size, data }, i) => {
  const at = 6 + 16 * i;
  header.writeUInt8(size, at);
  header.writeUInt8(size, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(data.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
writeFileSync(join(out, "favicon.ico"), Buffer.concat([header, ...entries.map((e) => e.data)]));
for (const { size } of entries) rmSync(join(out, `ico-${size}.png`));

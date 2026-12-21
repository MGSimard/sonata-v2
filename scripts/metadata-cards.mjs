// Builds the link preview images in public/metadata/: the blush lockup from docs/logo-lockup.svg,
// optically centred over scripts/metadata-frame.webp, a frame of Infinite Horizon without the piano or UI.
// Run with `node scripts/metadata-cards.mjs`. Needs Chrome or Edge installed, for headless rendering.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const BLUSH = "#F1D5D4";
const NAVY = "23 20 45"; // #17142D, for the glow and shadow behind the lockup
const root = resolve(import.meta.dirname, "..");
const out = join(root, "public/metadata");

const lockup = readFileSync(join(root, "docs/logo-lockup.svg"), "utf8");
const [, vw, vh] = lockup.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/).map(Number);

// The lockup's visible centre is 76 units right of and 21.5 units below its box centre (docs/logo.md),
// so it moves 76 left and 21.5 up from box centring. As a share of its own size, for CSS translate.
const x = (-50 - (76 / vw) * 100).toFixed(2);
const y = (-50 - (21.5 / vh) * 100).toFixed(2);

const browser = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find(existsSync);
if (!browser) throw new Error("Chrome or Edge is needed to render the PNGs.");
const work = mkdtempSync(join(tmpdir(), "sonata-cards-"));
copyFileSync(join(import.meta.dirname, "metadata-frame.webp"), join(work, "frame.webp"));
writeFileSync(join(work, "lockup.svg"), lockup.replace('fill="#000"', `fill="${BLUSH}"`));

// The frame is 2400 x 1260 and covers the card, so each card is cropped from its middle.
function card(height, name) {
  const page = join(work, `${name}.html`);
  writeFileSync(
    page,
    `<!doctype html><style>
html,body{margin:0}
.card{position:relative;width:1200px;height:${height}px;overflow:hidden;background:url(frame.webp) center/cover}
.card::before{content:"";position:absolute;inset:0;background:radial-gradient(ellipse 46% 30% at 50% 50%,rgb(${NAVY} / .55),rgb(${NAVY} / 0) 100%)}
.card img{position:absolute;left:50%;top:50%;width:620px;transform:translate(${x}%,${y}%);filter:drop-shadow(0 2px 14px rgb(${NAVY} / .65))}
</style><div class="card"><img src="lockup.svg"></div>`,
  );
  execFileSync(browser, [
    "--headless",
    "--hide-scrollbars",
    `--window-size=1200,${height}`,
    `--screenshot=${join(out, name)}`,
    pathToFileURL(page).href,
  ], { stdio: "ignore" });
}

card(630, "opengraph-image.png");
card(600, "twitter-image.png");
rmSync(work, { recursive: true, force: true });

// Renders public/demo/dancing-fish-artwork.svg to PNG using Playwright (dev-only helper).
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
import { readFileSync } from "node:fs";
const svg = readFileSync(new URL("../public/demo/dancing-fish-artwork.svg", import.meta.url), "utf8");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1800, height: 1000 } });
await page.setContent(`<html><body style="margin:0">${svg.replace(/<\?xml[^>]*>/, "")}</body></html>`);
await page.screenshot({ path: new URL("../public/demo/dancing-fish-artwork.png", import.meta.url).pathname, clip: { x: 0, y: 0, width: 1800, height: 1000 } });
await browser.close();
console.log("wrote public/demo/dancing-fish-artwork.png");

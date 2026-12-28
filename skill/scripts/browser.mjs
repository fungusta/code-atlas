// Finds Playwright, which this project does not install.
import { existsSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

export function findPlaywright() {
  const kept = join(process.env.LOCALAPPDATA || join(homedir(), ".npm"), process.env.LOCALAPPDATA ? "npm-cache/_npx" : "_npx"), { resolve } = createRequire(import.meta.url);
  const installed = ["playwright-core", "playwright"].map((name) => { try { return dirname(resolve(name + "/package.json")); } catch { return null; } });
  const places = [process.env.PLAYWRIGHT, ...installed, ...(existsSync(kept) ? readdirSync(kept).map((d) => join(kept, d, "node_modules/playwright-core")) : [])];
  const found = places.find((p) => p && existsSync(join(p, "index.mjs")));
  if (!found) throw new Error("Playwright was not found, so no pictures were taken. Look at the page in a browser instead, or set PLAYWRIGHT to its folder.");
  return import(pathToFileURL(join(found, "index.mjs")));
}
export async function openBrowser() {
  const { chromium } = await findPlaywright();
  // Chromium otherwise redraws only part of a page after a click, and round corners then differ a little from one run to the next.
  const args = ["--disable-partial-raster"];
  return chromium.launch({ channel: "chrome", args }).catch(() => chromium.launch({ args }));
}

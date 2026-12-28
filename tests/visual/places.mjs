// The codebases that are photographed. Each is a copy in a temporary folder, because an Atlas that git tracks is refused.
import { cpSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

// Invented, and holds at least one of everything that the page can draw.
export function bookshop(dir) {
  cpSync(here("bookshop/code"), dir, { recursive: true });
  cpSync(here("bookshop/atlas"), join(dir, ".atlas"), { recursive: true });
  return dir;
}
// A real Atlas with a busier map. Its code is left out, so its links say that the code has moved.
export function busy(dir) {
  mkdirSync(join(dir, ".atlas"), { recursive: true });
  cpSync(here("../../samples/code-atlas.json"), join(dir, ".atlas", "atlas.json"));
  return dir;
}

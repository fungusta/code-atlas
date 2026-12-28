import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { checkAll } from "../skill/scripts/check.mjs";
import { folder, loadContent, oldNames } from "../skill/scripts/files.mjs";
import { isWaiting, poolOf } from "../skill/scripts/pool.mjs";
import { changedBoxes } from "./visual/pixels.mjs";
import { bookshop } from "./visual/places.mjs";

const made = [], temp = () => { const d = mkdtempSync(join(tmpdir(), "code-atlas-")); made.push(d); return d; };
test.after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

test("the bookshop is a good atlas", () => {
  const root = bookshop(temp()), { atlas, areas } = loadContent(folder(root));
  assert.deepEqual(checkAll(atlas, areas, root).bad, []);
  for (const name of oldNames(root)) { const old = loadContent(join(folder(root), "old", name)); assert.deepEqual(checkAll(old.atlas, old.areas, null).bad, []); }
});

// What no sample shows, no picture can notice. The visual check once missed a changed button for that reason.
test("the bookshop shows everything that a page can draw", () => {
  const root = bookshop(temp()), { atlas, areas } = loadContent(folder(root)), { questions } = poolOf(root);
  const steps = atlas.flows.flatMap((f) => f.steps), whatIfs = atlas.flows.flatMap((f) => f.whatIfs || []), pieces = atlas.parts.flatMap((p) => p.pieces || []);
  const answers = questions.flatMap((q) => q.messages).filter((m) => m.who === "agent").map((m) => m.text).join("\n");
  const shown = {
    "every role": ["people", "trigger", "work", "memory", "outside"].every((r) => atlas.parts.some((p) => p.role === r)),
    "an elaborated part, piece and step": [atlas.parts, pieces, steps].every((list) => list.some((x) => x.more)),
    "each paragraph of an elaboration": ["what", "why", "watch"].every((k) => steps.some((s) => s.more?.[k])),
    "a part without pieces": atlas.parts.some((p) => !p.pieces),
    "coloured words and code in a sentence": steps.some((s) => /\{\w+\|/.test(s.text)) && steps.some((s) => s.text.includes("`")),
    "a step that goes wrong, carries something, starts by itself or has another sender": ["bad", "carries", "starts", "from"].every((k) => steps.some((s) => s[k])),
    "a switch and a choice": whatIfs.some((w) => w.options) && whatIfs.some((w) => !w.options),
    "what is not shown": !!atlas.notCovered,
    "an area": Object.keys(areas).length > 0,
    "an older atlas": oldNames(root).length > 0,
    "waiting and answered questions, about something and about everything": questions.some(isWaiting) && questions.some((q) => !isWaiting(q)) && questions.some((q) => q.about.length) && questions.some((q) => !q.about.length),
    "an answer with a list, code and a block": /^- /m.test(answers) && /`\w/.test(answers) && /^```/m.test(answers),
  };
  assert.deepEqual(Object.keys(shown).filter((k) => !shown[k]), []);
});

test("Playwright is found where Node looks for packages", () => {
  const dir = temp(), home = temp(), browser = fileURLToPath(new URL("../skill/scripts/browser.mjs", import.meta.url));
  mkdirSync(join(dir, "playwright"));
  writeFileSync(join(dir, "playwright", "package.json"), JSON.stringify({ name: "playwright", version: "1.0.0", main: "index.js" }));
  writeFileSync(join(dir, "playwright", "index.js"), "");
  writeFileSync(join(dir, "playwright", "index.mjs"), "export const chromium = 'found';");
  const look = (extra) => spawnSync(process.execPath, ["--input-type=module", "-e", `const { findPlaywright } = await import(${JSON.stringify("file://" + (browser.startsWith("/") ? "" : "/") + browser.replaceAll("\\", "/"))}); console.log((await findPlaywright()).chromium);`],
    { encoding: "utf8", cwd: home, env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: home, USERPROFILE: home, ...extra } });
  assert.match(look({ NODE_PATH: dir }).stdout, /found/);
  assert.match(look({ PLAYWRIGHT: join(dir, "playwright") }).stdout, /found/);
  assert.match(look({}).stderr, /Playwright was not found/);
});

const picture = (width, height, marks = []) => { const data = new Uint8ClampedArray(width * height * 4).fill(255); for (const [x, y] of marks) data[(y * width + x) * 4] = 0; return { width, height, data }; };

test("pictures that look the same have no changed boxes", () => assert.deepEqual(changedBoxes(picture(100, 80), picture(100, 80)), { pixels: 0, boxes: [] }));

test("a single changed pixel is noticed, and changes far apart get their own box", () => {
  const { pixels, boxes } = changedBoxes(picture(400, 300), picture(400, 300, [[10, 10], [14, 12], [350, 280]]));
  assert.equal(pixels, 3);
  assert.deepEqual(boxes, [{ x: 10, y: 10, width: 5, height: 3 }, { x: 350, y: 280, width: 1, height: 1 }]);
});

test("a picture that became taller has changed where the other one ends", () => {
  const { boxes } = changedBoxes(picture(60, 40), picture(60, 50));
  assert.deepEqual(boxes, [{ x: 0, y: 40, width: 60, height: 10 }]);
});

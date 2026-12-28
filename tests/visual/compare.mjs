// Shows what a change did to the page: photographs it before and after, and compares every picture.
//   npm run visual                     compared with the last commit
//   npm run visual -- main             compared with any other commit or branch
//   npm run visual -- main <folder>    with the pictures in another folder than .visual/
// Needs Playwright. Both versions show the same content, so any difference comes from the change.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { openBrowser } from "../../skill/scripts/browser.mjs";
import { changedBoxes } from "./pixels.mjs";
import { bookshop, busy } from "./places.mjs";
import { photograph } from "./views.mjs";

const repo = fileURLToPath(new URL("../../", import.meta.url)), [base = "HEAD", folder = join(repo, ".visual")] = process.argv.slice(2), out = resolve(folder);
const git = (args, env) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...env } }).trim();

// The skill as it was at a commit, without touching the working folder or git's own index.
function versionAt(commit, dir) {
  const env = { GIT_INDEX_FILE: join(dir, "index") };
  git(["read-tree", commit], env);
  git(["checkout-index", "--prefix=" + join(dir, "before") + "/", "--", ...git(["ls-files", "--", "skill"], env).split("\n")], env);
  const skill = join(dir, "before", "skill");
  // The same photographer takes both sets, or a change to it would look like a change to the page.
  for (const name of ["shoot.mjs", "browser.mjs"]) copyFileSync(join(repo, "skill", "scripts", name), join(skill, "scripts", name));
  return skill;
}

function shoot(skill, root, dir) {
  return new Promise((ok) => {
    const run = spawn(process.execPath, [join(skill, "scripts", "atlas.mjs"), "shoot", root, dir], { stdio: ["ignore", "ignore", "pipe"] });
    let trouble = ""; run.stderr.on("data", (d) => { trouble += d; });
    run.on("close", () => {
      const file = join(dir, "measures.json");
      if (!existsSync(file)) return ok({ pictures: {}, errors: ["No pictures were taken: " + trouble.trim()], faults: [], words: [] });
      const { pictures, errors, stepsWithProblems = [] } = JSON.parse(readFileSync(file, "utf8")), words = join(dir, "words.md");
      const faults = [...Object.entries(pictures), ...stepsWithProblems.map((s) => [s.picture, s])].flatMap(([name, m]) => Object.entries(m).flatMap(([k, v]) => (Array.isArray(v) ? v.map((x) => `${name}: ${k}: ${x}`) : [])));
      ok({ pictures: Object.fromEntries(Object.entries(pictures).map(([k, v]) => [k, v.shows])), errors, faults: [...new Set(faults)], words: existsSync(words) ? readFileSync(words, "utf8").split("\n") : [] });
    });
  });
}

async function photographAll(skill, roots, dir, browser) {
  const all = { pictures: {}, errors: [], faults: [], words: [], missing: {} };
  const add = (name, { pictures, errors, faults = [], words = [], missing = {} }) => {
    for (const [k, shows] of Object.entries(pictures)) all.pictures[`${name}/${k}`] = shows;
    all.errors.push(...errors.map((e) => `${name}: ${e}`)); all.faults.push(...faults.map((f) => `${name}/${f}`)); all.words.push(...words); Object.assign(all.missing, missing);
  };
  add("bookshop", await shoot(skill, roots.bookshop, join(dir, "bookshop")));
  add("busy", await shoot(skill, roots.busy, join(dir, "busy")));
  add("views", await photograph({ skill, root: roots.bookshop, out: join(dir, "views"), browser }));
  return all;
}

// Puts what changed side by side, with a red line around each changed place. Runs inside a browser, which can read pictures.
async function sideBySide(page, before, after) {
  const url = (file) => "data:image/png;base64," + readFileSync(file).toString("base64");
  return page.evaluate(async ([before, after, find]) => {
    const load = async (src) => { const img = new Image(); img.src = src; await img.decode(); const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0); return { c, p: x.getImageData(0, 0, c.width, c.height) }; };
    const a = await load(before), b = await load(after), { pixels, boxes } = (0, eval)(`(${find})`)(a.p, b.p);
    if (!pixels) return null;
    // Enough around the change to recognise the place.
    const W = Math.max(a.c.width, b.c.width), H = Math.max(a.c.height, b.c.height), AROUND = 60, HEAD = 34, GAP = 20;
    const l = Math.min(...boxes.map((r) => r.x)), t = Math.min(...boxes.map((r) => r.y)), r = Math.max(...boxes.map((r) => r.x + r.width)), z = Math.max(...boxes.map((r) => r.y + r.height));
    const w = Math.min(W, Math.max(560, r - l + 2 * AROUND)), h = Math.min(H, Math.max(320, z - t + 2 * AROUND));
    const x = Math.round(Math.max(0, Math.min(W - w, (l + r - w) / 2))), y = Math.round(Math.max(0, Math.min(H - h, (t + z - h) / 2)));
    const c = document.createElement("canvas"); c.width = 2 * w + GAP; c.height = h + HEAD;
    const g = c.getContext("2d"); g.fillStyle = "#333"; g.fillRect(0, 0, c.width, c.height); g.fillStyle = "#fff"; g.font = "bold 18px sans-serif";
    for (const [i, [name, s]] of [["Before", a], ["After", b]].entries()) {
      const left = i * (w + GAP);
      g.fillText(name, left + 10, 23);
      g.save(); g.beginPath(); g.rect(left, HEAD, w, h); g.clip(); g.drawImage(s.c, left - x, HEAD - y);
      g.strokeStyle = "#e00000"; g.lineWidth = 2; for (const o of boxes) g.strokeRect(left - x + o.x - 4, HEAD - y + o.y - 4, o.width + 8, o.height + 8);
      g.restore();
    }
    return { pixels, boxes, picture: c.toDataURL("image/png").split(",")[1] };
  }, [url(before), url(after), changedBoxes.toString()]);
}

const lacking = (list, other) => { const has = new Set(other); return [...new Set(list)].filter((x) => !has.has(x)); };

async function main() {
  let commit;
  try { commit = git(["rev-parse", "--verify", "--quiet", "--end-of-options", base + "^{commit}"]); } catch { throw new Error(`There is no commit or branch "${base}".`); }
  const against = `${base} (${commit.slice(0, 7)})`;
  if (!git(["diff", "--name-only", commit, "--", "skill"]) && !git(["ls-files", "--others", "--exclude-standard", "--", "skill"])) return console.log(`Nothing in skill/ differs from ${against}, so the page cannot have changed. To compare with an earlier commit, name it: npm run visual -- main`);

  const temp = mkdtempSync(join(tmpdir(), "code-atlas-visual-"));
  let browser;
  try {
    browser = await openBrowser();
    // Only what an earlier run made.
    for (const name of ["before", "after", "changes", "report.md"]) rmSync(join(out, name), { recursive: true, force: true });
    mkdirSync(join(out, "changes"), { recursive: true });
    const roots = { bookshop: bookshop(join(temp, "bookshop")), busy: busy(join(temp, "busy")) };
    const [before, after] = await Promise.all([photographAll(versionAt(commit, temp), roots, join(out, "before"), browser), photographAll(join(repo, "skill"), roots, join(out, "after"), browser)]);

    const page = await browser.newPage(), changed = [], both = Object.keys(before.pictures).filter((n) => n in after.pictures);
    for (const name of both) {
      const files = ["before", "after"].map((side) => join(out, side, name + ".png"));
      if (readFileSync(files[0]).equals(readFileSync(files[1]))) continue;
      const found = await sideBySide(page, ...files);
      if (!found) continue;
      const file = join(out, "changes", name.replace("/", "-") + ".png");
      writeFileSync(file, Buffer.from(found.picture, "base64"));
      changed.push({ name, shows: after.pictures[name], ...found });
    }
    const list = (title, items) => (items.length ? [`\n## ${title}\n`, ...items.map((x) => "- " + x)] : []);
    const where = (c) => `${c.boxes.length} ${c.boxes.length === 1 ? "place" : "places"}, ${c.pixels} ${c.pixels === 1 ? "pixel" : "pixels"}`;
    // What only the older version lacks is new, so it is listed with the pictures that are only there after.
    for (const [side, other] of [[before, after], [after, null]]) for (const [view, why] of Object.entries(side.missing)) if (!other || view in other.missing) side.errors.push("views: " + why);
    // One mistake in the page's code can show up in every picture.
    const all = [...new Set([...before.errors.map((e) => "Before, " + e), ...after.errors.map((e) => "After, " + e)].map((e) => e.split("\n")[0]))], errors = all.length > 12 ? [...all.slice(0, 12), `and ${all.length - 12} more`] : all;
    const report = [`# The page, compared with ${against}\n`, `${changed.length} of ${both.length} pictures changed, and ${both.length - changed.length} are exactly the same.`,
      ...list("Errors, so this comparison is not complete", errors),
      ...list("New faults measured on the page", lacking(after.faults, before.faults)),
      ...list("Changed, side by side in changes/", changed.sort((a, b) => b.pixels - a.pixels).map((c) => `${c.name}: ${c.shows} (${where(c)})`)),
      ...list("Pictures only before", lacking(Object.keys(before.pictures), Object.keys(after.pictures))), ...list("Pictures only after", lacking(Object.keys(after.pictures), Object.keys(before.pictures))),
      ...list("Words that are gone", lacking(before.words, after.words)), ...list("New words", lacking(after.words, before.words))].join("\n") + "\n";
    writeFileSync(join(out, "report.md"), report);
    console.log(report + `\nPictures and this report are in ${out}`);
    // A changed page is not a failure, because that may be what was wanted. Not being able to tell is.
    if (errors.length) process.exitCode = 1;
  } finally { await browser?.close(); rmSync(temp, { recursive: true, force: true }); }
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; });

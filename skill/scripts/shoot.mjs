// Photographs and measures an Atlas, so that someone can look at every page of it. Only reads the codebase.
//   node atlas.mjs shoot <codebase> <folder for pictures>
// Needs Playwright, which this project does not install. If it is not found, set PLAYWRIGHT to its folder.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { allChoices, matters } from "../page/content.js";
import { makeServer } from "./serve.mjs";

const [root, out] = process.argv.slice(3).map((p) => resolve(p));
if (!out) { console.error("node atlas.mjs shoot <codebase> <folder for pictures>"); process.exit(1); }

function findPlaywright() {
  const kept = join(process.env.LOCALAPPDATA || join(homedir(), ".npm"), process.env.LOCALAPPDATA ? "npm-cache/_npx" : "_npx");
  const places = [process.env.PLAYWRIGHT, ...(existsSync(kept) ? readdirSync(kept).map((d) => join(kept, d, "node_modules/playwright-core")) : [])];
  const found = places.find((p) => p && existsSync(join(p, "index.mjs")));
  if (!found) throw new Error("Playwright was not found, so no pictures were taken. Look at the page in a browser instead, or set PLAYWRIGHT to its folder.");
  return import(pathToFileURL(join(found, "index.mjs")));
}

// Runs inside the page. Everything is measured as drawn, after scaling.
function measure() {
  const all = (s) => [...document.querySelectorAll(s)], shown = (n) => n.getClientRects().length > 0;
  const rect = (n) => { const r = n.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, name: n.textContent.trim().replace(/\s+/g, " ").slice(0, 60) }; };
  const covers = (a, b, by = 2) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > by && Math.min(a.b, b.b) - Math.max(a.t, b.t) > by;
  const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1).filter((b) => covers(a, b)).map((b) => `${a.name} | ${b.name}`));
  // The straight pieces of an arrow, in screen positions.
  const pieces = (path) => {
    const m = path.getScreenCTM(), pts = path.getAttribute("d").slice(1).split("L").map((p) => p.split(",").map(Number)).map(([x, y]) => [m.a * x + m.e, m.d * y + m.f]);
    return pts.slice(1).map((p, i) => ({ l: Math.min(p[0], pts[i][0]), r: Math.max(p[0], pts[i][0]), t: Math.min(p[1], pts[i][1]), b: Math.max(p[1], pts[i][1]) }));
  };
  const hits = (s, b, inset = 4) => s.r > b.l + inset && s.l < b.r - inset && s.b > b.t + inset && s.t < b.b - inset;
  const cutOff = all(".head b,.head span,.piece,.lanehead,.card,.btn,.copy,.morebutton,.turn button,#home,#trail h1,.whatif,#tools button").filter((n) => shown(n) && (n.scrollWidth > n.clientWidth + 1 && getComputedStyle(n).display !== "inline")).map((n) => rect(n).name);
  const scale = (() => { const s = document.querySelector(".sheet"); return s && shown(s) ? new DOMMatrix(getComputedStyle(s).transform).a : 1; })();
  let smallest = { px: 99 };
  for (const n of all("body *")) {
    if (!shown(n) || ![...n.childNodes].some((k) => k.nodeType === 3 && k.data.trim())) continue;
    const px = parseFloat(getComputedStyle(n).fontSize) * (n.closest(".sheet") ? scale : 1);
    if (px < smallest.px) smallest = { px: +px.toFixed(1), text: rect(n).name };
  }
  const scrolls = (s) => { const n = document.querySelector(s); return n && shown(n) ? { hiddenBelow: Math.max(0, n.scrollHeight - n.clientHeight), hiddenRight: Math.max(0, n.scrollWidth - n.clientWidth) } : undefined; };
  // The toolbar floats over the page, so nothing worth reading may end up behind it.
  const bar = rect(document.querySelector("#tools")), behindToolbar = all(".box,.say,.card.now,.grid .deeper,#foot p").filter((n) => shown(n) && covers(rect(n), bar)).map((n) => rect(n).name);
  // A wide flow may be scrolled sideways. In one that fits the window, nothing may stick out of it.
  const out = (r) => r.l < -1 || r.r > innerWidth + 1, grid = document.querySelector(".grid"), offSide = grid && shown(grid) && !out(rect(grid)) ? all(".whatif,.key,.card,.grid .deeper").filter(shown).map(rect).filter(out).map((r) => r.name) : [];
  const said = { smallestText: smallest, cutOff, offSide, behindToolbar, pageScrollsSideways: document.documentElement.scrollWidth > innerWidth + 1 };

  if (document.querySelector("#flow").hidden) {
    const boxes = all(".box").map(rect), labels = all(".say").map(rect), wires = all("path.wire").map((p) => ({ id: p.dataset.wire, parts: pieces(p) }));
    let crossings = 0; const shared = [], through = [], onLabel = [];
    wires.forEach((w, i) => {
      for (const s of w.parts) for (const b of boxes) if (hits(s, b)) through.push(`${w.id} through ${b.name}`);
      for (const s of w.parts) for (const n of all(".say")) if (n.dataset.wire !== w.id && hits(s, rect(n), 1)) onLabel.push(`${w.id} over "${rect(n).name}"`);
      for (const v of wires.slice(i + 1)) for (const a of w.parts) for (const b of v.parts) {
        const flatA = a.b - a.t < 1, flatB = b.b - b.t < 1;
        if (flatA !== flatB) { const h = flatA ? a : b, u = flatA ? b : a; if (u.l > h.l + 1 && u.l < h.r - 1 && h.t > u.t + 1 && h.t < u.b - 1) crossings++; }
        else {
          const near = flatA ? Math.abs(a.t - b.t) : Math.abs(a.l - b.l), run = flatA ? Math.min(a.r, b.r) - Math.max(a.l, b.l) : Math.min(a.b, b.b) - Math.max(a.t, b.t);
          if (near < 5 && run > 8) shared.push(`${w.id} and ${v.id} share ${Math.round(run)}px`);
        }
      }
    });
    return { ...said, scale: +scale.toFixed(2), arrows: wires.length, labelsDrawn: labels.length, crossings, arrowsSharingALine: shared, arrowsThroughBoxes: through, arrowsOverOtherLabels: onLabel, boxesOverlapping: pairs(boxes), labelsOverlapping: pairs(labels), labelsOverBoxes: labels.flatMap((l) => boxes.filter((b) => covers(l, b)).map((b) => `${l.name} | ${b.name}`)), map: scrolls("#map"), details: scrolls("#info") };
  }
  const cards = all(".card").map(rect), carried = all(".carry i").map(rect), arrows = all(".thread > path:not(.wait)").map(pieces);
  return { ...said, steps: cards.length, cardsOverlapping: pairs(cards), labelsOverCards: carried.flatMap((l) => cards.filter((c) => covers(l, c, 3)).map((c) => `${l.name} | ${c.name}`)), labelsOverlapping: pairs(carried), arrowsThroughCards: arrows.flatMap((a) => cards.filter((c) => a.some((s) => hits(s, c, 6))).map((c) => c.name)), lanes: scrolls(".lanes") };
}

// Whether there was anything more to open.
const openMore = async (page) => { const button = page.locator(".morebutton[aria-expanded=false]"); if (!await button.count()) return false; await button.click(); return true; };

const { chromium } = await findPlaywright();
mkdirSync(out, { recursive: true });
// Pictures from an earlier run would be mistaken for this one's. Only those it listed itself are removed.
if (existsSync(join(out, "measures.json"))) for (const name of Object.keys(JSON.parse(readFileSync(join(out, "measures.json"), "utf8")).pictures)) if (/^[\w-]+$/.test(name)) rmSync(join(out, name + ".png"), { force: true });
const server = makeServer(root);
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const at = `http://127.0.0.1:${server.address().port}/`, browser = await chromium.launch({ channel: "chrome" }).catch(() => chromium.launch());
const said = { pictures: {}, errors: [] };
try {
  const { atlas, areas, error } = await (await fetch(at + "api/state")).json();
  if (error) throw new Error(error);
  // Several pages work at once. Each job does one map or one way through a flow, and returns the words it read.
  const jobs = [], worker = async () => {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  // The offer of a tour would cover part of what is measured.
  await page.context().addCookies([{ name: "code-atlas-tour", value: "seen", url: at }]);
  page.on("pageerror", (e) => said.errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") said.errors.push(m.text()); });
  const show = async (hash, w, h) => { await page.setViewportSize({ width: w, height: h }); await page.goto("about:blank"); await page.goto(at + hash); await page.waitForSelector(".box,.card"); await page.waitForTimeout(80); };
  // What a person reads after clicking. Kept as text, because one picture shows only one step's sentence.
  const read = (s) => page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => n.innerText.trim().replace(/\s*\n\s*/g, " / ")).join("\n"), s);
  // Empty columns below the last step are left out of the picture.
  const shoot = async (name, about, whole) => {
    const end = whole && await page.evaluate(() => Math.max(...[...document.querySelectorAll(".card,.key")].map((n) => n.getBoundingClientRect().bottom)));
    const size = page.viewportSize();
    await page.screenshot({ path: join(out, name + ".png"), ...(whole && { clip: { x: 0, y: 0, width: size.width, height: Math.min(size.height, Math.ceil(end) + 40) } }) }); said.pictures[name] = { shows: about, ...await page.evaluate(measure) };
  };

  for (let job; (job = jobs.find((j) => !j.taken));) { job.taken = true; await job.run({ page, show, shoot, read, words: job.words }); }
  };

  const add = (run) => jobs.push({ run, words: [] });
  for (const [id, c] of [["", atlas], ...Object.entries(areas)]) {
    const pre = id ? `area-${id}-` : "";
    add(async ({ page, show, shoot, read, words }) => {
      for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080]]) { await show("#" + id, w, h); await shoot(`${pre}map-${w}`, `the map at ${w}x${h}`); }
      await show("#" + id, 1440, 900);
      words.push(`\n# ${id ? "Inside " + id : "The map"}`, await read("#top,#info > div,#foot"));
      for (const p of c.parts) {
        await page.click(`#map [data-el="part:${p.id}"]`); await openMore(page); await shoot(`${pre}part-${p.id}`, `${p.name} selected`);
        words.push(`\n## Part: ${p.name}`, await read("#info > div:first-child"));
        for (const x of p.pieces || []) { await page.click(`#map [data-el="piece:${x.id}"]`); await openMore(page); words.push("- Piece: " + await read("#info > div:first-child")); }
      }
      words.push("\n## Arrows");
      for (const k of c.connections) {
        const n = page.locator(`#map [data-el="conn:${k.from}-${k.to}"], #map [data-el="conn:${k.from}>${k.to}"]`).first();
        await n.focus(); await page.keyboard.press("Enter"); words.push(`- ${await n.getAttribute("aria-label")}: ${await read("#info > div:first-child")}`);
      }
    });
    for (const f of c.flows || []) {
      add(async ({ show, shoot }) => { for (const [w, h, end] of [[1440, 900, ""], [1280, 720, "-1280"]]) { await show(`#${id}/${f.id}`, w, h); await shoot(`${pre}flow-${f.id}-first-look${end}`, `${f.name}, as it opens at ${w}x${h}`); } });
      const elaborated = new Set();
      // Every combination of what-ifs, as one tall picture with the last step open.
      // One with an answer that changes nothing there looks the same as another combination, so it is left out.
      const ways = allChoices(f).filter((c) => (f.whatIfs || []).every((w) => !c[w.id] || matters(f, w, c))).map((c) => (f.whatIfs || []).map((w) => +c[w.id]));
      for (const way of ways) add(async ({ page, show, shoot, read, words }) => {
        await show(`#${id}/${f.id}`, 1440, 2000);
        // The page only shows the what-ifs that matter for the choices made so far, so setting one can reveal or hide others.
        const control = (i) => page.locator(".whatif", { hasText: f.whatIfs[i].question }), left = new Set(way.flatMap((v, i) => (v ? [i] : [])));
        for (let before = -1; before !== left.size;) {
          before = left.size;
          for (const i of left) if (await control(i).count()) { await control(i).locator("button").nth(f.whatIfs[i].options ? way[i] : 0).click(); left.delete(i); }
        }
        // If one of them has no effect here, this is the same as another combination that is photographed anyway.
        for (const [i, v] of way.entries()) if (v && !await control(i).count()) return;
        await page.waitForTimeout(20);
        const name = `${pre}flow-${f.id}-whole${way.length ? "-" + way.join("") : ""}`, about = (f.whatIfs || []).map((w, i) => `${w.question} ${w.options ? w.options[way[i]] : way[i] ? "yes" : "no"}`).join("; ");
        // Choosing a what-if jumps to where it matters, so go back to the first step to read them all.
        while (await page.locator("#prev:enabled").count()) await page.click("#prev");
        // Many ways through a flow share a step, so each elaboration is photographed once, at the size of a laptop.
        const elaborate = async () => {
          const step = await page.evaluate(() => document.querySelector(".card.now").dataset.el.split(":")[2]);
          if (elaborated.has(step) || !await openMore(page)) return;
          elaborated.add(step);
          words.push("Elaborate more: " + await read(".grid .deeper"));
          await page.setViewportSize({ width: 1440, height: 900 }); await page.click(".morebutton"); await page.click(".morebutton");
          await shoot(`${pre}more-${f.id}-${step}`, `${f.name}, step ${step} elaborated, at 1440x900`);
          await page.setViewportSize({ width: 1440, height: 2000 }); await page.click(".morebutton");
        };
        words.push(`\n## Flow: ${f.name}${about && " (" + about + ")"}`, await read(".card.now")); await elaborate();
        for (;;) {
          const m = await page.evaluate(measure), bad = Object.entries(m).filter(([k, v]) => Array.isArray(v) && v.length);
          if (bad.length) (said.stepsWithProblems ??= []).push({ picture: name, ...Object.fromEntries(bad) });
          if (!await page.locator("#next:enabled").count()) break;
          await page.click("#next"); words.push(await read(".card.now")); await elaborate();
        }
        await shoot(name, `${f.name}, all steps, last one open. ${about}`, true);
      });
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  said.pictures = Object.fromEntries(Object.entries(said.pictures).sort(([a], [b]) => a.localeCompare(b)));
  writeFileSync(join(out, "words.md"), jobs.flatMap((j) => j.words).join("\n").trim() + "\n");
} catch (e) { said.errors.push("Stopped early: " + e.message); process.exitCode = 1; } finally { await browser.close(); server.close(); }
writeFileSync(join(out, "measures.json"), JSON.stringify(said, null, 1));

const faults = Object.entries(said.pictures).flatMap(([name, m]) => Object.entries(m).filter(([, v]) => Array.isArray(v) && v.length).map(([k, v]) => `${name}: ${k}: ${v.slice(0, 4).join("; ")}`));
console.log(`${Object.keys(said.pictures).length} pictures in ${out}\nErrors: ${said.errors.join(" / ") || "none"}\nMeasured faults: ${faults.length}`);
for (const f of faults.slice(0, 25)) console.log("  " + f);

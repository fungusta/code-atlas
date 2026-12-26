import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROLES, checkMap, connId, layoutMap } from "../skill/page/layout.js";

const sample = (name) => JSON.parse(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), "utf8"));

// Repeatable random numbers, so that a failure can be looked at again.
export function dice(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
export function randomAtlas(seed, maxParts = 9) {
  const roll = dice(seed), int = (a, b) => a + Math.floor(roll() * (b - a + 1)), max = { people: 4, trigger: 4, work: 6, memory: 4, outside: 4 };
  const words = ["orders", "billing engine", "user accounts", "search", "worker queue", "mail", "image store", "admin pages", "report builder"];
  const count = {}, parts = Array.from({ length: int(2, maxParts) }, (_, i) => {
    let role; do role = Object.keys(ROLES)[int(0, 4)]; while ((count[role] || 0) >= max[role]);
    count[role] = (count[role] || 0) + 1;
    return { id: "p" + i, name: words[i], role, does: roll() < .5 ? "keeps things tidy" : "checks what comes in, then passes it on", pieces: Array.from({ length: roll() < .3 ? 0 : int(2, 9) }, (_, k) => ({ id: `p${i}-${k}`, name: "Piece number " + k })) };
  });
  const labels = ["read and save", "order", "a very long label here", "price", "restock", "check and install"], connections = [], seen = new Set();
  const join = (a, b) => { const c = { from: "p" + a, to: "p" + b, label: labels[int(0, 5)] }; if (a !== b && !seen.has(connId(c))) { seen.add(connId(c)); connections.push(c); } };
  for (let i = 1; i < parts.length; i++) roll() < .5 ? join(i, int(0, i - 1)) : join(int(0, i - 1), i);
  for (let i = int(0, 4); i > 0; i--) join(int(0, parts.length - 1), int(0, parts.length - 1));
  return { parts, connections };
}

// Pairs of arrows on one line with less than 50 px between them.
export function runsOn(wires) {
  const all = Object.entries(wires).flatMap(([id, { path }]) => path.slice(1).map((q, i) => { const p = path[i], up = p[0] === q[0] ? 1 : 0; return { id, up, line: p[1 - up], from: Math.min(p[up], q[up]), to: Math.max(p[up], q[up]) }; }));
  return all.flatMap((a, i) => all.slice(i + 1).filter((b) => a.id !== b.id && a.up === b.up && a.line === b.line && Math.max(a.from, b.from) - Math.min(a.to, b.to) < 50 && Math.max(a.from, b.from) > Math.min(a.to, b.to)).map((b) => `${a.id} and ${b.id}`));
}

for (const name of ["cat-type", "cat-type-updater", "code-atlas"]) test(`${name} is laid out cleanly`, () => {
  const atlas = sample(name);
  assert.deepEqual(checkMap(atlas, layoutMap(atlas)), []);
});

test("no arrow starts where another ends on the same line, so that two do not look like one", () => {
  // A busy real map, on which that happened.
  const parts = [["screen", "people", "Mac app", "shows what is left, in the menu bar", 4], ["cli", "people", "Terminal command", "shows usage and costs as text", 4], ["timers", "trigger", "Timers", "start work without a click", 2], ["store", "work", "Refresher", "asks, remembers, and warns you", 5],
    ["fetchers", "work", "Service readers", "know how to ask each AI service", 6], ["costs", "work", "Cost counter", "turns past work into dollars", 2], ["saved", "memory", "Kept on this computer", "settings, keys and copies", 4], ["online", "outside", "Websites", "know your real limits", 3], ["mac", "outside", "Rest of your computer", "programs, logs, browsers, alerts", 5]]
    .map(([id, role, name, does, n]) => ({ id, role, name, does, pieces: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}`, name: "Newest numbers" })) }));
  const connections = ["screen>store>show and refresh", "screen>saved>load and save", "cli>fetchers>ask for limits", "cli>costs>ask for costs", "cli>saved>read and change", "timers>store>time to look", "store>fetchers>ask a service", "store>costs>count costs", "store>saved>copy for widgets", "store>online>any outages?", "store>mac>send an alert",
    "fetchers>online>how much is left?", "fetchers>mac>logins and programs", "fetchers>saved>remember sign-ins", "costs>mac>read session logs", "costs>online>get prices", "costs>saved>note what is counted"].map((t) => { const [from, to, label] = t.split(">"); return { from, to, label }; });
  assert.deepEqual(runsOn(layoutMap({ parts, connections }).wires), []);
});

test("roles decide the position", () => {
  const atlas = sample("cat-type"), { boxes } = layoutMap(atlas), role = (r) => atlas.parts.filter((p) => p.role === r).map((p) => boxes[p.id]);
  for (const w of role("work")) {
    for (const b of role("people")) assert.ok(b.x + b.w < w.x);
    for (const b of role("outside")) assert.ok(b.x > w.x + w.w);
    for (const b of role("trigger")) assert.ok(b.y + b.h < w.y);
    for (const b of role("memory")) assert.ok(b.y > w.y + w.h);
  }
});

test("the same content always gives the same map", () => {
  assert.deepEqual(layoutMap(sample("cat-type")), layoutMap(sample("cat-type")));
});

test("the checker notices a spoiled map", () => {
  const atlas = sample("cat-type"), spoil = (change) => { const m = structuredClone(layoutMap(atlas)); change(m); return checkMap(atlas, m).join("\n"); };
  const wire = "updater-github";
  assert.match(spoil((m) => { delete m.wires[wire]; }), /no room for the arrow/);
  assert.match(spoil((m) => { delete m.wires[wire].label; }), /no room for the label/);
  assert.match(spoil((m) => { m.boxes.look = { ...m.boxes.github }; }), /overlap/);
  assert.match(spoil((m) => { m.wires[wire].path[0] = [m.wires[wire].path[0][0] + 5, 3]; }), /slanted|touch/);
  assert.match(spoil((m) => { const b = m.boxes.updater; m.wires[wire].label = { ...b }; }), /covers/);
});

test("random codebases are laid out cleanly", () => {
  const failed = [];
  for (let seed = 1; seed <= 200; seed++) { const atlas = randomAtlas(seed), bad = checkMap(atlas, layoutMap(atlas)); if (bad.length) failed.push(seed + ": " + bad.join(" ")); }
  assert.deepEqual(failed, []);
});

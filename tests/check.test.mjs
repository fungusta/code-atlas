import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { layoutMap, tooBig } from "../skill/page/layout.js";
import { checkAtlas, soundsWrong } from "../skill/scripts/check.mjs";

// A tiny made-up codebase, so these tests do not depend on anything else on the computer.
const root = mkdtempSync(join(tmpdir(), "code-atlas-"));
mkdirSync(join(root, "src"));
writeFileSync(join(root, "src", "app.py"), "def start():\n    save_all()\n");
writeFileSync(join(root, "src", "store.py"), "class Store: pass\n");
writeFileSync(join(root, "src", "pay.py"), "# Saved first, so that a lost reply\n# never bills anyone twice.\ndef pay(): pass\n");
const git = (...args) => execFileSync("git", ["-C", root, "-c", "user.name=Test", "-c", "user.email=test@example.com", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
git("init"); git("add", "src"); git("commit", "-m", "Wait a second", "-m", "The shop blocks anyone who asks faster than that.");
const commit = git("rev-parse", "--short", "HEAD");
writeFileSync(join(root, ".env"), "PRETEND=1\n");
writeFileSync(join(root, ".env.example"), "PRETEND=\n");
test.after(() => rmSync(root, { recursive: true, force: true }));

const anchor = { file: "src/app.py", symbol: "start" };
const good = () => ({
  format: 1, name: "Tiny", line: "A tiny app.", snapshot: { date: "2026-12-25" },
  parts: [
    { id: "app", name: "App", role: "work", does: "does the work", line: "Does it.", anchor, pieces: [{ id: "saver", name: "Saver", line: "Saves.", anchor: { file: "src/app.py" } }, { id: "timer", name: "Timer", line: "Waits.", anchor }] },
    { id: "store", name: "Store", role: "memory", does: "remembers", line: "Keeps it.", anchor: { file: "src/store.py", symbol: "Store" } },
    { id: "screen", name: "Screen", role: "people", does: "what people see", line: "Shows it.", anchor: { file: "src" } },
  ],
  connections: [{ from: "app", to: "store", label: "save", line: "Saves.", anchor }, { from: "screen", to: "app", label: "asks", line: "Asks.", anchor }],
  flows: [{ id: "save", name: "Save", line: "Saving.", anchor, whatIfs: [{ id: "full", question: "What if it is full?" }, { id: "tries", question: "How many tries?", options: ["1", "2"] }],
    steps: [
      { id: "a", at: "screen", title: "Ask", text: "The {app|app} is asked." },
      { id: "b", at: "saver", title: "Save", text: "It saves.", when: { tries: [0] } },
      { id: "b2", at: "timer", title: "Save again", text: "It saves again.", when: { tries: [1] } },
      { id: "c", at: "store", title: "Keep", text: "Kept.", when: { full: false } },
      { id: "d", at: "store", title: "Refuse", text: "No room.", when: { full: true } }] }],
});
const problems = (change) => { const a = good(); change(a); return checkAtlas(a, root).join("\n"); };

test("good content passes, and every what-if combination is walked", () => {
  const result = checkAtlas(good(), root);
  assert.deepEqual([...result], []);
  assert.equal(result.paths, 4);
});

test("a missing connection is reported once, with every step that needs it", () => {
  const a = good(), all = a.flows[0].steps;
  a.flows.push({ ...structuredClone(a.flows[0]), id: "again", name: "Again" });
  for (const f of a.flows) f.steps[3].from = "screen";
  assert.ok(all.length > 3);
  const said = checkAtlas(a, root).filter((m) => /no connection/.test(m));
  assert.equal(said.length, 1);
  assert.match(said[0], /Again/);
});
test("a sentence that sounds like a fault is listed, unless its text says what it is", () => {
  const a = good(), s = a.flows[0].steps[1];
  assert.deepEqual(soundsWrong(a), []);
  s.more = { what: "The list is shown. A second press starts a second timer.", watch: "Nothing was saved, and no message says so." };
  assert.deepEqual(soundsWrong(a).map((x) => x.said), ["A second press starts a second timer.", "Nothing was saved, and no message says so."]);
  assert.match(soundsWrong(a)[0].id, new RegExp(`/${s.id}$`));
  s.more = { what: "The list is shown.", watch: "Possible bug: nothing was saved, and no message says so. It should say so." };
  assert.deepEqual(soundsWrong(a), []);
  s.more = { watch: "No message says so, which a comment gives as a choice." };
  assert.deepEqual(soundsWrong(a), []);
  s.more = { what: "It counts one more user. One file, unless a setting names another." };
  assert.deepEqual(soundsWrong(a), []);
});
const cases = {
  "a file that does not exist": [(a) => { a.parts[0].anchor = { file: "src/gone.py" }; }, /does not exist/],
  "a symbol that is not in the file": [(a) => { a.parts[0].anchor = { file: "src/app.py", symbol: "save" }; }, /"save" was not found/],
  "a file outside the codebase": [(a) => { a.parts[0].anchor = { file: "../other.py" }; }, /outside the codebase/],
  "a symbol of more than one line": [(a) => { a.parts[0].anchor = { file: "src/app.py", symbol: "start():\n    save_all" }; }, /one short line/],
  "a symbol that is not text": [(a) => { a.parts[0].anchor = { file: "src/app.py", symbol: ["start"] }; }, /one short line/],
  "a secret file": [(a) => { a.parts[0].anchor = { file: ".env", symbol: "PRETEND" }; }, /may hold secrets/],
  "a lone piece": [(a) => { a.parts[0].pieces.pop(); }, /only one piece/],
  "an unknown role": [(a) => { a.parts[0].role = "backend"; }, /"role" must be one of/],
  "an id used twice": [(a) => { a.parts[1].id = "app"; }, /used twice/],
  "text that is too long": [(a) => { a.parts[0].line = "x".repeat(300); }, /keep it to 240/],
  "a coloured word that points nowhere": [(a) => { a.flows[0].steps[0].text = "The {ghost|ghost}."; }, /points to "ghost"/],
  "a part with no connections": [(a) => { a.connections.pop(); a.flows[0].steps.shift(); }, /has no connections/],
  "a step between parts that are not connected": [(a) => { a.flows[0].steps[3].from = "screen"; }, /no connection/],
  "a step that starts by itself but names a sender": [(a) => { a.flows[0].steps[3].starts = true; a.flows[0].steps[3].from = "app"; }, /"starts" or "from", not both/],
  "a start that is not true": [(a) => { a.flows[0].steps[3].starts = "yes"; }, /"starts" must be true/],
  "a what-if that changes nothing": [(a) => { a.flows[0].whatIfs.push({ id: "spare", question: "What if?" }); }, /changes nothing/],
  "coloured words without the words": [(a) => { a.flows[0].steps[1].text = "It asks {store} for the total."; }, /"{store}" needs the words to show/],
  "an option that does not exist": [(a) => { a.flows[0].steps[1].when = { tries: [5] }; }, /option numbers/],
  "an arrow from a part that has done nothing yet": [(a) => { a.flows[0].steps.shift(); a.flows[0].steps[0].at = "app"; a.flows[0].steps[1].from = "screen"; a.connections.push({ ...a.connections[1], to: "store" }); }, /start from nowhere/],
  "two options that do the same": [(a) => { a.flows[0].whatIfs[1].options.push("3"); a.flows[0].steps[2].when = { tries: [1, 2] }; }, /exactly the same/],
  "an elaboration that is not an object": [(a) => { a.parts[0].more = "More."; }, /"more" must be an object/],
  "an elaboration with nothing in it": [(a) => { a.parts[0].pieces[0].more = {}; }, /"more" is empty/],
  "a paragraph the page would not show": [(a) => { a.flows[0].steps[0].more = { what: "Asks.", how: "Loudly." }; }, /"how", which the page does not show/],
  "an elaboration with a paragraph that is too long": [(a) => { a.flows[0].steps[0].more = { what: "x".repeat(361) }; }, /keep it to 360/],
  "an elaboration that is too long as a whole": [(a) => { a.flows[0].steps[0].more = { what: "x".repeat(350), why: "x".repeat(350) }; }, /700 characters in all; keep it to 650/],
  "a coloured word that points nowhere in an elaboration": [(a) => { a.parts[1].more = { why: "The {ghost|ghost}." }; }, /points to "ghost"/],
  "a reason that does not say where it is given": [(a) => { a.parts[0].more = { why: "So it lasts." }; }, /"why" needs "whyFrom"/],
  "a reason whose quote is not in the file": [(a) => { a.parts[0].more = { why: "So it lasts.", whyFrom: { file: "src/pay.py", quote: "so that it lasts for ever" } }; }, /was not found in src\/pay.py.*leave "why" out/],
  "a reason whose quote is not in the commit": [(a) => { a.parts[0].more = { why: "So it lasts.", whyFrom: { commit, quote: "so that it lasts for ever" } }; }, /was not found in the message of commit/],
  "a reason from a commit that does not exist": [(a) => { a.parts[0].more = { why: "So it lasts.", whyFrom: { commit: "0000000", quote: "so that it lasts for ever" } }; }, /no commit "0000000"/],
  "a reason from something that is not a commit": [(a) => { a.parts[0].more = { why: "So it lasts.", whyFrom: { commit: "--all", quote: "so that it lasts for ever" } }; }, /no commit "--all"/],
  "a quote too short to give a reason": [(a) => { a.parts[0].more = { why: "So it lasts.", whyFrom: { file: "src/pay.py", quote: "def pay" } }; }, /at least 4 words/],
  "a reason from a secret file": [(a) => { a.parts[0].more = { why: "So it lasts.", whyFrom: { file: ".env", quote: "so that it lasts for ever" } }; }, /may hold secrets/],
  "a source without a reason": [(a) => { a.parts[0].more = { what: "Pays.", whyFrom: { file: "src/pay.py", quote: "never bills anyone twice" } }; }, /"whyFrom" but no "why"/],
  "a reason outside an elaboration": [(a) => { a.connections[0].why = "So it lasts."; }, /"why" belongs in "more"/],
  "an elaboration on a connection": [(a) => { a.connections[0].more = { what: "Saves." }; }, /only parts, pieces and steps/],
  "an elaboration on a whole flow": [(a) => { a.flows[0].more = { what: "Saves." }; }, /only parts, pieces and steps/],
  "too few steps in one case": [(a) => { a.flows[0].steps.splice(0, 1); a.flows[0].steps[0].when = { full: false }; }, /shows 1 steps/],
};
for (const [name, [change, expected]] of Object.entries(cases)) test(`reports ${name}`, () => assert.match(problems(change), expected));

test("parts, pieces and steps may each have an elaboration, with any of its paragraphs", () => assert.equal(problems((a) => {
  // The first quote runs over two lines of comment.
  a.parts[0].more = { what: "Asks the {store|store}.", why: "So nobody pays twice.", whyFrom: { file: "src/pay.py", quote: "so that a lost reply never bills anyone twice" }, watch: "Only once." };
  a.parts[0].pieces[0].more = { why: "The shop blocks fast callers.", whyFrom: { commit, quote: "blocks anyone who asks faster than that" } }; a.flows[0].steps[0].more = { watch: "Only once." };
}), ""));

test("one option may be given as a number, without a list", () => {
  assert.equal(problems((a) => { a.flows[0].steps[1].when = { tries: 0 }; a.flows[0].steps[2].when = { tries: 1 }; }), "");
  assert.match(problems((a) => { a.flows[0].steps[1].when = { tries: 5 }; }), /option numbers/);
  assert.match(problems((a) => { a.flows[0].whatIfs[1].options.push("3"); a.flows[0].steps[1].when = { tries: 0 }; a.flows[0].steps[2].when = { tries: [1, 2] }; }), /exactly the same/);
});

test("a step may start by itself, in a part that is not connected to the one before", () => assert.equal(problems((a) => {
  a.parts.push({ ...a.parts[2], id: "clock", name: "Clock", role: "trigger" }); a.connections.push({ from: "clock", to: "app", label: "wake", line: "Wakes.", anchor });
  a.flows[0].steps.push({ id: "e", at: "clock", title: "Wake up", text: "A timer.", starts: true });
}), ""));

test("advice about writing never stops an older atlas from opening", () => {
  const a = good(); a.flows[0].whatIfs[1].options.push("3"); a.flows[0].steps[2].when = { tries: [1, 2] };
  a.parts[0].why = "So it lasts."; a.parts[0].more = { why: "So it lasts." };
  assert.deepEqual([...checkAtlas(a, null)], []);
});

test("an example settings file is allowed", () => assert.equal(problems((a) => { a.parts[0].anchor = { file: ".env.example" }; }), ""));
test("wrongly shaped content is reported, not crashed on", () => {
  for (const x of [null, [], {}, { parts: 5, connections: "x", flows: {} }, { format: 1, parts: [{}, {}], connections: [{}], flows: [{}] }]) assert.ok(checkAtlas(x, root).length);
});

test("a map too wide for a laptop is reported, with the texts to shorten", () => {
  const a = good(), message = tooBig(a, { ...layoutMap(a), width: 4000 });
  assert.match(message, /% too wide.*widest boxes \(.*App/);
  assert.match(message, /longest labels \("save", "asks"\)/);
});
test("a map too tall for a laptop is reported, with the column to shorten", () => {
  const tall = (a) => { for (const [i, p] of a.parts.entries()) if (p.role !== "people") p.pieces = Array.from({ length: 9 }, (_, k) => ({ id: `x${i}-${k}`, name: "Piece " + k, line: "Does it.", anchor }));
    a.parts.push({ ...a.parts[0], id: "more-work", name: "More work", pieces: a.parts[0].pieces.map((x) => ({ ...x, id: "m" + x.id })) }); a.connections.push({ from: "more-work", to: "store", label: "save too", line: "Saves.", anchor }, { from: "app", to: "more-work", label: "hand over", line: "Asks.", anchor });
    a.flows[0].steps[1].at = "app"; a.flows[0].steps[2].at = "app";
    a.parts.push({ ...a.parts[0], id: "clock", name: "Clock", role: "trigger", pieces: a.parts[0].pieces.map((x) => ({ ...x, id: "c" + x.id })) }); a.connections.push({ from: "clock", to: "app", label: "wake", line: "Wakes.", anchor }); };
  assert.match(problems(tall), /Map: .*too small to read on a laptop.*middle column.*App/s);
  // One that was made before this rule still opens.
  const a = good(); tall(a);
  assert.deepEqual([...checkAtlas(a, null)], []);
});

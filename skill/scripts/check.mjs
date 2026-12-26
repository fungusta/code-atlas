// Checks that an Atlas's content is complete, points to real code, and can be drawn clearly. Only reads files.
import { MORE, allChoices, visibleSteps } from "../page/content.js";
import { ROLES, checkMap, connId, crossingsOf, layoutMap, tooBig } from "../page/layout.js";
import { makeLocator, makeWitness } from "./files.mjs";

const LIMITS = { people: 4, trigger: 4, work: 6, memory: 4, outside: 4 };

// `root` is the codebase, or null to skip the anchors (for an older Atlas, whose code may be gone).
export function checkAtlas(atlas, root, { isArea = false } = {}) {
  const bad = [], say = (where, what) => bad.push(`${where}: ${what}`);
  const list = (x, where, name) => { if (x === undefined) return []; if (Array.isArray(x)) return x; say(where, `"${name}" must be a list.`); return []; };
  const isObject = (x) => x && typeof x === "object" && !Array.isArray(x);
  // Coloured words are counted as they are read, without the id they point to.
  const plainLength = (v) => (typeof v === "string" ? v.replace(/\{[\w-]+\|([^}]+)\}/g, "$1").length : 0);
  const text = (x, key, where, max, needed = true) => {
    const v = x[key];
    if (v === undefined || v === "") { if (needed) say(where, `"${key}" is missing.`); return; }
    if (typeof v !== "string") { say(where, `"${key}" must be text.`); return; }
    if (plainLength(v) > max) say(where, `"${key}" is ${plainLength(v)} characters; keep it to ${max}.`);
    for (const [, id] of v.matchAll(/\{([\w-]+)\|/g)) if (!places[id]) say(where, `"${key}" points to "${id}", which does not exist.`);
    // In backticks it is code, such as the address "/orders/{id}".
    for (const [, id] of v.replace(/`[^`\n]*`/g, "").matchAll(/\{([\w-]+)\|?\}/g)) if (places[id]) say(where, `"${key}": "{${id}}" needs the words to show, like {${id}|${places[id].name}}.`);
  };
  const places = Object.create(null), locate = root === null ? () => ({}) : makeLocator(root), witness = root === null ? null : makeWitness(root);
  // A reason counts only if someone wrote it down. An older Atlas has reasons without a source, and still opens.
  const source = (more, where) => {
    if (!more.why) { if (more.whyFrom !== undefined) say(where, `"more" has "whyFrom" but no "why".`); return; }
    if (!witness) return;
    if (more.whyFrom === undefined) { say(where, `"why" needs "whyFrom", with the place and the exact words that give the reason. If nobody wrote the reason down, leave "why" out.`); return; }
    const problem = witness(more.whyFrom);
    if (problem) say(where, `${problem}. Quote the words exactly as they are written. If they do not exist, leave "why" out.`);
  };
  const noWhy = (x, where) => { if (root !== null && x.why !== undefined) say(where, `"why" belongs in "more", with a "whyFrom". A fact that is not a reason belongs in "line".`); };
  const anchor = (x, where) => {
    const a = x.anchor;
    if (!a || typeof a.file !== "string" || !a.file) { say(where, `needs an anchor like {"file": "src/app.py", "symbol": "main"}.`); return; }
    for (const key of ["file", "symbol"]) if (a[key] !== undefined && (typeof a[key] !== "string" || a[key].length > 200 || /[\p{Cc}\u2028\u2029]/u.test(a[key]))) { say(where, `the anchor's "${key}" must be one short line of text.`); return; }
    const { problem } = locate(a);
    if (problem) say(where, problem);
  };
  const more = (x, where) => {
    if (x.more === undefined) return;
    if (!isObject(x.more)) { say(where, `"more" must be an object with "${Object.keys(MORE).join('", "')}", or some of them.`); return; }
    for (const key of Object.keys(x.more)) if (!Object.hasOwn(MORE, key) && key !== "whyFrom") say(where, `"more" has "${key}", which the page does not show.`);
    for (const key of Object.keys(MORE)) text(x.more, key, `${where}, more`, 360, false);
    source(x.more, `${where}, more`);
    const all = Object.keys(MORE).reduce((n, key) => n + plainLength(x.more[key]), 0);
    if (!all) say(where, `"more" is empty. Leave it out.`);
    if (all > 650) say(where, `"more" is ${all} characters in all; keep it to 650.`);
  };
  const noMore = (x, where) => { if (x.more !== undefined) say(where, `cannot have "more"; only parts, pieces and steps can.`); };
  const newId = (id, where, taken) => {
    if (typeof id !== "string" || !/^[a-z][a-z0-9-]*$/.test(id)) say(where, `the id "${id}" must be lowercase letters, numbers and dashes, starting with a letter.`);
    else if (taken[id]) say(where, `the id "${id}" is used twice.`);
    else return true;
    return false;
  };

  if (!atlas || typeof atlas !== "object") return ["The content file must hold one object."];
  // Every item of every list must be an object. Without that, nothing else can be checked.
  for (const [name, inner] of [["parts", ["pieces"]], ["connections", []], ["flows", ["steps", "whatIfs"]]]) for (const x of Array.isArray(atlas[name]) ? atlas[name] : []) {
    if (!isObject(x)) say("Atlas", `"${name}" has an item that is not an object.`);
    else for (const key of inner) if (Array.isArray(x[key]) && !x[key].every(isObject)) say(x.name || name, `"${key}" has an item that is not an object.`);
  }
  if (bad.length) return bad;
  if (atlas.format !== 1) say("Atlas", `"format" must be 1.`);
  if (isArea && atlas.flows === undefined) atlas = { ...atlas, flows: [] };
  const parts = list(atlas.parts, "Atlas", "parts"), conns = list(atlas.connections, "Atlas", "connections"), flows = list(atlas.flows, "Atlas", "flows");
  // Collect every id first, so that text may point to anything in the Atlas.
  for (const p of parts) {
    if (newId(p.id, `Part ${p.name || p.id}`, places)) places[p.id] = p.id;
    for (const x of list(p.pieces, `Part ${p.name}`, "pieces")) if (newId(x.id, `Piece ${x.name || x.id}`, places)) places[x.id] = p.id;
  }
  text(atlas, "name", "Atlas", 40); text(atlas, "line", "Atlas", 180); text(atlas, "notCovered", "Atlas", 200, false);
  const snap = atlas.snapshot || {};
  text(snap, "date", "Snapshot", 20); text(snap, "commit", "Snapshot", 40, false); text(snap, "version", "Snapshot", 30, false);

  if (parts.length < 2 || parts.length > 9) say("Atlas", `has ${parts.length} parts; use 2 to 9.`);
  for (const [role, max] of Object.entries(LIMITS)) { const n = parts.filter((p) => p.role === role).length; if (n > max) say("Atlas", `has ${n} parts with the role "${role}"; use at most ${max}.`); }
  for (const p of parts) {
    const where = `Part ${p.name || p.id}`;
    if (!Object.hasOwn(ROLES, p.role)) say(where, `"role" must be one of ${Object.keys(ROLES).join(", ")}.`);
    text(p, "name", where, 22); text(p, "does", where, 44); text(p, "line", where, 240); text(p, "why", where, 280, false); noWhy(p, where); more(p, where); anchor(p, where);
    if ((p.pieces || []).length === 1) say(where, "has only one piece. List two or more, or none, and let flows point to the part itself.");
    if ((p.pieces || []).length > 9) say(where, `has ${p.pieces.length} pieces; use at most 9.`);
    for (const x of Array.isArray(p.pieces) ? p.pieces : []) { const w = `Piece ${x.name || x.id}`; text(x, "name", w, 24); text(x, "line", w, 240); text(x, "why", w, 280, false); noWhy(x, w); more(x, w); anchor(x, w); }
    if (!conns.some((c) => c.from === p.id || c.to === p.id)) say(where, "has no connections. Connect it, or leave it out and list it in notCovered.");
  }
  const joined = new Set(), isPart = (id) => places[id] === id;
  for (const c of conns) {
    const where = `Connection ${connId(c)}`;
    if (!isPart(c.from) || !isPart(c.to)) { say(where, `"from" and "to" must be the ids of parts.`); continue; }
    if (c.from === c.to) say(where, "joins a part to itself.");
    if (joined.has(connId(c))) say(where, "is listed twice.");
    joined.add(connId(c));
    text(c, "label", where, 24); text(c, "line", where, 240); text(c, "why", where, 280, false); noWhy(c, where); noMore(c, where); anchor(c, where);
  }

  if ((flows.length < 1 && !isArea) || flows.length > 6) say("Atlas", `has ${flows.length} flows; use ${isArea ? 0 : 1} to 6.`);
  let paths = 0;
  const missing = new Map();
  const flowIds = Object.create(null);
  for (const f of flows) {
    const where = `Flow ${f.name || f.id}`, stepIds = Object.create(null), asked = Object.create(null);
    if (newId(f.id, where, flowIds)) flowIds[f.id] = true;
    text(f, "name", where, 40); text(f, "line", where, 120); noMore(f, where); anchor(f, where);
    const steps = list(f.steps, where, "steps"), whatIfs = list(f.whatIfs, where, "whatIfs");
    for (const w of whatIfs) {
      if (newId(w.id, `${where}, what-if`, asked)) asked[w.id] = w;
      text(w, "question", `${where}, what-if ${w.id}`, 60);
      if (w.options && (!Array.isArray(w.options) || w.options.length < 2 || w.options.length > 6)) say(`${where}, what-if ${w.id}`, "needs 2 to 6 options, or none for a simple on/off switch.");
      for (const o of Array.isArray(w.options) ? w.options : []) if (typeof o !== "string" || !o || o.length > 24) say(`${where}, what-if ${w.id}`, `the option "${o}" is ${typeof o === "string" ? o.length + " characters" : "not text"}; use 1 to 24 characters.`);
      if (!steps.some((s) => s.when && Object.hasOwn(s.when, w.id))) say(`${where}, what-if ${w.id}`, "changes nothing.");
    }
    if (whatIfs.length > 4) { say(where, "has more than 4 what-ifs."); continue; }
    let sound = true;
    for (const s of steps) {
      const at = `${where}, step ${s.id}`;
      if (newId(s.id, at, stepIds)) stepIds[s.id] = true;
      text(s, "title", at, 40); text(s, "text", at, 230); text(s, "carries", at, 24, false); more(s, at); if (s.anchor) anchor(s, at);
      if (s.starts !== undefined && s.starts !== true) say(at, `"starts" must be true, or left out.`);
      if (s.starts && s.from) say(at, `use "starts" or "from", not both: a step that starts by itself has no sender.`);
      for (const key of ["at", "from"]) if ((key === "at" || s.from) && !places[s[key]]) { say(at, `"${key}" is "${s[key]}", which is not a part or piece.`); sound = false; }
      for (const [id, want] of Object.entries(s.when || {})) {
        const w = asked[id];
        if (!w) { say(at, `depends on the what-if "${id}", which does not exist.`); continue; }
        const ok = w.options ? [want].flat().length && [want].flat().every((n) => Number.isInteger(n) && n >= 0 && n < w.options.length) : typeof want === "boolean";
        if (!ok) say(at, w.options ? `"when.${id}" must be one or more option numbers, counting from 0, such as [0, 1].` : `"when.${id}" must be true or false.`);
      }
    }
    if (!sound) continue;
    const columns = new Set(steps.flatMap((s) => [places[s.at], ...(s.from ? [places[s.from]] : [])]));
    if (columns.size > 6) say(where, `moves through ${columns.size} parts; keep it to 6, or split it into two flows.`);
    const early = new Set();
    for (const chosen of allChoices({ ...f, whatIfs: whatIfs.map((w) => ({ ...w, options: Array.isArray(w.options) ? w.options : undefined })) })) {
      const shown = visibleSteps({ steps }, chosen); paths++;
      if (shown.length < 2 || shown.length > 12) say(where, `shows ${shown.length} steps when ${JSON.stringify(chosen)}; use 2 to 12.`);
      shown.forEach((s, i) => {
        // An arrow from a part that has done nothing yet looks as if it comes from nowhere.
        if (s.from && places[s.from] !== places[s.at] && !shown.slice(0, i).some((x) => places[x.at] === places[s.from])) early.add(s);
        const a = places[s.starts ? s.at : s.from || (i ? shown[i - 1].at : s.at)], b = places[s.at];
        if (a === b || joined.has(a + "-" + b) || joined.has(b + "-" + a)) return;
        const pair = [a, b].sort().join(" and ");
        missing.set(pair, (missing.get(pair) || new Set()).add(`${f.name || f.id}, step ${s.id}`));
      });
    }
    // An older Atlas is only opened, not written, so advice about its writing would just stop it from opening.
    if (root === null) continue;
    for (const s of early) say(`${where}, step ${s.id}`, `comes from "${s.from}", which has not done anything yet, so its arrow would start from nowhere. Add an earlier step there, or fix "from".`);
    for (const w of whatIfs) for (const [i, name] of (Array.isArray(w.options) ? w.options : []).entries()) {
      // Compared with every other option in turn: two options that always give the same steps are one option.
      const twin = w.options.findIndex((_, k) => k < i && steps.every((s) => { const want = s.when?.[w.id]; return want === undefined || [want].flat().includes(i) === [want].flat().includes(k); }));
      if (twin >= 0) say(`${where}, what-if ${w.id}`, `"${name}" does exactly the same as "${w.options[twin]}". Show the difference, or drop one.`);
    }
  }
  // One missing connection can be needed by many steps, so it is one problem.
  for (const [pair, steps] of missing) say("Flows", `go between ${pair}, but those parts have no connection. Fix "from", add the step in between if one is missing, or add the connection if it is real. It is needed by: ${[...steps].join("; ")}.`);
  if (bad.length) return Object.assign(bad, { paths });
  const map = layoutMap(atlas);
  for (const problem of checkMap(atlas, map)) say("Map", problem);
  // Advice about writing, so an older Atlas still opens.
  const big = root !== null && tooBig(atlas, map);
  if (big) say("Map", big);
  return Object.assign(bad, { paths, crossings: crossingsOf(map.wires), layout: map, anchors: parts.length + parts.reduce((n, p) => n + (p.pieces || []).length, 0) + conns.length + flows.reduce((n, f) => n + 1 + f.steps.filter((s) => s.anchor).length, 0) });
}

// Checks the main content and every area that was explored further.
export function checkAll(atlas, areas, root) {
  const main = checkAtlas(atlas, root), bad = [...main], total = { anchors: main.anchors || 0, paths: main.paths || 0, crossings: main.crossings || [] };
  const known = new Set((Array.isArray(atlas?.parts) ? atlas.parts : []).flatMap((p) => [p?.id, ...(Array.isArray(p?.pieces) ? p.pieces.map((x) => x?.id) : [])]));
  for (const [id, content] of Object.entries(areas)) {
    if (!known.has(id)) bad.push(`Area ${id}: no part or piece has this id, so nobody could open it.`);
    const result = checkAtlas(content, root, { isArea: true });
    bad.push(...result.map((b) => `Area ${id}: ${b}`));
    total.anchors += result.anchors || 0; total.paths += result.paths || 0; total.crossings = total.crossings.concat(result.crossings || []);
  }
  return { bad, ...total };
}

// Sentences with words that often describe a fault, in a text that does not say whether it is one. Only a hint: many are fine.
const FAULT = /\b(no (message|warning|error) (says|tells|appears|shows|is)|nothing (tells|says|warns)|without (telling|saying|warning)|(does|do) not (say|tell|warn)|never (matches|shows|tells|says|runs|reaches|happens)|(is|are|gets?) lost|stays? (empty|stuck|wrong|old)|old [\w ]+ stays?|(can )?brings? back|until the \w+ is (started|opened|loaded) again|second (press|click|tap)|(page|readme|notes|documents?) names? another|but the [\w ]+ (says?|allows?|names?|promises?))\b/i;
const SETTLED = /possible bug|on purpose|recorded|choice|chose|accept|meant to|decided/i;
export function soundsWrong(atlas) {
  const found = [], see = (id, ...texts) => { for (const t of texts) if (t && !SETTLED.test(t)) for (const said of t.split(/(?<=[.!?])\s+/)) if (FAULT.test(said)) found.push({ id, said }); };
  const all = (id, x, text) => see(id, text, x.more?.what, x.more?.watch);
  for (const p of atlas.parts) { all(p.id, p, p.line); for (const q of p.pieces || []) all(q.id, q, q.line); }
  for (const f of atlas.flows) for (const s of f.steps) all(`${f.id}/${s.id}`, s, s.text);
  return found;
}

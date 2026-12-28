// What an Atlas's content means. Shared by the page, the server and the checker.
import { connId } from "./layout.js";

/* ---------- flows ---------- */
const fits = (step, choices) => Object.entries(step.when || {}).every(([id, want]) => (Array.isArray(want) ? want.includes(choices[id]) : want === choices[id]));
export const visibleSteps = (flow, choices) => flow.steps.filter((s) => fits(s, choices));
export const startChoices = (flow) => Object.fromEntries((flow.whatIfs || []).map((w) => [w.id, w.options ? 0 : false]));

export function allChoices(flow) {
  let out = [{}];
  for (const w of flow.whatIfs || []) out = out.flatMap((o) => (w.options ? w.options.map((_, i) => i) : [false, true]).map((v) => ({ ...o, [w.id]: v })));
  return out;
}

const same = (a, b) => a.length === b.length && a.every((s, i) => s === b[i]);
const answersTo = (w) => (w.options ? w.options.map((_, i) => i) : [false, true]);
// Whether answering this what-if differently would change anything, given the other choices.
export function matters(flow, whatIf, choices) {
  const ways = answersTo(whatIf).map((v) => visibleSteps(flow, { ...choices, [whatIf.id]: v }));
  return ways.some((w) => !same(w, ways[0]));
}
// Whether this answer is what makes something go wrong that goes right with the usual answer.
export function goesWrong(flow, whatIf, value, choices) {
  const trouble = (v) => visibleSteps(flow, { ...choices, [whatIf.id]: v }).filter((s) => s.bad), usual = trouble(answersTo(whatIf)[0]);
  // Of the questions whose usual answer would have avoided a bad step, the last one is where it goes wrong.
  // The ones before it, such as which game is played, only lead there.
  const decides = (s) => flow.whatIfs.filter((w) => s.when && Object.hasOwn(s.when, w.id) && !fits({ when: { [w.id]: s.when[w.id] } }, { [w.id]: answersTo(w)[0] })).at(-1);
  // The same trouble may be written once for each answer, so it is compared by its title too.
  return trouble(value).some((s) => decides(s)?.id === whatIf.id && !usual.some((u) => u === s || u.title === s.title));
}

// A what-if sits just before the first step it can change. Returns that step's place among the visible ones.
export function whatIfSpot(flow, whatIf, choices) {
  const first = flow.steps.findIndex((s) => s.when && Object.hasOwn(s.when, whatIf.id)), shown = visibleSteps(flow, choices);
  const at = shown.findIndex((s) => flow.steps.indexOf(s) >= first);
  return at < 0 ? shown.length - 1 : at;
}

// Only the what-ifs that differ from the ordinary case, in words.
export function sayChoices(flow, choices = {}) {
  return (flow.whatIfs || []).filter((w) => choices[w.id]).map((w) => (w.options ? `${w.question} ${w.options[choices[w.id]]}` : `${w.question} Yes`)).join(" ");
}

// A few lines that lead someone who has never seen the page to a Flow, or to one Step of it, and to the code behind it.
// A Step's number depends on the what-ifs, so the case and the lasting ids are given too. `file` is where the content is kept.
export function referenceTo(atlas, content, flow, choices, step, file) {
  const place = step && placeOf(content, step.at), anchor = step && (step.anchor || place.anchor), { date, commit } = atlas.snapshot;
  const asked = (flow.whatIfs || []).filter((w) => matters(flow, w, choices));
  return [
    `Reference to the ${atlas.name} atlas`,
    `Flow: ${flow.name}`,
    step && `Step ${visibleSteps(flow, choices).indexOf(step) + 1}: ${step.title} (in ${place.name})`,
    asked.length > 0 && `Case: ${sayChoices({ whatIfs: asked }, choices) || "the usual one"}`,
    anchor && `Code: ${anchor.file}${anchor.symbol ? `, ${anchor.symbol}` : ""}`,
    `Atlas entry: ${file}, flow "${flow.id}"${step ? `, step "${step.id}"` : ""}`,
    `Snapshot from ${date}${commit ? ` at ${commit}` : ""}. The code may have changed since, so read it before relying on this.`,
  // This is pasted into an agent, so a name from the code may never pass for a line of its own.
  ].filter(Boolean).map((line) => line.replace(/[\s\p{Cc}]+/gu, " ")).map((line) => (line.length > 300 ? line.slice(0, 299) + "…" : line)).join("\n");
}

/* ---------- elaborations ---------- */
// The paragraphs a step, a part or a piece may keep under "more", in the order they are read.
export const MORE = { what: "What happens", why: "Why", watch: "Watch out" };
// A reason also says where it is given, so that anyone can look it up.
export const paragraphsOf = (more) => Object.entries(MORE).filter(([key]) => more?.[key]).map(([key, name]) => ({ name, text: more[key], ...(key === "why" && more.whyFrom && { from: more.whyFrom }) }));
export const givenIn = (from) => (from.commit ? `the message of commit ${from.commit}` : from.file);

/* ---------- finding elements ---------- */
export function partIdOf(content, id) {
  return content.parts.find((p) => p.id === id || (p.pieces || []).some((x) => x.id === id))?.id;
}
export function placeOf(content, id) {
  for (const p of content.parts) { if (p.id === id) return p; for (const x of p.pieces || []) if (x.id === id) return x; }
}
// Which part each of these steps is sent from, and the parts and connections they use between them.
// An answer goes back along the connection it was asked through, so a connection counts in both directions.
export function routeOf(content, steps) {
  const at = steps.map((s) => partIdOf(content, s.at)), senders = steps.map((s, i) => (s.starts ? at[i] : s.from ? partIdOf(content, s.from) : at[Math.max(0, i - 1)]));
  const used = (c) => at.some((to, i) => (c.from === senders[i] && c.to === to) || (c.from === to && c.to === senders[i]));
  return { senders, parts: new Set([...at, ...senders]), wires: new Set(content.connections.filter(used).map(connId)) };
}
// An element's key is "part:backend", "piece:orders", "conn:website-backend", "flow:order" or "step:order:s1".
export function describe(content, key) {
  const [kind, id, stepId] = key.split(":");
  if (kind === "part") { const p = content.parts.find((x) => x.id === id); return p && { kind, ...p }; }
  if (kind === "piece") { const x = content.parts.flatMap((p) => p.pieces || []).find((y) => y.id === id); return x && { kind, ...x }; }
  if (kind === "conn") { const c = content.connections.find((x) => connId(x) === id); return c && { ...c, kind: "connection", name: `${placeOf(content, c.from).name} to ${placeOf(content, c.to).name}` }; }
  const flow = content.flows.find((f) => f.id === id);
  if (kind === "flow") return flow && { kind, ...flow };
  const step = kind === "step" && flow && flow.steps.find((s) => s.id === stepId);
  return step ? { kind, name: `${flow.name}: ${step.title}`, line: step.text, anchor: step.anchor || placeOf(content, step.at).anchor } : undefined;
}
// Inside an area, keys start with the area's id: "backend/part:api".
export function splitKey(full) { const i = full.indexOf("/"); return i < 0 ? [null, full] : [full.slice(0, i), full.slice(i + 1)]; }
export const joinKey = (area, key) => (area ? area + "/" + key : key);
export function find(atlas, areas, full) {
  const [area, key] = splitKey(full), content = area ? Object.hasOwn(areas, area) && areas[area] : atlas;
  return content ? describe(content, key) : undefined;
}

/* ---------- the tour ---------- */
// What someone new should do next, judged by where they are, so that going their own way never breaks it.
// The place on screen is the flow with the steps it shows now, the step, what is chosen on the map, and whether an elaboration is open.
// `did` remembers what has been done, and belongs to one tour.
export function tourStage(content, { flow, step = 0, chosen, more }, did) {
  if (flow && more && !did.ask) { did.box = did.opened = true; return "opened"; }
  if (did.opened || did.ask) { did.ask = true; return "ask"; }
  if (flow) {
    did.box = true;
    if (step === 0 && !did.next && flow.steps.length > 1) return "next";
    did.next = true;
    if (flow.steps[step].more) return "more";
    if (flow.steps.slice(step).some((s) => s.more)) return "keep";
  } else if (chosen) { did.box = true; return "read"; }
  else if (!did.box) return "box";
  else if (content.flows.length) return "flow";
  did.ask = true;
  return "ask";
}
export function tourStages(content) {
  const deep = content.flows.some((f) => f.steps.some((s) => s.more));
  return ["box", "read", ...(content.flows.length ? ["flow", "next"] : []), ...(deep ? ["more", "opened"] : []), "ask"];
}
// The part and the flow that show the most. An elaboration is best met soon, but not on the first step.
export function tourExample(content) {
  const worth = (p) => (p.role === "work" ? 4 : 0) + (p.more ? 2 : 0) + (p.pieces?.length ? 1 : 0);
  const wait = (f) => { const i = visibleSteps(f, startChoices(f)).findIndex((s, n) => n && s.more); return i < 0 ? Infinity : i; };
  const best = (list, score) => list.reduce((a, b) => (score(b) > score(a) ? b : a), list[0]);
  return { part: best(content.parts, worth), flow: best(content.flows, (f) => -wait(f)) };
}

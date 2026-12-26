// The Question Pool: .atlas/questions.json. The page adds Questions and the agent adds Answers,
// so every change goes through change(), which lets only one of them write at a time.
import { closeSync, existsSync, openSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { folder, prepare, readJson, writeJson } from "./files.mjs";

export const MAX_TEXT = 4000, MAX_ANSWER = 20000;
const fileIn = (dir) => join(dir, "questions.json");

// The file could have come from someone else, so its shape is checked before anything uses it.
const isText = (x, max = 1000) => typeof x === "string" && x.length <= max, isCount = (x) => x === undefined || (Number.isSafeInteger(x) && x > 0);
const isAbout = (a) => a && isText(a.el) && isText(a.name) && isText(a.file) && (a.symbol === undefined || isText(a.symbol));
const isMessage = (m) => m && ["person", "agent"].includes(m.who) && isText(m.text, m.who === "person" ? MAX_TEXT : MAX_ANSWER) && isText(m.at);
const isQuestion = (q) => q && /^q\d{1,9}$/.test(q.id) && isCount(q.turn) && (q.seen === undefined || isText(q.seen, 5000))
  && Array.isArray(q.about) && q.about.every(isAbout) && Array.isArray(q.messages) && q.messages.length > 0 && q.messages.every(isMessage);
const isPool = (p) => p && isCount(p.next) && Array.isArray(p.questions) && p.questions.every(isQuestion);

export function loadPool(dir) {
  if (!existsSync(fileIn(dir))) return { format: 1, questions: [] };
  const pool = readJson(fileIn(dir));
  if (!isPool(pool)) throw new Error(`${fileIn(dir)} does not look like a question file, so it was left alone.`);
  return pool;
}
// A Question waits whenever the person spoke last.
export const isWaiting = (q) => q.messages[q.messages.length - 1].who === "person";

export async function change(root, edit) {
  const dir = prepare(root), lock = join(dir, "questions.lock");
  const since = Date.now();
  for (;;) try { closeSync(openSync(lock, "wx")); break; } catch (e) {
    if (!["EEXIST", "EPERM", "EACCES"].includes(e.code)) throw e;
    if (Date.now() - since > 5000) throw new Error(existsSync(lock) ? "The question file is busy. Try again." : `${dir} cannot be written to: ${e.message}`);
    // A lock this old was left behind by something that crashed.
    try { if (Date.now() - statSync(lock).mtimeMs > 10000) rmSync(lock, { force: true }); } catch { /* It has just gone. */ }
    await new Promise((r) => setTimeout(r, 25));
  }
  try {
    const pool = loadPool(dir), result = edit(pool);
    if (!isPool(pool)) throw new Error("That could not be saved as a question.");
    writeJson(fileIn(dir), pool);
    return result;
  } finally { rmSync(lock, { force: true }); }
}

const clean = (text, max) => {
  if (typeof text !== "string" || !text.trim()) throw new Error("There is no text.");
  if (text.length > max) throw new Error(`The text is ${text.length} characters; keep it to ${max}.`);
  return text.trim();
};
const get = (pool, id) => { const q = pool.questions.find((x) => x.id === id); if (!q) throw new Error(`There is no question "${id}".`); return q; };
const now = () => new Date().toISOString();

export const ask = (root, { about, seen, text }) => { const words = clean(text, MAX_TEXT); return change(root, (pool) => {
  // A number is never used twice, or an answer to a removed question could land on a newer one.
  const n = Math.max(pool.next || 1, ...pool.questions.map((q) => (+q.id.slice(1) || 0) + 1));
  pool.next = n + 1;
  const q = { id: "q" + n, turn: 1, about, ...(seen && { seen }), messages: [{ who: "person", text: words, at: now() }] };
  pool.questions.push(q);
  return q;
}); };
export const followUp = (root, id, text) => { const words = clean(text, MAX_TEXT); return change(root, (pool) => { const q = get(pool, id); say(q, "person", words); return q; }); };
// The agent answers "q3.2": question 3 at its second message. The count only goes up, even when a
// follow-up is removed, so an answer always belongs to exactly the words the agent read.
const turnOf = (q) => q.turn ?? q.messages.length;
const say = (q, who, text) => { q.turn = turnOf(q) + 1; q.messages.push({ who, text, at: now() }); };
export const ticket = (q) => `${q.id}.${turnOf(q)}`;
export const answer = (root, id, text) => { const words = clean(text, MAX_ANSWER); return change(root, (pool) => {
  const q = get(pool, String(id).split(".")[0]);
  if (!isWaiting(q)) throw new Error(`"${q.id}" already has an answer.`);
  if (ticket(q) !== id) throw new Error(`This question is now "${ticket(q)}". Read it again before answering.`);
  say(q, "agent", words);
  return q;
}); };
// Only something still waiting can be removed: a whole new question, or just the latest follow-up.
export const remove = (root, id) => change(root, (pool) => {
  const q = get(pool, id);
  if (!isWaiting(q)) throw new Error(`"${id}" already has an answer, so it is kept.`);
  while (q.messages.length && q.messages[q.messages.length - 1].who === "person") q.messages.pop();
  if (!q.messages.length) pool.questions.splice(pool.questions.indexOf(q), 1);
});
export const poolOf = (root) => loadPool(folder(root));

// The one command the skill uses: node atlas.mjs <command> <codebase folder> [...]
import { execFileSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { allChoices, describe, givenIn, paragraphsOf, sayChoices, visibleSteps } from "../page/content.js";
import { connId } from "../page/layout.js";
import { checkAll, soundsWrong } from "./check.mjs";
import { keyHolders, anchorsOf, atlasFile, folder, loadContent, makeLocator, maskValues, prepare, refuseLinks, writeJson } from "./files.mjs";
import { answer, change, isWaiting, poolOf, ticket } from "./pool.mjs";
import { open } from "./serve.mjs";

const HELP = `node atlas.mjs <command> <codebase folder>

  status      what exists, what changed since, and what is waiting
  start       prepare .atlas/ and keep it out of git
  check       check the content; run after every change
  read        print every statement next to its file, to compare with the code
  masked      print a file with every value that could be a key hidden: node atlas.mjs masked <folder> <file>
  shoot       photograph every page: node atlas.mjs shoot <folder> <folder for pictures>
  open        show the atlas in the browser (keeps running)
  questions   list the waiting questions (--all for every question)
  answer      answer one: node atlas.mjs answer <folder> <q1.1> <answer.txt>
  archive     put the current atlas aside, to begin a fresh one`;

const git = (root, ...args) => { try { return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 64 << 20 }).trim(); } catch { return null; } };

// An Atlas made here is hidden from git. One that git tracks came with the codebase, so someone else may
// have written its questions, and the agent would read them as the person's own.
function refuseForeign(root) {
  refuseLinks(folder(root));
  if (git(root, "ls-files", "--", ":(icase).atlas")) throw new Error(`The .atlas folder in ${root} is part of the repository, so someone else may have written it. It was not read.
If the person made it themselves, they can take it out of git and keep the files with: git rm -r --cached .atlas`);
}
// Text from the content or the pool must not be able to look like another line of this output.
const line = (text) => String(text).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ");

function start(root) {
  prepare(root);
  const inside = git(root, "rev-parse", "--is-inside-work-tree") === "true";
  if (!inside) return "Ready. This folder is not in git, so there is nothing to hide .atlas/ from.";
  if (git(root, "check-ignore", "-q", ".atlas/atlas.json") !== null) return "Ready. Git already ignores .atlas/.";
  // The folder hides itself, so neither the project's own files nor git's are touched.
  const file = join(folder(root), ".gitignore"), before = existsSync(file) ? readFileSync(file, "utf8") : "";
  appendFileSync(file, `${before && !before.endsWith("\n") ? "\n" : ""}*\n`);
  return "Ready. Git now ignores .atlas/, because of a .gitignore inside it. Nothing outside .atlas/ was changed.";
}

// The only way to read a file that holds a key: the values are hidden before anyone sees them.
function masked(root, file) {
  if (!file) throw new Error("Say which file, by its path inside the codebase.");
  const { path, problem } = makeLocator(root)({ file });
  if (problem) throw new Error(problem.replace("anchor", "file"));
  if (statSync(path).isDirectory()) throw new Error(`"${file}" is a folder.`);
  return maskValues(readFileSync(path, "utf8")).split("\n").map((l, i) => `${i + 1}: ${l}`).join("\n");
}

function status(root) {
  const head = git(root, "rev-parse", "--short", "HEAD"), lines = [`Codebase: ${root}`, `Current commit: ${head || (git(root, "rev-parse", "--git-dir") === null ? "none (not in git)" : "none (nothing committed yet)")}`];
  const keys = keyHolders(root);
  if (keys.length) lines.push(line(`Code that seems to hold a real key, so print it only with every value masked: ${keys.slice(0, 20).join(", ")}${keys.length > 20 ? ` and ${keys.length - 20} more` : ""}`));
  if (!existsSync(atlasFile(root))) return [...lines, "Atlas: none yet. Make one."].join("\n");
  const { atlas, areas } = loadContent(folder(root)), broken = checkAll(atlas, areas, null).bad.length, snap = atlas?.snapshot || {};
  if (broken) return [...lines, `Atlas: unfinished, with ${broken} ${broken === 1 ? "problem" : "problems"}.`, "Suggestion: run the check and fix what it lists."].join("\n");
  lines.push(line(`Atlas: ${atlas.name}, made ${snap.date || "on an unknown date"}${snap.commit ? " at " + snap.commit : ""}`), `Areas explored further: ${Object.keys(areas).join(", ") || "none"}`);
  const all = [atlas, ...Object.values(areas)].flatMap((c) => [...c.parts, ...c.parts.flatMap((p) => p.pieces || []), ...c.connections, ...c.flows.flatMap((f) => f.steps)]);
  lines.push(`Elaborations: ${all.filter((x) => x.more).length || "none yet"}`);
  const unproven = all.filter((x) => x.why).length + all.filter((x) => x.more?.why && !x.more.whyFrom).length;
  if (unproven) lines.push(`Reasons without a source: ${unproven}`);
  const waiting = poolOf(root).questions.filter(isWaiting).length;
  lines.push(`Questions waiting: ${waiting}`);
  const anchors = anchorsOf([atlas, ...Object.values(areas)]), locate = makeLocator(root), gone = anchors.filter((a) => locate(a).problem);
  const known = /^[0-9a-f]{4,40}$/i.test(snap.commit || "") && git(root, "cat-file", "-e", snap.commit + "^{commit}") !== null;
  const changed = known ? (git(root, "diff", "--name-only", "--relative", snap.commit) || "").split("\n").filter(Boolean) : null;
  // Without a commit to compare with, a file counts as changed if it was saved after the content was.
  const made = statSync(atlasFile(root)).mtimeMs, newer = (f) => { try { return statSync(join(root, f)).mtimeMs > made; } catch { return false; } };
  const touched = [...new Set(anchors.map((a) => a.file))].filter((f) => (changed ? changed.some((c) => c === f || c.startsWith(f + "/")) : newer(f)));
  lines.push(`Files changed since: ${changed ? changed.length : "unknown, because the atlas has no commit to compare with"}`, `Changed files the atlas points to: ${touched.length ? line(touched.join(", ")) : "none"}`);
  lines.push(`Anchors that no longer lead anywhere: ${gone.length} of ${anchors.length}`);
  const share = gone.length / Math.max(1, anchors.length);
  lines.push("Suggestion: " + (share > .3 ? "start fresh, because much of the code it describes has moved or gone. Ask the person first."
    : touched.length || gone.length ? "update what changed. Ask the person first."
      : changed?.length ? "nothing to update, unless the files that changed added something important." : "nothing to update."));
  return lines.join("\n");
}

function check(root) {
  const { atlas, areas } = loadContent(folder(root)), { bad, anchors, paths, crossings } = checkAll(atlas, areas, root);
  if (bad.length) { process.exitCode = 1; return `${bad.length} to fix:\n${bad.map((b) => "- " + line(b)).join("\n")}`; }
  const odd = [atlas, ...Object.values(areas)].flatMap(soundsWrong);
  return `Nothing is broken: ${anchors} anchors are real, ${paths} flow paths follow real connections, and every map can be drawn. ${crossings.length ? `Arrows cross ${crossings.length === 1 ? "once" : `${crossings.length} times`}, which is allowed: ${crossings.map((c) => c.join(" and ")).join("; ")}.${crossings.length > 3 ? " To have fewer, drop a connection that a newcomer would not miss and that no flow uses." : " Leave them: never drop a true connection for this."}` : "No arrows cross."}${odd.length ? `\nThese sentences may describe a fault without saying so. Decide for each by the two lists under "Possible bugs" in CONTENT.md: a possible bug, a recorded choice (say which), or only odd or normal, which stays as it is.\n${odd.map((o) => line(`- [${o.id}] ${o.said}`)).join("\n")}` : ""}
This does not show that any sentence is true. Compare every statement with the code: run "read" to list them.`;
}

// Every statement as a reader meets it, so that none is skipped when comparing it with the code.
function read(root) {
  const { atlas, areas } = loadContent(folder(root)), { bad } = checkAll(atlas, areas, null);
  if (bad.length) return check(root);
  const out = [], plain = (t) => t.replace(/\{[\w-]+\|([^}]+)\}/g, "$1"), put = (...bits) => out.push(line(bits.filter(Boolean).join(" ")));
  const file = (x) => (x.anchor ? `(${x.anchor.file}${x.anchor.symbol ? "#" + x.anchor.symbol : ""})` : "");
  const elaborate = (x, indent) => { for (const { name, text, from } of paragraphsOf(x.more)) out.push(line(`${indent}${name}: ${plain(text)}${from ? ` [given in ${givenIn(from)}: "${from.quote}"]` : ""}`)); };
  for (const [area, c] of [["", atlas], ...Object.entries(areas)]) {
    put(`# ${area ? "Area " + area : "Atlas"}: ${c.name}.`, plain(c.line), c.notCovered && "Not shown: " + plain(c.notCovered));
    for (const p of c.parts) {
      put(`- [${p.id}] Part ${p.name}, ${p.role}: ${p.does}.`, plain(p.line), p.why && plain(p.why), file(p));
      elaborate(p, "  ");
      for (const x of p.pieces || []) { put(`  - [${x.id}] Piece ${x.name}:`, plain(x.line), x.why && plain(x.why), file(x)); elaborate(x, "    "); }
    }
    for (const k of c.connections) put(`- [${connId(k)}] Arrow ${describe(c, "conn:" + connId(k)).name}, "${k.label}":`, plain(k.line), k.why && plain(k.why), file(k));
    for (const f of c.flows) {
      put(`## Flow ${f.name}: ${plain(f.line)}`, file(f));
      const told = new Set(), elaborated = new Set();
      for (const choices of allChoices(f)) {
        const shown = visibleSteps(f, choices), same = shown.map((s) => s.id).join();
        // Choices that lead to the same steps are listed once.
        if (told.has(same)) continue;
        told.add(same);
        put(`### ${sayChoices(f, choices) || "The usual case"}`);
        shown.forEach((s, i) => {
          const from = describe(c, "part:" + s.from) || describe(c, "piece:" + s.from), at = describe(c, "part:" + s.at) || describe(c, "piece:" + s.at);
          put(`${i + 1}. [${f.id}/${s.id}] ${from ? from.name + " to " : ""}${at.name}${s.carries ? `, carrying "${s.carries}"` : ""}${s.starts ? ", starting by itself" : ""}${s.bad ? ", going wrong" : ""}: ${s.title}.`, plain(s.text), file(s.anchor ? s : at));
          // Many ways through a flow share a step, but its elaboration is the same in each.
          if (!elaborated.has(s)) elaborate(s, "   ");
          elaborated.add(s);
        });
      }
    }
  }
  return out.join("\n");
}

function questions(root, all) {
  const list = poolOf(root).questions.filter((q) => all || isWaiting(q));
  if (!list.length) return all ? "No questions yet." : "No questions are waiting.";
  return list.map((q) => [
    `== ${ticket(q)}${isWaiting(q) ? "" : " (answered)"}`,
    line(`About: ${q.about.length ? q.about.map((a) => `${a.name} [${a.el}] ${a.file}${a.symbol ? "#" + a.symbol : ""}`).join("; ") : "the whole codebase"}`),
    ...(q.seen ? [line(`While looking at: ${q.seen}`)] : []),
    ...q.messages.map((m) => `${m.who === "person" ? "Person" : "Answer"}: ${JSON.stringify(m.text)}`),
  ].join("\n")).join("\n\n");
}

// Puts the current Atlas and its answered Questions aside. Waiting ones stay for the fresh Atlas.
async function archive(root) {
  const dir = prepare(root), { atlas } = loadContent(dir), snap = atlas.snapshot || {};
  const base = [snap.date, snap.commit].filter(Boolean).join("-").replace(/[^\w.-]/g, "") || "atlas";
  let name = base;
  for (let i = 2; existsSync(join(dir, "old", name)); i++) name = `${base}-${i}`;
  const target = join(dir, "old", name);
  mkdirSync(target, { recursive: true });
  let kept = 0;
  await change(root, (pool) => {
    const done = pool.questions.filter((q) => !isWaiting(q));
    writeJson(join(target, "questions.json"), { ...pool, questions: done });
    pool.questions = pool.questions.filter(isWaiting);
    kept = pool.questions.length;
    renameSync(atlasFile(root), join(target, "atlas.json"));
    if (existsSync(join(dir, "areas"))) renameSync(join(dir, "areas"), join(target, "areas"));
  });
  return `Put aside in ${target}. ${kept} waiting ${kept === 1 ? "question stays" : "questions stay"} for the new atlas.`;
}

async function main([command, where, ...rest]) {
  if (!command || !where) { console.log(HELP); process.exitCode = command ? 2 : 0; return; }
  const root = resolve(where);
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`"${where}" is not a folder.`);
  refuseForeign(root);
  if (command === "status") return console.log(status(root));
  if (command === "start") return console.log(start(root));
  if (command === "check") return console.log(check(root));
  if (command === "read") return console.log(read(root));
  if (command === "masked") return console.log(masked(root, rest[0]));
  // Loaded only when asked for, because it needs a browser.
  if (command === "shoot") return void await import("./shoot.mjs");
  if (command === "questions") return console.log(questions(root, rest.includes("--all")));
  if (command === "archive") return console.log(await archive(root));
  if (command === "answer") {
    if (!rest[0]) throw new Error("Say which question, such as q1.1, and which file holds the answer.");
    const q = await answer(root, rest[0], readFileSync(rest[1] ?? 0, "utf8"));
    return console.log(`Answered ${q.id}. ${poolOf(root).questions.filter(isWaiting).length} still waiting.`);
  }
  if (command === "open") {
    const { atlas, areas } = loadContent(folder(root)), { bad } = checkAll(atlas, areas, null);
    if (bad.length) { process.exitCode = 1; return console.log(check(root)); }
    // An Atlas is a snapshot, so moved code is worth saying but does not stop it from opening.
    const locate = makeLocator(root), moved = anchorsOf([atlas, ...Object.values(areas)]).filter((a) => locate(a).problem).length;
    if (moved) console.log(`${moved} ${moved === 1 ? "anchor no longer leads" : "anchors no longer lead"} anywhere, because the code has changed since.`);
    const { url, already } = await open(root);
    return console.log(`${already ? "Already open" : "Open"} at ${url}`);
  }
  throw new Error(`There is no command "${command}".\n\n${HELP}`);
}
main(process.argv.slice(2)).catch((e) => { console.error(e.message); process.exitCode = 1; });

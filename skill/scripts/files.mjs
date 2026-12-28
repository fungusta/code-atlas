// Where an Atlas lives inside a codebase, and how anchors are looked up. Never writes outside .atlas/.
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, join, relative, resolve } from "node:path";

export const folder = (root) => join(root, ".atlas");
export const atlasFile = (root) => join(folder(root), "atlas.json");

// A codebase from elsewhere could bring its own .atlas/ holding links, and those could lead reads and
// writes to other places on the computer. An Atlas never needs a link, so one anywhere in it is refused.
export function refuseLinks(dir) {
  const refuse = (path) => { throw new Error(`${path} is a link to another place, so this atlas will not be used.`); };
  const info = lstatSync(dir, { throwIfNoEntry: false });
  if (info?.isSymbolicLink()) refuse(dir);
  // The listing itself says what is a link, so a lock file that goes away meanwhile does no harm.
  if (info?.isDirectory()) for (const x of readdirSync(dir, { withFileTypes: true })) {
    if (x.isSymbolicLink()) refuse(join(dir, x.name));
    if (x.isDirectory()) refuseLinks(join(dir, x.name));
  }
}
export function prepare(root) {
  if (!existsSync(root) || !statSync(root).isDirectory()) throw new Error(`"${root}" is not a folder.`);
  const dir = folder(root);
  refuseLinks(dir);
  mkdirSync(dir, { recursive: true });
  return dir;
}
export function readJson(file) {
  let text;
  try { text = readFileSync(file, "utf8"); } catch (e) { throw new Error(e.code === "ENOENT" ? `${file} does not exist yet.` : `${file} could not be read: ${e.message}`); }
  try { return JSON.parse(text); } catch (e) { throw new Error(`${file} is not valid JSON: ${e.message}`); }
}
export function writeJson(file, value) {
  const draft = `${file}.${process.pid}.tmp`;
  // "wx" only ever makes a new file, so nothing already there is written through.
  rmSync(draft, { force: true });
  writeFileSync(draft, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
  // Windows can briefly refuse while another program is reading the file.
  for (let i = 0; ; i++) try { renameSync(draft, file); return; } catch (e) {
    if (i > 20 || !["EPERM", "EACCES", "EBUSY"].includes(e.code)) { rmSync(draft, { force: true }); throw e; }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
  }
}

// Loads one Atlas folder: the main content, plus one file for each area that was explored further.
export function loadContent(dir) {
  const atlas = readJson(join(dir, "atlas.json")), areas = {}, more = join(dir, "areas");
  if (existsSync(more)) for (const name of readdirSync(more).filter((n) => /^[a-z][a-z0-9-]*\.json$/.test(n)).sort()) areas[name.slice(0, -5)] = readJson(join(more, name));
  // An area may leave its flows out; everything else may then count on the list being there.
  for (const a of Object.values(areas)) if (a && typeof a === "object") a.flows ??= [];
  return { atlas, areas };
}
export function contentStamp(dir) {
  const files = [join(dir, "atlas.json")], more = join(dir, "areas");
  if (existsSync(more)) files.push(...readdirSync(more).filter((n) => n.endsWith(".json")).sort().map((n) => join(more, n)));
  return files.map((f) => { try { const s = statSync(f); return `${basename(f)}:${s.mtimeMs}:${s.size}`; } catch { return basename(f) + ":none"; } }).join("|");
}
export function oldNames(root) {
  const dir = join(folder(root), "old");
  return existsSync(dir) ? readdirSync(dir).filter((n) => /^[\w.-]+$/.test(n) && existsSync(join(dir, n, "atlas.json"))).sort().reverse() : [];
}

/* ---------- anchors ---------- */
// Every anchor in the main content and its areas. Only for content that passed the check.
export const anchorsOf = (contents) => contents.flatMap((c) => [...c.parts.flatMap((p) => [p, ...(p.pieces || [])]), ...c.connections, ...c.flows, ...c.flows.flatMap((f) => f.steps)]).map((x) => x.anchor).filter(Boolean);

// Files that may hold secrets are never opened, not even to look for a symbol.
const SECRET = /^\.env(\.|$)|\.(pem|key|p12|pfx|p8|keystore|jks|mobileprovision)$|^(id_rsa|id_ed25519)|^(credentials|secrets?)(\.(json|ya?ml|toml|ini|txt))?$|^\.(npmrc|netrc|pypirc)$/i;
const EXAMPLE_ENV = /^\.env\.(example|sample|template)$/i;

// Ordinary code that seems to hold a real key, by name only, so that nobody has to open it to find out.
const KEY = /(?:secret|api_?key|private_?key|access_?key|token(?!iz)|passw(?:or)?d)\w*["']?\s*[:=]\s*["'`]([A-Za-z0-9+/=_.-]{20,})["'`]/gi;
const PRETEND = /your|example|sample|placeholder|change|dummy|fake|test|x{4}|\.\.\./i;
const SKIP = /^(node_modules|\.git|\.atlas|dist|build|vendor|\.venv|venv|__pycache__|\.next|target|Pods)$/;
export function keyHolders(root) {
  const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? (SKIP.test(x.name) ? [] : walk(join(dir, x.name))) : x.isFile() ? [join(dir, x.name)] : []));
  let files;
  try { files = execFileSync("git", ["-C", root, "ls-files", "-z", "-co", "--exclude-standard"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 1 << 28 }).split("\0").filter(Boolean); }
  catch { files = walk(""); }
  return files.map((f) => f.replaceAll("\\", "/")).filter((f) => {
    if (SECRET.test(basename(f)) || /(^|\/)(tests?|__tests__|fixtures?)\/|[._]test\.|test_|\.lock$|-lock\./i.test(f)) return false;
    try {
      const info = lstatSync(join(root, f));
      if (!info.isFile() || info.size > 1e6) return false;
      // A real key mixes letters and numbers without forming words.
      return [...readFileSync(join(root, f), "utf8").matchAll(KEY)].some(([, v]) => (v.match(/\d/g) || []).length >= 4 && /[a-z]/i.test(v) && new Set(v).size >= 8 && !PRETEND.test(v));
    } catch { return false; }
  });
}

// Hides the values in code, so that a file which holds a key can be explained without anyone reading the key.
// It would rather hide too much: a hidden word costs a little, a shown key has to be replaced.
const HIDDEN = "[masked]", NAMED = "(?:secret|(?:api|private|access|signing|encryption)[_-]?key|token(?!iz)|passw(?:or)?d|passphrase|pwd|credential|auth(?!ors?\\b))[\\w-]{0,60}[\"'`]?\\s{0,20}(?::\\s{0,20}[\\w<>|]{1,40}\\s{0,20}(?==))?[:=]{1,3}>?\\s{0,20}";
const VALUES = [
  // A private key in several lines. Each line stays a line, so that the numbers still fit.
  [/-----BEGIN [A-Z ]*PRIVATE KEY[\s\S]*?(?:-----END [A-Z ]*-----|$)/g, (all) => all.replace(/[^\n]+/g, HIDDEN)],
  // Whatever is given to a name such as "password": in quotes, as the rest of a settings line, or holding a number.
  [new RegExp(`(${NAMED})(["'\`])((?:\\\\.|(?!\\2)[^\\\\\\n])+)`, "gi"), (all, name, quote) => name + quote + HIDDEN],
  [new RegExp(`(${NAMED})([^\\s"'\`(){}\\[\\],;]+)(?=[^\\S\\n]*\\r?$)`, "gim"), (all, name) => name + HIDDEN],
  [new RegExp(`(${NAMED})(?=[^\\s"'\`(){}\\[\\],;]*\\d)[^\\s"'\`(){}\\[\\],;]+`, "gi"), (all, name) => name + HIDDEN],
  [/\b(bearer|basic)[^\S\n]+[\w+/=.~-]{8,}/gi, (all, kind) => `${kind} ${HIDDEN}`],
  [/(:\/\/[^\s/:@"'`]{0,200}:)[^\s/@"'`]+(?=@)/g, (all, before) => before + HIDDEN],
  // Anything long that mixes letters and numbers, wherever it stands.
  [/[\w+/=~-]{16,}/g, (all) => (/\d/.test(all) && /[a-z]/i.test(all) ? HIDDEN : all)],
  // A quoted text without spaces that is long, or holds a number. A web address says what the code talks to, and its secret bits are hidden above.
  [/(["'`])([^\s"'`]{8,})\1/g, (all, quote, text) => (!/^(?:https?:\/\/|\.{0,2}\/)/.test(text) && (/\d/.test(text) || /^[\w+/=~-]{20,}$/.test(text)) ? quote + HIDDEN + quote : all)],
];
export const maskValues = (text) => VALUES.reduce((t, [pattern, hide]) => t.replace(pattern, hide), text);

/* ---------- reasons ---------- */
// The same words, however they are wrapped, commented, emphasised or quoted.
const plainWords = (text) => text.split("\n").map((l) => l.replace(/^\s*(?:\/\*+|\*+\/?|\/\/[/!]?|#+!?|--+|;+|%+|<!--|>|"""|''')\s?/, "")).join(" ")
  .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[*_`]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

// Looks up the words that a reason rests on. Returns what is wrong, or null if they are really there.
export function makeWitness(root) {
  const locate = makeLocator(root), texts = new Map();
  const kept = (key, get) => { if (!texts.has(key)) texts.set(key, plainWords(get())); return texts.get(key); };
  return (from) => {
    const { file, commit, quote } = from && typeof from === "object" ? from : {};
    if (typeof quote !== "string" || (typeof file === "string") === (typeof commit === "string")) return `"whyFrom" must be like {"file": "src/app.py", "quote": "the exact words that give the reason"}, or have "commit" instead of "file"`;
    const words = plainWords(quote);
    if (words.split(" ").length < 4) return `the quote "${quote}" needs at least 4 words, enough to show the reason`;
    if (typeof commit === "string") {
      let text = null;
      if (/^[0-9a-f]{4,40}$/i.test(commit)) try { text = kept("commit " + commit, () => execFileSync("git", ["-C", root, "show", "-s", "--format=%B", commit + "^{commit}"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })); } catch { /* reported below */ }
      if (text === null) return `there is no commit "${commit}"`;
      return text.includes(words) ? null : `the quote "${quote}" was not found in the message of commit ${commit}`;
    }
    const { path, problem } = locate({ file });
    if (problem) return problem.replace(/\.$/, "");
    if (statSync(path).isDirectory()) return `"${file}" is a folder, so it cannot be quoted`;
    return kept(path, () => readFileSync(path, "utf8")).includes(words) ? null : `the quote "${quote}" was not found in ${file}`;
  };
}

export function makeLocator(root) {
  const base = realpathSync(root), texts = new Map();
  const outside = (p) => { const r = relative(base, p); return r.startsWith("..") || isAbsolute(r); };
  return (anchor) => {
    const { file, symbol } = anchor, path = resolve(base, file);
    if (isAbsolute(file) || outside(path)) return { problem: `the anchor "${file}" is outside the codebase.` };
    if (!existsSync(path)) return { problem: `the anchor "${file}" does not exist.` };
    const real = realpathSync(path);
    if (outside(real)) return { problem: `the anchor "${file}" leads outside the codebase.` };
    if ([path, real].some((p) => SECRET.test(basename(p)) && !EXAMPLE_ENV.test(basename(p)))) return { problem: `the anchor "${file}" may hold secrets, so an Atlas must not point to it.` };
    if (!symbol) return { path };
    if (statSync(real).isDirectory()) return { problem: `"${file}" is a folder, so it cannot have the symbol "${symbol}".` };
    if (!texts.has(real)) texts.set(real, readFileSync(real, "utf8"));
    const text = texts.get(real), word = `(?<![\\w$])${String(symbol).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w$])`;
    // Prefer the line that defines the symbol over one that only mentions it.
    const at = [new RegExp(`(?:def|class|func|function|const|let|var|struct|enum|protocol|interface|type|fn|trait|extension)\\s+${word}`), new RegExp(word)].map((r) => text.search(r)).find((i) => i >= 0);
    return at === undefined ? { problem: `"${symbol}" was not found in ${file}.` } : { path, line: text.slice(0, at).split("\n").length };
  };
}

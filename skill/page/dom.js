// Small helpers for building the page. Text is always added as plain text, never as HTML.
import { givenIn, paragraphsOf, partIdOf } from "./content.js";

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const calm = matchMedia("(prefers-reduced-motion: reduce)");

function fill(n, attrs, kids) {
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === "style") for (const [p, x] of Object.entries(v)) p.startsWith("--") ? n.style.setProperty(p, x) : (n.style[p] = x);
    else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.flat().filter((k) => k !== undefined && k !== null && k !== false));
  return n;
}
export const el = (tag, attrs = {}, ...kids) => fill(document.createElement(tag), attrs, kids);
export const svg = (tag, attrs = {}, ...kids) => fill(document.createElementNS("http://www.w3.org/2000/svg", tag), attrs, kids);

const PALETTE = [["#F6C453", "#7A5200"], ["#7CC08D", "#14552B"], ["#AFA2E3", "#3F2F86"], ["#F29A86", "#7D2413"], ["#8FC6E8", "#0B4A70"], ["#CBD571", "#4C530B"], ["#F4A9C7", "#85204F"], ["#D3BF9F", "#5A4427"], ["#8ED1C6", "#0F4F47"]];
// Only parts have a colour. Flows had one too, and looked as if they belonged to the part with a similar one.
export const partColour = (content, id) => PALETTE[Math.max(0, content.parts.findIndex((p) => p.id === id)) % PALETTE.length];

const coded = (t) => t.split(/(`[^`\n]+`)/).map((x) => (/^`[^`]+`$/.test(x) ? el("code", {}, x.slice(1, -1)) : x));

// "{backend|the server}" becomes words in that part's colour that can be selected, and `x` becomes code.
export function rich(content, text) {
  const out = [];
  let from = 0;
  for (const m of text.matchAll(/\{([\w-]+)\|([^}]+)\}/g)) {
    const part = partIdOf(content, m[1]);
    out.push(...coded(text.slice(from, m.index)), el("span", { class: "word", "data-el": (part === m[1] ? "part:" : "piece:") + m[1], style: { color: partColour(content, part)[1] } }, m[2]));
    from = m.index + m[0].length;
  }
  return [...out, ...coded(text.slice(from))];
}

// An elaboration stays closed until someone asks for it. Pointing at the button gives a peek, and pressing it keeps the elaboration open.
export const moreButton = (open, peek, onToggle) => el("button", { class: "morebutton" + (peek ? " peek" : ""), "aria-expanded": String(open), onclick: onToggle }, open ? "Show less" : "Elaborate more", icon("M5 8L10 13L15 8"));
export const closeButton = (onClose) => el("button", { class: "close ui", "aria-label": "Close", title: "Close (Esc)", onclick: onClose }, icon("M5 5L15 15M15 5L5 15"));
export const moreText = (content, more) => paragraphsOf(more).map(({ name, text, from }) => el("div", {}, el("b", {}, name), el("p", {}, rich(content, text)), from && el("p", { class: "src", title: `“${from.quote}”` }, "Given in ", ...breakable(givenIn(from)))));

const icon = (d) => svg("svg", { class: "icon", viewBox: "0 0 20 20", "aria-hidden": "true" }, svg("path", { d }));
const COPY = "M7 7V4.5A1.5 1.5 0 0 1 8.5 3H15.5A1.5 1.5 0 0 1 17 4.5V11.5A1.5 1.5 0 0 1 15.5 13H13M4.5 7H11.5A1.5 1.5 0 0 1 13 8.5V15.5A1.5 1.5 0 0 1 11.5 17H4.5A1.5 1.5 0 0 1 3 15.5V8.5A1.5 1.5 0 0 1 4.5 7Z";
// `onCopy` says whether it worked. The button then shows a tick for a moment, where the person is already looking.
export function copyButton(what, onCopy) {
  const button = el("button", { class: "copy", "aria-label": `Copy reference to this ${what}`, title: `Copy a few lines to paste into Claude Code, so that it knows you mean this ${what}` }, icon(COPY), "Copy reference");
  let timer;
  button.onclick = async () => {
    if (!await onCopy()) return;
    button.classList.add("done"); button.firstChild.replaceWith(icon("M4 10.5L8.5 15L16.5 5.5"));
    clearTimeout(timer); timer = setTimeout(() => { button.classList.remove("done"); button.firstChild.replaceWith(icon(COPY)); }, 1600);
  };
  return button;
}
// Back and Next, on the step itself. Nothing comes after the last step, so it leads back to the map. "ui" keeps them working while someone is selecting something to ask about.
export const stepButtons = (step, last, onStep, onMap) => el("div", { class: "turn ui" },
  step > 0 && el("button", { id: "prev", title: "Go to the previous step (left arrow key)", onclick: () => onStep(step - 1) }, icon("M16 10H4M9 5L4 10L9 15"), "Back"),
  step < last ? el("button", { id: "next", title: "Go to the next step (right arrow key)", onclick: () => onStep(step + 1) }, "Next", icon("M4 10H16M11 5L16 10L11 15"))
    : el("button", { id: "tomap", onclick: onMap }, "Return to map"));

// Answers may hold paragraphs, "- " lists, `code` and ``` blocks. Nothing else has a special meaning.
export function answerText(text) {
  return text.split(/^```.*$/m).flatMap((chunk, i) => (i % 2 ? [el("pre", {}, chunk.replace(/^\n|\n$/g, ""))]
    : chunk.trim().split(/\n\s*\n/).filter(Boolean).flatMap((para) => {
      const out = []; let list = null;
      for (const line of para.split("\n")) {
        const item = line.match(/^\s*[-*] (.*)/);
        if (item) { if (!list) out.push(list = el("ul")); list.append(el("li", {}, coded(item[1]))); }
        else if (list || !out.length) { list = null; out.push(el("p", {}, coded(line))); }
        else out[out.length - 1].append(" ", ...coded(line));
      }
      return out;
    })));
}

// A file's name, with as many of its folders as it takes to tell it from the Atlas's other files.
function shortName(state, file) {
  const others = Object.keys(state.lines).map((k) => k.slice(0, k.lastIndexOf("#"))).filter((f) => f !== file), bits = file.split("/");
  let n = 1;
  while (n < bits.length && others.some((f) => ("/" + f).endsWith("/" + bits.slice(-n).join("/")))) n++;
  return bits.slice(-n).join("/");
}
// Long file names may break between their words, never inside one unless a word is too long by itself.
const breakable = (name) => name.split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[/_-])|(?=[.+])/).flatMap((bit, i) => i ? [el("wbr"), bit] : [bit]);
// `short` shows only the file's name, for tight places.
export function sourceLink(state, anchor, short) {
  const file = anchor.file, line = state.lines[`${file}#${anchor.symbol || ""}`], name = short ? shortName(state, file) : file + (anchor.symbol ? `, ${anchor.symbol}` : "");
  if (line === undefined) return el("span", { class: "src" }, state.viewing ? name : `${name} (moved since this atlas was made)`);
  const href = "vscode://file/" + encodeURI(`${state.root}/${file}`).replace(/[?#]/g, encodeURIComponent) + (line ? ":" + line : "");
  return el("a", { class: "src", href, title: `Open ${file} in VS Code` }, ...breakable(name));
}

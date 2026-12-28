// The Map: blocks joined by straight arrows. Positions come from layout.js.
import { describe } from "./content.js";
import { $, $$, el, partColour, svg } from "./dom.js";
import { SMALLEST, connId, layoutMap } from "./layout.js";

const px = (b) => ({ left: b.x + "px", top: b.y + "px", width: b.w + "px", height: b.h + "px" });
const kept = new WeakMap();
// Whether someone zoomed in on a map that is too small to read when all of it is shown.
let near = false;

// `onChoose` is told which element was clicked, or null for the background. `canOpen` says which parts have a map of their own.
export function drawMap(host, content, { chosen, onChoose, canOpen }) {
  if (!kept.has(content)) kept.set(content, layoutMap(content));
  const map = kept.get(content), sheet = el("div", { class: "sheet", style: { width: map.width + "px", height: map.height + "px" } });
  const tip = (id) => svg("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 11, markerHeight: 11, orient: "auto", markerUnits: "userSpaceOnUse" }, svg("path", { d: "M0,0L10,5L0,10Z" }));
  const lines = svg("svg", { width: map.width, height: map.height }, svg("defs", {}, tip("tip"), tip("tip-on")));
  sheet.append(lines);
  for (const c of content.connections) {
    const id = connId(c), w = map.wires[id], key = "conn:" + id;
    if (!w) continue;
    const d = "M" + w.path.map((p) => p.join()).join("L");
    lines.append(svg("path", { d, class: "wire", "data-wire": id }), svg("path", { d, class: "grab", "data-el": key, tabindex: 0, role: "button", "aria-label": `${describe(content, key).name}: ${c.label}` }));
    if (w.label) sheet.append(el("span", { class: "say", "data-wire": id, style: { ...px(w.label), textAlign: w.label.align } }, w.label.lines.join("\n")));
  }
  for (const p of content.parts) {
    const b = map.boxes[p.id], [fill, ink] = partColour(content, p.id);
    sheet.append(el("div", { class: "box", "data-part": p.id, style: { ...px(b), "--fill": fill, "--ink": ink } },
      el("button", { class: "head", "data-el": "part:" + p.id, style: { height: b.head + "px" } }, el("b", {}, p.name, canOpen(p.id) && el("i", { class: "more", title: "Has a map of its own" })), b.does.map((t) => el("span", {}, t))),
      (p.pieces || []).map((x) => el("button", { class: "piece", "data-el": "piece:" + x.id }, x.name, canOpen(x.id) && el("i", { class: "more", title: "Has a map of its own" })))));
  }
  host.replaceChildren(sheet);

  const mark = (key) => {
    let wires = null, parts = null;
    if (key) {
      const [kind, id] = key.split(":"), part = kind === "piece" ? content.parts.find((p) => p.pieces?.some((x) => x.id === id)).id : id;
      const mine = content.connections.filter((c) => (kind === "conn" ? connId(c) === id : c.from === part || c.to === part));
      wires = new Set(mine.map(connId)); parts = new Set([...(kind === "conn" ? [] : [part]), ...mine.flatMap((c) => [c.from, c.to])]);
    }
    light(parts, wires);
    for (const n of $$("[data-el]", sheet)) n.classList.toggle("chosen", n.dataset.el === chosen);
  };
  // Everything but these parts and connections fades. Without any, nothing does.
  const light = (parts, wires) => {
    for (const n of $$("[data-part]", sheet)) n.classList.toggle("off", !!parts && !parts.has(n.dataset.part));
    for (const n of $$("[data-wire]", sheet)) { const on = !!wires && wires.has(n.dataset.wire); n.classList.toggle("on", on); n.classList.toggle("off", !!wires && !on); }
  };
  const fit = () => {
    // All of the map is shown, however small that makes it. Where that is too small to read, it can be zoomed in on.
    const room = host.getBoundingClientRect(), all = Math.max(.1, Math.min(1.1, (room.width - 16) / map.width, (room.height - 8) / map.height)), k = near ? Math.max(SMALLEST, all) : all;
    zoom.hidden = all >= SMALLEST;
    zoom.textContent = near ? "Show all" : "Zoom in";
    // Scaling does not change the room an element takes up, so give the difference back.
    sheet.style.margin = `0 ${map.width * (k - 1)}px ${map.height * (k - 1)}px 0`;
    sheet.style.transform = `translate(${Math.max(0, (room.width - map.width * k) / 2)}px,${Math.max(0, (room.height - map.height * k) / 2)}px) scale(${k})`;
  };
  const zoom = $("#zoom");
  zoom.onclick = () => {
    near = !near; fit();
    const around = ($(".chosen", sheet) || sheet).getBoundingClientRect(), view = host.getBoundingClientRect();
    host.scrollBy((around.left + around.right - view.left - view.right) / 2, (around.top + around.bottom - view.top - view.bottom) / 2);
  };
  host.onclick = (e) => onChoose(e.target.closest("[data-el]")?.dataset.el || null);
  host.onkeydown = (e) => { if (["Enter", " "].includes(e.key) && e.target.matches(".grab")) { e.preventDefault(); onChoose(e.target.dataset.el); } };
  host.onpointerover = (e) => { if (!chosen) mark(e.target.closest("[data-el]")?.dataset.el); };
  host.onpointerleave = () => mark(chosen);
  mark(chosen); fit();
  return { resize: fit, trace: (route) => (route ? light(route.parts, route.wires) : mark(chosen)) };
}

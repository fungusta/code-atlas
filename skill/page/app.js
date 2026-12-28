// Ties the page together: what is on screen, where you are, and keeping up with new Answers.
import { describe, joinKey, partIdOf, referenceTo, routeOf, splitKey, startChoices, visibleSteps } from "./content.js";
import { $, copyButton, el, moreButton, moreText, rich, sourceLink } from "./dom.js";
import { makeAsk } from "./ask.js";
import { drawFlow } from "./flow.js";
import { ROLES } from "./layout.js";
import { drawMap } from "./map.js";

const state = { atlas: null, areas: {}, lines: {}, questions: [], old: [], root: "", stamp: "", viewing: null, area: null, flow: null, step: 0, chosen: null, choices: {}, more: false, peek: false };
const content = () => (state.area ? state.areas[state.area] : state.atlas);
const flowNow = () => content().flows.find((f) => f.id === state.flow);
const choicesFor = (flow) => (state.choices[joinKey(state.area, flow.id)] ??= startChoices(flow));
const nameOfArea = (id) => (describe(state.atlas, "part:" + id) || describe(state.atlas, "piece:" + id)).name;
let view = { resize() {} }, stopped = false;

const place = () => [state.area, state.flow, state.step, state.chosen].join("|"), page = () => [state.area, state.flow].join("|");

// `arrived` means the browser is already there, by its own Back or Forward button or by a link.
function go(change, moved, arrived) {
  const before = place(), left = page();
  Object.assign(state, change);
  if (state.area && !state.areas[state.area]) Object.assign(state, { area: null, flow: null, chosen: null });
  const flow = state.flow && flowNow();
  if (!flow) state.flow = null; else state.step = Math.max(0, Math.min(state.step, visibleSteps(flow, choicesFor(flow)).length - 1));
  if (state.chosen && !describe(content(), state.chosen)) state.chosen = null;
  // An elaboration belongs to one place, so it closes on the way to another.
  if (place() !== before) { state.more = false; endPeek(); }
  // Each map and each flow is a page of its own to the browser's Back button. The steps of a flow share one, or leaving a flow would take a press for every step.
  history[arrived || page() === left ? "replaceState" : "pushState"]({ chosen: state.chosen }, "", "#" + [state.area || "", state.flow || "", state.flow ? state.step + 1 : ""].join("/").replace(/\/+$/, ""));
  render(moved);
}
function goTo(full) {
  const [area, key] = splitKey(full), [kind, id, stepId] = key.split(":");
  if (kind !== "flow" && kind !== "step") return go({ area, flow: null, chosen: key });
  go({ area, flow: id, step: 0, chosen: null });
  if (kind !== "step") return;
  // Turn on whatever what-ifs this step needs, so that it can be seen.
  const flow = flowNow(), step = flow.steps.find((s) => s.id === stepId), choices = choicesFor(flow);
  for (const [w, want] of Object.entries(step.when || {})) if (Array.isArray(want) ? !want.includes(choices[w]) : want !== choices[w]) choices[w] = Array.isArray(want) ? want[0] : want;
  go({ step: visibleSteps(flow, choices).indexOf(step) });
}
// Drawing again replaces the button, so the keyboard's focus is put back on the new one.
const toggleMore = () => { endPeek(); go({ more: !state.more }); $(".morebutton", $(state.flow ? "#flow" : "#info"))?.focus({ preventScroll: true }); };

// Pointing at "Elaborate more" shows the elaboration for as long as the pointer is on the button or on what it opened.
// The page is not drawn again for this, because that would replace the button under the pointer.
let aimed = false, aimTimer, spot = "", closedHere = false;
function peek(on) {
  if (state.more || state.peek === on) return;
  state.peek = on;
  const host = $(state.flow ? "#flow" : "#info"), box = $(".deeper", host);
  if (!box) return;
  box.hidden = !on; $(".morebutton", host).classList.toggle("peek", on);
  if (state.flow) view.resize();
}
// A short wait before opening, so that passing over the button shows nothing, and a longer one before closing, to cross the gap.
function aim(on) {
  if (on === aimed) return;
  aimed = on; clearTimeout(aimTimer); aimTimer = setTimeout(() => peek(on), on ? 120 : 300);
}
// Closing it by hand must not bring it straight back while the pointer still rests on the button.
function endPeek() { clearTimeout(aimTimer); aimed = state.peek = false; closedHere = !!$(".morebutton:hover"); }
document.addEventListener("pointermove", (e) => {
  // A finger cannot point without pressing, and a held button means that text is being selected.
  if (e.pointerType === "touch" || e.buttons) return;
  // A browser may also report a move when only the page moved. A button that lands under the pointer was not pointed at.
  const now = e.screenX + "," + e.screenY;
  if (now === spot) return;
  spot = now;
  const button = e.target.closest?.(".morebutton");
  if (!button) closedHere = false;
  aim(!document.body.classList.contains("picking") && (button ? !closedHere : state.peek && !!e.target.closest?.(".deeper")));
});
document.documentElement.addEventListener("pointerleave", () => aim(false));

const back = () => { if (state.more) toggleMore(); else if (state.peek) { peek(false); endPeek(); } else if (state.flow) go({ flow: null }); else if (state.chosen) go({ chosen: null }); else if (state.area) go({ area: null }); };

// For pasting into a conversation, so that a change can start from the right place in the code.
async function copyReference(step) {
  const flow = flowNow(), file = [".atlas", ...(state.viewing ? ["old", state.viewing] : []), ...(state.area ? ["areas", state.area + ".json"] : ["atlas.json"])].join("/");
  try { await navigator.clipboard.writeText(referenceTo(state.atlas, content(), flow, choicesFor(flow), step, file)); ask.toast("Copied. Paste it into Claude Code and say what you want to change."); return true; }
  catch { ask.toast("Your browser did not allow copying."); return false; }
}

const madeOn = (snap) => `Snapshot from ${new Date(snap.date + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }).replace("Invalid Date", snap.date)}${snap.version ? `, version ${snap.version}` : ""}`;

// The way back to the map is always in the same corner, wherever someone has gone.
function drawTop(c, flow) {
  $("#home span").textContent = state.atlas.name;
  $("#trail").replaceChildren(...[
    state.area && (flow ? el("button", { class: "ui", title: "Back to the map of this area", onclick: () => go({ flow: null, chosen: null }) }, nameOfArea(state.area)) : el("h1", {}, nameOfArea(state.area))),
    flow && el("h1", { "data-el": "flow:" + flow.id }, flow.name),
    flow && copyButton("flow", () => copyReference()),
  ].filter(Boolean));
  $("#count").textContent = flow ? `Step ${state.step + 1} of ${visibleSteps(flow, choicesFor(flow)).length}` : "";
}
// On either side of the toolbar, which floats in the middle.
const drawFoot = (c) => $("#foot").replaceChildren(el("p", {}, madeOn(state.atlas.snapshot)), el("p", {}, c.notCovered && [el("b", {}, "Not shown: "), ...rich(c, c.notCovered)]));

// Pointing at a flow shows on the map which way it goes, with the what-ifs as they are now.
function preview(flow) {
  const show = () => view.trace?.(routeOf(content(), visibleSteps(flow, choicesFor(flow)))), hide = () => view.trace?.(null);
  return { onpointerenter: show, onpointerleave: hide, onfocus: show, onblur: hide };
}

function drawInfo() {
  const c = content(), key = state.chosen, info = $("#info");
  const up = state.area && el("button", { class: "link up", onclick: () => go({ area: null, flow: null, chosen: null }) }, `Back to the map of ${state.atlas.name}`);
  if (!key) return info.replaceChildren(
    el("div", {}, up, el("p", {}, rich(c, c.line))),
    // Beside the heading, because below a long list of flows nobody would see it.
    el("div", {}, el("div", { class: "top" }, c.flows.length > 0 && el("h2", {}, "Follow what happens"), tour && el("button", { class: "link", onclick: tour.start }, "Show me around")), c.flows.map((f) => el("button", { class: "flowbutton", "data-el": "flow:" + f.id, onclick: () => go({ flow: f.id, step: 0 }), ...preview(f) }, el("b", {}, f.name), el("span", {}, rich(c, f.line))))));
  const x = describe(c, key), [kind, id] = key.split(":"), full = joinKey(state.area, key), isPlace = kind === "part" || kind === "piece";
  const inside = !state.area && isPlace && state.areas[id], asked = ask.about(full);
  const uses = isPlace ? c.flows.filter((f) => f.steps.some((s) => s.at === id || (kind === "part" && partIdOf(c, s.at) === id))) : [];
  info.replaceChildren(
    el("div", { "data-el": key }, el("h1", {}, x.name), kind === "part" && el("p", { class: "src" }, ROLES[x.role]), el("p", {}, rich(c, x.line), x.why && [" ", ...rich(c, x.why)]), x.more && moreButton(state.more, state.peek, toggleMore), x.more && el("div", { class: "deeper" + (state.more ? "" : " peek"), hidden: !state.more && !state.peek }, moreText(c, x.more)), sourceLink(state, x.anchor)),
    el("div", {},
      el("div", { class: "row" }, inside && el("button", { class: "btn main", onclick: () => go({ area: id, flow: null, chosen: null }) }, "Go inside"), !state.viewing && el("button", { class: "btn", onclick: () => ask.openFor(full) }, "Ask about this"), el("button", { class: "btn", id: "unchoose", onclick: () => go({ chosen: null }) }, "Close")),
      asked.length > 0 && el("p", {}, el("button", { class: "link", onclick: () => ask.showPool(asked[asked.length - 1].id) }, asked.length === 1 ? "1 question about this" : `${asked.length} questions about this`)),
      uses.length > 0 && el("p", {}, "Used in: ", uses.flatMap((f, i) => [i ? " " : "", el("span", { class: "together" }, el("button", { class: "link", onclick: () => { go({ flow: f.id, step: 0, chosen: null }); const at = visibleSteps(f, choicesFor(f)).findIndex((s) => s.at === id || partIdOf(c, s.at) === id); if (at > 0) go({ step: at }); } }, f.name), i < uses.length - 1 && ",")])),
      !state.area && !inside && isPlace && !state.viewing && el("p", { class: "src" }, `For a closer look, run /code-atlas ${x.name.toLowerCase()} in Claude Code.`)));
}

function toStep(step) {
  const on = document.activeElement?.id;
  go({ step }, step > state.step);
  // Back and Next are drawn anew on the step just opened, so the keyboard's focus follows them there.
  if (on === "prev" || on === "next") ($("#" + on) || $("#prev") || $("#next"))?.focus({ preventScroll: true });
}
$("#home").onclick = () => go({ area: null, flow: null, chosen: null });

function render(moved) {
  const c = content(), flow = state.flow && flowNow();
  document.title = `${state.atlas.name} atlas`;
  const older = $("#older");
  older.hidden = !state.old.length;
  older.replaceChildren(el("option", { value: "" }, "Current atlas"), ...state.old.map((n) => el("option", { value: n }, n)));
  older.value = state.viewing || "";
  for (const id of ["#pick", "#general"]) $(id).hidden = !!state.viewing;
  $("#map").hidden = $("#info").hidden = !!flow; $("#flow").hidden = !flow; $("#foot").hidden = !!flow;
  drawTop(c, flow);
  if (!flow) drawFoot(c);
  if (flow) view = drawFlow($("#flow"), state, c, flow, { step: state.step, choices: choicesFor(flow), moved, more: state.more, peek: state.peek, onMore: toggleMore, onCopy: copyReference, onStep: toStep, onMap: () => go({ flow: null }),
    onChoice: (w, value) => { const choices = choicesFor(flow), first = flow.steps.findIndex((s) => s.when && w.id in s.when); choices[w.id] = value; go({ more: false, step: Math.max(0, visibleSteps(flow, choices).findIndex((s) => flow.steps.indexOf(s) >= first)) }, true); } });
  else { drawInfo(); view = drawMap($("#map"), c, { chosen: state.chosen, canOpen: (id) => !state.area && !!state.areas[id], onChoose: (key) => go({ chosen: key }) }); }
  ask.draw(); tour?.draw();
}

async function load() {
  const res = await fetch("/api/state" + (state.viewing ? "?old=" + encodeURIComponent(state.viewing) : "")), said = await res.json();
  if (!res.ok) throw new Error(said.error);
  return said;
}
// Fetches the latest Questions, and the content too if it has changed.
async function reload() {
  const said = await load(), first = !state.atlas, changed = said.stamp !== state.stamp;
  const answers = (list) => list.reduce((n, q) => n + q.messages.filter((m) => m.who === "agent").length, 0), more = answers(said.questions) - answers(state.questions);
  const same = JSON.stringify(said.questions) === JSON.stringify(state.questions);
  // Keep the same objects while nothing changed, so the map does not have to be worked out again.
  if (!first && !changed) { delete said.atlas; delete said.areas; }
  Object.assign(state, said);
  if (first) return;
  if (changed) { go({}); ask.toast("The atlas was updated."); } else if (!same) { ask.draw(); if (!state.flow) drawInfo(); }
  if (more > 0) ask.toast(more === 1 ? "1 new answer." : `${more} new answers.`);
}

const ask = makeAsk({ state, reload, goTo, back, looking: () => (state.flow ? { flow: joinKey(state.area, state.flow), choices: choicesFor(flowNow()) } : {}) });
const fail = (e) => { $("#problem").hidden = false; $("#problem").textContent = e instanceof TypeError ? "The atlas server has stopped. Run /code-atlas in Claude Code to start it again." : e.message; };

$("#older").onchange = async (e) => {
  const before = state.viewing;
  state.viewing = e.target.value || null;
  try { Object.assign(state, await load(), { choices: {} }); go({ area: null, flow: null, chosen: null }); } catch (err) { state.viewing = before; e.target.value = before || ""; ask.toast(err.message); }
};
document.addEventListener("keydown", (e) => {
  if (!state.flow || e.target.matches("textarea,input,select") || e.ctrlKey || e.metaKey || e.altKey) return;
  const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, last = visibleSteps(flowNow(), choicesFor(flowNow())).length - 1;
  if (by && state.step + by >= 0 && state.step + by <= last) { e.preventDefault(); go({ step: state.step + by }, by > 0); }
});
addEventListener("resize", () => view.resize());
// The footer keeps clear of the toolbar, whose width depends on what it holds.
new ResizeObserver(([e]) => { $("#foot").style.setProperty("--tools", e.target.offsetWidth + "px"); view.resize(); }).observe($("#tools"));
document.fonts?.ready.then(() => view.resize());

// A server that was already running when this file was added cannot serve it, so the page also works without it.
const tour = await import("./tour.js").then((m) => m.makeTour({
  looking: () => { const flow = state.flow && flowNow(); return { content: content(), flow: flow && { ...flow, steps: visibleSteps(flow, choicesFor(flow)) }, step: state.step, chosen: state.chosen, more: state.more }; },
  home: () => go({ area: null, flow: null, chosen: null }), canAsk: () => !state.viewing,
}), () => null);

// What the address says to show.
function addressed() {
  const [area, flow, step] = location.hash.slice(1).split("/");
  return { area: area && Object.hasOwn(state.areas, area) ? area : null, flow: flow || null, step: (parseInt(step, 10) || 1) - 1 };
}
addEventListener("popstate", (e) => { if (started) go({ ...addressed(), chosen: e.state?.chosen || null }, false, true); });

// The first load also starts the page, so it recovers by itself if the server was not ready yet.
let started = false;
async function refresh() {
  try {
    await reload();
    if (!started) {
      started = true;
      go(addressed(), false, true);
      tour?.offer();
    }
    if (stopped) { stopped = false; $("#problem").hidden = true; }
  } catch (e) { stopped = true; fail(e); }
}
refresh();
setInterval(() => { if (!document.hidden) refresh(); }, 3000);

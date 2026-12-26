// A first look around, on the person's own Atlas. It points at real things, and moves on once they have been used.
import { tourExample, tourStage, tourStages } from "./content.js";
import { $, $$, el } from "./dom.js";

// A cookie, because every codebase's Atlas has its own port, and only cookies are shared between ports.
const SEEN = "code-atlas-tour=seen";
const seen = () => document.cookie.split("; ").includes(SEEN);
const remember = () => { document.cookie = `${SEEN}; Max-Age=${400 * 24 * 60 * 60}; Path=/; SameSite=Strict`; };
const GAP = 14, EDGE = 12;

// `app` gives: looking() for the content and the place on screen, home() to go to the main map, canAsk().
export function makeTour(app) {
  const card = $("#tour"), ring = $("#tourring");
  let on = false, did = {}, stage = null, target = null, drawn = "";

  // What to point at, and what to say about it.
  function hint(c) {
    const { part, flow } = tourExample(c), b = (t) => el("b", {}, t);
    return {
      box: () => [`#map [data-part="${part.id}"]`, "This is the map. Each box is one part. Click ", b(part.name), "."],
      read: () => ["#unchoose", "Here you can read what it does. Press ", b("Close"), " when you are done."],
      flow: () => [`#info .flowbutton[data-el="flow:${flow.id}"]`, "These are things that happen. Click ", b(flow.name), " to follow one."],
      next: () => ["#next", "This goes step by step. Each column is one part. Press ", b("Next"), "."],
      keep: () => ["#next", "Keep pressing ", b("Next"), " until a step offers ", b("Elaborate more"), "."],
      more: () => [".card.now .morebutton", "This step has more to tell. Press ", b("Elaborate more"), "."],
      opened: () => [".grid .deeper .close", "This is exactly what happens, for when you want the details. Press ✕ when you are done."],
      ask: () => (app.canAsk() ? ["#pick", "Something unclear? Press ", b("Select and ask"), ", then click it and type your question. That’s the tour!"] : [null, "That’s the tour!"]),
    }[stage]();
  }
  function stop() { on = false; stage = target = null; card.hidden = ring.hidden = true; }
  function start() { remember(); did = {}; stage = null; if (!on) requestAnimationFrame(follow); on = true; app.home(); }

  function draw() {
    if (!on) return;
    const { content, ...at } = app.looking(), was = stage;
    stage = tourStage(content, at, did);
    const [where, ...text] = hint(content), all = tourStages(content), last = stage === "ask";
    // Drawing the page again replaces what is pointed at.
    target = where && $(where);
    if (stage === was) return;
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    card.className = "ui"; drawn = "";
    card.replaceChildren(el("p", {}, text), el("div", { class: "row" },
      el("span", {}, `${all.indexOf(stage === "keep" ? "next" : stage) + 1} of ${all.length}`), el("span", { class: "gap" }),
      el("button", { class: last ? "btn" : "quiet", onclick: stop }, last ? "Done" : "Skip the tour")));
  }

  // Keeps beside what it points at, whatever scrolls or changes size.
  function follow() {
    if (!on) return;
    requestAnimationFrame(follow);
    const picking = document.body.classList.contains("picking");
    if (picking && stage === "ask") return stop();
    // Asking has the page to itself.
    card.hidden = picking || !$("#ask").hidden || !$("#pool").hidden;
    ring.hidden = card.hidden || !target?.isConnected;
    if (card.hidden) return;
    const w = card.offsetWidth, h = card.offsetHeight, W = innerWidth, H = innerHeight;
    if (ring.hidden) return place((W - w) / 2, H - h - 72, "none", 0);
    const t = target.getBoundingClientRect(), hold = (target.closest(".card,.deeper,#info") || target).getBoundingClientRect(), cx = (t.left + t.right) / 2, cy = (t.top + t.bottom) / 2;
    // Of the four sides, the one that covers the least of what is being read, and above all not what is to be pressed.
    const busy = [...Array(20).fill(t), hold, ...$$("#info > div,.card.now,.grid .deeper,#tools").map((n) => n.getBoundingClientRect())];
    const best = [["right", hold.right + GAP, cy - h / 2], ["left", hold.left - GAP - w, cy - h / 2], ["below", cx - w / 2, hold.bottom + GAP], ["above", cx - w / 2, hold.top - GAP - h]].map(([side, x0, y0]) => {
      const x = Math.max(EDGE, Math.min(x0, W - w - EDGE)), y = Math.max(EDGE, Math.min(y0, H - h - EDGE));
      return { side, x, y, covered: busy.reduce((sum, r) => sum + Math.max(0, Math.min(x + w, r.right) - Math.max(x, r.left)) * Math.max(0, Math.min(y + h, r.bottom) - Math.max(y, r.top)), 0) };
    }).reduce((a, b) => (b.covered < a.covered ? b : a));
    const across = best.side === "right" || best.side === "left", tip = across ? Math.min(h - 26, cy - best.y - 7) : Math.min(w - 26, cx - best.x - 7);
    place(best.x, best.y, best.side, Math.max(12, tip));
    Object.assign(ring.style, { left: t.left - 5 + "px", top: t.top - 5 + "px", width: t.width + 10 + "px", height: t.height + 10 + "px" });
  }
  function place(x, y, side, tip) {
    const now = [Math.round(x), Math.round(y), side, Math.round(tip)].join();
    if (now === drawn) return;
    drawn = now; card.dataset.side = side; card.style.left = x + "px"; card.style.top = y + "px"; card.style.setProperty("--tip", tip + "px");
  }

  // Asked once on this computer, by whichever Atlas is opened first.
  function offer() {
    if (seen() || on) return;
    card.className = "ui welcome"; card.hidden = false;
    card.replaceChildren(el("p", {}, el("b", {}, "New here?"), " Learn how this works in a few clicks."), el("div", { class: "row" },
      el("button", { class: "btn", onclick: start }, "Show me around"), el("button", { class: "quiet", onclick: () => { remember(); stop(); } }, "No thanks")));
  }
  return { draw, start, offer };
}

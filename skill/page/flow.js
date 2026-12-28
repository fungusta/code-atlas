// A Flow: one column for each part, with the steps running down the page.
import { goesWrong, matters, partIdOf, placeOf, routeOf, visibleSteps, whatIfSpot } from "./content.js";
import { $, $$, calm, closeButton, copyButton, el, moreButton, moreText, partColour, rich, sourceLink, stepButtons, svg } from "./dom.js";
import { ROLES } from "./layout.js";

const DOT = 5, TURN = 22; // how far below a card's top edge its arrow arrives
const TAKEN = "#1d2b38"; // the path so far, in the same ink as a connection that is lit up on the map

// Where each what-if was when it was last used, counted from the left of the view. An answer can add or remove columns,
// and a button must not slip away from under the pointer that just pressed it.
let held = { flow: null, at: {} };

// Red is only for answers that make something go wrong.
function whatIfControl(w, value, wrong, onPick) {
  if (!w.options) return el("div", { class: "whatif" }, el("button", { class: "switch" + (wrong(true) ? " wrong" : ""), "aria-pressed": String(!!value), onclick: () => onPick(!value) }, el("i"), el("span", {}, w.question)));
  return el("div", { class: "whatif" }, el("b", {}, w.question), el("div", { class: "options" }, w.options.map((o, i) => el("button", { "aria-pressed": String(value === i), class: wrong(i) ? "wrong" : "", onclick: () => onPick(i) }, o))));
}

export function drawFlow(host, state, content, flow, { step, choices, moved, more, peek, onMore, onStep, onChoice, onCopy, onMap }) {
  const steps = visibleSteps(flow, choices), partAt = (id) => partIdOf(content, id);
  const { senders, parts: used } = routeOf(content, steps);
  if (held.flow !== flow.id) held = { flow: flow.id, at: {} };
  const roles = Object.keys(ROLES);
  const cols = content.parts.filter((p) => used.has(p.id)).sort((a, b) => roles.indexOf(a.role) - roles.indexOf(b.role));
  const was = $(".lanes", host), keep = [was?.scrollLeft || 0, was?.scrollTop || 0];
  const grid = el("div", { class: "grid", style: { "--n": cols.length, "--c": TAKEN } });
  // Keeps what scrolls away from showing between the columns' names.
  grid.append(el("div", { class: "headback" }));
  cols.forEach((p, i) => {
    const [fill, ink] = partColour(content, p.id), place = { gridColumn: i + 1, "--fill": fill, "--ink": ink };
    grid.append(el("div", { class: "lane", style: place }), el("button", { class: "lanehead", "data-el": "part:" + p.id, style: place }, p.name));
  });
  let row = 2;
  const splits = (flow.whatIfs || []).filter((w) => matters(flow, w, choices)).map((w) => ({ w, at: whatIfSpot(flow, w, choices), first: flow.steps.findIndex((s) => s.when && Object.hasOwn(s.when, w.id)) }))
    // Always in the order of the steps they change, so that using one never moves it past another.
    .sort((a, b) => a.first - b.first);
  steps.forEach((s, i) => {
    for (const { w, at } of splits) if (at === i) {
      const split = el("div", { class: "split", "data-before": i, "data-whatif": w.id, style: { gridRow: row++ } }, whatIfControl(w, choices[w.id], (v) => goesWrong(flow, w, v, choices), (v) => {
        const r = split.getBoundingClientRect();
        held.at[w.id] = (r.left + r.right) / 2 - lanes.getBoundingClientRect().left;
        onChoice(w, v);
      }));
      grid.append(split);
    }
    const place = placeOf(content, s.at), now = i === step, col = cols.findIndex((p) => p.id === partAt(s.at));
    grid.append(el("div", { class: `card ${now ? "now" : i < step ? "past" : "later"}${s.bad ? " bad" : ""}`, "data-el": `step:${flow.id}:${s.id}`, style: { gridRow: row++, gridColumn: col + 1 }, onclick: () => { if (!now) onStep(i); } },
      el("button", { class: "title", "aria-current": now && "step" }, el("span", { class: "where" }, `${i + 1}. ${place.name}`), el("b", {}, s.title)),
      now && el("p", {}, rich(content, s.text)), now && s.more && moreButton(more, peek, onMore), now && sourceLink(state, s.anchor || place.anchor, true),
      now && copyButton("step", () => onCopy(s)), now && stepButtons(i, steps.length - 1, onStep, onMap)));
  });
  // A column is too narrow for this much text, so it pops up beside the card, over the other columns.
  const shown = steps[step], deeper = shown.more && el("div", { class: "deeper" + (more ? "" : " peek") + (shown.bad ? " bad" : ""), hidden: !more && !peek, "data-el": `step:${flow.id}:${shown.id}` }, closeButton(onMore), moreText(content, shown.more));
  if (deeper) grid.append(deeper);
  // A sender that did nothing while other steps happened leaves a dotted line. The key below the steps explains it.
  const waited = steps.some((s, i) => i && senders[i] !== partAt(s.at) && partAt(steps[i - 1].at) !== senders[i]), started = steps.some((s, i) => i && s.starts);
  if (waited || started) grid.append(el("p", { class: "key", style: { gridRow: row } }, waited && el("span", { class: "waited" }, el("i", { class: "dots" }), "Dotted: the same part, a little later"), started && el("span", {}, el("i", { class: "dot" }), "Not caused by the step before")));
  // The columns' colour runs to the bottom of the page: a last, empty row takes up whatever height is left.
  grid.style.gridTemplateRows = `repeat(${row - 1}, auto) minmax(30px, 1fr)`;
  for (const n of $$(".lane", grid)) n.style.gridRow = `1 / ${row + 1}`;
  const lanes = el("div", { class: "lanes" }, grid);
  host.replaceChildren(lanes);
  lanes.scrollTo(...keep);
  // In a narrow window the step may be in a column that is off to one side.
  const aside = $(".card.now", grid).getBoundingClientRect(), inside = lanes.getBoundingClientRect();
  lanes.scrollLeft += Math.min(0, aside.left - inside.left - 24) || Math.max(0, aside.right - inside.left - lanes.clientWidth + 24);

  // Each arrow drops down the sender's column, then goes straight across to the receiver.
  // When other steps happened in between, a thin line shows the sender is still there.
  function join(animate) {
    $$(".thread,.carry", grid).forEach((n) => n.remove());
    const zero = grid.getBoundingClientRect(), at = (n) => { const r = n.getBoundingClientRect(); return { l: r.left - zero.left, r: r.right - zero.left, t: r.top - zero.top, b: r.bottom - zero.top, x: (r.left + r.right) / 2 - zero.left }; };
    // What-ifs may be wider than the columns, but never wider than what can be seen or scrolled to.
    const seen = lanes.getBoundingClientRect().left - zero.left, least = Math.min(0, seen) + 12, most = Math.max(zero.width, seen + lanes.clientWidth) - 12;
    for (const n of $$(".split", grid)) { n.style.transform = ""; n.style.maxWidth = most - least + "px"; }
    const cards = $$(".card", grid).map(at), heads = $$(".lanehead", grid).map(at), headBottom = $(".lane", grid).getBoundingClientRect().top - zero.top + $(".lanehead", grid).offsetHeight;
    const tip = (id, fill) => svg("marker", { id, viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 11, markerHeight: 11, orient: "auto", markerUnits: "userSpaceOnUse" }, svg("path", { d: "M0,0L10,5L0,10Z", fill }));
    const lines = svg("svg", { class: "thread" }, svg("defs", {}, tip("t-go", TAKEN), tip("t-bad", "#b3261e"), tip("t-later", "#8a9caa")));
    // A what-if sits on the line it can change, as far as there is room for it. Once used it stays put, but never leaves that line.
    const centre = (i, x) => { for (const n of $$(`.split[data-before="${i}"]`, grid)) { const r = at(n), half = (r.r - r.l) / 2, was = held.at[n.dataset.whatif]; const near = Math.max(0, half - 24), mid = was === undefined ? x : Math.max(x - near, Math.min(x + near, was + seen)); n.style.transform = `translateX(${Math.max(least + half, Math.min(most - half, mid)) - r.x}px)`; } };
    const dotted = [], drawn = [];
    steps.forEach((s, i) => {
      const own = partAt(s.at), from = senders[i], card = cards[i];
      if (s.starts) {
        if (i) lines.append(svg("circle", { cx: card.x, cy: card.t - DOT - 3, r: DOT, class: i > step ? "later" : s.bad ? "bad" : "", fill: TAKEN }));
        return centre(i, card.x);
      }
      // The latest earlier step in the sender's column, or the top of the column if it has not appeared yet.
      let k = i - 1;
      while (k >= 0 && partAt(steps[k].at) !== from) k--;
      // A step that names its own part as the sender, with nothing above it, starts by itself.
      if (k < 0 && from === own) return centre(i, card.x);
      const start = k >= 0 ? { x: cards[k].x, y: cards[k].b } : { x: heads[cols.findIndex((p) => p.id === from)].x, y: headBottom };
      centre(i, start.x);
      const past = i <= step, right = card.x > start.x, end = right ? card.l : card.r, y = card.t + TURN, kind = !past ? "later" : s.bad ? "bad" : "go";
      const again = from !== own && k !== i - 1;
      (again ? dotted : drawn).push({ x: start.x, from: start.y, to: from === own ? card.t : y });
      if (again) lines.firstChild.after(svg("path", { d: `M${start.x},${start.y}L${start.x},${y}`, class: "wait" }));
      const path = svg("path", { d: again ? `M${start.x},${y}L${end},${y}` : from === own ? `M${start.x},${start.y}L${start.x},${card.t}` : `M${start.x},${start.y}L${start.x},${y}L${end},${y}`, class: kind, stroke: kind === "go" ? TAKEN : undefined, "marker-end": `url(#t-${kind})` });
      // Steps still to come are drawn first, so they never cover the path taken so far.
      if (past) lines.append(path); else lines.firstChild.after(path);
      if (s.carries && from !== own) {
        const room = Math.min(200, Math.abs(end - start.x) - 14);
        grid.append(el("span", { class: "carry" + (past ? "" : " later"), style: { left: (right ? end - 12 - room : end + 12) + "px", width: room + "px", top: y - 4 + "px" } }, el("i", {}, s.carries)));
      }
      if (animate && i === step && !calm.matches && !document.hidden) {
        const n = path.getTotalLength();
        path.removeAttribute("marker-end"); path.setAttribute("stroke-dasharray", n);
        const move = path.animate([{ strokeDashoffset: n }, { strokeDashoffset: 0 }], { duration: 400, easing: "ease-in-out" });
        move.onfinish = move.oncancel = () => { path.removeAttribute("stroke-dasharray"); path.setAttribute("marker-end", `url(#t-${kind})`); };
      }
    });
    grid.prepend(lines);
    // Another arrow may run over all of a dotted line. Then there is nothing to explain.
    const bare = ({ x, from, to }) => { let y = from; for (const l of drawn.filter((l) => l.x === x).sort((a, b) => a.from - b.from)) if (l.from <= y + 2) y = Math.max(y, l.to); return to - y > 12; };
    const key = $(".key", grid), waits = $(".key .waited", grid);
    if (waits) { waits.style.display = dotted.some(bare) ? "" : "none"; key.style.display = started || dotted.some(bare) ? "" : "none"; }
  }

  // Beside the card, on the side its arrow does not come from. If only the arrow's side has room, it starts below the arrow.
  // Where neither side has room, as in a narrow window, it goes under the card.
  // It always reaches the height of its button, so that the pointer can go straight across to it, and is moved up if it would end below the window.
  function seat() {
    if (!deeper || deeper.hidden) { grid.style.minHeight = ""; return; }
    const GAP = 14, EDGE = 12, zero = grid.getBoundingClientRect(), view = lanes.getBoundingClientRect(), r = $(".card.now", grid).getBoundingClientRect();
    const card = { l: r.left - zero.left, r: r.right - zero.left, t: r.top - zero.top, b: r.bottom - zero.top }, press = $(".morebutton", grid).getBoundingClientRect(), button = (press.top + press.bottom) / 2 - zero.top;
    const least = view.left - zero.left + EDGE, most = view.left - zero.left + lanes.clientWidth - EDGE, room = { left: card.l - GAP - least, right: most - card.r - GAP };
    const at = (id) => cols.findIndex((p) => p.id === id), from = Math.sign(at(senders[step]) - at(partAt(shown.at))), arrow = from < 0 ? "left" : from > 0 ? "right" : "";
    const free = arrow === "right" ? "left" : "right", other = free === "left" ? "right" : "left", side = room[free] >= 340 || room[free] >= room[other] ? free : other;
    const beside = room[side] >= 260, width = Math.min(420, beside ? room[side] : most - least);
    deeper.style.width = width + "px";
    const tall = deeper.offsetHeight, head = $(".lanehead", grid).offsetHeight + 8, foot = 68;
    // Never lower than the page itself ends, so that opening it does not make the page longer unless it has to.
    grid.style.minHeight = `max(100%, ${(beside ? head : card.b + 8) + tall + foot}px)`;
    const top = beside ? card.t + (side === arrow ? TURN + 12 : 0) : card.b + 8;
    const low = Math.min(grid.offsetHeight, view.bottom - zero.top) - foot - tall;
    const y = beside ? Math.max(head, button + 24 - tall, Math.min(top, low)) : top;
    deeper.className = deeper.className.replace(/ (left|right|under)$/, "") + " " + (beside ? side : "under");
    deeper.style.left = (beside ? (side === "right" ? card.r + GAP : card.l - GAP - width) : Math.max(least, Math.min(card.l, most - width))) + "px";
    deeper.style.top = y + "px";
    deeper.style.setProperty("--tip", Math.max(12, Math.min(button - 9 - y, tall - 30)) + "px");
  }
  join(moved);
  seat();
  const now = $(".card.now", grid)?.getBoundingClientRect(), view = lanes.getBoundingClientRect(), box = more && deeper && deeper.getBoundingClientRect();
  // Bring all of an elaboration into view, but never at the cost of the step it belongs to. One that was peeked at is mostly in view already, and then nothing moves.
  if (box) { const top = Math.min(now.top, box.top) - view.top - 48; lanes.scrollTop += top < 0 ? top : Math.min(top, Math.max(0, box.bottom - view.bottom + 68)); }
  else if (now && (now.bottom > view.bottom - 100 || now.top < view.top + 60)) lanes.scrollTo({ top: lanes.scrollTop + now.top - view.top - view.height * .4, behavior: moved && !calm.matches && !document.hidden ? "smooth" : "auto" });
  return { resize: () => { join(false); seat(); } };
}

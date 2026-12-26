// Turns an Atlas's Parts and Connections into positions. Runs the same in the browser and in Node.
// A Part's role decides where it goes; nothing is ever placed by hand.
export const ROLES = {
  people: "What people use", // left
  trigger: "What starts work by itself", // top
  work: "Where the main work happens", // middle
  memory: "What is remembered", // below the middle
  outside: "Outside help", // right
};

const G = 10; // everything sits on a 10px grid
const BEND = 8, CROSS = 18, BESIDE = 8, MARGIN = 70;
// Large on purpose: a Map is nearly always drawn smaller than this to fit the screen.
export const TEXT = { name: 20, does: 17, row: 17, label: 17 };
const LINE = 21; // height of one line of description or label
// The room a Map gets on a small laptop (1280x720), beside the details and above the footer. Layouts that fit it well are preferred.
const ROOM = { w: 944, h: 594 };
// Drawn any smaller than this, the text cannot be read, so the page scrolls instead.
export const SMALLEST = .6;

/* ---------- text size ---------- */
// A deliberately generous estimate, so real text always fits whichever font the computer has.
export function textWidth(text, size, bold) {
  let em = 0;
  for (const c of text) em += /[ilj.,:;'|!]/.test(c) ? .32 : /[ftrI()\[\]\s-]/.test(c) ? .4 : /[mwMW@%]/.test(c) ? .96 : /[A-Z&]/.test(c) ? .73 : c > "\u2e7f" ? 1.05 : .6;
  return Math.ceil(em * size * (bold ? 1.06 : 1));
}
function halves(text) {
  const words = text.split(/\s+/), long = (pair) => Math.max(...pair.map((t) => textWidth(t, TEXT.label)));
  return words.slice(1).map((_, i) => [words.slice(0, i + 1).join(" "), words.slice(i + 1).join(" ")]).sort((a, b) => long(a) - long(b));
}
export function wrap(text, size, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? line + " " + word : word;
    if (line && textWidth(next, size) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  // Two lines look best when they are about equally long, with no word left alone.
  if (lines.length === 2) return halves(text)[0];
  return lines;
}

/* ---------- boxes ---------- */
const PAD = 12, ROW = 26;
const up = (n, step) => Math.ceil(n / step) * step;
function boxWidth(p) {
  const pieces = (p.pieces || []).map((x) => textWidth(x.name, TEXT.row, true));
  const does = Math.min(200, textWidth(p.does, TEXT.does) + 2 * PAD);
  return up(Math.min(300, Math.max(160, does, textWidth(p.name, TEXT.name, true) + 2 * PAD, ...pieces.map((w) => w + 2 * PAD))), 20);
}
function boxSize(p, w) {
  const does = wrap(p.does, TEXT.does, w - 2 * PAD), head = 38 + does.length * LINE, rows = (p.pieces || []).length;
  return { w, h: up(head + rows * ROW + 4, G), head, does };
}

function permutations(list) {
  if (list.length < 2) return [list];
  return list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest]));
}

// Puts boxes in their zones for one chosen order. `cols` is how many columns the middle uses.
function place(zones, cols, sizes, gaps, conns) {
  const boxes = {}, stackH = (ids, gap) => ids.reduce((s, id) => s + sizes[id].h, 0) + gap * Math.max(0, ids.length - 1);
  const rowW = (ids, gap) => ids.reduce((s, id) => s + sizes[id].w, 0) + gap * Math.max(0, ids.length - 1);
  const wide = (ids) => Math.max(0, ...ids.map((id) => sizes[id].w));
  const middle = Array.from({ length: cols }, (_, c) => zones.work.filter((_, i) => i % cols === c)).filter((c) => c.length);
  const midW = middle.reduce((s, c) => s + wide(c), 0) + gaps.middle * Math.max(0, middle.length - 1);
  const centreW = Math.max(midW, rowW(zones.trigger, gaps.top), rowW(zones.memory, gaps.bottom));
  const leftW = wide(zones.people), rightW = wide(zones.outside);
  const midH = Math.max(0, ...middle.map((c) => stackH(c, 60)));
  const heights = (ids) => Math.max(0, ...ids.map((id) => sizes[id].h)), topH = heights(zones.trigger), lowH = heights(zones.memory), snap = (n) => Math.round(n / G) * G;
  const x1 = MARGIN + (leftW ? leftW + gaps.left : 0), sideH = Math.max(stackH(zones.people, 40), stackH(zones.outside, 40));
  // The sides are centred on the middle. Nothing is above or below them, so the top and bottom rows can sit close to it.
  const inner = midH || (topH && lowH ? gaps.tall : 0), y1 = MARGIN + Math.max(topH ? topH + gaps.tall : 0, snap((sideH - inner) / 2) + G);
  const x2 = x1 + centreW + (rightW && centreW ? gaps.right : 0), y2 = y1 + inner + (inner ? gaps.tall : 0);
  const stack = (ids, x, gap) => { let y = snap(y1 + (inner - stackH(ids, gap)) / 2); for (const id of ids) { boxes[id] = { x: snap(x), y, ...sizes[id] }; y += sizes[id].h + gap; } };
  // A row sits over the middle boxes it talks to, as far as there is room.
  const row = (ids, y, gap, bottom) => {
    const w = rowW(ids, gap), friends = conns.flatMap((c) => (ids.includes(c.from) ? [c.to] : ids.includes(c.to) ? [c.from] : [])).filter((id) => zones.work.includes(id));
    const aim = friends.length ? friends.reduce((s, id) => s + boxes[id].x + boxes[id].w / 2, 0) / friends.length : x1 + centreW / 2;
    let x = snap(Math.max(x1, Math.min(x1 + centreW - w, aim - w / 2)));
    for (const id of ids) { boxes[id] = { x, y: bottom ? y - sizes[id].h : y, ...sizes[id] }; x += sizes[id].w + gap; }
  };
  stack(zones.people, MARGIN, 40);
  stack(zones.outside, x2, 40);
  let x = x1 + (centreW - midW) / 2;
  for (const c of middle) { stack(c, x, 60); x += wide(c) + gaps.middle; }
  row(zones.trigger, y1 - gaps.tall, gaps.top, true);
  row(zones.memory, y2, gaps.bottom, false);
  const all = Object.values(boxes);
  return { boxes, W: Math.max(...all.map((b) => b.x + b.w)) + MARGIN, H: Math.max(...all.map((b) => b.y + b.h)) + MARGIN };
}

const centre = (b) => [b.x + b.w / 2, b.y + b.h / 2];
const side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const linesCross = (a, b, c, d) => side(a, b, c) !== side(a, b, d) && side(c, d, a) !== side(c, d, b);
// A quick guess at how good an order is, so that only the promising ones are routed properly.
function guess({ boxes }, conns) {
  let cost = 0;
  const lines = conns.map((c) => [centre(boxes[c.from]), centre(boxes[c.to]), c]);
  lines.forEach(([a, b, c], i) => {
    cost += (Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])) / G;
    for (const id in boxes) if (id !== c.from && id !== c.to) {
      const o = boxes[id];
      if (linesCross(a, b, [o.x, o.y], [o.x + o.w, o.y + o.h]) || linesCross(a, b, [o.x + o.w, o.y], [o.x, o.y + o.h])) cost += 30;
    }
    for (let j = 0; j < i; j++) {
      const [d, e, k] = lines[j];
      if (c.from !== k.from && c.from !== k.to && c.to !== k.from && c.to !== k.to && linesCross(a, b, d, e)) cost += CROSS;
    }
  });
  return cost;
}

/* ---------- arrows ---------- */
const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // right, down, left, up. Even = level, odd = upright.
const LEVEL = 1, UPRIGHT = 2, CORNER = 4;

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, value) {
    const { k, v } = this;
    let i = k.length;
    for (k.push(key), v.push(value); i;) { const p = (i - 1) >> 1; if (k[p] <= key) break; k[i] = k[p]; v[i] = v[p]; i = p; }
    k[i] = key; v[i] = value;
  }
  pop() {
    const { k, v } = this, top = v[0], key = k.pop(), value = v.pop(), n = k.length;
    for (let i = 0; n;) {
      let c = 2 * i + 1;
      if (c + 1 < n && k[c + 1] < k[c]) c++;
      if (c >= n || k[c] >= key) { k[i] = key; v[i] = value; break; }
      k[i] = k[c]; v[i] = v[c]; i = c;
    }
    return top;
  }
}

// `airy` keeps arrows that run side by side far enough apart for a label to fit between them.
function makeRouter(boxes, W, H, airy) {
  const cols = W / G + 1, rows = H / G + 1, size = cols * rows;
  const blocked = new Uint8Array(size), near = new Uint8Array(size), used = new Uint8Array(size), ports = [];
  for (const b of Object.values(boxes)) for (let y = b.y / G - 1; y <= (b.y + b.h) / G + 1; y++) for (let x = b.x / G - 1; x <= (b.x + b.w) / G + 1; x++) {
    const inside = x * G >= b.x && x * G <= b.x + b.w && y * G >= b.y && y * G <= b.y + b.h;
    (inside ? blocked : near)[y * cols + x] = 1;
  }
  // Places on a box's edge where an arrow may start or end, each with two clear steps outside it.
  function doors(b) {
    const out = [];
    for (let d = 0; d < 4; d++) {
      const long = d % 2 ? b.w : b.h;
      for (let t = 20; t <= long - 20; t += G) {
        const x = d === 0 ? b.x + b.w : d === 2 ? b.x : b.x + t, y = d === 1 ? b.y + b.h : d === 3 ? b.y : b.y + t;
        if (ports.some(([px, py]) => Math.abs(px - x) + Math.abs(py - y) < 20)) continue;
        const one = (y / G + DY[d]) * cols + x / G + DX[d], two = one + DY[d] * cols + DX[d];
        if (blocked[one] || blocked[two] || used[one] || used[two]) continue;
        // Beside a piece, an arrow looks as if it belongs to that piece alone, so the heading is preferred.
        out.push({ x, y, d, node: two, cost: 2 + Math.abs(t - (d % 2 ? long : b.head) / 2) / G * .3 + (d % 2 || t < b.head ? 0 : BESIDE) });
      }
    }
    return out;
  }
  function find(from, to) {
    const best = new Float64Array(size * 4).fill(Infinity), prev = new Int32Array(size * 4).fill(-1), first = {}, last = new Map(), heap = new Heap();
    const goal = boxes[to], tx1 = goal.x / G, tx2 = (goal.x + goal.w) / G, ty1 = goal.y / G, ty2 = (goal.y + goal.h) / G;
    const left = (n) => { const x = n % cols, y = (n / cols) | 0; return Math.max(tx1 - x, 0, x - tx2) + Math.max(ty1 - y, 0, y - ty2); };
    for (const p of doors(boxes[from])) { const s = p.node * 4 + p.d; if (p.cost < best[s]) { best[s] = p.cost; first[s] = p; heap.push(p.cost + left(p.node), s); } }
    for (const p of doors(goal)) last.set(p.node * 4 + (p.d + 2) % 4, p);
    let end = null, endCost = Infinity;
    const closed = new Uint8Array(size * 4);
    while (heap.size) {
      const s = heap.pop();
      if (closed[s]) continue;
      closed[s] = 1;
      const n = s >> 2, d = s & 3, g = best[s];
      if (g + left(n) >= endCost) break;
      for (let t = 0; t < 4; t++) {
        if (t === (d + 2) % 4) continue;
        // Two arrows may cross squarely, but may never share a corner or run along the same line.
        if (used[n] && (t !== d || used[n] & (d % 2 ? UPRIGHT : LEVEL) || used[n] & CORNER)) continue;
        const turn = t === d ? 0 : BEND, p = last.get(n * 4 + t);
        if (p && g + turn + p.cost < endCost) { endCost = g + turn + p.cost; end = { s, p }; }
        const x = n % cols + DX[t], y = ((n / cols) | 0) + DY[t];
        if (x < 1 || y < 1 || x >= cols - 1 || y >= rows - 1) continue;
        const m = y * cols + x, mask = t % 2 ? UPRIGHT : LEVEL, step = t % 2 ? 1 : cols;
        if (blocked[m] || used[m] & (mask | CORNER)) continue;
        let c = g + 1 + turn + (near[m] ? 2 : 0) + (used[m] ? CROSS : 0);
        for (const [k, extra] of [[1, 5], [2, 2]]) if (used[m + step * k] & mask || used[m - step * k] & mask) c += extra;
        // One that goes on where another stops, on the same line, looks like the same arrow.
        for (let k = 1, on = t % 2 ? cols : 1; k <= 5; k++) if (used[m + on * k] & mask || used[m - on * k] & mask) { c += 3; break; }
        if (airy) for (let k = 3; k <= (t % 2 ? 13 : 3); k++) if (used[m + step * k] & mask || used[m - step * k] & mask) { c += 1; break; }
        const q = m * 4 + t;
        if (c < best[q]) { best[q] = c; prev[q] = s; heap.push(c + left(m), q); }
      }
    }
    if (!end) return null;
    const pts = [[end.p.x, end.p.y]];
    let s = end.s;
    for (; ; s = prev[s]) { const n = s >> 2; pts.push([(n % cols) * G, ((n / cols) | 0) * G]); if (prev[s] < 0) break; }
    pts.push([first[s].x, first[s].y]);
    pts.reverse();
    ports.push(pts[0], pts[pts.length - 1]);
    const path = pts.filter((p, i) => !i || i === pts.length - 1 || !((pts[i - 1][0] === p[0] && p[0] === pts[i + 1][0]) || (pts[i - 1][1] === p[1] && p[1] === pts[i + 1][1])));
    for (let i = 1; i < path.length; i++) {
      const [ax, ay] = path[i - 1], [bx, by] = path[i], level = ay === by, n = Math.abs(ax - bx + ay - by) / G;
      for (let k = 0; k <= n; k++) used[(ay + (by - ay) * k / n) / G * cols + (ax + (bx - ax) * k / n) / G] |= level ? LEVEL : UPRIGHT;
      if (i > 1) used[ay / G * cols + ax / G] |= CORNER;
    }
    return { path, cost: endCost };
  }
  return find;
}

/* ---------- labels ---------- */
const hit = (a, b, gap = 0) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const strips = (path) => path.slice(1).map((q, i) => { const p = path[i]; return { x: Math.min(p[0], q[0]) - 1, y: Math.min(p[1], q[1]) - 1, w: Math.abs(p[0] - q[0]) + 2, h: Math.abs(p[1] - q[1]) + 2 }; });

function labelSpots(path, lines) {
  const w = Math.max(...lines.map((t) => textWidth(t, TEXT.label, true))) + 4, h = LINE * lines.length, out = [];
  path.slice(1).forEach((q, i) => {
    const p = path[i], level = p[1] === q[1], long = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]);
    const lo = Math.min(p[0], q[0]), top = Math.min(p[1], q[1]);
    if (level ? long < w + 4 : long < 24) return;
    const room = level ? long - w - 4 : long - h - 4;
    for (const f of [.5, .35, .65, .2, .8, .05, .95]) for (const over of [0, 1]) {
      const spot = level ? { x: lo + 2 + room * f, y: p[1] + (over ? 5 : -h - 3) } : { x: p[0] + (over ? -w - 7 : 7), y: top + 2 + room * f };
      // Beside an upright line, the text sits against it, so that it is clear whose label it is.
      out.push({ ...spot, w, h, lines, align: level ? "center" : over ? "right" : "left", cost: (lines.length - 1) * 20 + Math.abs(f - .5) * 6 + over * 2 + (level ? 0 : 5) - Math.min(long, 200) / 100 });
    }
  });
  return out.sort((a, b) => a.cost - b.cost);
}
function placeLabels(conns, wires, boxes) {
  const solid = Object.values(boxes), lines = Object.fromEntries(Object.entries(wires).map(([id, w]) => [id, strips(w.path)])), done = [];
  const options = conns.filter((c) => c.label && wires[c.id]).map((c) => {
    // On one line if possible, otherwise on two.
    const spots = [[c.label], ...halves(c.label).slice(0, 1)].flatMap((lines) => labelSpots(wires[c.id].path, lines))
      .filter((s) => !solid.some((b) => hit(s, b, 2)) && !Object.entries(lines).some(([id, ls]) => ls.some((l) => hit(s, l, id === c.id ? 0 : 3))));
    // Between two arrows it is hard to tell which one a label belongs to.
    // Close to a box that is not its own, it looks like that box's caption.
    for (const s of spots) if (Object.entries(boxes).some(([id, b]) => id !== c.from && id !== c.to && hit(s, b, 12))) s.cost += 10;
    for (const s of spots) if (Object.entries(lines).some(([id, ls]) => id !== c.id && ls.some((l) => hit(s, l, 14)))) s.cost += 15;
    spots.sort((a, b) => a.cost - b.cost);
    return { id: c.id, spots };
  }).sort((a, b) => a.spots.length - b.spots.length);
  let missing = 0;
  for (const { id, spots } of options) {
    const spot = spots.find((s) => !done.some((d) => hit(s, d, 5)));
    if (spot) { const { x, y, w, h, lines, align } = spot; wires[id].label = { x, y, w, h, lines, align }; done.push(spot); } else missing++;
  }
  return missing;
}

/* ---------- putting it together ---------- */
export const connId = (c) => c.from + "-" + c.to;

// Every place where two arrows cross, as pairs of connection ids.
export function crossingsOf(wires) {
  const lines = Object.entries(wires).map(([id, w]) => [id, strips(w.path)]), out = [];
  lines.forEach(([a, as], i) => lines.slice(i + 1).forEach(([b, bs]) => as.forEach((p) => bs.forEach((q) => { if (hit(p, q)) out.push([a, b]); }))));
  return out;
}
export const countCrossings = (wires) => crossingsOf(wires).length;

export function layoutMap(atlas) {
  const conns = atlas.connections.map((c) => ({ ...c, id: connId(c) }));
  const zones = Object.fromEntries(Object.keys(ROLES).map((r) => [r, atlas.parts.filter((p) => p.role === r)]));
  const sizes = {};
  for (const list of Object.values(zones)) { const w = Math.max(0, ...list.map(boxWidth)); for (const p of list) sizes[p.id] = boxSize(p, w); }
  const role = Object.fromEntries(atlas.parts.map((p) => [p.id, p.role]));
  // A label may take two lines, so the space between boxes only has to fit its longer half.
  const labelWidth = (label) => Math.max(...((label || "").includes(" ") ? halves(label)[0] : [label || ""]).map((t) => textWidth(t, TEXT.label, true)));
  const longest = (test) => Math.max(0, ...conns.filter((c) => test(role[c.from], role[c.to])).map((c) => labelWidth(c.label)));
  const gapFor = (n) => up(Math.min(240, Math.max(80, n + 30)), G);
  let result = null;
  // If a crowded Map has no room for an arrow or label, spread the boxes out and try again.
  for (const spread of [1, 1.35, 1.8]) {
    const grow = (n) => up(n * spread, G);
    const within = (r) => { const n = longest((a, b) => a === r && b === r); return grow(n ? gapFor(n) : 50); };
    const gaps = { left: grow(gapFor(longest((a, b) => (a === "people") !== (b === "people")))), right: grow(gapFor(longest((a, b) => (a === "outside") !== (b === "outside")))), middle: grow(gapFor(longest((a, b) => a === "work" && b === "work"))), tall: grow(60), top: within("trigger"), bottom: within("memory") };
    const orders = Object.values(zones).map((list) => permutations(list.map((p) => p.id))), names = Object.keys(zones);
    let options = [{}];
    orders.forEach((perms, i) => { options = options.flatMap((o) => perms.map((p) => ({ ...o, [names[i]]: p }))); });
    const n = zones.work.length, shapes = n > 4 ? [2, 3] : n > 2 ? [1, 2] : n === 2 ? [1, 2] : [1];
    const ranked = [];
    for (const z of options) for (const cols of shapes) {
      const placed = place(z, cols, sizes, gaps, conns), fit = Math.min(ROOM.w / (placed.W - 2 * MARGIN), ROOM.h / (placed.H - 2 * MARGIN));
      ranked.push({ ...placed, size: Math.max(0, 1 / fit - 1) * 200, rough: 0 });
      const r = ranked[ranked.length - 1]; r.rough = guess(r, conns) + r.size;
    }
    ranked.sort((a, b) => a.rough - b.rough);
    for (const r of ranked.slice(0, 14)) {
      const far = (c) => { const a = centre(r.boxes[c.from]), b = centre(r.boxes[c.to]); return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]); };
      const near = [...conns].sort((a, b) => far(a) - far(b));
      for (const order of [near, [...near].reverse(), conns]) {
        const find = makeRouter(r.boxes, r.W, r.H, spread > 1), wires = {};
        let cost = r.size, lost = 0;
        for (const c of order) { const w = find(c.from, c.to); if (w) { wires[c.id] = { path: w.path }; cost += w.cost; } else lost++; }
        const missing = placeLabels(conns, wires, r.boxes);
        cost += missing * 2000 + lost * 20000;
        if (!result || cost < result.cost) result = { cost, missing, lost, boxes: r.boxes, wires };
      }
    }
    if (!result.missing && !result.lost) break;
  }
  return trim(result);
}

// Moves everything so that the drawing starts at 0,0 with an even margin.
function trim({ boxes, wires, cost }) {
  const xs = [], ys = [];
  for (const b of [...Object.values(boxes), ...Object.values(wires).flatMap((w) => w.label || [])]) { xs.push(b.x, b.x + b.w); ys.push(b.y, b.y + b.h); }
  for (const w of Object.values(wires)) for (const [x, y] of w.path) { xs.push(x); ys.push(y); }
  const dx = 16 - Math.min(...xs), dy = 16 - Math.min(...ys), move = (b) => ({ ...b, x: b.x + dx, y: b.y + dy });
  return {
    width: Math.max(...xs) + dx + 16, height: Math.max(...ys) + dy + 16, cost,
    boxes: Object.fromEntries(Object.entries(boxes).map(([id, b]) => [id, move(b)])),
    wires: Object.fromEntries(Object.entries(wires).map(([id, w]) => [id, { path: w.path.map(([x, y]) => [x + dx, y + dy]), ...(w.label && { label: move(w.label) }) }])),
  };
}

// Says what to shorten if a Map does not fit a small laptop at a size that can be read. Otherwise null.
export function tooBig(atlas, map) {
  const tall = map.height - ROOM.h / SMALLEST, wide = map.width - ROOM.w / SMALLEST;
  if (tall <= 0 && wide <= 0) return null;
  const small = "The map is too small to read on a laptop. ";
  if (tall <= 0) {
    const top = (list, size) => [...list].sort((a, b) => size(b) - size(a)).slice(0, 3), quoted = (list) => list.map((t) => `"${t}"`).join(", ");
    const boxes = top(atlas.parts, (p) => map.boxes[p.id].w).map((p) => p.name), labels = top(atlas.connections.map((c) => c.label).filter(Boolean), (t) => t.length);
    return `${small}It is about ${Math.ceil(100 * wide / map.width)}% too wide: shorten the texts in the widest boxes (${boxes.join(", ")}) and the longest labels (${quoted(labels)}), or merge two parts of the middle.`;
  }
  const columns = [["left", ["people"]], ["middle", ["trigger", "work", "memory"]], ["right", ["outside"]]].map(([name, roles]) => {
    const parts = atlas.parts.filter((p) => roles.includes(p.role)), ys = parts.flatMap((p) => [map.boxes[p.id].y, map.boxes[p.id].y + map.boxes[p.id].h]);
    return { name, parts, h: ys.length ? Math.max(...ys) - Math.min(...ys) : 0 };
  }).sort((a, b) => b.h - a.h);
  return `${small}Take about ${Math.ceil(tall / ROW)} pieces out of its tallest column, the ${columns[0].name} column (${columns[0].parts.map((p) => `${p.name} ${(p.pieces || []).length}`).join(", ")}): merge pieces that belong together, or merge two parts.`;
}

/* ---------- independent check of the finished drawing ---------- */
export function checkMap(atlas, map) {
  const bad = [], name = Object.fromEntries(atlas.parts.map((p) => [p.id, p.name])), boxes = Object.entries(map.boxes);
  boxes.forEach(([a, A], i) => boxes.slice(i + 1).forEach(([b, B]) => { if (hit(A, B, 20)) bad.push(`The boxes for ${name[a]} and ${name[b]} are too close or overlap.`); }));
  const labels = [];
  for (const c of atlas.connections) {
    const id = connId(c), say = `${name[c.from]} to ${name[c.to]}`, w = map.wires[id];
    if (!w) { bad.push(`There is no room for the arrow from ${say}.`); continue; }
    const start = w.path[0], end = w.path[w.path.length - 1];
    const onEdge = ([x, y], b) => ((x === b.x || x === b.x + b.w) && y > b.y && y < b.y + b.h) || ((y === b.y || y === b.y + b.h) && x > b.x && x < b.x + b.w);
    if (!onEdge(start, map.boxes[c.from]) || !onEdge(end, map.boxes[c.to])) bad.push(`The arrow from ${say} does not touch both boxes.`);
    if (w.path.some((p, i) => i && p[0] !== w.path[i - 1][0] && p[1] !== w.path[i - 1][1])) bad.push(`The arrow from ${say} is slanted.`);
    const lines = strips(w.path);
    lines.forEach((l) => boxes.forEach(([b, B]) => { if (hit(l, { x: B.x + 2, y: B.y + 2, w: B.w - 4, h: B.h - 4 })) bad.push(`The arrow from ${say} runs through ${name[b]}.`); }));
    for (const [other, o] of Object.entries(map.wires)) if (other > id) for (const p of lines) for (const q of strips(o.path)) if (hit(p, q) && (p.w > p.h) === (q.w > q.h)) bad.push(`The arrow from ${say} runs along the same line as ${other}.`);
    if (!c.label) continue;
    if (!w.label) { bad.push(`There is no room for the label "${c.label}" (${say}).`); continue; }
    boxes.forEach(([b, B]) => { if (hit(w.label, B)) bad.push(`The label "${c.label}" covers ${name[b]}.`); });
    for (const [other, o] of Object.entries(map.wires)) if (strips(o.path).some((l) => hit(w.label, l))) bad.push(`The label "${c.label}" sits on the arrow ${other}.`);
    labels.forEach(([text, l]) => { if (hit(w.label, l)) bad.push(`The labels "${c.label}" and "${text}" overlap.`); });
    labels.push([c.label, w.label]);
  }
  return bad;
}

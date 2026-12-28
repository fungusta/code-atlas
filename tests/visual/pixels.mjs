// Compares two pictures, each { width, height, data } with four numbers for every pixel.
// This runs in a browser too, where nothing outside the function exists.
export function changedBoxes(a, b) {
  const CELL = 16, width = Math.max(a.width, b.width), height = Math.max(a.height, b.height), across = Math.ceil(width / CELL), cells = new Map();
  const at = (p, x, y) => (x < p.width && y < p.height ? (y * p.width + x) * 4 : -1);
  let pixels = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = at(a, x, y), j = at(b, x, y);
    if (i >= 0 && j >= 0 && a.data[i] === b.data[j] && a.data[i + 1] === b.data[j + 1] && a.data[i + 2] === b.data[j + 2] && a.data[i + 3] === b.data[j + 3]) continue;
    pixels++;
    const key = Math.floor(y / CELL) * across + Math.floor(x / CELL), c = cells.get(key);
    if (!c) cells.set(key, { l: x, t: y, r: x, b: y });
    else { c.l = Math.min(c.l, x); c.r = Math.max(c.r, x); c.b = y; }
  }
  // Changed cells that touch each other become one box.
  const boxes = [];
  for (const start of [...cells.keys()].sort((m, n) => m - n)) {
    if (!cells.has(start)) continue;
    const box = { l: Infinity, t: Infinity, r: -1, b: -1 }, open = [start];
    while (open.length) {
      const key = open.pop(), c = cells.get(key);
      if (!c) continue;
      cells.delete(key);
      box.l = Math.min(box.l, c.l); box.t = Math.min(box.t, c.t); box.r = Math.max(box.r, c.r); box.b = Math.max(box.b, c.b);
      const col = key % across;
      for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) if (col + dx >= 0 && col + dx < across) open.push(key + dy * across + dx);
    }
    boxes.push({ x: box.l, y: box.t, width: box.r - box.l + 1, height: box.b - box.t + 1 });
  }
  return { pixels, boxes };
}

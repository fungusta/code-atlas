// Shows an Atlas in the browser and saves Questions. Only this computer, and only the Atlas page, can use it.
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { find, sayChoices, splitKey } from "../page/content.js";
import { checkAll } from "./check.mjs";
import { anchorsOf, contentStamp, folder, loadContent, makeLocator, oldNames, prepare, readJson, refuseLinks, writeJson } from "./files.mjs";
import { ask, followUp, loadPool, poolOf, remove } from "./pool.mjs";

const PAGE = fileURLToPath(new URL("../page/", import.meta.url));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const SAFE = {
  "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Cross-Origin-Resource-Policy": "same-origin", "Cache-Control": "no-store",
};
const IDLE = 4 * 60 * 60 * 1000;

// Where each anchor leads now. The code moves on while the page is open, so this follows the files.
function makeLines(root) {
  let last = "", lines = {};
  return (anchors) => {
    const stamp = JSON.stringify(anchors.map((a) => { try { return [a, statSync(join(root, a.file)).mtimeMs]; } catch { return [a]; } }));
    if (stamp === last) return lines;
    const locate = makeLocator(root); lines = {}; last = stamp;
    // An anchor that leads nowhere is left out, and the page then shows it without a link.
    for (const a of anchors) { const { problem, line } = locate(a); if (!problem) lines[`${a.file}#${a.symbol || ""}`] = line || 0; }
    return lines;
  };
}

// Content is checked whenever it changes, and is shown only if it can be drawn. An Atlas is a
// snapshot, so it is still shown after the code it points to has moved.
function makeReader(root) {
  const cache = new Map(), findLines = makeLines(root);
  return (dir, isOld) => {
    const stamp = contentStamp(dir), kept = cache.get(dir);
    if (kept?.stamp === stamp) { if (kept.error) throw kept.error; return { ...kept.value, lines: isOld ? {} : findLines(kept.anchors) }; }
    let value, error, anchors;
    try {
      const { atlas, areas } = loadContent(dir), bad = checkAll(atlas, areas, null).bad;
      if (bad.length) throw new Error(`The atlas has ${bad.length} ${bad.length === 1 ? "problem" : "problems"} to fix first: ${bad[0]}`);
      anchors = anchorsOf([atlas, ...Object.values(areas)]); value = { stamp, atlas, areas };
    } catch (e) { error = e; }
    cache.set(dir, { stamp, value, error, anchors });
    if (error) throw error;
    return { ...value, lines: isOld ? {} : findLines(anchors) };
  };
}

export function makeServer(root) {
  const read = makeReader(root), real = realpathSync(root).replace(/\\/g, "/");
  const server = createServer(async (req, res) => {
    server.lastUsed = Date.now();
    const send = (code, body, type = "application/json") => { res.writeHead(code, { ...SAFE, "Content-Type": type + "; charset=utf-8" }); res.end(type === "application/json" ? JSON.stringify(body) : body); };
    const port = server.address().port, hosts = [`127.0.0.1:${port}`, `localhost:${port}`];
    try {
      // A website could point its own name at this computer; its name would show up here.
      if (!hosts.includes(req.headers.host)) return send(403, { error: "Not allowed." });
      const url = new URL(req.url, "http://" + req.headers.host);
      if (req.method === "GET") {
        if (url.pathname === "/api/hello") return send(200, { codeAtlas: true, root: real });
        if (url.pathname === "/api/state") {
          refuseLinks(folder(root));
          const old = url.searchParams.get("old");
          if (old && !oldNames(root).includes(old)) return send(404, { error: "That older atlas does not exist." });
          const dir = old ? join(folder(root), "old", old) : folder(root);
          return send(200, { ...read(dir, !!old), root: real, old: oldNames(root), questions: (old ? loadPool(dir) : poolOf(root)).questions });
        }
        const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
        if (!readdirSync(PAGE).includes(name) || !TYPES[extname(name)]) return send(404, { error: "Not found." });
        return send(200, readFileSync(join(PAGE, name)), TYPES[extname(name)]);
      }
      if (req.method !== "POST") return send(405, { error: "Not allowed." });
      // Only the Atlas page itself may change anything.
      if (!hosts.some((h) => req.headers.origin === "http://" + h) || !/^application\/json\b/.test(req.headers["content-type"] || "")) return send(403, { error: "Not allowed." });
      let size = 0; const chunks = [];
      for await (const c of req) { size += c.length; if (size > 65536) { send(413, { error: "That is too long." }); return req.destroy(); } chunks.push(c); }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return send(400, { error: "That could not be read." }); }
      if (!body || typeof body !== "object") return send(400, { error: "That could not be read." });
      try {
        if (url.pathname === "/api/ask") {
          const { atlas, areas } = read(folder(root), false), keys = Array.isArray(body.about) ? [...new Set(body.about)].slice(0, 12) : [];
          const about = keys.map((el) => {
            const x = typeof el === "string" && find(atlas, areas, el);
            if (!x) throw new Error("Something you selected is no longer in the atlas. Reload the page and select it again.");
            return { el, name: x.name, file: x.anchor.file, ...(x.anchor.symbol && { symbol: x.anchor.symbol }) };
          });
          // Remember which what-ifs were on, because they change what the person was looking at.
          const [area, flowId] = splitKey(typeof body.flow === "string" ? body.flow : ""), flow = (area ? Object.hasOwn(areas, area) && areas[area] : atlas)?.flows?.find((f) => f.id === flowId);
          const said = flow && sayChoices(flow, body.choices && typeof body.choices === "object" ? body.choices : {});
          return send(201, await ask(root, { about, seen: flow && `${flow.name}${said ? ". " + said : ""}`, text: body.text }));
        }
        if (url.pathname === "/api/follow") return send(200, await followUp(root, body.id, body.text));
        if (url.pathname === "/api/remove") { await remove(root, body.id); return send(200, {}); }
      } catch (e) { return send(400, { error: e.message }); }
      return send(404, { error: "Not found." });
    } catch (e) { if (!res.headersSent) send(500, { error: e.message }); }
  });
  server.lastUsed = Date.now();
  return server;
}

const listen = (server, port) => new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", () => { server.off("error", no); ok(server.address().port); }); });

// Starts the server, or finds the one already showing this codebase. Returns its address.
export async function open(root, firstPort = 4177) {
  const note = join(prepare(root), "server.json"), real = realpathSync(root).replace(/\\/g, "/");
  if (existsSync(note)) try {
    const { port } = readJson(note), hello = await (await fetch(`http://127.0.0.1:${Number(port)}/api/hello`, { signal: AbortSignal.timeout(1500) })).json();
    if (hello.codeAtlas && hello.root === real) return { url: `http://127.0.0.1:${port}/`, already: true };
  } catch { /* It has stopped, so start a new one. */ }
  const server = makeServer(root);
  let port;
  for (let p = firstPort; port === undefined; p++) try { port = await listen(server, p); } catch (e) { if (!["EADDRINUSE", "EACCES"].includes(e.code) || p > firstPort + 50) throw e; }
  writeJson(note, { port, pid: process.pid });
  // Stop by itself once nobody has had the page open for a few hours.
  setInterval(() => { if (Date.now() - server.lastUsed > IDLE) process.exit(0); }, 60000).unref();
  return { url: `http://127.0.0.1:${port}/`, server };
}

// Photographs what `atlas.mjs shoot` leaves out, on the bookshop: asking, the tour, narrow windows, messages and hovering.
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const LAPTOP = [1280, 720], NARROW = [700, 900], SMALL = [420, 620];
const VIEWS = [
  ["arrow", "an arrow selected on the map", async (p) => { await p.locator('#map [data-el^="conn:backend"]').first().focus(); await p.keyboard.press("Enter"); }],
  ["piece", "an elaborated piece that has an area", async (p) => { await p.click('#map [data-el="piece:orders"]'); await p.click(".morebutton"); }],
  ["hover-part", "the mouse on a part", (p) => p.hover('#map [data-el="part:db"]')],
  ["hover-flow", "the mouse on a flow's button", (p) => p.hover('.flowbutton[data-el="flow:order"]')],
  ["hover-next", "the mouse on Next", (p) => p.hover("#next"), { hash: "#/order" }],
  ["hover-more", "the mouse on a step's Elaborate more", async (p) => { await p.hover(".card.now .morebutton"); await p.waitForTimeout(300); }, { hash: "#/order/2" }],
  ["hover-more-part", "the mouse on a part's Elaborate more", async (p) => { await p.click('#map [data-el="part:backend"]'); await p.hover("#info .morebutton"); await p.waitForTimeout(300); }],
  ["focus", "the keyboard's focus on the first button", (p) => p.keyboard.press("Tab")],
  ["select", "selecting something to ask about", async (p) => { await p.click("#pick"); await p.hover('#map [data-el="part:cards"]'); }],
  ["ask", "a question about two parts", async (p) => { await p.click("#pick"); await p.click('#map [data-el="part:cards"]'); await p.click('#map [data-el="part:db"]', { modifiers: ["Shift"] }); await p.fill("#asktext", "What if both are slow?"); }],
  ["ask-general", "a general question", (p) => p.click("#general")],
  ["ask-in-flow", "a question about a step", async (p) => { await p.click("#pick"); await p.click(".card.now"); }, { hash: "#/order/2" }],
  ["questions", "the list of questions", (p) => p.click("#poolbutton")],
  ["questions-end", "the end of the list of questions", async (p) => { await p.click("#poolbutton"); await p.locator("#poollist > li").last().scrollIntoViewIfNeeded(); }],
  ["follow-up", "writing a follow-up", async (p) => { await p.click("#poolbutton"); await p.click("#question-q2 button:has-text('Ask a follow-up')"); await p.fill("[data-draft=q2]", "Even during a sale?"); await p.locator("#question-q2 .follow .btn").last().scrollIntoViewIfNeeded(); }],
  ["copied", "a reference that was just copied", async (p) => { await p.context().grantPermissions(["clipboard-read", "clipboard-write"]); await p.click("#trail .copy"); await p.waitForSelector("#toast:not([hidden])"); }, { hash: "#/order" }],
  ["older", "an older atlas", async (p) => { await p.selectOption("#older", { index: 1 }); await p.waitForFunction(() => document.querySelector("#pick").hidden); }],
  ["stopped", "the message when the server has stopped", async (p) => { await p.route("**/api/state", (r) => r.abort()); await p.goto(p.url().split("#")[0] + "?again"); await p.waitForSelector("#problem:not([hidden])"); }, { fails: true }],
  ["narrow-map", "the map in a narrow window", null, { size: NARROW }],
  ["narrow-part", "an elaborated part in a narrow window", async (p) => { await p.click('#map [data-el="part:backend"]'); await p.click(".morebutton"); }, { size: NARROW }],
  ["narrow-flow", "a flow in a narrow window", null, { size: NARROW, hash: "#/order/2" }],
  ["narrow-more", "an elaborated step in a narrow window", (p) => p.click(".morebutton"), { size: NARROW, hash: "#/order/2" }],
  ["narrow-ask", "asking in a narrow window", (p) => p.click("#general"), { size: NARROW }],
  ["narrow-questions", "the list of questions in a narrow window", (p) => p.click("#poolbutton"), { size: NARROW }],
  ["small-map", "a map that is too small to read", null, { size: SMALL }],
  ["small-zoomed", "that map, zoomed in on", (p) => p.click("#zoom"), { size: SMALL }],
  // Each click does what the tour asks for, and so leads to its next hint.
  ["tour", "the tour", async (p, shoot) => {
    await p.waitForSelector("#tour.welcome:not([hidden])"); await shoot("0-offer", "the offer of a tour");
    await p.click("#tour .btn");
    const steps = [["1-map", '#map [data-part="backend"]'], ["2-read", "#unchoose"], ["3-flow", '.flowbutton[data-el="flow:order"]'], ["4-next", "#next"], ["5-more", ".card.now .morebutton"], ["6-opened", ".grid .deeper .close"], ["7-ask", null]];
    for (const [name, press] of steps) { await p.waitForSelector("#tour:not([hidden]):not(.welcome)"); await shoot(name, `the tour's hint ${name[0]}`); if (press) await p.click(press); }
  }, { tour: true }],
];

// `skill` is the folder of the version to photograph. Says what each picture shows, what went wrong, and which views it could not reach.
export async function photograph({ skill, root, out, browser }) {
  mkdirSync(out, { recursive: true });
  const { makeServer } = await import(pathToFileURL(join(skill, "scripts", "serve.mjs"))), server = makeServer(root);
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const at = `http://127.0.0.1:${server.address().port}/`, said = { pictures: {}, errors: [], missing: {} }, left = [...VIEWS];
  const worker = async () => {
    for (let view; (view = left.shift());) {
      const [name, shows, act, { size = LAPTOP, hash = "", tour, fails } = {}] = view, context = await browser.newContext({ viewport: { width: size[0], height: size[1] }, reducedMotion: "reduce", locale: "en-GB", timezoneId: "UTC" });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      page.on("pageerror", (e) => said.errors.push(`${name}: ${e.message}`));
      page.on("console", (m) => { if (m.type() === "error" && !fails) said.errors.push(`${name}: ${m.text()}`); });
      const shoot = async (more, about) => { const file = more ? `${name}-${more}` : name; await page.waitForTimeout(120); await page.screenshot({ path: join(out, file + ".png") }); said.pictures[file] = about; };
      try {
        if (!tour) await context.addCookies([{ name: "code-atlas-tour", value: "seen", url: at }]);
        await page.goto(at + hash); await page.waitForSelector(".box,.card");
        await act?.(page, shoot);
        if (!tour) await shoot("", shows);
      } catch (e) { said.missing[name] = `${name} (${shows}) could not be photographed: ${e.message.split("\n")[0]}`; }
      await context.close();
    }
  };
  try { await Promise.all([worker(), worker(), worker()]); } finally { server.closeAllConnections(); server.close(); }
  return said;
}

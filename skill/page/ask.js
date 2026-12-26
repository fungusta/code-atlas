// Select and ask, and the list of Questions with their Answers.
import { find, joinKey } from "./content.js";
import { $, $$, answerText, el } from "./dom.js";

export async function send(path, body) {
  let res;
  try { res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new Error("The atlas server has stopped. Run /code-atlas in Claude Code, then try again. Your text is still here."); }
  const said = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(said.error || "That did not work. Try again.");
  return said;
}
const waiting = (q) => q.messages[q.messages.length - 1].who === "person";

// `app` gives: state, reload(), goTo(key), looking() for the flow on screen.
export function makeAsk(app) {
  const { state } = app, panel = $("#ask"), pool = $("#pool"), layer = $("#rings");
  let picking = false, picked = [], hover = null, looping = false, drafts = {}, drawn = "", toastTimer;
  const inUi = (n) => !!n.closest?.(".ui");
  const nameOf = (key) => find(state.atlas, state.areas, key)?.name;

  function toast(text) { const n = $("#toast"); n.textContent = text; n.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { n.hidden = true; }, 3500); }

  /* ---------- selecting ---------- */
  function setPicking(on) {
    picking = on; hover = null;
    document.body.classList.toggle("picking", on);
    $("#pick").setAttribute("aria-pressed", on);
    $("#pickhint").hidden = !on;
    if (!looping) { looping = true; rings(); }
  }
  function rings() {
    layer.textContent = "";
    if (!picking && panel.hidden) { looping = false; return; }
    const ring = (n, tag) => {
      const r = n.getBoundingClientRect();
      layer.append(el("div", { class: "ring" + (r.top < 34 ? " low" : ""), style: { left: r.left - 3 + "px", top: r.top - 3 + "px", width: r.width + 6 + "px", height: r.height + 6 + "px" } }, tag && el("b", {}, tag)));
    };
    for (const key of picked) { const n = $$("[data-el]").find((x) => joinKey(state.area, x.dataset.el) === key && x.getBoundingClientRect().width); if (n) ring(n); }
    if (hover?.isConnected) { const x = find(state.atlas, state.areas, joinKey(state.area, hover.dataset.el)); if (x) ring(hover, `${x.name} (${x.kind})`); }
    requestAnimationFrame(rings);
  }
  function openPanel(key, add) {
    if (key && add) picked = picked.includes(key) ? picked.filter((x) => x !== key) : [...picked, key];
    else if (key) picked = [key];
    pool.hidden = true; panel.hidden = false; $("#askerror").textContent = "";
    $("#chips").replaceChildren(...(picked.length ? picked.map((k) => el("button", { class: "chip", "aria-label": `Remove ${nameOf(k)}`, onclick: () => openPanel(k, true) }, `${nameOf(k)} ×`)) : [el("span", { class: "chip" }, "The whole codebase")]));
    $("#askhint").textContent = picking ? (picked.length ? "Ctrl-click to add more." : "Or select something on the page.") : "";
    if (!looping) { looping = true; rings(); }
    $("#asktext").focus();
  }
  // What was typed stays until it is saved or cancelled, so closing the panel by accident loses nothing.
  function closePanel() { panel.hidden = true; picked = []; setPicking(false); }
  const clearPanel = () => { $("#asktext").value = ""; closePanel(); };
  async function save() {
    const text = $("#asktext").value.trim(), button = $("#asksave");
    if (!text || button.disabled) return $("#asktext").focus();
    button.disabled = true;
    try {
      await send("/api/ask", { about: picked, text, ...app.looking() });
      clearPanel(); await app.reload();
      toast(`Added. ${state.questions.filter(waiting).length} waiting.`);
    } catch (e) { $("#askerror").textContent = e.message; }
    button.disabled = false;
  }

  /* ---------- questions and answers ---------- */
  function draw(force) {
    const open = state.questions.filter(waiting).length, now = JSON.stringify([state.questions, state.old, state.viewing, Object.keys(drafts)]);
    $("#waiting").hidden = !open; $("#waiting").textContent = open;
    $("#poolbutton").setAttribute("aria-label", `Questions, ${open} waiting`);
    if (now === drawn && !force) return;
    drawn = now;
    const focused = document.activeElement?.dataset?.draft;
    $("#poolhint").textContent = state.viewing ? "These belong to an older atlas." : open ? "Run /code-atlas answer in Claude Code to answer the waiting ones. Answers appear here by themselves." : state.questions.length ? "Nothing is waiting." : "None yet. Use “Select and ask” or “General question” below.";
    $("#poollist").replaceChildren(...[...state.questions].reverse().map((q) => el("li", { id: "question-" + q.id },
      el("p", { class: "src" }, "About ", q.about.length ? q.about.flatMap((a, i) => [i ? ", " : "", find(state.atlas, state.areas, a.el) ? el("button", { class: "link", onclick: () => app.goTo(a.el) }, a.name) : a.name]) : "the whole codebase", q.seen && `, while looking at “${q.seen}”`),
      q.messages.map((m) => el("div", { class: m.who === "person" ? "asked" : "answered" }, m.who === "person" ? el("p", {}, m.text) : answerText(m.text))),
      !state.viewing && (waiting(q) ? el("p", { class: "soft" }, "Waiting for an answer. ", el("button", { class: "link", onclick: () => run(q, "/api/remove", { id: q.id }) }, "Remove"))
        : drafts[q.id] === undefined ? el("p", {}, el("button", { class: "link", onclick: () => { drafts[q.id] = ""; draw(true); $(`[data-draft="${q.id}"]`).focus(); } }, "Ask a follow-up"))
          : el("div", { class: "follow" }, Object.assign(el("textarea", { "data-draft": q.id, "aria-label": "Follow-up question", oninput: (e) => { drafts[q.id] = e.target.value; } }), { value: drafts[q.id] }),
            el("div", { class: "row" }, el("button", { class: "btn pick", onclick: () => follow(q) }, "Add follow-up"), el("button", { class: "btn", onclick: () => { delete drafts[q.id]; draw(true); } }, "Cancel")))),
      el("p", { class: "error", role: "alert" }))));
    if (focused) { const n = $(`[data-draft="${focused}"]`); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); }
  }
  async function run(q, path, body) {
    try { await send(path, body); delete drafts[q.id]; await app.reload(); draw(true); return true; }
    catch (e) { const n = $(`#question-${q.id} .error`); if (n) n.textContent = e.message; }
  }
  const follow = (q) => (drafts[q.id]?.trim() ? run(q, "/api/follow", { id: q.id, text: drafts[q.id] }) : $(`[data-draft="${q.id}"]`).focus());
  function showPool(id) { closePanel(); pool.hidden = false; draw(true); if (id) $("#question-" + id)?.scrollIntoView({ block: "start" }); }

  /* ---------- wiring ---------- */
  $("#pick").onclick = () => { pool.hidden = true; picking ? closePanel() : setPicking(true); };
  $("#general").onclick = () => { closePanel(); openPanel(); };
  $("#poolbutton").onclick = () => { if (pool.hidden) showPool(); else pool.hidden = true; };
  $("#poolclose").onclick = () => { pool.hidden = true; };
  $("#asksave").onclick = save;
  $("#askcancel").onclick = clearPanel;
  document.addEventListener("pointermove", (e) => { if (picking) hover = inUi(e.target) ? null : e.target.closest?.("[data-el]"); });
  document.addEventListener("click", (e) => {
    if (!picking || inUi(e.target)) return;
    e.preventDefault(); e.stopPropagation();
    const n = e.target.closest("[data-el]");
    if (n) openPanel(joinKey(state.area, n.dataset.el), e.ctrlKey || e.metaKey || e.shiftKey);
  }, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { if (!panel.hidden || picking) closePanel(); else if (!pool.hidden) pool.hidden = true; else app.back(); return; }
    if (e.target.matches("textarea,input,select")) {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { const id = e.target.dataset.draft; id ? follow(state.questions.find((q) => q.id === id)) : save(); }
      return;
    }
    if (e.key.toLowerCase() === "q" && !e.ctrlKey && !e.metaKey && !e.altKey && !state.viewing) { e.preventDefault(); picking ? closePanel() : setPicking(true); }
  });
  // With the keyboard, Enter selects whatever has the focus.
  document.addEventListener("keydown", (e) => {
    if (!picking || e.key !== "Enter" || inUi(e.target)) return;
    const n = e.target.closest?.("[data-el]");
    if (n) { e.preventDefault(); e.stopPropagation(); openPanel(joinKey(state.area, n.dataset.el), e.ctrlKey || e.shiftKey); }
  }, true);

  return { draw, toast, showPool, openFor: (key) => openPanel(key), about: (key) => state.questions.filter((q) => q.about.some((a) => a.el === key)) };
}

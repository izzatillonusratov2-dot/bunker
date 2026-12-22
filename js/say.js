/*
 * BUNKER — what a bot says: one short plate at the person, a few seconds.
 * On the 3D table it lies on its own layer and looks for a free place near the name tag: never on a name,
 * a card or a button. On the flat screen js/ui.js puts it into the person's row; while that row is not on the screen, the plate lies at the bottom.
 *   BUNKER_SAY.show(playerId, lineId, name, redraw)   BUNKER_SAY.current() -> { pid, text } | null   BUNKER_SAY.clear()
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N;
  // what the plate must not lie on
  const BUSY = ".tag3, button, .hc, .lift-card, .lift-note, .ballot-paper, .ballot-wait, .status p, .vote-nums, .opened-card, .opened-name, .found, .ev-card, .ev-cards .sc, .ev-room, .toast, .said, .tb-timer";
  const READING = ".menu, .g3:is(.has-over, .has-see, .has-look, .has-lift)"; // somebody is reading: the plate waits
  let box = null, now = null, timer = null, frame = 0, slow = null, place = null, done = null;

  const lineOf = (id) => (root.BUNKER_LINES || []).find((l) => l.id === id);
  const current = () => { const l = now && lineOf(now.id); return l ? { pid: now.pid, name: now.name, text: l[I.lang] || l.en } : null; };

  function make() {
    if (box) return;
    box = document.createElement("p"); box.className = "say"; box.hidden = true;
    box.setAttribute("aria-live", "polite");
    box.append(document.createElement("b"), document.createElement("span"));
    document.body.append(box);
  }
  function free(x, y, w, h, taken) {
    return x >= 4 && y >= 4 && x + w <= root.innerWidth - 4 && y + h <= root.innerHeight - 4 &&
      !taken.some((r) => x < r.right + 4 && r.left - 4 < x + w && y < r.bottom + 4 && r.top - 4 < y + h);
  }
  function seek() {
    frame = 0;
    const c = current();
    if (!c) { box.hidden = true; return; }
    const flat = !document.body.classList.contains("is-3d");
    if (flat) {                                       // looked at five times a second is enough here: the page may be scrolled
      frame = root.requestAnimationFrame(() => { frame = -1; slow = setTimeout(seek, 200); });
      const row = document.querySelector("#app .said-line"), r = row && row.getBoundingClientRect(), bar = document.querySelector("#app .topbar");
      if (r && r.top >= (bar ? bar.getBoundingClientRect().bottom : 0) && r.bottom <= root.innerHeight) { box.hidden = true; return; }
    } else frame = root.requestAnimationFrame(seek);
    if (document.querySelector(READING)) { box.hidden = true; return; }
    const [name, text] = box.children;
    if (name.textContent !== c.name) name.textContent = c.name;
    if (text.textContent !== c.text) { text.textContent = c.text; place = null; }
    box.hidden = false;
    box.style.visibility = "hidden";
    const shown = (n) => !n.checkVisibility || n.checkVisibility({ visibilityProperty: true });
    const taken = Array.from(document.querySelectorAll(BUSY)).filter(shown).map((n) => n.getBoundingClientRect()).filter((r) => r.width > 2 && r.height > 2);
    const tag = document.querySelector('.stage .tag3[data-pid="' + root.CSS.escape(c.pid) + '"]');
    const a = tag && shown(tag) ? tag.getBoundingClientRect() : null;
    const W = root.innerWidth, H = root.innerHeight, w = box.offsetWidth, h = box.offsetHeight;
    const ax = a ? (a.left + a.right) / 2 : W / 2, ay = a ? a.top : flat ? H : H * .18;
    const clamp = (x) => Math.max(6, Math.min(W - w - 6, x));
    // stay where it is while that place is free and the person has not moved away
    if (place && Math.abs(place.ax - ax) < 40 && Math.abs(place.ay - ay) < 40 && free(place.x, place.y, w, h, taken)) { put(place); return; }
    let best = null, d = Infinity;
    const offer = (x, y, bonus) => {
      if (!free(x, y, w, h, taken)) return;
      const q = Math.hypot(x + w / 2 - ax, (y + h / 2 - ay) * 1.3) - (bonus || 0);
      if (q < d) { d = q; best = { x, y, ax, ay }; }
    };
    if (a) { offer(clamp(ax - w / 2), a.top - h - 8, 60); offer(clamp(ax - w / 2), a.bottom + 8, 40); }
    for (let y = 6; y < H - h; y += 6) for (const x of [clamp(ax - w / 2), 6, W - w - 6, clamp(a ? a.left - w - 8 : 6), clamp(a ? a.right + 8 : 6)]) offer(x, y);
    place = best;
    if (best) put(best);
  }
  function put(p) { box.style.transform = `translate(${Math.round(p.x)}px,${Math.round(p.y)}px)`; box.style.visibility = "visible"; }

  function clear() {
    clearTimeout(timer);
    if (frame) root.cancelAnimationFrame(frame);
    clearTimeout(slow);
    frame = 0; now = null; place = null;
    if (box) box.hidden = true;
    const f = done; done = null;
    if (f) f();
  }
  function show(pid, id, name, redraw) {
    if (!lineOf(id)) return;
    make();
    clearTimeout(timer);
    now = { pid, id, name }; place = null; done = redraw || null;
    // on the flat screen somebody else's opened card may lie over the row for its four seconds
    const flat = !document.body.classList.contains("is-3d");
    timer = setTimeout(clear, (flat ? 6000 : 2600) + lineOf(id)[I.lang === "uz" ? "uz" : "en"].length * 35);
    if (redraw) redraw();
    if (!frame) seek();
  }
  root.BUNKER_SAY = { show, clear, current };
})(window);

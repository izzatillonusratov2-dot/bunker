/*
 * BUNKER — what somebody says or writes: one short plate at the person, a few seconds. Bots say lines (content/botlines.js),
 * people write in the chat (js/chat.js). People come first: a bot never takes the place of what a person wrote.
 * On the 3D table it lies on its own layer and looks for a free place near the name tag: never on a name,
 * a card or a button. On the flat screen js/ui.js puts it into the person's row; while that row is not on the screen, the plate lies at the bottom.
 *   BUNKER_SAY.show(playerId, lineId, name, redraw, about, begin)   about: "about Rustam", or nothing; begin(text): the plate is there now, so the voice can start
 *      BUNKER_SAY.write({ pid, name, text, out }, redraw)
 *   BUNKER_SAY.current() -> { pid, name, text, out } | null      BUNKER_SAY.clear(onlyBots)
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N;
  // what the plate must not lie on
  const BUSY = ".tag3, button, .hc, .lift-card, .lift-note, .ballot-paper, .ballot-wait, .status p, .vote-nums, .opened-card, .opened-name, .found, .ev-card, .ev-cards .sc, .ev-room, .toast, .said, .tb-timer, .door-line, .door-join, .tele, .fin-h, .need, .sums, .seal-say, .fin-line, .leave-say, .chalk";
  const READING = ".chat:not([hidden]), .menu, .how:not([hidden]), .g3:is(.has-over, .has-see, .has-look, .has-lift)"; // somebody is reading: the plate waits
  const LEAST = 1800; // how long a line stays when others are waiting
  let next = [], since = 0;
  let box = null, now = null, timer = null, frame = 0, slow = null, place = null, done = null;

  const lineOf = (id) => (root.BUNKER_LINES || []).find((l) => l.id === id);
  /** A long message shows its beginning at the person; the chat has all of it. */
  const short = (s) => (s && s.length > 110 ? s.slice(0, 107).trimEnd() + "..." : s);
  const textOf = (x) => { const l = x.text ? null : lineOf(x.id); return short(x.text) || (l && (l[I.lang] || l.en)) || ""; };
  const current = () => { const text = now && textOf(now); return text ? { pid: now.pid, name: now.name, text, out: !!now.out, about: now.about || "" } : null; };

  function make() {
    if (box) return;
    box = document.createElement("p"); box.className = "say"; box.hidden = true;
    box.setAttribute("aria-live", "polite");
    box.append(document.createElement("b"), document.createElement("span"));   // textContent only: people write what they like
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
    const flat = document.body.classList.contains("is-flat");
    if (flat) {                                       // looked at five times a second is enough here: the page may be scrolled
      frame = root.requestAnimationFrame(() => { frame = -1; slow = setTimeout(seek, 200); });
      const row = document.querySelector("#app .said-line"), r = row && row.getBoundingClientRect(), bar = document.querySelector("#app .topbar");
      if (r && r.top >= (bar ? bar.getBoundingClientRect().bottom : 0) && r.bottom <= root.innerHeight) { box.hidden = true; return; }
    } else frame = root.requestAnimationFrame(seek);
    if (document.querySelector(READING)) { box.hidden = true; return; }
    const [name, text] = box.children;
    const who = c.out ? `${c.name} (${I.t("chatOutside")})` : c.about ? `${c.name}, ${c.about}` : c.name;
    if (name.textContent !== who) name.textContent = who;
    if (text.textContent !== c.text) { text.textContent = c.text; place = null; }
    box.hidden = false;
    box.style.visibility = "hidden";
    const shown = (n) => !n.checkVisibility || n.checkVisibility({ visibilityProperty: true });
    const taken = Array.from(document.querySelectorAll(BUSY)).filter(shown).map((n) => n.getBoundingClientRect()).filter((r) => r.width > 2 && r.height > 2);
    const id = root.CSS.escape(c.pid), tag = Array.from(document.querySelectorAll(`.stage .tag3[data-pid="${id}"], .guests [data-guest="${id}"], .chalk-name[data-id="${id}"]`)).find(shown);
    const a = tag ? tag.getBoundingClientRect() : null;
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

  function clear(onlyBots) {
    if (onlyBots) { next = next.filter((x) => x.text); if (!now || now.text) return; }
    else next = [];
    stop();
    turn();
  }
  function stop() {
    clearTimeout(timer);
    if (frame) root.cancelAnimationFrame(frame);
    clearTimeout(slow);
    frame = 0; now = null; place = null;
    if (box) box.hidden = true;
    const f = done; done = null;
    if (f) f();
  }
  function show(pid, id, name, redraw, about, begin) { if (lineOf(id)) queue({ pid, id, name, redraw, about, begin }); }
  function write(m, redraw) { queue({ pid: m.pid, name: m.name, text: m.text, out: m.out, redraw }); }
  function queue(x) {
    // a bot's line makes room at once, a person's stays long enough to be read
    if (now && now.text) { next = next.concat(x).slice(-4); soon(); } else { stop(); start(x); }
  }
  function soon() { clearTimeout(timer); timer = setTimeout(over, Math.max(0, since + LEAST - Date.now())); }
  function over() { stop(); turn(); }
  function turn() { const x = next.shift(); if (x) { start(x); if (next.length) soon(); } }
  function start(x) {
    const redraw = x.redraw;
    make();
    now = x; since = Date.now(); place = null; done = redraw || null;
    // on the flat screen somebody else's opened card may lie over the row for its four seconds
    const flat = document.body.classList.contains("is-flat");
    timer = setTimeout(over, (flat ? 6000 : 2600) + Math.min(170, textOf(x).length) * 35);
    if (redraw) redraw();
    if (x.begin) x.begin(textOf(x));
    if (!frame) seek();
  }
  root.BUNKER_SAY = { show, write, clear, current };
})(window);

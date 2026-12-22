/*
 * BUNKER — how it works, on three cards. Before the first game they lie over the door: on the landing page and, for whoever was
 * invited, in the waiting room. Once per device; later the menu shows them again. A phone shows one after the other, a laptop all three.
 * They lie only where nothing has to be pressed, go away by themselves when the game wants something, and nobody waits for them.
 *   BUNKER_HOW.show()       from the menu
 *   BUNKER_HOW.sync(app)    after every render: may they lie here, and where
 *   BUNKER_HOW.close()
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N, t = I.t, P = root.BUNKER_PICTOGRAMS, KEY = "bunker-how", PICS = [P.wheel, P.profession, P.action];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let seen = false, asked = false, at = 0, box = null, app = null, when = null, painted = "";
  try { seen = localStorage.getItem(KEY) === "1"; } catch (e) { /* */ }
  const done = () => { if (!seen) { seen = true; try { localStorage.setItem(KEY, "1"); } catch (e) { /* */ } } };

  function make() {
    box = document.createElement("section"); box.className = "how"; box.id = "how"; box.hidden = true;
    document.body.append(box);
    box.addEventListener("click", (ev) => {
      const n = ev.target.closest("[data-how]"); if (!n) return;
      if (n.dataset.how === "next" && at < 2 && !box.classList.contains("is-all")) next(); else close(true);
    });
  }
  function next() {
    const card = box.querySelector(".how-card.is-0"), key = document.activeElement && box.contains(document.activeElement) && document.activeElement.dataset.how;
    if (root.BUNKER_SOUND) root.BUNKER_SOUND.flip();
    if (card && card.animate && !root.matchMedia("(prefers-reduced-motion: reduce)").matches) {      // the read card slides off the pile
      const away = card.cloneNode(true); away.removeAttribute("data-how"); away.setAttribute("aria-hidden", "true"); away.classList.add("is-away"); box.append(away);
      setTimeout(() => away.remove(), 320);
    }
    at++; paint();
    if (key) { const b = box.querySelector(".how-btns .pl:last-child"); if (b) b.focus({ preventScroll: true }); }
  }
  function close(read) { if (read) { done(); if (root.BUNKER_SOUND) root.BUNKER_SOUND.flip(); } asked = false; at = 0; painted = ""; if (box) { box.hidden = true; box.textContent = ""; } }
  function show() { asked = true; at = 0; painted = ""; when = null; if (app) sync(app); }

  // what the game wants from you now; when this changes, cards called up during a game go away
  const moment = (v) => (v && v.players ? [v.phase, v.round, !!v.turn && v.turn.pid === v.you].join() : "door");
  function wanted() {
    const v = app.view, lobby = app.screen === "room" && v && v.phase === "lobby", landing = app.screen === "landing";
    if (v && v.players) {
      done();                                                                                       // the first game has begun
      if (asked && when === null) when = moment(v);
      if (asked && (when !== moment(v) || app.scene || app.ui.lift || app.ui.see || app.ui.tab || app.ui.drag || app.ui.look || app.ui.play)) close();
      return asked;
    }
    if (lobby && v.you === v.hostId) done();                                                        // the host needs the code on the door
    if (asked) return lobby || landing;
    return !seen && (lobby || landing);
  }
  function sync(a) {
    app = a;
    if (!wanted()) { if (box) { box.hidden = true; box.textContent = painted = ""; } return; }
    if (!box) make();
    // the free part of the screen between the small buttons at the top and everything else
    const W = root.innerWidth, H = root.innerHeight, edge = (sel, side, or) => { const n = document.querySelector(sel); return n ? n.getBoundingClientRect()[side] : or; };
    const top = Math.max(edge(".menu-btn", "bottom", 56), edge(".net-line:not([hidden])", "bottom", 0), edge(".found", "bottom", 0)) + 8, low = Math.min(edge(".door-low", "top", H), edge(".dock", "top", H)) - 10;
    const all = W >= 1024 && low - top > 330, room = low - top - 56, k = Math.min(all ? 268 : 262, W * .68, room * 63 / 88);
    if (k < 130 || app.ui.menu || app.ui.set) { box.hidden = true; return; }                        // the keyboard is up, or the menu is open
    box.hidden = false; box.classList.toggle("is-all", all);
    box.style.setProperty("--card-w", k.toFixed(0) + "px"); box.style.top = top + "px"; box.style.height = low - top + "px";
    if (painted !== [at, all, I.lang].join()) paint();
  }
  function paint() {
    const all = box.classList.contains("is-all"), text = t("how"), last = all || at === 2;
    painted = [at, all, I.lang].join();
    box.setAttribute("aria-label", t("howToPlay"));
    const card = (i) => `<button type="button" class="how-card how-${i + 1} is-${all ? i : i - at}" data-how="next" ${!all && i > at ? 'aria-hidden="true" tabindex="-1"' : ""}><span class="bk-card"><span class="bk-card__label"><span>${esc(text[i][0])}</span>${PICS[i]}</span><span class="bk-card__face"></span><span class="bk-card__text">${esc(text[i][1])}</span></span></button>`;
    const btn = (how, label) => `<button type="button" class="pl pl-s" data-how="${how}">${esc(label)}</button>`;
    // the last of the pile first, so the one to read lies on top
    box.innerHTML = `<div class="how-pile">${[0, 1, 2].filter((i) => all || i >= at).sort((a, b) => (all ? a - b : b - a)).map(card).join("")}</div><div class="how-btns">${last ? btn("skip", t("howDone")) : btn("skip", t("skip")) + btn("next", t("howNext"))}</div>`;
    box.querySelectorAll(".bk-card").forEach((n) => root.BunkerCards.fit(n));
  }
  if (document.fonts) document.fonts.ready.then(() => { if (box && !box.hidden) paint(); });
  let later = null;
  root.addEventListener("resize", () => { clearTimeout(later); later = setTimeout(() => { if (app) sync(app); }, 180); });
  root.BUNKER_HOW = { show, sync, close, get open() { return !!box && !box.hidden; } };
})(window);

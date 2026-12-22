/*
 * BUNKER — when somebody else's card is opened, everybody sees it: big, with the name, for a few seconds.
 * It lies above the screen on its own, so redrawing the game does not touch it. Several in a row wait in line.
 *   BUNKER_OPENED.show({ name, cat, card, capacity, mine })   mine: it is your turn, so the card takes no taps
 *   BUNKER_OPENED.clear()
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N, t = I.t, LONG = 4000, SHORT = 2500;
  let box = null, said = null, timer = null, until = 0, line = [];

  function make() {
    if (box) return;
    box = document.createElement("div"); box.className = "opened"; box.hidden = true;
    said = document.createElement("p"); said.className = "sr"; said.setAttribute("aria-live", "polite");
    document.body.append(box, said);
    box.addEventListener("click", next);
    // where the card lets taps through (see css/table.css), any tap puts it away and still does its own work
    document.addEventListener("pointerdown", () => { const c = !box.hidden && box.querySelector(".opened-card"); if (c && getComputedStyle(c).pointerEvents === "none") next(); }, { passive: true });
  }
  function next() {
    clearTimeout(timer); timer = null;
    const o = line.shift();
    if (!o) { box.hidden = true; box.textContent = ""; return; }
    const label = t("cat_" + o.cat), text = I.value(o.cat, o.card, { capacity: o.capacity }), head = t("cardOpened", { name: o.name });
    const H = root.BUNKER_HUD, card = H.bigCard({ cat: o.cat, label, text, mark: `<span class="ink ink-l ink-word is-new" aria-hidden="true">${t("revealed")}</span>` });
    box.innerHTML = `<p class="opened-name" aria-hidden="true"></p><div class="opened-card"><div class="opened-front">${card}</div><div class="opened-back" aria-hidden="true">${root.BunkerCards.back(t("title")).outerHTML}</div></div>`;
    box.querySelector(".opened-name").textContent = head;
    box.classList.toggle("is-through", !!o.mine);
    box.hidden = false;
    H.fit(box);
    said.textContent = `${head}. ${label}: ${text}`;
    wait(line.length ? SHORT : LONG);
  }
  function wait(ms) { clearTimeout(timer); until = Date.now() + ms; timer = setTimeout(next, ms); }
  function show(o) {
    make();
    line.push(o);
    if (box.hidden) next();
    else if (until - Date.now() > SHORT) wait(SHORT);
  }
  // the turn can reach you while a card is still up
  function mine(on) { if (box && !box.hidden && on) box.classList.add("is-through"); }
  function clear() {
    line = [];
    if (box) next();
  }
  root.BUNKER_OPENED = { show, mine, clear };
})(window);

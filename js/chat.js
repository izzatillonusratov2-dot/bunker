/*
 * BUNKER — the text chat for everybody in the room, inside or out. One small square button in the top bar opens the last
 * lines and a field to write in, right below the bar: the keyboard of a phone comes from the other end of the screen.
 * The host decides what is a message (js/host.js): 200 letters, not too fast, nothing from somebody who is muted.
 *   to the host:   { t:"chat", text }
 *   from the host: { t:"chat", all:[m] }   { t:"chat", add:m }   { t:"chat", no:key }      m: { n, pid, name, text, out }
 * It lives beside #app, which is drawn anew all the time: what you are writing stays.
 *
 *   BUNKER_CHAT.init({ send, me, changed, say, plate })   button()   toggle()   close()   onMessage(msg)   sync(app)   reset()
 *   BUNKER_CHAT.mark()   the small sign at the name of somebody the host has muted
 *   BUNKER_CHAT.height() the height of the screen, without the keyboard while you write
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N, t = I.t, body = document.body, KEEP = 50;
  const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square" stroke-linejoin="miter"';
  const svg = (b) => `<svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">${b}</svg>`;
  const PLATE = `<path ${S} d="M4 5h20v14H14l-5 5v-5H4z"/>`;
  const ICON = { chat: svg(PLATE + `<path ${S} d="M9 10h10M9 14.2h6"/>`), off: svg(PLATE + `<path ${S} d="M4 3l20 20"/>`), close: svg(`<path ${S} d="M7 7l14 14M21 7 7 21"/>`), send: svg(`<path ${S} d="M5 14h17M15.5 7.5 22 14l-6.5 6.5"/>`) };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const touch = () => !!root.matchMedia && root.matchMedia("(pointer: coarse)").matches;

  let hooks = null, box = null, list = null, form = null, input = null, off = null;
  let lines = [], open = false, code = "", read = 0, sent = "", hushed = false, held = 0, drawn = "";

  const me = () => hooks && hooks.me();
  const unread = () => lines.filter((m) => m.n > read && m.pid !== me()).length;
  const load = () => { try { return Number(sessionStorage.getItem("bunker-chat-" + code)) || 0; } catch (e) { return 0; } };
  function seen() {
    read = lines.length ? lines[lines.length - 1].n : read;
    try { sessionStorage.setItem("bunker-chat-" + code, String(read)); } catch (e) { /* */ }
  }

  function make() {
    if (box) return;
    box = document.createElement("section"); box.className = "chat"; box.id = "chat"; box.hidden = true;
    list = document.createElement("ol"); list.className = "chat-list"; list.setAttribute("role", "log"); list.tabIndex = 0;
    form = document.createElement("form"); form.className = "chat-form"; form.autocomplete = "off"; form.noValidate = true;
    form.innerHTML = `<label class="pl pl-in"><span class="sr"></span><input id="chat-text" type="text" maxlength="200" autocomplete="off" enterkeyhint="send"></label><button type="submit" class="pl pl-s pl-i pl-go">${ICON.send}</button>`;
    input = form.querySelector("input");
    off = document.createElement("p"); off.className = "chat-off"; off.hidden = true;
    box.append(list, form, off); body.append(box);
    form.addEventListener("submit", (ev) => { ev.preventDefault(); write(); });
    input.addEventListener("focus", hold); input.addEventListener("blur", () => setTimeout(letGo, 350));
  }

  /* ---------- the lines: only ever plain text ---------- */
  function row(m) {
    const li = document.createElement("li"), who = document.createElement("b"), text = document.createElement("span");
    li.dataset.n = m.n; if (m.pid === me()) li.className = "is-mine";
    who.textContent = m.pid === me() ? t("verdictYou") : m.name;
    text.textContent = m.text;
    li.append(who);
    if (m.out) { const x = document.createElement("i"); x.className = "chat-out"; x.textContent = t("chatOutside"); li.append(x); }
    li.append(text);
    return li;
  }
  function draw() {
    const key = [I.lang, me(), lines.length && lines[0].n, lines.length && lines[lines.length - 1].n].join();
    if (key === drawn) return;
    const low = !drawn || list.scrollHeight - list.scrollTop - list.clientHeight < 60 || (lines.length && lines[lines.length - 1].pid === me());
    drawn = key;
    list.replaceChildren(...lines.map(row));
    if (!lines.length) { const li = document.createElement("li"); li.className = "is-empty"; li.textContent = t("chatEmpty"); list.append(li); }
    if (low) list.scrollTop = list.scrollHeight;
  }

  /* ---------- the keyboard of a phone: the room behind it keeps its size ---------- */
  function hold() {
    if (!touch()) return;
    held = Math.max(held, root.innerHeight); wide = root.innerWidth;
    body.style.setProperty("--held", held + "px"); body.classList.add("is-held");
    place();
  }
  let wide = 0;
  function letGo() {
    if (!held || document.activeElement === input) return;
    held = 0; body.classList.remove("is-held");
    root.scrollTo(0, body.classList.contains("is-glass") ? 0 : root.scrollY);
    root.dispatchEvent(new Event("resize"));
  }
  const height = () => held || root.innerHeight;
  // the phone was turned while writing: the held size is worth nothing any more
  root.addEventListener("resize", () => { if (held && root.innerWidth !== wide) { held = 0; hold(); } else if (open) place(); }, true);
  if (root.visualViewport) for (const ev of ["resize", "scroll"]) root.visualViewport.addEventListener(ev, () => { if (open) place(); });

  /** Below the top bar, above your cards and buttons, above the keyboard. */
  function place() {
    if (!box || box.hidden) return;
    const flat = body.classList.contains("is-flat"), bar = document.querySelector(flat ? "#app .topbar" : "#app .chat-btn"), low = document.querySelector("#app :is(.dock, .door-low, .report-btns)");
    const vv = root.visualViewport, shift = vv && held ? Math.round(vv.offsetTop) : 0, H = height();
    const top = Math.max(0, bar ? bar.getBoundingClientRect().bottom : 54) + 8, floor = Math.min(low && !flat ? low.getBoundingClientRect().top : H, vv ? vv.height + shift : H) - 8;
    box.style.top = Math.round(top + shift) + "px";
    box.style.maxHeight = Math.round(Math.max(104, Math.min(H * .42, floor - top - shift))) + "px";
    const r = box.getBoundingClientRect();
    body.style.setProperty("--chat-low", Math.round(r.bottom) + "px"); body.style.setProperty("--chat-h", Math.round(r.height) + "px");
  }

  /* ---------- writing ---------- */
  function write() {
    const text = input.value.trim();
    if (!text) return;
    if (!hooks.send(text)) { hooks.say(t("errChatLost")); return; }       // it stays in the field
    sent = text; input.value = "";
  }
  function onMessage(msg) {
    make();
    if (msg.no) { if (!input.value) input.value = sent; hooks.say(t(msg.no)); return; }
    if (msg.all) { lines = msg.all.slice(-KEEP); drawn = ""; }
    else if (msg.add && !lines.some((m) => m.n === msg.add.n)) {
      lines = lines.concat(msg.add).slice(-KEEP);
      if (!open && msg.add.pid !== me()) hooks.plate(msg.add);
    }
    if (open) { draw(); seen(); place(); if (msg.all) list.scrollTop = list.scrollHeight; }
    hooks.changed();
  }

  /* ---------- open and shut ---------- */
  function toggle(on) {
    make();
    open = on === undefined ? !open : !!on;
    if (open) seen(); else if (document.activeElement === input) input.blur();
    hooks.changed();
    if (open) { list.scrollTop = list.scrollHeight; if (!touch() && !hushed) input.focus({ preventScroll: true }); }
  }
  /** After every render: is there a room, is somebody reading something else, has the host muted you? */
  function sync(app) {
    make();
    const v = app.view, ui = app.ui, here = app.screen === "room" && !!v, roster = here ? (v.meta && v.meta.roster) || v.roster || [] : [], self = roster.find((p) => p.id === me());
    if (here && app.code && app.code !== code) { code = app.code; read = load(); hooks.changed(); return; }
    const was = hushed; hushed = !!(self && self.hushed);
    if (open && (!here || ui.menu || ui.set || ui.tab || ui.see || ui.look || ui.lift || ui.turned || ui.drag || ui.sheet)) { open = false; if (document.activeElement === input) input.blur(); hooks.changed(); return; }
    box.hidden = !open || !!app.scene;
    body.classList.toggle("has-chat", !box.hidden);
    box.setAttribute("aria-label", t("chat")); input.placeholder = t("chatWrite"); form.querySelector(".sr").textContent = t("chatWrite"); form.querySelector("button").setAttribute("aria-label", t("chatSend"));
    form.hidden = hushed; off.hidden = !hushed; off.textContent = t("hushedYou");
    if (hushed !== was && here) hooks.say(t(hushed ? "hushedYou" : "hushedFree"), !hushed);
    if (open) { draw(); place(); }
    // the names on the door outside
    document.querySelectorAll("#app .chalk-name").forEach((n) => { const p = roster.find((x) => x.id === n.dataset.id), has = n.querySelector(".hush-mark"); if (p && p.hushed && !has) n.insertAdjacentHTML("beforeend", mark()); else if (has && !(p && p.hushed)) has.remove(); });
  }
  function reset() { lines = []; read = 0; code = ""; sent = ""; hushed = false; drawn = ""; open = false; if (input) { input.value = ""; input.blur(); } if (box) box.hidden = true; body.classList.remove("has-chat"); }

  function button() {
    const n = open ? 0 : unread(), label = open ? t("close") : hushed ? t("chat") + ". " + t("hushedBadge") : n ? t("chatNew", { n }) : t("chat");
    return `<button type="button" class="pl pl-s pl-i chat-btn ${hushed ? "is-hushed" : ""}" data-k="chat" data-act="chat" aria-expanded="${open}" aria-controls="chat" aria-label="${esc(label)}">${open ? ICON.close : hushed ? ICON.off : ICON.chat}${n ? `<b class="chat-n" aria-hidden="true">${n > 9 ? "9+" : n}</b>` : ""}</button>`;
  }
  const mark = () => `<i class="hush-mark" role="img" aria-label="${esc(t("hushedBadge"))}">${ICON.off}</i>`;

  root.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && open) { ev.stopPropagation(); toggle(false); } }, true);
  root.BUNKER_CHAT = { init(h) { hooks = h; }, button, toggle, close() { if (open) toggle(false); }, onMessage, sync, reset, mark, height, get open() { return open; }, get held() { return !!held; }, get lines() { return lines; } };
})(window);

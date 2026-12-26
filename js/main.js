/*
 * BUNKER — boot and routing. Owns the session (host or client), feeds views to the UI,
 * turns events into sound, toasts and animation, and runs the countdown display.
 */
(function (root) {
  "use strict";
  const Net = root.BUNKER_NET;
  const Host = root.BUNKER_HOST;
  const UI = root.BUNKER_UI;
  const I = root.BUNKER_I18N;
  const Snd = root.BUNKER_SOUND;
  const Stay = root.BUNKER_STAY;
  const Chat = root.BUNKER_CHAT;
  const t = I.t;

  const params = new URLSearchParams(location.search);
  const LOCAL = params.get("local") === "1";
  const DEV = params.get("dev") === "1";
  const reduced = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const app = {
    screen: "landing", view: null, offset: 0, role: null, host: null, client: null,
    code: null, name: load("bunker-name") || "", local: LOCAL, dev: DEV,
    prefillCode: (params.get("room") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4),
    formError: null, goneKey: null, savedHost: null, net: null, elsewhere: null, // net: what is happening to the connection
    ui: { expanded: new Set(), drawer: false, selected: null, sheet: null,
      tab: null, lift: null, turned: null, play: null, mark: null, menu: false, drag: null, // over the 3D table: open thing (table, news, bunker), lifted card, card just turned, special card being aimed, marked person
      see: null, look: null, cat: "profession", log: false, found: null, inked: {}, set: false }, // whose cards you read, which of them is up close, the category on the cloth, the log in the menu, the room just found, cards just stamped
    in3d: false, third: load("bunker-third") === "1", door: true, scene: null, out: false, fin: null, // js/finale.js: somebody is leaving, you stand outside, the pages of the ending
    anim: new Set(), wide: false, briefKey: null, briefDone: false
  };
  root.BUNKER_APP = app; // handy for tests and debugging

  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function store(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* */ } }
  function sload(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } }
  function sstore(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* */ } }
  // Each tab keeps its own seat token (sessionStorage survives a reload). localStorage keeps a
  // copy so a phone that killed the tab can still rejoin from the invite link.
  function tokenFor(code, mode) {
    const k = "bunker-token-" + code;
    let tk = sload(k);
    if (!tk && mode === "rejoin") tk = load(k);
    if (!tk) tk = Net.randomId(12);
    sstore(k, tk); store(k, tk);
    return tk;
  }
  function setUrl(code) {
    const p = new URLSearchParams(location.search);
    if (code) p.set("room", code); else p.delete("room");
    const q = p.toString();
    history.replaceState(null, "", location.pathname + (q ? "?" + q : ""));
  }
  function inviteLink() {
    const p = new URLSearchParams();
    p.set("room", app.code);
    if (LOCAL) p.set("local", "1");
    if (DEV) p.set("dev", "1");
    return location.origin + location.pathname + "?" + p.toString();
  }

  /* ---------- rendering ---------- */
  const el = document.getElementById("app");
  function screenKey() {
    if (app.screen !== "room" || !app.view) return app.screen;
    const v = app.view;
    if (v.phase === "briefing") return "briefing:" + v.catastrophe + v.years + v.players.length;
    return v.phase === "lobby" ? "lobby" : v.phase === "end" ? "end" : "game";
  }
  let lastKey = null;
  function render() {
    app.wide = root.innerWidth >= 1024;
    Stay.awake(app.screen === "room");
    const key = screenKey();
    app.in3d = (key === "game" || key === "end") && (t3.state === "loading" || t3.state === "on");
    app.door = key !== "game" && key !== "end";
    // the briefing types itself out: only update the parts that change
    if (key === lastKey && key.startsWith("briefing:")) { updateBriefing(); hall3d(key); stage3d(key); return; }
    const scroll = {};
    el.querySelectorAll("[data-scroll]").forEach((n) => { scroll[n.dataset.scroll] = [n.scrollLeft, n.scrollTop]; });
    const winY = root.scrollY;
    const focus = document.activeElement && document.activeElement.dataset ? Object.assign({}, document.activeElement.dataset) : null;
    const landingInput = key === "landing" && lastKey === "landing" ? { name: val("name"), code: val("code") } : null;
    const html = UI.render(app);
    document.body.classList.toggle("is-glass", app.door || app.in3d); document.body.classList.toggle("is-flat", !(app.door || app.in3d));
    document.body.classList.toggle("is-outside", app.in3d && app.out);
    if (key === lastKey && (app.door ? el.querySelector(".door-top") : app.in3d && el.querySelector(".g3"))) { const box = document.createElement("div"); box.innerHTML = html; morph(el, box, true); } else el.innerHTML = html;
    if (app.in3d || el.querySelector(".ev-cards")) root.BUNKER_HUD.fit(el);
    if (landingInput) { setVal("name", landingInput.name); setVal("code", landingInput.code); }
    el.querySelectorAll("[data-scroll]").forEach((n) => { const at = scroll[n.dataset.scroll]; if (at) { n.scrollLeft = at[0]; n.scrollTop = at[1]; } });
    if (key === lastKey) root.scrollTo(0, winY);
    else root.scrollTo(0, 0);
    if (focus && focus.act) {
      const sel = "[data-act='" + focus.act + "']" + (focus.id ? "[data-id='" + focus.id + "']" : "") + (focus.cat ? "[data-cat='" + focus.cat + "']" : "") + (focus.v ? "[data-v='" + focus.v + "']" : "");
      const n = el.querySelector(sel);
      if (n) n.focus({ preventScroll: true });
    }
    const before = lastKey;
    if (app.in3d && app.out) hatchFrame();
    if (app.anim.has("verdict") && !reduced) shake();
    lastKey = key;
    hall3d(key, before);
    stage3d(key);
    app.anim.clear();
    root.BUNKER_HOW.sync(app);
    updateTimers(true);
    const sk = document.querySelector(".skip-link"); if (sk) sk.textContent = t("skipLink");
    document.title = app.code && app.screen === "room" ? t("title") + " " + app.code : t("title");
    Chat.sync(app);
  }
  /* Over the 3D table the page is not rebuilt: only what differs is changed, so cards glide, a turning card
   * keeps turning and the keyboard focus stays while messages arrive. data-k names a thing that stays the same. */
  function morph(a, b, top) {
    if (!top) {
      for (const x of Array.from(a.attributes)) if (!b.hasAttribute(x.name) && !(x.name === "style" && a.dataset.guest)) a.removeAttribute(x.name); // the 3D hall moves the names
      for (const x of Array.from(b.attributes)) if (a.getAttribute(x.name) !== x.value) a.setAttribute(x.name, x.value);
    }
    const kin = (x, y) => x.nodeType === y.nodeType && x.nodeName === y.nodeName && (x.nodeType !== 1 || x.dataset.k === y.dataset.k);
    let at = a.firstChild;
    for (const y of Array.from(b.childNodes)) {
      let x = at;
      while (x && !kin(x, y)) x = x.nextSibling;
      if (!x) { a.insertBefore(y, at); continue; }
      while (at !== x) { const next = at.nextSibling; at.remove(); at = next; }
      at = x.nextSibling;
      if (x.nodeType === 1) morph(x, y); else if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue;
    }
    while (at) { const next = at.nextSibling; at.remove(); at = next; }
  }
  const val = (id) => { const n = document.getElementById(id); return n ? n.value : ""; };
  const setVal = (id, v) => { const n = document.getElementById(id); if (n) n.value = v; };

  function shake() {
    el.classList.remove("shake");
    void el.offsetWidth;
    el.classList.add("shake");
    setTimeout(() => el.classList.remove("shake"), 500);
  }

  /* ---------- the entrance (js/door.js, js/entrance3d.js) ----------
   * A still picture of the hall is there at once; the same hall in 3D, with everybody who joined, takes its place
   * when it is loaded. Without WebGL the picture stays and the names stand in front of it. */
  const doorEl = document.getElementById("entrance"), hallEl = doorEl.querySelector(".hall"), signEl = doorEl.querySelector(".poster-sign"), DOOR = root.BUNKER_DOOR, body = document.body;
  const h3 = { state: "off", api: null, no: 0, opening: false, crew: null, at: null };
  app.hall3d = h3;
  function loadHall() {
    if (!can3d()) { h3.state = "failed"; quiet(); return; }
    const no = ++h3.no;
    h3.state = "loading"; quiet(); root.BUNKER_AHEAD.hall();
    import("./entrance3d.js").then((m) => m.mount(hallEl, { calm: reduced, onFail: () => { if (no === h3.no) { closeHall("failed"); render(); } }, onTap: tapHall })).then(async (api) => {
      if (no !== h3.no) { api.dispose(); return; }
      h3.api = api; h3.at = null; h3.crew = null;
      if (document.fonts) await document.fonts.load('800 40px "Big Shoulders Stencil"', "NO ROOM").catch(() => {});
      await crew(true);
      if (no !== h3.no) return;
      h3.state = "on"; api.run(true); hallEl.classList.add("is-on");
      hall3d(screenKey(), lastKey);
      await api.ready(); rest();
    }).catch((e) => { console.warn("No 3D entrance:", e && e.message); if (no === h3.no) { closeHall("failed"); render(); } });
  }
  function closeHall(state) {
    h3.no++; h3.opening = h3.out = false;
    if (h3.api) { try { h3.api.dispose(); } catch (e) { /* already gone */ } }
    h3.api = null; h3.state = state || "off"; h3.crew = null; quiet();
    hallEl.classList.remove("is-on"); body.classList.remove("has-hall", "is-opening"); body.classList.add("no-hall");
  }
  /** The order of loading (js/ahead.js): what somebody is waiting for goes first, the background sounds wait until then. */
  let calmed = false;
  function quiet() { Snd.wait(h3.state === "loading" || t3.state === "loading" || (h3.state === "on" && !calmed)); }
  function rest() { const done = () => { calmed = true; quiet(); }; if (h3.state === "on") root.BUNKER_AHEAD.table().then(done); else done(); }
  /** Tell the hall who is here. Whoever was in the room before you came already stands there. */
  function crew(now) {
    if (!h3.api) return null;
    const v = app.screen === "room" && app.view && app.view.phase === "lobby" ? app.view : null, list = v ? v.roster : [], key = list.map((p) => p.id + p.online).join() + (app.wide ? "w" : "") + (root.innerWidth > root.innerHeight * 1.05);
    if (key === h3.crew) return null;
    const settled = now || !h3.crew || h3.crew.startsWith("w") || /^(true|false)/.test(h3.crew);
    h3.crew = key;
    return h3.api.people(list.map((p) => ({ id: p.id, online: p.online })), v ? v.you : null, settled);
  }
  function hallFrame() {
    const W = doorEl.clientWidth || root.innerWidth, H = doorEl.clientHeight || root.innerHeight, low = el.querySelector(".door-low"), v = app.view;
    if (app.screen === "room" && v && v.phase !== "lobby" && h3.at) return;           // on the way in the picture stays as it was
    const bottom = low ? H - low.getBoundingClientRect().top : H * .3, n = app.screen === "room" && v && v.roster ? v.roster.length : 0, f = DOOR.frame(W, H, 10, bottom, n), was = h3.at;
    if (was && was.W === W && was.n === n && Math.abs(was.k - f.k) < 6 && Math.abs(was.y - f.y) < 14) return;     // another line of text does not move the hall
    h3.at = Object.assign({ W, n }, f);
    for (const [k, x] of [["--k", f.k], ["--x", f.x], ["--y", f.y]]) doorEl.style.setProperty(k, x.toFixed(1) + "px");
    signEl.style.top = (f.y - f.k * .4455).toFixed(1) + "px";
    if (h3.api) h3.api.frame(f, h3.state !== "on" || !was || was.W !== W);
  }
  let painted = null;
  function hall3d(key, before) {
    const report = key.startsWith("briefing:"), c = body.classList;
    c.toggle("is-door", app.door); c.toggle("is-report", report);
    if (app.door) {
      c.remove("is-entering");
      const want = DOOR.sign(app), fonts = document.fonts && document.fonts.status;
      if (want + fonts !== painted) { painted = want + fonts; DOOR.letters(signEl, want); }
      doorEl.setAttribute("aria-label", t("hallLabel"));
      if (h3.api) h3.api.sign(want);
      hallFrame();
      if (h3.state === "off" && ["landing", "lobby"].includes(key)) loadHall();
      if (h3.state === "failed" && key === "landing" && before && before !== "landing") h3.state = "off";
      if (h3.state === "on" && !report) crew();
    }
    c.toggle("has-hall", h3.state === "on"); c.toggle("no-hall", h3.state !== "on");
    if (report && key !== before && before !== undefined) wayIn(key);
    if (!app.door && (before === undefined || before === null || before !== key) && !leaving && (h3.state !== "off" || (before && before !== "game" && before !== "end"))) toTable();
  }
  /** The host has started: the door opens, then the situation report is typed. */
  async function wayIn(key) {
    if (h3.state !== "on" || h3.api.state !== "shut") { if (h3.state === "loading") closeHall("off"); startBriefing(); return; }
    h3.opening = true; body.classList.add("is-opening");
    const api = h3.api, there = await Promise.race([api.ready(), sleep(2500)]);
    if (api !== h3.api) return;
    if (!there) { closeHall("off"); if (screenKey() === key) { startBriefing(); stage3d(key); } return; }      // a slow line: the way in is a picture this time
    Snd.open(); await api.open();
    if (api !== h3.api) return;
    h3.opening = false; body.classList.remove("is-opening"); api.run(false);
    if (screenKey() === key) { startBriefing(); stage3d(key); }
  }
  /** Through the door to the table: it stays dark until everybody there sits. */
  let leaving = false;
  async function toTable() {
    leaving = true; h3.opening = false; body.classList.add("is-entering"); doorEl.dataset.wait = "";
    const slow = setTimeout(() => { doorEl.dataset.wait = t("tableLoading"); }, 1700), api = h3.api, no = h3.no;
    if (api && h3.state === "on") await api.enter();
    if (app.screen === "room" && t3.state === "off") stage3d(screenKey());
    while (t3.state === "loading" && !app.door) await new Promise((ok) => setTimeout(ok, 60));
    clearTimeout(slow); doorEl.dataset.wait = ""; leaving = false;
    body.classList.remove("is-entering");
    if (!app.door) setTimeout(() => { if (!app.door && no === h3.no) closeHall("off"); }, reduced ? 0 : 700);
  }
  function tapHall(id) {
    const ui = app.ui, v = app.view;
    if (ui.menu || ui.set) { ui.menu = ui.set = false; render(); return; }
    if (!id || !v || v.phase !== "lobby") { if (ui.mark) ACT.unmark({}); return; }
    if (v.you === v.hostId && id !== v.hostId) ACT.guest({ id }); else if (h3.api) h3.api.greet(id);
  }

  /* ---------- the 3D table (js/table3d.js) ----------
   * Loaded when a game starts, while everybody reads the situation report. Without WebGL or
   * three.js the state becomes "failed" and the same game runs on the flat screen. */
  const stageEl = document.getElementById("stage");
  const t3 = { state: "off", api: null, no: 0, timer: null };
  app.table3d = t3;
  function can3d() {
    try {
      if (!HTMLScriptElement.supports || !HTMLScriptElement.supports("importmap") || !root.DecompressionStream) return false;
      const gl = document.createElement("canvas").getContext("webgl2");
      if (!gl) return false;
      const lose = gl.getExtension("WEBGL_lose_context"); if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }
  function open3d() {
    if (!can3d()) { t3.state = "failed"; quiet(); return; }
    const no = ++t3.no;
    t3.state = "loading"; quiet();
    t3.timer = setTimeout(() => drop3d(no), 60000);
    import("./table3d.js").then((m) => m.mount(stageEl, { calm: reduced, onFail: () => drop3d(no), onTap: tapRoom })).then(async (api) => {
      if (no !== t3.no || t3.state !== "loading") { api.dispose(); return; }
      t3.api = api;
      if (app.out) { t3.outs = true; await api.outside(true).catch(() => {}); }
      await api.update(app.view);
      if (app.fin) api.mood(app.fin.mood || null);
      if (no !== t3.no || t3.state !== "loading") return;
      clearTimeout(t3.timer);
      t3.state = "on"; quiet();
      stageEl.classList.add("is-ready"); body.classList.add("may-leave");      // now the hatch may be loaded, too
      // drawn while the room was still off, the screen is the flat one and would stay so until the next move
      const key = screenKey();
      if (!app.in3d && (key === "game" || key === "end")) render(); else stage3d(key);
    }).catch((e) => { console.warn("No 3D table:", e && e.message); drop3d(no); });
  }
  function close3d(state) {
    clearTimeout(t3.timer);
    t3.no++;
    if (t3.api) { try { t3.api.dispose(); } catch (e) { /* already gone */ } }
    t3.api = null; t3.state = state; t3.outs = false; quiet();
    stageEl.textContent = "";
    stageEl.classList.remove("is-ready");
  }
  function drop3d(no) { if (no !== t3.no) return; close3d("failed"); render(); }
  // after every render: show or hide the room and tell it which parts of the screen are covered
  function stage3d(key) {
    const v = app.view, playing = app.screen === "room" && v && v.phase !== "lobby";
    if (playing && t3.state === "off" && !h3.opening) { open3d(); if (t3.state === "failed" && app.in3d) { render(); return; } }
    if (!playing && t3.state === "failed") t3.state = "off"; // the next game may try again
    document.body.classList.toggle("is-3d", app.in3d);
    stageEl.tabIndex = app.in3d ? 0 : -1;
    stageEl.setAttribute("aria-label", t("tableLabel"));
    stageEl.dataset.wait = t("tableLoading");
    if (!t3.api) return;
    if (t3.outs !== app.out && t3.state === "on") { t3.outs = app.out; t3.api.outside(app.out).catch(() => {}); }
    if (t3.running !== app.in3d || t3.runs !== t3.api) { t3.running = app.in3d; t3.runs = t3.api; t3.api.run(app.in3d); }
    if (app.in3d) { t3.api.person?.(app.third && !app.out ? 3 : 1); const c = root.BUNKER_HUD.choice(app); t3.api.see(app.ui.see); t3.api.choose(c && !c.cats ? c : c ? { cands: [], marked: c.marked } : null); t3.api.retag(); insets3d(); }
  }
  // a tap on somebody or something in the room. While somebody has to be chosen it means only that; else it opens what was tapped.
  function tapRoom(pid, thing) {
    const c = root.BUNKER_HUD.choice(app), ui = app.ui;
    if (app.scene) { cutScene(); return; }
    if (app.fin && app.fin.step !== "table") return;
    if (ui.menu) { ui.menu = false; render(); return; }
    if (c && !ui.see) { if (pid && c.cands.includes(pid)) ACT.mark({ id: pid }); if (pid || c.kind !== "vote") return; }
    if (ui.lift || ui.turned) return;
    if (pid && pid !== ui.see) ACT.see({ id: pid });
    else if (ui.see) ACT.shut();
    else if (thing) ACT.tab({ v: thing === "radio" ? "news" : "bunker" });
  }
  function insets3d() {
    if (!t3.api || !app.in3d) return;
    const W = root.innerWidth, H = Chat.height(), r = (s) => { const n = el.querySelector(s); return n && !n.hidden ? n.getBoundingClientRect() : null; };
    const head = r(".g3-top .tb-timer") || r(".menu-btn"), dock = r(".dock"), low = dock ? dock.top : H;
    // paper slips with news lie just above everything else at the bottom
    body.style.setProperty("--low", Math.round(H - low) + "px");
    if (app.out) { const d = hatchAt().r * .22; t3.api.insets({ top: d, left: d, right: d, bottom: d }); return; }
    // the "bunker inspected" plate hangs at the top: the names stay below it (measured without its entrance movement)
    const news = el.querySelector(".found"), under = news ? news.offsetParent.getBoundingClientRect().top + news.offsetTop + news.offsetHeight : 0;
    t3.api.insets({ top: Math.max(head ? head.bottom : 0, under), left: 0, right: 0, bottom: H - low });
  }

  /* ---------- voted out, and the end (js/finale.js, js/removal.js) ----------
   * Whoever stays watches the others drop through a trapdoor. Whoever has to go falls, finds the way out below, stands in front of
   * the shut door and steps up to the hatch: from then on the 3D table lies behind that round window (app.out).
   * A scene never holds up the game: a tap ends it, and so does the next phase, or your own turn. */
  const F = root.BUNKER_FINALE, hatchEl = document.getElementById("hatch"), sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const stepKey = (v) => [v.phase, v.round, !!(v.turn && v.turn.pid === v.you)].join("/");
  let after = [];                                                 // sounds and news that wait until the scene is over
  const whenSeen = (f) => { if (app.scene) after.push(f); else f(); };
  /** Where the round window lies: middle and radius of the glass, in pixels. */
  function hatchAt() {
    const W = root.innerWidth, H = Chat.height(), wide = W >= 1024 || (W > H && H < 560), r = Math.max(W * .142, wide ? Math.min(W * .26, H * .345) : Math.min(W * .43, H * .205));
    return { x: W / 2, y: wide ? Math.max(1.36 * r + 4, H * .47) : 1.36 * r + Math.max(4, (H - 700) * .06), r };
  }
  function hatchFrame() { const h = hatchAt(); for (const [k, x] of [["--hx", h.x], ["--hy", h.y], ["--hr", h.r]]) body.style.setProperty(k, x.toFixed(1) + "px"); }
  function jolt(n) { if (reduced) return; n.classList.remove("jolt"); void n.offsetWidth; n.classList.add("jolt"); }
  function clang() { Snd.clang(); vibrate([90, 30, 40]); }

  /** The hall for your own way out: loaded while the verdict is still on the table. */
  function loadOut() {
    if (reduced || h3.state !== "off" || !can3d()) return;
    const no = ++h3.no; h3.state = "loading"; h3.out = true;
    import("./entrance3d.js").then((m) => m.mount(hallEl, { onFail: () => { if (no === h3.no) closeHall("off"); } })).then((api) => {
      if (no !== h3.no) { api.dispose(); return; }
      api.sign(app.code || t("title").toUpperCase()); h3.api = api; h3.state = "on";
    }).catch(() => { if (no === h3.no) closeHall("off"); });
  }
  const mayGo = (v) => (v.phase === "result" && v.result && v.result.target === v.you) || (v.phase === "revenge" && v.revenge && v.revenge.pid === v.you);

  async function playScene(s) {
    s.on = true;
    const slam = () => { if (s.over || s.slam) return; s.slam = true; if (s.kind === "self") clang(); else vibrate([90, 30, 40]); render(); };
    try { if (s.kind === "exit") await t3.api.depart(s.pids, slam); else await goOut(s, slam); } catch (e) { console.warn("Scene stopped:", e && e.message); }
    endScene(s);
  }
  function endScene(s) {
    if (s.over) return;
    s.over = true; if (!s.slam) { s.slam = true; clang(); }
    if (s.kind === "self") { app.out = true; body.classList.remove("is-leaving", "is-hall"); hatchEl.style.cssText = ""; setTimeout(() => { if (!app.door && h3.out) closeHall("off"); }, reduced ? 0 : 650); }
    if (app.scene === s) app.scene = null;
    const list = after; after = []; list.forEach((f) => f());
    render();
  }
  function cutScene() { const s = app.scene; if (!s) return; endScene(s); if (t3.api) t3.api.cut(); if (s.kind === "self" && h3.api) h3.api.skip(); }

  async function goOut(s, slam) {
    const from = Date.now(), v = app.view;
    loadOut();
    if (t3.state === "on" && t3.api) await t3.api.dropYou(slam); else slam();
    if (s.over) return;
    body.classList.add("is-leaving");                             // dark
    while (h3.state === "loading" && Date.now() - from < 2600 && !s.over) await sleep(50);
    if (s.over) return;
    const W = doorEl.clientWidth || root.innerWidth, H = doorEl.clientHeight || root.innerHeight, f = DOOR.frame(W, H, 10, H * .2, 0);
    if (h3.state === "on" && h3.api && !reduced) {
      h3.api.frame(f, true);
      await h3.api.outside(F.gone(v).filter((id) => id !== v.you).map((id) => ({ id, no: v.players.findIndex((p) => p.id === id) + 1 })));
      if (s.over) return;
      body.classList.add("is-hall"); hallEl.classList.add("is-on"); hatchFrame(); hatchEl.style.opacity = 0;
      app.out = true; render();                                   // the table takes its place behind the glass meanwhile
      const at = hatchAt();
      await h3.api.shutOut(at, (k) => { hatchEl.style.transform = `scale(${k.toFixed(4)})`; hatchEl.style.opacity = Math.min(1, Math.max(0, (k - .42) / .4)).toFixed(3); });
    } else {                                                      // without the hall in 3D: the still picture of it
      for (const [k, x] of [["--k", f.k], ["--x", f.x], ["--y", f.y]]) doorEl.style.setProperty(k, x.toFixed(1) + "px");
      hatchEl.style.opacity = 0; body.classList.add("is-hall"); app.out = true; render(); await sleep(reduced ? 1700 : 2100);
    }
  }

  /** The ending, page by page. Everybody reads at their own pace. */
  function openFinale(prev) {
    const v = app.view, seen = F.secrets(prev, v);
    app.fin = { step: null, mood: null, last: seen.last, rooms: seen.rooms };
    if (!prev || prev.phase === "end") { goPage("verdict", true); return; }   // back after a reload: straight to the verdict
    whenSeen(() => goPage(F.steps(app)[0]));
  }
  let flips = [];
  function goPage(step, quiet) {
    const fin = app.fin, v = app.view; if (!fin || !v || v.phase !== "end") return;
    flips.forEach(clearTimeout); flips = [];
    fin.step = step; app.ui.menu = false; app.ui.tab = app.ui.look = app.ui.see = null;
    if (step === "cards" && !reduced) for (let i = 0; i < fin.last.length + fin.rooms.length; i++) flips.push(setTimeout(() => Snd.flip(), 780 + i * 330));
    if (step === "seal") { clang(); jolt(stageEl); jolt(hatchEl); }
    if (["verdict", "why", "outside", "table"].includes(step) && fin.mood !== v.ending.tier) { fin.mood = v.ending.tier; if (!quiet) flips.push(setTimeout(() => Snd.stamp(true), reduced ? 0 : 620)); if (t3.api) t3.api.mood(fin.mood); }
  }

  /* ---------- briefing typewriter ---------- */
  let typing = null;
  function startBriefing() {
    clearTimeout(typing);
    const lines = Array.from(el.querySelectorAll("[data-briefing] [data-full]")), sheet = el.querySelector("[data-briefing]");
    const foot = el.querySelector("[data-briefing-foot]");
    const k = screenKey();
    if (reduced || app.briefKey === k) { finishBriefing(); return; }
    app.briefKey = k;
    lines.forEach((p) => { p.textContent = p.dataset.full; }); sheet.style.minHeight = ""; sheet.style.minHeight = sheet.offsetHeight + "px"; lines.forEach((p) => { p.textContent = ""; }); // the paper has its size from the start
    let li = 0, ci = 0;
    const step = () => {
      if (li >= lines.length) { finishBriefing(); return; }
      const p = lines[li];
      const full = p.dataset.full;
      p.classList.add("is-typing");
      ci++;
      p.textContent = full.slice(0, ci);
      if (ci % 2 === 0 && full[ci - 1] !== " ") Snd.tick();
      if (ci >= full.length) { p.classList.remove("is-typing"); li++; ci = 0; typing = setTimeout(step, 420); return; }
      typing = setTimeout(step, li === 0 ? 70 : 28);
    };
    if (foot) foot.hidden = true;
    step();
  }
  function finishBriefing() {
    clearTimeout(typing);
    el.querySelectorAll("[data-briefing] [data-full]").forEach((p) => { p.textContent = p.dataset.full; p.classList.remove("is-typing"); });
    const foot = el.querySelector("[data-briefing-foot]");
    if (foot) foot.hidden = false;
    const skip = el.querySelector(".briefing-skip");
    if (skip) skip.hidden = true;
    app.briefKey = screenKey();
  }
  function updateBriefing() {
    const v = app.view;
    const n = el.querySelector("[data-ready]");
    const online = v.players.filter((p) => !v.offline.includes(p.id)).length;
    if (n) n.textContent = t("readyCount", { n: v.ready.length, total: online });
    const foot = el.querySelector("[data-briefing-foot]");
    if (foot && v.ready.includes(v.you) && foot.querySelector("[data-act='briefingDone']")) {
      foot.querySelector("[data-act='briefingDone']").outerHTML = `<p class="door-line briefing-wait">${UI.esc(t("waitingOthers"))}</p>`;
    }
  }

  /* ---------- timers ---------- */
  let lastBeep = null;
  function remainingMs() {
    const v = app.view;
    if (!v || v.phase === "lobby" || v.phase === "end") return null;
    if (v.paused) return v.remaining;
    if (v.deadline == null) return null;
    return Math.max(0, v.deadline - (Date.now() + app.offset));
  }
  function updateTimers(force) {
    const ms = remainingMs();
    const nodes = el.querySelectorAll("[data-timer]");
    if (!nodes.length) return;
    let txt = "--:--", urgent = false;
    if (ms != null) {
      const s = Math.ceil(ms / 1000);
      txt = String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
      urgent = s <= 10 && !app.view.paused;
      if (s <= 5 && s > 0 && !app.view.paused && lastBeep !== s && !force) { lastBeep = s; Snd.beep(); }
    }
    nodes.forEach((n) => { if (n.textContent !== txt) n.textContent = txt; n.classList.toggle("is-urgent", urgent); n.classList.toggle("is-paused", !!(app.view && app.view.paused)); });
  }
  setInterval(() => updateTimers(false), 200);

  /* ---------- toasts ---------- */
  const toastBox = document.getElementById("toasts");
  function toast(text, kind, ms) {
    if (!text) return;
    const same = Array.from(toastBox.children).find((x) => x.textContent === text);
    if (same) same.remove(); // the same news again: once is enough
    const n = document.createElement("div");
    n.className = "toast " + (kind || "");
    n.textContent = text;
    toastBox.appendChild(n);
    while (toastBox.children.length > (app.in3d ? 2 : 3)) toastBox.firstChild.remove();
    setTimeout(() => { n.classList.add("is-gone"); setTimeout(() => n.remove(), 400); }, ms || 3800);
  }

  /* ---------- incoming messages ---------- */
  function onMessage(msg) {
    if (!msg) return;
    if (msg.t === "view") {
      const first = !app.view;
      const prev = app.view;
      app.offset = msg.now - Date.now();
      app.view = msg.view;
      app.code = msg.view.code || (msg.view.meta && msg.view.meta.code) || app.code;
      if (app.screen !== "room") app.screen = "room";
      const v = app.view, was = F.gone(prev), now = F.gone(v), left = prev && prev.players ? now.filter((id) => !was.includes(id)) : [], out = now.includes(v.you);
      if (app.scene && (left.length || app.scene.key !== stepKey(v))) cutScene();
      if (!out) app.out = false;
      if (left.length && t3.state === "on" && !document.hidden && !app.door && v.phase !== "briefing") {
        if (app.out) { setTimeout(() => { clang(); jolt(hatchEl); jolt(stageEl); }, reduced ? 0 : 700); }      // you stand outside already: somebody joins you
        else app.scene = { kind: out ? "self" : "exit", pids: left, key: stepKey(v), slam: false, over: false, on: false };
      } else if (out && !app.scene) app.out = true;
      if (v.phase === "end" && (!prev || prev.phase !== "end")) openFinale(prev); else if (v.phase !== "end") app.fin = null;
      if (v.players && t3.state === "on" && mayGo(v)) loadOut();
      if (h3.out && h3.state !== "off" && !app.scene && !(v.players && mayGo(v)) && !app.door) closeHall("off");
      if (v.phase === "lobby" && t3.state === "on") close3d("off");      // play again: the hall takes over, the table is given back until the next game
      events(msg.events || [], prev, first);
      if (app.view.phase !== "lobby") {
        if (!app.view.turn || app.view.turn.pid !== app.view.you) app.ui.selected = null;
        if (app.ui.sheet) {
          const me = app.view.players.find((p) => p.id === app.view.you);
          if (!me || !me.action || me.action.used) app.ui.sheet = null;
        }
      } else {
        app.ui.sheet = null; app.ui.selected = null;
      }
      tidy(prev);
      hum();
      render();
      if (t3.api && app.view.players) {
        const s = app.scene;
        t3.api.update(app.view, s && s.kind === "exit" ? s.pids : []);
        if (t3.state === "on") t3.api.events(msg.events || [], app.view, first);
        if (s && !s.on) playScene(s);
      }
      return;
    }
    if (msg.t === "voice" || msg.t === "rtc") { Voice.onMessage(msg); return; }
    if (msg.t === "chat") { Chat.onMessage(msg); return; }
    if (msg.t === "say") {
      const v = app.view; if (!v || !v.players) return;
      const about = msg.about ? (msg.about === v.you ? t("sayYou") : t("sayAbout", { name: UI.nameOf(v, msg.about) })) : msg.to ? (msg.to === v.you ? t("sayToYou") : t("sayTo", { name: UI.nameOf(v, msg.to) })) : "";
      // the plate, the voice and the lips begin together, also when the line had to wait for another one
      root.BUNKER_SAY.show(msg.pid, msg.id, UI.nameOf(v, msg.pid), () => { if (!app.in3d) render(); }, about, (text) => {
        const at3 = () => t3.state === "on" && t3.api, to = (msg.to || msg.about) === v.you ? "you" : msg.to || msg.about, lips = (secs) => { if (at3() && text) at3().speak(msg.pid, to, text, secs); };
        const no = Math.max(1, v.players.findIndex((p) => p.id === msg.pid) + 1);
        const will = msg.voice && text && root.BUNKER_BOTVOICE.say(msg.id, msg.voice, I.lang, { no, pan: at3() ? (at3().pan?.(msg.pid) || 0) : 0, start: lips, level(x) { if (at3()) at3().sound?.(msg.pid, x); }, none: () => lips(), end() { if (at3()) at3().quiet?.(msg.pid); } });
        if (!will) lips();
      });
      return;
    }
    if (msg.t === "toast") { toast(t(msg.key, msg.vars)); return; }
    if (msg.t === "error") {
      if (msg.fatal) { refused(msg.key); return; }
      toast(t(msg.key), "is-error");
      return;
    }
    if (msg.t === "kicked") { forgetSeat(); goneTo("errKicked"); return; }
    if (msg.t === "bye") { forgetSeat(); goneTo("errHostLeft"); return; }
    if (msg.t === "elsewhere") { const at = { code: app.code, name: app.name }; goneTo("errElsewhere"); app.elsewhere = at; render(); return; }
    if (msg.t === "away") { lost("away"); return; }
  }

  // whatever no longer fits the moment is put away
  function tidy(prev) {
    const v = app.view, ui = app.ui;
    if (!v.players || v.phase === "end") root.BUNKER_SAY.clear(true); // what people write stays
    if (!v.players || QUIET.includes(v.phase)) root.BUNKER_OPENED.clear();
    else root.BUNKER_OPENED.mine(v.phase === "reveal" && !!v.turn && v.turn.pid === v.you);
    if (ui.sure && app.in3d && ui.see !== ui.sure) ui.sure = null;
    if (v.phase === "lobby") { ui.sure = null; if (!v.roster.some((p) => p.id === ui.mark)) ui.mark = null; return; }
    if (prev && prev.phase === "lobby") { ui.menu = ui.set = false; ui.mark = null; }
    if (v.phase === "end" && prev && prev.phase === "end") return;
    if (!v.players || v.phase === "end") { ui.tab = ui.lift = ui.turned = ui.play = ui.mark = ui.see = ui.look = ui.found = null; ui.menu = false; return; }
    if (!prev || prev.phase !== v.phase || prev.round !== v.round) { ui.mark = null; if (["event", "vote", "result", "revenge"].includes(v.phase)) ui.lift = ui.turned = ui.see = ui.look = ui.tab = null; }
    // your turn: everything you were reading makes room for your hand
    if (prev && v.turn && v.turn.pid === v.you && !(prev.turn && prev.turn.pid === v.you)) ui.see = ui.look = ui.tab = null;
    if (ui.look) { const p = v.players.find((x) => x.id === ui.look.id), c = p && root.BUNKER_LOOK.cardsOf(v, p).find((x) => x.key === ui.look.cat); if (!c || !c.shown) ui.look = null; } // the card changed hands
    if (ui.play && !UI.canPlay(v)) ui.play = null;
  }
  let backTimer = null, foundTimer = null, later = null;
  // the room inspected at the start of a round; while an event lies on the table it waits
  function roomFound(id, quiet) { app.ui.found = id; clearTimeout(foundTimer); foundTimer = setTimeout(() => { app.ui.found = null; render(); }, 6000); if (!quiet) Snd.flip(); }
  // somebody else's card goes up in front of everybody; only what is open to all, never during a vote or a verdict
  const QUIET = ["event", "vote", "result", "revenge", "end"];
  function opened(pid, cat) {
    const v = app.view, p = v.players.find((x) => x.id === pid), card = p && p.cards[cat];
    if (!card || !card.rev || app.scene || QUIET.includes(v.phase)) return;
    root.BUNKER_OPENED.show({ name: UI.nameOf(v, pid), cat, card: Object.assign({}, card), capacity: v.capacity, mine: v.phase === "reveal" && !!v.turn && v.turn.pid === v.you });
  }
  function events(list, prev, first) {
    const v = app.view;
    // somebody has voted: a knock, louder for your own; for whom it was nobody hears
    if (v.phase === "vote" && v.vote && prev && prev.phase === "vote" && prev.vote) v.vote.voted.filter((id) => !prev.vote.voted.includes(id)).forEach((id) => Snd.vote(id === v.you));
    if (later && v.phase !== "event") { const id = later; later = null; if (v.phase === "reveal") { if (t3.state === "loading" || t3.state === "on") roomFound(id); else toast(t("featureFound", { feature: I.card("feature", id, { capacity: v.capacity }) })); } }
    const me = v.you;
    const N = (id) => UI.nameOf(v, id);
    list.forEach((e) => {
      switch (e.t) {
        case "reveal":
          app.anim.add("c:" + e.pid + ":" + e.cat);
          if (e.pid === me && app.in3d && app.ui.lift === e.cat) { // the card turns in front of you, gets its stamp and goes back by itself
            app.ui.turned = e.cat;
            clearTimeout(backTimer);
            backTimer = setTimeout(() => { if (app.ui.turned === e.cat) { app.ui.lift = app.ui.turned = null; render(); } }, 2300);
          }
          if (v.phase !== "event") { Snd.card(); setTimeout(() => Snd.stamp(false), reduced ? 0 : 430); }
          if (e.pid !== me && e.why !== "event") opened(e.pid, e.cat); // an event shows the cards it opens itself
          break;
        case "feature":
          app.anim.add("f:" + e.id);
          if (v.phase === "end") break;
          if (e.why === "event") break;                        // it lies on the table with the event
          if (v.phase === "event") { later = e.id; break; }
          if (app.scene) { whenSeen(() => roomFound(e.id)); break; }
          if (t3.state === "loading" || t3.state === "on") roomFound(e.id, first);
          else if (v.round > 1) toast(t("featureFound", { feature: I.card("feature", e.id, { capacity: v.capacity }) }));
          break;
        case "eventStart": app.anim.add("event"); whenSeen(() => { Snd.event(); vibrate(60); }); break;
        case "event": if (v.phase === "event" && !list.some((x) => x.t === "eventStart")) { Snd.card(); setTimeout(() => Snd.stamp(false), reduced ? 0 : 300); } break;
        case "cardPlayed":
          if (e.target && e.target !== me && (root.BUNKER_ENGINE.cardDef("action", e.card).fx || {}).type === "cure") opened(e.target, "health");
          toast(t("cardPlayed", { name: N(e.pid), card: I.action(e.card).name }), "is-card", 5000);
          Snd.stamp(false);
          break;
        case "peek":
          if (e.to === me) toast(t("peekResult", { name: N(e.target), cat: t("cat_" + e.cat), value: I.value(e.cat, e.card, { capacity: v.capacity }) }), "is-card", 9000);
          break;
        case "react": {
          const lk = app.ui.look, here = app.in3d && lk && lk.id === e.target && lk.cat === e.cat;
          if (e.by === me) { if (e.on && app.in3d) app.ui.inked[e.target + ":" + e.cat] = Date.now() + 900; Snd[e.on ? "stamp" : "flip"](false); } else if (e.on && (here || e.target === me)) Snd.stamp(false);
          break;
        }
        case "tie": if (!app.in3d) toast(t("tie", { names: I.names(e.ids.map(N)) }), "", 6000); break;
        case "tieAgain": toast(t("tieAgain")); break;
        case "noVotes": toast(t("noVotes")); break;
        case "verdict":
          app.anim.add("verdict");
          toastBox.textContent = ""; // the verdict takes their place
          setTimeout(() => Snd.stamp(true), reduced ? 0 : 160);
          vibrate([60, 40, 120]);
          break;
        case "excluded":
          app.anim.add("x:" + e.pid);
          if (e.pid === me && e.how !== "kicked") whenSeen(() => { if (app.view && app.view.phase !== "end") toast(t("spectatorHint"), "", 6000); });
          if (e.how === "kicked") toast(t("logKicked", { name: N(e.pid) }));
          break;
        case "revenge": if (!app.scene) toast(t("revengeLine", { name: N(e.pid), target: N(e.target) }), "", 6000); break;
        case "voteStart": whenSeen(() => { Snd.alarm(); vibrate(200); }); break;
        case "turn": if (e.pid === me) whenSeen(() => { Snd.beep(); vibrate(80); }); break;
        case "paused": toast(t("paused")); break;
        case "end": app.anim.add("end"); if (t3.state !== "on" && t3.state !== "loading") Snd.clang(); break;
        case "lobby": app.ui.expanded.clear(); app.ui.tab = app.ui.see = app.ui.look = null; app.ui.cat = "profession"; break;
        default: break;
      }
    });
  }
  function vibrate(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) { /* */ } }
  function hum() {
    const v = app.view;
    Snd.muffle(app.out && !!(v && v.players));
    Snd.ambient(!v || v.phase === "lobby" ? "lobby" : v.phase === "end" ? null : "room");
  }

  /* ---------- voice (js/voice.js) ---------- */
  const Voice = root.BUNKER_VOICE;
  Voice.init({
    send(msg) { if (app.role === "host" && app.host) app.host.voice(msg); else if (app.client) app.client.send(msg); },
    me: () => app.view && (app.view.you || (app.view.meta && app.view.meta.you)),
    name(id) { const v = app.view, r = v && ((v.meta && v.meta.roster) || v.roster || []).find((p) => p.id === id); return r ? r.name : "?"; },
    changed() { if (app.view) render(); },
    say(text, calm) { toast(text, calm ? "" : "is-error", 7000); },
    levels(levels, members) {
      const live = Object.keys(members).length > 0, self = app.view && app.view.you;
      if (t3.api) t3.api.live(live);
      root.BUNKER_BOTVOICE.heard(levels, self);
      for (const id in levels) {
        if (t3.api) t3.api.voice(id, levels[id], id === self);
        if (h3.api && h3.api.voice) h3.api.voice(id, levels[id]);
      }
    }
  });

  /* ---------- the text chat (js/chat.js) ---------- */
  Chat.init({
    send(text) {
      if (app.role === "host" && app.host) { app.host.chat(text); return true; }
      if (!app.client || !joined) return false;
      app.client.send({ t: "chat", text });
      return true;
    },
    me: () => app.view && app.view.you,
    changed() { if (app.view) render(); },
    say(text, calm) { toast(text, calm ? "" : "is-error", 7000); },
    plate(m) { root.BUNKER_SAY.write(Object.assign({}, m, { name: app.view ? UI.nameOf(app.view, m.pid).replace(/^\?$/, m.name) : m.name }), () => { if (app.view && app.view.players && !app.in3d) render(); }); }
  });

  /* ---------- sending ---------- */
  function send(intent) {
    if (app.role === "host" && app.host) app.host.intent(intent);
    else if (app.client) app.client.send({ t: "intent", intent });
  }

  /* ---------- hosting ---------- */
  function createRoom(name, restore) {
    app.role = "host";
    app.screen = "connecting";
    app.formError = null;
    render();
    const code = restore ? restore.code : Net.randomCode();
    app.code = code;
    hostBack = restore ? Date.now() : 0;
    app.host = Host.createHost({
      code, name, token: tokenFor(code), local: LOCAL, dev: DEV, restore,
      onLocal(msg) { onMessage(msg); if (msg.t === "view") afterView(); },
      onReady(c) { app.code = c; setUrl(c); sstore("bunker-host-tab", c); holdRoom(c); },
      onStatus(key) { hostStatus = key; setNet(key); if (!app.view) render(); },
      onFatal(key) { leaveRoom(false, true); app.formError = key; app.screen = "landing"; render(); }
    });
  }
  let hostBack = 0, hostStatus = null, freeRoom = null;
  // while this page runs the room, another tab of this browser can see that it does
  const roomLock = (code) => "bunker-host-" + code;
  function holdRoom(code) {
    if (freeRoom || !navigator.locks) return;
    navigator.locks.request(roomLock(code), { ifAvailable: true }, (lock) => (lock ? new Promise((done) => { freeRoom = done; }) : null)).catch(() => {});
  }
  async function roomHeld(code) {
    try { return !!navigator.locks && (await navigator.locks.query()).held.some((l) => l.name === roomLock(code)); } catch (e) { return false; }
  }

  /* ---------- joining, and staying joined ---------- */
  const TAB = Net.randomId(6), GIVE_UP_MS = 30 * 60000, SEAT_MS = 6 * 3600 * 1000, PAUSES = [600, 1000, 2000, 4000, 7000, 10000];
  let conn = null, gen = 0, lastMsg = 0, watchdog = null, pinger = null, retryTimer = null, probeTimer = null, joined = false, attemptAt = 0, watched = 0;
  let down = null; // while the line is gone or silent: { since, tries, why }
  let joinMode = "fresh";
  // a seat in this room not long ago: worth waiting for, the host may only be away
  const seatRecent = (code) => Date.now() - Number(load("bunker-seen-" + code) || 0) < SEAT_MS;
  const forgetSeat = () => { try { localStorage.removeItem("bunker-seen-" + app.code); } catch (e) { /* */ } };

  function setNet(key, brief) {
    app.net = key;
    Stay.line(key && app.screen !== "connecting" ? t(key, { code: app.code }) : "", brief); // on the way in the door says it
  }
  function netKey() {
    if (navigator.onLine === false) return "netOff";
    if (down.why === "errDirect") return "netDirect";
    if (down.why === "errServer") return "netServer";
    return down.why === "lost" && down.tries < 3 ? "netRe" : "netAway";
  }
  function back() {
    if (!down) return;
    down = null;
    setNet("netBack", 2500);
  }
  function joinRoom(code, name, mode) {
    joinMode = mode || "fresh";
    app.role = "client";
    app.code = code;
    app.name = name;
    app.screen = "connecting";
    app.formError = null;
    down = null;
    render();
    joined = false;
    connect();
    clearInterval(pinger);
    pinger = setInterval(() => { if (conn && joined) conn.send({ t: "ping" }); }, 3000);
    clearInterval(watchdog);
    watched = Date.now();
    watchdog = setInterval(watch, 1000);
  }
  /** The host turned us away, or there is nothing to join. */
  function refused(key) {
    const code = app.code;
    leaveRoom(false);
    app.formError = key; app.prefillCode = code; app.screen = "landing";
    render();
  }
  function connect() {
    const code = app.code, name = app.name, g = ++gen, mine = () => g === gen && app.role === "client";
    if (conn) { try { conn.close(); } catch (e) { /* */ } }
    joined = false; attemptAt = Date.now();
    conn = Net.join(code, {
      onOpen() {
        if (!mine()) return;
        joined = true;
        lastMsg = Date.now();
        const was = load("bunker-token-" + code), token = tokenFor(code, joinMode);
        conn.send({ t: "hello", name, token, was: was !== token ? was : undefined, tab: TAB });
        joinMode = "rejoin";
        setUrl(code);
      },
      onData(msg) {
        if (!mine() || !msg) return;
        lastMsg = Date.now();
        clearTimeout(probeTimer); probeTimer = null;
        if (msg.t === "ping") conn.send({ t: "ping" });
        if (msg.t === "view") { onMessage(msg); if (mine()) { store("bunker-seen-" + code, String(Date.now())); back(); afterView(); } return; }
        if (msg.t === "ping" || msg.t === "pong") { if (app.view && down) back(); return; }
        onMessage(msg);
      },
      onClose() { if (mine()) lost("lost"); },
      onError(key) {
        if (!mine()) return;
        if (!app.view && !down && !seatRecent(code)) { refused(key); return; }
        lost(key);
      }
    }, LOCAL);
    app.client = conn;
  }
  /** The line is gone: close it for good and try again, with longer pauses, never two at once. */
  function lost(why) {
    if (app.role !== "client") return;
    if (!down) down = { since: Date.now(), tries: 0 };
    if (Date.now() - down.since > GIVE_UP_MS) { goneTo("errHostGone"); return; }
    gen++; joined = false; attemptAt = 0;
    if (conn) { try { conn.close(); } catch (e) { /* */ } }
    clearTimeout(probeTimer); probeTimer = null;
    down.why = why; down.tries++;
    setNet(netKey());
    if (!app.view) render();
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => { retryTimer = null; if (app.role === "client") connect(); }, PAUSES[Math.min(down.tries, PAUSES.length) - 1]);
  }
  /** Is the line still alive? Ask, and give it a moment. */
  function probe() {
    if (probeTimer || !joined) return;
    const asked = Date.now();
    lastMsg = Math.max(lastMsg, asked - 6000);
    conn.send({ t: "ping" });
    probeTimer = setTimeout(() => { probeTimer = null; if (lastMsg < asked) lost("lost"); }, 3000);
  }
  function watch() {
    const now = Date.now(), slept = now - watched > 5000;
    watched = now;
    if (!joined) return;
    if (slept) { probe(); return; } // the silence was ours
    if (now - lastMsg > 22000) lost("away");
    else if (now - lastMsg > 9000 && !down && app.view) { down = { since: now, tries: 0, why: "away" }; setNet(netKey()); }
  }
  /** The page is looked at again, or the internet is back. */
  function wake() {
    if (app.role === "host" && app.host) { if (app.net === "netOff" && navigator.onLine !== false) setNet(hostStatus || "netBack", hostStatus ? 0 : 2500); app.host.wake(); return; }
    if (app.role !== "client") return;
    if (joined) probe();
    else if (!attemptAt || Date.now() - attemptAt > 4000) { clearTimeout(retryTimer); if (down) down.tries = Math.min(down.tries, 1); connect(); }
  }
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") wake(); });
  root.addEventListener("pageshow", (e) => { if (e.persisted) wake(); });
  root.addEventListener("online", wake);
  root.addEventListener("offline", () => {
    if (app.role === "client" && !down) down = { since: Date.now(), tries: 0, why: "lost" }; // so that the line is taken away again
    if (app.role) setNet("netOff");
  });
  root.addEventListener("pagehide", () => { if (app.role === "host" && app.host) app.host.away(); });

  let voiceAsked = false;
  /** After each view: what the host's line says while friends come back, and voice after a reload. */
  function afterView() {
    const v = app.view, me = v && (v.you || (v.meta && v.meta.you));
    if (!me) return;
    if (!voiceAsked) { voiceAsked = true; Voice.resume(app.code); }
    if (app.role !== "host" || hostStatus || !hostBack) return;
    const gone = ((v.meta && v.meta.roster) || v.roster).filter((p) => !p.online && !p.bot).length;
    if (gone && Date.now() - hostBack < 30000) { app.net = "netHostWait"; Stay.line(t("netHostWait", { n: gone }), 30000 - (Date.now() - hostBack)); }
    else { hostBack = 0; if (app.net === "netHostWait") setNet(gone ? null : "netBack", 2500); }
  }

  function leaveRoom(notify, keep) {
    Voice.stop(!keep);
    Chat.reset(); root.BUNKER_SAY.clear();
    root.BUNKER_OPENED.clear();
    clearInterval(pinger); clearInterval(watchdog); clearTimeout(retryTimer); clearTimeout(probeTimer); probeTimer = retryTimer = null;
    gen++; joined = false; down = null;
    if (app.role === "client" && conn) {
      if (notify) { conn.send({ t: "leave" }); forgetSeat(); }
      const c = conn;
      setTimeout(() => { try { c.close(); } catch (e) { /* */ } }, 100);
    }
    if (app.role === "host" && app.host) app.host.close(keep);
    if (freeRoom) { freeRoom(); freeRoom = null; }
    conn = null; app.client = null; app.host = null; app.role = null; voiceAsked = false; hostStatus = null; hostBack = 0;
    setNet(null);
    close3d("off"); document.body.classList.remove("is-3d");
    if (h3.api && h3.api.state !== "shut" || h3.out) closeHall("off");
    app.scene = app.fin = null; app.out = false; after = []; body.classList.remove("is-leaving", "is-hall", "is-outside"); hatchEl.style.cssText = ""; Snd.muffle(false);
    app.ui.set = app.ui.menu = false; app.view = null; app.ui.sheet = null; app.ui.tab = app.ui.see = app.ui.look = app.ui.found = app.ui.lift = app.ui.turned = app.ui.play = app.ui.mark = null; app.ui.selected = null; app.ui.expanded.clear();
    Snd.ambient("lobby");
    setUrl(null);
  }
  function goneTo(key) {
    leaveRoom(false);
    app.goneKey = key;
    app.elsewhere = null;
    app.screen = "gone";
    render();
  }

  /* ---------- actions from the UI ---------- */
  function readName() {
    const n = val("name").trim().slice(0, 24);
    if (!n) { app.formError = "errName"; render(); const i = document.getElementById("name"); if (i) i.focus(); return null; }
    app.name = n; store("bunker-name", n);
    return n;
  }
  const ACT = {
    voice() { Voice.toggle(); },
    voiceLeave() { Voice.leave(); },
    chat() { app.ui.menu = app.ui.set = false; if (!Chat.open && app.in3d) { const ui = app.ui; ui.tab = ui.see = ui.look = ui.lift = ui.turned = null; } Chat.toggle(); },
    hush(d) {
      const on = d.on === "true", name = UI.nameOf(app.view, d.id);
      if (app.view.phase === "lobby") app.ui.mark = null;
      send({ type: "hush", target: d.id, on });
      if (on) toast(t("hushDone", { name }), "", 5000);
    },
    lang(d) { I.setLang(d.v); render(); },
    /** Your own eyes, or the camera behind your chair. */
    eyes() { app.third = !app.third; store("bunker-third", app.third ? "1" : "0"); if (t3.api) t3.api.person?.(app.third ? 3 : 1); render(); },
    mute() { Snd.setMuted(!Snd.muted); render(); },
    create() { const n = readName(); if (!n) return; app.formError = null; Host.clearSaved(); createRoom(n); },
    join() {
      const n = readName(); if (!n) return;
      const code = val("code").toUpperCase().replace(/[^A-Z]/g, "");
      if (code.length !== 4) { app.formError = "errNoRoom"; render(); const i = document.getElementById("code"); if (i) i.focus(); return; }
      app.formError = null;
      joinRoom(code, n);
    },
    async resumeHost() {
      const s = Host.savedHost();
      if (!s) return;
      if (await roomHeld(s.code)) { app.formError = "errHostTab"; render(); return; }
      createRoom(s.players.find((p) => p.id === s.hostId).name, s);
    },
    playHere() { const e = app.elsewhere; if (e) joinRoom(e.code, e.name, "rejoin"); },
    copyHere() { copy(location.href); },
    copyLink() { copy(inviteLink()); },
    setting(d) {
      const s = Object.assign({}, app.view.settings);
      if (["actions", "events", "timers", "botVoices"].includes(d.k)) s[d.k] = d.v === "true"; else s[d.k] = Number(d.v);
      send({ type: "settings", settings: s });
    },
    addBot() { send({ type: "addBot" }); },
    kick(d) {
      const p = app.view.players && app.view.players.find((x) => x.id === d.id);
      app.ui.mark = app.ui.sure = null;
      if (p) app.ui.see = null;                                                            // back to the table: there they walk out
      send({ type: "kick", target: d.id });
      if (p && p.out) toast(t("logKicked", { name: UI.nameOf(app.view, d.id) })); // out already: the game itself has nothing to tell
      render();
    },
    sure(d) { app.ui.sure = d.id; render(); focusOn("[data-act='unsure']"); },
    unsure() { app.ui.sure = null; render(); focusOn("[data-act='sure']"); },
    start() { send({ type: "start" }); },
    briefingDone() { send({ type: "briefingDone" }); },
    skipType() { if (h3.opening && h3.api) h3.api.skip(); finishBriefing(); },
    guest(d) { app.ui.mark = app.ui.mark === d.id ? null : d.id; app.ui.set = app.ui.menu = false; Snd.tick(); render(); focusOn(app.ui.mark ? ".door-tools .pl" : null); },
    doorSet() { app.ui.set = !app.ui.set; app.ui.menu = false; app.ui.mark = null; render(); focusOn(app.ui.set ? ".door-set button" : null); },
    how() { app.ui.menu = app.ui.set = false; app.ui.mark = null; render(); root.BUNKER_HOW.show(); },
    leave() {
      const host = app.role === "host";
      if (!confirm(t(host ? "closeConfirm" : "leaveConfirm"))) return;
      leaveRoom(true);
      if (host) Host.clearSaved();
      app.screen = "landing"; app.formError = null; app.savedHost = null;
      render();
    },
    toStart() { if (app.role) leaveRoom(false); app.screen = "landing"; app.formError = null; app.savedHost = Host.savedHost(); render(); },
    skipScene() { cutScene(); },
    finNext() { const all = F.steps(app), n = all[all.indexOf(app.fin.step) + 1]; if (n) goPage(n); if (!["seal"].includes(n)) Snd.flip(); render(); focusOn(".fin-btns .pl, .peep"); },
    finGo(d) { goPage(d.v, true); Snd.flip(); render(); focusOn(".fin-btns .pl"); },
    menu() { const ui = app.ui; if (ui.tab || ui.see) { ACT.shut(); return; } if (app.fin && app.view.phase === "end" && app.fin.step !== "table") { goPage("table"); render(); focusOn(".peep"); return; } ui.menu = !ui.menu; ui.log = ui.set = false; ui.lift = ui.turned = null; render(); focusOn(ui.menu ? ".menu-row" : ".menu-btn"); },
    log() { app.ui.log = !app.ui.log; render(); },
    // looking at things (js/look.js)
    tab(d) { const ui = app.ui; ui.menu = false; ui.tab = d.v; ui.see = ui.look = ui.lift = ui.turned = ui.found = null; Snd[d.v === "news" ? "radio" : "flip"](); render(); focusOn(ui.tab === "table" ? ".over .sc[data-act], .col-name[data-act]" : ".menu-btn"); },
    shut() { const ui = app.ui; ui.tab = ui.see = ui.look = null; render(); focusOn(".menu-btn"); },
    cat(d) { app.ui.cat = d.cat; Snd.flip(); render(); },
    see(d) { const ui = app.ui; ui.menu = false; ui.sure = null; ui.see = d.id; ui.tab = ui.look = ui.lift = ui.turned = null; Snd.flip(); render(); focusOn(".theirs .sc[data-act]"); },
    look(d) { const ui = app.ui; ui.look = { id: d.id, cat: d.cat }; Snd.flip(); render(); focusOn(".tool, .look-shut"); },
    shutLook() { const k = app.ui.look; app.ui.look = null; render(); if (k) focusOn(`.sc[data-id="${k.id}"][data-cat="${k.cat}"]`); },
    /** Left and right: the next card up close, the next person, or the next category on the cloth. */
    step(d) {
      const ui = app.ui, v = app.view, by = Number(d.d), L = root.BUNKER_LOOK, next = (list, x) => list[(Math.max(0, list.indexOf(x)) + by + list.length) % list.length];
      if (ui.look && ui.tab === "table") {
        const at = v.players.findIndex((p) => p.id === v.you), all = [...v.players.slice(at), ...v.players.slice(0, at)].filter((p) => (L.cardsOf(v, p).find((x) => x.key === ui.look.cat) || {}).shown);
        ACT.look({ id: next(all.map((p) => p.id), ui.look.id), cat: ui.look.cat });
      } else if (ui.look) ACT.look({ id: ui.look.id, cat: next(L.cardsOf(v, v.players.find((p) => p.id === ui.look.id)).filter((x) => x.shown).map((x) => x.key), ui.look.cat) });
      else if (ui.see) { ui.sure = null; ui.see = next(L.others(v).map((p) => p.id), ui.see); Snd.flip(); render(); }
      else if (ui.tab === "table" && !app.wide) ACT.cat({ cat: next(root.BUNKER_ENGINE.CATS, ui.cat) });
    },
    drawer() { app.ui.drawer = !app.ui.drawer; render(); },
    toggleRow(d) { if (app.ui.expanded.has(d.id)) app.ui.expanded.delete(d.id); else app.ui.expanded.add(d.id); render(); },
    pickCard(d) {
      const v = app.view;
      if (!v.turn || v.turn.pid !== v.you) return;
      if (app.ui.selected === d.cat) { send({ type: "reveal", cat: d.cat }); app.ui.selected = null; return; }
      app.ui.selected = d.cat; render();
    },
    revealConfirm(d) { send({ type: "reveal", cat: d.cat }); app.ui.selected = null; },
    done() { send({ type: "done" }); },
    vote(d) { send({ type: "vote", target: d.id }); },
    openAction() { app.ui.sheet = { target: null, cat: null }; render(); },
    closeSheet() { app.ui.sheet = null; render(); },
    sheetTarget(d) { app.ui.sheet.target = d.id; render(); },
    sheetCat(d) { app.ui.sheet.cat = d.cat; render(); },
    sheetPlay() { const s = app.ui.sheet; send({ type: "play", target: s.target || undefined, cat: s.cat || undefined }); app.ui.sheet = null; render(); },
    playNow() { send({ type: "play" }); },
    // over the 3D table (js/hud.js)
    lift(d) { const ui = app.ui; ui.turned = null; ui.lift = ui.lift === d.cat ? null : d.cat; if (ui.lift) Snd.flip(); render(); focusOn(ui.lift ? ".lift-btns .pl" : null); },
    drop() { const was = app.ui.lift; app.ui.lift = app.ui.turned = null; render(); focusOn(".hc[data-cat='" + was + "']"); },
    reveal(d) { if (app.ui.turned) return; send({ type: "reveal", cat: d.cat }); },
    usePlay() {
      const me = app.view.players.find((p) => p.id === app.view.you), def = root.BUNKER_ENGINE.cardDef("action", me.action.id);
      app.ui.lift = null;
      if (def.target === "player") { app.ui.play = { target: null, cat: null }; render(); focusOn(".status-actions .pl"); } else { send({ type: "play" }); render(); }
    },
    stopPlay() { app.ui.play = null; render(); },
    mark(d) { const c = root.BUNKER_HUD.choice(app); if (!c || !c.cands.includes(d.id)) return; if (c.kind === "play") app.ui.play = { target: d.id, cat: null }; else app.ui.mark = d.id; Snd.tick(); render(); focusOn(c.kind === "play" && root.BUNKER_HUD.choice(app).cats ? ".hc" : ".status-actions .pl"); },
    markCat(d) { app.ui.play.cat = d.cat; Snd.flip(); render(); focusOn(".status-actions .pl"); },
    unmark() { app.ui.mark = null; render(); },
    confirm() {
      const c = root.BUNKER_HUD.choice(app); if (!c || !c.marked) return;
      app.ui.mark = app.ui.play = null;
      send(c.kind === "event" ? { type: "event", target: c.marked } : c.kind === "vote" ? { type: "vote", target: c.marked } : c.kind === "revenge" ? { type: "revengePick", target: c.marked } : { type: "play", target: c.marked, cat: c.cat || undefined });
      render();
    },
    eventPick(d) { send({ type: "event", target: d.id }); },
    eventHelp(d) { send({ type: "event", cat: d.cat }); },
    revengePick(d) { send({ type: "revengePick", target: d.id }); },
    hostSkip() { send({ type: "skip" }); },
    hostNext(d) { send({ type: d.intent }); },
    react(d) {
      if (app.in3d) strike(d.kind);
      send({ type: "react", target: d.id, cat: d.cat, kind: d.kind });
    },
    hostAdd() { send({ type: "addTime" }); },
    hostPause() { send({ type: "pause" }); },
    hostResume() { send({ type: "resume" }); },
    playAgain() { send({ type: "playAgain" }); }
  };
  /** The stamp leaves its place, hits the card and goes back. The ink shows when the host confirms it. */
  function strike(kind) {
    const tool = el.querySelector(`.tool[data-kind="${kind}"]`), face = el.querySelector(".is-look .bk-card__face");
    if (reduced || !tool || !face || !tool.animate || tool.getAttribute("aria-pressed") === "true") return;
    const a = tool.getBoundingClientRect(), b = face.getBoundingClientRect(), x = b.left + b.width / 2 - a.left - a.width / 2, y = b.top + b.height * .8 - a.top - a.height;
    tool.animate([{ transform: "none" }, { transform: `translate(${x}px, ${y - 34}px) rotate(-7deg) scale(1.08)`, offset: .3, easing: "ease-in" }, { transform: `translate(${x}px, ${y}px) rotate(-7deg)`, offset: .42 }, { transform: `translate(${x}px, ${y}px) rotate(-7deg)`, offset: .52, easing: "ease-in-out" }, { transform: "none" }], { duration: 620, easing: "cubic-bezier(.3,.7,.4,1)" });
  }
  /* A sideways swipe over cards: the next one. */
  const swipe = { id: null, x: 0, y: 0 };
  el.addEventListener("pointerdown", (ev) => { if (app.in3d && ev.button === 0 && ev.target.closest("[data-swipe]")) Object.assign(swipe, { id: ev.pointerId, x: ev.clientX, y: ev.clientY }); });
  root.addEventListener("pointerup", (ev) => {
    if (swipe.id !== ev.pointerId) return;
    swipe.id = null;
    const dx = ev.clientX - swipe.x;
    if (Math.abs(dx) > 46 && Math.abs(dx) > 1.6 * Math.abs(ev.clientY - swipe.y)) { pull.ate = Date.now(); ACT.step({ d: dx < 0 ? 1 : -1 }); }
  });
  root.addEventListener("pointercancel", () => { swipe.id = null; });
  /* Pull a card out of the hand. It hangs on the finger and tilts with it. Let go over the table: a card you may
   * reveal is revealed, the special card is played on the person under it, any other card just comes up to be read. */
  const pull = { key: null, id: null, x: 0, y: 0, n: null, tilt: 0, last: 0, ate: 0 };
  el.addEventListener("pointerdown", (ev) => {
    const c = app.in3d && !app.ui.drag && ev.button === 0 && ev.target.closest(".hc[data-act='lift']");
    if (c) Object.assign(pull, { key: c.dataset.cat, id: ev.pointerId, x: ev.clientX, y: ev.clientY, last: ev.clientX, tilt: 0 });
  });
  root.addEventListener("pointermove", (ev) => {
    if (!pull.key || ev.pointerId !== pull.id) return;
    if (!pull.n) {
      if (pull.y - ev.clientY < 14) return;                       // upwards only: a small slip is still a tap
      const v = app.view, me = v.players && v.players.find((p) => p.id === v.you);
      if (!me || v.phase === "result" || app.ui.turned) { pull.key = null; return; }
      app.ui.lift = app.ui.turned = null; app.ui.drag = pull.key; app.ui.menu = false;
      if (pull.key === "action" && UI.canPlay(v) && root.BUNKER_ENGINE.cardDef("action", me.action.id).target === "player") app.ui.play = { target: null, cat: null };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* the finger is already gone */ }
      pull.n = document.createElement("div"); pull.n.className = "ghost";
      pull.n.append(root.BUNKER_HUD.ghost(app, pull.key));
      document.body.append(pull.n); root.BunkerCards.fit(pull.n);
      Snd.flip(); render();
    }
    const up = pullTop() - ev.clientY;
    pull.tilt += (Math.max(-16, Math.min(16, (ev.clientX - pull.last) * 1.6)) - pull.tilt) * .3; pull.last = ev.clientX;
    pull.n.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -72%) rotate(${pull.tilt.toFixed(1)}deg) scale(${Math.max(.5, Math.min(pullDoes() === "aim" ? .62 : 1, .6 + up / 260)).toFixed(3)})`;
    const ready = up > 24, does = pullDoes();
    pull.n.classList.toggle("is-ready", ready && does !== "look");
    pull.n.dataset.say = !ready || does === "look" || does === "aim" ? "" : t(does === "reveal" ? "letGoReveal" : "letGoPlay");
    if (does === "aim" && t3.api) { const over = t3.api.near(ev.clientX, ev.clientY); t3.api.hover(over); }
  });
  const pullTop = () => { const h = el.querySelector(".hand"); return h ? h.getBoundingClientRect().top : root.innerHeight; };
  function pullDoes() { return pull.key === "action" ? (app.ui.play ? "aim" : UI.canPlay(app.view) ? "play" : "look") : root.BUNKER_HUD.canReveal(app.view, pull.key) ? "reveal" : "look"; }
  function letGo(ev, off) {
    if (!pull.key || ev.pointerId !== pull.id) return;
    const { key, n } = pull, up = pullTop() - ev.clientY, does = n && pullDoes();
    pull.key = pull.n = null;
    if (!n) return;
    pull.ate = Date.now();                                        // the click that follows belongs to the drag
    app.ui.drag = null; n.remove();
    if (t3.api) t3.api.hover(null);
    if (off || up <= 24) { app.ui.play = null; render(); return; }
    if (does === "reveal") { app.ui.lift = key; render(); send({ type: "reveal", cat: key }); return; }
    if (does === "play") { send({ type: "play" }); render(); return; }
    if (does === "aim") { const pid = t3.api && t3.api.near(ev.clientX, ev.clientY), c = root.BUNKER_HUD.choice(app); if (c && pid && c.cands.includes(pid)) ACT.mark({ id: pid }); else render(); return; }
    ACT.lift({ cat: key });
  }
  root.addEventListener("pointerup", (ev) => letGo(ev, false));
  root.addEventListener("pointercancel", (ev) => letGo(ev, true));
  root.addEventListener("pointerdown", () => { pull.ate = 0; }, true); // a new press always counts
  root.addEventListener("click", (ev) => { if (Date.now() - pull.ate < 60) { ev.stopPropagation(); ev.preventDefault(); } }, true);

  let byKey = false; // the focus follows only for people who use the keyboard
  document.addEventListener("keydown", () => { byKey = true; }, true);
  document.addEventListener("pointerdown", () => { byKey = false; }, true);
  function focusOn(sel) { const n = byKey && sel && el.querySelector(sel); if (n) n.focus({ preventScroll: true }); }
  function copy(link) {
    const done = () => toast(t("linkCopied"));
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => fallbackCopy(link, done));
    else fallbackCopy(link, done);
  }
  function fallbackCopy(text, done) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); done(); } catch (e) { prompt(t("copyLink"), text); }
    ta.remove();
  }

  el.addEventListener("click", (ev) => {
    const bg = ev.target.closest("[data-act-bg]");
    if (bg && ev.target === bg) { const f = ACT[bg.dataset.actBg]; if (f) f({}); return; }
    const n = ev.target.closest("[data-act]");
    if (!n || n.disabled) return;
    const f = ACT[n.dataset.act];
    if (!f) return;
    ev.preventDefault();
    ev.stopPropagation();
    f(Object.assign({}, n.dataset));
  });
  el.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter" && ev.target.id === "name") { ev.preventDefault(); (val("code").trim().length === 4 ? ACT.join : ACT.create)(); }
    if (ev.key === "Enter" && ev.target.id === "code") { ev.preventDefault(); ACT.join(); }
    if ((ev.key === "Enter" || ev.key === " ") && ev.target.getAttribute("role") === "button" && ev.target.dataset.act) { ev.preventDefault(); ev.target.click(); }
    if (ev.key === "Escape" && app.ui.sheet) { app.ui.sheet = null; render(); }
  });
  el.addEventListener("input", (ev) => {
    if (ev.target.id === "code") { const p = ev.target.selectionStart; ev.target.value = ev.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); ev.target.setSelectionRange(p, p); }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && root.BUNKER_HOW.open) { root.BUNKER_HOW.close(true); return; }
    if (ev.key === "Escape" && app.door && (app.ui.menu || app.ui.set || app.ui.mark)) { const back = app.ui.menu ? ".menu-btn" : app.ui.set ? "[data-act='doorSet']" : "[data-guest='" + app.ui.mark + "']"; app.ui.menu = app.ui.set = false; app.ui.mark = null; render(); focusOn(back); }
    if (ev.key === "Escape" && app.in3d) { if (app.scene) cutScene(); else if (app.ui.look) ACT.shutLook(); else if (app.ui.sure) ACT.unsure(); else if (app.ui.lift) ACT.drop({}); else if (app.ui.play) ACT.stopPlay({}); else if (app.ui.mark) ACT.unmark({}); else if (app.ui.tab || app.ui.see || app.ui.menu || (app.fin && app.fin.step && app.fin.step !== "table")) ACT.menu({}); }
  });
  document.addEventListener("keydown", (ev) => {
    if (ev.code !== "KeyV" || ev.repeat || ev.altKey || ev.ctrlKey || ev.metaKey || !app.in3d || app.out || app.scene || ev.target.closest("input, textarea, [contenteditable]")) return;
    ev.preventDefault(); ACT.eyes();
  });
  // arrow keys look round the table, unless they are needed where the focus is
  const ARROWS = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
  document.addEventListener("keydown", (ev) => {
    const a = ARROWS[ev.key];
    if (!a || !t3.api || !app.in3d || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    if (a[0] && (app.ui.look || app.ui.see || app.ui.tab === "table")) { ev.preventDefault(); if (!ev.repeat) ACT.step({ d: -a[0] }); return; }
    if (app.ui.tab || ev.target.closest(".overlay, .lift, .menu, input")) return;
    ev.preventDefault();
    t3.api.turn(a[0], a[1]);
    stageEl.classList.add("was-turned");
  });
  for (const n of ["keyup", "blur"]) root.addEventListener(n, () => { if (t3.api) t3.api.turn(0, 0); });
  stageEl.addEventListener("pointerdown", () => stageEl.classList.add("was-turned"));
  let rz = null;
  root.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (Chat.held) return; if (app.door) { app.wide = root.innerWidth >= 1024; hallFrame(); if (h3.state === "on" && screenKey() === "lobby") crew(); return; } const w = root.innerWidth >= 1024; if (w !== app.wide || app.out || app.fin || (app.in3d && app.ui.tab === "table")) render(); else insets3d(); }, 150); });

  /* ---------- boot ---------- */
  document.documentElement.lang = I.lang;
  const saved = Host.savedHost();
  if (saved && !!saved.local !== LOCAL) app.savedHost = null; else app.savedHost = saved;
  const code = app.prefillCode, mine = app.savedHost && app.savedHost.code === code;
  function landingBoot() {
    render();
    const n = document.getElementById("name");
    if (n && code && !app.name) n.focus();
  }
  // back into the seat without a press: the host whose page was reloaded or thrown away, then everybody else
  // a friend's own seat: this tab's, or the one the phone kept. Where the room's host lives in this browser too, only this tab's counts
  const seat = code.length === 4 && app.name && (sload("bunker-token-" + code) || (!mine && load("bunker-token-" + code)));
  const own = mine && sload("bunker-host-tab") === code;
  if (mine && (own || !sload("bunker-token-" + code))) {
    roomHeld(code).then((held) => {
      if (!held) createRoom((app.savedHost.players.find((p) => p.id === app.savedHost.hostId) || app).name, app.savedHost);
      else if (own) { app.formError = "errHostTab"; landingBoot(); }
      else if (seat) joinRoom(code, app.name, "rejoin");
      else landingBoot();
    });
    render();
  } else if (seat) {
    joinRoom(code, app.name, "rejoin");
  } else landingBoot();
})(window);

/*
 * BUNKER — the entrance: loading, landing, waiting room and the situation report, all in front of the blast door.
 * Builds HTML only; main.js acts on data-act. The 3D hall behind it is entrance3d.js; without 3D the same buttons
 * lie over a still picture of the same place (#entrance in index.html) and the names stand in front of the door.
 *
 *   BUNKER_DOOR.render(app)                          the buttons and words of the moment
 *   BUNKER_DOOR.frame(W, H, top, bottom, people)     { k, x, y }: where the picture lies. k: pixels per unit of the picture
 *   BUNKER_DOOR.letters(canvas, text)                the letters on the door
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N, L = root.BUNKER_LOOK, t = I.t, ICON = Object.assign({}, root.BUNKER_HUD.ICON);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"', icon = (b) => `<svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">${b}</svg>`;
  ICON.settings = icon(`<path ${S} d="M4 9h11M21 9h3M4 19h3M13 19h11"/><circle ${S} cx="18" cy="9" r="3"/><circle ${S} cx="10" cy="19" r="3"/>`);
  ICON.link = icon(`<path ${S} d="M12 16a5 5 0 0 0 7.1 0l3.4-3.4a5 5 0 0 0-7.1-7.1L14 7M16 12a5 5 0 0 0-7.1 0l-3.4 3.4a5 5 0 0 0 7.1 7.1L14 21"/>`);

  /* ---------- the picture ---------- */
  const HALF = 1.45, UP = 1.05, DOWN = 1.2;                       // how much of the hall is painted, in units
  const perRow = (W, H) => (W / H > 1.05 ? 6 : 4), gap = (W, H) => (W / H > 1.05 ? .25 : .212);
  function frame(W, H, top, bottom, people) {
    const free = H - bottom - top, m = Math.min(perRow(W, H), people || 0), rows = Math.ceil((people || 0) / perRow(W, H));
    const half = people ? Math.max(.34, (m - 1) / 2 * gap(W, H) + (rows > 1 ? gap(W, H) / 4 : 0) + .13) : .34;
    // from the red lamp down to the sill, or down to the sandbags when somebody stands there
    const low = people ? -.53 : -.27, high = .60, k = Math.max(Math.min(W / 2 / half, free / (high - low)), W / 2 / HALF);
    const slack = Math.max(0, free - k * (high - low)), y = Math.min(k * UP, Math.max(H - k * DOWN, top + slack * .8 + high * k));
    return { k, x: W / 2, y };
  }

  /** The room code: four enamel plates in silver frames, screwed onto the door. Nobody takes them for the name of the game. */
  function plates(g, W, H, text) {
    const h = H * .80, w = h * .80, gap = H * .085, top = (H - h) / 2, left = (W - 4 * w - 3 * gap) / 2;
    [...text].forEach((ch, i) => {
      const x = left + i * (w + gap), box = (d, f) => { g.fillStyle = f; g.fillRect(x + d, top + d, w - 2 * d, h - 2 * d); }, run = (...c) => { const l = g.createLinearGradient(x, top, x + w * .5, top + h); c.forEach((k, j) => l.addColorStop(j / (c.length - 1), k)); return l; };
      g.save(); g.shadowColor = "#000"; g.shadowBlur = H * .07; g.shadowOffsetY = H * .022; box(0, "#000"); g.restore();
      box(0, run("#ffffff", "#aeb6c1", "#e9edf2", "#8b939e")); box(H * .024, "#0c0d10"); box(H * .036, run("#d3101c", "#a80a14", "#8c0710"));
      g.fillStyle = "#fff"; for (const sx of [.12, .88]) for (const sy of [.10, .90]) { g.beginPath(); g.arc(x + w * sx, top + h * sy, H * .013, 0, 7); g.fill(); }
      g.font = `800 ${h * .72}px "Big Shoulders Stencil", "Arial Narrow", sans-serif`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#fff";
      const m = g.measureText(ch), up = m.actualBoundingBoxAscent, k = Math.min(1, w * .70 / (m.actualBoundingBoxRight + m.actualBoundingBoxLeft));
      g.setTransform(k, 0, 0, 1, x + w / 2 - (m.actualBoundingBoxRight - m.actualBoundingBoxLeft) / 2 * k, 0); g.fillText(ch, 0, top + h / 2 + (up - m.actualBoundingBoxDescent) / 2); g.setTransform(1, 0, 0, 1, 0, 0); g.textAlign = "start";
    });
  }
  function letters(c, text) {
    const g = c.getContext("2d"), W = c.width, H = c.height; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); if (!text) return;
    if (text.length === 4) { plates(g, W, H, text); return; }
    // the name, sprayed through a stencil: the first word white, the second red
    const size = H * .82, word = size * .30, space = size * .035;
    g.font = `800 ${size}px "Big Shoulders Stencil", "Arial Narrow", sans-serif`; g.textBaseline = "alphabetic";
    let red = false, at = 0; const run = [...text].map((ch) => { if (ch === " ") { red = true; at += word; return null; } const o = { ch, at, red }; at += g.measureText(ch).width + space; return o; }).filter(Boolean);
    const k = Math.min(1, (W - 24) / (at - space)), from = (W - (at - space) * k) / 2, m = g.measureText("O"), base = H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    const line = (dark) => run.forEach((o) => { g.fillStyle = dark ? "#000" : o.red ? "#e3060e" : "#fff"; g.setTransform(k, 0, 0, 1, from + o.at * k, 0); g.fillText(o.ch, 0, base); });
    // a dark bed first, so the letters stay readable where the lamp shines on the door
    g.save(); g.shadowColor = "#000"; g.shadowBlur = H * .1; line(true); line(true); g.shadowBlur = H * .03; line(true); g.restore(); line(); g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---------- pieces ---------- */
  const btn = (act, label, cls, data, ic, more) => `<button type="button" class="pl ${cls || ""}" data-act="${act}"${Object.entries(data || {}).map(([k, x]) => ` data-${k}="${esc(x)}"`).join("")} ${more || ""}>${ic || ""}${label ? `<span>${esc(label)}</span>` : ""}</button>`;
  const langs = () => `<div class="lang" role="group" aria-label="${esc(t("language"))}">${["en", "uz"].map((l) => `<button type="button" class="pl pl-s lang-btn" data-act="lang" data-v="${l}" aria-pressed="${I.lang === l}">${l.toUpperCase()}</button>`).join("")}</div>`;
  const line = (text, cls) => `<p class="door-line ${cls || ""}">${esc(text)}</p>`;

  function settings(v, host) {
    const st = v.settings, onOff = (key, on, label) => host
      ? `<button type="button" class="menu-row set-row" role="switch" aria-checked="${on}" data-act="setting" data-k="${key}" data-v="${!on}"><span>${esc(label)}</span><i class="knob" aria-hidden="true"></i><b>${esc(t(on ? "on" : "off"))}</b></button>`
      : `<p class="menu-row set-row"><span>${esc(label)}</span><b>${esc(t(on ? "on" : "off"))}</b></p>`;
    const pick = (key, list, cur, label) => host
      ? `<div class="set-pick" role="radiogroup" aria-label="${esc(t(label))}"><span>${esc(t(label))}</span><div>${list.map((o) => `<button type="button" class="pl pl-s" role="radio" aria-checked="${o === cur}" aria-label="${esc(t("seconds", { n: o }))}" data-act="setting" data-k="${key}" data-v="${o}">${o}</button>`).join("")}</div></div>`
      : `<p class="menu-row set-row"><span>${esc(t(label))}</span><b>${esc(t("seconds", { n: cur }))}</b></p>`;
    return `<div class="menu plate door-set" id="door-set" role="dialog" aria-label="${esc(t("settings"))}"><p class="menu-round"><b>${esc(t("settings"))}</b></p>
      ${onOff("actions", !!st.actions, t("actionsOn"))}${onOff("events", !!st.events, t("eventsOn"))}${onOff("timers", !!st.timers, t("timersOn"))}${onOff("botVoices", st.botVoices !== false, t("botVoicesOn"))}
      ${st.timers ? pick("turnTime", [30, 45, 60, 90, 120], st.turnTime, "turnTime") + pick("discussTime", [60, 90, 120, 180, 240], st.discussTime, "discussTime") : ""}
      ${host ? "" : `<p class="menu-host">${esc(t("hostSets"))}</p>`}</div>`;
  }
  function top(app, v) {
    const ui = app.ui, m = root.BUNKER_SOUND.muted, open = ui.menu;
    const row = (act, ic, label, more) => `<button type="button" class="menu-row" data-act="${act}" ${more || ""}>${ic}<span>${esc(label)}</span></button>`;
    return `<header class="topbar g3-top door-top">${langs()}
      ${v && app.screen === "room" ? root.BUNKER_VOICE.buttons(false) + root.BUNKER_CHAT.button() : ""}
      <button type="button" class="pl pl-s pl-i menu-btn" data-act="menu" aria-expanded="${!!open}" aria-controls="menu" aria-label="${esc(t(open ? "close" : "menu"))}">${open ? ICON.close : ICON.menu}</button>
      ${open ? `<div class="menu plate" id="menu">
        ${row("how", ICON.rules, t("howToPlay"))}
        ${row("mute", m ? ICON.mute : ICON.sound, `${t("sound")}: ${t(m ? "off" : "on")}`, `aria-pressed="${!m}"`)}
        ${v ? row("leave", ICON.leave, t(v.you === v.hostId ? "closeRoom" : "leave")) : ""}
        ${v && v.you === v.hostId ? `<p class="menu-host">${esc(t("hostWarning"))}</p>` : ""}
      </div>` : ""}</header>`;
  }

  /* ---------- the screens ---------- */
  // inside Telegram or Instagram the microphone and the screen lock fail: say where to open it instead
  function inApp() {
    const at = root.BUNKER_STAY.inApp();
    return at ? `<div class="inapp plate"><p>${esc(t(at.ios ? "inAppIos" : "inAppAndroid", { app: at.app }))}</p>${btn("copyHere", t("copyLink"), "pl-s", null, ICON.link)}</div>` : "";
  }
  function landing(app) {
    const invited = app.prefillCode && app.prefillCode.length === 4, saved = app.savedHost;
    const code = `<div class="door-join"><label class="pl pl-in"><span class="sr">${esc(t("roomCode"))}</span><input id="code" name="code" maxlength="4" inputmode="text" autocapitalize="characters" autocomplete="off" spellcheck="false" placeholder="${esc(t("codeShort"))}" value="${esc(app.prefillCode || "")}" enterkeyhint="go"></label>${btn("join", t("join"), invited ? "pl-go" : "")}</div>`;
    const create = btn("create", t("createRoom"), invited ? "" : "pl-go door-main");
    return `<main class="door-low landing ${invited ? "is-invited" : ""}" id="main"><h1 class="sr">${esc(t("title"))}. ${esc(t("tagline"))}</h1>
      ${app.formError ? line(t(app.formError), "is-error").replace("<p ", `<p role="alert" id="form-error" `) : line(app.local ? t("localMode") : t("tagline"))}
      ${inApp()}
      <form class="door-form" id="intake" autocomplete="off" novalidate>
        ${saved ? btn("resumeHost", t("returnToRoom", { code: saved.code }), "door-wide") : ""}
        <label class="pl pl-in door-name"><span class="sr">${esc(t("yourName"))}</span><input id="name" name="name" maxlength="24" placeholder="${esc(t("yourName"))}" value="${esc(app.name || "")}" autocomplete="nickname" enterkeyhint="go"></label>
        ${invited ? code + create : create + code}
      </form></main>`;
  }

  function guests(app, v) {
    const host = v.you === v.hostId, mark = app.ui.mark, few = v.roster.length <= 4;
    return `<ol class="roster-list guests ${v.roster.length > 8 ? "is-many" : few ? "is-few" : ""}" data-k="guests" aria-label="${esc(t("playersCount", { n: v.roster.length, max: v.max }))}">${v.roster.map((p) => {
      const note = [p.isHost ? t("hostBadge") : "", p.id === v.you ? t("youBadge") : "", p.online ? "" : t("offlineBadge")].filter(Boolean), can = host && !p.isHost;
      const cls = `tag3 ${p.id === v.you ? "is-me" : ""} ${p.isHost ? "is-boss" : ""} ${p.online ? "" : "is-off"} ${mark === p.id ? "is-marked" : ""}`, inner = `<span class="tag3-name">${esc(p.name)}</span>${p.bot ? `<span class="tag3-bot">${esc(t("botBadge"))}</span>` : ""}${p.hushed ? root.BUNKER_CHAT.mark() : ""}${note.length ? `<span class="tag3-note">${esc(note.join(", "))}</span>` : ""}`;
      return `<li class="roster-row" data-k="g-${esc(p.id)}">${can ? `<button type="button" class="${cls}" data-guest="${esc(p.id)}" data-act="guest" data-id="${esc(p.id)}" aria-pressed="${mark === p.id}">${inner}</button>` : `<span class="${cls}" data-guest="${esc(p.id)}">${inner}</span>`}</li>`;
    }).join("")}</ol>`;
  }
  function lobby(app) {
    const v = app.view, host = v.you === v.hostId, n = v.roster.length, need = Math.max(0, v.min - n), marked = host && v.roster.find((p) => p.id === app.ui.mark && !p.isHost), tools = !marked, may = marked && L.mayHush(v, marked.id);
    const say = marked ? t(may ? "guestAsk" : "removeAsk", { name: marked.name }) : host ? (n < 2 ? t("lobbyHint") : `${t("playersCount", { n, max: v.max })}. ${t("tapToRemove")}`) : t("waitingForHost");
    return `${guests(app, v)}<main class="door-low lobby" id="main"><h1 class="sr">${esc(t("lobbyTitle"))}</h1><p class="sr code">${esc(t("roomCode"))}: ${esc(v.code.split("").join(" "))}</p>
      <p class="door-line" aria-live="polite">${esc(say)}</p>
      ${app.ui.set ? settings(v, host) : ""}
      <div class="door-form">${tools ? `
        <div class="door-tools">${btn("copyLink", t("copyLink"), host && need && !v.local ? "pl-go" : "", null, ICON.link)}${host ? btn("addBot", t("addBotShort"), "door-bot", null, "", n >= v.max ? "disabled" : "") : ""}${btn("doorSet", "", "pl-i", null, app.ui.set ? ICON.close : ICON.settings, `aria-label="${esc(t(app.ui.set ? "close" : "settings"))}" aria-expanded="${!!app.ui.set}" aria-controls="door-set"`)}</div>
        ${host ? btn("start", need ? t("needMore", { n: need }) : t("startGame"), need ? "door-main" : "pl-go door-main", null, "", need ? "disabled" : "") : ""}`
        : `<div class="door-tools">${btn("unmark", t("keepPlayer"))}${btn("kick", t("kick"), "pl-stop", { id: marked.id })}</div>${may ? btn("hush", t(marked.hushed ? "unhush" : "hush"), "", { id: marked.id, on: !marked.hushed }) : ""}`}
      </div></main>`;
  }

  /** The situation report: typed on the opening card while the door behind it stands open. main.js types it (data-full). */
  function briefing(app) {
    const v = app.view, c = I.catastrophe(v.catastrophe), online = v.players.filter((p) => !v.offline.includes(p.id)).length, inside = v.players.filter((p) => !p.out).length, ready = v.ready.includes(v.you);
    return `<main class="door-report briefing" id="main"><article class="tele" aria-live="off">${L.teleHead()}${L.newsPicture(v.catastrophe)}
        <div class="tele-sheet" data-briefing><h2><span data-full="${esc(c.title)}"></span></h2><p class="tele-tape"><span data-full="${esc(c.text)}"></span></p><p class="tele-tape is-last"><span data-full="${esc(t("briefingStay", { n: v.years }))}. ${esc(t("applicantsLeft", { n: inside, b: v.capacity }))}."></span></p></div>
      </article>
      <div class="door-form report-btns"><div class="briefing-foot" data-briefing-foot hidden>
        <p class="door-line" data-ready>${esc(t("readyCount", { n: v.ready.length, total: online }))}</p>
        ${ready ? `<p class="door-line briefing-wait">${esc(t("waitingOthers"))}</p>` : btn("briefingDone", t("takeSeat"), "pl-go door-main")}
        ${v.you === v.meta.hostId && v.hostNext ? btn("hostNext", t("next_begin"), "", { intent: v.hostNext.intent }) : ""}
      </div>${btn("skipType", t("skipBriefing"), "pl-s briefing-skip")}</div></main>`;
  }
  // the way in. When it takes long, the line says why (the same words the small line would show) and there is a way back
  const wait = (app) => `<main class="door-low is-wait" id="main"><p class="door-line" role="status">${esc(t(app.net || "connecting", { code: app.code }))}</p>${app.net ? `<div class="door-form">${btn("toStart", t("backToStart"), "door-main")}</div>` : ""}</main>`;
  const gone = (app) => `<main class="door-low gone" id="main"><h1 class="door-line is-error">${esc(t(app.goneKey || "errHostLeft"))}</h1><div class="door-form">${app.elsewhere ? btn("playHere", t("playHere"), "pl-go door-main") : ""}${btn("toStart", t("backToStart"), app.elsewhere ? "" : "pl-go door-main")}</div></main>`;

  function render(app) {
    const v = app.view;
    if (app.screen === "room" && v && v.phase === "briefing") return top(app, v.meta) + briefing(app);
    if (app.screen === "landing") return top(app, null) + landing(app);
    if (app.screen === "gone") return top(app, null) + gone(app);
    if (app.screen === "room" && v && v.phase === "lobby") return top(app, v) + lobby(app);
    return top(app, null) + wait(app);
  }
  /** What is painted on the door now. */
  const sign = (app) => (app.screen === "room" && app.view ? app.view.code || (app.view.meta && app.view.meta.code) : app.screen === "connecting" ? app.code : app.screen === "landing" && app.prefillCode.length === 4 ? app.prefillCode : "") || t("title").toUpperCase();

  root.BUNKER_DOOR = { render, frame, letters, sign, perRow, gap };
})(window);

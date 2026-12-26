/*
 * BUNKER — what lies on the 3D table in front of you: your hand of cards, the lifted card, one status plate,
 * the choice of a person, the verdict sheet. Everything that is looked at (other people, the open table, the bunker) is in look.js. Used only over the 3D room; the flat screen stays in ui.js.
 * Like ui.js it only builds HTML from the view: main.js acts on data-act.
 *
 *   BUNKER_HUD.render(app, parts)   the whole screen; parts.phaseName comes from ui.js
 *   BUNKER_HUD.choice(app)          who may be tapped now: { kind: vote | play | revenge, cands, marked, cats, cat } or null
 */
(function (root) {
  "use strict";
  const E = root.BUNKER_ENGINE, I = root.BUNKER_I18N, C = root.BunkerCards, L = root.BUNKER_LOOK, F = root.BUNKER_FINALE, PIC = root.BUNKER_PICTOGRAMS, t = I.t;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
  const icon = (b) => `<svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">${b}</svg>`;
  const ICON = {
    first: icon(`<path ${S} d="M3 14s4-7 11-7 11 7 11 7-4 7-11 7S3 14 3 14Z"/><circle ${S} cx="14" cy="14" r="3"/>`),
    third: icon(`<circle ${S} cx="14" cy="9" r="4.2"/><path ${S} d="M5.5 24c.6-5.2 4-8 8.500-8s7.900 2.800 8.500 8"/>`),
    menu: icon(`<path ${S} d="M5 8h18M5 14h18M5 20h18"/>`),
    rules: icon(`<path ${S} d="M9.5 10.2a4.6 4.6 0 1 1 6.6 4.1c-1.5.8-2.1 1.6-2.1 3.2"/><circle cx="14" cy="22" r="1.7" fill="currentColor"/>`),
    close: icon(`<path ${S} d="M7 7l14 14M21 7 7 21"/>`),
    sound: icon(`<path d="M4 10.5h4.5L15 5v18l-6.5-5.5H4z" fill="currentColor"/><path ${S} d="M19 10.2a5.5 5.5 0 0 1 0 7.6M22 7a10 10 0 0 1 0 14"/>`),
    mute: icon(`<path d="M4 10.5h4.5L15 5v18l-6.5-5.5H4z" fill="currentColor"/><path ${S} d="M19 11l6 6M25 11l-6 6"/>`),
    leave: icon(`<path ${S} d="M16 5H6v18h10M12 14h12M19.5 9.5 24 14l-4.5 4.5"/>`),
    table: icon(`<path ${S} d="M4 9.5 11 7.5l3.5 12-7 2zM13 8.5l4-2 6 11.5-6 3"/><path ${S} d="M7.5 12l3-.8"/>`),
    news: icon(`<rect ${S} x="4" y="10" width="20" height="13" rx="1.5"/><path ${S} d="M8 10 19 4M15 14.5h5M15 18.5h5"/><circle ${S} cx="10" cy="16.5" r="2.8"/>`),
    bunker: icon(`<path ${S} d="M4 5h20v18H4zM4 13h8M12 5v4M12 17v6M12 13h4M20 13h4"/>`),
    log: icon(`<path ${S} d="M7 4h14v20H7z"/><path ${S} d="M11 10h6M11 14.5h6M11 19h3.5"/>`)
  };

  const meOf = (v) => v.players.find((p) => p.id === v.you);
  const nameOf = (v, id) => { const r = v.meta.roster.find((p) => p.id === id) || v.players.find((p) => p.id === id); return r ? r.name : "?"; };
  const turnOpen = (v) => v.phase === "reveal" && v.turn && v.turn.pid === v.you && !v.paused && v.turn.count < v.turn.required;
  /** What the event on the table wants from you: card (open one of yours), person (choose somebody), help, or "" */
  function eventWants(v) {
    const e = v.phase === "event" && v.event, me = meOf(v);
    if (!e || e.stage !== "ask" || !me || me.out || v.paused) return "";
    const kind = E.cardDef("event", e.id).kind;
    return kind === "solve" ? "help" : e.pid !== v.you ? "" : kind === "one" ? "card" : "person";
  }
  const canReveal = (v, cat) => { const me = meOf(v); if (eventWants(v) === "card") return !!(me.cards[cat] && !me.cards[cat].rev); return !!(turnOpen(v) && me.cards[cat] && !me.cards[cat].rev && (!v.turn.needProf || cat === "profession")); };

  function choice(app) {
    const v = app.view, ui = app.ui, me = v && v.players && meOf(v);
    if (!me || v.paused) return null;
    const inside = v.players.filter((p) => !p.out).map((p) => p.id);
    const make = (kind, cands, marked, more) => Object.assign({ kind, cands, marked: cands.includes(marked) ? marked : null }, more);
    if (eventWants(v) === "person") return make("event", v.event.cands.filter((id) => inside.includes(id)), ui.mark);
    if (v.phase === "revenge" && v.revenge && v.revenge.pid === v.you) return make("revenge", inside.filter((id) => id !== v.you), ui.mark);
    if (v.phase === "vote" && v.vote && !me.out && !v.effects.muted.includes(me.id)) return make("vote", v.vote.candidates.filter((id) => id !== v.you), ui.mark);
    if (ui.play && root.BUNKER_UI.canPlay(v)) {
      const def = E.cardDef("action", me.action.id), one = def.fx.type === "expose" || def.fx.type === "peek";
      const hidden = (id) => E.CATS.filter((c) => { const x = v.players.find((p) => p.id === id).cards[c]; return !x || !x.rev; });
      const cands = inside.filter((id) => (def.fx.type === "cure" || id !== v.you) && (!one || hidden(id).length));
      const c = make("play", cands, ui.play.target, { card: me.action.id });
      if (one && c.marked) { c.cats = hidden(c.marked); c.cat = c.cats.includes(ui.play.cat) ? ui.play.cat : null; }
      return c;
    }
    return null;
  }

  /* ---------- buttons ---------- */
  const btn = (act, label, cls, data) => `<button type="button" class="pl ${cls || ""}" data-act="${act}"${Object.entries(data || {}).map(([k, x]) => ` data-${k}="${esc(x)}"`).join("")}>${esc(label)}</button>`;

  const away = (app) => app.ui.tab || app.ui.see || (app.fin && app.view.phase === "end" && app.fin.step !== "table");    // looking at something: the small button closes it

  /* ---------- top: one small button; everything that is not play lies behind it ---------- */
  function top(app, parts) {
    const v = app.view, m = root.BUNKER_SOUND.muted, open = app.ui.menu;
    const row = (act, ic, label, data) => `<button type="button" class="menu-row" data-act="${act}" ${data || ""}>${ic}<span>${esc(label)}</span></button>`;
    return `<header class="topbar g3-top">
      ${v.settings.timers ? `<div class="tb-timer" data-timer role="timer" aria-live="off">--:--</div>` : ""}
      ${app.in3d && !app.out ? `<button type="button" class="pl pl-s view-btn" data-act="eyes" aria-label="${esc(t(app.third ? "viewFirst" : "viewThird"))}" title="${esc(t(app.third ? "viewFirst" : "viewThird"))} (V)">${app.third ? ICON.first : ICON.third}<span>${esc(t(app.third ? "viewFirst" : "viewThird"))}</span></button>` : ""}
      ${root.BUNKER_VOICE.buttons(v.phase === "end")}${root.BUNKER_CHAT.button()}
      <button type="button" class="pl pl-s pl-i menu-btn" data-act="menu" aria-expanded="${!!open}" aria-controls="menu" aria-label="${esc(t(open || away(app) ? "close" : "menu"))}">${open || away(app) ? ICON.close : ICON.menu}</button>
      ${open ? `<div class="menu plate" id="menu">
        <p class="menu-round">${esc(t("round", { r: v.round || 1, total: v.totalRounds }))}<b>${esc(parts.phaseName(v))}</b></p>
        ${[["table", "everyone"], ["news", "whatHappened"], ["bunker", "bunkerTitle"]].map(([k, key]) => row("tab", ICON[k], t(key), `data-v="${k}"`)).join("")}
        ${row("log", ICON.log, t("tabLog"), `aria-expanded="${!!app.ui.log}" aria-controls="menu-log"`)}${app.ui.log ? L.log(v) : ""}
        ${v.phase === "end" ? "" : row("how", ICON.rules, t("howToPlay"))}
        <div class="menu-foot">
          <div class="lang" role="group" aria-label="${esc(t("language"))}">${["en", "uz"].map((l) => `<button type="button" class="pl pl-s lang-btn" data-act="lang" data-v="${l}" aria-pressed="${I.lang === l}">${l.toUpperCase()}</button>`).join("")}</div>
          <button type="button" class="pl pl-s pl-i" data-act="mute" aria-pressed="${!m}" aria-label="${esc(t("sound"))}">${m ? ICON.mute : ICON.sound}</button>
          <button type="button" class="pl pl-s pl-i" data-act="leave" aria-label="${esc(t("leave"))}">${ICON.leave}</button>
        </div>
        ${v.you === v.meta.hostId ? `<p class="menu-host">${esc(t("hostWarning"))}</p>` : ""}
      </div>` : ""}
    </header>`;
  }

  /* ---------- cards ---------- */
  const fits = new Map();              // text size that fits, measured once per text (main.js calls fit after a render)
  function bigCard(o) {
    const n = C.card(o), bar = n.querySelector(".bk-card__text"), face = n.querySelector(".bk-card__face"), key = o.cat + "|" + o.text + "|" + (o.note || "");
    if (fits.has(key)) bar.style.setProperty("--fit", fits.get(key)); else bar.dataset.fit = key;
    if (o.mark) { n.classList.add("has-mark"); face.insertAdjacentHTML("beforeend", o.mark); }   // a stamp has its own place under the pictogram
    return n.outerHTML;
  }
  function fit(el) {
    el.querySelectorAll("[data-fit]").forEach((bar) => {
      C.fit(bar.closest(".bk-card"));
      if (document.fonts && document.fonts.status === "loaded") fits.set(bar.dataset.fit, bar.style.getPropertyValue("--fit"));
    });
    // small cards: the largest type that fits without breaking a word; the remark in brackets goes first
    el.querySelectorAll("[data-sfit]").forEach((n) => {
      const box = n.parentElement, w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      const key = [n.dataset.sfit, w, h, n.closest(".is-stack") ? "s" : ""].join("|"), aside = n.querySelector("small"), hit = fits.get(key);
      const set = (size, cut, tight, lines) => { n.style.fontSize = size + "px"; if (aside) aside.hidden = cut; n.classList.toggle("is-tight", !!tight); n.classList.toggle("is-cut", !!lines); n.style.setProperty("--lines", lines || "none"); };
      set(11, false);
      if (hit) { set(...hit); return; }
      const over = () => box.scrollHeight > h + 1 || n.scrollHeight > n.clientHeight + 1 || (n.firstElementChild && n.firstElementChild.offsetHeight > n.clientHeight) || n.scrollWidth > n.clientWidth || box.scrollWidth > w + 1, most = Math.min(22, Math.round(w > 120 ? w * .13 : Math.min(17, w * .18))), least = 11;
      let size = most, cut = false;
      set(size, cut);
      const aim = aside ? Math.max(13, least) : least;
      while (size > aim && over()) set(size -= .5, cut);
      if (aside && over()) { cut = true; size = most; set(size, cut); while (size > least && over()) set(size -= .5, cut); }
      let tight = false, lines = 0;                      // the narrowest cards: less margin, and at the very last an end with dots (the big card has every word)
      if (over()) { tight = true; size = 13; set(size, cut, tight); while (size > least && over()) set(size -= .5, cut, tight); }
      if (over() && n.closest(".sc")) { lines = Math.max(2, Math.floor(((n.closest(".is-stack") ? n.clientHeight : h) - 5) / (size * 1.16))); set(size, cut, tight, lines); }
      if (document.fonts && document.fonts.status === "loaded") fits.set(key, [size, cut, tight, lines]);
    });
  }
  const stamp = (word, cls) => `<span class="stamp ${cls}" aria-hidden="true"><span>${esc(word)}</span></span>`;

  // o: { key, cat, label, value, open, cls, act, i, aria }
  const handCard = (o) => `<button type="button" class="hc bk-card--${o.cat} ${o.cls || ""} ${o.open ? "is-open" : ""}" data-k="hc-${o.key}" data-act="${o.act || "lift"}" data-cat="${o.key}" style="--i:${o.i}" aria-label="${esc(o.aria)}">
      <span class="hc-in"><span class="hc-idx">${PIC[o.cat]}<b>${esc(o.label)}</b></span><span class="hc-win"></span>${o.value ? `<span class="hc-val"><span data-sfit="${esc(o.value)}">${esc(o.value)}</span></span>` : ""}${o.open ? `<span class="hc-mark ${o.fresh ? "stamp-in" : ""}" aria-hidden="true"><b>${esc(o.word || t("revealed"))}</b></span>` : ""}</span>${o.seals || ""}
    </button>`;

  const ink = (word, cls) => `<span class="ink ink-l ink-word ${cls || ""}" aria-hidden="true">${esc(word)}</span>`;

  /** Everything you hold: 8 cards, stolen baggage, the special card. */
  function holding(v) {
    const me = meOf(v), cap = { capacity: v.capacity };
    const list = E.CATS.map((c) => ({ key: c, cat: c, card: me.cards[c] }));
    me.extra.forEach((x, i) => { if (x) list.push({ key: "extra" + i, cat: "baggage", card: x }); });
    return list.map((x) => ({ key: x.key, cat: x.cat, label: t("cat_" + x.cat), value: I.value(x.cat, x.card, cap), open: !!x.card.rev }));
  }

  function hand(app, ch) {
    const v = app.view, me = meOf(v), lift = app.ui.lift;
    if (ch && ch.cats) {               // the card asks for one hidden card of somebody else: theirs lie here instead of yours
      return `<div class="hand is-theirs" data-k="theirs" role="group" aria-label="${esc(t("chooseTheirCard", { name: nameOf(v, ch.marked) }))}" style="--n:${ch.cats.length}">
        ${ch.cats.map((c, i) => handCard({ key: c, cat: c, label: t("cat_" + c), i, act: "markCat", cls: ch.cat === c ? "is-up" : ch.cat ? "" : "can", aria: t("cat_" + c) })).join("")}</div>`;
    }
    const list = holding(v), busy = turnOpen(v);
    if (app.ui.tab === "table") {      // your hand chooses which cards lie on the cloth
      return `<div class="hand is-picker" data-k="mine" role="group" aria-label="${esc(t("yourCards"))}" style="--n:8">${list.slice(0, 8).map((x, i) => handCard(Object.assign(x, { i, open: false, value: "", act: "cat", cls: app.ui.cat === x.key ? "is-up" : "", aria: x.label }))).join("")}</div>`;
    }
    const cards = list.map((x, i) => handCard(Object.assign(x, {
      i, fresh: app.anim.has("c:" + me.id + ":" + x.key), cls: [lift === x.key || app.ui.drag === x.key ? "is-lifted" : "", canReveal(v, x.key) ? "can" : busy ? "wait" : ""].join(" "),
      aria: `${x.label}: ${x.value}. ${t(x.open ? "revealed" : "onlyYou")} ${L.stampWords(v, me.id, x.key)}`, seals: x.open ? L.seals(v, me.id, x.key) : "" }))).join("");
    let act = "";
    if (me.action) {
      const used = me.action.used, a = I.action(me.action.id);
      act = handCard({ key: "action", cat: "action", label: a.name, value: "", i: list.length, open: used, word: t("cardUsed"), cls: "hc-act " + (lift === "action" || app.ui.drag === "action" ? "is-lifted" : root.BUNKER_UI.canPlay(v) ? "can-play" : ""), aria: `${t("cat_action")}: ${a.name}${used ? ". " + t("cardUsed") : ""}` });
    }
    return `<div class="hand ${me.out ? "is-out" : ""} ${act ? "has-act" : ""}" data-k="mine" role="group" aria-label="${esc(t("yourCards"))}" style="--n:${list.length}">${cards}${act}</div>`;
  }

  function lifted(app) {
    const v = app.view, me = meOf(v), key = app.ui.lift;
    if (!key) return "";
    let card = "", note = "", main = "", said = "";
    const turned = app.ui.turned === key;
    if (key === "action") {
      const a = I.action(me.action.id), def = E.cardDef("action", me.action.id), can = root.BUNKER_UI.canPlay(v);
      card = bigCard({ cat: "action", label: t("cat_action"), text: a.name, note: a.text, mark: me.action.used ? ink(t("cardUsed")) : "" });
      note = me.action.used ? "" : def.when === "passive" ? t("when_passive") : can ? t("when_" + def.when) : t("notNow") + ". " + t("when_" + def.when);
      if (can && !me.action.used) main = btn("usePlay", t("playCard"), "pl-go");
    } else {
      const x = holding(v).find((c) => c.key === key);
      if (!x) return "";
      card = bigCard({ cat: x.cat, label: x.label, text: x.value, mark: x.open ? ink(t("revealed"), turned ? "is-new" : "") : "" });
      if (x.open) {
        const tl = L.tallyOf(v, me.id, key), one = (k, c, word) => tl[k].length ? `<p class="said said-${c}"><b>${esc(t(word))}</b> ${esc(L.names(v, tl[k]))}</p>` : "";
        said = one("useful", "u", "reactUseful") + one("liability", "l", "reactLiability"); note = said ? "" : t("everyoneSees");
      }
      else if (canReveal(v, key)) { main = btn("reveal", t("revealCard"), "pl-go", { cat: key }); note = t("onlyYou"); }
      else note = turnOpen(v) && v.turn.needProf ? t("mustProfession") : t("onlyYou");
    }
    return `<div class="lift ${turned ? "is-turning" : ""}" data-k="lift-${key}" role="dialog" aria-label="${esc(t(key === "action" ? "cat_action" : "yourCards"))}" data-act-bg="drop">
      <div class="lift-card"><div class="lift-front">${card}</div><div class="lift-back" aria-hidden="true">${C.back(t("title")).outerHTML}</div></div>
      ${said || `<p class="lift-note">${esc(note)}</p>`}
      <div class="lift-btns" ${turned ? "hidden" : ""}>${main}${btn("drop", t("putBack"), main ? "" : "pl-wide")}</div>
    </div>`;
  }

  /* ---------- during the vote: your own number, how to change your vote, the last seconds ---------- */
  function voteLines(v) {
    if (v.phase !== "vote" || !v.vote) return "";
    const n = v.vote.counts ? v.vote.counts[v.you] : undefined, me = meOf(v);
    return `${me.out || n === undefined ? "" : `<p class="votes-you" data-k="votes-you"><span>${esc(t("votesAgainstYou"))}</span><b>${n}</b></p>`}
      ${v.effects.secret ? `<p class="vote-hint" data-k="vote-secret">${esc(t("secretVote"))}</p>` : ""}
      ${v.vote.closing ? `<p class="vote-end" data-k="vote-end">${esc(t("voteCloses"))} <span data-timer class="inline-timer"></span></p>` : ""}
      ${v.vote.mine && !v.paused ? `<p class="vote-hint" data-k="vote-hint">${esc(t("voteChange"))}</p>` : ""}`;
  }

  /* ---------- the host's words, the same on both screens ---------- */
  const missing = (v) => (v.hostWait && v.hostWait.kind === "vote" ? v.hostWait.ids.filter((id) => id !== v.you) : []);
  function hostLabel(v) {
    const n = v.hostNext, early = n.kind === "closeVote" && v.hostWait && v.hostWait.ids.length;
    if (n.kind === "endDefense" && n.pid === v.you) return t("doneTalking");
    return t("next_" + (early ? "closeVoteEarly" : n.kind), n.pid ? { name: nameOf(v, n.pid) } : undefined);
  }
  // who the game is waiting for, so the host sees it before pressing
  function hostNote(v) {
    const w = v.hostWait;
    let text = "";
    if (w && w.kind === "card" && w.pid !== v.you) text = t("waitCardFor", { name: nameOf(v, w.pid) });
    else if (missing(v).length && !(v.vote.candidates.includes(v.you) && !v.vote.mine && !meOf(v).out)) text = t("stillVoting", { names: I.names(missing(v).map((id) => nameOf(v, id))) });
    else if (w && w.kind === "cards") text = t("waitCards");
    else if (w && w.kind === "read") text = t("eventRead");
    return text ? `<p class="host-note" data-k="host-note">${esc(text)}</p>` : "";
  }
  // the host's button. None for "open a card for" or "choose for" the host's own name: they just do it
  const hostStep = (v) => (v.hostNext && v.hostNext.pid === v.you && ["openCard", "eventPick"].includes(v.hostNext.kind) ? null : v.hostNext);
  const canSkip = (v) => !(v.hostWait && ["card", "event"].includes(v.hostWait.kind)); // timers on: no skipping over a card that is still to be chosen
  const turnLeft = (v) => (v.turn.required > 1 ? t("turnLeft", { i: v.turn.count + 1, n: v.turn.required }) : "");

  // At the 3D table half the name tags can be outside the picture, so the numbers are repeated here.
  function tallyLine(v) {
    if (v.phase !== "vote" || !v.vote || !v.vote.counts) return "";
    const rows = Object.entries(v.vote.counts).filter(([id, n]) => n && id !== v.you).sort((a, b) => b[1] - a[1]);
    return rows.length ? `<ul class="vote-nums" data-k="vote-nums" aria-label="${esc(t("tallyTitle"))}">${rows.map(([id, n]) => `<li><span>${esc(nameOf(v, id))}</span><b>${n}</b></li>`).join("")}</ul>` : "";
  }

  /* ---------- an event: what you can do about it ---------- */
  function eventPlate(v) {
    const e = v.event, want = eventWants(v), me = meOf(v);
    if (e.stage !== "ask") return { text: "", btns: "", hold: false };
    if (want === "card") return { text: t("eventChooseCard"), btns: "", hold: true };
    if (e.pid) return { text: t("eventChoosing", { name: nameOf(v, e.pid) }), btns: "", hold: false };
    const cats = want ? E.helpCats(me, E.cardDef("event", e.id).tag) : [];
    return { text: t(!want ? "eventHelp" : cats.length ? "eventCan" : "eventCant"), btns: cats.slice(0, 3).map((c) => btn("eventHelp", I.value(c, me.cards[c], { capacity: v.capacity }), "pl-go", { cat: c })).join(""), hold: false };
  }

  /* ---------- the status plate ---------- */
  function plate(app, ch) {
    const v = app.view, me = meOf(v), isHost = v.you === v.meta.hostId, timed = v.settings.timers;
    let text = "", btns = "", hold = false, left2 = "";
    const N = (id) => nameOf(v, id), left = (v.sched[v.round - 1] || 0) - v.done;
    if (ch && ch.kind === "play") {
      const card = I.action(ch.card).name;
      hold = true;
      if (!ch.marked) {
        text = app.ui.drag ? t("letGoAim") : t("tapTarget", { card });
        if (ch.cands.includes(v.you)) btns += btn("mark", t("onYourself"), "", { id: v.you });
      } else if (ch.cats && !ch.cat) text = t("chooseTheirCard", { name: N(ch.marked) });
      else { text = t("playOn", { card, name: ch.marked === v.you ? t("youBadge") : N(ch.marked) }) + (ch.cat ? ": " + t("cat_" + ch.cat) : ""); btns += btn("confirm", t("playCard"), "pl-go"); }
      btns += btn("stopPlay", t("cancel"));
    } else if (ch && ch.kind === "event") {
      const safe = E.cardDef("event", v.event.id).kind === "shield";
      hold = true;
      text = ch.marked ? t(safe ? "eventSafeFor" : "eventOpenFor", { name: N(ch.marked) }) : t("eventChooseWho");
      if (ch.marked) btns = btn("confirm", t(safe ? "eventSafeDo" : "eventOpenDo"), "pl-go") + btn("unmark", t("cancel"));
    } else if (v.phase === "event" && v.event) ({ text, btns, hold } = eventPlate(v));
    else if (ch && ch.marked) {
      hold = true;
      text = t(ch.kind === "vote" ? "voteFor" : "revengeFor", { name: N(ch.marked) });
      btns = btn("confirm", t(ch.kind === "vote" ? "castVote" : "revengeDo"), "pl-stop") + btn("unmark", t("cancel"));
    } else if (v.phase === "reveal" && v.turn) {
      if (turnOpen(v)) { text = t(v.turn.needProf ? "turnProfession" : "turnCard"); left2 = turnLeft(v); hold = true; }
      else if (v.turn.pid === v.you) { text = t("turnTalk"); if (!isHost || timed) btns = btn("done", t("doneTalking"), "pl-go"); }
      else text = t(v.turn.count < v.turn.required ? "theirTurn" : "theirTalk", { name: N(v.turn.pid) });
    } else if (v.phase === "discuss") text = left > 0 ? t(left === 1 ? "talkVoteOne" : "talkVote", { n: left }) : t("talkNoVote");
    else if (v.phase === "vote" && v.vote) {
      const total = v.players.filter((p) => !p.out && !v.effects.muted.includes(p.id) && !v.offline.includes(p.id)).length, count = t("votesCount", { n: v.vote.voted.length, total });
      text = !me.out && v.effects.muted.includes(me.id) ? t("mutedYou") : me.out ? count : v.vote.mine ? t("yourVoteFor", { name: N(v.vote.mine) }) + ". " + count : t("voteTap");
    } else if (v.phase === "defense" && v.defense) {
      const sp = v.defense.queue[v.defense.idx];
      text = t("tieShort") + " " + (sp === v.you ? t("defenseYou") : t("defenseSpeaking", { name: N(sp) }));
      if (sp === v.you && (!isHost || timed)) btns = btn("done", t("doneTalking"), "pl-go");
    } else if (v.phase === "revenge" && v.revenge) text = ch ? t("revengeTap") : t("revengeWaiting", { name: N(v.revenge.pid) });
    if (v.paused) text = t("paused");
    let host = "";
    if (isHost && timed) host = `<div class="host-ctl" data-k="host" role="group" aria-label="${esc(t("hostBadge"))}">${canSkip(v) ? btn("hostSkip", t("skip"), "pl-s") : ""}${btn("hostAdd", t("addTime"), "pl-s")}${btn(v.paused ? "hostResume" : "hostPause", t(v.paused ? "resume" : "pause"), "pl-s")}</div>`;
    else if (isHost && hostStep(v) && !(hold && (ch || v.phase === "reveal"))) {
      const kind = v.hostNext.kind, quietly = kind === "openCard" || (ch && ch.kind === "vote" && !v.vote.mine);
      host = `<div class="host-ctl" data-k="host" role="group" aria-label="${esc(t("hostBadge"))}">${btn("hostNext", hostLabel(v), quietly ? "" : "pl-go", { intent: v.hostNext.intent })}</div>`;
    }
    if (isHost && !(hold && ch)) host = hostNote(v) + host;
    // the same choice for the keyboard and for screen readers: names that appear when the focus reaches them
    const picks = ch && !ch.marked ? `<div class="picks" data-k="picks" role="group" aria-label="${esc(t("chooseTarget"))}">${ch.cands.filter((id) => id !== v.you).map((id) => btn("mark", N(id), "pl-s", { id })).join("")}</div>` : "";
    // somebody else's turn needs no words: the camera and their name tag say it (screen readers still hear it)
    const quiet = !v.paused && !ch && v.phase === "reveal" && v.turn && v.turn.pid !== v.you;
    return `<section class="status ${me.out ? "is-out" : ""} ${hold ? "is-you" : ""}" data-k="plate">
      ${voteLines(v)}${tallyLine(v)}
      <p class="status-main ${quiet ? "is-quiet" : ""}" aria-live="polite">${me.out ? `<b class="outs">${esc(t("stampRejected"))}</b>` : ""}${esc(text)}${left2 ? ` <b class="turn-left">${esc(left2)}</b>` : ""}</p>
      ${picks}${btns ? `<div class="status-actions">${btns}</div>` : ""}${host}
    </section>`;
  }

  /* ---------- the verdict: a black plate with the empty chair and the votes ---------- */
  const strokes = (n) => Array.from({ length: Math.ceil(n / 5) }, (_, g) => `<i class="tal">${"<s></s>".repeat(Math.min(5, n - g * 5))}</i>`).join("");
  function verdict(app) {
    const v = app.view, me = meOf(v), id = v.result.target, isHost = v.you === v.meta.hostId, timed = v.settings.timers;
    const tl = Object.entries(v.result.tally || {}).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1]);
    const recount = me && !me.out && me.action && !me.action.used && me.action.id === "revote" && !v.paused;
    const host = !isHost ? "" : timed ? (canSkip(v) ? btn("hostSkip", t("skip"), "pl-s") : "") + btn(v.paused ? "hostResume" : "hostPause", t(v.paused ? "resume" : "pause"), "pl-s") : v.hostNext ? btn("hostNext", hostLabel(v), "pl-stop pl-wide", { intent: v.hostNext.intent }) : "";
    return `<section class="ballot" data-k="ballot" aria-labelledby="verdict-h">
      <div class="ballot-paper ${(id === v.you ? t("verdictYou") : nameOf(v, id)).split(" ").some((w) => w.length > 11) ? "is-long" : ""}">
        <div class="ballot-pic">${stamp(t("stampRejected"), "stamp-ballot" + (app.anim.has("verdict") ? " is-new" : ""))}</div>
        <h2 id="verdict-h" aria-live="assertive"><b>${esc(id === v.you ? t("verdictYou") : nameOf(v, id))}</b> <span>${esc(t(id === v.you ? "verdictYouLine" : "verdictLine"))}</span></h2>
        ${tl.length ? `<ul class="ballot-list ${tl.length > 3 ? "is-two" : ""}" aria-label="${esc(t("tallyTitle"))}">${tl.map(([pid, n]) => `<li><span>${esc(nameOf(v, pid))}</span><span class="tals" aria-hidden="true">${strokes(n)}</span><em>${n}</em></li>`).join("")}</ul>` : ""}
      </div>
      ${host ? "" : `<p class="ballot-wait">${esc(t(isHost && !timed ? "waitCards" : "resultWindow"))}${timed ? ` <span data-timer class="inline-timer"></span>` : ""}</p>`}
      ${recount || host ? `<div class="ballot-btns">${recount ? btn("playNow", t("playCard") + ": " + I.action("revote").name, "pl-go") : ""}${host}</div>` : ""}
    </section>`;
  }

  /* ---------- the screen ---------- */
  function render(app, parts) {
    if (app.scene) return F.scene(app);
    if (app.view.phase === "end") return top(app, parts) + (app.fin && app.fin.step ? F.ending(app, app.ui.tab === "table" ? hand(app, null) : "") : `<main class="g3" id="main"></main>`);
    const v = app.view, ui = app.ui, tab = ui.tab, ch = choice(app), done = v.phase === "result" && v.result, see = !done && ui.see, look = !done && ui.look ? L.close(app, bigCard) : "";
    const event = v.phase === "event" && v.event ? L.eventCard(app) : "";
    const over = tab === "table" ? L.cloth(app) : tab === "news" ? L.telegram(v) : tab === "bunker" ? L.plan(app) : "";
    const dock = done ? verdict(app) : see ? L.person(app) : tab === "table" ? hand(app, null) : event ? plate(app, ch) + (eventWants(v) === "card" ? hand(app, null) : "") : app.out ? F.hatch(app, plate(app, ch)) : plate(app, ch) + hand(app, ch);
    return `${top(app, parts)}<main class="g3 ${tab ? "has-over has-" + tab : ""} ${see ? "has-see" : ""} ${look ? "has-look" : ""} ${ui.lift && !done ? "has-lift" : ""} ${ch && (ch.marked || ch.kind === "play") ? "is-aiming" : ""} ${event ? "has-event" : ""}" id="main">
      ${event}
      ${ui.found && !tab && !look && !ui.lift && !ui.menu && !done && !(ch && ch.marked) ? L.found(app) : ""}
      <div class="dock ${done ? "is-verdict" : ""}" data-k="${done ? "verdict" : see ? "see" : "dock"}">${dock}</div>
      ${over}${done ? "" : lifted(app)}${look}
    </main>`;
  }

  /** The card that hangs on your finger while you drag it. */
  function ghost(app, key) {
    const v = app.view, me = meOf(v), a = key === "action" && I.action(me.action.id), x = !a && holding(v).find((c) => c.key === key);
    return C.card(a ? { cat: "action", label: t("cat_action"), text: a.name } : { cat: x.cat, label: x.label, text: x.value });
  }

  root.BUNKER_HUD = { eventWants, eventPlate, voteLines, hostLabel, hostNote, hostStep, canSkip, turnLeft, ICON, bigCard, render, choice, fit, canReveal, ghost };
})(window);

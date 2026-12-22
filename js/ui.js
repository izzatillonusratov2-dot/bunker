/*
 * BUNKER — UI. Builds each screen as HTML from the view the player receives.
 * No game logic here: the host decides, the UI shows.
 */
(function (root) {
  "use strict";
  const E = root.BUNKER_ENGINE;
  const I = root.BUNKER_I18N;
  const t = I.t;

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CAT_ORDER = E.CATS;
  // small stable tilt per card so paper never lines up perfectly
  function tilt(key) {
    let h = 0;
    for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
    return (((h >>> 0) % 13) - 6) / 10; // -0.6 .. 0.6
  }

  /* ---------- shared bits ---------- */
  function langSwitch() {
    return `<div class="lang" role="group" aria-label="${esc(t("language"))}">
      <button type="button" class="lang-btn" data-act="lang" data-v="en" aria-pressed="${I.lang === "en"}">EN</button>
      <span class="lang-sep" aria-hidden="true">|</span>
      <button type="button" class="lang-btn" data-act="lang" data-v="uz" aria-pressed="${I.lang === "uz"}">UZ</button>
    </div>`;
  }
  function soundToggle(app) {
    const m = root.BUNKER_SOUND.muted;
    return `<button type="button" class="tb-btn" data-act="mute" aria-pressed="${!m}">${esc(t("sound"))}<span class="tb-state">: ${esc(t(m ? "off" : "on"))}</span></button>`;
  }
  function stamp(word, cls) {
    return `<span class="stamp ${cls || ""}" aria-hidden="true"><span>${esc(word)}</span></span>`;
  }
  const nameOf = (v, id) => {
    const r = (v.meta ? v.meta.roster : v.roster).find((p) => p.id === id);
    if (r) return r.name;
    const p = v.players && v.players.find((x) => x.id === id);
    return p ? p.name : "?";
  };
  const rosterOf = (v, id) => (v.meta ? v.meta.roster : v.roster).find((p) => p.id === id) || {};

  /* ---------- cards ---------- */
  function redaction(seed) {
    const w = [78, 52, 66, 40, 84, 58];
    const s = Math.abs(Math.round(tilt(seed) * 10));
    return `<span class="redact" aria-hidden="true"><i style="width:${w[s % 6]}%"></i><i style="width:${w[(s + 2) % 6]}%"></i></span>`;
  }

  // One paper dossier card. o: {cat, card, own, capacity, anim, selectable, selected, size, key}
  function card(o) {
    const open = o.card !== null && o.card !== undefined;
    const revealed = open && (o.cat === "biology" ? o.card.rev : o.card.rev);
    const value = open ? I.value(o.cat, o.card, { capacity: o.capacity }) : "";
    const label = t("cat_" + o.cat);
    const key = o.key || o.cat;
    const showFront = open;
    const classes = ["card", "cat-" + o.cat, o.size || "", showFront ? "is-open" : "is-closed", o.anim ? "flip" : "",
      o.own && !revealed ? "is-mine-hidden" : "", o.selected ? "is-selected" : "", revealed ? "is-revealed" : ""].join(" ");
    const tag = o.selectable ? "button" : "div";
    const attrs = o.selectable ? `type="button" data-act="pickCard" data-cat="${o.cat}" aria-pressed="${!!o.selected}"` : "";
    const aria = open ? `${label}: ${value}${revealed ? "" : ", " + t("classified")}` : `${label}: ${t("classified")}`;
    return `<${tag} class="${classes}" ${attrs} style="--tilt:${tilt(key)}deg" aria-label="${esc(aria)}">
      <span class="card-inner">
        <span class="face front">
          <span class="card-cat">${esc(label)}</span>
          <span class="card-val">${esc(value)}</span>
          ${revealed ? stamp(t("revealed"), "stamp-revealed" + (o.anim ? " stamp-in" : "")) : ""}
          ${o.own && !revealed ? `<span class="card-note">${esc(t("classified"))}</span>` : ""}
        </span>
        <span class="face back">
          <span class="card-cat">${esc(label)}</span>
          ${redaction(key)}
          ${stamp(t("classified"), "stamp-classified")}
        </span>
      </span>
      ${o.selected ? `<span class="card-confirm" data-act="revealConfirm" data-cat="${o.cat}" role="button" tabindex="0">${esc(t("revealCard"))}</span>` : ""}
    </${tag}>`;
  }

  function actionCard(v, me, app) {
    if (!me.action) return `<div class="card card-action is-none" style="--tilt:${tilt("act-none")}deg"><span class="card-inner"><span class="face front"><span class="card-cat">${esc(t("cat_action"))}</span><span class="card-val small">${esc(t("noAction"))}</span></span></span></div>`;
    const a = I.action(me.action.id);
    const def = E.cardDef("action", me.action.id);
    const used = me.action.used;
    return `<button type="button" class="card card-action is-open ${used ? "is-used" : ""}" data-act="openAction" style="--tilt:${tilt("act")}deg" aria-label="${esc(t("cat_action") + ": " + a.name)}">
      <span class="card-inner"><span class="face front">
        <span class="card-cat">${esc(t("cat_action"))}</span>
        <span class="card-val">${esc(a.name)}</span>
        <span class="card-text">${esc(a.text)}</span>
        <span class="card-when">${esc(t("when_" + def.when))}</span>
        ${used ? stamp(t("cardUsed"), "stamp-used") : ""}
      </span></span>
    </button>`;
  }

  /* ---------- top bar ---------- */
  function phaseName(v) {
    return { briefing: t("briefingTitle"), event: t("phaseEvent"), reveal: t("phaseReveal"), discuss: t("phaseDiscuss"), vote: t("phaseVote"), defense: t("phaseDefense"), result: t("phaseResult"), revenge: t("phaseResult"), end: t("finalTitle") }[v.phase] || "";
  }
  function topbar(app) {
    const v = app.view;
    const inGame = v && v.phase !== "lobby";
    const left = inGame && v.phase !== "end" && v.phase !== "briefing"
      ? `<span class="tb-round">${esc(t("round", { r: v.round || 1, total: v.totalRounds }))}</span><span class="tb-phase">${esc(phaseName(v))}</span>`
      : `<span class="tb-title">${esc(t("title"))}</span><span class="tb-phase">${esc(v && v.phase === "lobby" ? t("lobbyTitle") : v && v.phase === "briefing" ? t("briefingTitle") : t("finalTitle"))}</span>`;
    const timer = inGame && v.phase !== "end" && v.phase !== "briefing" && v.settings.timers
      ? `<div class="tb-timer" data-timer role="timer" aria-live="off">--:--</div>` : `<div class="tb-timer is-empty"></div>`;
    return `<header class="topbar steel">
      <div class="tb-left">${left}</div>
      ${timer}
      <div class="tb-right">${inGame ? root.BUNKER_VOICE.buttons(v.phase === "end") + root.BUNKER_CHAT.button() : ""}${langSwitch()}${soundToggle(app)}<button type="button" class="tb-btn" data-act="leave">${esc(t("leave"))}</button></div>
    </header>`;
  }

  /* ---------- game table ---------- */
  function bunkerPanel(v, open) {
    const c = I.catastrophe(v.catastrophe);
    const ins = v.players.filter((p) => !p.out).length;
    const beds = Array.from({ length: v.capacity }, (_, i) => `<i class="${i < Math.min(ins, v.capacity) ? "" : ""}"></i>`).join("");
    return `<aside class="bunker steel ${open ? "is-open" : ""}" id="bunker" aria-labelledby="bunker-h">
      <h2 id="bunker-h">${esc(t("bunkerTitle"))}</h2>
      <div class="cata">
        <p class="cata-title">${esc(c.title)}</p>
        <p class="cata-text">${esc(c.text)}</p>
      </div>
      <div class="bunker-stats">
        <div class="beds" aria-label="${esc(t("beds", { n: v.capacity }))}"><span class="beds-row" aria-hidden="true">${beds}</span><span class="beds-text">${esc(t("beds", { n: v.capacity }))}</span></div>
        <p>${esc(t("stay", { n: v.years }))}</p>
        <p>${esc(t("applicantsLeft", { n: ins, b: v.capacity }))}</p>
      </div>
      <ol class="features">
        ${v.features.map((f, i) => f
          ? `<li class="feature is-open ${f.gone ? "is-gone" : ""} ${v._anim && v._anim.has("f:" + f.id) ? "feature-in" : ""}">${esc(I.card("feature", f.id, { capacity: v.capacity }))}${f.gone ? ` <b>${esc(t("roomLost"))}</b>` : ""}</li>`
          : `<li class="feature">${esc(t("featureHidden"))}</li>`).join("")}
      </ol>
    </aside>`;
  }

  function logPanel(v) {
    const items = v.log.slice(-12).reverse();
    const line = (e) => {
      const n = (id) => esc(nameOf(v, id));
      switch (e.t) {
        case "reveal": {
          const p = v.players.find((x) => x.id === e.pid);
          const c = p && p.cards[e.cat];
          return esc(t("logReveal", { name: nameOf(v, e.pid), cat: t("cat_" + e.cat), value: c ? I.value(e.cat, c, { capacity: v.capacity }) : t("classified") }));
        }
        case "feature": return esc(t("featureFound", { feature: I.card("feature", e.id, { capacity: v.capacity }) }));
        case "event": { const w = root.BUNKER_LOOK.eventWords(v, e); return esc(`${w.title}. ${w.line}`); }
        case "cardPlayed": return esc(t("cardPlayed", { name: nameOf(v, e.pid), card: I.action(e.card).name }));
        case "excluded": return esc(e.how === "kicked" ? t("logKicked", { name: nameOf(v, e.pid) }) : t("excludedLine", { name: nameOf(v, e.pid) }));
        case "tie": return esc(t("tie", { names: I.names(e.ids.map((id) => nameOf(v, id))) }));
        case "tieAgain": return esc(t("tieAgain"));
        case "revenge": return esc(t("revengeLine", { name: nameOf(v, e.pid), target: nameOf(v, e.target) }));
        default: return "";
      }
    };
    const rows = items.map((e) => ({ e, html: line(e) })).filter((x) => x.html);
    return `<section class="log steel" aria-labelledby="log-h">
      <h2 id="log-h">${esc(t("tabLog"))}</h2>
      <ol class="log-list">${rows.map((x, i) => `<li class="${i === 0 ? "is-new" : ""}">${x.html}</li>`).join("")}</ol>
    </section>`;
  }

  function badgesFor(v, p) {
    const r = rosterOf(v, p.id);
    const b = [];
    if (p.id === v.meta.hostId) b.push(t("hostBadge"));
    if (r.bot) b.push(t("botBadge"));
    if (r.hushed) b.push(t("hushedBadge"));
    if (!p.out && v.offline.includes(p.id)) b.push(t("offlineBadge"));
    if (!p.out && v.effects.immune.includes(p.id)) b.push(t("immuneBadge"));
    if (!p.out && v.effects.muted.includes(p.id)) b.push(t("mutedBadge"));
    if (!p.out && v.effects.double.includes(p.id)) b.push(t("doubleBadge"));
    if (v.phase === "vote" && v.vote && v.vote.voted.includes(p.id)) b.push(t("voted"));
    return b.map((x) => `<span class="badge">${esc(x)}</span>`).join("");
  }

  // Useful / Liability stamps on each revealed card, with counts. Only players still inside can stamp.
  function reactions(v, p, known) {
    const me = v.players.find((x) => x.id === v.you);
    const can = me && !me.out && p.id !== v.you && v.phase !== "briefing" && v.phase !== "end";
    const rows = known.map((c) => {
      const tl = (v.reactionTally || {})[p.id + ":" + c] || { useful: [], liability: [] };
      if (!can && !tl.useful.length && !tl.liability.length) return "";
      const btn = (kind, label) => {
        const who = tl[kind], mine = who.includes(v.you);
        const aria = t("reactAria", { kind: label, cat: t("cat_" + c), name: p.name, n: who.length });
        const names = who.map((id) => nameOf(v, id)).join(", ");
        return can
          ? `<button type="button" class="btn btn-small react-btn ${mine ? "btn-stamp is-mine" : "btn-ink"}" data-act="react" data-id="${esc(p.id)}" data-cat="${c}" data-kind="${kind}" aria-pressed="${mine}" aria-label="${esc(aria)}" title="${esc(names)}">${esc(label)} ${who.length}</button>`
          : `<span class="react-count" title="${esc(names)}">${esc(label)} ${who.length}</span>`;
      };
      return `<li class="react-row"><span class="prow-last-cat">${esc(t("cat_" + c))}:</span> ${esc(I.value(c, p.cards[c], { capacity: v.capacity }))}
        <span class="react-btns">${btn("useful", t("reactUseful"))}${btn("liability", t("reactLiability"))}</span></li>`;
    }).filter(Boolean);
    return rows.length ? `<ul class="prow-react" aria-label="${esc(t("reactTitle"))}">${rows.join("")}</ul>` : "";
  }

  function playerRow(app, p, opts) {
    const v = app.view;
    const expanded = opts.expanded;
    const openCount = CAT_ORDER.filter((c) => p.cards[c] && p.cards[c].rev).length;
    const isTurn = v.phase === "reveal" && v.turn && v.turn.pid === p.id;
    const isDef = v.phase === "defense" && v.defense && v.defense.queue[v.defense.idx] === p.id;
    const canVote = opts.canVote && v.vote.candidates.includes(p.id) && p.id !== v.you;
    const myVote = v.vote && v.vote.mine === p.id;
    const known = CAT_ORDER.filter((c) => p.cards[c] && p.cards[c].rev);
    const peeks = (v.peeks || []).filter((x) => x.target === p.id);
    const said = root.BUNKER_SAY.current();
    const mini = CAT_ORDER.map((c) => card({ cat: c, card: p.cards[c], capacity: v.capacity, size: "mini", key: p.id + c, anim: app.anim.has("c:" + p.id + ":" + c) })).join("");
    const extras = (p.extra || []).filter(Boolean);
    const act = p.action && !p.action.hidden ? p.action : null;
    return `<article data-pid="${esc(p.id)}" class="prow ${p.out ? "is-out" : ""} ${isTurn || isDef ? "is-turn" : ""} ${expanded ? "is-expanded" : ""} ${myVote ? "is-voted" : ""} ${app.anim.has("x:" + p.id) ? "just-out" : ""}" style="--tilt:${tilt("row" + p.id) / 2}deg">
      <button type="button" class="prow-head" data-act="toggleRow" data-id="${esc(p.id)}" aria-expanded="${expanded}">
        <span class="prow-name">${esc(p.name)}</span>
        ${v.phase === "vote" && v.vote && v.vote.counts && p.id in v.vote.counts ? `<span class="votes-n">${v.vote.counts[p.id]}</span>` : ""}
        <span class="badges">${badgesFor(v, p)}</span>
        <span class="prow-count">${esc(t("cardsOpen", { n: openCount }))}</span>
      </button>
      ${said && said.pid === p.id ? `<p class="said-line" aria-live="polite">${said.out ? `<b>${esc(t("chatOutside"))}</b> ` : ""}${esc(said.text)}</p>` : ""}
      ${!expanded && known.length ? `<ul class="prow-known">${known.map((c) => `<li><span class="prow-last-cat">${esc(t("cat_" + c))}:</span> ${esc(I.value(c, p.cards[c], { capacity: v.capacity }))}</li>`).join("")}</ul>` : ""}
      ${expanded ? `<div class="prow-cards">${mini}</div>` : ""}
      ${expanded ? reactions(v, p, known) : ""}
      ${expanded && extras.length ? `<p class="prow-extra"><span class="prow-last-cat">${esc(t("alsoCarrying"))}:</span> ${extras.map((x) => esc(I.card("baggage", x.id))).join(", ")}</p>` : ""}
      ${expanded && act ? `<p class="prow-extra"><span class="prow-last-cat">${esc(t("cat_action"))}:</span> ${esc(I.action(act.id).name)}${act.used ? " (" + esc(t("cardUsed")) + ")" : ""}</p>` : ""}
      ${peeks.map((x) => `<p class="prow-peek"><span class="prow-last-cat">${esc(t("peekTitle"))}:</span> ${esc(t("cat_" + x.cat))}, ${esc(I.value(x.cat, x.card, { capacity: v.capacity }))}</p>`).join("")}
      ${expanded && root.BUNKER_LOOK.mayHush(v, p.id) ? `<p class="prow-hush"><button type="button" class="btn btn-small" data-act="hush" data-id="${esc(p.id)}" data-on="${!rosterOf(v, p.id).hushed}">${esc(t(rosterOf(v, p.id).hushed ? "unhush" : "hush"))}</button></p>` : ""}
      ${canVote ? `<div class="prow-vote"><button type="button" class="btn ${myVote ? "btn-stamp" : "btn-ink"}" data-act="vote" data-id="${esc(p.id)}" aria-pressed="${myVote}">${esc(myVote ? t("yourVoteFor", { name: p.name }) : t("castVote"))}</button></div>` : ""}
      ${p.out ? stamp(t("stampRejected"), "stamp-row" + (app.anim.has("x:" + p.id) ? " stamp-in" : "")) : ""}
    </article>`;
  }

  // The one obvious button for the host when timers are off.
  function hostNextButton(v) {
    if (!root.BUNKER_HUD.hostStep(v)) return "";
    return `<div class="host-ctl" role="group" aria-label="${esc(t("hostBadge"))}">
        <button type="button" class="btn btn-primary" data-act="hostNext" data-intent="${esc(v.hostNext.intent)}">${esc(root.BUNKER_HUD.hostLabel(v))}</button>
      </div>`;
  }

  function statusPanel(app) {
    const v = app.view;
    const me = v.players.find((p) => p.id === v.you);
    const isHost = v.you === v.meta.hostId;
    const out = me && me.out;
    let main = "", sub = "", btn = "";
    const left = (v.sched[v.round - 1] || 0) - v.done;
    if (v.phase === "reveal" && v.turn) {
      if (v.turn.pid === v.you && v.turn.count < v.turn.required) {
        main = t(v.turn.needProf ? "turnProfession" : "turnCard");
        sub = root.BUNKER_HUD.turnLeft(v);
      } else if (v.turn.pid === v.you) {
        main = t("turnTalk");
        btn = `<button type="button" class="btn btn-primary" data-act="done">${esc(t("doneTalking"))}</button>`;
      } else {
        main = t("theirTurn", { name: nameOf(v, v.turn.pid) });
        sub = v.round === 1 ? t("round1Rule") : "";
      }
    } else if (v.phase === "discuss") {
      main = t("discussHint");
      sub = left > 0 ? t("votesThisRound", { n: left }) : t("noVoteRound");
    } else if (v.phase === "vote") {
      main = t("voteTitle");
      const voters = v.players.filter((p) => !p.out && !v.effects.muted.includes(p.id) && !v.offline.includes(p.id)).length;
      sub = t("votesCount", { n: v.vote.voted.length, total: voters });
      if (!out && me && v.effects.muted.includes(me.id)) sub = t("mutedYou");
      else if (!out && v.vote.mine) sub = t("voteCast") + " " + sub;
      else if (!out) sub = t("voteHint") + " " + sub;
    } else if (v.phase === "defense" && v.defense) {
      const sp = v.defense.queue[v.defense.idx];
      main = sp === v.you ? t("defenseYou") : t("defenseSpeaking", { name: nameOf(v, sp) });
      sub = t("tie", { names: I.names(v.defense.queue.map((id) => nameOf(v, id))) });
      if (sp === v.you) btn = `<button type="button" class="btn btn-primary" data-act="done">${esc(t("doneTalking"))}</button>`;
    } else if (v.phase === "result" && v.result) {
      main = t("excludedLine", { name: nameOf(v, v.result.target) });
      sub = t("resultWindow");
    } else if (v.phase === "revenge" && v.revenge) {
      main = v.revenge.pid === v.you ? t("revengeChoose") : t("revengeWaiting", { name: nameOf(v, v.revenge.pid) });
    }
    if (v.paused) sub = t("paused");
    const timed = v.settings.timers;
    const hostCtl = isHost && v.phase !== "end" ? (timed ? `<div class="host-ctl" role="group" aria-label="${esc(t("hostBadge"))}">
        ${root.BUNKER_HUD.canSkip(v) ? `<button type="button" class="btn btn-small" data-act="hostSkip">${esc(t("skip"))}</button>` : ""}
        <button type="button" class="btn btn-small" data-act="hostAdd">${esc(t("addTime"))}</button>
        <button type="button" class="btn btn-small" data-act="${v.paused ? "hostResume" : "hostPause"}">${esc(t(v.paused ? "resume" : "pause"))}</button>
      </div>` : hostNextButton(v)) : "";
    return `<section class="status steel ${v.paused ? "is-paused" : ""}" aria-live="polite">
      ${out ? `<p class="status-out">${esc(t("spectatorTitle"))}. ${esc(t("spectatorHint"))}</p>` : ""}
      <p class="status-main">${esc(main)}</p>
      ${root.BUNKER_HUD.voteLines(v)}
      ${sub ? `<p class="status-sub">${esc(sub)}</p>` : ""}
      <div class="status-actions">${btn}
        <button type="button" class="btn btn-small drawer-btn" data-act="drawer" aria-controls="bunker" aria-expanded="${!!app.ui.drawer}">${esc(t(app.ui.drawer ? "closeDrawer" : "openDrawer"))}</button>
      </div>
      ${isHost ? root.BUNKER_HUD.hostNote(v) : ""}${hostCtl}
    </section>`;
  }

  function dossier(app) {
    const v = app.view;
    const me = v.players.find((p) => p.id === v.you);
    if (!me) return "";
    const myTurn = v.phase === "reveal" && v.turn && v.turn.pid === v.you && v.turn.count < v.turn.required && !v.paused;
    const cards = CAT_ORDER.map((c) => {
      const hidden = !me.cards[c].rev;
      const selectable = myTurn && hidden && (!v.turn.needProf || c === "profession");
      return card({ cat: c, card: me.cards[c], own: true, capacity: v.capacity, key: "me" + c, anim: app.anim.has("c:" + me.id + ":" + c), selectable, selected: selectable && app.ui.selected === c });
    }).join("");
    const extras = me.extra.filter(Boolean).map((x, i) => card({ cat: "baggage", card: x, own: true, key: "ex" + i, capacity: v.capacity })).join("");
    return `<section class="dossier ${me.out ? "is-out" : ""} ${myTurn ? "is-turn" : ""}" aria-labelledby="dossier-h">
      <div class="dossier-head">
        <h2 id="dossier-h">${esc(t("yourCards"))}</h2>
        <span class="dossier-name">${esc(me.name)}</span>
      </div>
      ${myTurn ? `<p class="dossier-hint">${esc(v.turn.needProf ? t("round1Rule") : t("tapToReveal"))}</p>` : ""}
      <div class="dossier-cards" data-scroll="dossier">${cards}${actionCard(v, me, app)}${extras}</div>
      ${me.out ? stamp(t("stampRejected"), "stamp-dossier") : ""}
    </section>`;
  }

  function table(app) {
    const v = app.view;
    const others = v.players.filter((p) => p.id !== v.you);
    const ins = others.filter((p) => !p.out);
    const outs = v.players.filter((p) => p.out);
    const me = v.players.find((p) => p.id === v.you);
    const canVote = v.phase === "vote" && me && !me.out && !v.effects.muted.includes(me.id) && !v.paused;
    const exp = (p) => app.ui.expanded.has(p.id) !== (app.wide && !app.in3d); // wide flat screens expand by default; tap toggles
    return `<section class="table" aria-labelledby="table-h">
      <h2 id="table-h" class="table-h">${esc(t("insideNow"))}</h2>
      <div class="prows">${ins.map((p) => playerRow(app, p, { expanded: exp(p), canVote })).join("")}</div>
      ${outs.length ? `<h2 class="table-h table-h-out">${esc(t("outsideNow"))}</h2><div class="prows prows-out">${outs.filter((p) => p.id !== v.you).map((p) => playerRow(app, p, { expanded: app.ui.expanded.has(p.id) })).join("")}</div>` : ""}
    </section>`;
  }

  /* ---------- overlays ---------- */
  function resultOverlay(app) {
    const v = app.view;
    if (v.phase !== "result" || !v.result) return "";
    const p = v.players.find((x) => x.id === v.result.target);
    const me = v.players.find((x) => x.id === v.you);
    const canRevote = me && !me.out && me.action && !me.action.used && me.action.id === "revote" && !v.paused;
    const tl = Object.keys(v.result.tally || {}).map((id) => ({ id, n: v.result.tally[id] })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
    const lines = ["profession", "biology", "health"].map((c) => p.cards[c] ? `<p class="rp-line"><span>${esc(t("cat_" + c))}:</span> ${esc(I.value(c, p.cards[c]))}</p>` : "").join("");
    return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="verdict-h">
      <div class="overlay-inner result">
        <p class="overlay-kicker">${esc(t("phaseResult"))}</p>
        <div class="result-paper paper" style="--tilt:-1.2deg">
          <p class="rp-cat">${esc(t("dossierOf", { name: p.name }))}</p>
          <h2 id="verdict-h" class="rp-name">${esc(p.name)}</h2>
          ${lines}
          ${stamp(t("stampRejected"), "stamp-xl" + (app.anim.has("verdict") ? " stamp-slam" : ""))}
        </div>
        <p class="result-line">${esc(t("excludedLine", { name: p.name }))}</p>
        <p class="result-sub">${esc(t(v.you === v.meta.hostId && !v.settings.timers && !v.hostNext ? "waitCards" : "resultWindow"))}${v.settings.timers ? ` <span data-timer class="inline-timer"></span>` : ""}</p>
        ${tl.length ? `<div class="tally"><p class="tally-h">${esc(t("tallyTitle"))}</p><ul>${tl.map((x) => `<li><span>${esc(nameOf(v, x.id))}</span><span class="tally-n">${esc(t("votesN", { n: x.n }))}</span></li>`).join("")}</ul></div>` : ""}
        ${canRevote ? `<button type="button" class="btn btn-primary" data-act="playNow">${esc(t("playCard"))}: ${esc(I.action("revote").name)}</button>` : ""}
        ${v.you === v.meta.hostId ? (v.settings.timers ? `<div class="host-ctl overlay-ctl" role="group" aria-label="${esc(t("hostBadge"))}">
          <button type="button" class="btn btn-small" data-act="hostSkip">${esc(t("skip"))}</button>
          <button type="button" class="btn btn-small" data-act="${v.paused ? "hostResume" : "hostPause"}">${esc(t(v.paused ? "resume" : "pause"))}</button>
        </div>` : hostNextButton(v).replace('class="host-ctl"', 'class="host-ctl overlay-ctl"')) : ""}
      </div>
    </div>`;
  }

  // An event covers the flat screen: the card, then whatever you can do about it.
  function eventOverlay(app) {
    const v = app.view;
    if (v.phase !== "event" || !v.event) return "";
    const H = root.BUNKER_HUD, me = v.players.find((p) => p.id === v.you), want = H.eventWants(v), isHost = v.you === v.meta.hostId, p = H.eventPlate(v), timed = v.settings.timers;
    const choice = (act, key, id, label) => `<button type="button" class="btn btn-wide" data-act="${act}" data-${key}="${esc(id)}">${esc(label)}</button>`;
    let list = "", text = p.text;
    if (want === "card") list = CAT_ORDER.filter((c) => !me.cards[c].rev).map((c) => choice("reveal", "cat", c, `${t("cat_" + c)}: ${I.value(c, me.cards[c], { capacity: v.capacity })}`)).join("");
    if (want === "person") { text = t("eventChooseWho"); list = v.event.cands.filter((id) => !v.players.find((x) => x.id === id).out).map((id) => choice("eventPick", "id", id, nameOf(v, id))).join(""); }
    if (want === "help") list = E.helpCats(me, E.cardDef("event", v.event.id).tag).slice(0, 3).map((c) => choice("eventHelp", "cat", c, I.value(c, me.cards[c], { capacity: v.capacity }))).join("");
    return `<div class="overlay is-event" data-scroll="event" role="dialog" aria-modal="true" aria-labelledby="ev-h">
      <div class="overlay-inner">${root.BUNKER_LOOK.eventCard(app, true)}
        ${text ? `<p class="status-main">${esc(text)}</p>` : ""}${timed ? `<p class="result-sub"><span data-timer class="inline-timer"></span></p>` : ""}
        ${list ? `<div class="choice-list ${want === "person" ? "choice-grid" : ""}">${list}</div>` : ""}
        ${isHost ? H.hostNote(v) + (timed ? `<div class="host-ctl overlay-ctl" role="group" aria-label="${esc(t("hostBadge"))}">${H.canSkip(v) ? `<button type="button" class="btn btn-small" data-act="hostSkip">${esc(t("skip"))}</button>` : ""}<button type="button" class="btn btn-small" data-act="${v.paused ? "hostResume" : "hostPause"}">${esc(t(v.paused ? "resume" : "pause"))}</button></div>` : hostNextButton(v).replace('class="host-ctl"', 'class="host-ctl overlay-ctl"')) : ""}
      </div></div>`;
  }

  function revengeOverlay(app) {
    const v = app.view;
    if (v.phase !== "revenge" || !v.revenge || v.revenge.pid !== v.you) return "";
    const opts = v.players.filter((p) => !p.out);
    return `<div class="overlay" role="dialog" aria-modal="true" aria-labelledby="rev-h">
      <div class="overlay-inner sheet steel">
        <h2 id="rev-h" class="sheet-title">${esc(t("revengeChoose"))}</h2>
        <p class="sheet-sub">${esc(I.action("revenge").text)}</p>
        <div class="choice-list">${opts.map((p) => `<button type="button" class="btn btn-wide" data-act="revengePick" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>
      </div>
    </div>`;
  }

  // May you play your special card at this moment?
  function canPlay(v) {
    const me = v.players.find((p) => p.id === v.you);
    if (!me || me.out || !me.action || me.action.used || v.paused || !v.settings.actions) return false;
    const when = E.cardDef("action", me.action.id).when, fx = E.cardDef("action", me.action.id).fx.type;
    if ((fx === "immunity" && v.effects.immune.includes(v.you)) || (fx === "doubleVote" && v.effects.double.includes(v.you))) return false; // an event gave you the same: keep it
    return (when === "anytime" && (v.phase === "reveal" || v.phase === "discuss")) ||
      (when === "beforeVote" && v.phase === "discuss" && (v.sched[v.round - 1] - v.done) > 0) ||
      (when === "afterVote" && v.phase === "result");
  }

  // Action card sheet: show card, then choose target / category, then play.
  function actionSheet(app) {
    const v = app.view;
    const sh = app.ui.sheet;
    if (!sh) return "";
    const me = v.players.find((p) => p.id === v.you);
    if (!me || !me.action) return "";
    const a = I.action(me.action.id);
    const def = E.cardDef("action", me.action.id);
    const playable = canPlay(v);
    let body = "";
    if (me.action.used) body = `<p class="sheet-note">${esc(t("cardUsed"))}</p>`;
    else if (!playable) body = `<p class="sheet-note">${esc(t("notNow"))}</p>`;
    else if (def.target === "player" && !sh.target) {
      const pool = v.players.filter((p) => !p.out && (def.fx.type === "cure" || p.id !== v.you));
      body = `<p class="sheet-step">${esc(t("chooseTarget"))}</p><div class="choice-list">${pool.map((p) => `<button type="button" class="btn btn-ink btn-wide" data-act="sheetTarget" data-id="${esc(p.id)}">${esc(p.name)}</button>`).join("")}</div>`;
    } else if ((def.fx.type === "expose" || def.fx.type === "peek") && !sh.cat) {
      const tp = v.players.find((p) => p.id === sh.target);
      const hidden = CAT_ORDER.filter((c) => tp.cards[c] === null || (tp.cards[c] && !tp.cards[c].rev));
      body = `<p class="sheet-step">${esc(t("chooseCategory"))}: ${esc(tp.name)}</p>
        <div class="choice-list choice-grid">${hidden.map((c) => `<button type="button" class="btn btn-ink" data-act="sheetCat" data-cat="${c}">${esc(t("cat_" + c))}</button>`).join("") || `<p class="sheet-note">${esc(t("notNow"))}</p>`}</div>`;
    } else {
      const tgt = sh.target ? nameOf(v, sh.target) : "";
      body = `${tgt ? `<p class="sheet-step">${esc(tgt)}${sh.cat ? ", " + esc(t("cat_" + sh.cat)) : ""}</p>` : ""}
        <button type="button" class="btn btn-primary btn-wide" data-act="sheetPlay">${esc(t("playCard"))}</button>`;
    }
    return `<div class="overlay overlay-soft" role="dialog" aria-modal="true" aria-labelledby="sheet-h" data-act-bg="closeSheet">
      <div class="overlay-inner sheet order paper" style="--tilt:0.5deg">
        <p class="card-cat">${esc(t("cat_action"))}</p>
        <h2 id="sheet-h" class="sheet-title">${esc(a.name)}</h2>
        <p class="sheet-text">${esc(a.text)}</p>
        <p class="sheet-when">${esc(t("when_" + def.when))}</p>
        ${body}
        <button type="button" class="btn-text" data-act="closeSheet">${esc(t(playable && !me.action.used ? "cancel" : "close"))}</button>
      </div>
    </div>`;
  }

  // The 3D table fills the screen: everything on it comes from hud.js and look.js.
  function game3d(app) {
    return root.BUNKER_HUD.render(app, { phaseName });
  }

  function game(app) {
    if (app.in3d) return game3d(app);
    const v = app.view;
    return `${topbar(app)}<main class="game" id="main">
      <div class="col col-left">${bunkerPanel(Object.assign({}, v, { _anim: app.anim }), app.ui.drawer)}${logPanel(v)}</div>
      <div class="col col-mid">${statusPanel(app)}${table(app)}</div>
      <div class="col col-right">${dossier(app)}${v.you === v.meta.hostId ? `<p class="host-warning host-foot">${esc(t("hostWarning"))}</p>` : ""}</div>
    </main>${eventOverlay(app)}${resultOverlay(app)}${revengeOverlay(app)}${actionSheet(app)}`;
  }

  /* ---------- ending ---------- */
  /** max: at most so many cards in one line, the rest is only counted. */
  function breakdownLines(v, e, max) {
    const item = (r) => t("bdItem", { card: r.cat === "feature" ? I.card("feature", r.id, { capacity: v.capacity }) : I.card(r.cat, r.id), name: r.pid ? nameOf(v, r.pid) : t("bunkerWord") });
    const list = (arr) => {
      const seen = {};
      const all = arr.map(item).filter((x) => (seen[x] ? false : (seen[x] = 1)));
      return max && all.length > max + 1 ? all.slice(0, max).join("; ") + "; " + t("bdMore", { n: all.length - max }) : all.join("; ");
    };
    const out = [];
    e.breakdown.forEach((b) => {
      if (b.kind === "need") out.push({ kind: b.kind, ok: b.ok, text: b.ok ? t("bdCovered", { need: t("need_" + b.need), list: list(b.src) }) : t("bdNobody", { need: t("need_" + b.need) }) });
      if (b.kind === "morale") {
        out.push({ kind: b.kind, ok: b.up.length > 0, text: b.up.length ? t("bdMorale", { list: list(b.up) }) : t("bdMoraleNone") });
        if (b.down.length) out.push({ kind: b.kind, ok: false, text: t("bdMoraleDown", { list: list(b.down) }) });
      }
      if (b.kind === "burden" && b.src.length) out.push({ kind: b.kind, ok: false, text: t("bdBurden", { list: list(b.src) }) });
      if (b.kind === "trouble" && b.src.length) out.push({ kind: b.kind, ok: false, text: t("bdTrouble", { list: list(b.src) }) });
      if (b.kind === "flaws" && b.src.length) out.push({ kind: b.kind, ok: false, text: t("bdFlaws", { list: list(b.src) }) });
      if (b.kind === "future") out.push({ kind: b.kind, ok: b.ok, text: b.ok ? t("bdFuture") : t("bdNoFuture") });
    });
    return out;
  }

  function ending(app) {
    const v = app.view;
    const e = v.ending;
    const isHost = v.you === v.meta.hostId;
    const st = root.BUNKER_FINALE.story(v), cat = st.cat, ins = st.ins, epi = st.text, outsideLines = st.outside.map((o) => o.text), nf = E.DECK.epilogue.noFuture;
    const lines = breakdownLines(v, e);
    const outs = v.players.filter((p) => p.out);
    return `${topbar(app)}<main class="ending" id="main">
      <header class="end-head steel">
        <h1 class="end-title">${esc(t("finalTitle"))}</h1>
        <p class="end-sub">${esc(t("finalLine", { years: v.years, count: ins.length }))}</p>
      </header>
      <section class="verdict paper" style="--tilt:-0.4deg" aria-labelledby="verdict-title">
        <h2 id="verdict-title" class="verdict-h">${esc(t("verdict"))}</h2>
        <p class="verdict-cata">${esc(cat.title)}</p>
        ${stamp(t("tier_" + e.tier), "stamp-tier tier-" + e.tier + (app.anim.has("end") ? " stamp-slam" : ""))}
        <p class="epi">${esc(epi)}</p>
        ${e.noFuture ? `<p class="epi epi-dim">${esc(nf[I.lang] || nf.en)}</p>` : ""}
        ${e.joke ? `<p class="epi epi-dim">${esc(t("lockedDoorJoke", { name: nameOf(v, e.joke) }))}</p>` : ""}
      </section>
      <section class="breakdown paper" style="--tilt:0.5deg" aria-labelledby="bd-h">
        <h2 id="bd-h">${esc(t("bdTitle"))}</h2>
        <ul class="bd-list">${lines.map((l) => `<li class="${l.ok ? "is-ok" : "is-bad"}"><span class="bd-mark" aria-hidden="true">${l.ok ? "+" : "−"}</span>${esc(l.text)}</li>`).join("")}</ul>
        <p class="bd-score">${esc(t("bdScore", { n: e.score }))}</p>
      </section>
      <section class="ledger steel">
        <div class="ledger-col"><h2>${esc(t("inside"))}</h2><ul>${ins.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></div>
        <div class="ledger-col"><h2>${esc(t("outside"))}</h2>
          ${outs.length ? `<p class="ledger-sub">${esc(t("outsideLines"))}</p><ul class="ledger-out">${outsideLines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : ""}
        </div>
      </section>
      <section class="full" aria-labelledby="full-h">
        <h2 id="full-h" class="table-h">${esc(t("peepCards"))}</h2>
        <div class="prows">${v.players.map((p) => playerRow(app, p, { expanded: app.ui.expanded.has(p.id) !== app.wide })).join("")}</div>
      </section>
      <div class="end-actions">
        ${isHost ? `<button type="button" class="btn btn-primary btn-big" data-act="playAgain">${esc(t("playAgain"))}</button>` : `<p class="waiting">${esc(t("waitingForHost"))}</p>`}
        <button type="button" class="btn" data-act="leave">${esc(t("leave"))}</button>
      </div>
    </main>`;
  }

  function render(app) {
    if (app.door) return root.BUNKER_DOOR.render(app);
    return app.view.phase === "end" && !app.in3d ? ending(app) : game(app);
  }

  root.BUNKER_UI = { render, esc, nameOf, canPlay, breakdownLines };
})(window);

/*
 * BUNKER — looking at things in the 3D room: another person's cards, one card up close with its two stamps,
 * everybody's cards on the table, the card about the catastrophe ("the last news"), the plan of the bunker.
 * Only builds HTML from the view, main.js acts on data-act. Used by hud.js.
 *
 *   ui.see  = player id          their cards lie in front of them
 *   ui.look = { id, cat }        one card up close
 *   ui.tab  = table | news | bunker      ui.cat: the category on the cloth (phone)
 *
 * Secrets: a hidden card is null in the view, so nothing here can say more than "not revealed".
 * Only cards you looked at with a special card show a face early. Whoever is out sees what everybody sees.
 */
(function (root) {
  "use strict";
  const E = root.BUNKER_ENGINE, I = root.BUNKER_I18N, PIC = root.BUNKER_PICTOGRAMS, t = I.t;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
  const svg = (b, box) => `<svg viewBox="0 0 ${box || "28 28"}" aria-hidden="true" focusable="false">${b}</svg>`;
  const meOf = (v) => v.players.find((p) => p.id === v.you);
  const byId = (v, id) => v.players.find((p) => p.id === id);
  const nameOf = (v, id) => { const r = v.meta.roster.find((x) => x.id === id), p = byId(v, id); return r ? r.name : p ? p.name : "?"; };
  const ARROW = { prev: svg(`<path ${S} d="M17.5 5.5 9 14l8.5 8.5"/>`), next: svg(`<path ${S} d="M10.5 5.5 19 14l-8.5 8.5"/>`) };

  /* ---------- stamps ---------- */
  const KINDS = [["useful", "u", "+"], ["liability", "l", "−"]];
  const tallyOf = (v, id, cat) => (v.reactionTally || {})[id + ":" + cat] || { useful: [], liability: [] };
  /** Small wax-red and green marks with the number of stamps. */
  function seals(v, id, cat) {
    const tl = tallyOf(v, id, cat), s = KINDS.filter(([k]) => tl[k].length).map(([k, c, sign]) => `<i class="seal seal-${c}">${sign}${tl[k].length}</i>`).join("");
    return s ? `<span class="seals" aria-hidden="true">${s}</span>` : "";
  }
  const stampWords = (v, id, cat) => { const tl = tallyOf(v, id, cat); return KINDS.filter(([k]) => tl[k].length).map(([k]) => `${t(k === "useful" ? "reactUseful" : "reactLiability")} ${tl[k].length}`).join(", "); };
  const canStamp = (v, id, cat) => { const me = meOf(v), p = byId(v, id); return !!(me && !me.out && p && id !== v.you && E.CATS.includes(cat) && p.cards[cat] && p.cards[cat].rev && v.phase !== "briefing" && v.phase !== "end"); };

  /* ---------- what somebody has in front of them, in the same order as your own hand ---------- */
  function cardsOf(v, p) {
    const cap = { capacity: v.capacity }, mine = p.id === v.you;
    const one = (key, cat, c) => {
      const peek = !mine && !(c && c.rev) && !c && (v.peeks || []).filter((x) => x.target === p.id && x.cat === key).pop();
      const open = !!(c && c.rev), shown = open || !!peek;       // your own hidden cards lie face down here too: this is what the others see
      return { key, cat, label: t("cat_" + cat), open, shown, peek: !!peek, value: shown ? I.value(cat, open || !peek ? c : peek.card, cap) : "" };
    };
    const list = E.CATS.map((c) => one(c, c, p.cards[c]));
    (p.extra || []).forEach((x, i) => { if (x && x.rev) list.push(one("extra" + i, "baggage", x)); });
    if (p.action && !p.action.hidden && p.action.id && (p.action.used || p.action.rev || p.out) && !mine) list.push({ key: "action", cat: "action", label: t("cat_action"), open: true, shown: true, used: !!p.action.used, value: I.action(p.action.id).name });
    return list;
  }

  // o: { x: one of cardsOf, id, head, act, i, cls }. The part in brackets may go when there is no room; the big card has it all.
  function small(v, o) {
    const x = o.x, head = o.head || x.label, m = /^(.*?)\s*(\(.+\))$/.exec(x.value) || [0, x.value, ""];
    const who = nameOf(v, o.id), aria = `${who}. ${x.label}: ${x.shown ? x.value : t("notOpen")}. ${stampWords(v, o.id, x.key)}`;
    const marks = x.open && !o.plain ? seals(v, o.id, x.key) : "";
    const cls = `sc ${marks ? "has-seals" : ""} bk-card--${x.cat} ${x.shown ? "" : "is-back"} ${x.shown && !x.open ? "is-secret" : ""} ${o.cls || ""}`;
    const inner = `<span class="sc-in"><span class="sc-top">${PIC[x.cat]}<b>${esc(head)}</b></span>${x.shown
      ? `<span class="sc-body"><span class="sc-pic"></span><span class="sc-txt" data-sfit="${esc(x.value)}"><span>${esc(m[1])}${m[2] ? `<small> ${esc(m[2])}</small>` : ""}</span></span></span>`
      : `<span class="sc-wheel">${PIC.wheel}</span>`}</span>${marks}${o.more || ""}`;
    return x.shown && !o.still
      ? `<button type="button" class="${cls}" data-k="sc-${o.id}-${x.key}" data-act="look" data-id="${esc(o.id)}" data-cat="${x.key}" style="--i:${o.i}" aria-label="${esc(aria)}">${inner}</button>`
      : `<div class="${cls}" data-k="sc-${o.id}-${x.key}" style="--i:${o.i}" role="img" aria-label="${esc(aria)}">${inner}</div>`;
  }

  /** The host may mute every real person who is still in the room. */
  const mayHush = (v, id) => { const host = (v.meta || v).hostId, r = ((v.meta && v.meta.roster) || v.roster).find((x) => x.id === id); return v.you === host && !!r && id !== host && !r.bot && !r.kicked; };
  /** Putting somebody out of the room for good, during a game. A bot that is out already bothers nobody. */
  const mayKick = (v, id) => { const r = v.meta.roster.find((x) => x.id === id), p = byId(v, id); return v.you === v.meta.hostId && !!r && id !== v.meta.hostId && !r.kicked && v.phase !== "end" && !(r.bot && p.out); };
  /** What only the host can do with a person: mute, remove. Removing asks once more, in the same place. */
  function hostDo(app, id, pl, small, red) {
    const v = app.view, r = v.meta.roster.find((x) => x.id === id) || {}, kick = mayKick(v, id), hush = mayHush(v, id), sure = kick && app.ui.sure === id;
    if (!kick && !hush) return "";
    const b = (act, label, cls, on) => `<button type="button" class="${pl} ${small} ${cls}" data-act="${act}" data-id="${esc(id)}"${on === undefined ? "" : ` data-on="${on}"`}>${esc(label)}</button>`;
    return `<div class="host-do" role="group" aria-label="${esc(nameOf(v, id))}">${sure ? `<p role="alert">${esc(t("removeSure", { name: nameOf(v, id) }))}</p>${b("unsure", t("keepPlayer"), "")}${b("kick", t("kick"), red)}`
      : `${hush ? b("hush", t(r.hushed ? "unhush" : "hush"), "hush-btn", !r.hushed) : ""}${kick ? b("sure", t("kick"), "") : ""}`}</div>`;
  }

  /* ---------- a person ---------- */
  const others = (v) => { const at = Math.max(0, v.players.findIndex((p) => p.id === v.you)); return [...v.players.slice(at + 1), ...v.players.slice(0, at)]; };
  function person(app) {
    const v = app.view, p = byId(v, app.ui.see), list = cardsOf(v, p), n = nameOf(v, p.id), r = v.meta.roster.find((x) => x.id === p.id) || {};
    const notes = [];
    if (!p.out) {
      if (v.effects.immune.includes(p.id)) notes.push(t("immuneBadge"));
      if (v.effects.muted.includes(p.id)) notes.push(t("mutedBadge"));
      if (v.effects.double.includes(p.id)) notes.push(t("doubleBadge"));
      if (v.offline.includes(p.id)) notes.push(t("offlineBadge"));
    }
    const go = (d, key) => `<button type="button" class="pl pl-s pl-i" data-act="step" data-d="${d}" aria-label="${esc(t(key))}">${ARROW[d < 0 ? "prev" : "next"]}</button>`;
    return `<section class="theirs" data-k="see-${esc(p.id)}" data-swipe role="dialog" aria-label="${esc(t("dossierOf", { name: n }))}">
      <div class="theirs-head">${go(-1, "prevPerson")}<h2><span>${esc(n)}</span>${p.out ? `<b class="outs">${esc(t("stampRejected"))}</b>` : notes.length ? `<small>${esc(notes.join(", "))}</small>` : ""}${r.hushed ? `<small class="is-hushed">${esc(t("hushedBadge"))}</small>` : ""}</h2>${go(1, "nextPerson")}</div>
      <div class="theirs-cards" style="--cols:${list.length > 8 ? Math.ceil(list.length / 2) : 4};--n:${list.length}">${list.map((x, i) => small(v, { x, i, id: p.id })).join("")}</div>
      ${hostDo(app, p.id, "pl", "pl-s", "pl-stop")}
    </section>`;
  }

  /* ---------- one card up close ---------- */
  function names(v, ids) { return ids.map((id) => id === v.you ? t("youBadge") : nameOf(v, id)).join(", "); }
  function close(app, bigCard) {
    const v = app.view, { id, cat } = app.ui.look, p = byId(v, id), x = p && cardsOf(v, p).find((c) => c.key === cat);
    if (!x || !x.shown) return "";
    const tl = tallyOf(v, id, cat), can = canStamp(v, id, cat), mine = KINDS.find(([k]) => tl[k].includes(v.you)), fresh = app.ui.inked[id + ":" + cat] > Date.now();
    const word = (k) => t(k === "useful" ? "reactUseful" : "reactLiability");
    const mark = mine ? `<span class="ink ink-${mine[1]} ${fresh ? "is-new" : ""}" data-k="ink-${mine[0]}" aria-hidden="true">${esc(word(mine[0]))}</span>` : "";
    const a = x.cat === "action" && I.action(p.action.id);
    const card = bigCard({ cat: x.cat, label: x.label, text: x.value, note: a ? a.text : "", mark: a && x.used ? `<span class="ink ink-l">${esc(t("cardUsed"))}</span>` : mark });
    const tool = ([k, c]) => `<div class="tool-spot"><button type="button" class="tool tool-${c}" data-act="react" data-id="${esc(id)}" data-cat="${cat}" data-kind="${k}" aria-pressed="${tl[k].includes(v.you)}" aria-label="${esc(t("reactAria", { kind: word(k), cat: x.label, name: nameOf(v, id), n: tl[k].length }))}"><i class="tool-knob"></i><span class="tool-base">${esc(word(k))}${tl[k].length ? `<b>${tl[k].length}</b>` : ""}</span></button><p class="tool-who">${esc(names(v, tl[k]))}</p></div>`;
    const note = x.peek ? t("peekSeen") : "";
    const said = !can && x.open ? KINDS.filter(([k]) => tl[k].length).map(([k, c]) => `<p class="said said-${c}"><b>${esc(word(k))}</b> ${esc(names(v, tl[k]))}</p>`).join("") : "";
    return `<div class="lift is-look ${can ? "has-tools" : ""}" data-k="look-${esc(id)}-${cat}" role="dialog" aria-label="${esc(nameOf(v, id) + ": " + x.label)}" data-act-bg="shutLook" data-swipe>
      <p class="look-who"><span>${esc(id === v.you ? t("verdictYou") : nameOf(v, id))}</span></p>
      <div class="lift-card ${fresh ? "is-hit" : ""}"><div class="lift-front">${card}</div></div>
      ${note ? `<p class="lift-note">${esc(note)}</p>` : ""}${said}
      ${can ? `<div class="tools">${KINDS.map(tool).join("")}</div>` : ""}
      <button type="button" class="pl look-shut" data-act="shutLook">${esc(t("putBack"))}</button>
    </div>`;
  }

  /* ---------- everybody's cards on the cloth ---------- */
  function cloth(app) {
    const v = app.view, all = [meOf(v), ...others(v)].filter(Boolean), n = all.length, W = root.innerWidth, H = root.innerHeight;
    const name = (p) => p.id === v.you ? t("verdictYou") : nameOf(v, p.id);
    if (W >= 1024) {                                 // a game of patience: one column for each person
      const gap = n > 9 ? 7 : 14, w = Math.min(172, (W - 40 - (n - 1) * gap) / n), top = 118, step = Math.min(Math.max(w * .84, 92), (H - top - 18 - w * 88 / 63) / 7);
      return `<div class="over cloth is-wide ${n > 8 ? "is-tight" : ""} ${w < 96 ? "is-tiny" : ""}" data-k="cloth" role="dialog" aria-label="${esc(t("everyone"))}" style="--sw:${w.toFixed(1)}px;--step:${step.toFixed(1)}px;--gap:${gap}px" data-act-bg="shut">
        <h2 class="cloth-h">${esc(t("everyone"))}</h2>
        <div class="cols" data-act-bg="shut">${all.map((p, c) => `<div class="col8 ${p.out ? "is-out" : ""}" data-k="col-${esc(p.id)}">
          ${p.id === v.you ? `<p class="col-name"><span>${esc(name(p))}</span></p>` : `<button type="button" class="col-name" data-act="see" data-id="${esc(p.id)}"><span>${esc(name(p))}</span></button>`}
          ${cardsOf(v, p).slice(0, 8).map((x, i) => small(v, { x, i: i + c * .4, id: p.id, cls: "is-stack" + (i === 7 ? " is-last" : "") })).join("")}
          ${p.out ? `<span class="stamp col-out" aria-hidden="true"><span>${esc(t("stampRejected"))}</span></span>` : ""}</div>`).join("")}</div>
      </div>`;
    }
    const cat = app.ui.cat, low = H <= 720 ? 90 : 105, aw = W - 24, ah = H - 70 - low - 34;
    let best = { w: 0 };
    for (let c = 2; c <= 6; c++) { const r = Math.ceil(n / c), w = Math.min(184, (aw - (c - 1) * 9) / c, ((ah - 14 - (r - 1) * 17) / r) * 63 / 88); if (w > best.w + .5) best = { w, c }; }
    return `<div class="over cloth" data-k="cloth" role="dialog" aria-label="${esc(t("everyone"))}" style="--sw:${best.w.toFixed(1)}px;--cols:${best.c}" data-act-bg="shut" data-swipe>
      <h2 class="cloth-h bk-card--${cat}" aria-live="polite">${PIC[cat]}<span>${esc(t("cat_" + cat))}</span></h2>
      <div class="deal" data-k="deal-${cat}" data-act-bg="shut">${all.map((p, i) => small(v, { x: cardsOf(v, p).find((x) => x.key === cat), i, id: p.id, head: name(p), cls: p.out ? "is-out" : "", more: p.out ? `<span class="stamp sc-out" aria-hidden="true"><span>${esc(t("stampRejected"))}</span></span>` : "" })).join("")}</div>
    </div>`;
  }

  /* ---------- the last news: a card like the others, with a picture of what has happened ---------- */
  const teleHead = (form, to) => `<header><p class="tele-form">${esc(form || t("telegram"))}</p><p class="tele-to">${esc(to || t("telegramTo"))}</p></header>`;
  /** band: a word struck across the lower part of the picture. */
  const picture = (name, band) => `<div class="tele-pic"><img src="assets/cards/pictures/${name}.webp" alt="">${band || ""}</div>`, newsPicture = (id, band) => picture("news_" + id, band);
  function telegram(v) {
    const c = I.catastrophe(v.catastrophe);
    return `<div class="over" data-k="news" role="dialog" aria-labelledby="tele-h" data-act-bg="shut"><article class="tele">
      ${teleHead()}${newsPicture(v.catastrophe)}
      <div class="tele-sheet"><h2 id="tele-h"><span>${esc(c.title)}</span></h2>
      <p class="tele-tape"><span>${esc(c.text)}</span></p>
      <p class="tele-tape is-last"><span>${esc(t("briefingStay", { n: v.years }))}</span></p></div>
    </article></div>`;
  }

  /* ---------- an event: a black card on the table for everybody, and below it the cards it has opened ---------- */
  /** The words of an event in the view or in the log. line: what happens, or what came of it. */
  function eventWords(v, x) {
    const n = (id) => (id ? nameOf(v, id) : ""), who = { name: n(x.pid), target: n(x.target) }, w = I.event(x.id, who), kind = (E.cardDef("event", x.id) || {}).kind, cat = x.cat ? t("cat_" + x.cat) : "";
    const beds = x.beds ? " " + t("eventBeds", { n: x.beds }) : "";
    let line = w.rule + beds;
    if (kind === "one" && x.res) line = t("eventOpened", { name: who.name, cat });
    if (x.res === "picked") line = t("eventPicked", { name: who.name, target: who.target, cat });
    if (x.res === "shield") line = t("eventShield", who);
    if (x.res === "helped") line = t("eventHelped", who);
    if (x.res === "nobody") line = t("eventNobody") + (x.then === "all" ? " " + t("eventLostAll", { cat }) : x.then === "roomLost" ? " " + t("eventLostRoom", { room: I.card("feature", x.room, { capacity: v.capacity }) }) : x.then === "secret" ? " " + t("eventLostSecret") : beds);
    return { title: w.title, text: w.text, line };
  }
  /** still: on the flat screen, which is drawn anew each time, the card lands only once and the small ones cannot be lifted. */
  function eventCard(app, still) {
    const v = app.view, e = v.event, w = eventWords(v, e), def = E.cardDef("event", e.id), list = e.opened.filter((o) => { const p = byId(v, o.pid); return p && p.cards[o.cat] && p.cards[o.cat].rev; }), n = list.length;
    const W = Math.min(root.innerWidth - 24, 720), H = root.innerHeight, most = root.innerWidth >= 1024 ? 132 : 112;
    let best = { w: 0, c: 1 };
    for (let c = 1; c <= 6; c++) { const r = Math.ceil(n / c), sw = Math.min(most, (W - (c - 1) * 8) / c, ((H * (n > 4 ? (H < 780 ? .42 : .46) : .26) - (r - 1) * 8) / r) * 63 / 88); if (sw > best.w + .5) best = { w: sw, c }; }
    let low = 0; // many cards on a narrow phone: three wide ones in a row, so that the words have room
    if (n > 4 && best.w < 100) { const r = Math.ceil(n / 3); low = Math.min(140, (H * (H < 780 ? .42 : .46) - (r - 1) * 8) / r); best = { w: (W - 16) / 3, c: 3 }; }
    const cards = list.map((o, i) => { const p = byId(v, o.pid); return small(v, { x: cardsOf(v, p).find((x) => x.key === o.cat && x.shown) || Object.assign({ key: o.cat, cat: o.cat, label: t("cat_" + o.cat), open: true, shown: true, value: I.value(o.cat, p.cards[o.cat], { capacity: v.capacity }) }), i, id: o.pid, head: o.pid === v.you ? t("verdictYou") : nameOf(v, o.pid), plain: true, still }); }).join("");
    const room = e.res === "roomFound" ? `<div class="ev-room"><div class="room is-found">${roomIcon(e.room)}<p>${esc(I.card("feature", e.room, { capacity: v.capacity }))}</p></div></div>` : "";
    return `<section class="ev ${n > 2 ? "is-slim" : e.stage === "ask" && e.pid === v.you && (e.cands || []).length > 6 ? "is-short" : ""} ${still && !app.anim.has("event") ? "is-still" : ""}" data-k="ev-${e.id}" aria-labelledby="ev-h">
      <article class="ev-card"><header><b>${esc(t("phaseEvent"))}</b><span>${esc(t("round", { r: v.round, total: v.totalRounds }))}</span></header>
        ${picture(def.pic === "news" ? "news_" + v.catastrophe : def.pic)}
        <div class="ev-sheet"><h2 id="ev-h">${esc(w.title)}</h2><p>${esc(w.text)}</p><p class="ev-rule" aria-live="polite">${esc(w.line)}</p></div></article>
      ${n ? `<div class="ev-cards ${low ? "is-low" : ""}" style="--sw:${best.w.toFixed(1)}px;--sh:${low.toFixed(1)}px;--cols:${Math.min(best.c, n)}">${cards}</div>` : ""}${room}
    </section>`;
  }

  /* ---------- the plan of the bunker ---------- */
  const D = {
    can: `<ellipse ${S} cx="14" cy="6" rx="7" ry="2.6"/><path ${S} d="M7 6v15.5c0 1.5 3 2.6 7 2.6s7-1.1 7-2.6V6M7 11c1.5 1.5 12.5 1.5 14 0M7 18c1.5 1.5 12.5 1.5 14 0"/>`,
    drop: `<path ${S} d="M14 3.5c4 5.5 7 9 7 13a7 7 0 0 1-14 0c0-4 3-7.5 7-13zM10.5 17a3.5 3.5 0 0 0 3 3.4"/>`,
    plant: `<path ${S} d="M14 24V11M14 14C14 8 9.5 6 5 6c0 5 3 8.5 9 8M14 11.5c0-5 4-7.5 9-7.5 0 5-3.5 8-9 7.5M8 24h12"/>`,
    jar: `<path ${S} d="M9 4h10v3.5H9zM9.5 7.5C7 9 6.5 10.5 6.5 13v9a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-9c0-2.5-.5-4-3-5.5M6.5 13.5h15M6.5 19.5h15"/>`,
    hen: `<path ${S} d="M5 8.5 8 7c.5-2 2-3 4-3 2.5 0 4 2 4 4.5 0 2 2 3 4 2l4-2.5c0 8-2.5 13-9.5 13S6 16.5 7.5 10M12.5 21v3.5M16.5 21v3.5"/><circle cx="11.5" cy="7.5" r="1.2" fill="currentColor"/>`,
    med: `<path ${S} d="M10 3.5h8V8h-8zM8 8h12v14a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2zM14 12v7M10.5 15.5h7"/>`,
    tool: `<path ${S} d="M17.5 4.2a5.5 5.5 0 0 0-5.8 7.4L4.5 19a3 3 0 0 0 4.3 4.3l7.3-7.3a5.5 5.5 0 0 0 7.4-5.8l-3.7 3.3-4-1.5-1-3.8z"/>`,
    bolt: `<rect ${S} x="4" y="8" width="20" height="14" rx="1.5"/><path ${S} d="M8 8V5h4v3M16 8V5h4v3M15 10.5 11.5 15h5L13 19.5"/>`,
    arms: `<path ${S} d="M14 3.5 23 7v6.5c0 5.5-4 9-9 11-5-2-9-5.5-9-11V7zM14 8v12M9 12.5h10"/>`,
    book: `<path ${S} d="M14 7c-2.5-2-6-2.5-9.5-2v16c3.5-.5 7 0 9.5 2 2.5-2 6-2.5 9.5-2V5C20 4.5 16.5 5 14 7zM14 7v16"/>`,
    radio: `<rect ${S} x="4" y="10" width="20" height="13" rx="1.5"/><path ${S} d="M8 10 19 4M15 14.5h5M15 18.5h5"/><circle ${S} cx="10" cy="16.5" r="2.8"/>`,
    flask: `<path ${S} d="M11 4h6M12 4v7L6 21.5a1.7 1.7 0 0 0 1.5 2.5h13a1.7 1.7 0 0 0 1.5-2.5L16 11V4M9 17h10"/>`,
    gym: `<path ${S} d="M9 14h10M9 7.5v13M5.5 10v8M19 7.5v13M22.5 10v8M3 14h2.5M22.5 14H25"/>`,
    mic: `<path ${S} d="M11 13 4.5 22a1.5 1.5 0 0 0 2 2l9-6.5"/><circle ${S} cx="17.5" cy="10.5" r="6.5"/><path ${S} d="m12.5 7 8.5 8.5"/>`,
    heat: `<path ${S} d="M5 24h18M5 19.5h18M9 15c-2.5-3 2.5-5 0-8.5M14 15c-2.5-3 2.5-5 0-8.5M19 15c-2.5-3 2.5-5 0-8.5"/>`,
    fan: `<circle ${S} cx="14" cy="14" r="10"/><path ${S} d="M14 14c-1-4-1-6 2-7.5M14 14c4-1 6-1 7.5 2M14 14c1 4 1 6-2 7.5M14 14c-4 1-6 1-7.5-2"/>`,
    rat: `<path ${S} d="M4 18c1-6 5.5-9 10.5-9 6 0 8 4 8 7.5V21H8c-2.5 0-4-1-4-3zM22.5 21c3 0 2.5-6-.5-6M8.5 11.5C6 9 9.5 6 11.5 9"/><circle cx="8.5" cy="15.5" r="1.2" fill="currentColor"/>`,
    wc: `<path ${S} d="M7 4h5v9H7zM7 13h15c0 4-2.5 6-6 6.5l1 4.5H9l1-5.5C8 17.5 7 16 7 13z"/>`,
    lamp: `<path ${S} d="M10.5 19c0-3-3.5-4-3.5-8.5a7 7 0 0 1 14 0c0 4.5-3.5 5.5-3.5 8.5zM11 23.5h6M4.5 24.5l19-20"/>`,
    lock: `<rect ${S} x="6" y="12" width="16" height="12" rx="1.5"/><path ${S} d="M9.5 12V9a4.5 4.5 0 0 1 9 0v3M14 16.5v3"/>`,
    bunk: `<path ${S} d="M4 4v20M24 4v20M4 10h20M4 20h20M8 10V7h6v3M8 20v-3h6v3"/>`,
    oven: `<path ${S} d="M4 24V14a10 9 0 0 1 20 0v10zM9.5 24v-7a4.5 4 0 0 1 9 0v7M14 23c-2-1.5 1-3 0-5"/>`,
    pot: `<path ${S} d="M8 11h11v9.5a3 3 0 0 1-3 3h-5a3 3 0 0 1-3-3zM7 11h13M13.5 11V8M8 19 3.5 13.5M19 13.5c5-.5 5 6 0 6"/>`,
    eye: `<path ${S} d="M4 7.5 20 5l1.5 8L6 15.5zM21 8l3.5-.5.5 3-3.5.5M11 15v4.5H4M4 16v7"/><circle cx="9" cy="10.8" r="1.4" fill="currentColor"/>`,
    wall: `<path ${S} d="M4 6h20v16H4zM4 11.3h20M4 16.7h20M11 6v5.3M18 11.3v5.4M9 11.3v5.4M14 16.7V22"/>`,
    bat: `<circle ${S} cx="12" cy="11" r="7.5"/><path ${S} d="m17.5 16.5 6 6.5M6 15.5l10.5-10"/><circle cx="22.5" cy="8" r="1.8" fill="currentColor"/>`,
    plug: `<rect ${S} x="4.5" y="4.5" width="19" height="19" rx="2"/><circle ${S} cx="14" cy="14" r="6"/><circle cx="11.6" cy="14" r="1.2" fill="currentColor"/><circle cx="16.4" cy="14" r="1.2" fill="currentColor"/>`,
    cold: `<rect ${S} x="7" y="3.5" width="14" height="20.5" rx="1.5"/><path ${S} d="M7 11h14M10.5 6v2.5M10.5 13.5v4"/>`,
    box: `<path ${S} d="M4 9.5 14 5l10 4.5v10L14 24 4 19.5zM4 9.5 14 14l10-4.5M14 14v10"/>`
  };
  const ROOM = { food6: "can", water: "drop", hydro: "plant", pickles: "jar", chickens: "hen", seeds: "plant", medbay: "med", workshop: "tool", generator: "bolt", armoury: "arms", library: "book", radio: "radio", lab: "flask", gym: "gym", karaoke: "mic", sauna: "heat", airfilter: "fan", rats: "rat", leak: "drop", toilet: "wc", dark: "lamp", diary: "book", lockeddoor: "lock", beds: "bunk", tandoor: "oven", samovar: "pot", cameras: "eye", bricks: "wall", pillshelf: "med", pingpong: "bat", onesocket: "plug", fridge: "cold" };
  const BY = { food: "can", med: "med", build: "tool", def: "arms", sci: "flask", morale: "book" };
  const roomIcon = (id) => svg(D[ROOM[id] || BY[String((E.cardDef("feature", id).t || [])[0] || "").replace("-", "")] || "box"]);
  const BED = `<svg viewBox="0 0 24 34" aria-hidden="true" focusable="false"><path ${S} d="M2.5 2.5h19v29h-19zM6 6h12v6H6zM2.5 16.5h19"/></svg>`;
  const wheelDoor = svg(`<circle ${S} cx="14" cy="14" r="8.5"/><circle ${S} cx="14" cy="14" r="2.5"/><path ${S} d="M14 2.5v9M14 16.5v9M2.5 14h9M16.5 14h9"/>`);
  const roomText = (v, id) => I.card("feature", id, { capacity: v.capacity });
  function plan(app) {
    const v = app.view, found = v.features.filter(Boolean).length, ins = v.players.filter((p) => !p.out).length;
    const room = (f, i) => `<div class="room r${i} ${f ? "is-found" : ""} ${f && f.gone ? "is-gone" : ""} ${f && app.ui.found === f.id ? "is-fresh" : ""}">${f ? `${roomIcon(f.id)}<p>${esc(roomText(v, f.id))}${f.gone ? ` <b>${esc(t("roomLost"))}</b>` : ""}</p>` : `<p>${esc(t("featureHidden"))}</p>`}</div>`;
    return `<div class="over" data-k="plan" role="dialog" aria-labelledby="plan-h" data-act-bg="shut"><article class="plan">
      <div class="plan-map"><div class="hall" aria-hidden="true">${wheelDoor}</div>
        <div class="room r5 is-found is-beds"><div class="beds6" aria-hidden="true">${BED.repeat(v.capacity)}</div><p>${esc(t("beds", { n: v.capacity }))}</p></div>
        ${v.features.map(room).join("")}</div>
      <footer><h2 id="plan-h">${esc(t("bunkerTitle"))}</h2><p>${esc(t("applicantsLeft", { n: ins, b: v.capacity }))}</p><p>${esc(t("stay", { n: v.years }))}</p><p>${esc(t("foundCount", { n: found, all: v.features.length }))}</p></footer>
    </article></div>`;
  }
  /** A room was just inspected: that piece of the plan lands on the table for a moment. */
  const found = (app) => `<button type="button" class="found" data-k="found-${esc(app.ui.found)}" data-act="tab" data-v="bunker"><span class="room is-found">${roomIcon(app.ui.found)}<span class="found-t"><b>${esc(t("foundNew"))}</b><span>${esc(roomText(app.view, app.ui.found))}</span></span></span></button>`;

  /* ---------- the short list of what happened, inside the menu ---------- */
  function log(v) {
    const n = (id) => nameOf(v, id), line = (e) => {
      switch (e.t) {
        case "reveal": { const p = byId(v, e.pid), c = p && p.cards[e.cat]; return [PIC[e.cat], n(e.pid) + ": " + (c && c.rev ? I.value(e.cat, c, { capacity: v.capacity }) : t("cat_" + e.cat))]; }
        case "feature": return [roomIcon(e.id), roomText(v, e.id)];
        case "event": { const w = eventWords(v, e); return [svg(`<path ${S} d="M5 4h18v20H5z"/><path ${S} d="M14 8.5v6.5M14 19v.4"/>`), `${w.title}. ${w.line}`]; }
        case "cardPlayed": return [PIC.action, `${n(e.pid)}: ${I.action(e.card).name}`];
        case "excluded": return ["", e.how === "kicked" ? t("logKicked", { name: n(e.pid) }) : t("excludedLine", { name: n(e.pid) }), "is-bad"];
        case "revenge": return ["", t("revengeLine", { name: n(e.pid), target: n(e.target) }), "is-bad"];
        case "tieAgain": return ["", t("tieAgain")];
        default: return null;
      }
    };
    const rows = v.log.slice(-14).reverse().map(line).filter(Boolean).slice(0, 8);
    return `<ol class="menu-log" id="menu-log" data-scroll="log" tabindex="0" aria-label="${esc(t("tabLog"))}">${rows.map(([ic, s, cls]) => `<li class="${cls || ""}">${ic || svg(`<path ${S} d="M7 7l14 14M21 7 7 21"/>`)}<span>${esc(s)}</span></li>`).join("")}</ol>`;
  }

  const needIcon = (need) => svg(D[BY[need]] || D.box);
  root.BUNKER_LOOK = { mayHush, hostDo, needIcon, roomIcon, roomText, small, teleHead, picture, newsPicture, person, close, cloth, telegram, eventWords, eventCard, plan, found, log, seals, stampWords, cardsOf, others, tallyOf, names };
})(window);

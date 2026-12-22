/*
 * BUNKER — after the vote: the name over the shut trapdoor, what you can do at the hatch when you are out, and the ending.
 * Only builds HTML from the view, main.js acts on data-act. Used by hud.js. The 3D parts are removal.js, entrance3d.js and table3d.js.
 *
 *   app.scene = { kind: exit | self, pids, slam }   somebody is on their way out
 *   app.out                                         you stand outside and look through the hatch
 *   app.fin = { step, last, rooms }                 the ending, page by page: cards, seal, verdict, why, outside, table
 */
(function (root) {
  "use strict";
  const E = root.BUNKER_ENGINE, I = root.BUNKER_I18N, L = root.BUNKER_LOOK, PIC = root.BUNKER_PICTOGRAMS, t = I.t;
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const byId = (v, id) => v.players.find((p) => p.id === id);
  const nameOf = (v, id) => { const r = v.meta.roster.find((x) => x.id === id), p = byId(v, id); return r ? r.name : p ? p.name : "?"; };
  const said = (v, id) => (id === v.you ? t("verdictYou") : nameOf(v, id));
  const btn = (act, label, cls, data) => `<button type="button" class="pl ${cls || ""}" data-act="${act}"${Object.entries(data || {}).map(([k, x]) => ` data-${k}="${esc(x)}"`).join("")}>${esc(label)}</button>`;

  /** Out of the room. Somebody who may still take another person along sits there until they have chosen. */
  const isGone = (v, p) => !!p.out && !(v.phase === "revenge" && v.revenge && v.revenge.pid === p.id);
  const gone = (v) => (v && v.players ? v.players.filter((p) => isGone(v, p)).map((p) => p.id) : []);

  /* ---------- somebody leaves ---------- */
  function scene(app) {
    const v = app.view, s = app.scene, me = s.pids.includes(v.you), rest = s.pids.filter((id) => id !== v.you), stamp = t("stampRejected");
    const title = me ? t("verdictYou") : I.names(rest.map((id) => nameOf(v, id)));
    const line = me ? t("verdictYouLine") : t(rest.length > 1 ? "verdictLineMany" : "verdictLine");
    return `<main class="g3 leaving is-${s.kind} ${s.slam ? "is-shut" : ""}" id="main" data-act="skipScene"><div class="leave-say" data-k="say">
      <h2 aria-live="assertive"><b class="${title.length > 14 ? "is-long" : ""}">${esc(title)}</b><span>${esc(line)}</span></h2>
      ${me && rest.length ? `<p>${esc(t("outWith", { name: I.names(rest.map((id) => nameOf(v, id))) }))}</p>` : ""}
      ${s.slam ? `<span class="stamp leave-stamp" data-k="stamp" aria-hidden="true"><span>${esc(stamp)}</span></span>` : ""}</div>
      <button type="button" class="sr" data-act="skipScene">${esc(t("skip"))}</button></main>`;
  }

  /* ---------- three buttons for what lies on the table ---------- */
  function peeps(app, list) {
    const ICON = root.BUNKER_HUD.ICON;
    return `<div class="peeps" data-k="peeps">${list.map(([act, v, ic, key]) => `<button type="button" class="peep" data-act="${act}" data-v="${v}" data-k="p-${v}"><span class="pl pl-i">${ICON[ic]}</span><b>${esc(t(key))}</b></button>`).join("")}</div>`;
  }

  /* ---------- outside, at the hatch: names on the door, the line, the buttons ---------- */
  function hatch(app, plate) {
    const v = app.view, others = gone(v).filter((id) => id !== v.you);
    return `<div class="chalk" data-k="chalk">${others.length ? `<p>${esc(t("outsideWithYou"))}</p><div class="chalk-names">${others.map((id) => `<button type="button" class="chalk-name" data-act="see" data-id="${esc(id)}" data-k="ch-${esc(id)}"><span>${esc(nameOf(v, id))}</span></button>`).join("")}</div>` : `<p>${esc(t("outsideAlone"))}</p>`}</div>
      ${plate}${peeps(app, [["tab", "table", "table", "peepCards"], ["tab", "news", "news", "whatHappened"], ["tab", "bunker", "bunker", "bunkerTitle"]])}`;
  }

  /* ---------- the ending ---------- */
  /** The words of the committee; the flat screen uses them too. */
  function story(v) {
    const e = v.ending, cat = I.catastrophe(v.catastrophe), ins = e.inside.map((id) => nameOf(v, id)), T = E.DECK.epilogue, own = (x) => x[I.lang] || x.en;
    return {
      cat, ins, years: v.years,
      text: I.fill(own(T[e.tier][e.tpl]), { years: v.years, catastrophe: cat.title.charAt(0).toLowerCase() + cat.title.slice(1), names: I.names(ins), count: ins.length, best: e.best ? nameOf(v, e.best) : "", worst: e.worst ? nameOf(v, e.worst) : "" }),
      more: [e.noFuture ? own(T.noFuture) : "", e.joke ? t("lockedDoorJoke", { name: nameOf(v, e.joke) }) : ""].filter(Boolean),
      outside: e.outside.map((o) => ({ pid: o.pid, text: I.fill(own(T.outside[o.idx]), { name: nameOf(v, o.pid) }) }))
    };
  }
  const steps = (app) => [app.fin.last.length || app.fin.rooms.length ? "cards" : "", "seal", "verdict", "why", app.view.ending.outside.length ? "outside" : "", "table"].filter(Boolean);
  /** What was still secret a moment ago. prev: the last view before the end. */
  function secrets(prev, v) {
    if (!prev || !prev.players || prev.phase === "end") return { last: [], rooms: [] };
    const last = [];
    v.players.forEach((p) => { if (p.out) return; const o = byId(prev, p.id); if (o && !o.out) E.CATS.forEach((c) => { const x = o.cards[c]; if (!x || !x.rev) last.push({ id: p.id, cat: c }); }); });
    return { last, rooms: v.features.map((f, i) => (prev.features[i] && prev.features[i].rev !== false ? null : f.id)).filter(Boolean) };
  }

  const room = (v, id, i, more) => `<div class="tile" style="--i:${i || 0}"><div class="room is-found">${L.roomIcon(id)}<p>${esc(L.roomText(v, id))}</p></div>${more || ""}</div>`;
  const cover = `<span class="late-back" aria-hidden="true">${PIC.wheel}</span>`;

  function cards(app) {
    const v = app.view, { last, rooms } = app.fin, n = last.length, W = root.innerWidth, H = root.innerHeight, wide = W >= 1024, aw = Math.min(W - 28, 1080), tiles = rooms.length ? Math.ceil(rooms.length / (wide ? 3 : 2)) * 74 + 12 : 0, ah = H - (H <= 720 ? 190 : 226) - tiles;
    let best = { w: 0, c: 4 };
    for (let c = 2; c <= 9; c++) { const r = Math.ceil(n / c) || 1, w = Math.min(wide ? 150 : 118, (aw - (c - 1) * 9) / c, ((ah - (r - 1) * 9) / r) * 63 / 88); if (w > best.w + .5) best = { w, c }; }
    const card = (x, i) => L.small(v, { x: L.cardsOf(v, byId(v, x.id)).find((y) => y.key === x.cat), i, id: x.id, head: said(v, x.id), cls: "is-late", plain: true, more: cover });
    return `<h2 class="fin-h">${esc(t("finSecrets"))}</h2><div class="late" style="--sw:${Math.max(64, best.w).toFixed(1)}px;--cols:${Math.min(best.c, n || 1)}">${last.map(card).join("")}</div>
      ${rooms.length ? `<div class="late-rooms">${rooms.map((id, i) => room(v, id, n + i, cover)).join("")}</div>` : ""}`;
  }
  function verdict(app) {
    const v = app.view, e = v.ending, s = story(v);
    return `<article class="tele is-final">${L.teleHead(t("verdict"), s.cat.title)}${L.newsPicture(v.catastrophe, `<span class="stamp tier-ink tier-${e.tier} stamp-tier"><span>${esc(t("tier_" + e.tier))}</span></span>`)}
      <div class="tele-sheet"><p class="tele-tape"><span>${esc(s.text)}</span></p>${s.more.map((x) => `<p class="tele-tape is-more"><span>${esc(x)}</span></p>`).join("")}</div></article>`;
  }
  function why(app) {
    const v = app.view, needs = v.ending.breakdown.filter((b) => b.kind === "need"), rest = root.BUNKER_UI.breakdownLines(v, v.ending, 3).filter((l) => l.kind !== "need");
    const row = (b) => {
      const who = b.src.filter((r) => r.pid).map((r) => (r.pid === v.you ? t("verdictYou").toLowerCase() : nameOf(v, r.pid))).filter((x, i, a) => a.indexOf(x) === i), rooms = b.src.filter((r) => !r.pid);
      const list = I.names([...who, ...(rooms.length ? [t("bunkerWord")] : [])]);
      const pics = b.src.filter((r) => r.pid).map((r, i) => { const p = byId(v, r.pid), all = L.cardsOf(v, p), x = all.find((c) => c.cat === r.cat && c.value === I.value(r.cat, { id: r.id }, { capacity: v.capacity })) || all.find((c) => c.key === r.cat); return x ? L.small(v, { x, i, id: r.pid, head: said(v, r.pid), plain: true }) : ""; }).join("") + rooms.map((r, i) => room(v, r.id, i)).join("");
      return `<li class="need ${b.ok ? "is-ok" : "is-bad"}"><h3>${L.needIcon(b.need)}<span>${esc(b.ok ? t("bdCovered", { need: t("need_" + b.need), list }) : t("bdNobody", { need: t("need_" + b.need) }))}</span></h3>${b.ok ? `<div class="need-cards">${pics}</div>` : ""}</li>`;
    };
    return `<h2 class="fin-h">${esc(t("bdTitle"))}</h2><ul class="needs">${needs.map(row).join("")}</ul>
      <div class="sums"><ul>${rest.map((l) => `<li><i class="seal seal-${l.ok ? "u" : "l"}" aria-hidden="true">${l.ok ? "+" : "−"}</i><span>${esc(l.text)}</span></li>`).join("")}</ul><p>${esc(t("bdScore", { n: v.ending.score }))}</p></div>`;
  }
  function outside(app) {
    const v = app.view, s = story(v);
    return `<article class="tele is-post">${L.teleHead(t("outsideLines"), t("finPostTo"))}${L.picture("outside")}<div class="tele-sheet">${s.outside.map((o) => `<p class="tele-tape"><span>${esc(o.text)}</span></p>`).join("")}</div></article>`;
  }

  const NEXT = { cards: "finSeal", seal: "finLater", verdict: "finWhy", why: "finOutside", outside: "finTable" };
  function ending(app, hand) {
    const v = app.view, ui = app.ui, step = app.fin.step, all = steps(app), next = all[all.indexOf(step) + 1], isHost = v.you === v.meta.hostId;
    const again = isHost ? btn("playAgain", t("playAgain"), "pl-go") : `<p class="fin-wait">${esc(t("finWait"))}</p>`;
    if (step === "table") {
      const over = ui.tab === "table" ? L.cloth(app) : ui.tab === "news" ? L.telegram(v) : ui.tab === "bunker" ? L.plan(app) : "", look = ui.look ? L.close(app, root.BUNKER_HUD.bigCard) : "";
      return `<main class="g3 fin at-table ${ui.tab ? "has-over has-" + ui.tab : ""} ${ui.see ? "has-see" : ""} ${look ? "has-look" : ""}" id="main">
        <div class="dock" data-k="${ui.see ? "see" : "dock"}">${ui.see ? L.person(app) : ui.tab === "table" ? hand : `<p class="fin-line">${esc(t(v.years === 1 ? "finalLineOne" : "finalLine", { years: v.years, count: v.ending.inside.length }))}<b class="tier-ink tier-${v.ending.tier}">${esc(t("tier_" + v.ending.tier))}</b></p>
          ${peeps(app, [["tab", "table", "table", "peepCards"], ["finGo", "verdict", "log", "peepVerdict"], ["tab", "bunker", "bunker", "bunkerTitle"]])}<div class="fin-btns">${again}</div>`}</div>${over}${look}</main>`;
    }
    const page = step === "cards" ? cards(app) : step === "verdict" ? verdict(app) : step === "why" ? why(app) : step === "outside" ? outside(app) : "";
    const label = step === "why" && next === "table" ? t("finTable") : t(step === "seal" && v.years === 1 ? "finLaterOne" : NEXT[step] || "finTable", { years: v.years });
    return `<main class="g3 fin at-${step}" id="main">${page ? `<div class="over fin-page" data-k="fin-${step}" data-scroll="fin-${step}">${page}</div>` : step === "seal" ? `<div class="seal-say" data-k="seal"><h1>${esc(t("finalTitle"))}</h1><p>${esc(t(v.years === 1 ? "finalLineOne" : "finalLine", { years: v.years, count: v.ending.inside.length }))}</p></div>` : ""}
      <div class="dock fin-dock" data-k="fin-dock"><div class="fin-btns">${btn("finNext", label, "pl-go")}</div></div>${ui.look ? L.close(app, root.BUNKER_HUD.bigCard) : ""}</main>`;
  }

  root.BUNKER_FINALE = { scene, hatch, ending, steps, secrets, gone, story };
})(window);

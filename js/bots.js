/*
 * BUNKER — bots, for when too few friends are there. They play legal moves, take a natural time and vote for a reason.
 * A bot knows only what everybody knows: open cards, open rooms, the catastrophe, stamps and played cards.
 * It never reads another player's card that is not open, even if it were handed one.
 * (Who voted for whom is secret in this game, so a grudge comes from stamps and played cards only.)
 *
 *   suspicion(view, me, id, taste)  how much `me` would like to see `id` leave, from open things only
 *   choose(view, me, cands, o)      a vote: reasons, a taste of one's own, some stubbornness, some mistakes
 *   decide(view, me)                -> { delay, intent } or null
 *   situation(view, me)             what a bot is looking at; a new one starts its wait again
 *   line(before, after, news)       what a bot says now, never the same line twice in one game
 *   discuss(game, news)             what a bot says next while everybody talks: about whom, and why, from open cards only
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(root, require("./engine.js"), require("../content/botlines.js"));
  else root.BUNKER_BOTS = factory(root, root.BUNKER_ENGINE, root.BUNKER_LINES);
})(typeof window !== "undefined" ? window : globalThis, function (root, E, LINES) {
  "use strict";

  root.BUNKER_BOTNAMES = ["Dilnoza", "Rustam", "Malika", "Jasur", "Nodira", "Bekzod", "Gulnora", "Sardor", "Zarina", "Otabek", "Kamola"];

  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // Local mode only: ?botspeed=5 makes bots five times quicker (used by the browser tests).
  let SPEED = 1;
  try { SPEED = Math.max(1, Number(new URLSearchParams(root.location.search).get("botspeed")) || 1); } catch (e) { /* not in a browser */ }

  /* ---------- what a bot can see ---------- */
  const NEED_CATS = ["profession", "hobby", "baggage", "fact"]; // the ones the ending counts for a need
  const USEFUL = ["med", "food", "build", "def", "sci", "morale"];
  const HARM = { contagious: 4, danger: 3, sick: 2 };
  const open = (p, cat) => (p.cards[cat] && p.cards[cat].rev ? p.cards[cat] : null);
  const openExtra = (p) => (p.extra || []).filter((x) => x && x.rev);
  const openCards = (p) => E.CATS.filter((c) => c !== "biology" && open(p, c)).map((c) => ({ cat: c, id: p.cards[c].id }))
    .concat(openExtra(p).map((x) => ({ cat: "baggage", id: x.id })));
  const fake = (p) => { const f = open(p, "fact"); return !!f && (E.cardDef("fact", f.id) || {}).fx === "fakeDiploma"; };
  const needsOf = (v) => (E.cardDef("catastrophe", v.catastrophe) || { needs: [] }).needs;

  /** The needs somebody or something else already covers, as far as anybody can see. */
  function covered(v, id) {
    const got = new Set();
    (v.features || []).forEach((f) => { if (f && f.rev && !f.gone) E.tagsOf("feature", f.id).forEach((x) => got.add(x)); });
    v.players.forEach((p) => {
      if (p.out || p.id === id) return;
      openCards(p).forEach((c) => { if (NEED_CATS.includes(c.cat) && !(c.cat === "profession" && fake(p))) E.tagsOf(c.cat, c.id).forEach((x) => got.add(x)); });
    });
    return got;
  }

  /** One open card: above zero is a reason to get rid of its owner, below zero a reason to keep them. */
  function weigh(cat, id, needs, got, liar) {
    const tags = E.tagsOf(cat, id);
    let bad = 0, good = 0;
    tags.forEach((x) => {
      if (HARM[x]) bad += HARM[x];
      else if (x.charAt(0) === "-") bad += 1;
      else if (x === "norepro") bad += .6;
      else if (cat === "profession" && liar) return;
      else if (x === "repro") good += .6;
      else if (needs.includes(x) && NEED_CATS.includes(cat)) good += got.has(x) ? 1.5 : 3.5;
      else if (USEFUL.includes(x)) good += .6;
    });
    const useless = !good && !bad ? (cat === "profession" ? 1.6 : NEED_CATS.includes(cat) ? .4 : 0) : 0;
    return { bad, good, useless };
  }

  /** taste: how much this bot cares about danger, uselessness and being accused. */
  function suspicion(v, me, id, taste) {
    const w = Object.assign({ bad: 1, good: 1, useless: 1, grudge: 1 }, taste);
    const p = v.players.find((x) => x.id === id);
    if (!p) return 0;
    const needs = needsOf(v), got = covered(v, id), liar = fake(p);
    let s = liar ? 2 * w.bad : 0;
    openCards(p).forEach((c) => {
      const x = weigh(c.cat, c.id, needs, got, liar);
      s += x.bad * w.bad - x.good * w.good + x.useless * w.useless;
    });
    const bio = open(p, "biology");
    if (bio) {
      if (bio.age >= 65) s += .8;
      if (bio.age > (bio.sex === "f" ? 45 : 60)) s += .4;
    }
    // what was done to this bot, and what the table thinks of the others
    let grudge = 0, crowd = 0;
    (v.reactions || []).forEach((r) => {
      const sign = r.kind === "liability" ? 1 : -1;
      if (r.target === me && r.by === id) grudge += sign > 0 ? 1.5 : -.8;
      else if (r.target === id && r.by !== me) crowd += .3 * sign;
    });
    (v.log || []).forEach((e) => { if (e.t === "cardPlayed" && e.pid === id && e.target === me && id !== me) grudge += 2; });
    return s + Math.max(-2, Math.min(4.5, grudge)) * w.grudge + Math.max(-1, Math.min(1, crowd));
  }

  /* ---------- the vote ---------- */
  // the same question gets the same answer: a bot does not change its mind between planning and voting
  function chance(text) {
    let h = 2166136261;
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B); h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const tasteOf = (salt, me) => {
    const c = (k, a, b) => a + chance(salt + me + k) * (b - a);
    return { bad: c("b", .7, 1.3), good: c("g", .6, 1.3), useless: c("u", .5, 1.6), grudge: c("r", .4, 2), stubborn: c("s", .3, 2.2) };
  };
  const MISTAKE = .1, WHIM = 1.4;

  /** o: { salt, last }. last: whom this bot wanted out the time before. */
  function choose(v, me, cands, o) {
    const salt = String((o && o.salt) || 0), at = [salt, me, v.round, v.done, v.vote && v.vote.kind].join("/");
    const list = cands.filter((id) => id !== me);
    if (!list.length) return null;
    if (chance(at + "/oops") < MISTAKE) return list[Math.floor(chance(at + "/who") * list.length)];
    const taste = tasteOf(salt, me);
    let best = null, top = -Infinity;
    list.forEach((id) => {
      const u = Math.min(1 - 1e-9, Math.max(1e-9, chance(at + "/" + id)));
      const s = suspicion(v, me, id, taste) + (o && o.last === id ? taste.stubborn : 0) - Math.log(-Math.log(u)) * WHIM;
      if (s > top) { top = s; best = id; }
    });
    return best;
  }

  let salt = Math.random();
  const memory = new Map(); // bot -> { at, target, last }
  function voteOf(v, me, cands) {
    const at = [v.round, v.done, v.vote.kind].join("/");
    let m = memory.get(me);
    if (!m || m.at !== at) m = { at, target: null, last: m ? m.target : null };
    m.target = choose(v, me, cands, { salt, last: m.last });
    memory.set(me, m);
    return m.target;
  }
  // a new game: other tastes, other noise, nothing remembered
  const reset = () => { memory.clear(); salt = Math.random(); };
  /** The most or the least wanted gone; ties and close calls fall either way. */
  function ranked(v, me, list, sign) {
    let best = null, top = -Infinity;
    list.forEach((p) => { const s = sign * suspicion(v, me, p.id) + Math.random(); if (s > top) { top = s; best = p; } });
    return best;
  }

  /* ---------- moves, and how long they take: long enough for people to see what happened ---------- */
  const WAIT = {
    briefing: [2000, 5000], revenge: [5000, 8000], choose: [7000, 10000], help: [9000, 14000], play: [4500, 7500], recount: [3500, 6000], // the host may go on after 8 s
    first: [3500, 5000],            // the turn has just moved
    next: [5000, 6500],             // the card just opened lies big on everybody's screen for 4 s
    talk: [6000, 10000], talkFirst: [3500, 6000], reply: [3800, 5200],      // the discussion: time to read, and to say something yourself
    done: [6000, 8000], vote: [5500, 12000], defense: [8000, 11000], react: [6000, 14000]
  };
  const wait = (k) => rnd(WAIT[k][0], WAIT[k][1]);

  function decideRaw(v, me) {
    const self = v.players.find((p) => p.id === me);
    if (!self || v.phase === "end") return null;
    const others = v.players.filter((p) => !p.out && p.id !== me);

    if (v.phase === "briefing") {
      if (v.ready.includes(me)) return null;
      return { delay: wait("briefing"), intent: { type: "briefingDone" } };
    }
    if (self.out) {
      if (v.phase === "revenge" && v.revenge && v.revenge.pid === me && others.length) {
        return { delay: wait("revenge"), intent: { type: "revengePick", target: ranked(v, me, others, 1).id } };
      }
      return null;
    }
    if (v.paused) return null;

    // events: a bot that has to choose does so; one with a card that helps leaves the first moments to the people
    if (v.phase === "event") {
      const e = v.event, def = e && E.cardDef("event", e.id);
      if (!e || e.stage !== "ask") return null;
      if (def.kind === "solve") {
        const cats = E.helpCats(self, def.tag);
        return cats.length ? { delay: wait("help"), intent: { type: "event", cat: cats.find((c) => self.cards[c].rev) || pick(cats) } } : null;
      }
      if (e.pid !== me) return null;
      if (def.kind === "one") return { delay: wait("choose"), intent: { type: "event", cat: pick(E.CATS.filter((c) => self.cards[c] && !self.cards[c].rev)) } };
      const cands = others.filter((p) => (e.cands || []).includes(p.id));
      return cands.length ? { delay: wait("choose"), intent: { type: "event", target: ranked(v, me, cands, def.kind === "shield" ? -1 : 1).id } } : null;
    }

    // occasionally play a special card
    const a = self.action;
    if (a && !a.used && v.settings.actions && Math.random() < 0.25) {
      const def = E.cardDef("action", a.id);
      // already safe, or already counting twice (an event did it): the engine would refuse, the card stays for later
      const had = (def.fx.type === "immunity" && v.effects.immune.includes(me)) || (def.fx.type === "doubleVote" && v.effects.double.includes(me));
      const ok = had ? false : (def.when === "anytime" && (v.phase === "discuss")) ||
        (def.when === "beforeVote" && v.phase === "discuss" && (v.sched[v.round - 1] - v.done) > 0) ||
        (def.when === "afterVote" && v.phase === "result" && v.result && v.result.target === me);
      if (ok) {
        const intent = { type: "play" };
        if (def.target === "player") {
          const pool = def.fx.type === "cure" ? v.players.filter((p) => !p.out) : others;
          let cands = pool;
          if (def.fx.type === "expose" || def.fx.type === "peek") cands = pool.filter((p) => E.CATS.some((c) => !open(p, c)));
          if (def.fx.type === "steal") cands = pool.filter((p) => !p.cards.baggage || p.cards.baggage.id !== "nothing");
          if (cands.length) {
            const t = def.fx.type === "cure" ? (cands.find((p) => p.id === me && open(p, "health")) || self) : ranked(v, me, cands, 1);
            intent.target = t.id;
            if (def.fx.type === "expose" || def.fx.type === "peek") intent.cat = pick(E.CATS.filter((c) => !open(t, c)));
            return { delay: wait(def.when === "afterVote" ? "recount" : "play"), intent };
          }
        } else if (!(def.fx.type === "revealBunker" && v.features.every(Boolean))) {
          return { delay: wait(def.when === "afterVote" ? "recount" : "play"), intent };
        }
      }
    }

    if (v.phase === "reveal" && v.turn && v.turn.pid === me) {
      if (v.turn.count < v.turn.required) {
        const hidden = E.CATS.filter((c) => self.cards[c] && !self.cards[c].rev);
        const cat = v.turn.needProf ? "profession" : pick(hidden);
        return { delay: wait(v.turn.count ? "next" : "first"), intent: { type: "reveal", cat } };
      }
      return { delay: wait("done"), intent: { type: "done" } };
    }
    if (v.phase === "vote" && v.vote && !v.vote.mine && !v.effects.muted.includes(me)) {
      const target = voteOf(v, me, v.vote.candidates);
      return target ? { delay: wait("vote"), intent: { type: "vote", target } } : null;
    }
    if (v.phase === "defense" && v.defense && v.defense.queue[v.defense.idx] === me) {
      return { delay: wait("defense"), intent: { type: "done" } };
    }
    // Idle bots stamp other players' open cards now and then, and mean it: a few per round at most.
    const mine = (v.reactions || []).filter((r) => r.by === me);
    if ((v.phase === "discuss" || v.phase === "reveal") && mine.length < v.round && Math.random() < 0.4) {
      const needs = needsOf(v), cands = [];
      others.forEach((p) => {
        const got = covered(v, p.id);
        E.CATS.forEach((c) => {
          if (c === "biology" || !open(p, c) || mine.some((r) => r.target === p.id && r.cat === c)) return;
          const x = weigh(c, p.cards[c].id, needs, got, fake(p));
          if (x.bad || x.useless >= 1) cands.push({ p, c, kind: "liability" }); else if (x.good >= 1.5) cands.push({ p, c, kind: "useful" });
        });
      });
      if (cands.length) {
        const x = pick(cands);
        return { delay: wait("react"), intent: { type: "react", target: x.p.id, cat: x.c, kind: x.kind } };
      }
    }
    return null;
  }

  function decide(v, me) {
    const plan = decideRaw(v, me);
    if (plan && SPEED > 1) plan.delay = Math.max(30, Math.round(plan.delay / SPEED));
    return plan;
  }

  /** When this changes, a bot looks up and waits again, so nothing planned earlier strikes the moment something appears. */
  function situation(v, me) {
    const self = v.players.find((p) => p.id === me), e = v.event, t = v.turn;
    return [v.phase, v.round, v.done, v.paused, self && self.out, t && t.pid, t && t.count, v.vote && v.vote.kind, v.defense && v.defense.idx,
      e && e.id, e && e.stage, v.result && v.result.target].join("/");
  }

  /* ---------- talk ---------- */
  const speaker = (s) => (s && s.phase === "defense" && s.defense ? s.defense.queue[s.defense.idx] : null);
  /**
   * What one bot says about what has just happened, or null.
   * news: { events, intent, said } — said: the ids already used in this game. rng: () => 0..1
   * Returns { pid, id, urgent }. urgent: not held back by somebody else having just spoken.
   */
  function line(before, after, news, rng) {
    const r = rng || Math.random, events = news.events || [], intent = news.intent || {}, said = new Set(news.said || []);
    const bot = (id) => after.players.find((p) => p.id === id && p.bot);
    const say = (pid, m, often, urgent) => {
      if (!bot(pid) || r() >= often) return null;
      const list = LINES.filter((l) => l.m === m && !said.has(l.id));
      return list.length ? { pid, id: list[Math.floor(r() * list.length)].id, urgent: !!urgent } : null;
    };
    const has = (t) => events.filter((e) => e.t === t);
    let out = null;
    const first = (x) => { out = out || x; };
    const up = speaker(after);
    if (up && up !== speaker(before)) first(say(up, "defense", 1, true));
    has("verdict").forEach((e) => first(say(e.pid, "defense", 1, true)));
    has("react").forEach((e) => { if (e.on && e.kind === "liability") first(say(e.target, "accused", .8)); });
    has("cardPlayed").forEach((e) => { if (e.target && e.target !== e.pid) first(say(e.target, "accused", .9, true)); });
    has("reveal").forEach((e) => { if (e.why === "turn" || e.why === "timeout") first(say(e.pid, "open_" + e.cat, 1)); });
    if (has("eventStart").length) {
      const bots = after.players.filter((p) => p.bot && !p.out);
      if (bots.length) first(say(bots[Math.floor(r() * bots.length)].id, "event", .7, true));
    }
    if (intent.type === "vote" && before !== after) first(say(intent.pid, "vote", .6));
    return out;
  }

  /* ---------- the discussion ---------- */
  const CHOSEN = 2;                  // at most so often one person is the subject of one discussion
  /** Everything this bot could say about others or itself now: [{ m, about, w }]. w: how much it wants to. */
  function thoughts(v, me, subjects) {
    const taste = tasteOf(String(salt), me), needs = needsOf(v), out = [{ m: "talk_self", w: .7 }, { m: "talk_table", w: .5 }];
    if (needs.some((x) => !covered(v, null).has(x))) out.push({ m: "talk_need", w: .5 });
    v.players.forEach((p) => {
      if (p.out || p.id === me || (subjects[p.id] || 0) >= CHOSEN) return;
      const less = 1 / (1 + 2 * (subjects[p.id] || 0)), got = covered(v, p.id), liar = fake(p), sus = suspicion(v, me, p.id, taste), add = (m, w) => out.push({ m, about: p.id, w: w * less });
      const cards = openCards(p).map((c) => Object.assign({ risky: E.tagsOf(c.cat, c.id).some((x) => HARM[x] >= 3) }, weigh(c.cat, c.id, needs, got, liar), c));
      // somebody is praised or blamed the way this bot would vote, never both
      if (sus > 0 && cards.some((c) => c.risky)) add("talk_danger", 1.2 + Math.min(2, sus * .3));
      else if (sus > 0 && !cards.some((c) => c.good) && cards.some((c) => c.cat === "profession" && c.useless)) add("talk_useless", 1.1);
      else if (sus < 0 && cards.some((c) => c.good >= 1.5)) add("talk_useful", 1.3 * taste.good);
      if (v.round > 1 && !open(p, "health")) add("talk_health", .35);
    });
    return out;
  }
  /**
   * The next thing a bot says in a discussion, or null. see(id): the view of that player.
   * news: { said, last: { pid, about, m } | null, spoke: { id: times }, subjects: { id: times } }. Returns { pid, id, m, about }.
   */
  function discuss(s, see, news, rng) {
    const r = rng || Math.random, said = new Set(news.said || []), last = news.last, spoke = news.spoke || {};
    const free = (m) => LINES.filter((l) => l.m === m && !said.has(l.id)), any = (list) => list[Math.floor(r() * list.length)];
    const alive = s.players.filter((p) => p.bot && !p.out);
    if (!alive.length) return null;
    if (last && last.about && alive.some((p) => p.id === last.about)) {
      const m = last.m === "talk_useful" ? "reply_good" : last.m === "talk_health" ? "reply_health" : "reply_bad", list = free(m);
      if (list.length && r() < (m === "reply_good" ? .5 : .75)) return { pid: last.about, id: any(list).id, m, about: null };
    }
    // whoever has said least begins; nobody speaks twice in a row while there is somebody else
    const order = alive.map((p) => ({ p, k: (spoke[p.id] || 0) + (last && last.pid === p.id ? 9 : 0) + r() })).sort((a, b) => a.k - b.k);
    for (const { p } of order) {
      const list = thoughts(see(p.id), p.id, news.subjects || {}).filter((x) => free(x.m).length);
      let at = r() * list.reduce((n, x) => n + x.w, 0);
      const x = list.find((q) => (at -= q.w) <= 0) || list[list.length - 1];
      if (x) return { pid: p.id, id: any(free(x.m)).id, m: x.m, about: x.about || null };
    }
    return null;
  }
  const pause = (k) => Math.max(30, Math.round(wait(k) / SPEED));

  return { decide, situation, line, discuss, pause, suspicion, choose, reset, speed: SPEED, WAIT };
});

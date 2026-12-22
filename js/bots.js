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
 *   line(before, after, news)       what a bot says about what has just happened, never the same line twice in one game
 *   discuss(game, see, news)        what a bot says next while everybody talks: about whom, and why, from open cards only
 *   answer(game, see, question)     what a bot says to somebody who wrote its name or a clear question in the chat
 *   heard(line, game)               the host tells the bots what was really said: they remember it, and vote the way they talked
 *   temper(game, id), voice(game, id)   the character of a bot, and which recorded voice fits the person everybody sees
 *   keep(), recall(memory)          all they remember, for the saved room; reset() for a new game
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(root, require("./engine.js"), require("../content/botlines.js"), require("../content/people.js"));
  else root.BUNKER_BOTS = factory(root, root.BUNKER_ENGINE, root.BUNKER_LINES, root.BUNKER_PEOPLE);
})(typeof window !== "undefined" ? window : globalThis, function (root, E, LINES, PEOPLE) {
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
  // Five temperaments. A bot has the same one all game; it comes from the order of the seats and chance, never from a card.
  // vote: how it weighs things. talk: what it likes to talk about. joke: how much it likes a funny line.
  const TEMPERS = ["calm", "suspicious", "joker", "helper", "stubborn"];
  const NATURE = {
    calm: { vote: { grudge: .5, stubborn: .7 }, talk: { blame: .8, need: 1.4, table: 1.6, grudge: .4, disagree: .8 }, joke: .4 },
    suspicious: { vote: { bad: 1.25, good: .85, grudge: 1.3 }, talk: { blame: 1.3, praise: .55, ask: 2.6, thanks: .4 }, joke: .5, closed: .25 },
    joker: { vote: {}, talk: { table: 1.6, self: 1.3 }, joke: 5 },
    helper: { vote: { good: 1.25, bad: .9, grudge: .5 }, talk: { blame: .7, praise: 1.6, need: 1.4, thanks: 2, grudge: .3 }, joke: .6 },
    stubborn: { vote: { grudge: 1.4, stubborn: 1.6 }, talk: { self: 1.5, disagree: 1.8, grudge: 2, agree: .6 }, joke: .6 }
  };
  function temperOf(v, me, salt) {
    const i = v.players.filter((p) => p.bot).findIndex((p) => p.id === me);
    const order = TEMPERS.map((x) => [chance(salt + "/temper/" + x), x]).sort((a, b) => a[0] - b[0]);
    return order[Math.max(0, i) % order.length][1];
  }
  const tasteOf = (salt, me, temper) => {
    const c = (k, a, b) => a + chance(salt + me + k) * (b - a), n = (temper && NATURE[temper].vote) || {};
    const own = { bad: c("b", .7, 1.3), good: c("g", .6, 1.3), useless: c("u", .5, 1.6), grudge: c("r", .4, 2), stubborn: c("s", .3, 2.2) };
    Object.keys(n).forEach((k) => { own[k] *= n[k]; });
    return own;
  };
  const MISTAKE = .1, WHIM = 1.4;

  /**
   * o: { salt, last, feel, spared }. last: whom this bot wanted out the time before. feel(id): what it thinks of somebody beyond the open cards.
   * spared(id): somebody it has just spoken up for; it does not vote for them while there is anybody else.
   */
  function choose(v, me, cands, o) {
    const salt = String((o && o.salt) || 0), at = [salt, me, v.round, v.done, v.vote && v.vote.kind].join("/");
    let list = cands.filter((id) => id !== me);
    if (!list.length) return null;
    const rest = o && o.spared ? list.filter((id) => !o.spared(id)) : list;
    if (rest.length) list = rest;
    if (chance(at + "/oops") < MISTAKE && !(o && o.sure)) return list[Math.floor(chance(at + "/who") * list.length)];
    const taste = tasteOf(salt, me, temperOf(v, me, salt));
    let best = null, top = -Infinity;
    list.forEach((id) => {
      const u = Math.min(1 - 1e-9, Math.max(1e-9, chance(at + "/" + id)));
      const s = suspicion(v, me, id, taste) + (o && o.feel ? o.feel(id) : 0) + (o && o.last === id ? taste.stubborn : 0) - Math.log(-Math.log(u)) * WHIM;
      if (s > top) { top = s; best = id; }
    });
    return best;
  }

  /* ---------- memory: what was said at this table. Only things everybody heard, so it gives nothing away ---------- */
  // talk: { pid, id, m, about, sign, round, phase, n }. sign: 1 against that person, -1 for them, 0 neither. n: how many cards of theirs were open.
  const fresh = () => ({ salt: Math.random(), talk: [], votes: {} });
  let mind = fresh();
  const reset = () => { mind = fresh(); };
  const keep = () => JSON.parse(JSON.stringify(mind));
  const recall = (m) => { mind = Object.assign(fresh(), m ? JSON.parse(JSON.stringify(m)) : {}); };
  const openCount = (p) => (p ? E.CATS.filter((c) => open(p, c)).length + openExtra(p).length : 0);
  function heard(l, s) {
    const p = l.about && s.players.find((x) => x.id === l.about);
    mind.talk.push({ pid: l.pid, id: l.id, m: l.m, about: l.about || null, sign: l.sign || 0, round: s.round, phase: s.phase, n: openCount(p) });
  }
  const temper = (s, id) => temperOf(s, id, String(mind.salt));
  /** What this bot last said for or against somebody. holds: that is still its word, nothing new has been opened since. */
  function stance(v, me, id) {
    const r = mind.talk.filter((x) => x.pid === me && x.about === id && x.sign).pop();
    return r ? { sign: r.sign, n: r.n, m: r.m, holds: r.round === v.round || openCount(v.players.find((p) => p.id === id)) <= r.n } : null;
  }
  /** Who spoke for or against this bot: the last time each of them did. */
  const aboutMe = (me, id) => (mind.talk.filter((x) => x.pid === id && x.about === me && x.sign).pop() || { sign: 0 }).sign;
  /** What a bot thinks of somebody beyond their open cards: they spoke against it, they keep many cards closed. */
  function mood(v, me, id) {
    const t = temper(v, me), n = NATURE[t], p = v.players.find((x) => x.id === id), g = aboutMe(me, id);
    return (g > 0 ? .8 : -.7 * (g < 0)) * (n.vote.grudge || 1) + (n.closed && v.round > 1 && p ? n.closed * Math.max(0, 5 - openCount(p)) : 0);
  }
  const feel = (v, me, id) => suspicion(v, me, id, tasteOf(String(mind.salt), me, temper(v, me))) + mood(v, me, id);
  const spared = (v, me, id) => { const st = stance(v, me, id); return !!st && st.holds && st.sign < 0; };
  const against = (v, me, id) => { const st = stance(v, me, id); return st && st.holds && st.sign > 0 ? 5 : 0; };

  function voteOf(v, me, cands) {
    const at = [v.round, v.done, v.vote.kind].join("/");
    let m = mind.votes[me];
    if (!m || m.at !== at) m = { at, target: null, last: m ? m.target : null };
    m.target = choose(v, me, cands, { salt: mind.salt, last: m.last, feel: (id) => mood(v, me, id) + against(v, me, id), spared: (id) => spared(v, me, id), sure: cands.some((id) => id !== me && against(v, me, id)) });
    mind.votes[me] = m;
    return m.target;
  }

  /* ---------- the person: age, sex and voice, from what lies open. The face on the screen belongs to the job ---------- */
  const ageGroup = (age) => (age <= 40 ? "young" : "old");
  /** { sex, age, from, to } or null while nothing is known. from, to: the ages it can be, as everybody can see. */
  function person(p) {
    const job = open(p, "profession"), bio = open(p, "biology"), who = job && PEOPLE[job.id];
    if (!who && !bio) return null;
    // the face can pass for some years: the middle of them counts, never the age that is still closed
    return { sex: who ? who.sex : bio.sex, age: ageGroup(who ? (who.age[0] + who.age[1]) / 2 : bio.age), from: bio ? bio.age : who.age[0], to: bio ? bio.age : who.age[1] };
  }
  /** Which recording fits: "w-young", "w-old", "m-young", "m-old", or null. It belongs to the face, so opening the age never changes it. */
  function voice(s, id) {
    const p = s.players.find((x) => x.id === id), x = p && person(p);
    return x ? (x.sex === "f" ? "w-" : "m-") + x.age : null;
  }
  /** A line of an age is only for somebody whose voice and open card both fit it. */
  const fitsAge = (l, x) => !l.age || (!!x && l.age === x.age && (x.from !== x.to || ageGroup(x.from) === l.age) && !(l.under && x.to > l.under) && !(l.over && x.from < l.over));

  /** The most or the least wanted gone; ties and close calls fall either way. */
  function ranked(v, me, list, sign) {
    let best = null, top = -Infinity;
    list.forEach((p) => { const s = sign * (feel(v, me, p.id) + against(v, me, p.id) - (spared(v, me, p.id) ? 6 : 0)) + Math.random(); if (s > top) { top = s; best = p; } });
    return best;
  }

  /* ---------- moves, and how long they take: long enough for people to see what happened ---------- */
  const WAIT = {
    briefing: [2000, 5000], revenge: [5000, 8000], choose: [7000, 10000], help: [9000, 14000], play: [4500, 7500], recount: [3500, 6000], // the host may go on after 8 s
    first: [3500, 5000],            // the turn has just moved
    next: [5000, 6500],             // the card just opened lies big on everybody's screen for 4 s
    talk: [6000, 10000], talkFirst: [3500, 6000], reply: [3800, 5200],      // the discussion: time to read, and to say something yourself
    chat: [2500, 4500],             // somebody wrote to a bot: it reads, then answers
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
          // a stamp does not contradict what this bot has said about that person
          if (x.bad || x.useless >= 1) { if (!spared(v, me, p.id)) cands.push({ p, c, kind: "liability" }); } else if (x.good >= 1.5 && !against(v, me, p.id)) cands.push({ p, c, kind: "useful" });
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
  const SIGN = { talk_danger: 1, talk_contagious: 1, talk_sick: 1, talk_useless: 1, change_bad: 1, grudge: 1, chat_who: 1, talk_useful: -1, change_good: -1, thanks: -1, chat_yes: -1 };
  const signOf = (m) => SIGN[m] || (m.startsWith("good_") ? -1 : 0);
  /** One line for this moment that fits this bot: its age, its temperament, and nothing said before in this game. Or null. */
  function lineFor(s, pid, m, said, r) {
    const x = person(s.players.find((q) => q.id === pid)), t = temper(s, pid);
    const list = LINES.filter((l) => l.m === m && !said.has(l.id) && fitsAge(l, x) && (!l.mood || l.mood === t))
      .map((l) => [l, (l.joke ? NATURE[t].joke : 1) * (l.age ? 1.6 : 1) * (l.mood ? 2.2 : 1)]);
    let at = r() * list.reduce((n, x) => n + x[1], 0);
    const got = list.find((q) => (at -= q[1]) <= 0) || list[list.length - 1];
    return got ? got[0].id : null;
  }
  const speech = (s, pid, m, said, r, more) => { const id = lineFor(s, pid, m, said, r); return id ? Object.assign({ pid, id, m, about: null, sign: signOf(m) }, more) : null; };
  const speaker = (s) => (s && s.phase === "defense" && s.defense ? s.defense.queue[s.defense.idx] : null);
  /** For, against, or nothing: what this bot thinks of somebody now. */
  const wants = (v, me, id) => { const f = feel(v, me, id); return f > .5 ? 1 : f < -.5 ? -1 : 0; };
  /** It said the opposite before, and a card has been opened since: "change_good", "change_bad" or null. */
  function changed(v, me, p) {
    const st = stance(v, me, p.id), w = wants(v, me, p.id);
    return st && w && w !== st.sign && openCount(p) > st.n ? (w > 0 ? "change_bad" : "change_good") : null;
  }

  /**
   * What one bot says about what has just happened, or null.
   * news: { events, intent, said }; said: the ids already used in this game. rng: () => 0..1
   * Returns { pid, id, m, about, sign, urgent }. urgent: not held back by somebody else having just spoken.
   */
  function line(before, after, news, rng) {
    const r = rng || Math.random, events = news.events || [], intent = news.intent || {}, said = new Set(news.said || []);
    const bot = (id) => after.players.find((p) => p.id === id && p.bot);
    const say = (pid, m, often, urgent, about) => {
      if (!bot(pid) || r() >= often) return null;
      const x = speech(after, pid, m, said, r, about ? { about } : null);
      return x && Object.assign(x, { urgent: !!urgent });
    };
    const has = (t) => events.filter((e) => e.t === t);
    // somebody who only watched: whoever has said least lately
    const lately = mind.talk.slice(-6), other = (ids) => {
      const list = after.players.filter((p) => p.bot && !p.out && !ids.includes(p.id)).map((p) => [lately.filter((x) => x.pid === p.id).length + r(), p.id]).sort((a, b) => a[0] - b[0]);
      return list.length ? list[0][1] : null;
    };
    let out = null;
    const first = (x) => { out = out || x; };
    const up = speaker(after);
    if (up && up !== speaker(before)) first(say(up, "defense", 1, true));
    has("verdict").forEach((e) => first(say(e.pid, "defense", 1, true)));
    has("react").forEach((e) => { if (e.on && e.kind === "liability") first(say(e.target, "accused", .8)); });
    has("cardPlayed").forEach((e) => { if (e.target && e.target !== e.pid) first(say(e.target, "accused", .9, true)); });
    if (after.phase === "end") return out;
    has("excluded").forEach((e) => first(say(other([e.pid]), "gone", .75, true)));
    has("tie").forEach((e) => first(say(other(e.ids || []), "tie", .8, true)));
    has("event").forEach((e) => {
      const more = after.capacity - before.capacity, m = more > 0 || ["cured", "helped"].includes(e.res) ? "event_good" : more < 0 || ["lost", "roomLost"].includes(e.res) ? "event_bad" : null;
      if (m) first(say(other(e.res === "lost" ? [e.pid] : []), m, .75, true));
    });
    if (has("eventStart").length) first(say(other([]), "event", .7, true));
    has("reveal").forEach((e) => {
      const p = after.players.find((x) => x.id === e.pid);
      if (out || p.out || r() >= .65) return;
      const who = after.players.filter((x) => x.bot && !x.out && x.id !== p.id && stance(after, x.id, p.id)).map((x) => ({ id: x.id, m: changed(E.viewFor(after, x.id), x.id, p) })).filter((x) => x.m);
      if (who.length) { const x = who[Math.floor(r() * who.length)]; first(say(x.id, x.m, 1, true, p.id)); }
    });
    has("reveal").forEach((e) => { if (e.why === "turn" || e.why === "timeout") first(say(e.pid, "open_" + e.cat, 1)); });
    has("cardPlayed").forEach((e) => first(say(other([e.pid, e.target]), "card", .6)));
    has("feature").forEach((e) => { const tags = E.tagsOf("feature", e.id); if (tags.length) first(say(other([]), tags.some((x) => x.charAt(0) === "-") ? "room_bad" : "room_good", .6)); });
    if (intent.type === "vote" && before !== after) first(say(intent.pid, "vote", .6));
    return out;
  }

  /* ---------- the discussion ---------- */
  const CHOSEN = 2;                  // at most so often one person is the subject of one discussion; once more for a bot when others agree or not
  const AREAS = ["med", "food", "build", "def", "sci"];
  /**
   * Everything this bot could say now about others, itself and the table: [{ m, about, sign, w }]. w: how much it wants to.
   * o: { subjects, thread }. thread: the last thing somebody said for or against somebody, to agree with or not.
   */
  function thoughts(v, me, o) {
    const t = temper(v, me), n = NATURE[t].talk, taste = tasteOf(String(mind.salt), me, t), needs = needsOf(v), all = covered(v, null), like = (k) => n[k] || 1;
    const out = [{ m: "talk_self", w: .6 * like("self") }, { m: "talk_table", w: .5 * like("table") }], subjects = o.subjects || {};
    const missing = needs.filter((x) => !all.has(x)), few = Math.min(1, 3 / v.players.filter((p) => !p.out && p.id !== me).length);     // a big table is no reason to ask more
    if (missing.length) out.push({ m: "talk_need", w: .3 * like("need") });
    missing.filter((x) => AREAS.includes(x)).forEach((x) => out.push({ m: "need_" + x, w: .7 * like("need") }));
    v.players.forEach((p) => {
      const times = subjects[p.id] || 0;
      if (p.out || p.id === me || times >= CHOSEN + (p.bot ? 1 : 0)) return;
      const less = 1 / (1 + 2 * times), st = stance(v, me, p.id), want = wants(v, me, p.id), add = (m, w, sign) => out.push({ m, about: p.id, sign: sign === undefined ? signOf(m) : sign, w: w * less });
      const got = covered(v, p.id), liar = fake(p), cards = openCards(p).map((c) => Object.assign({ tags: E.tagsOf(c.cat, c.id) }, weigh(c.cat, c.id, needs, got, liar), c));
      const tagged = (x) => cards.some((c) => c.tags.includes(x)), flip = changed(v, me, p), th = o.thread;
      // nobody is praised after blame or blamed after praise without a new card, and a word about it
      const firm = !st || st.sign === want;
      if (th && th.about === p.id && th.pid !== me) {
        if (want === th.sign && firm) add("agree", 1.4 * like("agree") * (1 + 2 * times), want);
        else if (feel(v, me, p.id) * th.sign < -.15 && (!st || st.sign === -th.sign)) add("disagree", 6 * like("disagree") * (1 + 2 * times), -th.sign);
      }
      if (times >= CHOSEN) return;
      if (flip) add(flip, 3);
      else if (firm && want > 0) {
        if (tagged("contagious")) add("talk_contagious", 1.4 * like("blame"));
        if (tagged("contagious") || tagged("danger")) add("talk_danger", 1.4 * like("blame"));
        else if (tagged("sick")) add("talk_sick", 1.1 * like("blame"));
        else if (!cards.some((c) => c.good) && cards.some((c) => c.cat === "profession" && c.useless)) add("talk_useless", 1.1 * like("blame"));
        if (aboutMe(me, p.id) > 0) add("grudge", .9 * like("grudge"));
      } else if (firm && want < 0) {
        // the area only this person covers; rooms count, a fake diploma does not
        const only = AREAS.filter((x) => needs.includes(x) && !got.has(x) && cards.some((c) => NEED_CATS.includes(c.cat) && !(c.cat === "profession" && liar) && c.tags.includes(x)));
        only.forEach((x) => add("good_" + x, 1.5 * taste.good * like("praise")));
        if (cards.some((c) => c.good >= 1.5)) add("talk_useful", (only.length ? .5 : 1.2) * taste.good * like("praise"));
      }
      // whoever stood up for a bot can count on it, unless that would be dangerous for everybody
      if (aboutMe(me, p.id) < 0 && !flip && (!st || st.sign < 0) && !tagged("contagious") && !tagged("danger") && feel(v, me, p.id) < 2.5) add("thanks", .9 * like("thanks"));
      if (v.round > 1 && !open(p, "health")) add("talk_health", .28 * like("ask") * few);
      if (v.round > 1 && E.CATS.filter((c) => !open(p, c)).length >= 4) add("talk_closed", .22 * like("ask") * few);
    });
    return out;
  }
  const draw = (list, r) => { let at = r() * list.reduce((n, x) => n + x.w, 0); return list.find((q) => (at -= q.w) <= 0) || list[list.length - 1]; };
  /** The next thing a bot says in a discussion, or null. see(id): the view of that player. news: { said }. */
  function discuss(s, see, news, rng) {
    const r = rng || Math.random, said = new Set(news.said || []), now = mind.talk.filter((x) => x.round === s.round && x.phase === "discuss"), last = now[now.length - 1];
    const alive = s.players.filter((p) => p.bot && !p.out), subjects = {}, spoke = {};
    if (!alive.length) return null;
    now.forEach((x) => { spoke[x.pid] = (spoke[x.pid] || 0) + 1; if (x.about) subjects[x.about] = (subjects[x.about] || 0) + 1; });
    if (last && last.about && last.about !== last.pid && alive.some((p) => p.id === last.about)) {
      const m = last.m === "talk_health" ? "reply_health" : last.m === "talk_closed" ? "reply_closed" : last.sign > 0 ? "reply_bad" : last.sign < 0 ? "reply_good" : null;
      const often = /agree$/.test(last.m) ? .35 : m === "reply_good" ? .5 : .75;
      const x = m && r() < often && speech(s, last.about, m, said, r);
      if (x) return x;
    }
    const thread = now.slice(-2).reverse().find((x) => x.about && x.sign) || null;
    // whoever has said least begins; nobody speaks twice in a row while there is somebody else
    const order = alive.map((p) => ({ p, k: (spoke[p.id] || 0) + (last && last.pid === p.id ? 9 : 0) + r() })).sort((a, b) => a.k - b.k);
    for (const { p } of order) {
      let list = thoughts(see(p.id), p.id, { subjects, thread });
      while (list.length) {
        const x = draw(list, r), l = speech(s, p.id, x.m, said, r, { about: x.about || null, sign: x.sign || 0 });
        if (l) return l;
        list = list.filter((q) => q.m !== x.m);
      }
    }
    return null;
  }

  /* ---------- the chat: simple words, Uzbek in both alphabets and English ---------- */
  const CYR = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "s", ч: "ch", ш: "sh", щ: "sh", ъ: "", ь: "", ы: "i", э: "e", ю: "yu", я: "ya", ў: "o'", қ: "q", ғ: "g'", ҳ: "h" };
  const plain = (s) => String(s || "").toLowerCase().replace(/[а-яёўқғҳ]/g, (c) => (c in CYR ? CYR[c] : c)).replace(/[ʻʼ‘’`´]/g, "'").replace(/[^\p{L}\p{N}'?-]+/gu, " ").replace(/\?/g, " ? ").replace(/\s+/g, " ").trim();
  const ENDING = /^(-|'?s$|jon|xon|aka|opa|ni|ning|ga|da|dan|chi|mi|niki)+$/;
  const ASK = {
    voted: /\b(kimga|kimni)\b.*\b(ovoz ber(ding|dingiz|gan)|tanlading)|who did you vote/,
    who: /\b(kimni|kimga|kim)\b.*\b(chiqar|chiqsin|chiqadi|ovoz|haydа|hayda|ketsin|ketadi|ketishi)|\bwho\b.*\b(out|vote|kick|leave|leaves|go|goes|throw)\b/,
    keep: /\b(meni|menga|mani|manga)\b.*\b(qoldir|saqla|chiqarma|ovoz berma|tegma)|\b(keep|save|spare) me\b|\b(don't|dont|do not) (vote|throw|kick)( out)?( for)? me\b/,
    what: /\b(nima dey|nima deb o'yla|fikring|what do you think|your opinion|qanday odam)/,
    about: /\b(haqida|to'g'risida|about)\b/,
    card: /\b(och(ing|sang|chi|ib|gin)?|ko'rsat\w*|kartang\w*|open|show|reveal|your card\w*)\b/,
    why: /\b(nega|nimaga|nima uchun|why)\b/,
    blame: /\b(xavfli|yolg'on|aldama|aldayap|foydasiz|keraksiz|shubhali|yomon|ketsin|chiqaramiz|danger|liar|lying|lies|useless|suspicious|vote out|get out|ishonma|don't trust|dont trust)/,
    praise: /\b(zo'r|yaxshi|aqlli|qoyil|barakalla|kerakli|foydali|good|great|smart|nice|useful|love)/,
    thanks: /\b(rahmat|tashakkur|thanks|thank you|thx)\b/,
    fine: /\b(qalay\w*|qaley\w*|ahvol\w*|yaxshimi\w*|how are you)/,
    bot: /\b(bot(mi\w*|misan|misiz)?|robot\w*|odammi\w*|sun'iy|are you (real|human|ai))\b/,
    hello: /\b(salom|assalom\w*|hello|hi|hey)(?![-\w'])/
  };
  const CARD_WORDS = { profession: /\b(kasb|ishing|job|profession|work)/, biology: /\b(yosh(ing|ingiz)\b|necha yosh|age\b|how old|biolog)/, health: /\b(sog'li|salomatli|kasalmi|health|sick\b|ill\b)/, hobby: /\b(xobbi|hobby)/, phobia: /\b(fobiya|qo'rq|phobia|afraid)/, baggage: /\b(yuking|yuk\b|sumka|baggage|bag\b)/, fact: /\b(siring|sir\b|secret)/, trait: /\b(fe'l|xarakter|character)/ };
  /** Who is named in a message and what it is about. */
  function understand(s, text) {
    const said = plain(text), words = said.split(" "), named = [];
    words.forEach((w, i) => s.players.forEach((p) => {
      const [name, n] = plain(p.name).split(" ");
      if (!name || name.length < 2 || named.some((x) => x.id === p.id) || !w.startsWith(name) || (w !== name && !ENDING.test(w.slice(name.length)))) return;
      if (n && words[i + 1] !== n) return;                                   // "Rustam 2" is somebody else
      named.push({ id: p.id, at: i, about: /^(haqida|to'g'risida)$/.test(words[i + 1] || "") || words[i - 1] === "about" });
    }));
    const is = {}; Object.keys(ASK).forEach((k) => { is[k] = ASK[k].test(said); });
    return { said, named, is, asks: said.includes("?"), cat: Object.keys(CARD_WORDS).find((c) => CARD_WORDS[c].test(said)) || null };
  }
  /** Which bot answers, and about whom: { pid, about, u } or null when the message is not for a bot. */
  function meant(s, from, text) {
    if (!s || ["end", "briefing"].includes(s.phase)) return null;
    const u = understand(s, text), alive = (id) => s.players.find((p) => p.id === id && !p.out), bot = (x) => { const p = alive(x.id); return p && p.bot && p.id !== from; };
    const subject = u.named.find((x) => x.about && alive(x.id)), to = u.named.filter((x) => x !== subject).find(bot);
    if (to) { const about = subject || u.named.find((x) => x !== to && alive(x.id) && u.is.what); return { pid: to.id, about: about ? about.id : null, u }; }
    if (subject && (u.is.what || u.asks)) return { pid: null, about: subject.id, u };
    if (!u.named.length && (u.is.who || u.is.voted || (u.is.hello && u.said.split(" ").length <= 3))) return { pid: null, about: null, u };
    return null;
  }
  const asks = (s, from, text) => !!meant(s, from, text);
  /** The bots remember who wrote for or against them, like everything else said at the table. */
  function overheard(s, from, text) {
    const x = s && !["end", "briefing"].includes(s.phase) ? understand(s, text) : null, sign = x && (x.is.blame ? 1 : x.is.praise ? -1 : 0), p = sign && x.named.length === 1 && s.players.find((q) => q.id === x.named[0].id);
    if (p && p.bot && !p.out && p.id !== from) heard({ pid: from, id: null, m: "chat", about: p.id, sign }, Object.assign({}, s, { phase: "chat" }));
  }
  /** q: { from, text, said }. Returns { pid, id, m, about, sign, to } or null. */
  function answer(s, see, q, rng) {
    const r = rng || Math.random, a = meant(s, q.from, q.text), said = new Set(q.said || []);
    if (!a) return null;
    const bots = s.players.filter((p) => p.bot && !p.out && p.id !== a.about && p.id !== q.from);
    if (!a.pid && !bots.length) return null;
    const pid = a.pid || bots[Math.floor(r() * bots.length)].id, v = see(pid), self = s.players.find((p) => p.id === pid), is = a.u.is;
    const say = (m, about, sign) => speech(s, pid, m, said, r, { about: about || null, sign: sign === undefined ? signOf(m) : sign, to: q.from }), unsure = () => say("chat_unsure") || say("talk_table");
    /** Its view of one person, in one line, the same view it votes with. */
    const opinion = (id) => {
      // a closed card is a reason to doubt somebody, when nothing that is open speaks for or against them
      const doubt = feel(v, pid, id) > 0, list = thoughts(v, pid, {}).filter((x) => x.about === id && (x.sign || doubt)).sort((x, y) => !!y.sign - !!x.sign || y.w - x.w);
      for (const x of list) { const l = say(x.m, id, x.sign); if (l) return l; }
      return null;
    };
    if (["vote", "defense", "result"].includes(s.phase) && (is.voted || is.who || is.keep || a.about)) return say("chat_secret") || unsure();
    if (is.voted) return say("chat_secret") || unsure();
    if (a.about) return opinion(a.about) || unsure();
    if (is.who) {
      const list = v.players.filter((p) => !p.out && p.id !== pid && !spared(v, pid, p.id)).map((p) => ({ id: p.id, f: feel(v, pid, p.id) + against(v, pid, p.id) })).sort((x, y) => y.f - x.f);
      return (list.length && list[0].f > .5 && say("chat_who", list[0].id)) || unsure();
    }
    if (is.keep) {
      const p = v.players.find((x) => x.id === q.from);
      if (!p || p.out) return unsure();
      const st = stance(v, pid, p.id), yes = !against(v, pid, p.id) && (st && st.holds ? st.sign < 0 : feel(v, pid, p.id) < .3);
      return say(yes ? "chat_yes" : "chat_no", yes ? p.id : null) || unsure();
    }
    if (a.u.cat && (is.card || a.u.asks || a.u.said.split(" ").length <= 4)) return self.cards[a.u.cat].rev ? say("chat_open") || unsure() : (a.u.cat === "health" && say("reply_health")) || say("reply_closed") || unsure();
    if (is.card) return say("reply_closed") || unsure();
    if (is.why) { const last = mind.talk.filter((x) => x.pid === pid && x.about && x.sign).pop(); return (last && s.players.some((p) => p.id === last.about && !p.out) && opinion(last.about)) || unsure(); }
    if (is.bot) return say("chat_bot") || unsure();
    if (is.fine) return say("chat_fine") || unsure();
    if (is.blame) return say("reply_bad") || unsure();
    if (is.thanks) return say("chat_thanks") || unsure();
    if (is.praise) return say("reply_good") || unsure();
    if (is.hello) return say("chat_hello") || unsure();
    if (is.what) { const list = thoughts(v, pid, {}).filter((x) => x.sign); return (list.length && opinion(draw(list, r).about)) || unsure(); }
    return a.pid && (a.u.asks || a.u.named[0].at === 0) ? unsure() : null;
  }
  const pause = (k) => Math.max(30, Math.round(wait(k) / SPEED));

  return { decide, situation, line, discuss, answer, asks, overheard, heard, keep, recall, temper, voice, pause, suspicion, choose, reset, speed: SPEED, WAIT, TEMPERS };
});

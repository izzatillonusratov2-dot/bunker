/*
 * BUNKER — game engine. Pure logic, no DOM. Works in the browser and in Node.
 * createGame(players, settings, rng) -> state
 * apply(state, intent, now, rng)     -> { state, events }
 * viewFor(state, playerId)           -> what that player is allowed to see
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory(require("../content/deck.js"), require("../content/people.js"));
  else root.BUNKER_ENGINE = factory(root.BUNKER_DECK, root.BUNKER_PEOPLE);
})(typeof window !== "undefined" ? window : globalThis, function (DECK, PEOPLE) {
  "use strict";

  const CATS = ["profession", "biology", "health", "hobby", "phobia", "baggage", "fact", "trait"];
  const POOL = { profession: "professions", health: "health", hobby: "hobbies", phobia: "phobias", baggage: "baggage", fact: "facts", trait: "traits" };
  const NEED_CATS = ["profession", "hobby", "baggage", "fact"];
  const USEFUL = ["med", "food", "build", "def", "sci", "morale"];

  const DEFAULTS = {
    turnTime: 60, discussTime: 120, voteTime: 60, defenseTime: 30,
    resultTime: 8, revengeTime: 30, briefingTime: 75, eventTime: 20, actions: true,
    events: false, // the host switches them on (js/host.js); games saved before there were events go on without
    timers: false // false: the host drives the game and phases never expire on their own
  };
  const IDLE_MS = 60000; // without timers: how long a silent player is waited for before the host gets another choice

  /* ---------- rng ---------- */
  function makeRng(seed) {
    let s = (seed >>> 0) || 1;
    const f = function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.getState = () => s;
    f.setState = (v) => { s = v >>> 0; };
    return f;
  }
  const rint = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
  const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
  function shuffle(rng, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const clone = (o) => JSON.parse(JSON.stringify(o));

  /* ---------- deck lookups ---------- */
  function cardDef(cat, id) {
    if (cat === "baggage" && id === DECK.emptyBaggage.id) return DECK.emptyBaggage;
    if (cat === "action") return DECK.actions.find((c) => c.id === id) || null;
    if (cat === "feature") return DECK.bunkerFeatures.find((c) => c.id === id) || null;
    if (cat === "event") return DECK.events.find((c) => c.id === id) || null;
    if (cat === "catastrophe") return DECK.catastrophes.find((c) => c.id === id) || null;
    const pool = DECK[POOL[cat]];
    return pool ? pool.find((c) => c.id === id) || null : null;
  }
  const tagsOf = (cat, id) => { const d = cardDef(cat, id); return (d && d.t) || []; };

  /* ---------- schedule ---------- */
  // Spread `need` exclusions over `rounds` (array of round numbers), extras go to the later rounds.
  function spread(need, rounds) {
    const out = {};
    const k = rounds.length;
    if (!k) return out;
    const base = Math.floor(need / k), extra = need % k;
    rounds.forEach((r, i) => { out[r] = base + (i >= k - extra ? 1 : 0); });
    return out;
  }
  function computeSchedule(players, capacity) {
    const E = Math.max(0, players - capacity);
    const R = Math.min(5, E + 1);
    const rounds = [];
    for (let r = 2; r <= R; r++) rounds.push(r);
    const alloc = spread(E, rounds);
    const sched = [];
    for (let r = 1; r <= R; r++) sched.push(alloc[r] || 0);
    return { R, sched }; // sched[0] is round 1
  }

  /* ---------- biology ---------- */
  // Every profession has one 3D person, so sex and age always follow the profession card.
  // The sex is still drawn first, 50/50: the men have more professions, and drawing the
  // profession first would leave fewer tables with a couple who can have children.
  const ageFor = (rng, job) => rint(rng, PEOPLE[job].age[0], PEOPLE[job].age[1]);
  // Some professions share a person. Whoever is at the table is there only once.
  const faceOf = (job) => PEOPLE[job].as || job;
  const freeFace = (dealt, job) => !dealt.some((d) => faceOf(d) === faceOf(job));
  const ageGap = (age, job) => Math.max(PEOPLE[job].age[0] - age, age - PEOPLE[job].age[1], 0);
  function reproCapable(p) {
    const b = p.cards.biology;
    if (tagsOf("health", p.cards.health.id).includes("norepro")) return false;
    if (b.sex === "f") return b.age >= 18 && b.age <= 45;
    return b.age >= 18 && b.age <= 60;
  }

  /* ---------- create ---------- */
  /** Cards of the last games come back last: first those not in `seen` (newest first), then the oldest of them. */
  function rested(pool, seen) {
    if (!seen || !seen.length) return pool;
    const fresh = pool.filter((x) => !seen.includes(x.id));
    if (fresh.length) return fresh;
    return pool.slice().sort((a, b) => seen.indexOf(b.id) - seen.indexOf(a.id)).slice(0, Math.max(1, Math.ceil(pool.length / 3)));
  }
  /** The new list of seen cards after a game: { profession: [ids, newest first], ..., room: [ids] }. */
  function seenAfter(seen, game) {
    const out = {}, now = Object.assign({ room: game.features.map((f) => f.id) }, game.dealt);
    Object.keys(now).forEach((c) => {
      const old = seen && Array.isArray(seen[c]) ? seen[c] : [];
      out[c] = now[c].concat(old.filter((id) => !now[c].includes(id)));
    });
    return out;
  }
  /** False for a saved game with cards this version no longer has. */
  function knownCards(game) {
    const has = (list, id) => list.some((x) => x.id === id);
    return game.features.every((f) => has(DECK.bunkerFeatures, f.id)) &&
      game.players.every((p) => Object.keys(POOL).every((c) => p.cards[c].id === "nothing" || has(DECK[POOL[c]], p.cards[c].id)));
  }

  function createGame(players, settings, rng, seen) {
    const st = Object.assign({}, DEFAULTS, settings || {});
    const cat = pick(rng, DECK.catastrophes);
    const years = rint(rng, cat.years[0], cat.years[1]);
    const capacity = Math.floor(players.length / 2);
    const { R, sched } = computeSchedule(players.length, capacity);
    const seenOf = (c) => (seen && Array.isArray(seen[c]) ? seen[c] : []);
    const newRooms = rested(DECK.bunkerFeatures, seenOf("room"));
    const rooms = newRooms.length >= 5 ? newRooms : newRooms.concat(rested(DECK.bunkerFeatures.filter((f) => !newRooms.includes(f)), seenOf("room")));
    const features = shuffle(rng, rooms).slice(0, 5).map((f) => ({ id: f.id, rev: false }));
    const dealt = {};
    Object.keys(POOL).forEach((c) => { dealt[c] = []; });

    const poolFor = (c, sex) => DECK[POOL[c]].filter((x) => !dealt[c].includes(x.id) && (!x.sex || x.sex === sex) &&
        (c !== "profession" || (PEOPLE[x.id].sex === sex && freeFace(dealt[c], x.id))));
    // Everybody gets one or two funny cards, the rest say plainly what the person has: something to laugh about, a lot to argue about.
    const funnyFor = (sex) => shuffle(rng, Object.keys(POOL).filter((c) => poolFor(c, sex).some((x) => x.joke))).slice(0, 1 + Math.floor(rng() * 2));
    const draw = (c, sex, funny) => {
      const all = poolFor(c, sex), kind = all.filter((x) => !!x.joke === funny), pool = rested(kind.length ? kind : all, seenOf(c));
      if (!pool.length) return null;
      const card = pick(rng, pool);
      dealt[c].push(card.id);
      return card.id;
    };

    const actionIds = shuffle(rng, DECK.actions.map((a) => a.id));
    const ps = players.map((pl, i) => {
      const sex = rng() < 0.5 ? "m" : "f";
      const cards = {}, funny = funnyFor(sex);
      CATS.forEach((c) => {
        cards[c] = c === "biology" ? { sex, age: ageFor(rng, cards.profession.id), rev: false } : { id: draw(c, sex, funny.includes(c)), rev: false };
      });
      const action = st.actions && i < actionIds.length ? { id: actionIds[i], used: false, rev: false } : null;
      return { id: pl.id, name: pl.name, bot: !!pl.bot, seat: i, cards, action, extra: [], out: false, outHow: null, outRound: null };
    });

    return {
      v: 1, settings: st, catastrophe: cat.id, years, features,
      baseCapacity: capacity, capacity, extraBeds: 0,
      players: ps, round: 0, totalRounds: R, sched, done: 0,
      phase: "briefing", deadline: null, paused: false, remaining: null,
      ready: [], offline: [], turn: null, turnOrder: [], turnIdx: 0,
      vote: null, defense: null, result: null, revenge: null,
      effects: { immune: [], double: [], muted: [], secret: false },
      event: null, eventsUsed: [],
      peeks: [], reactions: [], since: 0, waited: false, dealt, log: [], ending: null, seq: 0, lastNote: null
    };
  }

  /* ---------- helpers on state ---------- */
  class GameError extends Error { constructor(key) { super(key); this.key = key; this.bunker = true; } }
  const fail = (key) => { throw new GameError(key); };
  const P = (s, id) => s.players.find((p) => p.id === id);
  const inside = (s) => s.players.filter((p) => !p.out);
  const insideIds = (s) => inside(s).map((p) => p.id);
  const hiddenCats = (p) => CATS.filter((c) => p.cards[c] && !p.cards[c].rev);

  function setDeadline(c, ms) {
    const s = c.s;
    if (!s.settings.timers) { s.deadline = null; s.remaining = null; return; }
    if (s.paused) { s.remaining = ms; s.deadline = null; }
    else { s.deadline = c.now + ms; s.remaining = null; }
  }
  function logPush(c, e) {
    c.s.seq++;
    c.s.log.push(Object.assign({ n: c.s.seq, round: c.s.round }, e));
    if (c.s.log.length > 40) c.s.log.shift();
    c.ev.push(e);
  }

  function revealCard(c, p, cat, why) {
    if (!p.cards[cat] || p.cards[cat].rev) return false;
    p.cards[cat].rev = true;
    logPush(c, { t: "reveal", pid: p.id, cat, why: why || "turn" });
    return true;
  }
  function revealFeature(c, why) {
    const f = c.s.features.find((x) => !x.rev);
    if (!f) return false;
    f.rev = true;
    logPush(c, why ? { t: "feature", id: f.id, why } : { t: "feature", id: f.id });
    return true;
  }

  /* ---------- waiting for players ---------- */
  // The wait starts again whenever the thing being waited for starts or shows a sign of life.
  const stir = (c) => { c.s.since = c.now; c.s.waited = false; };
  const human = (s, p) => !p.bot && !p.out && !s.offline.includes(p.id);
  /** The player at the table who still has to open a card. Bots and absent players are never waited for. */
  function owes(s) {
    if (s.phase !== "reveal" || !s.turn) return null;
    const p = P(s, s.turn.pid);
    return p && human(s, p) && s.turn.count < s.turn.required && hiddenCats(p).length ? p : null;
  }
  /** Who was voted out and still has to take somebody along. They are outside, so human() does not fit them. */
  function picker(s) {
    const p = s.phase === "revenge" && s.revenge && P(s, s.revenge.pid);
    return p && !p.bot && !s.offline.includes(p.id) ? p : null;
  }
  /** Who may still vote and has not. */
  const missingVoters = (s) => (s.phase === "vote" && s.vote ? eligibleVoters(s).filter((id) => !s.vote.votes[id] && s.vote.candidates.some((x) => x !== id)) : []);
  // Closing a vote nobody has cast would throw somebody out at random.
  const noVoteYet = (s) => !Object.keys(s.vote.votes).length && missingVoters(s).some((id) => !P(s, id).bot);
  // Special cards need a moment before the host moves on. It may only depend on what everybody knows,
  // never on who holds which card.
  function cardsMayWait(s) {
    if (!s.settings.actions || !inside(s).some((p) => human(s, p))) return false;
    if (s.phase === "discuss") return remainingThisRound(s) > 0;
    return s.phase === "result" && !s.players.some((p) => p.action && p.action.id === "revote" && (p.action.used || p.action.rev));
  }
  /** Without timers: when a "tick" is due that gives the host something new to press. null: never. */
  function dueAt(s) {
    if (s.settings.timers || s.waited) return null;
    if (owes(s)) return s.since + IDLE_MS;
    if (s.phase === "event") return s.since + eventHold(s);
    if (s.phase === "vote" && s.vote && noVoteYet(s)) return s.since + IDLE_MS;
    if (picker(s)) return s.since + IDLE_MS;
    if (cardsMayWait(s)) return s.since + s.settings.resultTime * 1000;
    return null;
  }

  /* ---------- schedule recompute ---------- */
  // ballot: a vote is under way and will go on, so one of the people too many still leaves in this round
  function recompute(c, ballot) {
    const s = c.s;
    const need = inside(s).length - s.capacity;
    if (need <= 0) { toEnding(c); return; }
    const rounds = [];
    for (let r = Math.max(2, s.round); r <= s.totalRounds; r++) rounds.push(r);
    if (!rounds.length) rounds.push(Math.max(2, s.round));
    let alloc = spread(need, rounds);
    if (ballot && rounds[0] === s.round && !alloc[s.round]) alloc = Object.assign(spread(need - 1, rounds.slice(1)), { [s.round]: 1 });
    for (let r = 1; r <= Math.max(s.totalRounds, rounds[rounds.length - 1]); r++) {
      if (r < s.round) continue;
      const base = r === s.round ? s.done : 0;
      s.sched[r - 1] = base + (alloc[r] || 0);
    }
  }
  const remainingThisRound = (s) => (s.sched[s.round - 1] || 0) - s.done;

  /* ---------- flow ---------- */
  function startRound(c, r) {
    const s = c.s;
    s.round = r; s.done = 0;
    s.effects = { immune: [], double: [], muted: [], secret: false };
    s.vote = null; s.defense = null; s.result = null; s.revenge = null; s.event = null;
    if (inside(s).length <= s.capacity) { toEnding(c); return; }
    revealFeature(c);
    const n = s.players.length;
    const start = (r - 1) % n;
    const order = [];
    for (let i = 0; i < n; i++) { const p = s.players[(start + i) % n]; if (!p.out) order.push(p.id); }
    s.turnOrder = order; s.turnIdx = 0;
    c.ev.push({ t: "round", round: r });
    if (!startEvent(c)) startTurn(c);
  }

  /* ---------- events: from round 2 a card for everybody, before the reveals ----------
   * content/deck.js lists them. A kind says when the card may come (options: every way it could go now, none: not now),
   * what it does, and, when somebody has to choose, what happens if they do not.
   * Whether a card may come depends only on what everybody can see: a hidden card must not give itself away by an event.
   *   s.event = { id, stage: ask | done, pid, target, cat, cands, opened: [{pid, cat}], res, then, beds, room } */
  const turnsLeft = (s) => s.totalRounds - s.round + 1; // turns everybody still has, this round included
  const mayOpen = (s, p) => hiddenCats(p).length > turnsLeft(s); // after losing one card there is still one for every turn
  const hides = (p, cat) => !!p.cards[cat] && !p.cards[cat].rev;
  const present = (s) => inside(s).filter((p) => !s.offline.includes(p.id));
  const voteAhead = (s) => remainingThisRound(s) > 0;
  const openBag = (p) => p.cards.baggage.rev && p.cards.baggage.id !== DECK.emptyBaggage.id;
  const each = (list) => list.map((p) => ({ pid: p.id }));
  const usefulRoom = (f) => f.rev && !f.gone && tagsOf("feature", f.id).some((x) => USEFUL.includes(x));
  /** Beds may only change once in each direction, and only while at most two people go in one round. */
  function bedsFit(s, n) {
    const beds = s.capacity + n, need = inside(s).length - beds, k = Math.max(1, turnsLeft(s));
    if (n < 0) return s.extraBeds >= 0 && beds >= 2 && Math.ceil(need / k) <= 2;
    return s.extraBeds <= 0 && need >= 1 && (need >= 2 || k === 1);
  }
  /** The oldest or the youngest, but only among those whose age is on the table. */
  function byAge(s, sign) {
    const known = inside(s).filter((p) => p.cards.biology.rev), ages = known.map((p) => sign * p.cards.biology.age);
    return known.length < 2 ? [] : known.filter((p) => sign * p.cards.biology.age === Math.max(...ages));
  }
  const whoFor = (s, d) => (d.who === "oldest" ? byAge(s, 1) : d.who === "youngest" ? byAge(s, -1) : inside(s)).filter((p) => !s.offline.includes(p.id));
  /** Your cards that would help. A diploma everybody knows to be fake helps nobody. */
  function helpCats(p, tag) {
    const fact = p.cards.fact, fake = fact && fact.rev && (cardDef("fact", fact.id) || {}).fx === "fakeDiploma";
    return CATS.filter((cat) => cat !== "biology" && p.cards[cat] && !(cat === "profession" && fake) && tagsOf(cat, p.cards[cat].id).includes(tag));
  }

  function eventOpen(c, p, cat, quiet) {
    if (!hides(p, cat)) return;
    if (quiet) { p.cards[cat].rev = true; c.ev.push({ t: "reveal", pid: p.id, cat, why: "event" }); } else revealCard(c, p, cat, "event");
    c.s.event.opened.push({ pid: p.id, cat });
  }
  const allOpen = (c, cat) => { c.s.event.cat = cat; inside(c.s).forEach((p) => eventOpen(c, p, cat, true)); };
  const showOpen = (c, ps, cat) => ps.forEach((p) => { if (p.cards[cat].rev) c.s.event.opened.push({ pid: p.id, cat }); });
  function changeBeds(c, n) { const s = c.s; s.capacity += n; s.extraBeds += n; s.event.beds = s.capacity; recompute(c); }
  const once = (list, id) => { if (!list.includes(id)) list.push(id); };

  // What everybody loses when nobody helps. can: only a loss that is possible now.
  const LOSS = {
    open: { can: (s, d) => inside(s).filter((p) => hides(p, d.cat)).length >= 2, run(c, d) { allOpen(c, d.cat); return "all"; } },
    beds: { can: (s) => bedsFit(s, -1), run(c) { changeBeds(c, -1); return "beds"; } },
    room: { can: (s) => s.features.some(usefulRoom), run(c) { const f = pick(c.rng, c.s.features.filter(usefulRoom)); f.gone = true; c.s.event.room = f.id; return "roomLost"; } },
    secret: { can: () => true, run(c) { c.s.effects.secret = true; return "secret"; } }
  };

  const KINDS = {
    all: {
      options(s, d) { const ps = inside(s).filter((p) => hides(p, d.cat)); return ps.length >= 2 && ps.length * 2 >= inside(s).length && ps.every((p) => mayOpen(s, p)) ? [{}] : []; },
      run(c, d) { allOpen(c, d.cat); return "all"; }
    },
    swap: { // two neighbours; at least one of the two cards is open, so that everybody sees something happen
      options(s, d) {
        const ps = inside(s), cat = d.cat, out = [];
        ps.forEach((a, i) => {
          const b = ps[(i + 1) % ps.length];
          if (a === b || (ps.length === 2 && i) || (hides(a, cat) && hides(b, cat))) return;
          const opens = hides(a, cat) ? a : hides(b, cat) ? b : null; // the open card moves to the one who still hid theirs
          if (!opens || mayOpen(s, opens)) out.push({ pid: a.id, target: b.id });
        });
        return out;
      },
      run(c, d, e) { const a = P(c.s, e.pid), b = P(c.s, e.target); fxSwap(a, b, d.cat); showOpen(c, [a, b], d.cat); return "swap"; }
    },
    rotate: {
      options(s, d) {
        const ps = inside(s), n = ps.length;
        return n > 2 && ps.some((p) => !hides(p, d.cat)) && ps.every((p, i) => !hides(p, d.cat) || hides(ps[(i - 1 + n) % n], d.cat) || mayOpen(s, p)) ? [{}] : [];
      },
      run(c, d) { fxRotate(c.s, d.cat); showOpen(c, inside(c.s), d.cat); return "rotate"; }
    },
    leak: {
      options: (s) => each(inside(s).filter((p) => mayOpen(s, p))),
      run(c, d, e) { const p = P(c.s, e.pid); e.cat = pick(c.rng, hiddenCats(p)); eventOpen(c, p, e.cat); return "opened"; }
    },
    secret: { options: (s) => (voteAhead(s) ? [{}] : []), run(c) { c.s.effects.secret = true; return "secret"; } },
    double: { options: (s, d) => (voteAhead(s) ? each(whoFor(s, d)) : []), run(c, d, e) { once(c.s.effects.double, e.pid); return "double"; } },
    mute: { options: (s) => (voteAhead(s) && present(s).length > 2 ? each(present(s)) : []), run(c, d, e) { once(c.s.effects.muted, e.pid); return "mute"; } },
    beds: { options: (s, d) => (bedsFit(s, d.n) ? [{}] : []), run(c, d) { changeBeds(c, d.n); return "beds"; } },
    room: { options: (s) => (s.features.filter((f) => !f.rev).length > s.totalRounds - s.round ? [{}] : []), run(c, d, e) { e.room = c.s.features.find((f) => !f.rev).id; revealFeature(c, "event"); return "roomFound"; } },
    newbag: {
      options: (s) => (freshCards(s, "baggage", null).length ? each(inside(s).filter(openBag)) : []),
      run(c, d, e) { const p = P(c.s, e.pid); fxReroll(c, p, "baggage"); showOpen(c, [p], "baggage"); return "newbag"; }
    },
    cure: {
      options: (s) => each(inside(s).filter((p) => p.cards.health.rev && tagsOf("health", p.cards.health.id).some((x) => x === "sick" || x === "contagious"))),
      run(c, d, e) { const p = P(c.s, e.pid); fxCure(p); showOpen(c, [p], "health"); return "cured"; }
    },
    lose: { options: (s) => each(inside(s).filter(openBag)), run(c, d, e) { P(c.s, e.pid).cards.baggage = { id: DECK.emptyBaggage.id, rev: true }; return "lost"; } },

    /* somebody has to choose */
    one: {
      options: (s, d) => each(whoFor(s, d).filter((p) => mayOpen(s, p))),
      answer(c, d, e, p, it) {
        if (!CATS.includes(it.cat) || !hides(p, it.cat)) fail("badTarget");
        e.cat = it.cat; eventOpen(c, p, it.cat); return "opened";
      },
      auto: (c, d, e, p) => ({ cat: pick(c.rng, hiddenCats(p)) })
    },
    point: {
      options: (s) => present(s).map((p) => ({ pid: p.id, cands: inside(s).filter((x) => x !== p && mayOpen(s, x)).map((x) => x.id) })).filter((o) => o.cands.length >= 2),
      answer(c, d, e, p, it) {
        const t = chosen(c.s, e, it), cat = pick(c.rng, hiddenCats(t));
        e.target = t.id; e.cat = cat; eventOpen(c, t, cat); return "picked";
      },
      auto: (c, d, e) => ({ target: pick(c.rng, eventCands(c.s)) })
    },
    shield: {
      options: (s) => (voteAhead(s) ? present(s).map((p) => ({ pid: p.id, cands: insideIds(s).filter((id) => id !== p.id) })).filter((o) => o.cands.length >= 2) : []),
      answer(c, d, e, p, it) { const t = chosen(c.s, e, it); e.target = t.id; once(c.s.effects.immune, t.id); return "shield"; },
      auto: (c, d, e) => ({ target: pick(c.rng, eventCands(c.s)) })
    },
    solve: { // the first who shows a card that helps is safe; nobody: everybody loses something
      options: (s, d) => (voteAhead(s) && inside(s).every((p) => mayOpen(s, p)) && LOSS[d.loss].can(s, d) ? [{}] : []),
      answer(c, d, e, p, it) {
        if (!helpCats(p, d.tag).includes(it.cat)) fail("badTarget");
        e.pid = p.id; e.cat = it.cat;
        if (hides(p, it.cat)) eventOpen(c, p, it.cat); else e.opened.push({ pid: p.id, cat: it.cat });
        once(c.s.effects.immune, p.id); return "helped";
      }
    }
  };
  const eventCands = (s) => (s.event.cands || []).filter((id) => !P(s, id).out);
  function chosen(s, e, it) { if (!eventCands(s).includes(it.target)) fail("badTarget"); return P(s, it.target); }

  /** Lays the next event on the table. false: there is none for this round. */
  function startEvent(c) {
    const s = c.s;
    if (!s.settings.events || s.round < 2) return false;
    const used = s.eventsUsed || (s.eventsUsed = []), kindOf = (id) => cardDef("event", id).kind, rooms = s.features.filter((f) => f.rev && !f.gone).map((f) => f.id);
    const tied = (d) => (d.cats || []).includes(s.catastrophe) || (d.rooms || []).some((id) => rooms.includes(id));
    let list = DECK.events.filter((d) => !used.includes(d.id) && (!d.only || tied(d))).map((d) => ({ d, options: KINDS[d.kind].options(s, d) })).filter((x) => x.options.length);
    if (!list.length) return false;
    const other = list.filter((x) => !used.some((id) => kindOf(id) === x.d.kind));
    if (other.length) list = other;
    // cards that belong to this catastrophe or to a room that was found come three times as often
    const bag = list.flatMap((x) => (tied(x.d) ? [x, x, x] : [x])), { d, options } = pick(c.rng, bag), o = pick(c.rng, options), kind = KINDS[d.kind];
    used.push(d.id);
    s.phase = "event"; s.turn = null;
    s.event = { id: d.id, stage: "ask", pid: o.pid || null, target: o.target || null, cat: d.cat || null, cands: o.cands || null, opened: [], res: null, then: null, beds: null, room: null };
    c.ev.push({ t: "eventStart", id: d.id });
    if (kind.run) endEvent(c, kind.run(c, d, s.event));
    else { stir(c); setDeadline(c, s.settings.turnTime * 1000); }
    return true;
  }
  /** The event has done its work; the card stays until everybody has read it. */
  function endEvent(c, res, then) {
    const s = c.s, e = s.event;
    pruneReactions(s);
    e.stage = "done"; e.res = res; e.then = then || null;
    stir(c);
    setDeadline(c, s.settings.eventTime * 1000);
    logPush(c, { t: "event", id: e.id, res, then: e.then, pid: e.pid, target: e.target, cat: e.cat, beds: e.beds, room: e.room });
  }
  function answerEvent(c, pid, it) {
    const s = c.s, e = s.event, p = P(s, pid);
    if (s.phase !== "event" || !e || e.stage !== "ask" || s.paused || !p || p.out) fail("notNow");
    const d = cardDef("event", e.id);
    if (e.pid && e.pid !== pid) fail("notNow");
    endEvent(c, KINDS[d.kind].answer(c, d, e, p, it));
  }
  /** Nobody chose, or nobody helped. */
  function settleEvent(c) {
    const s = c.s, e = s.event, d = cardDef("event", e.id), kind = KINDS[d.kind];
    if (d.kind === "solve") { const loss = LOSS[d.loss]; endEvent(c, "nobody", loss.can(s, d) ? loss.run(c, d) : null); return; }
    const p = P(s, e.pid), it = kind.auto(c, d, e, p);
    if (p.out || (!it.target && !it.cat)) { closeEvent(c); return; }
    endEvent(c, kind.answer(c, d, e, p, it));
  }
  function closeEvent(c) { c.s.event = null; startTurn(c); }
  const eventAsks = (s) => (s.phase === "event" && s.event && s.event.stage === "ask" ? s.event : null);
  /** The person the event waits for, if they can still answer. */
  const eventOwes = (s) => { const e = eventAsks(s), p = e && e.pid && P(s, e.pid); return p && human(s, p) ? p : null; };
  // How long a card lies there before the host may go on. The same for every table: nobody can tell from it who holds what.
  function eventHold(s) {
    const e = eventAsks(s), read = s.settings.resultTime * 1000;
    return eventOwes(s) ? IDLE_MS : e && !e.pid ? read * 2 : read / 2;
  }

  function startTurn(c) {
    const s = c.s;
    while (s.turnIdx < s.turnOrder.length && P(s, s.turnOrder[s.turnIdx]).out) s.turnIdx++;
    if (s.turnIdx >= s.turnOrder.length) { startDiscuss(c); return; }
    const p = P(s, s.turnOrder[s.turnIdx]);
    const want = s.round === 1 ? 2 : 1;
    const required = Math.min(want, hiddenCats(p).length);
    const needProf = s.round === 1 && !p.cards.profession.rev;
    s.turn = { pid: p.id, count: 0, required, needProf };
    s.phase = "reveal";
    stir(c);
    setDeadline(c, s.settings.turnTime * 1000);
    c.ev.push({ t: "turn", pid: p.id });
    // Without timers nothing would ever end an absent player's turn, so it ends at once.
    if (!s.settings.timers && s.offline.includes(p.id)) nextTurn(c);
  }

  function fillTurn(c) {
    const s = c.s;
    const t = s.turn;
    if (!t) return;
    const p = P(s, t.pid);
    while (t.count < t.required) {
      let cat;
      if (t.needProf && !p.cards.profession.rev) cat = "profession";
      else { const h = hiddenCats(p); if (!h.length) break; cat = pick(c.rng, h); }
      revealCard(c, p, cat, "timeout");
      t.count++;
      t.needProf = false;
    }
  }

  function nextTurn(c) {
    fillTurn(c);
    c.s.turnIdx++;
    startTurn(c);
  }

  function startDiscuss(c) {
    const s = c.s;
    s.turn = null;
    s.phase = "discuss";
    stir(c);
    setDeadline(c, s.settings.discussTime * 1000);
    c.ev.push({ t: "phase", phase: "discuss", votes: remainingThisRound(s) });
  }

  function endDiscuss(c) {
    const s = c.s;
    if (remainingThisRound(s) > 0) startVote(c, "main", insideIds(s));
    else nextRoundOrEnd(c);
  }

  function nextRoundOrEnd(c) {
    const s = c.s;
    if (inside(s).length <= s.capacity || s.round >= s.totalRounds) { toEnding(c); return; }
    startRound(c, s.round + 1);
  }

  function eligibleVoters(s) {
    return inside(s).filter((p) => !s.effects.muted.includes(p.id) && !s.offline.includes(p.id)).map((p) => p.id);
  }

  function startVote(c, kind, candidates) {
    const s = c.s;
    s.phase = "vote";
    stir(c);
    s.vote = { kind, candidates: candidates.slice(), votes: {}, closing: false };
    s.result = null; s.defense = null;
    setDeadline(c, s.settings.voteTime * 1000);
    c.ev.push({ t: "voteStart", kind });
    checkAllVoted(c);
  }

  // After the last vote everybody gets this long to change their mind; a change starts it again, a few times.
  const CHANGE_MS = 8000, CHANGES = 3;
  function closeIn(c) {
    const s = c.s;
    if (s.paused) s.remaining = Math.min(s.vote.cap == null ? CHANGE_MS : s.vote.cap, CHANGE_MS);
    else s.deadline = Math.min(s.vote.cap == null ? Infinity : s.vote.cap, c.now + CHANGE_MS);
  }

  function checkAllVoted(c) {
    const s = c.s;
    if (s.phase !== "vote" || !s.vote || s.vote.closing) return;
    const el = eligibleVoters(s).filter((id) => s.vote.candidates.some((x) => x !== id));
    if (el.length && el.every((id) => s.vote.votes[id])) {
      s.vote.closing = true;
      s.vote.cap = s.paused ? s.remaining : s.deadline; // with timers the vote never runs past its own end
      closeIn(c);
    }
  }

  function tally(s) {
    const t = {};
    s.vote.candidates.forEach((id) => { t[id] = 0; });
    Object.keys(s.vote.votes).forEach((voter) => {
      const target = s.vote.votes[voter];
      const vp = P(s, voter);
      if (!vp || vp.out || s.effects.muted.includes(voter)) return;
      if (!(target in t)) return;
      if (s.effects.immune.includes(target)) return;
      t[target] += s.effects.double.includes(voter) ? 2 : 1;
    });
    return t;
  }

  /** The report is read: by everybody who is there and still at the table. */
  function startWhenReady(c) {
    const s = c.s;
    if (s.phase !== "briefing") return;
    const need = s.players.filter((p) => !p.out && !s.offline.includes(p.id));
    if (need.length && need.every((p) => s.ready.includes(p.id))) startRound(c, 1);
  }

  function resolveVote(c) {
    const s = c.s;
    const t = tally(s);
    const cands = s.vote.candidates.filter((id) => !P(s, id).out);
    let max = 0;
    cands.forEach((id) => { if (t[id] > max) max = t[id]; });
    let top;
    if (max === 0) {
      top = cands.filter((id) => !s.effects.immune.includes(id));
      if (!top.length) top = cands;
      const target = pick(c.rng, top);
      c.ev.push({ t: "noVotes" });
      showResult(c, target, t, "random");
      return;
    }
    top = cands.filter((id) => t[id] === max);
    if (top.length === 1) { showResult(c, top[0], t, "vote"); return; }
    if (s.vote.kind === "tie") {
      const target = pick(c.rng, top);
      logPush(c, { t: "tieAgain" });
      showResult(c, target, t, "random");
      return;
    }
    s.phase = "defense";
    s.defense = { queue: top, idx: 0, tally: t };
    s.vote = Object.assign({}, s.vote, { closed: true });
    logPush(c, { t: "tie", ids: top });
    settleDefense(c);
  }

  // Point the defence at the next speaker, or start the revote when everyone has spoken.
  // Without timers an offline defender is passed over at once.
  function settleDefense(c) {
    const s = c.s;
    const d = s.defense;
    if (!s.settings.timers) while (d.idx < d.queue.length && s.offline.includes(d.queue[d.idx])) d.idx++;
    if (d.idx >= d.queue.length) startVote(c, "tie", d.queue);
    else setDeadline(c, s.settings.defenseTime * 1000);
  }

  function nextDefender(c) {
    c.s.defense.idx++;
    settleDefense(c);
  }

  function showResult(c, target, t, how) {
    const s = c.s;
    s.phase = "result";
    stir(c);
    s.result = { target, tally: t, how };
    s.defense = null;
    setDeadline(c, s.settings.resultTime * 1000);
    c.ev.push({ t: "verdict", pid: target });
  }

  function exclude(c, p, how) {
    const s = c.s;
    p.out = true; p.outHow = how; p.outRound = s.round;
    CATS.forEach((cat) => { if (p.cards[cat]) p.cards[cat].rev = true; });
    p.extra.forEach((x) => { x.rev = true; });
    if (p.action) p.action.rev = true;
    logPush(c, { t: "excluded", pid: p.id, how });
  }

  function finalizeResult(c) {
    const s = c.s;
    const p = P(s, s.result.target);
    s.vote = null;
    if (!p.out) {
      exclude(c, p, "vote");
      s.done++;
      if (p.action && p.action.id === "revenge" && !p.action.used && s.settings.actions && inside(s).length > 1) {
        s.phase = "revenge";
        s.revenge = { pid: p.id };
        stir(c);
        setDeadline(c, s.settings.revengeTime * 1000);
        c.ev.push({ t: "revengeStart", pid: p.id });
        return;
      }
    }
    afterExclusion(c);
  }

  function doRevenge(c, targetId) {
    const s = c.s;
    const holder = P(s, s.revenge.pid);
    const t = P(s, targetId);
    holder.action.used = true; holder.action.rev = true;
    logPush(c, { t: "cardPlayed", pid: holder.id, card: "revenge", target: t.id });
    logPush(c, { t: "revenge", pid: holder.id, target: t.id });
    exclude(c, t, "revenge");
    s.revenge = null;
    recompute(c);
    if (s.phase === "end") return;
    afterExclusion(c);
  }

  function afterExclusion(c) {
    const s = c.s;
    s.result = null; s.vote = null; s.revenge = null;
    if (inside(s).length <= s.capacity) { toEnding(c); return; }
    if (remainingThisRound(s) > 0) startVote(c, "main", insideIds(s));
    else nextRoundOrEnd(c);
  }

  function toEnding(c) {
    const s = c.s;
    if (s.phase === "end") return;
    s.phase = "end";
    s.deadline = null; s.remaining = null; s.paused = false;
    s.turn = null; s.vote = null; s.defense = null; s.result = null; s.revenge = null; s.event = null;
    s.features.forEach((f) => { f.rev = true; });
    s.players.forEach((p) => {
      CATS.forEach((cat) => { if (p.cards[cat]) p.cards[cat].rev = true; });
      p.extra.forEach((x) => { x.rev = true; });
      if (p.action) p.action.rev = true;
    });
    s.ending = epilogue(s, c.rng);
    c.ev.push({ t: "end" });
  }

  /* ---------- epilogue ---------- */
  function playerEntries(p) {
    const fake = p.cards.fact && cardDef("fact", p.cards.fact.id) && cardDef("fact", p.cards.fact.id).fx === "fakeDiploma";
    const out = [];
    CATS.forEach((cat) => {
      if (cat === "biology") return;
      if (cat === "profession" && fake) return;
      const card = p.cards[cat];
      if (!card) return;
      tagsOf(cat, card.id).forEach((tag) => out.push({ tag, cat, id: card.id, pid: p.id }));
    });
    p.extra.forEach((x) => tagsOf("baggage", x.id).forEach((tag) => out.push({ tag, cat: "baggage", id: x.id, pid: p.id })));
    return out;
  }

  function epilogue(s, rng) {
    const ins = inside(s);
    const entries = [];
    ins.forEach((p) => playerEntries(p).forEach((e) => entries.push(e)));
    const rooms = s.features.filter((f) => !f.gone); // a room lost in an event helps nobody
    rooms.forEach((f) => tagsOf("feature", f.id).forEach((tag) => entries.push({ tag, cat: "feature", id: f.id, pid: null })));

    let score = 0;
    const breakdown = [];
    const cat = cardDef("catastrophe", s.catastrophe);
    cat.needs.forEach((need) => {
      const src = entries.filter((e) => e.tag === need && (e.cat === "feature" || NEED_CATS.includes(e.cat)));
      const seen = {};
      const uniq = src.filter((e) => { const k = e.cat + ":" + e.id + ":" + e.pid; if (seen[k]) return false; seen[k] = 1; return true; });
      score += uniq.length ? 3 : -3;
      breakdown.push({ kind: "need", need, ok: uniq.length > 0, src: uniq.map((e) => ({ cat: e.cat, id: e.id, pid: e.pid })) });
    });

    const morale = [], lowMorale = [], burden = [], trouble = [], flaws = [], hope = [];
    entries.forEach((e) => {
      const ref = { cat: e.cat, id: e.id, pid: e.pid };
      if (e.tag === "morale") { score += 1; morale.push(ref); }
      else if (e.tag === "-morale") { score -= 1; lowMorale.push(ref); }
      else if (e.tag === "sick") { score -= 1; burden.push(ref); }
      else if (e.tag === "danger") { score -= 2; trouble.push(ref); }
      else if (e.tag === "contagious") { score -= 3; trouble.push(ref); }
      else if (e.tag === "repro") { score += 1; hope.push(ref); }
      else if (e.tag.charAt(0) === "-") { score -= 1; flaws.push(ref); }
    });

    let builder = null;
    ins.forEach((p) => {
      const d = cardDef("fact", p.cards.fact.id);
      if (d && d.fx === "builtBunker") { score += 1; builder = p.id; }
    });
    const joke = builder && rooms.some((f) => f.id === "lockeddoor") ? builder : null;

    const cap = ins.filter(reproCapable);
    const pair = cap.some((p) => p.cards.biology.sex === "m") && cap.some((p) => p.cards.biology.sex === "f");
    const noFuture = !pair;
    if (noFuture) score -= 2;

    breakdown.push({ kind: "morale", up: morale, down: lowMorale });
    breakdown.push({ kind: "burden", src: burden });
    breakdown.push({ kind: "trouble", src: trouble });
    if (flaws.length) breakdown.push({ kind: "flaws", src: flaws });
    breakdown.push({ kind: "future", ok: !noFuture, hope });

    const tier = score >= 6 ? "thrived" : score >= 2 ? "survived" : score >= -2 ? "barely" : "doomed";
    const tpl = Math.floor(rng() * DECK.epilogue[tier].length);

    const countBy = (p, fn) => playerEntries(p).filter(fn).length;
    const best = pickMax(rng, ins, (p) => countBy(p, (e) => USEFUL.includes(e.tag)));
    const worst = pickMax(rng, ins, (p) => countBy(p, (e) => e.tag === "danger" || e.tag === "sick" || e.tag === "contagious"));

    const outs = s.players.filter((p) => p.out);
    let lines = shuffle(rng, DECK.epilogue.outside.map((_, i) => i));
    const outside = outs.map((p, i) => {
      if (i > 0 && i % lines.length === 0) lines = shuffle(rng, lines);
      return { pid: p.id, idx: lines[i % lines.length] };
    });

    return { score, tier, tpl, best: best && best.id, worst: worst && worst.id, outside, noFuture, joke, breakdown, inside: ins.map((p) => p.id) };
  }

  function pickMax(rng, arr, fn) {
    if (!arr.length) return null;
    let max = -Infinity, top = [];
    arr.forEach((x) => { const v = fn(x); if (v > max) { max = v; top = [x]; } else if (v === max) top.push(x); });
    return pick(rng, top);
  }

  /* ---------- reactions ---------- */
  const cardRef = (p, cat) => (cat === "biology" ? p.cards.biology.sex + p.cards.biology.age : p.cards[cat].id);
  // A stamp belongs to one card. When a card changes hands or is replaced, its stamps go with it.
  function pruneReactions(s) {
    s.reactions = (s.reactions || []).filter((r) => {
      const t = P(s, r.target);
      return t && t.cards[r.cat] && t.cards[r.cat].rev && cardRef(t, r.cat) === r.ref;
    });
    // what somebody saw through the thin wall is worth nothing once that card is somewhere else
    s.peeks = s.peeks.filter((x) => { const t = P(s, x.target); return t && t.cards[x.cat] && cardRef(t, x.cat) === (x.cat === "biology" ? x.card.sex + x.card.age : x.card.id); });
  }
  function react(c, pid, it) {
    const s = c.s;
    if (s.phase === "briefing" || s.phase === "end") fail("notNow");
    const me = P(s, pid);
    if (!me || me.out) fail("notNow");
    if (it.kind !== "useful" && it.kind !== "liability") fail("notNow");
    const t = P(s, it.target);
    if (!t || t.id === pid) fail("badTarget");
    if (!CATS.includes(it.cat) || !t.cards[it.cat] || !t.cards[it.cat].rev) fail("badTarget");
    const list = s.reactions || (s.reactions = []);
    const ref = cardRef(t, it.cat);
    const i = list.findIndex((r) => r.by === pid && r.target === t.id && r.cat === it.cat);
    const same = i >= 0 && list[i].kind === it.kind;
    if (i >= 0) list.splice(i, 1); // one reaction per card per player: a different kind replaces it
    if (!same) list.push({ by: pid, target: t.id, cat: it.cat, kind: it.kind, ref });
    c.ev.push({ t: "react", by: pid, target: t.id, cat: it.cat, kind: it.kind, on: !same });
  }

  /* ---------- host steps (used by the host intents and by view.hostNext) ---------- */
  const lastTurn = (s) => !s.turnOrder.slice(s.turnIdx + 1).some((id) => !P(s, id).out);
  // What the host can press next when timers are off. null: the game is waiting for a player, or timers are on.
  function hostNextOf(s) {
    if (s.settings.timers) return null;
    const step = (kind, more) => Object.assign({ kind, intent: kind }, more);
    const hold = cardsMayWait(s) && !s.waited;
    switch (s.phase) {
      case "briefing": return step("nextRound");
      case "event": {
        const e = eventAsks(s);
        if (!s.waited) return null;
        return e ? { kind: e.pid ? "eventPick" : "eventNobody", intent: "closeEvent", pid: e.pid } : { kind: "eventDone", intent: "closeEvent" };
      }
      case "reveal": {
        if (!s.turn) return null;
        const p = owes(s);
        if (p) return s.waited ? step("openCard", { pid: p.id }) : null;
        return step(lastTurn(s) ? "startDiscussion" : "nextPlayer");
      }
      case "discuss": return remainingThisRound(s) > 0 ? (hold ? null : step("startVote")) : step("nextRound");
      case "vote": return noVoteYet(s) && !s.waited ? null : step("closeVote");
      case "defense": return step("endDefense", { pid: s.defense.queue[s.defense.idx] });
      case "result": return hold ? null : step("closeResult");
      case "revenge": return s.revenge && (s.waited || s.offline.includes(s.revenge.pid)) ? { kind: "skipRevenge", intent: "skip" } : null;
      default: return null;
    }
  }
  /** Why the host has nothing to press, or must look before pressing. */
  function hostWaitOf(s) {
    const p = owes(s);
    if (p) return { kind: "card", pid: p.id };
    if (s.phase === "event" && s.event) {
      const e = eventAsks(s);
      return e ? (e.pid ? { kind: "event", pid: e.pid } : { kind: "help" }) : s.settings.timers || s.waited ? null : { kind: "read" };
    }
    if (s.phase === "vote" && s.vote) return { kind: "vote", ids: missingVoters(s) };
    if (!s.settings.timers && cardsMayWait(s) && !s.waited) return { kind: "cards" };
    return null;
  }
  const HOST_STEPS = ["nextPlayer", "startDiscussion", "openCard", "startVote", "closeVote", "nextRound", "endDefense", "closeResult", "closeEvent"];
  function hostStep(c, type) {
    const s = c.s;
    const early = () => !s.settings.timers && !s.waited;
    switch (type) {
      case "nextPlayer": if (s.phase !== "reveal" || !s.turn) fail("notNow"); if (owes(s)) fail("cardFirst"); nextTurn(c); return;
      case "startDiscussion": if (s.phase !== "reveal" || !s.turn || !lastTurn(s)) fail("notNow"); if (owes(s)) fail("cardFirst"); nextTurn(c); return;
      case "openCard": {
        const p = owes(s);
        if (!p || s.settings.timers || !s.waited) fail("notNow");
        const cat = s.turn.needProf ? "profession" : pick(c.rng, hiddenCats(p));
        revealCard(c, p, cat, "host");
        s.turn.count++;
        return; // the player is still silent, so a second card does not take another minute
      }
      case "startVote": if (s.phase !== "discuss" || remainingThisRound(s) <= 0 || (cardsMayWait(s) && early())) fail("notNow"); endDiscuss(c); return;
      case "closeVote": if (s.phase !== "vote" || !s.vote || (noVoteYet(s) && early())) fail("notNow"); resolveVote(c); return;
      case "nextRound":
        if (s.phase === "briefing") { startRound(c, 1); return; }
        if (s.phase !== "discuss" || remainingThisRound(s) > 0) fail("notNow");
        nextRoundOrEnd(c); return;
      case "endDefense": if (s.phase !== "defense" || !s.defense) fail("notNow"); nextDefender(c); return;
      case "closeResult": if (s.phase !== "result" || !s.result || (cardsMayWait(s) && early())) fail("notNow"); finalizeResult(c); return;
      case "closeEvent": if (s.phase !== "event" || early()) fail("notNow"); if (eventAsks(s)) settleEvent(c); else closeEvent(c); return;
      default: fail("notNow");
    }
  }

  /* ---------- what cards and events do to the cards ---------- */
  function fxSwap(p, t, what) {
    // a profession takes its person along, so sex and age change hands with it
    (what === "profession" ? ["profession", "biology"] : [what]).forEach((cat) => {
      const tmp = p.cards[cat];
      p.cards[cat] = t.cards[cat];
      t.cards[cat] = tmp;
    });
  }
  function fxRotate(s, cat) {
    const ins = inside(s), old = ins.map((x) => x.cards[cat]);
    ins.forEach((x, i) => { x.cards[cat] = old[(i - 1 + ins.length) % ins.length]; });
  }
  /** Cards nobody has had in this game. */
  const freshCards = (s, cat, sex) => DECK[POOL[cat]].filter((x) => !s.dealt[cat].includes(x.id) && (!x.sex || x.sex === sex));
  function fxReroll(c, who, cat) {
    const s = c.s, bio = who.cards.biology, sex = bio.sex;
    let pool = freshCards(s, cat, sex);
    if (cat === "profession") {
      // the new job must suit the same character: same sex, and an age that face can have
      pool = pool.filter((x) => PEOPLE[x.id].sex === sex && freeFace(s.dealt.profession, x.id));
      const near = Math.min(...pool.map((x) => ageGap(bio.age, x.id)));
      pool = pool.filter((x) => ageGap(bio.age, x.id) === near);
    }
    if (!pool.length) return false;
    const card = pick(c.rng, pool);
    if (cat === "profession") { // only moves the age when no free job fits it
      const [from, to] = PEOPLE[card.id].age;
      bio.age = Math.min(to, Math.max(from, bio.age));
    }
    s.dealt[cat].push(card.id);
    who.cards[cat] = { id: card.id, rev: who.cards[cat].rev };
    return true;
  }
  function fxCure(p) { p.cards.health = { id: "perfect", rev: true }; }

  /* ---------- action cards ---------- */
  function playCard(c, pid, intent) {
    const s = c.s;
    const p = P(s, pid);
    if (!p || p.out || !s.settings.actions) fail("notNow");
    const a = p.action;
    if (!a || a.used) fail("notNow");
    const def = cardDef("action", a.id);
    const when = def.when;
    if (when === "passive") fail("notNow");
    if (when === "anytime" && !(s.phase === "reveal" || s.phase === "discuss")) fail("notNow");
    if (when === "beforeVote" && !(s.phase === "discuss" && remainingThisRound(s) > 0)) fail("notNow");
    if (when === "afterVote" && s.phase !== "result") fail("notNow");
    if (s.paused) fail("notNow");

    let t = null;
    if (def.target === "player") {
      t = P(s, intent.target);
      if (!t || t.out) fail("badTarget");
      if (t.id === pid && def.fx.type !== "cure") fail("badTarget");
    }
    const fx = def.fx;
    const extra = {};

    switch (fx.type) {
      case "swap": {
        fxSwap(p, t, fx.cat);
        break;
      }
      case "rotate": {
        if (inside(s).length < 2) fail("notNow");
        fxRotate(s, fx.cat);
        break;
      }
      case "reroll": {
        if (!fxReroll(c, def.target === "self" ? p : t, fx.cat)) fail("notNow");
        break;
      }
      case "expose": {
        if (!CATS.includes(intent.cat) || !t.cards[intent.cat] || t.cards[intent.cat].rev) fail("badTarget");
        extra.cat = intent.cat;
        break;
      }
      case "peek": {
        if (!CATS.includes(intent.cat) || !t.cards[intent.cat] || t.cards[intent.cat].rev) fail("badTarget");
        extra.cat = intent.cat;
        break;
      }
      case "cure": {
        fxCure(t);
        break;
      }
      case "revealBunker": {
        if (!s.features.some((f) => !f.rev)) fail("notNow");
        break;
      }
      // an event may already have given you the same: the card stays in your hand
      case "immunity": if (s.effects.immune.includes(pid)) fail("notNow"); s.effects.immune.push(pid); break;
      case "doubleVote": if (s.effects.double.includes(pid)) fail("notNow"); s.effects.double.push(pid); break;
      case "mute": s.effects.muted.push(t.id); break;
      case "revote": break;
      case "capacity": break;
      case "steal": {
        const bag = t.cards.baggage;
        if (!bag || bag.id === DECK.emptyBaggage.id) fail("badTarget");
        p.extra.push({ id: bag.id, rev: bag.rev });
        t.cards.baggage = { id: DECK.emptyBaggage.id, rev: true };
        break;
      }
      default: fail("notNow");
    }

    a.used = true; a.rev = true;
    logPush(c, { t: "cardPlayed", pid, card: a.id, target: t ? t.id : null, cat: fx.type === "expose" ? extra.cat : null });

    // effects that move the game on, applied after the announcement
    if (fx.type === "expose") revealCard(c, t, extra.cat, "expose");
    if (fx.type === "peek") {
      const card = clone(t.cards[extra.cat]);
      delete card.rev;
      s.peeks.push({ by: pid, target: t.id, cat: extra.cat, card });
      c.ev.push({ t: "peek", to: pid, target: t.id, cat: extra.cat, card });
    }
    if (fx.type === "revealBunker") revealFeature(c);
    if (fx.type === "capacity") {
      s.capacity += fx.n; s.extraBeds += fx.n;
      recompute(c);
    }
    pruneReactions(s);
    if (fx.type === "mute") checkAllVoted(c);
    if (fx.type === "revote") startVote(c, "main", insideIds(s));
  }

  /* ---------- timeouts ---------- */
  function onTimeout(c) {
    const s = c.s;
    switch (s.phase) {
      case "briefing": startRound(c, 1); break;
      case "event": if (eventAsks(s)) settleEvent(c); else closeEvent(c); break;
      case "reveal": nextTurn(c); break;
      case "discuss": endDiscuss(c); break;
      case "vote": resolveVote(c); break;
      case "defense": nextDefender(c); break;
      case "result": finalizeResult(c); break;
      case "revenge": {
        const opts = insideIds(s).filter((id) => id !== s.revenge.pid);
        if (opts.length) doRevenge(c, pick(c.rng, opts));
        else { s.revenge = null; afterExclusion(c); }
        break;
      }
      default: break;
    }
  }

  /* ---------- apply ---------- */
  function handle(c, it) {
    const s = c.s;
    const pid = it.pid;
    switch (it.type) {
      case "tick": {
        if (s.paused || s.phase === "end") return;
        if (s.deadline != null && c.now >= s.deadline) onTimeout(c);
        else if (dueAt(s) != null && c.now >= dueAt(s)) s.waited = true;
        return;
      }
      case "briefingDone": {
        if (s.phase !== "briefing") return;
        if (!s.ready.includes(pid)) s.ready.push(pid);
        startWhenReady(c);
        return;
      }
      case "reveal": {
        if (s.phase === "event") { answerEvent(c, pid, it); return; } // the same card out of the same hand
        if (s.phase !== "reveal" || !s.turn || s.turn.pid !== pid) fail("notNow");
        const p = P(s, pid);
        if (!CATS.includes(it.cat) || !p.cards[it.cat] || p.cards[it.cat].rev) fail("notNow");
        if (s.turn.count >= s.turn.required) fail("notNow");
        if (s.turn.needProf && it.cat !== "profession") fail("mustProfession");
        revealCard(c, p, it.cat, "turn");
        s.turn.count++;
        if (it.cat === "profession") s.turn.needProf = false;
        stir(c);
        return;
      }
      case "done": {
        if (s.phase === "reveal" && s.turn && s.turn.pid === pid) {
          // "I'm done" never opens a card for you: only your own choice or a turn timer does
          if (s.turn.count < s.turn.required && hiddenCats(P(s, pid)).length) fail("openFirst");
          nextTurn(c); return;
        }
        if (s.phase === "defense" && s.defense && s.defense.queue[s.defense.idx] === pid) { nextDefender(c); return; }
        fail("notNow");
        return;
      }
      case "vote": {
        if (s.phase !== "vote" || !s.vote) fail("notNow");
        const vp = P(s, pid);
        if (!vp || vp.out || s.effects.muted.includes(pid)) fail("notNow");
        if (!s.vote.candidates.includes(it.target) || it.target === pid) fail("badTarget");
        const before = s.vote.votes[pid];
        s.vote.votes[pid] = it.target;
        if (s.vote.closing && before !== it.target && (s.vote.restarts || 0) < CHANGES) { s.vote.restarts = (s.vote.restarts || 0) + 1; closeIn(c); }
        checkAllVoted(c);
        return;
      }
      case "event": answerEvent(c, pid, it); return;
      case "play": playCard(c, pid, it); if (s.turn && s.turn.pid === pid) stir(c); return;
      case "react": react(c, pid, it); if (s.turn && s.turn.pid === pid) stir(c); return;
      case "nextPlayer": case "startDiscussion": case "openCard": case "startVote": case "closeVote":
      case "nextRound": case "endDefense": case "closeResult": case "closeEvent":
        hostStep(c, it.type); return; // host-only: the host wrapper checks who sent it
      case "revengePick": {
        if (s.phase !== "revenge" || !s.revenge || s.revenge.pid !== pid) fail("notNow");
        const t = P(s, it.target);
        if (!t || t.out) fail("badTarget");
        doRevenge(c, t.id);
        return;
      }
      case "skip": {
        if (s.phase === "end") return;
        if (it.by === "host" && owes(s)) fail("cardFirst"); // the host's Skip button, not a test or a timer
        if (it.by === "host" && (eventOwes(s) || (eventAsks(s) && c.now < s.since + eventHold(s)))) fail("eventWait");
        if (s.paused) { s.paused = false; s.remaining = null; }
        onTimeout(c);
        return;
      }
      case "addTime": {
        if (!s.settings.timers) return;
        if (s.paused) { if (s.remaining != null) s.remaining += 30000; }
        else if (s.deadline != null) s.deadline += 30000;
        if (s.vote) s.vote.closing = false;
        return;
      }
      case "pause": {
        if (!s.settings.timers || s.paused || s.deadline == null) return;
        s.paused = true; s.remaining = Math.max(0, s.deadline - c.now); s.deadline = null;
        c.ev.push({ t: "paused" });
        return;
      }
      case "resume": {
        if (!s.paused) return;
        s.paused = false; s.deadline = c.now + (s.remaining || 0); s.remaining = null;
        c.ev.push({ t: "resumed" });
        return;
      }
      // the host's own phone slept: nobody could play, so nobody's time ran
      case "slept": {
        const ms = Number(it.ms) || 0;
        if (ms <= 0) return;
        if (s.deadline != null) s.deadline += ms;
        if (s.vote && s.vote.cap != null && !s.paused) s.vote.cap += ms;
        s.since += ms;
        return;
      }
      case "setOnline": {
        const on = !!it.online;
        const has = s.offline.includes(pid);
        if (on && has) { s.offline = s.offline.filter((x) => x !== pid); if ((s.turn && s.turn.pid === pid) || (s.revenge && s.revenge.pid === pid)) stir(c); }
        if (!on && !has) s.offline.push(pid);
        if (!on) startWhenReady(c);
        checkAllVoted(c);
        if (!on && !s.settings.timers) {
          if (s.phase === "reveal" && s.turn && s.turn.pid === pid) nextTurn(c);
          else if (s.phase === "defense" && s.defense && s.defense.queue[s.defense.idx] === pid) nextDefender(c);
          else if (eventAsks(s) && s.event.pid === pid) settleEvent(c);
        }
        return;
      }
      case "kick": {
        const p = P(s, pid);
        if (!p) return;
        if (p.out) { // already outside; only a second name may still be expected from them
          if (s.phase === "revenge" && s.revenge.pid === p.id) afterExclusion(c);
          return;
        }
        exclude(c, p, "kicked");
        if (s.phase === "end") return;
        const others = (ids) => ids.filter((x) => x !== p.id).length >= 2;
        recompute(c, (s.phase === "vote" && others(s.vote.candidates)) || (s.phase === "defense" && others(s.defense.queue)) || (s.phase === "result" && s.result.target !== p.id));
        if (s.phase === "end") return;
        if (s.phase === "briefing") startWhenReady(c);
        else if (s.phase === "reveal" && s.turn && s.turn.pid === p.id) { s.turnIdx++; startTurn(c); }
        else if (eventAsks(s) && s.event.pid === p.id) closeEvent(c);
        else if (s.phase === "vote") {
          s.vote.candidates = s.vote.candidates.filter((x) => x !== p.id);
          delete s.vote.votes[p.id];
          Object.keys(s.vote.votes).forEach((k) => { if (s.vote.votes[k] === p.id) delete s.vote.votes[k]; });
          if (s.vote.candidates.length < 2) afterExclusion(c); else checkAllVoted(c);
        } else if (s.phase === "defense") {
          const d = s.defense, speaking = d.queue[d.idx], at = d.queue.indexOf(p.id), q = d.queue.filter((x) => x !== p.id);
          if (q.length < 2) afterExclusion(c);
          else if (q.length < d.queue.length) {
            d.queue = q;
            if (at < d.idx) d.idx--;
            if (speaking === p.id) settleDefense(c); // the next one, or the second vote
          }
        } else if (s.phase === "result" && s.result.target === p.id) afterExclusion(c);
        return;
      }
      default: fail("notNow");
    }
  }

  // Another player's card can open or swap a card of the player whose turn it is: they never owe the impossible.
  function settleTurn(s) {
    if (s.phase !== "reveal" || !s.turn) return;
    const p = P(s, s.turn.pid);
    if (p.cards.profession.rev) s.turn.needProf = false;
    s.turn.required = Math.min(s.turn.required, s.turn.count + hiddenCats(p).length);
  }

  function apply(state, intent, now, rng) {
    const c = { s: clone(state), ev: [], now: now, rng: rng };
    try {
      handle(c, intent || {});
      settleTurn(c.s);
    } catch (e) {
      if (e && e.bunker) return { state, events: [{ t: "error", to: intent.pid, key: e.key }] };
      throw e;
    }
    return { state: c.s, events: c.ev };
  }

  /* ---------- views ---------- */
  function viewFor(state, viewerId) {
    const v = clone(state);
    const all = v.phase === "end"; // whoever is out still talks to the others, so they see no more than those inside
    delete v.dealt;
    v.peeks = v.peeks.filter((x) => x.by === viewerId);
    v.players.forEach((p) => {
      if (p.id === viewerId || all) return;
      CATS.forEach((cat) => { if (p.cards[cat] && !p.cards[cat].rev) p.cards[cat] = null; });
      p.extra = p.extra.map((x) => (x.rev ? x : null));
      if (p.action && !p.action.used && !p.action.rev) p.action = { hidden: true };
    });
    v.features = v.features.map((f) => (f.rev ? f : null));
    if (v.vote) {
      const mine = v.vote.votes[viewerId] || null;
      v.vote.voted = Object.keys(v.vote.votes);
      v.vote.mine = mine;
      // Live numbers for everybody: cast votes as they are. A double vote, immunity or a mute never show before the result.
      // In a secret vote nobody gets them, the host's own page included.
      if (state.phase === "vote" && !state.effects.secret) {
        v.vote.counts = {};
        v.vote.candidates.forEach((id) => { v.vote.counts[id] = 0; });
        Object.values(v.vote.votes).forEach((id) => { if (id in v.vote.counts) v.vote.counts[id]++; });
      }
      delete v.vote.votes;
    }
    const tally = {};
    (v.reactions || []).forEach((r) => {
      const k = r.target + ":" + r.cat;
      const e = tally[k] || (tally[k] = { useful: [], liability: [] });
      e[r.kind].push(r.by);
    });
    v.reactionTally = tally; // "<target>:<cat>" -> who stamped it, per kind
    v.hostNext = hostNextOf(state);
    v.hostWait = hostWaitOf(state);
    v.you = viewerId;
    return v;
  }

  return {
    CATS, DEFAULTS, makeRng, createGame, seenAfter, knownCards, apply, viewFor, cardDef, faceOf, tagsOf,
    computeSchedule, reproCapable, hiddenCats, hostNextOf, helpCats, dueAt, IDLE_MS, HOST_STEPS, DECK
  };
});

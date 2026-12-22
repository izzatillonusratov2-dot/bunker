/*
 * BUNKER — bots, for when too few friends are there. They play legal moves with short random delays.
 * decide(view, botId) -> { delay, intent } or null
 */
(function (root) {
  "use strict";
  const E = root.BUNKER_ENGINE;

  root.BUNKER_BOTNAMES = ["Dilnoza", "Rustam", "Malika", "Jasur", "Nodira", "Bekzod", "Gulnora", "Sardor", "Zarina", "Otabek", "Kamola"];

  const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // Local mode only: ?botspeed=5 makes bots five times quicker (used by the browser tests).
  let SPEED = 1;
  try { SPEED = Math.max(1, Number(new URLSearchParams(root.location.search).get("botspeed")) || 1); } catch (e) { /* not in a browser */ }

  function decideRaw(v, me) {
    const self = v.players.find((p) => p.id === me);
    if (!self || v.phase === "end") return null;
    const others = v.players.filter((p) => !p.out && p.id !== me);

    if (v.phase === "briefing") {
      if (v.ready.includes(me)) return null;
      return { delay: rnd(900, 2400), intent: { type: "briefingDone" } };
    }
    if (self.out) {
      if (v.phase === "revenge" && v.revenge && v.revenge.pid === me && others.length) {
        return { delay: rnd(1200, 2500), intent: { type: "revengePick", target: pick(others).id } };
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
        return cats.length ? { delay: rnd(9000, 14000), intent: { type: "event", cat: cats.find((c) => self.cards[c].rev) || pick(cats) } } : null;
      }
      if (e.pid !== me) return null;
      if (def.kind === "one") return { delay: rnd(2500, 4500), intent: { type: "event", cat: pick(E.CATS.filter((c) => self.cards[c] && !self.cards[c].rev)) } };
      const cands = (e.cands || []).filter((id) => others.some((p) => p.id === id));
      return cands.length ? { delay: rnd(2500, 4500), intent: { type: "event", target: pick(cands) } } : null;
    }

    // occasionally play a special card
    const a = self.action;
    if (a && !a.used && v.settings.actions && Math.random() < 0.25) {
      const def = E.cardDef("action", a.id);
      const ok = (def.when === "anytime" && (v.phase === "discuss")) ||
        (def.when === "beforeVote" && v.phase === "discuss" && (v.sched[v.round - 1] - v.done) > 0) ||
        (def.when === "afterVote" && v.phase === "result" && v.result && v.result.target === me);
      if (ok) {
        const intent = { type: "play" };
        if (def.target === "player") {
          const pool = def.fx.type === "cure" ? v.players.filter((p) => !p.out) : others;
          let cands = pool;
          if (def.fx.type === "expose" || def.fx.type === "peek") cands = pool.filter((p) => E.CATS.some((c) => p.cards[c] === null));
          if (def.fx.type === "steal") cands = pool.filter((p) => !p.cards.baggage || p.cards.baggage.id !== "nothing");
          if (cands.length) {
            const t = pick(cands);
            intent.target = t.id;
            if (def.fx.type === "expose" || def.fx.type === "peek") intent.cat = pick(E.CATS.filter((c) => t.cards[c] === null));
            return { delay: rnd(1500, 4000), intent };
          }
        } else if (!(def.fx.type === "revealBunker" && v.features.every(Boolean))) {
          return { delay: rnd(1500, 4000), intent };
        }
      }
    }

    if (v.phase === "reveal" && v.turn && v.turn.pid === me) {
      if (v.turn.count < v.turn.required) {
        const hidden = E.CATS.filter((c) => self.cards[c] && !self.cards[c].rev);
        const cat = v.turn.needProf ? "profession" : pick(hidden);
        return { delay: rnd(1200, 2600), intent: { type: "reveal", cat } };
      }
      return { delay: rnd(1500, 3500), intent: { type: "done" } };
    }
    if (v.phase === "vote" && v.vote && !v.vote.mine && !v.effects.muted.includes(me)) {
      const cands = v.vote.candidates.filter((id) => id !== me);
      if (!cands.length) return null;
      return { delay: rnd(1200, 4000), intent: { type: "vote", target: pick(cands) } };
    }
    if (v.phase === "defense" && v.defense && v.defense.queue[v.defense.idx] === me) {
      return { delay: rnd(2500, 5000), intent: { type: "done" } };
    }
    // Idle bots stamp other players' revealed cards now and then, a few per round at most.
    const mine = (v.reactions || []).filter((r) => r.by === me);
    if (mine.length < v.round && Math.random() < 0.4) {
      const cands = [];
      others.forEach((p) => E.CATS.forEach((c) => {
        if (p.cards[c] && p.cards[c].rev && !mine.some((r) => r.target === p.id && r.cat === c)) cands.push({ p, c });
      }));
      if (cands.length) {
        const x = pick(cands);
        return { delay: rnd(2000, 6000), intent: { type: "react", target: x.p.id, cat: x.c, kind: Math.random() < 0.5 ? "useful" : "liability" } };
      }
    }
    return null;
  }

  function decide(v, me) {
    const plan = decideRaw(v, me);
    if (plan && SPEED > 1) plan.delay = Math.max(30, Math.round(plan.delay / SPEED));
    return plan;
  }

  root.BUNKER_BOTS = { decide, speed: SPEED };
})(typeof window !== "undefined" ? window : globalThis);

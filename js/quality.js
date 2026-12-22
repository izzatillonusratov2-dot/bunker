/*
 * BUNKER — how fine the 3D pictures are drawn. Starts at the best; when a phone cannot keep up, it goes down one step
 * after the other by itself. It never goes back and forth: a step that turned out too much is not tried again.
 * The hall (entrance3d.js) and the table (stage.js) share it. Works in Node for tests.
 *
 *   BUNKER_QUALITY.now                 { ratio, shadow, lamps, alive }: see LEVELS
 *   BUNKER_QUALITY.frame(ms)           called for every picture with the time since the last one
 *   BUNKER_QUALITY.rest()              the next moments do not count (something is loading, the page was away)
 *   BUNKER_QUALITY.on(f)               f(now) whenever the step changes; gives back a function that ends it
 */
(function (root, make) {
  if (typeof module === "object" && module.exports) module.exports = make(); else {
    const KEY = "bunker-quality", Q = make();
    let start = 0;
    try { start = Number(localStorage.getItem(KEY)) || 0; } catch (e) { /* */ }
    if (!start && navigator.deviceMemory && navigator.deviceMemory <= 2) start = 1;
    root.BUNKER_QUALITY = Q.create(start, (level) => { try { localStorage.setItem(KEY, String(level)); } catch (e) { /* */ } });
  }
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";
  // ratio: at most so many pixels per point of the screen; shadow: size of the shadow picture; lamps: shadows are drawn anew
  // every so many pictures; alive: so many people move in every picture, the others in every third
  const LEVELS = [
    { ratio: 2, shadow: 2048, lamps: 1, alive: 99 },
    { ratio: 1.5, shadow: 1024, lamps: 2, alive: 99 },
    { ratio: 1.15, shadow: 1024, lamps: 4, alive: 5 },
    { ratio: .8, shadow: 512, lamps: 10, alive: 2 }
  ];
  // SLOW: under about 27 pictures a second. A phone that saves power shows 30, and fewer pixels would not change that.
  const SLOW = 37, AWFUL = 75, QUICK = 21, LOOK = 1400, LONGEST = 5000, SETTLE = 900, PATIENCE = 20000;

  function create(start, changed) {
    let level = Math.min(LEVELS.length - 1, Math.max(0, start | 0)), best = 0, times = [], sum = 0, wait = SETTLE, good = 0;
    const ears = new Set();
    function go(to) {
      level = to; times = []; sum = 0; good = 0; wait = SETTLE;
      if (changed) changed(level);
      ears.forEach((f) => f(LEVELS[level]));
    }
    function frame(ms) {
      if (!(ms > 0)) return;
      if (ms > 2500) { times = []; sum = 0; wait = SETTLE; return; }             // the page was away
      if (wait > 0) { wait -= Math.min(ms, 300); return; }
      times.push(ms); sum += ms;
      if (sum < LOOK || (times.length < 9 && sum < LONGEST)) return;
      const mid = times.sort((a, b) => a - b)[times.length >> 1], took = sum;      // the middle one: a single hitch says nothing
      times = []; sum = 0;
      if (mid > SLOW && level < LEVELS.length - 1) {
        best = Math.max(best, level + 1);                                          // this step was too much: never again
        go(Math.min(LEVELS.length - 1, level + (mid > AWFUL ? 2 : 1)));
        return;
      }
      good = mid < QUICK ? good + took : 0;
      if (good >= PATIENCE && level > best) go(level - 1);
    }
    return {
      frame,
      rest() { times = []; sum = 0; wait = SETTLE; },
      on(f) { ears.add(f); return () => ears.delete(f); },
      set(to) { best = Math.min(best, to); go(to); },
      get level() { return level; },
      get now() { return LEVELS[level]; }
    };
  }
  return { create, LEVELS };
});

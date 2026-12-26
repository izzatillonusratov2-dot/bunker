/*
 * BUNKER — the bots speak. Recorded once (assets/audio/bots/<language>/<voice>/<line id>.mp3, see assets/audio/CREDITS.md); nothing is made while playing.
 * People come first: a bot waits while somebody talks, and stops when somebody goes on talking. Everybody hears the language they read.
 * The host says which voice fits (js/bots.js). Four voices were recorded; everybody at the table gets a pitch and a colour of their own, the same on every screen.
 * "mask": neither job nor age is open yet. The same muffled radio voice for all of them, so it gives nothing away.
 * content/botvoices.js lists what has no recording, so nothing is asked for in vain.
 *   BUNKER_BOTVOICE.say(lineId, voice, lang, { no, pan, start(seconds), level(0 to 1), end(), none() }) -> true when it is going to speak
 *       no: the seat, it decides about pitch and colour. start: the sound begins now. level: how loud it is, for the lips. none: it stays silent after all
 *   BUNKER_BOTVOICE.heard(levels, ownId)     how loud everybody is, from js/voice.js
 *   BUNKER_BOTVOICE.stop()
 */
(function (root) {
  "use strict";
  const TALK = 0.16, OWN = 0.34;        // from here somebody talks; your own microphone may hear a little of the bot itself
  const CALM = 500, LATE = 2600, SURE = 260, SURE_OWN = 420;      // ms: silence needed before a bot speaks; how long it may wait for that; how long somebody has to talk before a bot gives way
  const RATE = [1, .93, 1.065, .965, 1.035, .90, 1.095, .945, 1.05, .98, 1.02, .915], TONE = [0, -3.5, 3, 2.5, -2, 4, -4, 1.5, -1, 3.5, -3, 0], BODY = [0, 3, -2, -3, 2, 3.5, -2.5, 0, 2.5, -1.5, 1, -3.5];
  let talked = -Infinity, end = null, turn = 0, playing = null, loud = {};
  const clock = () => root.performance.now();
  const calm = () => clock() - talked >= CALM;
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));

  const has = (id, voice, lang) => { const V = root.BUNKER_BOTVOICES; return !!V && (voice === "mask" || V.voices.includes(voice)) && V.langs.includes(lang) && !V.none.some((n) => id === n || id.startsWith(n + "_") || `${lang}/${file(voice)}/${id}` === n); };
  const file = (voice) => (voice === "mask" ? "m-young" : voice);
  function stop() { const p = playing; turn++; playing = null; if (end) { end(); end = null; } if (p && p.on.end) p.on.end(); }
  function say(id, voice, lang, on = {}) {
    const S = root.BUNKER_SOUND;
    stop();
    if (!S || !S.clip || S.muted || !has(id, voice, lang)) return false;
    const mine = turn, from = clock(), k = ((on.no || 1) - 1) % RATE.length, mask = voice === "mask";
    const me = playing = { id, voice, lang, on };
    const how = { voice: true, mask, rate: mask ? .90 + (k % 4) * .035 : RATE[k], tone: TONE[k], body: BODY[k], pan: on.pan || 0, begin: (s) => { if (mine === turn && on.start) on.start(s); }, level: (v) => { if (mine === turn && on.level) on.level(v); } };
    const right = () => mine === turn && clock() - from < LATE;
    const over = () => { if (mine !== turn) return; playing = null; end = null; if (on.end) on.end(); };
    const url = `assets/audio/bots/${lang}/${file(voice)}/${id}.mp3`;
    (async () => {
      if (S.fetchClip) S.fetchClip(url);                               // it loads while the bot waits for its moment
      while (right() && !calm()) await wait(60);
      const e = right() ? await S.clip(url, right, over, how) : null;
      if (mine !== turn) { if (e) e(); return; }
      end = e; if (!e && playing === me) { playing = null; if (on.none) on.none(); }
    })();
    return true;
  }
  /** One loud moment is a cough or a chair. Whoever goes on is talking. */
  function heard(levels, own) {
    const now = clock(); let somebody = false;
    for (const id in levels) {
      const self = id === own;
      if (levels[id] > (self ? OWN : TALK)) { loud[id] = loud[id] || { from: now, last: now }; loud[id].last = now; if (now - loud[id].from >= (self ? SURE_OWN : SURE)) somebody = true; } else if (loud[id] && now - loud[id].last > 220) delete loud[id];
    }
    for (const id in loud) if (!(id in levels)) delete loud[id];
    if (!somebody) return;
    talked = now;
    if (end) stop();                                                   // one that has not begun yet goes on waiting
  }
  root.BUNKER_BOTVOICE = { say, heard, stop, has, get playing() { return playing && { id: playing.id, voice: playing.voice, lang: playing.lang }; } };
})(typeof window !== "undefined" ? window : globalThis);

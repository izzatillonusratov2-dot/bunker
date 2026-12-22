/*
 * BUNKER — the bots speak. Recorded once (assets/audio/bots/<language>/<voice>/<line id>.mp3, see assets/audio/CREDITS.md); nothing is made while playing.
 * People come first: a bot stays silent while somebody talks, and stops when somebody begins. Everybody hears the language they read.
 * The host says which voice fits (js/bots.js) and only once everybody may know the person; without a voice or a recording the plate alone says it.
 * content/botvoices.js lists what has no recording, so nothing is asked for in vain.
 *   BUNKER_BOTVOICE.say(lineId, voice, lang) -> true when it is going to speak
 *   BUNKER_BOTVOICE.heard(levels, ownId)     how loud everybody is, from js/voice.js
 *   BUNKER_BOTVOICE.stop()
 */
(function (root) {
  "use strict";
  const TALK = 0.1, OWN = 0.25;       // from here somebody talks; your own microphone may hear a little of the bot itself
  const CALM = 900, LATE = 2500;      // ms: silence needed before a bot speaks; a recording that loads longer than this is not played any more
  let talked = -Infinity, end = null, turn = 0, playing = null;
  const clock = () => root.performance.now();
  const calm = () => clock() - talked >= CALM;

  const has = (id, voice, lang) => { const V = root.BUNKER_BOTVOICES; return !!V && V.voices.includes(voice) && V.langs.includes(lang) && !V.none.some((n) => id === n || id.startsWith(n + "_") || `${lang}/${voice}/${id}` === n); };
  function stop() { turn++; playing = null; if (end) { end(); end = null; } }
  function say(id, voice, lang) {
    const S = root.BUNKER_SOUND;
    stop();
    if (!S || !S.clip || S.muted || !calm() || !has(id, voice, lang)) return false;
    const mine = turn, from = clock();
    playing = { id, voice, lang };
    S.clip(`assets/audio/bots/${lang}/${voice}/${id}.mp3`, () => mine === turn && clock() - from < LATE && calm(), () => { if (mine === turn) { playing = null; end = null; } })
      .then((e) => { if (mine === turn) { end = e; if (!e) playing = null; } else if (e) e(); });
    return true;
  }
  function heard(levels, own) {
    if (!Object.keys(levels).some((id) => levels[id] > (id === own ? OWN : TALK))) return;
    talked = clock();
    if (playing) stop();
  }
  root.BUNKER_BOTVOICE = { say, heard, stop, has, get playing() { return playing; } };
})(typeof window !== "undefined" ? window : globalThis);

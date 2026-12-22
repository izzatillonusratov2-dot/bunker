/*
 * BUNKER — which recordings of the bots exist: assets/audio/bots/<lang>/<voice>/<line id>.mp3. A line for one age is recorded in the voices of that age only.
 * none: what has none on purpose, a line ("event4"), a whole moment ("chat": they answer a written question in writing) or one file ("uz/m-old/tie0").
 * assets/audio/bots/lines.json keeps the words that were recorded; tests/botvoice.test.js compares them with content/botlines.js.
 */
(function (root, factory) {
  if (typeof module !== "undefined" && module.exports) module.exports = factory();
  else root.BUNKER_BOTVOICES = factory();
})(typeof window !== "undefined" ? window : globalThis, function () {
  return {
    langs: ["en", "uz"],
    voices: ["m-young", "m-old", "w-young", "w-old"],
    none: ["chat", "accused7", "defense5", "disagree3", "event4", "event5", "reply_bad8", "reply_bad9", "talk_danger4", "talk_table9", "talk_table10", "talk_table11", "talk_useful3", "vote6", "uz/m-old/disagree0"]
  };
});

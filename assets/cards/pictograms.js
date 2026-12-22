/*
 * BUNKER card pictograms. Hand-drawn SVG on a 64 x 64 grid, one per category.
 * Ink is currentColor. Strokes are 3 units, round caps, so they stay crisp from 24 px to 400 px.
 * "--paper" is used where a line has to knock out what is underneath it.
 */
(function (root) {
const S = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';
const wrap = (body) => `<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">${body}</svg>`;

const P = {
  // Briefcase: work, papers, a trade.
  profession: wrap(`
    <path ${S} d="M24 21v-4.5a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3V21"/>
    <rect ${S} x="7" y="21" width="50" height="33" rx="4"/>
    <path ${S} d="M7 34h50"/>
    <rect x="27.5" y="30.5" width="9" height="8" rx="1.6" fill="currentColor"/>
    <path ${S} d="M15 54v3M49 54v3"/>`),

  // Double helix: sex and age, the body you were dealt.
  biology: wrap(`
    <path ${S} d="M22 6c0 12 20 16 20 26s-20 14-20 26"/>
    <path ${S} d="M42 6c0 12-20 16-20 26s20 14 20 26"/>
    <path ${S} d="M23.5 11h17M23.5 28h17M23.5 36h17M23.5 53h17" stroke-width="2.4"/>`),

  // Heart with a pulse line (no red cross: that emblem is protected).
  health: wrap(`
    <path ${S} d="M32 54C13 41 6 30 9.5 21.5 13 13 25 11 32 19.5 39 11 51 13 54.5 21.5 58 30 51 41 32 54z"/>
    <path fill="none" stroke="var(--paper,#e8dfc8)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" d="M5 33h13l4-8 5 16 4-12 3 4h25"/>
    <path ${S} d="M5 33h13l4-8 5 16 4-12 3 4h25"/>`),

  // Chess knight: what you do with your evenings.
  hobby: wrap(`
    <path fill="currentColor" d="M21 45c1-7 6-10 8-15-4 2-8 2.6-11.5 4.8-2.6-1.4-3.6-4.8-1.4-7.6L28 13.6c.6-2.8 3.6-4 5.3-1.6l.9 1.4C43 14.6 48.5 23 47.8 32.6 47.3 38.6 44 41.6 43.6 45z"/>
    <circle cx="29.5" cy="20.5" r="1.9" fill="var(--paper,#e8dfc8)"/>
    <path ${S} d="M18.5 50.5h29"/>
    <rect x="15" y="53" width="36" height="5" rx="1.5" fill="currentColor"/>`),

  // A wide eye with a pinprick pupil.
  phobia: wrap(`
    <path ${S} d="M4.5 33C16 16 48 16 59.5 33 48 50 16 50 4.5 33z"/>
    <circle ${S} cx="32" cy="33" r="10.5"/>
    <circle cx="32" cy="33" r="2.6" fill="currentColor"/>
    <path ${S} d="M32 12.5V6M20 15l-3-5.5M44 15l3-5.5M10.5 21l-5-3.5M53.5 21l5-3.5"/>`),

  // Upright suitcase with two straps.
  baggage: wrap(`
    <path ${S} d="M26 16v-6h12v6"/>
    <rect ${S} x="13" y="16" width="38" height="39" rx="4"/>
    <path ${S} d="M23 16v39M41 16v39"/>
    <rect x="20.5" y="31" width="5" height="6" rx="1" fill="currentColor"/>
    <rect x="38.5" y="31" width="5" height="6" rx="1" fill="currentColor"/>
    <circle cx="19" cy="58.5" r="2.2" fill="currentColor"/>
    <circle cx="45" cy="58.5" r="2.2" fill="currentColor"/>`),

  // Sealed envelope with a wax seal.
  fact: wrap(`
    <rect ${S} x="6" y="15" width="52" height="35" rx="2.5"/>
    <path ${S} d="M6.5 17.5 32 36l25.5-18.5"/>
    <circle cx="32" cy="37" r="8.5" fill="currentColor"/>
    <path fill="none" stroke="var(--paper,#e8dfc8)" stroke-width="2.2" stroke-linecap="round" d="M28.5 37h7M32 33.5v7"/>
    <path fill="currentColor" d="M27 44l-3 9 5-2.5 2 4 1-10.5zM37 44l3 9-5-2.5-2 4-1-10.5z"/>`),

  // Head in profile with a coiled thought.
  trait: wrap(`
    <path ${S} d="M22 57v-9.5C14.5 43.5 10.5 35 12 25.5 14 13 25.5 6.5 36 8c10 1.5 16 9.5 15.5 18.5l4 7.5c.8 1.6 0 2.8-1.7 2.8H51v6.5c0 3-2.6 5-5.6 4.4L40 46.6V57"/>
    <path ${S} stroke-width="2.6" d="M33.5 27.5a2.2 2.2 0 1 1-2.2-2.6 4.6 4.6 0 0 1 4.6 4.6 7 7 0 0 1-7 7 9.4 9.4 0 0 1-9.4-9.4 11.6 11.6 0 0 1 11.6-11.6"/>`),

  // Rubber stamp: a decree that changes the rules.
  action: wrap(`
    <circle ${S} cx="32" cy="11.5" r="6"/>
    <path ${S} d="M28.5 17.5h7l1.5 8.5h-10z"/>
    <rect ${S} x="13" y="26" width="38" height="10" rx="2"/>
    <rect x="9" y="36" width="46" height="6" rx="1.2" fill="currentColor"/>
    <path ${S} stroke-width="2.4" stroke-dasharray="4 4" d="M11 51.5h42M11 57.5h30"/>`),

  // Blast-door wheel, for the card back.
  wheel: wrap(`
    <circle ${S} cx="32" cy="32" r="22"/>
    <circle cx="32" cy="32" r="5.5" fill="currentColor"/>
    <path ${S} d="M32 10v44M10 32h44"/>
    <circle cx="32" cy="10" r="3.6" fill="currentColor"/><circle cx="32" cy="54" r="3.6" fill="currentColor"/>
    <circle cx="10" cy="32" r="3.6" fill="currentColor"/><circle cx="54" cy="32" r="3.6" fill="currentColor"/>`),
};

if (typeof module !== "undefined" && module.exports) module.exports = P;
else root.BUNKER_PICTOGRAMS = P;
})(typeof window !== "undefined" ? window : globalThis);

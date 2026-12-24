/*
 * BUNKER card renderer. Needs pictograms.js and cards.css.
 *   BunkerCards.card({ cat, label, text, note })  -> HTMLElement
 *   BunkerCards.back()                             -> HTMLElement
 *   BunkerCards.fit(el)                            -> shrinks long text to fit its bar
 * cat: profession | biology | health | hobby | phobia | baggage | fact | trait | action
 */
(function (root) {
  const P = root.BUNKER_PICTOGRAMS;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function card({ cat, label, text, note, lang }) {
    const el = document.createElement("article");
    el.className = `bk-card bk-card--${cat}`;
    if (lang) el.lang = lang;
    el.innerHTML =
      `<header class="bk-card__label"><span>${esc(label)}</span>${P[cat]}</header>` +
      `<div class="bk-card__face"></div>` +
      `<p class="bk-card__text">${esc(text)}${note ? `<small>${esc(note)}</small>` : ""}</p>`;
    return el;
  }

  function back(word = "No Room", sub = "") {
    const el = document.createElement("article");
    el.className = "bk-card bk-card--back";
    el.innerHTML = `<div class="bk-card__back">${P.wheel}<b>${esc(word).replace(/ (.+)/, "<br><em>$1</em>")}</b>${sub ? `<i>${esc(sub)}</i>` : ""}</div>`;
    return el;
  }

  // Shrink the text bar's font in small steps until nothing overflows. Run after fonts load.
  function fit(el) {
    const bar = el.querySelector(".bk-card__text");
    if (!bar) return;
    const w = el.getBoundingClientRect().width;
    let size = 7.4;
    bar.style.setProperty("--fit", size + "cqw");
    while (size > 4.6 && (bar.scrollHeight > bar.clientHeight + 1 || bar.scrollWidth > bar.clientWidth + 1)) {
      size -= 0.3;
      bar.style.setProperty("--fit", size.toFixed(2) + "cqw");
    }
    return { width: w, size };
  }

  root.BunkerCards = { card, back, fit };
})(typeof window !== "undefined" ? window : globalThis);

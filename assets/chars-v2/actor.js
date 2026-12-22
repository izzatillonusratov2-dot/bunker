/*
 * BunkerActor: one seated character built from a base image plus face patches
 * (<name>.webp, <name>.blink.webp, <name>.talk.webp in assets/chars/).
 *
 *   const a = BunkerActor.create("kitchen-f-young", { base: "chars/", frames: true });
 *   parent.append(a.el); a.talk(true);
 *
 * Idle motion: breathing and a slow sway (CSS), blinks at random intervals (JS).
 * Talking: the mouth patch flickers at speech rate and the body leans in.
 */
(function (root) {
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  function create(name, opts = {}) {
    const base = opts.base || "chars/";
    const el = document.createElement("div");
    el.className = "actor";
    el.style.setProperty("--d", `-${(Math.random() * 5).toFixed(2)}s`);
    const img = (src, cls) => { const i = new Image(); i.src = src; i.alt = ""; i.className = cls; i.draggable = false; return i; };
    const body = document.createElement("div");
    body.className = "actor__body";
    body.append(img(`${base}${name}.webp`, "actor__base"));
    let blinkEl = null, talkEl = null;
    if (opts.frames) {
      blinkEl = img(`${base}${name}.blink.webp`, "actor__patch");
      talkEl = img(`${base}${name}.talk.webp`, "actor__patch");
      body.append(blinkEl, talkEl);
    }
    el.append(body);

    let talking = false, talkTimer = 0, blinkTimer = 0;
    function blink() {
      if (!blinkEl || reduce) return;
      blinkEl.classList.add("is-on");
      setTimeout(() => blinkEl.classList.remove("is-on"), 130);
      // now and then a double blink
      if (Math.random() < 0.18) setTimeout(() => { blinkEl.classList.add("is-on"); setTimeout(() => blinkEl.classList.remove("is-on"), 110); }, 260);
      blinkTimer = setTimeout(blink, 2200 + Math.random() * 4200);
    }
    if (blinkEl) blinkTimer = setTimeout(blink, 600 + Math.random() * 3000);

    function mouth() {
      if (!talking) return;
      talkEl.classList.toggle("is-on");
      talkTimer = setTimeout(mouth, 90 + Math.random() * 160);
    }
    function talk(on) {
      talking = !!on && !!talkEl;
      el.classList.toggle("is-talking", talking);
      clearTimeout(talkTimer);
      if (talkEl) talkEl.classList.remove("is-on");
      if (talking && !reduce) mouth();
    }
    function destroy() { clearTimeout(blinkTimer); clearTimeout(talkTimer); el.remove(); }
    return { el, talk, blink, destroy };
  }

  root.BunkerActor = { create };
})(typeof window !== "undefined" ? window : globalThis);

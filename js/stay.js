/*
 * BUNKER — small things that keep friends connected: the one line that says what is happening to the
 * connection, the screen that stays on during a game, and knowing that the page is inside another app.
 *
 *   BUNKER_STAY.line(text, ms)   show the line (empty text: take it away); ms: it goes away by itself, in calm colours
 *   BUNKER_STAY.awake(on)        keep the screen on while true; silent where the browser can't
 *   BUNKER_STAY.inApp()          { app, ios } inside Telegram, Instagram or Facebook, else null
 */
(function (root) {
  "use strict";
  let box = null, gone = null;
  function line(text, ms) {
    if (!box) {
      box = document.createElement("p");
      box.id = "net-line"; box.className = "net-line"; box.setAttribute("role", "status"); box.hidden = true;
      document.body.appendChild(box);
    }
    clearTimeout(gone);
    box.textContent = text || "";
    box.hidden = !text;
    box.classList.toggle("is-good", !!ms);
    if (text && ms) gone = setTimeout(() => { box.hidden = true; }, ms);
  }

  let want = false, lock = null, asking = false;
  async function take() {
    if (!want || lock || asking || !navigator.wakeLock || document.visibilityState !== "visible") return;
    asking = true;
    try {
      const got = await navigator.wakeLock.request("screen");
      got.addEventListener("release", () => { if (lock === got) lock = null; });
      if (want) lock = got; else got.release();
    } catch (e) { /* low battery or not allowed: the next touch tries again */ }
    asking = false;
  }
  function awake(on) {
    want = on;
    if (on) take();
    else if (lock) { const l = lock; lock = null; Promise.resolve(l.release()).catch(() => {}); }
  }
  // the phone lets go of the lock when the page is left
  document.addEventListener("visibilitychange", take);
  root.addEventListener("pointerdown", take, { passive: true });

  function inApp() {
    const ua = navigator.userAgent || "";
    const app = /Instagram/i.test(ua) ? "Instagram" : /FBAN|FBAV/.test(ua) ? "Facebook" : /Telegram/i.test(ua) || root.TelegramWebviewProxy || root.TelegramWebview ? "Telegram" : null;
    return app ? { app, ios: /iPhone|iPad|iPod/.test(ua) } : null;
  }

  root.BUNKER_STAY = { line, awake, inApp };
})(window);

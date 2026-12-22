// The showcase page guards.html: buttons, dialogue and microphone around the shared room in stage.js.
import { Vector3 as V } from "three";
import { createStage } from "./stage.js";

const $ = (s) => document.querySelector(s), box = $("#view"), calm = matchMedia("(prefers-reduced-motion: reduce)").matches, note = $("#note"), SEATS = 12;
let stage; try { stage = await createStage(box, { calm, busy: (on) => { note.hidden = !on; } }); } catch (e) { $("#load").textContent = "A file did not load. Reload the page to try again."; throw e; }
const { person, seat, snap, renderer, scene, camera, lamp, fill, JOBS, CAST } = stage;
let mode = "one", index = 0, focus = null; const people = () => stage.here;
async function swap(g, id) { const p = await stage.swap(g, id); if (p && focus === g) focus = p; return p; }

// what the camera shows: one person, everybody, or whoever is talking
stage.shot = () => { const here = people(), wide = mode === "all" && !focus, two = mode === "all" ? 1.25 : 1; return wide ? { at: new V(0, 1.06, -1), hw: here.length > 7 ? 2 : .32 * here.length + .3, hh: .58 } : { at: (focus || here[0])?.root.position.clone().setY(1.17) ?? new V(0, 1.1, -1.2), hw: .5 * two, hh: .46 * two }; };
const inset = () => { stage.inset = { top: 0, left: 0, right: 0, bottom: $(".bar").offsetHeight * .85 }; }; inset(); addEventListener("resize", inset);

// ---------------------------------------------------------------- what they do
const line = $("#line"), R = (a) => a[Math.floor(Math.random() * a.length)]; let run = 0, micOn = false;
const wait = (s, id) => new Promise((ok, no) => setTimeout(() => id === run ? ok() : no("stop"), s * 1000)), say = (t) => { line.textContent = t; line.hidden = !t; };
function stop() { run++; focus = null; say(""); for (const g of people()) { g.hush(); g.listen(false); g.feel("calm"); g.eyes = "you"; } return run; }
const PARTS = { angry: ["doubt", "worry", "hurt"], smug: ["doubt", "warm", "stern"], talk: ["calm", "doubt", "calm"], warm: ["warm"], worry: ["worry", "calm"] };
async function speak(g, text, mood, id, to) {
  for (const o of people()) if (o !== g) { o.eyes = g; o.listen(); } if (mode === "all") focus = g; g.listen(false); g.eyes = to || "you"; say(text); await wait(.15, id); const L = g.say(text, { mood }); await wait(L * .5, id);
  for (const o of people()) if (o !== g && Math.random() < .5) o.feel(R(PARTS[mood] || PARTS.talk), 1.8); if (to) g.eyes = "you"; await wait(L * .5 + .3, id);
}
const DO = {
  async argue(id) {
    if (mode === "one") { for (const [t, m] of people()[0].cfg.lines) await speak(people()[0], t, m, id); }
    else { let last = null; for (let i = 0; i < Math.min(6, people().length + 1); i++) { const g = R(people().filter((x) => x !== last)), [t, m] = R(g.cfg.lines); await speak(g, t, m, id, last && Math.random() < .5 ? last : null); last = g; } }
    stop();
  },
  async vote(id) { for (const g of people()) { g.play("vote"); g.feel("vote", 3.4); await wait(.12, id); } await wait(1, id); for (const g of people()) if (people().length > 1) g.eyes = R(people().filter((x) => x !== g)); await wait(1.6, id); for (const g of people()) g.eyes = "you"; },
  async accuse(id) { const n = people().length > 1 ? Math.min(3, people().length - 1) : 1, who = [...people()].sort(() => Math.random() - .5).slice(0, n); for (const g of people()) { g.eyes = who.includes(g) ? "you" : who[0]; if (!who.includes(g)) g.listen(); } for (const g of who) { g.play("accuse", .15); g.feel("angry", 3); await wait(.42, id); say("You! It was you!"); g.say("You! It was you!", { gesture: false, mood: "angry" }); await wait(.25, id); } await wait(2.4, id); stop(); },
  async shock(id) { for (const g of people()) { g.play("shock", .1); g.feel("shock", 1); await wait(.05, id); } await wait(.95, id); for (const g of people()) { g.feel("after", 1.8); if (people().length > 1) g.eyes = R(people().filter((x) => x !== g)); } await wait(1.4, id); for (const g of people()) g.eyes = "you"; },
  async think(id) { for (const g of people()) { g.play("think", .3); g.feel("think", 3.2); g.eyes = R(["table", "away"]); await wait(.13, id); } await wait(2.6, id); for (const g of people()) g.eyes = "you"; },
};
const start = (n) => { const id = stop(); return DO[n](id).catch((e) => { if (e !== "stop") throw e; }); };

// your own voice moves the lips: loudness opens the jaw, brightness shapes the lips. The sound never leaves this page.
let mic = null; const micBtn = $("[data-act=mic]");
async function toggleMic() {
  if (mic) { mic.stream.getTracks().forEach((t) => t.stop()); mic.ctx.close(); mic = null; micBtn.setAttribute("aria-pressed", "false"); say(""); for (const g of people()) { g.mic = 0; g.play("idle", .4); } return; }
  stop(); try { const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }), ctx = new AudioContext(), an = ctx.createAnalyser(); an.fftSize = 1024; an.smoothingTimeConstant = .35; ctx.createMediaStreamSource(stream).connect(an); mic = { stream, ctx, an, f: new Uint8Array(an.frequencyBinCount), peak: .25, quiet: 0 }; micBtn.setAttribute("aria-pressed", "true"); say("Say something. The lips follow you."); setTimeout(() => { if (mic) say(""); }, 3500); }
  catch { say("The microphone is blocked. Allow it in the browser, then press the button again."); }
}
function hear(dt) {
  if (!mic) return; const { an, f, ctx } = mic; an.getByteFrequencyData(f); const hz = ctx.sampleRate / an.fftSize; let e = 0, lo = 0, hi = 0; for (let i = Math.floor(120 / hz); i < 4500 / hz; i++) { const q = (f[i] / 255) ** 2; e += q; if (i * hz < 900) lo += q; else hi += q; } e = Math.sqrt(e / (4400 / hz)); mic.peak = Math.max(.12, mic.peak * (1 - dt * .06), e); const m = Math.max(0, e / mic.peak - .22) / .78, br = hi / (lo + hi + 1e-4) * 1.5; mic.quiet = m > .08 ? 0 : mic.quiet + dt; const who = people()[mode === "one" ? 0 : Math.floor(people().length / 2)];
  for (const g of people()) { const on = g === who; g.mic = on ? m : 0; g.bright = br; if (!on) { g.eyes = who; continue; } if (mic.quiet === 0 && g.cur === g.act.idle) g.play(g.nextTalk(), .4); if (mic.quiet > .8 && g.talking) g.play("idle", .5); }
}

// ---------------------------------------------------------------- who is on screen
const TABLES = Math.ceil(JOBS.length / SEATS) + 1, nameBtn = $("#name"), sheet = $("#sheet"); let want = 0;
async function show(m = mode, i = index) {
  const me = ++want; mode = m; index = (i + (m === "one" ? CAST.length : TABLES)) % (m === "one" ? CAST.length : TABLES); const last = index === TABLES - 1, ids = m === "one" ? [CAST[index].id] : last ? Array.from({ length: SEATS }, (_, i) => `stranger ${i + 1}`) : JOBS.slice(index * SEATS, index * SEATS + SEATS).map((c) => c.id); nameBtn.textContent = m === "one" ? CAST[index].en : last ? "Twelve strangers" : `Table ${index + 1} of ${TABLES}`; $("#group").setAttribute("aria-pressed", m === "all");
  let list; try { list = await Promise.all(ids.map((q) => person(q === "stranger" ? "stranger 1" : q))); } catch (e) { say("A character did not load. Check your connection and press the name again."); throw e; } if (me !== want) return; stop(); seat(list); snap(); history.replaceState(null, "", m === "one" ? "#" + ids[0] : "#table" + (index + 1));
}
const go = (d) => show(mode, index + d); $("#prev").onclick = () => go(-1); $("#next").onclick = () => go(1); $("#group").onclick = () => mode === "one" ? show("all", Math.floor(index / SEATS)) : show("one", index * SEATS);
for (const [i, c] of CAST.entries()) { const b = document.createElement("button"); b.textContent = c.en; b.onclick = () => { sheet.close(); show("one", i); }; $("#list").append(b); } nameBtn.onclick = () => sheet.showModal(); $("#close").onclick = () => sheet.close(); sheet.addEventListener("click", (e) => { if (e.target === sheet) sheet.close(); });
addEventListener("keydown", (e) => { if (sheet.open) return; if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); });
$("#acts").addEventListener("click", (e) => { const n = e.target.closest("button")?.dataset.act; if (n === "mic") toggleMic(); else if (n) start(n); });

const tag = $("#tag"), spot = new V(); stage.tick = hear;
stage.after = () => { if (mode === "all" && focus) { focus.headPos(spot); spot.y += .26; const p = stage.toScreen(spot); tag.hidden = !p.front; tag.textContent = focus.name; tag.style.transform = `translate(${p.x.toFixed(1)}px, ${Math.max(8, p.y - 34).toFixed(1)}px) translateX(-50%)`; } else tag.hidden = true; };
const h0 = location.hash.slice(1), t0 = /^table(\d+)$/.exec(h0); await show(t0 ? "all" : "one", t0 ? t0[1] - 1 : Math.max(0, CAST.findIndex((c) => c.id === h0))); stage.size();
window.bunker = { get here() { return people(); }, show, person, CAST, start, stop, swap, frame: stage.frame, renderer, lamp, fill, scene, camera, seat, snap };
renderer.compile(scene, camera); $("#load").remove(); stage.run(true); if (!calm) setTimeout(() => { if (run <= 1) start("argue"); }, 1400);

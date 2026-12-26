/*
 * BUNKER — sound. Effects are synthesised with the Web Audio API. The two background
 * loops ("lobby" and "room") are real recordings from assets/audio/ (see CREDITS.md);
 * if a file can't be loaded, the synthesised hum plays instead.
 * Audio starts only after the first user gesture. Mute is remembered.
 */
(function (root) {
  "use strict";
  const KEY = "bunker-mute";
  let ctx = null, master = null, voices = null, speaking = 0, humNodes = null, noiseBuf = null;
  let walls = null, behind = false; // the background loops go through the wall when you stand outside
  let muted = false;
  try { muted = localStorage.getItem(KEY) === "1"; } catch (e) { /* */ }
  // Background loops. Files are normalised to the same loudness; `gain` sets the level in the mix.
  const LOOPS = {
    lobby: { file: "assets/audio/lobby", gain: 0.5 },
    room: { file: "assets/audio/room", gain: 0.26 }
  };
  const SAMPLES = { door: { file: "assets/audio/door", gain: 0.8 } }; // one-shot effects
  const FADE = 2.5; // crossfade time constant window, seconds
  let want = "lobby";      // which loop the game wants right now (null = none)
  let current = null;      // { name, gain, src } while a loop or the fallback hum is playing
  const buffers = {};      // name -> AudioBuffer | "failed" | Promise

  function init() {
    if (ctx) return;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = level();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    walls = ctx.createBiquadFilter(); walls.type = "lowpass"; walls.Q.value = .4; walls.frequency.value = behind ? 300 : 18000; walls.connect(master);
    voices = ctx.createGain(); voices.gain.value = muted ? 0 : 1; voices.connect(comp);      // the bots have their own way out: they do not step back with the noises
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    applyAmbient();
  }
  function gesture() {
    init();
    if (ctx && ctx.state === "suspended") ctx.resume();
  }
  ["pointerdown", "keydown", "touchend"].forEach((ev) => root.addEventListener(ev, gesture, { passive: true }));

  const ready = () => ctx && !muted && ctx.state === "running";

  function noise(dur) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const off = Math.random() * 1.5;
    return { src, start: (t) => { src.start(t, off); src.stop(t + dur + 0.05); } };
  }
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }

  function tick() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const n = noise(0.04);
    const hp = ctx.createBiquadFilter(); hp.type = "bandpass"; hp.frequency.value = 2400 + Math.random() * 1600; hp.Q.value = 1.4;
    const g = ctx.createGain(); env(g, t, 0.002, 0.35, 0.03);
    n.src.connect(hp); hp.connect(g); g.connect(master); n.start(t);
    const o = ctx.createOscillator(); o.type = "square"; o.frequency.value = 180 + Math.random() * 40;
    const g2 = ctx.createGain(); env(g2, t, 0.001, 0.05, 0.02);
    o.connect(g2); g2.connect(master); o.start(t); o.stop(t + 0.05);
  }

  function flip() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const n = noise(0.22);
    const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(3200, t); bp.frequency.exponentialRampToValueAtTime(500, t + 0.2);
    const g = ctx.createGain(); env(g, t, 0.02, 0.3, 0.18);
    n.src.connect(bp); bp.connect(g); g.connect(master); n.start(t);
  }

  function stamp(heavy) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(heavy ? 150 : 210, t); o.frequency.exponentialRampToValueAtTime(heavy ? 38 : 70, t + 0.16);
    const g = ctx.createGain(); env(g, t, 0.003, heavy ? 1.0 : 0.55, heavy ? 0.35 : 0.16);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.5);
    const n = noise(0.12);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = heavy ? 900 : 1600;
    const g2 = ctx.createGain(); env(g2, t, 0.002, heavy ? 0.7 : 0.35, 0.09);
    n.src.connect(lp); lp.connect(g2); g2.connect(master); n.start(t);
  }

  /** One struck tone that dies away. */
  function ping(f, t, peak, dec, type) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type || "sine"; o.frequency.value = f; env(g, t, 0.004, peak, dec);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dec + 0.1); return o;
  }
  /** A card is opened: paper, and two glass notes on top of it. */
  function card() {
    if (!ready()) return;
    flip(); const t = ctx.currentTime + 0.12; ping(659, t, 0.05, 0.5); ping(988, t + 0.09, 0.035, 0.7);
  }
  /** Something happens: a breath that swells, a low blow, two notes that do not get along. */
  function event() {
    if (!ready()) return;
    const t = ctx.currentTime, n = noise(0.7), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = "bandpass"; bp.Q.value = 1.6;
    bp.frequency.setValueAtTime(240, t); bp.frequency.exponentialRampToValueAtTime(1500, t + 0.5);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.5); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.62);
    n.src.connect(bp); bp.connect(g); g.connect(master); n.start(t);
    ping(98, t + 0.52, 0.3, 0.8); ping(311, t + 0.52, 0.045, 1.5, "triangle"); ping(330, t + 0.6, 0.035, 1.6, "triangle");
  }
  /** A vote falls into the box: a wooden knock. Several at once stay apart. */
  let knocked = 0;
  function vote(own) {
    if (!ready()) return;
    const t = Math.max(ctx.currentTime, knocked + 0.11); if (t > ctx.currentTime + 0.8) return; knocked = t;
    const k = 0.92 + Math.random() * 0.16, peak = own ? 0.3 : 0.15, o = ping(310 * k, t, peak, 0.09), n = noise(0.05), lp = ctx.createBiquadFilter(), g = ctx.createGain();
    o.frequency.setValueAtTime(310 * k, t); o.frequency.exponentialRampToValueAtTime(170 * k, t + 0.08);
    lp.type = "bandpass"; lp.frequency.value = 1100 * k; lp.Q.value = 2; env(g, t, 0.001, peak * 0.8, 0.035); n.src.connect(lp); lp.connect(g); g.connect(master); n.start(t);
  }
  /** The radio on the table looks for its station. */
  function radio() {
    if (!ready()) return;
    const t = ctx.currentTime, n = noise(0.55), bp = ctx.createBiquadFilter(), g = ctx.createGain(); bp.type = "bandpass"; bp.Q.value = 3;
    [900, 2600, 1300, 1900].forEach((f, i) => bp.frequency.setValueAtTime(f, t + i * 0.12)); env(g, t, 0.02, 0.09, 0.5); n.src.connect(bp); bp.connect(g); g.connect(master); n.start(t);
    const o = ping(1200, t + 0.08, 0.02, 0.3); o.frequency.exponentialRampToValueAtTime(480, t + 0.34);
  }

  function alarm() {
    if (!ready()) return;
    const t0 = ctx.currentTime;
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    lp.connect(g); g.connect(master);
    const o = ctx.createOscillator(); o.type = "sawtooth";
    for (let i = 0; i < 3; i++) {
      const t = t0 + i * 0.36;
      o.frequency.setValueAtTime(620, t);
      o.frequency.setValueAtTime(470, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.09, t + 0.02);
      g.gain.setValueAtTime(0.09, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    }
    o.connect(lp); o.start(t0); o.stop(t0 + 1.1);
  }

  function clang() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const door = buffers.door;
    if (door && door !== "failed" && !door.then) {   // recorded blast door; synthesised one below is the fallback
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = door; g.gain.value = SAMPLES.door.gain;
      src.connect(g); g.connect(master); src.start(t);
      return;
    }
    [112, 231, 347, 509, 733, 1021].forEach((f, i) => {
      const o = ctx.createOscillator(); o.type = i % 2 ? "triangle" : "sine";
      o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.01);
      const g = ctx.createGain(); env(g, t + 0.02, 0.004, 0.22 / (i + 1), 2.6 - i * 0.3);
      o.connect(g); g.connect(master); o.start(t); o.stop(t + 3);
    });
    const o = ctx.createOscillator(); o.type = "sine";
    o.frequency.setValueAtTime(90, t); o.frequency.exponentialRampToValueAtTime(30, t + 0.4);
    const g = ctx.createGain(); env(g, t, 0.005, 1.0, 0.6);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.8);
    const n = noise(0.5);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 600;
    const g2 = ctx.createGain(); env(g2, t, 0.004, 0.6, 0.45);
    n.src.connect(lp); lp.connect(g2); g2.connect(master); n.start(t);
  }

  /** The blast door opens: the wheel grinds, the bolts fall back, the leaf rolls. */
  function open() {
    if (!ready()) return;
    const t = ctx.currentTime;
    for (let i = 0; i < 9; i++) {                         // the wheel, one tooth after another
      const n = noise(0.07), bp = ctx.createBiquadFilter(), g = ctx.createGain(), at = t + 0.08 + i * 0.15;
      bp.type = "bandpass"; bp.frequency.value = 620 + (i % 3) * 170; bp.Q.value = 7; env(g, at, 0.004, 0.55, 0.07);
      n.src.connect(bp); bp.connect(g); g.connect(master); n.start(at);
    }
    setTimeout(() => stamp(true), 1330);
    const n = noise(3.4), lp = ctx.createBiquadFilter(), g = ctx.createGain(), s = t + 1.45;      // tons of steel
    lp.type = "lowpass"; lp.frequency.setValueAtTime(130, s); lp.frequency.linearRampToValueAtTime(240, s + 1.6); lp.frequency.linearRampToValueAtTime(90, s + 3.2);
    g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(1.1, s + 0.5); g.gain.setValueAtTime(1.1, s + 1.9); g.gain.exponentialRampToValueAtTime(0.0001, s + 3.3);
    n.src.connect(lp); lp.connect(g); g.connect(master); n.start(s);
    const o = ctx.createOscillator(), of = ctx.createBiquadFilter(), og = ctx.createGain();       // the hinges complain
    o.type = "sawtooth"; o.frequency.setValueAtTime(74, s + 0.2); o.frequency.linearRampToValueAtTime(121, s + 1.2); o.frequency.linearRampToValueAtTime(88, s + 2.4);
    of.type = "bandpass"; of.frequency.value = 540; of.Q.value = 5; og.gain.setValueAtTime(0.0001, s + 0.2); og.gain.exponentialRampToValueAtTime(0.11, s + 0.7); og.gain.exponentialRampToValueAtTime(0.0001, s + 2.5);
    o.connect(of); of.connect(og); og.connect(master); o.start(s + 0.2); o.stop(s + 2.6);
    const h = noise(1.8), hp = ctx.createBiquadFilter(), hg = ctx.createGain();                   // steam
    hp.type = "highpass"; hp.frequency.value = 2600; env(hg, s, 0.12, 0.1, 1.5); h.src.connect(hp); hp.connect(hg); hg.connect(master); h.start(s);
  }

  function beep() {
    if (!ready()) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.value = 980;
    const g = ctx.createGain(); env(g, t, 0.002, 0.07, 0.05);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.08);
  }

  function synthHumStart() {
    if (!ctx || humNodes) return;
    const g = ctx.createGain(); g.gain.value = 0.0001;
    g.gain.exponentialRampToValueAtTime(0.022, ctx.currentTime + 3);
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 260;
    const o1 = ctx.createOscillator(); o1.type = "sine"; o1.frequency.value = 50;
    const o2 = ctx.createOscillator(); o2.type = "triangle"; o2.frequency.value = 100.4;
    const g2 = ctx.createGain(); g2.gain.value = 0.35;
    const n = ctx.createBufferSource(); n.buffer = noiseBuf; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = "lowpass"; nf.frequency.value = 140;
    const ng = ctx.createGain(); ng.gain.value = 0.5;
    o1.connect(lp); o2.connect(g2); g2.connect(lp); n.connect(nf); nf.connect(ng); ng.connect(lp);
    lp.connect(g); g.connect(master);
    o1.start(); o2.start(); n.start();
    humNodes = { g, stop() { try { o1.stop(); o2.stop(); n.stop(); } catch (e) { /* */ } } };
  }
  function synthHumStop() {
    if (!humNodes || !ctx) return;
    const h = humNodes; humNodes = null;
    h.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.4);
    setTimeout(() => h.stop(), 1500);
  }

  /* ---------- background loops ---------- */
  function format() {
    try {
      const a = new Audio();
      if (a.canPlayType('audio/ogg; codecs="opus"')) return "ogg";
    } catch (e) { /* */ }
    return "mp3";
  }
  function load(name) {
    const have = buffers[name];
    if (have) return Promise.resolve(have);
    const def = LOOPS[name] || SAMPLES[name];
    buffers[name] = fetch(def.file + "." + format())
      .then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.arrayBuffer(); })
      .then((ab) => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)))
      .then((buf) => (buffers[name] = buf))
      .catch(() => (buffers[name] = "failed"));
    return buffers[name];
  }
  function fadeOut(cur) {
    if (!cur || !ctx) return;
    if (cur.hum) { synthHumStop(); return; }
    cur.gain.gain.cancelScheduledValues(ctx.currentTime);
    cur.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, FADE / 4);
    setTimeout(() => { try { cur.src.stop(); } catch (e) { /* */ } cur.gain.disconnect(); }, FADE * 1000 + 400);
  }
  function playLoop(name, buf) {
    const g = ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.setTargetAtTime(LOOPS[name].gain, ctx.currentTime, FADE / 4);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    src.connect(g); g.connect(walls);
    src.start();
    return { name, gain: g, src };
  }
  /** While something more urgent is being loaded, the big sound files wait. What is here already plays on. */
  let waiting = false;
  function wait(on) { waiting = !!on; if (!waiting) applyAmbient(); }
  function applyAmbient() {
    if (!ctx || (waiting && want && !buffers[want])) return;
    load("door"); // ready by the time somebody has to leave
    const name = want;
    if (!name) { fadeOut(current); current = null; return; }
    if (current && current.name === name) return;
    load(name).then((buf) => {
      if (want !== name || !ctx) return;          // the game moved on while loading
      if (current && current.name === name) return;
      fadeOut(current);
      if (buf === "failed") { current = { name, hum: true }; synthHumStart(); return; }
      current = playLoop(name, buf);
    });
  }
  /** ambient("lobby" | "room" | null): crossfade to that loop, or fade out. */
  function ambient(name) {
    want = LOOPS[name] ? name : null;
    applyAmbient();
  }

  /** One recorded sentence. wanted(): still right to play it once it is here? -> Promise of a function that ends it softly, or null. */
  const clips = new Map();
  /** how, for a bot: { voice: true, rate: pitch, tone, body: dB of the highs and the lows, pan, mask: through a gas mask, begin(seconds), level(0 to 1) } */
  function clip(url, wanted, over, how) {
    if (!ready()) return Promise.resolve(null);
    return fetchClip(url).then((buf) => {
      if (!ready() || !wanted()) return null;
      const src = ctx.createBufferSource(), g = ctx.createGain();
      src.buffer = buf; src.connect(g);
      if (!how || !how.voice) { g.connect(master); src.onended = over; src.start(); return () => { g.gain.setTargetAtTime(0, ctx.currentTime, .04); try { src.stop(ctx.currentTime + .25); } catch (e) { /* */ } }; }
      src.playbackRate.value = how.rate; g.gain.value = how.mask ? 1.5 : 1.25;
      const chain = [g], node = (type, f, v, q) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; if (v !== undefined) n.gain.value = v; if (q) n.Q.value = q; chain.push(n); };
      if (how.mask) { node("highpass", 320); node("lowpass", 2500); node("peaking", 1150, 7, 1.1); } else { node("lowshelf", 240, how.body); node("highshelf", 2600, how.tone); }
      if (ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = how.pan; chain.push(p); }
      const an = ctx.createAnalyser(), data = new Uint8Array(512); an.fftSize = 512; g.connect(an);
      chain.forEach((n, i) => n.connect(chain[i + 1] || voices));
      const watch = setInterval(() => { an.getByteTimeDomainData(data); let e = 0; for (const x of data) e += (x - 128) * (x - 128); how.level(Math.min(1, Math.sqrt(e / data.length) / 128 * 2.7)); }, 40);
      let done = false; const finish = () => { if (done) return; done = true; clearInterval(watch); how.level(0); speaking--; settle(); chain[chain.length - 1].disconnect(); };
      src.onended = () => { finish(); over(); }; speaking++; settle(); src.start(); how.begin(buf.duration / how.rate);
      return () => { src.onended = finish; g.gain.setTargetAtTime(0, ctx.currentTime, .06); try { src.stop(ctx.currentTime + .3); } catch (e) { /* */ } };
    }).catch(() => null);
  }
  function fetchClip(url) {
    if (!ctx) return Promise.reject(new Error("no sound yet"));
    let got = clips.get(url);
    if (!got) {
      got = fetch(url).then((r) => { if (!r.ok) throw new Error("http " + r.status); return r.arrayBuffer(); }).then((ab) => new Promise((ok, no) => ctx.decodeAudioData(ab, ok, no)));
      got.catch(() => clips.delete(url));
      clips.set(url, got);
      if (clips.size > 24) clips.delete(clips.keys().next().value);
    }
    return got;
  }

  /** You stand outside: the room is heard through steel. */
  function muffle(on) { if (on === behind) return; behind = !!on; if (walls) walls.frequency.setTargetAtTime(on ? 300 : 18000, ctx.currentTime, .25); }

  // the game's own noise steps back while people talk
  let ducked = false;
  function level() { return muted ? 0 : ducked ? 0.3 : speaking > 0 ? 0.55 : 0.9; }
  function settle() { if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.12); if (voices) voices.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.05); }
  function duck(on) { ducked = !!on; if (master) master.gain.setTargetAtTime(level(), ctx.currentTime, 0.2); }

  function setMuted(m) {
    muted = !!m;
    try { localStorage.setItem(KEY, muted ? "1" : "0"); } catch (e) { /* */ }
    settle();
  }

  root.BUNKER_SOUND = {
    tick, flip, card, event, vote, radio, stamp, alarm, clang, open, beep, ambient, wait, muffle, duck, clip, fetchClip: (url) => { fetchClip(url).catch(() => {}); }, setMuted,
    // kept for older callers: the hum is now the "room" loop
    startHum() { ambient("room"); }, stopHum() { ambient("lobby"); },
    get muted() { return muted; },
    get ambientName() { return current ? current.name + (current.hum ? ":hum" : "") : null; }
  };
})(window);

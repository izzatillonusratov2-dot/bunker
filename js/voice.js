/*
 * BUNKER — voice chat. A mesh of WebRTC connections between the players who pressed "Join voice".
 * The host only keeps the list of who is in and passes notes between them, over the game's own channel
 * (so it works in ?local=1 too):
 *   to the host:   { t:"voice", on, muted, n }     { t:"rtc", to, data }
 *   from the host: { t:"voice", members:{ id:{ muted, n } } }     { t:"rtc", from, data }
 * The smaller player id makes the offer. n is new with every join, so a reload gets a fresh connection.
 *
 *   BUNKER_VOICE.init({ send, me, name, changed, say, levels })
 *   join(), toggle(), leave(), stop(), onMessage(msg), buttons(inGame), state()
 */
(function (root) {
  "use strict";
  const I = root.BUNKER_I18N, Net = root.BUNKER_NET, Snd = root.BUNKER_SOUND, t = I.t;
  const DEAF_MS = 15000, RETRY_MS = 10000, TALK = 0.08;

  let hooks = null, joined = false, joining = false, muted = false, stream = null, ctx = null, mine = null, n = 0, timer = null;
  let members = {};
  const peers = new Map(); // playerId -> { pc, n, audio, meter, queue, chain, since, told, restarted, again }
  const levels = {};

  const me = () => hooks && hooks.me();
  const tell = () => hooks.send({ t: "voice", on: joined, muted, n });

  /* ---------- loudness ---------- */
  function meter(src) {
    if (!ctx) return null;
    try {
      const an = ctx.createAnalyser(); an.fftSize = 512;
      const node = ctx.createMediaStreamSource(src); node.connect(an); // never to the speakers: the <audio> element plays it
      return { an, node, data: new Uint8Array(an.fftSize), peak: 0.05, level: 0 };
    } catch (e) { return null; }
  }
  function loudness(m) {
    if (!m) return 0;
    m.an.getByteTimeDomainData(m.data);
    let e = 0;
    for (let i = 0; i < m.data.length; i++) { const x = (m.data[i] - 128) / 128; e += x * x; }
    const rms = Math.sqrt(e / m.data.length);
    m.peak = Math.max(0.05, m.peak * 0.995, rms);
    const now = rms > 0.015 ? Math.max(0, rms / m.peak - 0.15) / 0.85 : 0;
    m.level += (now - m.level) * (now > m.level ? 0.7 : 0.3);
    return m.level < 0.02 ? 0 : m.level;
  }

  /* ---------- one connection ---------- */
  function note(id, data) { hooks.send({ t: "rtc", to: id, data }); }
  function peer(id) {
    let p = peers.get(id);
    if (p) return p;
    const pc = new RTCPeerConnection({ iceServers: Net.iceServers() });
    p = { pc, n: members[id] && members[id].n, audio: null, meter: null, queue: [], chain: Promise.resolve(), since: Date.now(), told: false, restarted: false, again: null };
    peers.set(id, p);
    stream.getTracks().forEach((tr) => pc.addTrack(tr, stream));
    pc.onicecandidate = (e) => { if (e.candidate && peers.get(id) === p) note(id, { c: e.candidate.toJSON() }); };
    pc.ontrack = (e) => {
      const src = e.streams[0] || new MediaStream([e.track]);
      if (!p.audio) {
        p.audio = document.createElement("audio");
        p.audio.autoplay = true; p.audio.setAttribute("playsinline", ""); p.audio.hidden = true; p.audio.dataset.voice = id;
        document.body.appendChild(p.audio);
      }
      p.audio.srcObject = src;
      play(p.audio);
      p.meter = meter(src);
    };
    pc.onconnectionstatechange = () => {
      if (peers.get(id) !== p) return;
      if (pc.connectionState === "connected") { p.since = 0; p.restarted = false; clearInterval(p.again); p.again = null; }
      else if (!p.since) p.since = Date.now();
      if (pc.connectionState === "failed" && me() < id && !p.again) {
        if (!p.restarted) { p.restarted = true; offer(id, p, true); }
        p.again = setInterval(() => offer(id, p, true), RETRY_MS);
      }
    };
    if (me() < id) offer(id, p, false);
    return p;
  }
  // everything that touches one connection happens in turn
  function queue(p, job) { p.chain = p.chain.then(job).catch((e) => console.warn("voice:", e && e.message)); }
  function offer(id, p, iceRestart) {
    queue(p, async () => {
      if (peers.get(id) !== p) return;
      await p.pc.setLocalDescription(await p.pc.createOffer({ iceRestart }));
      note(id, { sdp: p.pc.localDescription.toJSON() });
    });
  }
  function onNote(from, data) {
    if (!joined || !data || from === me()) return;
    const p = peer(from);
    queue(p, async () => {
      const pc = p.pc;
      if (peers.get(from) !== p) return;
      if (data.sdp) {
        if (data.sdp.type === "answer" && pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(data.sdp);
        for (const c of p.queue.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (data.sdp.type === "offer") {
          await pc.setLocalDescription(await pc.createAnswer());
          note(from, { sdp: pc.localDescription.toJSON() });
        }
      } else if (data.c) {
        if (pc.remoteDescription) await pc.addIceCandidate(data.c).catch(() => {});
        else p.queue.push(data.c);
      }
    });
  }
  function drop(id) {
    const p = peers.get(id);
    if (!p) return;
    peers.delete(id);
    clearInterval(p.again);
    if (p.meter) p.meter.node.disconnect();
    if (p.audio) { p.audio.srcObject = null; p.audio.remove(); }
    p.pc.close();
  }
  const dropAll = () => Array.from(peers.keys()).forEach(drop);

  // a phone may refuse to start sound by itself: the next touch starts it
  function play(audio) { const x = audio.play(); if (x && x.catch) x.catch(() => {}); }
  ["pointerdown", "keydown", "touchend"].forEach((ev) => root.addEventListener(ev, () => {
    if (!joined) return;
    if (ctx && ctx.state === "suspended") ctx.resume();
    peers.forEach((p) => { if (p.audio && p.audio.paused) play(p.audio); });
  }, { passive: true }));

  /* ---------- the list from the host ---------- */
  function onList(list) {
    members = list || {};
    if (joined) {
      // the host does not know about us (we came back after a lost connection): start again
      if (!members[me()]) { dropAll(); tell(); }
      else {
        Array.from(peers.keys()).forEach((id) => { const p = peers.get(id), m = members[id]; if (!m || (p.n !== undefined && p.n !== m.n)) drop(id); else p.n = m.n; });
        Object.keys(members).forEach((id) => { if (id !== me()) peer(id); });
      }
    }
    run();
    hooks.changed();
  }
  // the name tags and the table are kept up to date while anybody is in voice
  function run() {
    const need = joined || Object.keys(members).length > 0;
    if (need && !timer) timer = setInterval(look, 60);
    else if (!need) { clearInterval(timer); timer = null; }
    look();
  }
  function onMessage(msg) {
    if (!hooks) return;
    if (msg.t === "voice") onList(msg.members);
    else if (msg.t === "rtc") onNote(msg.from, msg.data);
  }

  /* ---------- the button ---------- */
  async function join() {
    if (joined || joining) return;
    const media = root.navigator.mediaDevices;
    if (!media || !media.getUserMedia) { hooks.say(t(root.isSecureContext ? "voiceFail" : "voiceInsecure")); return; }
    if (!root.RTCPeerConnection) { hooks.say(t("voiceFail")); return; }
    joining = true;
    // made inside the press, so phones let it run
    try { ctx = ctx || new (root.AudioContext || root.webkitAudioContext)(); ctx.resume(); } catch (e) { ctx = null; }
    const asked = n = Date.now();
    try {
      const got = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!joining || asked !== n) { got.getTracks().forEach((tr) => tr.stop()); return; }
      stream = got;
    } catch (e) {
      joining = false;
      const name = e && e.name;
      hooks.say(t(name === "NotAllowedError" || name === "SecurityError" ? "voiceBlocked" : name === "NotFoundError" || name === "OverconstrainedError" ? "voiceNoMic" : "voiceFail"));
      return;
    }
    joining = false; joined = true; muted = false;
    mine = meter(stream);
    Snd.duck(true);
    run();
    tell();
    hooks.changed();
  }
  function toggle() {
    if (!joined) return join();
    muted = !muted;
    stream.getAudioTracks().forEach((tr) => { tr.enabled = !muted; });
    tell();
    hooks.changed();
  }
  /** Out of the voice room. The microphone is let go. */
  function leave() {
    if (!joined) return;
    joined = false; muted = false;
    tell();
    close();
    hooks.changed();
  }
  function close() {
    joining = false; joined = false; muted = false;
    dropAll();
    if (stream) stream.getTracks().forEach((tr) => tr.stop());
    stream = null;
    if (mine) mine.node.disconnect();
    mine = null;
    Snd.duck(false);
    run();
  }
  /** Out of the game altogether. */
  function stop() { members = {}; close(); }

  /* ---------- who is speaking ---------- */
  function look() {
    if (!hooks) return;
    const now = Date.now(), self = me();
    for (const id of Object.keys(levels)) delete levels[id];
    Object.keys(members).forEach((id) => {
      const p = peers.get(id);
      levels[id] = members[id].muted ? 0 : loudness(id === self ? mine : p && p.meter);
      if (p && p.since && !p.told && now - p.since > DEAF_MS) { p.told = true; hooks.say(t("voiceDeaf", { name: hooks.name(id) })); }
    });
    mark(self);
    hooks.levels(levels, members);
  }
  // the light and the crossed microphone sit on the name tags, wherever they are drawn
  function mark(self) {
    document.querySelectorAll("[data-pid], [data-guest]").forEach((el) => {
      const id = el.dataset.pid || el.dataset.guest, m = members[id], talks = !!m && levels[id] > TALK, off = !!m && m.muted;
      el.classList.toggle("is-speaking", talks);
      let x = el.querySelector(":scope > .mic-off");
      if (off && !x) { x = document.createElement("i"); x.className = "mic-off"; x.innerHTML = ICON.off; el.appendChild(x); }
      else if (!off && x) x.remove();
    });
    document.querySelectorAll(".voice-mic").forEach((el) => el.classList.toggle("is-speaking", !!levels[self] && levels[self] > TALK));
  }

  const S = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
  const svg = (b) => `<svg viewBox="0 0 28 28" aria-hidden="true" focusable="false">${b}</svg>`;
  const MIC = `<rect x="10.5" y="3.5" width="7" height="13" rx="3.5" fill="currentColor"/><path ${S} d="M6.5 13a7.5 7.5 0 0 0 15 0M14 20.5V25M10 25h8"/>`;
  const ICON = { mic: svg(MIC), off: svg(MIC + `<path ${S} d="M4 4l20 20"/>`), leave: svg(`<path ${S} d="M7 7l14 14M21 7 7 21"/>`) };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  /** The square buttons for a top bar. onlyIn: show nothing until somebody has joined. */
  function buttons(onlyIn) {
    if (!joined) return onlyIn ? "" : `<div class="voice" data-k="voice"><button type="button" class="pl pl-s voice-join" data-act="voice">${ICON.mic}<span>${esc(t("voiceJoin"))}</span></button></div>`;
    return `<div class="voice" data-k="voice"><button type="button" class="pl pl-s pl-i voice-leave" data-act="voiceLeave" aria-label="${esc(t("voiceLeave"))}">${ICON.leave}</button><button type="button" class="pl pl-s pl-i voice-mic ${muted ? "is-muted" : ""}" data-act="voice" aria-pressed="${!muted}" aria-label="${esc(t(muted ? "voiceUnmute" : "voiceMute"))}">${muted ? ICON.off : ICON.mic}</button></div>`;
  }

  root.BUNKER_VOICE = {
    init(h) { hooks = h; }, join, toggle, leave, stop, onMessage, buttons,
    get joined() { return joined; },
    state() { const out = { joined, muted, members, mic: stream ? stream.getTracks().map((x) => x.readyState) : [], peers: {} }; peers.forEach((p, id) => { out.peers[id] = p.pc.connectionState; }); return out; }
  };
})(window);

// One seated person: body clips from Blender, and everything alive on top of them (eyes, lids, lips, brows).
import * as THREE from "three";

const V = THREE.Vector3, Q = THREE.Quaternion, clamp = THREE.MathUtils.clamp, rnd = (a, b) => a + Math.random() * (b - a);

// Letters to mouth shapes. Good enough for English and Latin-script Uzbek, because vowels and lips carry the read.
const VIS = {
  a: { jawOpen: .78, mouthWide: .12 }, e: { jawOpen: .42, mouthWide: .5 }, i: { jawOpen: .2, mouthWide: .72 }, y: { jawOpen: .18, mouthWide: .55 },
  o: { jawOpen: .55, mouthRound: .72 }, u: { jawOpen: .24, mouthRound: .95 }, w: { jawOpen: .12, mouthRound: 1 }, q: { jawOpen: .24, mouthRound: .4 },
  m: { mouthPress: 1 }, b: { mouthPress: 1 }, p: { mouthPress: 1 }, f: { mouthF: 1, jawOpen: .06 }, v: { mouthF: .9, jawOpen: .08 },
  s: { jawOpen: .07, mouthWide: .4 }, z: { jawOpen: .08, mouthWide: .35 }, c: { jawOpen: .12, mouthWide: .25 }, j: { jawOpen: .14, mouthRound: .45 },
  t: { jawOpen: .14, mouthWide: .2 }, d: { jawOpen: .16, mouthWide: .16 }, n: { jawOpen: .16, mouthWide: .16 }, l: { jawOpen: .26, mouthWide: .12 },
  r: { jawOpen: .2, mouthRound: .35 }, k: { jawOpen: .26 }, g: { jawOpen: .26 }, h: { jawOpen: .32 }, x: { jawOpen: .22, mouthWide: .2 },
  sh: { jawOpen: .12, mouthRound: .62 }, ch: { jawOpen: .14, mouthRound: .55 }, th: { jawOpen: .18, mouthWide: .15 }, oo: { jawOpen: .24, mouthRound: 1 }, ee: { jawOpen: .2, mouthWide: .8 },
};
export function script(text) {
  const out = []; let t = .12; const s = text.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2); let k = VIS[two] ? two : s[i];
    if (VIS[k]) {
      const vowel = "aeiouyooee".includes(k), last = /^[a-z']*[.!?,]/.test(s.slice(i + k.length)) && vowel; let d = vowel ? .105 : "mbpfv".includes(k) ? .085 : .062; if (last) d *= 1.35;
      if (k === "e" && /[^a-z]/.test(s[i + 1] || " ") && /[a-z]{2}$/.test(s.slice(0, i))) { continue; }        // silent e
      if (s[i - 1] === s[i]) continue;
      out.push({ t, d, shape: VIS[k], vowel }); t += d; if (k.length === 2) i++;
    } else if (/[.!?]/.test(k)) t += .42; else if (/[,;:]/.test(k)) t += .24; else if (k === " ") t += .028;
  }
  return { seq: out, length: t + .1 };
}

const MOOD = {
  calm: {}, talk: { browUp: .14 }, stern: { browDown: .45, squint: .2, mouthPress: .15 }, angry: { browDown: 1, sneer: .55, squint: .3, frown: .3 }, shock: { browUp: 1, wideEyes: 1, jawOpen: .55 },
  after: { browSad: .7, wideEyes: .35, frown: .4 }, think: { browDown: .35, browUpL: .5, squint: .45, mouthPress: .35 }, vote: { browDown: .25, mouthPress: .35 }, smug: { smileL: .85, smile: .15, squint: .30, browUpL: .65 }, worry: { browSad: .6, frown: .3 },
  warm: { smile: .55, squint: .18, browUp: .15 }, doubt: { browUpL: .9, browDown: .15, mouthPress: .3, squint: .15 }, hurt: { browSad: .8, frown: .35, wideEyes: .1 },
};
const wave = (t, a, b, c) => (Math.sin(t * a) + Math.sin(t * b + 1.7) + Math.sin(t * c + 4.1)) / 3;      // slow wandering that never repeats visibly

export class Person {
  constructor(gltf, cfg) {
    this.cfg = { punch: 1, mouth: 1.1, face: {}, ...cfg }; this.root = new THREE.Group(); this.model = gltf.scene; this.root.add(this.model); this.morphs = []; this.bones = {}; this.seed = rnd(0, 100);
    this.model.traverse((o) => {
      if (o.isBone) this.bones[o.name] = o;
      if (o.isMesh) { o.frustumCulled = false; o.castShadow = o.receiveShadow = true; if (o.morphTargetDictionary) this.morphs.push(o); cfg.tune?.(o); }
    });
    this.root.updateMatrixWorld(true); const b = this.bones; this.rest = { eyeL: b.eyeL.quaternion.clone(), eyeR: b.eyeR.quaternion.clone() }; this.head0 = this.rel(b.head).invert();
    this.mix = new THREE.AnimationMixer(this.model); this.act = {};
    for (const c of gltf.animations) { const a = this.act[c.name] = this.mix.clipAction(c); if (!/^(idle|talk)/.test(c.name)) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } }
    // the mixer skips a joint whose value did not change, so everything update() turns by hand must first go back to what the clip said, or the turns pile up
    this.own = ["spine", "chest", "neck", "head", "armL", "armR", "handL", "handR"].map((n) => [b[n], b[n].quaternion.clone()]);
    this.cur = this.act.idle; this.cur.play(); this.cur.time = cfg.offset ?? rnd(0, 13); this.cur.setEffectiveTimeScale(cfg.pace ?? 1);
    this.mix.addEventListener("finished", (e) => { if (e.action === this.cur) this.play("idle", .5); });
    this.w = {}; this.mood = MOOD.calm; this.moodEnd = Infinity; this.t = 0; this.blinkAt = rnd(.8, 3); this.blink = 0; this.look = new V(0, 1.2, 1); this.gaze = { y: 0, p: 0 }; this.hy = this.hp = this.hr = this.by = 0; this.sac = { y: 0, p: 0, at: 0 }; this.nod = 0; this.mic = 0; this.energy = 0; this.agree = 0; this.reactAt = 1; this.glance = { y: 0, p: 0, until: 0, at: rnd(3, 8) }; this.lean = 0;
  }
  rel(bone) { const a = new Q(), r = new Q(); bone.getWorldQuaternion(a); this.root.getWorldQuaternion(r); return r.invert().multiply(a); }
  play(name, fade = .22) {
    const n = this.act[name]; if (!n || n === this.cur) return; n.reset(); n.setEffectiveWeight(1); n.setEffectiveTimeScale(this.cfg.pace ?? 1); if (name === "idle") n.time = rnd(0, 13); n.play(); this.cur.crossFadeTo(n, fade, false); this.cur = n;
  }
  get talking() { return this.cur === this.act.talk || this.cur === this.act.talk2; }
  nextTalk() { this.turnNo = (this.turnNo ?? this.cfg.first ?? 0) + 1; return this.turnNo % 2 === 0 ? "talk2" : "talk"; }
  feel(name, secs) { this.mood = MOOD[name] || MOOD.calm; this.moodEnd = secs ? this.t + secs : Infinity; }
  say(text, { gesture = true, mood = "talk", secs = 0 } = {}) {      // secs: a recording of this length is playing, its loudness comes through this.loud
    this.speech = { ...script(text), t: 0 }; this.loud = undefined; if (secs) { const s = this.speech, k = secs / s.length; for (const q of s.seq) { q.t *= k; q.d *= k; } s.length = secs; this.loud = 0; } this.hearing = false; this.feel(mood, this.speech.length + .5); if (gesture) this.play(this.nextTalk(), .32); return this.speech.length;
  }
  hush() { this.speech = null; if (this.talking) this.play("idle", .6); }
  listen(on = true) { this.hearing = on; this.reactAt = this.t + rnd(.5, 1.6); }              // someone else is speaking: small nods, a raised brow, a tilt
  headPos(out) { return this.bones.head.getWorldPosition(out).add(new V(0, .10, 0)); }
  turn(bone, yaw, pitch, roll = 0) {                          // extra turn in the person's own space, on top of the clip
    const p = this.rel(bone.parent), r = new Q().setFromEuler(new THREE.Euler(-pitch, yaw, roll, "YXZ")); bone.quaternion.premultiply(p.clone().invert().multiply(r).multiply(p)); bone.updateMatrixWorld(true);
  }
  /** With neighbours beside them everyone pulls the elbows in: the arm turns round the line from shoulder to hand, the hand itself does not move. */
  elbowsIn(angle) {
    const q = new Q(), r = new Q(), w = new Q(), a = new V(), h = new V();
    for (const s of "LR") {
      const arm = this.bones[`arm${s}`], hand = this.bones[`hand${s}`]; arm.getWorldPosition(a); hand.getWorldPosition(h); hand.getWorldQuaternion(w); r.setFromAxisAngle(h.sub(a).normalize(), s === "L" ? -angle : angle);
      arm.parent.getWorldQuaternion(q); arm.quaternion.premultiply(q.clone().invert().multiply(r).multiply(q)); arm.updateMatrixWorld(true); hand.parent.getWorldQuaternion(q); hand.quaternion.copy(q.invert().multiply(w)); hand.updateMatrixWorld(true);
    }
  }
  /** Blending two gestures can dip a hand into the table. Lift that arm from the shoulder until every finger lies on top. */
  offTable() {
    const { tableY, tableR = 1.2, fat = 1 } = this.cfg, sc = this.root.scale.x, p = new V(), q = new Q(), r = new Q(); if (tableY === undefined) return;
    for (const s of "LR") for (let n = 0; n < 2; n++) {
      let up = 0; const at = (x, y, z, need) => { if (Math.hypot(x, z) < tableR + .01) up = Math.max(up, tableY + need * sc - y); };
      for (let i = 0; i < 5; i++) { const b = this.bones[`f${i}2${s}`]; b.getWorldPosition(p); at(p.x, p.y, p.z, i ? .0095 : .0095 + .0145 * fat); if (!i) { this.bones[`f01${s}`].getWorldPosition(p); at(p.x, p.y, p.z, .0095 + .0160 * fat); } b.localToWorld(p.set(0, b.position.length() * .82, 0)); at(p.x, p.y, p.z, i ? .0100 : .0095 + .0080 * fat); }
      if (up < .0002) break; const arm = this.bones[`arm${s}`], a = arm.getWorldPosition(new V()), h = this.bones[`hand${s}`].getWorldPosition(p).sub(a), d = Math.hypot(h.x, h.z); r.setFromAxisAngle(new V(-h.z, 0, h.x).normalize(), Math.min(.35, up / d)); arm.parent.getWorldQuaternion(q); arm.quaternion.premultiply(q.clone().invert().multiply(r).multiply(q)); arm.updateMatrixWorld(true);
    }
  }
  update(dt, target) {
    this.t += dt; const t = this.t, s0 = this.seed, b = this.bones, g = {}, ease = (r) => 1 - Math.exp(-dt * r); for (const [o, q] of this.own) o.quaternion.copy(q); this.mix.update(dt); for (const [o, q] of this.own) q.copy(o.quaternion); b.eyeL.quaternion.copy(this.rest.eyeL); b.eyeR.quaternion.copy(this.rest.eyeR); this.root.updateMatrixWorld(true);
    if (t > this.moodEnd) { this.mood = MOOD.calm; this.moodEnd = Infinity; }
    for (const k in this.cfg.face) g[k] = this.cfg.face[k] * (this.mood === MOOD.calm ? 1 : .4); for (const k in this.mood) g[k] = (g[k] || 0) + this.mood[k] * this.cfg.punch;
    g.browUp = (g.browUp || 0) + .06 + .06 * wave(t + s0, .9, 1.7, 2.9);

    // lips
    let jaw = 0;
    if (this.speech) {
      const s = this.speech; s.t += dt;
      for (const q of s.seq) { const m = q.t + q.d / 2, half = q.d / 2 + .045, d = Math.abs(s.t - m); if (d < half) { const k = .5 + .5 * Math.cos(Math.PI * d / half); for (const n in q.shape) g[n] = Math.max(g[n] || 0, q.shape[n] * k * this.cfg.mouth); if (q.vowel) jaw = Math.max(jaw, k); } }
      if (this.loud !== undefined) { const v = clamp(this.loud, 0, 1), k = Math.min(1, v * 2.4); this.heard = (this.heard || 0) + (k - (this.heard || 0)) * ease(24); for (const n of ["jawOpen", "mouthWide", "mouthRound"]) if (g[n]) g[n] *= .12 + .95 * this.heard; g.jawOpen = Math.max(g.jawOpen || 0, .42 * v * this.cfg.mouth); jaw *= this.heard; }      // the mouth is open when there is something to hear
      if ((g.mouthPress || 0) > .5) g.jawOpen = Math.min(g.jawOpen || 0, .05);
      if (s.t > s.length) this.hush();
    }
    if (this.mic > .02) { const m = this.mic, br = this.bright; g.jawOpen = Math.max(g.jawOpen || 0, clamp(m * .95, 0, 1)); g.mouthWide = (g.mouthWide || 0) + clamp((br - .5) * 1.6, 0, .8) * Math.min(1, m * 2); g.mouthRound = (g.mouthRound || 0) + clamp((.42 - br) * 2.4, 0, .9) * Math.min(1, m * 2); jaw = Math.max(jaw, m); }
    this.energy += (jaw - this.energy) * ease(jaw > this.energy ? 7 : 1.6);                        // how loud the last second was: drives head and shoulders
    this.nod += ((jaw > .72 ? this.cfg.stranger ? .115 : .060 : 0) * this.cfg.punch - this.nod) * ease(8); g.browUp += this.nod * 4;

    // a listener nods, tilts the head, lifts a brow
    if (this.hearing && t > this.reactAt) { this.react = { t, kind: Math.random(), d: rnd(.7, 1.3) }; this.reactAt = t + rnd(1.5, 3.6); }
    let rn = 0, rr = 0; if (this.react) { const u = (t - this.react.t) / this.react.d, q = this.react.kind; if (u >= 1) this.react = null; else { const e = Math.sin(Math.PI * u); if (q < .5) { rn = .10 * Math.sin(u * Math.PI * 4) * e; } else if (q < .78) { rr = (q < .64 ? .11 : -.11) * e; g.browUpL = (g.browUpL || 0) + .8 * e; } else { g.browUp += .7 * e; rn = -.05 * e; g.mouthPress = (g.mouthPress || 0) + .4 * e; } } }

    // where to look: eyes first, the head follows, slower and not all the way
    if (t > this.glance.at && !this.speech) { this.glance = { y: rnd(-.5, .5), p: rnd(-.30, .10), until: t + rnd(.5, 1.3), at: t + rnd(4, 9) }; }
    const away = t < this.glance.until && !this.hearing && this.cur === this.act.idle ? 1 : 0;
    this.look.lerp(target, 1 - Math.exp(-dt * 16)); const e = new V(); b.head.getWorldPosition(e); e.y += .09; const d = this.root.worldToLocal(this.look.clone()).sub(this.root.worldToLocal(e)).normalize();
    const bob = this.cfg.stranger ? 1.7 : 1, ty = Math.atan2(d.x, d.z) + away * this.glance.y, tp = Math.asin(clamp(d.y, -1, 1)) + away * this.glance.p, k = ease(4.2), acc = this.cur === this.act.accuse, en = this.energy * bob;          // behind a mask only the head and shoulders can speak
    this.by += ((acc ? clamp(ty, -.5, .5) : clamp(ty * .3, -.12, .12)) + en * .055 * wave(t + s0, 2.3, 3.7, 5.1) - this.by) * ease(acc ? 9 : 2.6); this.turn(b.spine, this.by, 0);   // shoulders turn a little too; hands stay on the table
    this.lean += (en * .045 * wave(t + s0, 1.9, 3.1, 4.3) - this.lean) * ease(5); this.turn(b.chest, 0, 0, this.lean + (this.cfg.slouch || 0));
    if (this.close) this.elbowsIn(this.close); this.offTable();
    this.held = (this.held || 0) + ((this.cur === this.act.think ? 1 : 0) - (this.held || 0)) * ease(6); const free = 1 - .97 * this.held;                       // hand on the chin: the eyes look, the head stays
    this.hy += (clamp(ty * .82, -1, 1) * free - this.hy) * k; this.hp += (clamp(tp * .55, -.35, .35) * free - this.hp) * k; this.hr += ((.035 * wave(t + s0, .45, .77, 1.13) + en * .10 * wave(t + s0, 1.6, 2.9, 4.7) + rr) * free - this.hr) * ease(6);
    const f = new V(0, 0, 1).applyQuaternion(this.rel(b.head).multiply(this.head0)); const cy = Math.atan2(f.x, f.z), cp = Math.asin(clamp(f.y, -1, 1)), dy = clamp(this.hy - cy * .7, -1, 1) + (.030 + en * .075) * wave(t + s0, .8, 1.9, 3.1) * free, dp = clamp(this.hp - cp * .6, -.4, .4) - this.nod - rn + (.018 + en * .035) * wave(t + s0 + 9, .7, 1.6, 3.7) * free;
    this.turn(b.neck, dy * .42 * free, dp * .4 * free, this.hr * .45 * free); this.turn(b.head, dy * .58 * free, dp * .6 * free, this.hr * .55 * free);
    if (t > this.sac.at) { const big = Math.random() < .25; this.sac = { y: rnd(-.05, .05) * (big ? 2.4 : 1), p: rnd(-.03, .03) * (big ? 1.8 : 1), at: t + rnd(.25, big ? .8 : 1.6) }; }
    f.set(0, 0, 1).applyQuaternion(this.rel(b.head).multiply(this.head0)); const ey = clamp(ty - Math.atan2(f.x, f.z), -.42, .42) + this.sac.y, ep = clamp(tp - Math.asin(clamp(f.y, -1, 1)), -.28, .24) + this.sac.p, ke = ease(38);
    if (Math.abs(ey - this.gaze.y) > .34 && this.blink <= 0) this.blinkAt = t;                    // people blink through big glances
    this.gaze.y += (ey - this.gaze.y) * ke; this.gaze.p += (ep - this.gaze.p) * ke; this.turn(b.eyeL, this.gaze.y, this.gaze.p); this.turn(b.eyeR, this.gaze.y, this.gaze.p);

    // lids: shut fast, open slower, and follow the eye when it looks down
    if (t > this.blinkAt) { this.blink = .24; this.blinkAt = t + (Math.random() < .16 ? .34 : rnd(1.8, 5.5)); }
    this.blink = Math.max(0, this.blink - dt); const u = 1 - this.blink / .24, bl = this.blink > 0 ? (u < .32 ? u / .32 : 1 - ((u - .32) / .68) ** 1.6) : 0, lid = clamp((-this.gaze.p - .06) * 1.2, 0, .40); g.squint = (g.squint || 0) + bl * .25; g.wideEyes = (g.wideEyes || 0) + clamp(this.gaze.p * 1.2, 0, .3);
    if (bl > .5) g.wideEyes = 0;

    for (const o of this.morphs) for (const n in o.morphTargetDictionary) {
      if (n.startsWith("blink")) { o.morphTargetInfluences[o.morphTargetDictionary[n]] = Math.min(1, Math.max(bl, lid)); continue; }
      const fast = /^(jaw|mouth)/.test(n) ? 26 : 9; if (o === this.morphs[0] || !(n in this.w)) { const c = this.w[n] || 0; this.w[n] = c + (clamp(g[n] || 0, 0, 1.15) - c) * ease(fast); }
      o.morphTargetInfluences[o.morphTargetDictionary[n]] = this.w[n];
    }
  }
}

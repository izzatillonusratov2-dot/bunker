/*
 * BUNKER — the 3D table: real players in their seats, moved by the game.
 * The room and the people come from assets/chars3d/stage.js, shared with assets/guards.html.
 * main.js loads this file only when a game starts. If anything here fails, the game goes on without it.
 *
 *   const table = await mount(el, { calm, onFail })   el is empty and fills the screen
 *   await table.update(view)          seats, faces and name tags; the promise ends when everybody sits
 *   table.events(list, view, first)   game events become movements
 *   table.play(playerId, movement)    idle, talk, vote, accuse, shock, think
 *   table.lookAt(playerId | null)     null: the whole table
 *   table.insets({ top, right, bottom, left })   parts of the screen covered by cards and buttons
 *   table.turn(x, y)                  arrow keys: 1, 0 or -1, looks round until turn(0, 0)
 *   table.pick(clientX, clientY)      the player at this point of the screen, or null
 *   table.see(playerId | null)        their cards are being read: the camera stays there
 *   table.thing(clientX, clientY)     "radio", "plans" or null: the things on the table that open something
 *   table.near(clientX, clientY)      the same, but generous: the nearest person who may be chosen
 *   table.hover(playerId | null)      a card is held over this person
 *   table.choose({ cands, marked })   somebody has to be chosen: marks the name tags, looks at the marked one; null ends it
 *   table.update(view, later)         later: players who are on their way out; their chair stays taken until depart()
 *   await table.depart(ids, onSlam)   the trapdoor under their chairs (removal.js); table.cut() ends it at once
 *   await table.dropYou(onSlam)       the trapdoor under your own chair: the room flies upwards and stays dark until outside(true)
 *   table.outside(on)                 seen through the hatch by those who are out: the room from the door, a round window
 *   table.mood(tier | null)           thrived, survived, barely, doomed: how the lamps burn and what everybody does at the end
 *   table.person(3 | 1)               seen from behind your own chair with yourself in it, or through your own eyes
 *   table.run(on), table.dispose()
 *
 * What a person looks like follows their open cards (assets/chars3d/looks.js): nothing open: the masked suit; the profession: its clothes over that suit, the mask stays on;
 * the biology: a face of that sex and age in a plain suit; both: the person of the job.
 *
 * Secrets: only what everybody may see is used here (cards with `rev`, who has voted but not for whom).
 * A person is downloaded after the reveal, never before: the network list would give the job away.
 */
import * as THREE from "three";
import { removal } from "./removal.js";
import { carving } from "./carving.js";
import { createStage, chair, steam as cloudPicture, TABLE_H } from "../assets/chars3d/stage.js";
import { dressUp, donor, borrow } from "../assets/chars3d/looks.js";

const V = THREE.Vector3;
const rnd = (a, b) => a + Math.random() * (b - a);
const any = (list) => list[Math.floor(Math.random() * list.length)];
const later = (s) => new Promise((ok) => setTimeout(ok, s * 1000));
const HEAD = 1.17;

export async function mount(el, { calm = false, onFail = () => {}, onTap = () => {} } = {}) {
  const I = window.BUNKER_I18N;
  const stage = await createStage(el, { calm });
  const tags = document.createElement("div");
  tags.className = "tags";
  tags.setAttribute("aria-hidden", "true"); // the same names and marks are on the cloth (look.js) and in the list for the keyboard (hud.js)
  el.append(tags);

  const hint = document.createElement("p");   // gone after the first drag, or by itself
  hint.className = "stage-hint";
  tags.append(hint);

  const trap = removal(stage, { calm, tags }), brooks = carving(stage);
  let view = null, alive = true, dead = false, leaving = [], round = false;
  /** Out of the room. Somebody who may still take another person along sits there until they have chosen. */
  const isGone = (p) => !!p.out && !(view.phase === "revenge" && view.revenge && view.revenge.pid === p.id) && !leaving.includes(p.id);
  let seats = [];                    // everybody except you, clockwise from your left
  let focus = null, active = null, shown = null;
  let game = null;                   // a new game means new seats
  const seatOf = (pid) => seats.find((s) => s.pid === pid);
  let self = null, third = false;     // your own chair, only filled when you see yourself
  const chairs = () => self ? [...seats, self] : seats;
  const people = () => seats.filter((s) => s.g && !s.out);
  const present = () => people().filter((s) => !s.off);

  function fail(e) {
    if (dead) return;
    dead = true;
    console.warn("3D table stopped:", e && e.message);
    onFail(e);
  }

  /* ---------- who sits where ---------- */
  /** The look of somebody as one word, so a change is easy to see: "stranger 3", or "file~seat/what is open/age/clothes of". */
  function wanted(s) {
    if (s.out || (s === self && !third)) return null;
    const job = faceAt(s), p = view.players.find((x) => x.id === s.pid), b = p && p.cards.biology, bio = b && b.rev && b.sex ? b : null, all = window.BUNKER_PEOPLE;
    const known = job && stage.byId[job] && !job.startsWith("stranger"), bad = (id) => s.fails && s.fails[id] > 4, mask = "stranger " + s.no, no = "~" + s.no;
    if (!known && !bio) return mask;
    let id;
    if (known && !bio) id = `${job}${no}/job`;
    else if (known && all[job].sex === bio.sex && Math.max(all[job].age[0] - bio.age, bio.age - all[job].age[1]) < 9) id = `${job}${no}/all/${bio.age}`;
    else {
      // two people with the same face cannot sit at one table; a face that was given once stays
      const key = bio.sex + bio.age, used = chairs().filter((o) => o !== s && !o.out).map((o) => o.donor && o.donor.key && !faceAt(o) ? o.donor.id : faceAt(o)).filter(Boolean);
      if (!s.donor || s.donor.key !== key || used.includes(s.donor.id)) s.donor = { key, id: donor(all, bio.sex, bio.age, s.no, used) };
      id = `${s.donor.id}${no}/bio/${bio.age}${known ? "/" + job : ""}`;
    }
    return bad(id) ? mask : id;
  }
  const fileOf = (id) => id.startsWith("stranger") ? id : id.split("/")[0] + (id.split("/")[3] ? "+" : "");
  /** The person of a look. A person who is already here is changed later, when the steam hides it: change(). */
  async function look(id) {
    const p = await stage.person(fileOf(id)), [, , age, clothes] = id.split("/"); if (id.startsWith("stranger")) return p;
    if (clothes && !p.lent) { const from = clothes + "~~" + fileOf(id), j = await stage.person(from); if (!p.lent) { p.lent = true; p.age = +age; borrow(p, j); stage.release(from); } }
    if (id.split("/")[1] === "job") p.suit ??= await stage.person("stranger " + id.split("/")[0].split("~")[1]);      // the mask everybody wore, lent to the figure of the job
    if (!stage.here.includes(p)) change(p, id); return p;
  }
  function change(p, id) { const [, what, age] = id.split("/"); if (!what || p.lent) return; dressUp(p, { face: what !== "job", job: what !== "bio", age: age ? +age : undefined, suit: p.suit }); }
  /** The 3D person of the opened profession; some professions share one (content/people.js). */
  const faceAt = (s) => { const p = view.players.find((x) => x.id === s.pid), c = p && p.cards.profession; return c && c.rev ? window.BUNKER_ENGINE.faceOf(c.id) : null; };

  function layout() {
    // seen from outside, and at the end, those who are left have moved together, so everybody is in the picture
    const all = view.players, near = (round || view.phase === "end") && !leaving.length, me = Math.max(0, all.findIndex((p) => p.id === view.you));
    const order = all.map((_, i) => all[(me + 1 + i) % all.length]).filter((p) => p.id !== view.you && !(near && isGone(p))), n = order.length;
    const key = order.map((p) => p.id).join() + "/" + view.you;
    if (key === game) return;
    game = key;
    for (const s of chairs()) { if (s.g) stage.leave(s.g); if (s.tag) s.tag.remove(); }
    self = all[me] && all[me].id === view.you ? { pid: view.you, i: -1, n, no: me + 1, g: null, is: null, out: false, off: false, head: new V(0, HEAD, chair(-1, n).z) } : null; stage.you = null;
    seats = Array.from({ length: n }, (_, i) => {
      const p = order[i], no = all.indexOf(p), at = chair(i, n), tag = document.createElement("div");
      tag.className = "tag3";
      tag.dataset.pid = p.id;
      tags.append(tag);
      return { pid: p.id, i, n, no: no + 1, g: null, is: undefined, out: false, off: false, tag, spot: new V(at.x, 1.46, at.z), head: new V(at.x, HEAD, at.z) };
    });
    focus = active = shown = staying = seen = null;
    fresh = true;
  }

  let syncing = null, fresh = true;
  /** Bring the chairs in line with the game. One run at a time; news that arrives meanwhile is picked up by the same run. */
  function sync() { return syncing ??= work().finally(() => { syncing = null; }); }
  async function work() {
    for (;;) {
      if (!alive || dead) return;
      const now = performance.now(), jobs = chairs().filter((s) => s.is !== wanted(s) && !(s.retry > now)).map((s) => ({ s, id: wanted(s) }));
      if (!jobs.length) break;
      const first = fresh, mine = game;
      const got = await Promise.all(jobs.map(async (j) => {
        if (!j.id) return j;
        try { j.p = await look(j.id); if (!alive) return null; await stage.ready(j.p); return j; } catch (e) {
          if (j.id.startsWith("stranger")) throw e;                         // nobody can be shown at all
          const f = j.s.fails ??= {}; f[j.id] = (f[j.id] || 0) + 1; j.s.retry = performance.now() + 3000; setTimeout(() => { if (alive && !dead) sync().catch(fail); }, 3100);
          if (!j.s.g) { j.id = "stranger " + j.s.no; j.p = await stage.person(j.id); await stage.ready(j.p); return j; }
          return null;
        }
      }));
      if (!alive || dead) return;
      const list = got.filter((j) => j && mine === game && (first || wanted(j.s) === j.id));
      if (!first && list.some((j) => j.s !== self || j.s.g)) await cover(list.filter((j) => j.s !== self || j.s.g));
      if (!alive || dead) return;
      const olds = list.map((j) => j.s.g);
      list.forEach((j) => { if (j.s.g && j.s.g !== j.p) stage.leave(j.s.g); });
      list.forEach((j, k) => {
        if (j.p) change(j.p, j.id);
        j.s.g = j.p ? stage.sit(j.p, j.s.i, j.s.n, olds[k]) : null; if (j.s === self) stage.you = j.s.g;
        j.s.is = j.id;
        if (j.p) { j.p.eyes = "you"; if (first) j.p.look.set(0, 1.2, 1.7); }
      });
      if (mine === game) fresh = false;
      if (staying) staying.until = clock + (list.length ? 1.5 : 0);
      eyes();
      if (first && !list.length) break;
    }
    const keep = new Set(chairs().map((s) => s.is && fileOf(s.is)));
    for (const id of loaded) if (!keep.has(id)) { loaded.delete(id); stage.release(id); }
    for (const id of keep) if (id && !id.startsWith("stranger")) loaded.add(id);
  }
  const loaded = new Set();

  /* ---------- steam and lamps: they hide the moment somebody changes ---------- */
  const puff = cloudPicture();
  const clouds = [];
  let dip = null;                    // { t, length, low }
  let base = 1;                      // how the lamps burn when nothing happens
  function steam(s) {
    const near = Math.hypot(s.head.x - stage.camera.position.x, s.head.z - stage.camera.position.z), parts = [];
    for (let i = 0; i < 26; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0, rotation: rnd(0, 6) }));
      const a = rnd(0, 6.3), r = rnd(0, .2), y = .74 + (i / 26) * .72;
      m.position.set(s.head.x + Math.cos(a) * r, y, s.head.z + Math.sin(a) * r);
      // a little towards the camera, so the cloud stands in front of the body
      m.position.lerp(stage.camera.position.clone().setY(y), Math.min(.42, .42 / near));
      m.renderOrder = 5;
      stage.scene.add(m);
      parts.push({ m, size: rnd(.52, .74), vx: Math.cos(a) * rnd(.05, .22), vy: rnd(.10, .42), vz: Math.sin(a) * rnd(.05, .22), spin: rnd(-.5, .5), wait: (i / 26) * .10 });
    }
    clouds.push({ t: 0, parts });
  }
  const smooth = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  function effects(dt) {
    for (const c of [...clouds]) {
      c.t += dt;
      for (const q of c.parts) {
        const t = c.t - q.wait, k = smooth(0, .34, t) * (1 - smooth(.62, 1.7, t)), grow = calm ? 1 : .8 + .5 * smooth(0, 1.6, t);
        q.m.material.opacity = .85 * k; q.m.scale.setScalar(q.size * grow);
        if (!calm) { q.m.position.x += q.vx * dt; q.m.position.y += q.vy * dt; q.m.position.z += q.vz * dt; q.m.material.rotation += q.spin * dt; }
      }
      if (c.t > 2) { for (const q of c.parts) { q.m.removeFromParent(); q.m.material.dispose(); } clouds.splice(clouds.indexOf(c), 1); }
    }
    if (dip) {
      dip.t += dt;
      const down = smooth(0, .16, dip.t), up = smooth(dip.hold, dip.hold + .5, dip.t);
      stage.light(base * (1 - (1 - dip.low) * (down - up)));
      if (up >= 1) { dip = null; stage.light(base); }
    } else stage.light(base * flicker(dt));
  }

  /* ---------- the end: lamps and people show how it went ---------- */
  const MOODS = { thrived: { light: 1.2, tint: [1, 1.03, 1.08], feel: ["warm", "smug", "warm"], eyes: "people", talk: 1 }, survived: { light: .96, tint: [1, 1, 1], feel: ["calm", "think", "doubt"], eyes: "people", talk: .4 },
    barely: { light: .62, tint: [.86, .94, 1.08], feel: ["worry", "after", "think"], eyes: "table", talk: 0, bad: 5 }, doomed: { light: .46, tint: [1.25, .52, .47], feel: ["hurt", "shock", "worry"], eyes: "table", talk: 0, bad: 1.3 } };
  let mind = null, spark = 0, sparkAt = 2, lively = 0;
  function flicker(dt) {
    if (!mind || !mind.bad) return 1;
    sparkAt -= dt; if (sparkAt < 0) { spark = mind.bad < 2 ? rnd(.3, 1.1) : rnd(.15, .4); sparkAt = spark + rnd(mind.bad * .5, mind.bad * 1.6); }
    if (spark <= 0) return 1; spark -= dt;
    return calm ? .8 : mind.bad < 2 ? (Math.sin(clock * 41) * Math.sin(clock * 17) > -.15 ? .16 : .8) : .55 + .3 * Math.sin(clock * 53);      // failing lamps
  }
  function mood(tier) {
    const m = tier ? MOODS[tier] : null; if (m === mind) return; mind = m; base = m ? m.light : 1; stage.tint(...(m ? m.tint : [1, 1, 1])); if (!dip) stage.light(base); lively = clock + .4; sparkAt = 1.2; spark = 0;
    for (const s of people()) { s.hold = 0; s.g.hush(); s.g.feel(m ? any(m.feel) : "calm", m ? 99 : 0); } eyes();
  }
  function endLife() {
    if (!mind || clock < lively) return; lively = clock + rnd(1.2, 3);
    const s = any(present().filter(idle)); if (!s) return;
    s.g.feel(any(mind.feel), rnd(4, 9)); if (mind.eyes === "people") hold(s, around(s), 3);
    if (Math.random() < mind.talk) { s.g.say(any(s.g.cfg.lines)[0], { mood: "warm", gesture: !calm }); talker = s; talkEnd = clock + 2.5; } else if (!calm && Math.random() < (mind.talk ? .5 : .3)) s.g.play(mind.talk === 1 ? "vote" : "think", .3);
  }

  let staying = null;                // { until }: the camera waits here before it goes on to the next player
  /** Ends at the moment when nobody can see the chair. */
  async function cover(list) {
    if (document.hidden) return;
    const s = list[0].s, there = focus === s;
    if (!seen || there) staying = { until: clock + 6 };
    if (!there && !seen && s !== self) { lookAt(s.pid); await later(calm ? .1 : .45); if (!alive || dead) return; }
    if (!calm) dip = { t: 0, low: .72, hold: .3 };
    for (const j of list) if (j.p) steam(j.s);
    await later(.5);
  }

  /* ---------- where everybody looks ---------- */
  function eyes() {
    // somebody who is really speaking is looked at first, whoever has the turn; you too
    const you = live && youUntil > clock, real = live && talker && talker.g && !talker.out ? talker : null;
    const a = real || seatOf(active), to = !you && a && a.g && !a.out ? a.g : null, me = you || (active && view && active === view.you);
    for (const s of people()) {
      if (s.hold > clock) continue;
      if (s.off) { s.g.eyes = "table"; s.g.listen(false); } else if (s.g === to) { s.g.eyes = "you"; s.g.listen(false); } else if (to || me) { s.g.eyes = to || "you"; s.g.listen(); } else { s.g.eyes = mind && mind.eyes === "table" ? "table" : around(s); s.g.listen(!!talker); }
    }
    if (self && self.g) { const o = a && a.g && !a.out ? a : focus && focus.g ? focus : talker; self.g.eyes = o && o.g ? o.g : "table"; self.g.listen(!!to); }      // you look at whoever has the word
  }
  /** Nobody in particular has the word: look at whoever talks, or at anyone. Always by chance, never by who voted for whom. */
  function around(s) {
    if (talker && talker !== s && talker.g) return talker.g;
    const o = any([null, ...people().filter((x) => x !== s)]);
    return o ? o.g : "you";
  }
  function hold(s, at, secs) { s.g.eyes = at; s.hold = clock + secs; }

  /* ---------- real voices ---------- */
  let live = false, youUntil = 0;
  function setLive(on) {
    if (on === live) return;
    live = on;
    for (const s of chairs()) if (s.g) { s.g.hush(); s.g.mic = 0; }
    talker = null; youUntil = 0; eyes();
  }
  function voice(pid, level, you) {
    const loud = level > .08;
    if (you) { if (self && self.g) { self.g.mic = level; self.g.bright = .45; if (loud && !calm && self.g.cur === self.g.act.idle) self.g.play(self.g.nextTalk(), .4); else if (!loud && self.g.talking && youUntil < clock) self.g.play("idle", .5); } if (loud) { const was = youUntil > clock; youUntil = clock + .8; if (!was) eyes(); } return; }
    const s = seatOf(pid);
    if (!s || !s.g || s.out || s.off) return;
    const g = s.g;
    g.mic = level; g.bright = .45;
    if (loud) {
      s.quiet = clock + .8;
      if (!calm && g.cur === g.act.idle) g.play(g.nextTalk(), .4);
      if (talker !== s && (!talker || clock > talkEnd - .5)) { talker = s; eyes(); }
      if (talker === s) talkEnd = clock + .8;
    } else if (g.talking && !g.speech && !(s.quiet > clock)) g.play("idle", .5);
  }

  /** A bot says a line that everybody can read: its lips move with it, it looks at whom it means, and that person looks back. */
  /** secs: how long the recording lasts; without one the lips follow the letters alone. */
  function speak(pid, about, text, secs) {
    const s = seatOf(pid), o = about && about !== "you" ? seatOf(about) : null;
    if (!view || !s || !s.g || s.out || s.off || view.paused || (!secs && active && active !== pid) || (live && talker && talker !== s && talkEnd > clock)) return;
    if (talker && talker !== s && talker.g) talker.g.hush();
    talker = s; talkEnd = clock + s.g.say(text, { mood: "talk", gesture: !calm, secs }); talkAt = talkEnd + rnd(1, 3); eyes();
    if (about) hold(s, o && o.g && !o.out ? o.g : "you", talkEnd - clock + .6);
    if (o && o.g && !o.out && !o.off) hold(o, s.g, talkEnd - clock + 1.2);
  }

  /** The recording itself: how loud it is, when it ends, and from which side it comes. */
  function sound(pid, x) { const s = seatOf(pid); if (s && s.g && s.g.speech && s.g.loud !== undefined) s.g.loud = x; }
  function quiet(pid) { const s = seatOf(pid); if (s && s.g && s.g.speech && s.g.loud !== undefined) { s.g.hush(); s.g.loud = undefined; if (talker === s) talkEnd = clock + .3; } }
  function pan(pid) { const s = seatOf(pid); if (!s || round) return 0; const c = stage.camera, a = Math.atan2(s.head.x - c.position.x, c.position.z - s.head.z) + c.rotation.y; return Math.sin(a) * .7; }

  /* ---------- small life of its own ---------- */
  let clock = 0, talkAt = 1.5, thinkAt = 5, glanceAt = 3, talker = null, talkEnd = 0;
  function life(dt) {
    clock += dt;
    if (!view || !seats.length) return;
    if (view.phase === "end") { if (talker && clock > talkEnd) talker = null; endLife(); return; }
    if (staying && clock > staying.until) { staying = null; if ((focus ? focus.pid : null) !== spotOf()) lookAt(spotOf()); }
    const a = seatOf(active), speaks = a && a.g && !a.out && !a.off && (view.phase === "reveal" || view.phase === "defense") && !view.paused;
    if (talker && (clock > talkEnd || !talker.g || talker.out)) { talker = null; if (!active) eyes(); }
    if (!live && talker && active && talker !== a && !(talker.g && talker.g.speech && talker.g.loud !== undefined)) { talker.g?.hush(); talker = null; }
    if (clock > talkAt && !talker && !live) {
      const s = speaks ? a : view.phase === "discuss" && !view.paused ? any(present().filter((x) => !view.players.find((p) => p.id === x.pid)?.bot)) : null;      // a bot opens its mouth here only for words you can read: speak()
      if (s && s.g && idle(s)) {
        const [text, mood] = any(s.g.cfg.lines);      // only moves the lips and hands: nothing is written on the screen
        const L = s.g.say(text, { mood, gesture: !calm });
        talker = s; talkEnd = clock + L; talkAt = talkEnd + (speaks ? rnd(.8, 2.4) : rnd(1, 3.5));
        if (!active) eyes();
      } else talkAt = clock + .6;
    }
    if (clock > thinkAt) {
      thinkAt = clock + rnd(5, 11);
      const s = any(present().filter((x) => x !== a && x !== talker && idle(x) && !(x.hold > clock)));
      if (s && view.phase !== "result") { s.g.play("think", .3); s.g.feel("think", 3.2); hold(s, any(["table", "away"]), 3); }
    }
    if (clock > glanceAt) {
      glanceAt = clock + rnd(2.2, 4.5);
      for (const s of people()) if (s.hold && s.hold <= clock) s.hold = 0;
      if (a && a.g && !a.off && !(a.hold > clock)) a.g.eyes = Math.random() < .5 ? "you" : any(people().filter((x) => x !== a))?.g || "you";
      eyesOthers(a);
    }
  }
  function eyesOthers(a) { const keep = a && a.g && a.g.eyes; eyes(); if (keep) a.g.eyes = keep; }
  const idle = (s) => s.g.cur === s.g.act.idle || s.g.talking;

  /* ---------- movements ---------- */
  const CALM = { shock: "idle", accuse: "idle" };      // with reduced motion only the face reacts
  function move(s, name, fade) { if (!s || !s.g || s.out || s.off) return; s.g.play(calm && CALM[name] || name, fade); }
  function play(pid, name) {
    const s = seatOf(pid);
    if (!s || !s.g) return;
    if (name === "talk") { const [text, mood] = any(s.g.cfg.lines); s.g.say(text, { mood, gesture: !calm }); return; }
    move(s, name); s.g.feel({ accuse: "angry" }[name] || (name === "idle" ? "calm" : name), 3);
  }
  function shock(except) {
    [...people(), ...(self && self.g ? [self] : [])].forEach((s, i) => {
      if (s.off || s.pid === except) return;
      setTimeout(() => {
        if (!alive || !s.g) return;
        s.g.hush(); move(s, "shock", .12); s.g.feel("shock", 1.1);
        setTimeout(() => { if (alive && s.g) s.g.feel("after", 2.2); }, 1100);
      }, i * 45 + rnd(0, 60));
    });
  }
  /** An accusation everybody may see: a "Liability" stamp or a card played against somebody. */
  function accuse(by, at) {
    const s = seatOf(by), o = seatOf(at);
    if (s && s.g && !s.off && !s.out && idle(s) && !(s.hold > clock)) {
      hold(s, o && o.g ? o.g : "you", 2.6);
      s.g.feel("angry", 2.6);
      if (!calm) { s.g.hush(); setTimeout(() => move(s, "accuse", .18), 260); }
    }
    if (o && o.g && !(o.hold > clock) && o !== seatOf(active)) { hold(o, s && s.g ? s.g : "you", 2.6); o.g.feel("hurt", 2.6); }
  }

  /** What the others make of an opened card: only its open side is used, the same for everybody. */
  function gasp(pid, cat) {
    const p = view.players.find((x) => x.id === pid), c = p && p.cards[cat], s = seatOf(pid); if (!c || !c.rev || cat === "biology") return;
    const tags = window.BUNKER_ENGINE.tagsOf(cat, c.id), needs = (window.BUNKER_ENGINE.cardDef("catastrophe", view.catastrophe) || {}).needs || [], bad = tags.some((x) => ["contagious", "danger", "sick"].includes(x)), good = tags.some((x) => needs.includes(x));
    if (!bad && !good) return;
    present().filter((o) => o !== s && !(o.hold > clock)).sort(() => Math.random() - .5).slice(0, 3).forEach((o, i) => setTimeout(() => {
      if (!alive || !o.g || o.out) return;
      hold(o, s && s.g ? s.g : "you", 2.4); o.g.feel(bad ? any(tags.includes("contagious") ? ["shock", "worry"] : ["doubt", "worry"]) : any(["warm", "warm", "smug"]), 2.4);
    }, 900 + i * 260));
  }

  /** Called after update() with the events of the same message. */
  function events(list, v, first) {
    for (const e of list) {
      if (e.t === "turn" && v.round === 1 && first !== true && v.turnIdx === 0) { talkAt = clock + 2; shock(); }      // the catastrophe has just been read out
      if (e.t === "voteStart" || e.t === "tie") { for (const s of present()) s.g.feel(e.t === "tie" ? "worry" : "stern", 3); }
      if (e.t === "verdict") {
        const s = seatOf(e.pid);
        shock(e.pid);
        if (s && s.g && !s.off) { s.g.hush(); s.g.feel("angry", 4); setTimeout(() => move(s, "accuse", .15), 300); }      // the one who has to go protests
      }
      if (e.t === "excluded") { shock(e.pid); }
      if (e.t === "eventStart") shock();
      if (e.t === "reveal" && v.phase !== "end") gasp(e.pid, e.cat);
      if (e.t === "react" && e.on) { if (e.kind === "liability") accuse(e.by, e.target); else { const s = seatOf(e.target); if (s && s.g && !(s.hold > clock)) s.g.feel("warm", 2); } }
      // the log does not say against whom a card was played, so only a card that opens somebody's papers for all (it names a category) points at them
      if (e.t === "cardPlayed") { if (e.cat && e.target !== e.pid) accuse(e.pid, e.target); else seatOf(e.pid)?.g?.feel("smug", 3); }
      if (e.t === "revenge") accuse(e.pid, e.target);
    }
  }

  /* ---------- news from the game ---------- */
  function update(v, later) {
    const before = view;
    if (later) leaving = later;
    if (v.phase === "briefing" && before && before.phase !== "briefing") game = null;   // play again: everybody puts the mask back on
    view = v;
    if (v.phase !== "end") mood(null);
    layout();
    for (const s of chairs()) {
      const p = v.players.find((x) => x.id === s.pid);
      s.out = isGone(p); s.off = !p.out && v.offline.includes(p.id);
    }
    active = v.phase === "reveal" && v.turn ? v.turn.pid : v.phase === "defense" && v.defense ? v.defense.queue[v.defense.idx] : v.phase === "result" && v.result ? v.result.target : v.phase === "revenge" && v.revenge ? v.revenge.pid : null;
    const now = v.phase + "/" + v.round + "/" + active;
    if (now !== shown) {
      shown = now;
      // somebody is just taking off the mask, or leaving: watch that first
      if (!fresh && !staying && focus && focus.is !== undefined && focus.is !== wanted(focus) && !focus.retry) staying = { until: clock + 6 };
      if (!staying) lookAt(spotOf()); talkAt = clock + .7; glanceAt = clock + 2; eyes();
    }
    // a raised hand says that somebody has voted, not for whom
    if (v.phase === "vote" && v.vote && before && before.vote && before.phase === "vote") {
      v.vote.voted.filter((id) => !before.vote.voted.includes(id)).forEach((id, i) => {
        const s = id === v.you ? self : seatOf(id);
        if (s && s.g) setTimeout(() => { if (alive && s.g) { s.g.hush(); move(s, "vote"); s.g.feel("vote", 3); } }, i * 160);
      });
    }
    trap.judge(v.phase === "result" && v.result ? (v.result.target === v.you ? "you" : seatOf(v.result.target) || null) : null);
    marks();
    const p = sync();
    p.catch(fail);
    return p;
  }

  /** The floor opens under their chairs, one after the other. Ends when the hatch is shut and the chairs are empty. */
  async function depart(ids, onSlam = () => {}) {
    const go = ++trip, list = seats.filter((s) => ids.includes(s.pid));
    const empty = () => { for (const s of list) { if (s.g) { stage.leave(s.g); if (s.is && !s.is.startsWith("stranger")) { loaded.delete(fileOf(s.is)); stage.release(fileOf(s.is)); } } s.g = null; s.is = null; s.out = true; } leaving = leaving.filter((id) => !ids.includes(id)); if (alive && !dead && view) { marks(); lookAt(spotOf()); eyes(); update(view); } };
    try {
      if (syncing) await syncing;
      for (const s of list) {
        if (go !== trip || !alive || dead) break;
        if (focus !== s) { lookAt(s.pid); if (!calm) await later(.35); if (go !== trip) break; }
        await trap.fall(s, s === list[list.length - 1] ? onSlam : undefined);
      }
    } catch (e) { console.warn("No trapdoor:", e && e.message); }
    empty();
  }
  let trip = 0;
  function cut() { trip++; trap.cut(); }
  const dropYou = (onSlam) => trap.you(onSlam);
  function outside(on) { round = on; el.classList.toggle("is-round", on); for (const s of seats) s.key = null; trap.rest(); if (view) update(view); return stage.side(on); }

  let seen = null;                   // you are reading this person's cards: the camera stays with them
  const spotOf = () => (seen && view && view.phase !== "lobby" ? (seatOf(seen) && !seatOf(seen).out ? seen : null) : active && seatOf(active) ? active : null);
  function see(pid) {
    if ((pid || null) === seen) return; seen = pid || null; if (staying && seen) staying = null;
    const s = seen && seatOf(seen); if (s && s.g && !s.out && !s.off) { hold(s, "you", 2.2); s.g.feel("doubt", 1.8); }      // whoever is looked at looks back
    if (!staying) lookAt(spotOf()); marks();
  }
  function lookAt(pid) {
    const s = pid && seatOf(pid);
    focus = s || null;
    stage.recenter();
  }
  stage.shot = () => {
    const tall = stage.H > stage.W;
    if (round) { stage.maxFov = focus ? 60 : 76; if (focus) return { at: focus.head, hw: .5, hh: .5 }; return crowd(); }      // through the hatch: everybody who is left, in the round glass
    stage.maxFov = focus ? 78 : tall ? 94 : 80;                 // nobody has the turn: a phone sees more of the table
    if (stage.third) {               // from behind you: whoever has the word, with your own shoulder in the picture
      stage.maxFov = tall ? 74 : 62;
      if (!focus) return { at: tall ? far : near3, hw: tall ? 1.15 : 1.7, hh: tall ? .85 : 1.0 };
      return { at: at3.copy(focus.head).lerp(tall ? far : near3, tall ? .22 : .5), hw: tall ? .62 : 1.2, hh: tall ? .78 : .95 };
    }
    if (focus) return { at: focus.head, hw: tall ? .5 : .62, hh: .56 };
    // everybody on the other side of the table fits with both elbows
    let k = .3;
    for (const s of seats) { const deep = stage.camera.position.z - s.head.z; if (deep > 1.25) k = Math.max(k, (Math.abs(s.head.x) + .36) / deep); }
    return { at: wide, hw: k * (stage.camera.position.z - wide.z), hh: .6 };
  };
  const far = new V(0, .98, -.55), near3 = new V(0, .80, -.2), at3 = new V(), wide = new V(0, 1.08, -1), low = new V(0, 1.0, -1);
  function crowd() {
    const c = stage.camera.position, all = seats.filter((s) => !s.out).map((s) => Math.atan2(s.head.x, Math.max(.3, c.z - s.head.z))); if (!all.length) return { at: low, hw: 1.2, hh: .7 };
    let a = Math.min(...all), b = Math.max(...all); if (b - a > 1.45) { const m = all.reduce((x, y) => x + y, 0) / all.length; a = m - .72; b = m + .72; }
    const mid = (a + b) / 2, d = c.z - low.z; at2.set(Math.sin(mid) * d, low.y, c.z - Math.cos(mid) * d); return { at: at2, hw: Math.max(.62, Math.tan((b - a) / 2 + .11) * d), hh: .62 };
  }
  const at2 = new V();

  /** 3: from behind your chair, 1: through your own eyes. Your own person is only fetched when it can be seen. */
  let gap = 0, shot3 = false;
  function person(n) {
    const on = n === 3; if (on === shot3) return; shot3 = on; clearTimeout(gap);
    if (on) { third = true; if (view) sync().catch(fail); } else gap = setTimeout(() => { third = false; if (view && alive && !dead) sync().catch(fail); }, calm ? 0 : 1400);
    stage.person3(on); eyes();
  }

  /** Somebody has to be chosen: { cands, marked }, or null. The camera goes to the marked person and back. */
  let picking = null;
  function choose(c) {
    const was = picking && picking.marked;
    picking = c && { cands: c.cands, marked: c.marked };
    const is = picking && picking.marked;
    if (is !== was && (is || was)) lookAt(is && seatOf(is) ? is : spotOf());
  }

  /** A card hangs over this person: their tag answers. */
  let over = null;
  function hover(pid) { if (pid === over) return; over = pid; for (const s of seats) s.tag.classList.toggle("is-over", !!pid && s.pid === pid && !!picking && picking.cands.includes(pid)); }

  /* ---------- name tags ---------- */
  const text = (tag, cls, s) => { const n = document.createElement("span"); n.className = cls; n.textContent = s; tag.append(n); };
  const safe = (s) => view.phase === "vote" && !s.out && view.effects.immune.includes(s.pid); // a vote against them is a vote for nothing
  function marks() {
    hint.textContent = I.t("tableHint");
    for (const s of seats) {
      const p = view.players.find((x) => x.id === s.pid), r = view.meta.roster.find((x) => x.id === s.pid), voted = view.phase === "vote" && view.vote && view.vote.voted.includes(s.pid), count = view.phase === "vote" && view.vote && view.vote.counts ? view.vote.counts[s.pid] : undefined;
      const key = [r ? r.name : p.name, !!(r && r.hushed), s.out, s.off, s.pid === active, voted, safe(s), picking && picking.cands.includes(s.pid), picking && picking.marked === s.pid, seen === s.pid, count, I.lang].join("/");
      if (key === s.key) continue;
      s.key = key; s.tag.textContent = ""; s.tag.dataset.pid = s.pid;
      s.tag.className = "tag3" + (s.out ? " is-out" : s.pid === active ? " is-turn" : "") + (s.off ? " is-off" : "") + (voted ? " has-voted" : "") + (picking && !s.out && picking.cands.includes(s.pid) ? " can-pick" : "") + (picking && picking.marked === s.pid ? " is-marked" : "") + (seen === s.pid ? " is-seen" : "");
      text(s.tag, "tag3-name", r ? r.name : p.name);
      if (r && r.bot) text(s.tag, "tag3-bot", I.t("botBadge"));
      if (r && r.hushed) s.tag.insertAdjacentHTML("beforeend", window.BUNKER_CHAT.mark());
      if (s.out) text(s.tag, "tag3-stamp", I.t("stampRejected"));
      if (s.off) text(s.tag, "tag3-note", I.t("offlineBadge"));
      if (safe(s)) text(s.tag, "tag3-note", I.t("immuneBadge"));
      if (voted && !s.out) text(s.tag, "tag3-tick", "");
      if (count !== undefined && !s.out) text(s.tag, "votes-n", String(count));
      s.w = s.tag.offsetWidth; s.h = s.tag.offsetHeight;
    }
  }
  const at = new V();
  stage.after = (dt) => {
    if (hint.at !== stage.inset.bottom) { hint.at = stage.inset.bottom; hint.style.bottom = hint.at + 12 + "px"; }
    const { W, H } = stage, i = stage.inset, L = i.left + 6, R = W - i.right - 6, T = i.top + 6, B = H - i.bottom - 6, taken = [], ease = 1 - Math.exp(-dt * 7);
    const list = [];
    for (const s of seats) {
      if (s.g && !s.out) s.g.headPos(at).setY(at.y + .255); else at.set(s.head.x, s.out ? 1.06 : 1.46, s.head.z);
      // a head that only sways does not take its name along: else two names side by side change places all the time
      const off = s.spot.distanceTo(at); if (!dt || off > .1) s.drawn = true; else if (off < .015) s.drawn = false;
      if (s.drawn) s.spot.lerp(at, dt ? ease : 1);
      const p = stage.toScreen(s.spot);
      if (round && s.out) { if (s.on !== false) { s.on = false; s.tag.style.visibility = "hidden"; } continue; }      // they stand out here, next to you
      const pick = !!picking && !picking.marked && !s.out && picking.cands.includes(s.pid);
      let side = 0;                  // who may be chosen but sits outside the picture waits at the edge
      if (pick && (!p.front || p.x < L || p.x > R)) { side = Math.sin(Math.atan2(s.spot.x - stage.camera.position.x, -(s.spot.z - stage.camera.position.z)) + stage.camera.rotation.y) < 0 ? -1 : 1; p.x = side < 0 ? 0 : W; p.y = Math.min(B - 60, Math.max(T + 90, p.front ? p.y : H * .4)); }
      if (s.side !== side) { s.side = side; s.tag.dataset.side = side || ""; s.w = s.tag.offsetWidth; s.h = s.tag.offsetHeight; }
      list.push({ s, x: p.x, y: p.y, on: side !== 0 || p.front && p.x > i.left - 10 && p.x < W - i.right + 10 && !!s.key });
    }
    list.sort((a, b) => !!a.s.side - !!b.s.side || (b.s.pid === active) - (a.s.pid === active) || Math.abs(a.x - (L + R) / 2) - Math.abs(b.x - (L + R) / 2));
    for (const q of list) {
      const { s } = q, w = s.w || (s.w = s.tag.offsetWidth), h = s.h || (s.h = s.tag.offsetHeight);
      let on = q.on, y = Math.max(T, q.y - h), l = L, r = R;
      if (round) { const half = Math.min(W, H) / 2 - 5, far = Math.max(Math.abs(y - H / 2), Math.abs(y + h - H / 2)), c = far < half ? Math.sqrt(half * half - far * far) : 0; l = W / 2 - c; r = W / 2 + c; if (r - l < w) on = false; }      // stay inside the round glass
      let x = Math.min(r - w, Math.max(l, q.x - w / 2));
      if (on) for (let k = 0, most = s.side ? 8 : 4; k < most; k++) { const o = taken.find((o) => x < o.x + o.w + 4 && o.x < x + w + 4 && y < o.y + o.h + 4 && o.y < y + h + 4); if (!o) break; y = o.y - h - 5; if (y < T || k === most - 1) { on = false; break; } }
      if (y + h > B) on = false;
      if (on) { taken.push({ x, y, w, h }); s.tag.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; }
      if (s.on !== on) { s.on = on; s.tag.style.visibility = on ? "visible" : "hidden"; }
    }
  };

  /** Heads and chests as ovals on the screen; the nearest one wins. Name tags count too. */
  function pick(cx, cy) {
    const box = el.getBoundingClientRect(), x = cx - box.left, y = cy - box.top;
    let best = null, d = 1;
    for (const s of seats) {
      const t = s.tag.getBoundingClientRect();
      if (s.on && cx >= t.left - 8 && cx <= t.right + 8 && cy >= t.top - 8 && cy <= t.bottom + 8) return s.pid;
      const a = stage.toScreen(at.set(s.head.x, 1.46, s.head.z)), b = stage.toScreen(at.set(s.head.x, .80, s.head.z));
      if (!a.front || !b.front) continue;
      const h = (b.y - a.y) / 2, q = Math.hypot((x - (a.x + b.x) / 2) / (h * .85), (y - (a.y + b.y) / 2) / (h * 1.1));
      if (q < d) { d = q; best = s.pid; }
    }
    return best;
  }
  /** Who a dropped card is meant for: the person under the finger, or the nearest one who may be chosen. */
  function near(cx, cy) {
    const hit = pick(cx, cy), box = el.getBoundingClientRect();
    if (!picking || (hit && picking.cands.includes(hit))) return hit;
    let best = null, d = 120;
    for (const s of seats) {
      if (!picking.cands.includes(s.pid)) continue;
      const t = s.tag.getBoundingClientRect(), p = stage.toScreen(at.copy(s.head));
      const q = Math.min(s.on ? Math.hypot(cx - (t.left + t.right) / 2, cy - (t.top + t.bottom) / 2) : 1e9, p.front ? Math.hypot(cx - box.left - p.x, cy - box.top - p.y) : 1e9);
      if (q < d) { d = q; best = s.pid; }
    }
    return best;
  }
  /** The things on the table: "radio", "plans" (the big sheets under it), or null. */
  const radioAt = new V(.03, TABLE_H + .06, .02), ray = new THREE.Raycaster(), felt = new THREE.Plane(new V(0, 1, 0), -TABLE_H);
  function thing(cx, cy) {
    const box = el.getBoundingClientRect(), x = cx - box.left, y = cy - box.top, r = stage.toScreen(at.set(.03, TABLE_H + .06, .02));
    const size = Math.max(24, .105 * stage.H / (2 * Math.tan(stage.camera.fov * Math.PI / 360) * Math.max(.5, stage.camera.position.distanceTo(radioAt))));      // half the radio in pixels, never smaller than a fingertip
    if (r.front && Math.abs(x - r.x) < size && Math.abs(y - r.y) < size * .85) return "radio";
    ray.setFromCamera({ x: x / stage.W * 2 - 1, y: 1 - y / stage.H * 2 }, stage.camera);
    const p = ray.ray.intersectPlane(felt, at);
    return p && Math.abs(p.x) < .5 && p.z > -.42 && p.z < .42 ? "plans" : null;
  }
  /** What a tap at this point means. */
  function what(cx, cy) { const it = thing(cx, cy); if (it === "radio") return { it }; const pid = pick(cx, cy); return pid ? { pid } : { it }; }
  stage.tap = (e) => { const w = what(e.clientX, e.clientY); if (!picking && !w.pid) lookAt(spotOf()); onTap(w.pid || null, w.it || null); };
  // with a mouse the pointer shows what can be pressed
  const point = (e) => { if (e.pointerType !== "mouse" || e.buttons) return; const w = what(e.clientX, e.clientY); el.classList.toggle("can-tap", !!(picking ? w.pid && picking.cands.includes(w.pid) : w.pid || w.it)); };
  el.addEventListener("pointermove", point);

  const spin = { x: 0, y: 0, vx: 0, vy: 0 };
  function arrows(dt) {
    const k = 1 - Math.exp(-dt * 9);
    spin.vx += (spin.x - spin.vx) * k; spin.vy += (spin.y - spin.vy) * k;
    if (Math.abs(spin.vx) + Math.abs(spin.vy) > .003) stage.look(spin.vx * dt * 1.5, spin.vy * dt * .9);
  }
  stage.tick = (dt) => { try { arrows(dt); life(dt); effects(dt); trap.tick(dt); } catch (e) { stage.run(false); fail(e); } };
  // a phone may take the graphics memory away for a moment; only give up when it does not come back
  stage.onLost = () => setTimeout(() => { if (alive && !document.hidden && stage.renderer.getContext().isContextLost()) fail(new Error("graphics lost")); }, 4000);

  return {
    update, events, depart, cut, outside, mood, dropYou, voice, speak, sound, quiet, pan, live: setLive, play, lookAt, see, pick, thing, near, choose, hover, person, stage,
    get seats() { return seats.map((s) => ({ pid: s.pid, no: s.no, is: s.is })); },
    turn(x, y) { spin.x = x; spin.y = y; },
    insets(i) { stage.inset = i; },
    retag() { for (const s of seats) s.key = null; if (view) marks(); },
    run: stage.run,
    dispose() { alive = false; dead = true; trip++; trap.dispose(); brooks.dispose(); stage.dispose(); el.removeEventListener("pointermove", point); tags.remove(); puff.dispose(); }
  };
}

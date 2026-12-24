/*
 * BUNKER — the entrance in 3D: the blast door, everybody who joined, the way in.
 * The hall is a set of pictures rendered in Blender from one eye (assets/src/build_entrance.py). They are thrown like slides
 * onto simple walls, steps, sandbags and the door leaf, so the leaf can swing and the view can walk through.
 * Where the picture lies on the screen is decided by BUNKER_DOOR.frame() in door.js, for this file and for the still poster behind it.
 *
 *   const hall = await mount(el, { calm, onFail, onTap })   el fills the screen
 *   hall.sign(text)                     the paint on the door: the room code or the name of the game
 *   await hall.people(roster, you)      strangers behind the sandbags; the first call puts them there, later ones let them walk in and out
 *   hall.frame({ k, x, y }, now)        zoom and place of the picture (BUNKER_DOOR.frame)
 *   hall.greet(id)                      a small movement of this person
 *   await hall.ready()                  the picture of the open door is here; false: it could not be loaded
 *   await hall.open()                   the wheel turns, the door swings, the view goes to the threshold
 *   await hall.enter()                  on into the room, until it is dark
 *   await hall.outside(list)            those who are out already, { id, no }: they stand beside the door. Call it instead of people()
 *   await hall.shutOut({ x, y, r }, onNear)   you have been voted out: you stand in front of the shut door, then you step up to the hatch,
 *                                       until its glass lies at x, y with radius r. onNear(scale) tells how close it is
 *   hall.run(on), hall.dispose()
 */
import * as THREE from "three";
import { unpack, tune, shrink, quality, SMALL, TABLE_H, SIT, steam } from "../assets/chars3d/stage.js";
import { stranger } from "../assets/chars3d/stranger.js";
import { legs, forget, hang } from "../assets/chars3d/legs.js";

const V = THREE.Vector3, D = Math.PI / 180, clamp = THREE.MathUtils.clamp;
const rnd = (a, b) => a + Math.random() * (b - a), smooth = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// metres. The eye stands at z 2.5; same numbers in build_entrance.py (x = -x, y = z + 1.2, z = y - 7.2)
const EYE = new V(0, 2.2, 2.5), DOOR = -2.3, SILL = 1.2, W = 2.5, H = 3.3, LEAF = -2.2, PLANK = 1.1;
const ROWS = [{ z: 0, y: 0 }, { z: -.6, y: .45 }, { z: -1.2, y: .9 }];
const HALF = 1.45, TOP = 1.05, BOTTOM = -1.2;

export async function mount(el, { calm = false, onFail = () => {}, onTap = () => {} } = {}) {
  const F = window.BUNKER_DOOR, base = new URL("../assets/entrance/", import.meta.url).href, size = SMALL ? "s" : "l", off = new AbortController();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  const fine = quality(); renderer.setPixelRatio(Math.min(devicePixelRatio, fine.now.ratio)); renderer.toneMapping = THREE.NeutralToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, .05, 60); camera.position.copy(EYE);
  const tl = new THREE.TextureLoader(), tex = async (n) => { const t = await tl.loadAsync(base + n + ".webp"); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
  let pics, frames, cfg, file = null;
  const people3 = fetch(new URL("../assets/chars3d/stranger.json", import.meta.url), { cache: "no-cache" }).then((r) => r.json());
  const load = () => file ??= people3.then((c) => unpack(`cast/stranger.glbz?${c.v}`)).then(async (f) => { if (SMALL) await shrink(f.scene); return f; }).catch((e) => { file = null; throw e; });
  load().catch(() => {});      // the biggest file starts at once; whoever needs it asks again
  try { [frames, cfg, ...pics] = await Promise.all([fetch(base + "frames.json").then((r) => r.json()), people3, tex("closed-" + size), tex("bags-" + size), tex("wheel-" + size), tex("env")]); } catch (e) { renderer.dispose(); throw e; }
  const [closed, bags, wheelPic, env] = pics;
  env.mapping = THREE.EquirectangularReflectionMapping; { const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromEquirectangular(env).texture; g.dispose(); }

  /* ---------- pictures on walls ---------- */
  const shared = { light: { value: 1 }, swing: { value: 0 } };
  /** at: [left, top, right, bottom] of the picture in units; the picture is thrown from the eye, whatever the thing does later. */
  const slide = (a, b, at, o = {}) => new THREE.ShaderMaterial({
    uniforms: { a: { value: a }, b: { value: b }, at: { value: new THREE.Vector4(...at) }, eye: { value: EYE }, light: shared.light, mixed: o.mixed || shared.swing, dim: { value: 1 } }, transparent: !!o.see, depthWrite: true, side: THREE.DoubleSide,
    vertexShader: "varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform sampler2D a, b; uniform vec4 at; uniform vec3 eye; uniform float light, mixed, dim; varying vec3 w; void main(){
      vec3 d = w - eye; vec2 p = d.xy / max(-d.z, .02); vec2 uv = vec2((p.x - at.x) / (at.z - at.x), (p.y - at.w) / (at.y - at.w)); vec4 c = mix(texture2D(a, uv), texture2D(b, uv), mixed);
      ${o.see ? "if (c.a < .35 || uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) discard;" : ""} gl_FragColor = vec4(c.rgb * light * dim, ${o.see ? "c.a" : "1."});
      #include <colorspace_fragment>
    }` });
  const FULL = [-HALF, TOP, HALF, BOTTOM];
  /** Four corners, as many small pieces as needed for the slide not to bend. */
  function sheet(list) {
    const pos = [], idx = [];
    for (const [a, b, c, d] of list) { const n = pos.length / 3; for (const p of [a, b, c, d]) pos.push(...p); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const flat = (x0, x1, y, z0, z1) => [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], front = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], side = (x, y0, y1, z0, z1) => [[x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1]];
  const X = 5.4, C = 5.95, steps = [flat(-X, X, 0, -.3, 2.3), front(-X, X, 0, .45, -.3), flat(-X, X, .45, -.9, -.3), front(-X, X, .45, .9, -.9), flat(-X, X, .9, -1.5, -.9), front(-X, X, .9, SILL, -1.5), flat(-X, X, SILL, DOOR, -1.5)];
  const rounded = (shape, w, h, r, y) => { const x = -w / 2; shape.moveTo(x + r, y); shape.lineTo(x + w - r, y); shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); shape.lineTo(x + w, y + h - r); shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); shape.lineTo(x + r, y + h); shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); shape.lineTo(x, y + r); shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return shape; };
  const wallShape = new THREE.Shape([[-X, SILL], [X, SILL], [X, C], [-X, C]].map(([x, y]) => new THREE.Vector2(x, y))); wallShape.holes.push(rounded(new THREE.Path(), W, H, .2, SILL));
  const wall = new THREE.ShapeGeometry(wallShape, 10).translate(0, 0, DOOR), hallSlide = slide(closed, closed, FULL);
  scene.add(new THREE.Mesh(wall, hallSlide), new THREE.Mesh(sheet([...steps, side(-X, 0, C, DOOR, 2.3), side(X, 0, C, DOOR, 2.3), flat(-X, X, C, DOOR, 2.3)]), hallSlide));
  // behind the door: the thick wall, the room, the table
  const inside = slide(closed, closed, FULL), R = -3.2, B = -11.2, hw = W / 2;
  scene.add(new THREE.Mesh(sheet([side(-hw, SILL, SILL + H, R, DOOR), side(hw, SILL, SILL + H, R, DOOR), flat(-hw, hw, SILL + H, R, DOOR), flat(-4.6, 4.6, SILL, B, DOOR), side(-4.6, SILL, 4.3, B, R), side(4.6, SILL, 4.3, B, R), flat(-4.6, 4.6, 4.3, B, R), front(-4.6, 4.6, SILL, 4.6, B)]), inside));
  { const g = new THREE.CylinderGeometry(1.2, 1.2, .06, 64).translate(0, 1.93, -7.2); scene.add(new THREE.Mesh(g, inside)); }

  // the picture of the open door is needed last, so it comes last
  let openPic = null; const ready = () => openPic ??= tex("open-" + size).then((t) => { pics.push(t); hallSlide.uniforms.b.value = inside.uniforms.a.value = inside.uniforms.b.value = t; if (alive) renderer.initTexture(t); return true; }).catch(() => { openPic = null; return false; });

  // the leaf hangs on the right and swings into the room
  const hinge = new THREE.Group(); hinge.position.set(hw - .02, 0, LEAF); scene.add(hinge); const leaf = new THREE.Group(); leaf.position.copy(hinge.position).negate(); hinge.add(leaf);
  const never = { value: 0 }, leafSlide = slide(closed, closed, FULL, { mixed: never }); leaf.add(new THREE.Mesh(new THREE.ShapeGeometry(rounded(new THREE.Shape(), W - .05, H - .06, .18, SILL + .02), 10).translate(0, 0, LEAF), leafSlide));
  const WZ = -1.965, wd = EYE.z - WZ, wf = frames.wheel, wc = new V((wf[0] + wf[2]) / 2 * wd, EYE.y + (wf[1] + wf[3]) / 2 * wd, WZ);
  const wheel = new THREE.Mesh(new THREE.PlaneGeometry((wf[2] - wf[0]) * wd, (wf[1] - wf[3]) * wd), new THREE.MeshBasicMaterial({ map: wheelPic, transparent: true, toneMapped: false })); wheel.position.copy(wc); wheel.renderOrder = 2; leaf.add(wheel);

  // paint on the door: takes its light from the picture under it
  const signPic = document.createElement("canvas"); signPic.width = 1024; signPic.height = 320; const signTex = new THREE.CanvasTexture(signPic); signTex.anisotropy = 4;
  const paint = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .594).translate(0, SILL + 2.735, LEAF + .012), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ink: { value: signTex }, a: { value: closed }, eye: { value: EYE }, light: shared.light, dim: leafSlide.uniforms.dim },
    vertexShader: "varying vec3 w; varying vec2 u; void main(){ w = position; u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform sampler2D ink, a; uniform vec3 eye; uniform float light, dim; varying vec3 w; varying vec2 u; void main(){ vec3 d = w - eye; vec2 p = d.xy / -d.z; vec3 c = texture2D(a, vec2((p.x + ${HALF}) / ${2 * HALF}, (p.y + 1.2) / 2.25)).rgb; float l = dot(c, vec3(.3, .6, .1)); vec4 k = texture2D(ink, u); gl_FragColor = vec4(min(vec3(1.), vec3(.90, .94, 1.) * (l * 2.4 + .60)) * k.rgb * light * dim, k.a * .97);
      #include <colorspace_fragment>
    }` })); paint.renderOrder = 1; leaf.add(paint);
  let said = "";
  function sign(text) { if (text === said) return; said = text; F.letters(signPic, text); signTex.needsUpdate = true; }

  // sandbags and the plank everybody leans on: the plank lies flat, so hands rest on it
  const bagSlide = slide(bags, bags, frames.bags, { see: true, mixed: never }), bz = .185, fz = .50;
  const wallOfBags = new THREE.Mesh(sheet([front(-X, X, PLANK, 1.34, bz), flat(-X, X, PLANK, bz, fz), front(-X, X, -1.6, PLANK, fz)]), bagSlide); wallOfBags.renderOrder = 3; scene.add(wallOfBags);

  // shadows of the people
  const shade = (g, o) => { const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: o, color: "#000000", depthWrite: false })); m.receiveShadow = true; m.renderOrder = 4; scene.add(m); return m; };
  shade(sheet([flat(-X, X, PLANK + .002, bz, fz - .012)]), .66); const back = shade(sheet([...steps.map((q) => q.map(([x, y, z]) => [x, y + .004, z + .004])), front(-X, X, SILL, C, LEAF + .30)]), .45);

  /* ---------- light, where the rendered lamps hang ---------- */
  const lamp = (l, x, y, z, tx, ty, tz) => { l.position.set(x, y, z); if (l.target) { l.target.position.set(tx, ty, tz); scene.add(l.target); } scene.add(l); return l; };
  const key = lamp(new THREE.SpotLight("#dbe7ff", 92, 0, 40 * D, .7, 2), -.9, 5.1, 2.9, 0, 1.3, -.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.002; key.shadow.radius = 5; key.shadow.camera.near = 1; key.shadow.camera.far = 9;
  for (const x of [-1.87, 1.87]) lamp(new THREE.PointLight("#ff3a2c", 8, 0, 2), x, 3.85, -1.8);
  lamp(new THREE.PointLight("#ff2015", 2, 0, 2), 0, 5, -1.4); lamp(new THREE.DirectionalLight("#9dbdff", 1.6), 2, 4.6, 6, 0, 1, 0); scene.add(new THREE.HemisphereLight("#b4c6e6", "#200c0e", .85)); scene.environmentIntensity = 1;
  const out = lamp(new THREE.SpotLight("#cfdfff", 0, 0, 55 * D, .9, 1.4), 0, 3.2, -4.6, 0, 1.4, 0);      // floods out of the room when the door opens
  const lamps = []; scene.traverse((o) => { if (o.isLight && o !== out) lamps.push([o, o.intensity]); });
  const grade = (q) => { renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio)); if (key.shadow.mapSize.x !== q.shadow) { key.shadow.mapSize.set(q.shadow, q.shadow); key.shadow.map?.dispose(); key.shadow.map = null; } renderer.shadowMap.autoUpdate = q.lamps === 1; renderer.shadowMap.needsUpdate = true; }, deaf = fine.on(grade); grade(fine.now);      // js/quality.js
  function light(k) { shared.light.value = k; for (const [l, full] of lamps) l.intensity = full * k; scene.environmentIntensity = k; }

  /* three.js breaks if something is freed while it is still being prepared: freeing waits for that */
  let busy = Promise.resolve();
  const compile = () => { const p = renderer.compileAsync(scene, camera); busy = Promise.all([busy, p]).catch(() => {}); return p; };

  /* ---------- people ---------- */
  let guests = [], alive = true, clock = 0, you = null;
  /** Who stands where: rows fill from the front, every second row stands in the gaps. */
  function places(n) {
    const per = F.perRow(box.w, box.h), rows = Math.ceil(n / per), all = []; let left = n;
    for (let r = 0; r < rows; r++) { const m = Math.ceil(left / (rows - r)); left -= m; const row = ROWS[r], d = EYE.z - row.z, su = F.gap(box.w, box.h), shift = rows > 1 ? (r % 2 ? .25 : -.25) : 0; for (let j = 0; j < m; j++) all.push({ r, x: ((j - (m - 1) / 2) + shift * (m === Math.ceil(n / rows) || m % 2 === Math.ceil(n / rows) % 2 ? 1 : 0)) * su * d, y: row.y, z: row.z }); }
    return all;
  }
  function make(f, no) {
    const g = stranger(f, { ...cfg, tune, tableY: PLANK, tableR: 99 }, no); g.close = .42; g.root.scale.setScalar(cfg.scale); g.stride = legs(g); scene.add(g.root); return g;
  }
  let first = true, queue = Promise.resolve();
  function people(list, me, settled) { you = me; return queue = queue.then(() => gather(list, settled)).catch((e) => fail(e)); }
  async function gather(list, settled) {
    if (!alive || state !== "shut") return;
    if (!list.length) { for (const s of guests) { s.leaving = true; s.to = { ...s.to, x: (s.x < 0 ? -1 : 1) * edge(s.z) }; } first = false; return; }
    const f = await load(); if (!alive) return;
    const at = places(list.length), news = [];
    for (const s of guests) if (!s.leaving && !list.some((p) => p.id === s.id)) { s.leaving = true; s.to = { ...s.to, x: (s.x < 0 ? -1 : 1) * edge(s.z) }; }
    list.forEach((p, i) => {
      let s = guests.find((o) => o.id === p.id && !o.leaving); const no = i + 1;
      if (s && s.no !== no) { const n = make(f, no); n.root.position.copy(s.g.root.position); n.root.rotation.copy(s.g.root.rotation); drop(s.g); s.g = n; s.no = no; }      // somebody left: everybody moves up one number
      if (!s) {
        const g = make(f, no), t = at[i], there = first || (settled && p.id !== you), from = there ? t : { ...t, x: (t.x < 0 || (t.x === 0 && i % 2) ? -1 : 1) * edge(t.z), z: t.z - .26 };
        s = { id: p.id, no, g, x: from.x, y: t.y, z: from.z, yaw: 0, walk: 0, hang: there && !t.r ? 0 : 1, step: rnd(0, 6), to: t }; g.eyes = "you"; guests.push(s); if (!there) { news.push(s); g.root.visible = false; }
      }
      s.to = at[i]; s.off = !p.online;
    });
    if (news.length) { for (const s of news) { s.g.root.visible = true; } await compile(); for (const o of guests) if (!news.includes(o) && Math.random() < .8) { o.stare = news[news.length - 1]; o.until = clock + 2.6 + rnd(0, .8); } }
    first = false;
  }
  const edge = (z) => box.w / 2 / view.k * (EYE.z - z) + .55;
  function drop(g) { g.root.removeFromParent(); g.root.traverse((o) => { o.skeleton?.dispose(); if (o.name === "number") busy.then(() => o.material.dispose()); }); }

  const v1 = new V();
  const here = new V(), headOf = (s, o = here) => s.g.headPos(o);
  let glanceAt = 3, moveAt = 5, pics3 = 0;
  function crowd(dt) {
    if (clock > glanceAt && guests.length > 1 && state === "shut") { glanceAt = clock + rnd(1.6, 3.6); const s = guests[Math.floor(Math.random() * guests.length)], o = guests[Math.floor(Math.random() * guests.length)]; if (s !== o && !(s.until > clock)) { s.stare = o; s.until = clock + rnd(1, 2.4); } }
    if (clock > moveAt && guests.length && state === "shut" && !calm) { moveAt = clock + rnd(6, 12); const s = guests[Math.floor(Math.random() * guests.length)]; if (!s.to.r && s.walk < .05) s.g.play("think", .3); }
    let left = fine.now.alive; pics3++;
    for (const s of [...guests]) {
      const dx = s.to.x - s.x, far = Math.abs(dx), lane = s.leaving || far > .5 ? -.26 : 0, speed = calm ? 99 : s.leaving || far > .6 ? 1.25 : .7; let go = 0;
      if (far > .004) { const m = Math.sign(dx) * Math.min(far, speed * dt * (far < .12 ? Math.max(.25, far / .12) : 1)); s.x += m; go = clamp(Math.abs(m) / dt / 1.1, 0, 1); }
      s.z += (s.to.z + lane - s.z) * (calm ? 1 : 1 - Math.exp(-dt * 4)); s.y += (s.to.y - s.y) * (calm ? 1 : 1 - Math.exp(-dt * 6)); if (calm) go = 0;
      s.walk += (go - s.walk) * (1 - Math.exp(-dt * 7)); s.step += dt * 8.5 * s.walk;
      const face = state === "shut" ? (far > .35 && !calm ? Math.sign(dx) * 1.15 * s.walk : 0) : s.back ?? 0; s.yaw += (face - s.yaw) * (calm ? 1 : 1 - Math.exp(-dt * (state === "shut" ? 6 : 3.4)));
      const rest = s.to.r || state !== "shut" ? 1 : s.walk > .2 ? 1 : 0; s.hang += (rest - s.hang) * (calm ? 1 : 1 - Math.exp(-dt * 5));
      const g = s.g; g.cfg.tableY = s.hang > .5 ? undefined : PLANK; g.root.position.set(s.x, s.y + PLANK - (TABLE_H - SIT) * cfg.scale + Math.abs(Math.sin(s.step)) * .028 * s.walk, s.z); g.root.rotation.set(0, s.yaw, Math.sin(s.step) * .022 * s.walk);
      const look = s.off ? v1.set(s.x, .6, s.z + 1.2).clone() : state === "out" ? camera.position : state !== "shut" ? v1.set(0, 2.4, -7).clone() : s.until > clock && s.stare && guests.includes(s.stare) ? headOf(s.stare).clone() : camera.position;
      const main = s.walk > .02 || far > .004 || g.mic > .02 || g.cur !== g.act.idle || state !== "shut" || left-- > 0; g.owed = (g.owed || 0) + dt; if (!main && (pics3 + s.no) % 3) continue; g.update(g.owed, look); g.owed = 0; hang(g, s.hang); g.stride(s.step, s.walk);
      if (s.leaving && far < .05) { drop(g); guests.splice(guests.indexOf(s), 1); }
    }
  }
  function voice(id, level) { const s = guests.find((o) => o.id === id); if (s) { s.g.mic = level; s.g.bright = .45; } }
  function greet(id) { const s = guests.find((o) => o.id === id); if (!s || s.leaving) return; s.stare = null; s.until = 0; if (s.to.r || calm) { s.g.react = { t: s.g.t, kind: .2, d: .9 }; } else s.g.play("vote", .25); }

  /* ---------- steam ---------- */
  const mist = steam(), puffs = [];
  function hiss(n) {
    for (let i = 0; i < n; i++) {
      const edgeOn = i % 3, x = edgeOn === 2 ? rnd(-hw, hw) : (edgeOn ? 1 : -1) * hw, m = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, color: "#d5e2ff", transparent: true, depthWrite: false, opacity: 0, rotation: rnd(0, 6) }));
      m.position.set(x, SILL + (edgeOn === 2 ? .1 : rnd(.1, H)), LEAF + .25); m.renderOrder = 6; scene.add(m); puffs.push({ m, t: -rnd(0, .9), size: rnd(.7, 1.5), vx: Math.sign(x) * rnd(-.5, .3), vy: rnd(-.05, .35), vz: rnd(.5, 1.4) });
    }
  }
  function drift(dt) { for (const p of [...puffs]) { p.t += dt; const t = Math.max(0, p.t); p.m.material.opacity = .34 * smooth(0, .35, t) * (1 - smooth(.8, 2.8, t)); p.m.scale.setScalar(p.size * (.6 + t * .7)); if (t) { p.m.position.x += p.vx * dt; p.m.position.y += p.vy * dt; p.m.position.z += p.vz * dt * Math.exp(-t); } if (t > 2.9) { p.m.removeFromParent(); p.m.material.dispose(); puffs.splice(puffs.indexOf(p), 1); } } }

  /* ---------- the view ---------- */
  const box = { w: 1, h: 1 }, view = { k: 500, x: 0, y: 0 }, goal = { k: 500, x: 0, y: 0 }; let state = "shut", t0 = 0, done = null, walk = 0;
  /** k: pixels per unit; x, y: where the middle of the picture and the eye level lie on the screen. */
  function frame(f, now) { Object.assign(goal, f); if (now || calm || state !== "shut") Object.assign(view, f); }
  function fit() { box.w = el.clientWidth || 1; box.h = el.clientHeight || 1; renderer.setSize(box.w, box.h, false); }
  const ro = new ResizeObserver(() => { fit(); el.dispatchEvent(new CustomEvent("hallsize")); }); fit(); ro.observe(el);
  function look() {
    if (state === "out") { const e = near, x = view.x + (goalAt.x - view.x) * e, y = view.y + (goalAt.y - view.y) * e; camera.fov = 2 * Math.atan(box.h / 2 / view.k) / D; camera.aspect = box.w / box.h; camera.setViewOffset(box.w, box.h, box.w / 2 - x, box.h / 2 - y, box.w, box.h); camera.updateMatrixWorld(); return; }
    const mid = smooth(0, .8, walk), k = view.k + (Math.max(view.k, box.h * .62) - view.k) * mid, x = view.x + (box.w / 2 - view.x) * mid, y = view.y + (box.h * .47 - view.y) * mid;
    camera.fov = 2 * Math.atan(box.h / 2 / k) / D; camera.aspect = box.w / box.h; camera.setViewOffset(box.w, box.h, box.w / 2 - x, box.h / 2 - y, box.w, box.h); camera.updateMatrixWorld();
  }
  const swing = (k) => { hinge.rotation.y = -k * 100 * D; shared.swing.value = smooth(.02, .55, k); leafSlide.uniforms.dim.value = 1 - .55 * k; out.intensity = 34 * smooth(.05, .7, k); back.visible = k < .02; };
  let last = performance.now(), flick = 9;
  function tick(now) {
    fine.frame(now - last); if (fine.now.lamps > 1 && pics3 % fine.now.lamps === 0) renderer.shadowMap.needsUpdate = true;
    const dt = Math.min(.05, Math.max(.001, (now - last) / 1000)); last = now; clock += dt;
    try {
      const e = 1 - Math.exp(-dt * 3.2); for (const i in goal) view[i] += (goal[i] - view[i]) * e;
      if (state === "opening") {
        const t = clock - t0; wheel.rotation.z = -smooth(0, 1.5, t) * 7.5; swing(smooth(1.35, 4.1, t)); walk = smooth(2.7, 6.0, t); light(1 - .32 * smooth(0, .12, t) * (1 - smooth(.35, .5, t)));
        camera.position.set(0, EYE.y + .35 * walk, EYE.z - 3.35 * walk + 0); if (t > 6.05) { state = "sill"; settle(); }
      } else if (state === "out") {
        const t = clock - t0; wheel.rotation.z = -7.5 * (1 - smooth(-.6, 1.5, t)); light(smooth(0, .5, t));      // somebody inside is still turning the wheel
        near = smooth(1.25, 3.0, t); const z1 = LEAF + .175 * view.k / goalAt.r; camera.position.set(0, EYE.y + (HATCH - EYE.y) * smooth(1.25, 2.6, t), EYE.z + (z1 - EYE.z) * near); if (near > 0) closer(z1 - LEAF > 0 ? (z1 - LEAF) / (camera.position.z - LEAF) : 1); if (t > 3.05) { settle(); }
      } else if (state === "entering") {
        const t = clock - t0, k = t / 1.5; walk = 1; camera.position.set(0, EYE.y + .35 - .1 * k, EYE.z - 3.35 - 4.2 * k * k * (1.6 - .6 * k)); light(1 - smooth(.35, .95, k)); if (k >= 1) { state = "gone"; settle(); }
      } else if (!calm && state === "shut") { flick -= dt; if (flick < 0) { light(flick < -.16 ? 1 : .72 + .28 * Math.abs(Math.sin(flick * 60))); if (flick < -.16) flick = rnd(6, 14); } camera.position.x = Math.sin(clock * .23) * .025 * smooth(0, 4, clock); }
      crowd(dt); drift(dt); look(); renderer.render(scene, camera); place();
    } catch (e) { fail(e); }
  }
  const settle = () => { const f = done; done = null; if (f) f(); };
  let running = false; function run(on) { if (on === running) return; running = on; fine.rest(); last = performance.now(); renderer.setAnimationLoop(on ? tick : null); }
  function openUp() {
    if (state !== "shut") return Promise.resolve(); t0 = clock; for (const s of guests) { s.back = (s.x < 0 ? -1 : 1) * Math.PI * .93; s.to = { ...s.to, x: s.to.x + (s.to.x < 0 ? -1 : 1) * .95 }; s.leaving = false; s.g.hush(); }
    if (calm) { atSill(); return Promise.resolve(); } hiss(46); state = "opening"; return new Promise((ok) => { done = ok; });
  }
  /** People who are out: strangers again, because nobody goes out there without a mask. They flank the door, so there is a way between them. */
  const HATCH = SILL + 1.98; let near = 0, closer = () => {}, goalAt = { x: 0, y: 0, r: 100 };
  async function outside(list) {
    state = "out"; t0 = Infinity; near = 0; swing(0); light(0); const f = list.length ? await load() : null; if (!alive) return;
    list.forEach((p, i) => { const s = i % 2 ? 1 : -1, q = i >> 1, wide = box.w > box.h ? 1.5 : 1; const at = { r: 1, x: s * ((.80 + q * .5) * wide), y: q % 2 ? .9 : .45, z: q % 2 ? -1.2 : -.62 }; const g = make(f, p.no); guests.push({ id: p.id, no: p.no, g, x: at.x, y: at.y, z: at.z, yaw: -s * .5, back: -s * .5, walk: 0, hang: 1, step: rnd(0, 6), to: at }); });
    await compile();
  }
  function shutOut(at, onNear) { goalAt = at; closer = onNear; t0 = clock; run(true); return new Promise((ok) => { done = ok; }); }
  /** Straight to the open door, without the way there. */
  function atSill() { state = "sill"; walk = 1; swing(1); light(1); camera.position.set(0, EYE.y + .35, EYE.z - 3.35); for (const s of guests) drop(s.g); guests = []; for (const p of puffs) p.m.removeFromParent(); puffs.length = 0; look(); renderer.render(scene, camera); settle(); }
  function enter() { if (state !== "sill" || calm) return Promise.resolve(); for (const s of guests) drop(s.g); guests = []; state = "entering"; t0 = clock; run(true); return new Promise((ok) => { done = ok; }); }

  /* ---------- name tags: the buttons belong to the page (door.js), here they only get their place ---------- */
  const at = new V();
  function toScreen(p) { at.copy(p).project(camera); return { x: (at.x * .5 + .5) * box.w, y: (-at.y * .5 + .5) * box.h }; }
  /** Whoever stands still keeps their name still: a head that sways a little does not take it along. */
  function calmly(s, p) {
    const d = s.walk > .05 ? 0 : 13, a = s.tagAt && s.tagAt.W === box.w && s.tagAt.H === box.h ? s.tagAt : (s.tagAt = { ...p, W: box.w, H: box.h });
    a.x = clamp(a.x, p.x - d, p.x + d); a.y = clamp(a.y, p.y - d, p.y + d); return a;
  }
  let placed = 0;
  function place() {
    const L = document.querySelectorAll("[data-guest]"), taken = []; if (!L.length) return;
    const now = performance.now(), ease = 1 - Math.exp(-(now - placed) / 55); placed = now;
    const list = [...L].map((n) => ({ n, s: guests.find((o) => o.id === n.dataset.guest && !o.leaving) })).sort((a, b) => (a.s ? a.s.to.r : 9) - (b.s ? b.s.to.r : 9));
    for (const { n, s } of list) {
      if (!s || state !== "shut") { n.style.visibility = "hidden"; continue; }
      headOf(s); here.y += .235; const p = calmly(s, toScreen(here)), w = n.offsetWidth, h = n.offsetHeight, x = clamp(p.x - w / 2, 4, Math.max(4, box.w - w - 4)); const free = p.y - h, m = s.up < -1 ? 9 : 2; let y = free;      // whoever has made room stays there while heads sway a little
      for (let i = 0; i < 12; i++) { const o = taken.find((o) => x < o.x + o.w + m && o.x < x + w + m && y < o.y + o.h + 2 && o.y < y + h + 2); if (!o) break; y = o.y - h - 3; }
      const up = y - free; s.up = s.up === undefined || calm || Math.abs(up - s.up) < .5 ? up : s.up + (up - s.up) * ease; y = free + s.up;      // it moves out of the way, it does not jump
      taken.push({ x, y, w, h }); n.style.visibility = "visible"; n.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }
  /** The person at this point of the screen, front row first. */
  function pick(cx, cy) {
    let best = null, d = 1; for (const s of [...guests].sort((a, b) => a.to.r - b.to.r)) { if (s.leaving) continue; headOf(s); const a = toScreen(here), ax = a.x, ay = a.y; here.y -= .5; const b = toScreen(here), h = (b.y - ay) / 2, q = Math.hypot((cx - ax) / (h * .75), (cy - (ay + b.y) / 2) / (h * 1.35)); if (q < d - (best ? .25 : 0)) { d = q; best = s.id; } } return best;
  }
  let down = null; renderer.domElement.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; }, { signal: off.signal });
  renderer.domElement.addEventListener("pointerup", (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 10) onTap(pick(e.clientX, e.clientY)); down = null; }, { signal: off.signal });

  function fail(e) { if (!alive) return; console.warn("3D entrance stopped:", e && e.message); alive = false; run(false); settle(); onFail(e); }
  renderer.domElement.addEventListener("webglcontextlost", () => setTimeout(() => { if (alive && !document.hidden && renderer.getContext().isContextLost()) fail(new Error("graphics lost")); }, 4000), { signal: off.signal });
  el.append(renderer.domElement);
  return {
    voice, ready,
    sign, people, outside, shutOut, frame, greet, open: openUp, enter, run, pick, skip() { if (state === "opening") atSill(); else if (state === "out") settle(); },
    get state() { return state; }, get guests() { return guests.map((s) => ({ id: s.id, no: s.no, x: s.x, row: s.to.r, still: s.walk < .05 && Math.abs(s.to.x - s.x) < .02 })); },
    dispose() { alive = false; deaf(); run(false); settle(); off.abort(); ro.disconnect(); renderer.domElement.remove(); busy.then(() => { forget(); scene.traverse((o) => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } }); for (const t of [...pics, signTex, mist]) t.dispose(); scene.environment?.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); }); }
  };
}

// The bunker room: walls, lamps, table, seats, camera and people. The game (js/table3d.js) and the page guards.html both use this file, there is no second copy.
// Files are found next to this one, so it does not matter which page asks for them.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { Person } from "./person.js";
import { stranger } from "./stranger.js";
import { createRoom } from "./room.js";
import { armchair, lap } from "./seat.js";

const V = THREE.Vector3, D = Math.PI / 180, clamp = THREE.MathUtils.clamp;
export const TABLE_R = 1.2, TABLE_H = .76, EYE = 1.2, CAM_Z = TABLE_R + .48, SIT = -.374, SEAT = TABLE_R + .215, SEATS = 12, GAP = 360 / (SEATS + 1);
/** Where a chair stands. i: -1 is your own, 0 to n - 1, clockwise from the neighbour on your left. n: everybody except you. Up to seven sit opposite you, from eight they go all the way round. */
export function chair(i, n) {
  if (i < 0) return { full: n > 7, a: 0, r: 0, x: 0, z: SEAT };
  const full = n > 7, far = full ? SEAT + .115 : SEAT, k = Math.min(i, n - 1 - i), room = full ? ([7, 4, 2][k] ?? 0) * (i < n / 2 ? 1 : -1) : 0, a = full ? (i + 1) * 360 / (n + 1) + room : 180 + (i - (n - 1) / 2) * GAP * 1.12, r = a * D;
  return { full, a, r, x: -Math.sin(r) * far, z: Math.cos(r) * far };
}

const base = new URL("./", import.meta.url).href, gl = new GLTFLoader();
/** People are stored as gzipped .glb files (tools/slim.py). */
export const unpack = async (u) => { const r = await fetch(base + u).catch(() => fetch(base + u)); if (!r.ok) throw new Error(`${r.status} ${u}`); return gl.parseAsync(await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), ""); };
/** Phones get the textures at half size: nobody can see the difference there, and twelve people fit in memory. */
export const SMALL = Math.min(screen.width, screen.height) < 700, shrink = async (root) => { const all = new Set(); root.traverse((o) => { for (const m of [o.material].flat()) for (const k of ["map", "normalMap"]) if (m?.[k]) all.add(m[k]); }); for (const t of all) { const w = t.image.width, h = t.image.height; if (w <= 512) continue; const c = document.createElement("canvas"); c.width = w / 2; c.height = h / 2; c.getContext("2d").drawImage(t.image, 0, 0, w / 2, h / 2); t.image.close?.(); t.image = c; t.needsUpdate = true; await breath(); } };
/** Between two pieces of work the screen may be drawn. */
export const breath = () => new Promise((ok) => setTimeout(ok));
const FINE = { ratio: 2, shadow: 2048, lamps: 1, alive: 99 }; export const quality = () => globalThis.BUNKER_QUALITY || { now: FINE, frame() {}, rest() {}, on: () => () => {} };

/** Small corrections of the materials, the same wherever people are shown. */
const PAINT = { soft: 1.12, firm: 1.18 }; export const tune = (o) => { const m = o.material; if (o.name.startsWith("eyes")) { m.roughness = .07; m.envMapIntensity = 1.5; } if (m.name === "metal") { m.envMapIntensity = 2.2; m.metalness = .55; } for (const k in PAINT) if (m.name.startsWith(k)) m.color.setScalar(PAINT[k]); if (/^(skin|hands)/.test(m.name)) m.color.setRGB(.94, .99, 1.08); if (m.name.startsWith("jacket")) m.color.setScalar(.98); };

/** A soft cloud, painted once: it covers the moment when somebody changes, and comes out of the opening door. */
export function steam() {
  const c = document.createElement("canvas"), r = (a, b) => a + Math.random() * (b - a); c.width = c.height = 128; const x = c.getContext("2d");
  for (let i = 0; i < 46; i++) { const a = r(0, 7), d = Math.sqrt(Math.random()) * 34, s = r(12, 28), px = 64 + Math.cos(a) * d, py = 64 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, s), k = Math.round(r(150, 200)); g.addColorStop(0, `rgba(${k},${k + 8},${k + 20},.17)`); g.addColorStop(1, `rgba(${k},${k + 8},${k + 20},0)`); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** box: the element to draw in. calm: no camera swings. busy(on): somebody is being loaded. */
export async function createStage(box, { calm = false, busy: onBusy = () => {} } = {}) {
  const off = new AbortController();
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" }); renderer.setPixelRatio(Math.min(devicePixelRatio, quality().now.ratio)); renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; box.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, .05, 200); camera.position.set(0, EYE, CAM_Z); const HOME = camera.position.clone();

  const tl = new THREE.TextureLoader(), tex = async (u) => { const t = await tl.loadAsync(base + u); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t; };
  const glow = { light: { value: 1 }, red: { value: 0 }, tint: { value: new V(1, 1, 1) } };      // shared by everything that is painted behind the people
  let assets; try { assets = await Promise.all([createRoom(renderer, { base, tex, small: SMALL, home: HOME, light: glow }), ...["cast", "stranger"].map((n) => fetch(`${base}${n}.json`, { cache: "no-cache" }).then((r) => r.json()))]); } catch (e) { renderer.dispose(); renderer.domElement.remove(); throw e; }
  const [walls, JOBS, STRANGER] = assets, CAST = [...JOBS, STRANGER], byId = Object.fromEntries(CAST.map((c) => [c.id, c])); renderer.autoClear = false;

  // the same room seen from the door, for people who stand outside: one panorama round the window, with a sharper piece in the middle
  const round2 = new THREE.Mesh(new THREE.SphereGeometry(100, 96, 48), new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, hd: { value: null }, ...glow }, side: THREE.BackSide, depthWrite: false, depthTest: false,
    vertexShader: "varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader: `uniform sampler2D map, hd; uniform float light, red; uniform vec3 tint; varying vec3 d; void main(){ vec3 n = normalize(d); float yaw = atan(n.x, -n.z), pit = asin(clamp(n.y, -1., 1.));
      vec4 c = texture2D(map, vec2(.5 + yaw / 6.28318530718, .5 + pit / 3.14159265359)); vec2 p = vec2(yaw / ${(70 * D).toFixed(6)}, pit / ${(50 * D).toFixed(6)}) + .5; vec2 e = smoothstep(vec2(0.), vec2(.03), p) * smoothstep(vec2(0.), vec2(.03), 1. - p);
      c = mix(c, texture2D(hd, clamp(p, 0., 1.)), e.x * e.y); c.rgb = mix(c.rgb, vec3(1.9, .07, .05) * dot(c.rgb, vec3(.35, .5, .15)), red); gl_FragColor = vec4(c.rgb * light * tint, 1.);
  #include <colorspace_fragment>
    }` })); round2.position.copy(HOME); round2.renderOrder = -10; round2.frustumCulled = false; round2.visible = false; scene.add(round2);
  { const p = walls.env.clone(); p.mapping = THREE.EquirectangularReflectionMapping; p.needsUpdate = true; const g = new THREE.PMREMGenerator(renderer); scene.environment = g.fromEquirectangular(p).texture; scene.environmentIntensity = 1; g.dispose(); p.dispose(); }

  // lamps, where the rendered lamps hang
  const lamp = new THREE.SpotLight("#e2ecff", 17, 0, 62 * D, .5, 2); lamp.position.set(0, 2.2, 0); lamp.target.position.set(0, 0, -.35); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -.0022; lamp.shadow.normalBias = 0; lamp.shadow.radius = 5; lamp.shadow.camera.near = .3; lamp.shadow.camera.far = 5; scene.add(lamp, lamp.target);
  for (const x of [-2.8, 2.8]) { const l = new THREE.PointLight("#ff2418", 10, 0, 2); l.position.set(x, 2.4, -2.7); scene.add(l); }
  scene.add(new THREE.HemisphereLight("#a4c0f0", "#1c0c0e", .75));
  const fill = new THREE.PointLight("#dbe7ff", 1.6, 0, 2); fill.position.set(.5, 1.25, .75); scene.add(fill);      // light bounced off the table and papers

  const back = new THREE.PointLight("#b9cdf5", 0, 0, 2); back.position.set(.9, 2.15, 2.75); scene.add(back);      // on your own shoulders, only when you see yourself

  // table: invisible, but it hides what is under it and catches the shadows
  const top = new THREE.CircleGeometry(TABLE_R, 96); top.rotateX(-Math.PI / 2); const hide = new THREE.Mesh(top, new THREE.MeshBasicMaterial({ colorWrite: false })); hide.position.y = TABLE_H; hide.renderOrder = -5; const catcher = new THREE.Mesh(top, new THREE.ShadowMaterial({ opacity: .72, color: "#000000" })); catcher.position.y = TABLE_H + .0015; catcher.receiveShadow = true; catcher.renderOrder = -4; scene.add(hide, catcher);
  const radio = new THREE.Mesh(new THREE.BoxGeometry(.18, .112, .1), hide.material); radio.position.set(.03, TABLE_H + .07, .02); radio.rotation.y = -.22; radio.renderOrder = -5; scene.add(radio);      // the painted radio hides hands behind it

  // ---------------------------------------------------------------- people: loaded when first needed, then kept until release()
  const people = {}, files = {}; let busy = 0;
  /** id: a profession, or "stranger 1" to "stranger 12": all strangers share one file. */
  function person(id) {
    return people[id] ??= (async () => {
      if (!busy++) onBusy(true); try {
        const [kind, m] = id.split(/[ ~+]+/), n = id.includes(" ") && m, c = byId[kind], cfg = { ...c, tune, tableY: TABLE_H, tableR: TABLE_R }, file = await (files[kind] ??= unpack(`cast/${kind}.glbz?${c.v}`).catch((e) => { delete files[kind]; throw e; })); if (SMALL) await (file.small ??= shrink(file.scene)); const g = n ? stranger(file, cfg, +n) : new Person(file, cfg); if (!n) delete files[kind]; g.still = g.root.getObjectByName("still"); g.stillHome = g.still?.position.clone(); g.id = id; g.name = n ? `Number ${n}` : c.en; g.root.visible = false; scene.add(g.root); return g;
      } catch (e) { delete people[id]; throw e; } finally { if (!--busy) onBusy(false); }
    })();
  }
  /** Forget a person who is not needed any more, so a long evening does not fill the memory. */
  async function release(id) {
    const p = people[id]; if (!p || id.startsWith("stranger")) return; const g = await p; if (here.includes(g) || people[id] !== p) return; delete people[id]; g.root.removeFromParent(); preparing.then(() => wipe(g.root));
  }
  /* three.js breaks if something is freed while it is still being prepared: freeing waits for that */
  let preparing = Promise.resolve();
  const compile = (...a) => { const p = renderer.compileAsync(...a); preparing = Promise.all([preparing, p]).catch(() => {}); return p; };
  function wipe(root) { root.traverse((o) => { o.skeleton?.dispose(); if (o.userData.shared) return; o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { for (const k in m) if (m[k]?.isTexture) m[k].dispose(); m.dispose(); } }); }

  let here = [];
  /* Whoever is outside the picture is not drawn. The ball round a person is set by hand: three.js would have to count it from every single point. */
  const ball = new THREE.Sphere(), view = new THREE.Frustum(), both = new THREE.Matrix4();
  const round1 = (g, s) => s.set(tmp2.set(g.root.position.x, g.root.position.y + 1.42, g.root.position.z), 1.05), tmp2 = new V();
  function bounds(g) { g.root.updateMatrixWorld(true); g.root.traverse((o) => { if (!o.isMesh) return; o.boundingSphere = round1(g, new THREE.Sphere()).applyMatrix4(both.copy(o.matrixWorld).invert()); o.frustumCulled = true; }); }

  /* A new person is sent to the graphics card piece by piece, one piece per picture: drawn alone into one pixel, and the real picture is painted over it at once. */
  const WAITS = 5, ALONE = 6, spare = new THREE.PerspectiveCamera(40, 1, .05, 200), sent = new WeakSet(); spare.layers.set(ALONE); let queue = [], running = false;
  function send(o) {
    for (const l of scene.children) if (l.isLight) l.layers.enable(ALONE); const m = renderer.shadowMap, auto = m.autoUpdate, need = m.needsUpdate, cull = o.frustumCulled; o.layers.set(ALONE); o.frustumCulled = false; m.autoUpdate = m.needsUpdate = false;
    spare.position.copy(camera.position); renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); renderer.render(scene, spare); renderer.setScissorTest(false); renderer.setScissor(0, 0, W, H);
    o.layers.set(WAITS); o.frustumCulled = cull; m.autoUpdate = auto; m.needsUpdate = need; sent.add(o.geometry);
  }
  const inTurn = (o) => running ? new Promise((ok) => queue.push([o, ok])) : (send(o), breath());
  /** Put somebody on chair i of n. */
  function place(g, i, n) {
    const { full, a, r, x, z } = chair(i, n), size = g.cfg.scale * (full ? .92 : 1);
    g.slot = { i, n }; g.angle = a; g.root.position.set(x, TABLE_H - (TABLE_H - SIT) * size, z); g.root.rotation.y = Math.PI - r; g.root.scale.setScalar(size); g.close = n > 2 ? .42 : 0;      // small people sit higher, so everyone's hands rest on the table; a full table sits back a little, elbows in
    if (g.still) g.still.position.copy(g.stillHome).add(n > 2 ? new V(full && i === n - 1 ? -.37 : -.27, 0, full ? .35 : .275) : new V());      // their things stand beside them, or in front of them when there are neighbours; the last seat has a painted mug to avoid
    bounds(g);
  }
  /** Seat these people round the table. One sits opposite you, a full table leaves only your own chair free, with some room for your elbows, so a raised arm beside you does not hide the others. */
  /** Seen from behind you everybody has a lap, and you have a chair. */
  let laps = false; const mine = armchair(); mine.position.set(0, 0, SEAT); mine.visible = false; scene.add(mine);
  function legsOf(g) { if (laps && !g.lap) { g.lap = lap(g); } if (g.lap) g.lap.visible = laps; }
  function seat(list) { for (const g of here) g.root.visible = false; here = list; list.forEach((g, i) => { place(g, i, list.length); g.root.visible = true; g.eyes = "you"; }); }
  /** Send a person to the graphics card before anybody sees them, so they can appear within one picture. */
  async function ready(p) {
    if (here.includes(p)) return; const all = []; p.root.traverse((o) => { if (o.isMesh) { o.layers.set(WAITS); all.push(o); } }); p.root.visible = true;
    try { await sendAll(p, all); } finally { all.forEach((o) => o.layers.set(0)); if (!here.includes(p)) p.root.visible = false; }
  }
  async function sendAll(p, all) {
    await compile(p.root, camera, scene); const maps = new Set(); p.root.traverse((m) => { for (const k of ["map", "normalMap"]) if (m.material?.[k]) maps.add(m.material[k]); }); for (const t of maps) { renderer.initTexture(t); await breath(); }
    for (const o of all) if (!sent.has(o.geometry) && !gone) await inTurn(o);
  }
  /** One person on this chair, looking the same way as whoever sat there before. */
  function sit(p, i, n, was) {
    place(p, i, n); if (was) { p.eyes = was.eyes; p.look.copy(was.look); for (const k of ["hy", "hp", "hr", "by"]) p[k] = was[k]; } else p.eyes ??= "you"; p.root.visible = true; legsOf(p); if (!here.includes(p)) here = [...here, p]; return p;
  }
  function leave(g) { g.hush(); g.root.visible = false; here = here.filter((o) => o !== g); for (const o of here) if (o.eyes === g) o.eyes = "you"; }
  /** Somebody takes off the mask: the person of this profession sits in the same chair, looking the same way. */
  async function swap(g, id) {
    const p = await person(id); if (!here.includes(g)) return null; await ready(p); const at = here.indexOf(g); if (at < 0) return null;
    sit(p, g.slot.i, g.slot.n, g); here = here.filter((o) => o !== p).with(at, p); for (const o of here) if (o.eyes === g) o.eyes = p; g.hush(); g.root.visible = false; return p;
  }

  // ---------------------------------------------------------------- camera: fixed in your seat, it only turns and zooms
  let W = 1, H = 1, oy = 0, op = 0, still = calm; const tmp = new V(), now = { y: 0, p: 0, f: 40, sx: 0, sy: 0 }, speed = { y: 0, p: 0, f: 0, sx: 0, sy: 0 };
  /** What the camera should show, set by the page: { at, hw, hh } = a point, and half the width and height in metres that must fit around it. */
  const S = { shot: () => ({ at: new V(0, 1.06, -1), hw: 2, hh: .58 }), inset: { top: 0, right: 0, bottom: 0, left: 0 }, you: null, maxFov: 78, tick: null, after: null, other: null, tap: null, onLost: null, drag: null };
  /* Third person: the camera hangs behind your shoulder and goes round you when you look round. */
  const PIVOT = new V(0, 1.22, SEAT - .05), REACH = 1.95, RISE = .40, SIDE = .30, from = new V(); let third = false, away = 0;
  /** Where the camera stands when it looks this way. up: how far the player has looked up or down by hand. */
  function behind(out, y, up) { const e = clamp(RISE - up * .9, .04, 1.15), c = Math.cos(e) * REACH; return out.set(PIVOT.x + Math.sin(y) * c + Math.cos(y) * SIDE, PIVOT.y + Math.sin(e) * REACH, PIVOT.z + Math.cos(y) * c - Math.sin(y) * SIDE); }
  function aim() {
    const { at, hw, hh } = S.shot(); if (third && !round2.visible) behind(from, Math.atan2(PIVOT.x - at.x, PIVOT.z - at.z), 0); else from.copy(HOME); const d = tmp.copy(at).sub(from), L = Math.hypot(d.x, d.z), i = S.inset, fw = Math.max(W * .3, W - i.left - i.right), fh = Math.max(H * .3, H - i.top - i.bottom), v = Math.max(hh * H / fh, hw * H / fw) / L;
    return { y: Math.atan2(-d.x, -d.z), p: Math.atan2(d.y, L), f: Math.min(S.maxFov, 2 * Math.atan(v) / D), sx: (i.left - i.right) / 2, sy: (i.top - i.bottom) / 2 };      // sx, sy: the middle of the part of the screen that is not covered by panels
  }
  /* Your head: it turns on a neck, leans a little after the mouse and breathes. So near things pass in front of far ones, as in a real room. */
  const NECK = .17, lean = { x: 0, y: 0, tx: 0, ty: 0 }; let breathe = 0;
  function head(dt) {
    const to = third && !round2.visible ? 1 : 0; away = still || round2.visible ? to : away + (to - away) * (1 - Math.exp(-dt * 5.5)); if (Math.abs(to - away) < .001) away = to; mine.visible = away > .12; if (S.you) S.you.root.visible = away > .12;
    if (still || round2.visible) { if (to) behind(camera.position, now.y + oy, op); else camera.position.copy(HOME); return; }
    const y = now.y + oy, p = now.p + op, e = 1 - Math.exp(-dt * 3); lean.x += (lean.tx - lean.x) * e; lean.y += (lean.ty - lean.y) * e; breathe += dt;
    const side = lean.x * .055 + .007 * Math.sin(breathe * .43), c = Math.cos(y), s = Math.sin(y);
    camera.position.set(HOME.x - s * NECK + c * side, HOME.y + Math.sin(p) * NECK * .5 - lean.y * .03 + .004 * Math.sin(breathe * .9), HOME.z + (1 - c) * NECK * .4 - s * side);
    if (away) { behind(from, y, op); from.x += c * side; from.z -= s * side; from.y += .006 * Math.sin(breathe * .7); camera.position.lerp(from, away); }
  }
  /** on: the table is seen from behind you, with yourself at it. */
  function person3(on) { if (third === !!on) return; third = laps = !!on; const l = lights.find(([o]) => o === back); l[1] = on ? 7 : 0; back.intensity = l[1] * level; recenter(); for (const g of here) legsOf(g); if (still) snap(); }
  const fling = { x: 0, y: 0 };      // a swipe rolls on for a moment
  const round = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  function snap() { Object.assign(now, aim()); for (const k in speed) speed[k] = 0; oy = op = 0; }
  /** Where the player looked by hand becomes the start of the next camera move. */
  function recenter() { now.y = round(now.y + oy); now.p += op; oy = op = fling.x = fling.y = 0; }
  function look(dy, dp) { oy += dy; op = third ? clamp(op + dp, -.85, .42) : clamp(op + dp, -.6 - now.p, .7 - now.p); }
  function move(dt) {
    if (Math.abs(fling.x) + Math.abs(fling.y) > .01) { if (!box.matches(":active")) look(fling.x * dt, fling.y * dt); const e = Math.exp(-dt * 4.5); fling.x *= e; fling.y *= e; }
    const g = aim(); if (still) { Object.assign(now, g); return; }
    for (const k in now) { const w = 2 / (k === "sx" || k === "sy" ? .22 : .42), x = w * dt, e = 1 / (1 + x + .48 * x * x + .235 * x * x * x), d = k === "y" ? -round(g.y - now.y) : now[k] - g[k], goal = now[k] - d, t = (speed[k] + w * d) * dt; speed[k] = (speed[k] - w * t) * e; now[k] = goal + (d + t) * e; }      // starts and stops softly
  }
  function size() { W = box.clientWidth; H = box.clientHeight; if (!W || !H) return; renderer.setSize(W, H, false); camera.aspect = W / H; snap(); }
  const ro = new ResizeObserver(size); ro.observe(box);
  {
    let on = null, x = 0, y = 0, far = 0, at = 0; const L = { signal: off.signal };      // drag to look around, a tap is reported
    box.addEventListener("pointerdown", (e) => { if (on !== null) return; on = e.pointerId; far = 0; fling.x = fling.y = 0; x = e.clientX; y = e.clientY; box.setPointerCapture(e.pointerId); }, L);
    box.addEventListener("pointermove", (e) => { if (e.pointerId !== on) return; const k = now.f * D / H * 1.7, ms = Math.max(8, e.timeStamp - at); at = e.timeStamp; far += Math.abs(e.clientX - x) + Math.abs(e.clientY - y); if (far > 8) { const dx = (e.clientX - x) * k, dy = (e.clientY - y) * k; look(dx, dy); if (!still) { fling.x += (dx / ms * 1000 - fling.x) * .4; fling.y += (dy / ms * 1000 - fling.y) * .4; } S.drag?.(); } x = e.clientX; y = e.clientY; }, L);
    addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { lean.tx = e.clientX / innerWidth * 2 - 1; lean.ty = e.clientY / innerHeight * 2 - 1; } }, { signal: off.signal, passive: true });
    for (const n of ["pointerup", "pointercancel"]) box.addEventListener(n, (e) => { if (e.pointerId !== on) return; on = null; if (e.timeStamp - at > 60) fling.x = fling.y = 0; if (n === "pointerup" && far <= 8) S.tap?.(e); }, L);
  }
  renderer.domElement.addEventListener("webglcontextlost", () => S.onLost?.(), { signal: off.signal });
  /** A point of the room on the screen, in pixels of the box. */
  function toScreen(p) { tmp.copy(p).project(camera); return { x: (tmp.x * .5 + .5) * W, y: (-tmp.y * .5 + .5) * H, front: tmp.z < 1 }; }

  const you = camera.position.clone().add(new V(0, -.02, 0));
  const lights = []; scene.traverse((o) => { if (o.isLight) lights.push([o, o.intensity, o.color.clone()]); }); const envFull = scene.environmentIntensity; let level = 1;
  /** 1 = the lamps burn, 0 = dark. */
  function light(k) { if (k === level) return; level = k; for (const [l, full] of lights) l.intensity = full * k; scene.environmentIntensity = envFull * k; glow.light.value = k; }
  /** Colours all light: 1, 1, 1 is normal. */
  function tint(r, g, b) { glow.tint.value.set(r, g, b); for (const [l, , c] of lights) l.color.setRGB(c.r * r, c.g * g, c.b * b); }
  /** The same table and chairs with the walls turned half round: the room as it looks from the door, for people who stand outside. */
  let doorSide = null, wantDoor = false;
  async function side(door) {
    if (door === wantDoor) return; wantDoor = door;
    if (door && !doorSide) { const got = await Promise.all([tex("../room/back-pano.webp"), tex("../room/back-patch.webp")]); if (gone || doorSide) { got.forEach((t) => t.dispose()); if (gone) return; } else doorSide = got; }
    const u = round2.material.uniforms; round2.visible = !!(wantDoor && doorSide); [u.map.value, u.hd.value] = round2.visible ? doorSide : [null, null]; if (!wantDoor && doorSide) { doorSide.forEach((t) => t.dispose()); doorSide = null; }
  }
  let gone = false;
  function target(g) { const e = g.eyes; if (e?.headPos) return e.headPos(tmp).clone(); const s = Math.sin(g.root.rotation.y), c = Math.cos(g.root.rotation.y); if (e === "table") return g.root.position.clone().add(new V(s * .9, .78 - g.root.position.y, c * .9)); if (e === "away") return g.root.position.clone().add(new V(s * 1.6 + c * 1.3, 1.95 - g.root.position.y, c * 1.6 - s * 1.3)); return you; }
  let last = performance.now(), count = 0;
  /** How fine everything is drawn (js/quality.js). Changed between two pictures, so nothing flickers. */
  const fine = quality(), grade = (q) => { renderer.setPixelRatio(Math.min(devicePixelRatio, q.ratio)); if (lamp.shadow.mapSize.x !== q.shadow) { lamp.shadow.mapSize.set(q.shadow, q.shadow); lamp.shadow.map?.dispose(); lamp.shadow.map = null; } renderer.shadowMap.autoUpdate = q.lamps === 1; renderer.shadowMap.needsUpdate = true; }, deaf = fine.on(grade); grade(fine.now);
  const moves = (g) => !!g.speech || g.mic > .02 || g.cur !== g.act.idle;
  /** Everybody lives. Whoever is outside the picture, and on a slow phone whoever only sits there, is moved in every third picture. */
  function live(dt) {
    let left = fine.now.alive; if (left < here.length) left -= here.filter(moves).length;
    here.forEach((g, i) => { const main = view.intersectsSphere(round1(g, ball)) && (moves(g) || left-- > 0); g.owed = (g.owed || 0) + dt; if (main || (count + i) % 3 === 0) { g.update(g.owed, target(g)); g.owed = 0; } });
  }
  function frame(time, fixed) {
    if (fixed === undefined) { if (busy || queue.length) fine.rest(); fine.frame(time - last); } count++; if (fine.now.lamps > 1 && count % fine.now.lamps === 0) renderer.shadowMap.needsUpdate = true;
    const dt = fixed ?? Math.min(.05, Math.max(0, (time - last) / 1000)); last = time; if (S.other) { S.other(dt); return; } S.tick?.(dt, time); live(dt); move(dt);
    camera.fov = now.f; camera.rotation.set(now.p + op, now.y + oy, 0, "YXZ"); head(dt); camera.setViewOffset(W, H, -now.sx, -now.sy, W, H); camera.updateMatrixWorld(); view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); S.after?.(dt); if (queue.length) { const [o, ok] = queue.shift(); send(o); ok(); } renderer.clear(); if (!round2.visible) walls.draw(camera, dt, away > .5); renderer.render(scene, camera);
  }
  const run = (on) => { running = on; if (!on) flush(); fine.rest(); last = performance.now(); renderer.setAnimationLoop(on ? (t) => frame(t) : null); };
  const flush = () => { const all = queue; queue = []; all.forEach(([, ok]) => ok()); };
  function dispose() { gone = true; deaf(); run(false); walls.dispose(); doorSide?.forEach((t) => t.dispose()); off.abort(); ro.disconnect(); renderer.domElement.remove(); here = []; preparing.then(() => { wipe(scene); scene.environment?.dispose(); renderer.dispose(); if (!renderer.getContext().isContextLost()) renderer.forceContextLoss(); }); }
  size(); await Promise.all(walls.scenes.map((s) => compile(s, camera)));
  Object.defineProperties(S, { here: { get: () => here }, W: { get: () => W }, H: { get: () => H }, third: { get: () => third && !round2.visible } });
  return Object.assign(S, { renderer, scene, camera, room: glow, walls: walls.walls, aquarium: walls.water, lamp, fill, JOBS, CAST, byId, person, release, seat, place, sit, leave, ready, swap, snap, recenter, look, size, toScreen, light, tint, side, person3, tex, frame, run, dispose });
}

// What the open cards say about a person is what you see of them. No files of their own: everything is made from the people of the cast.
//   only the profession is open   the clothes of the job over the bunker suit: hood, gas mask and gloves stay on, a hat goes over the hood
//   only the biology is open      a face of that sex and age in the plain grey suit
//   both                          the person of the job, with grey hair when the years ask for it
//   dressUp(person, { face, job, age, suit })     may be called again whenever another card opens. suit: any stranger, its mask is lent while face is false
//   donor(list, sex, age, no)               whose face somebody gets while the job is still closed
import * as THREE from "three";

const V = THREE.Vector3, clamp = THREE.MathUtils.clamp;
// what stays on a masked head, by colour (hats, helmets, caps). Everything else on the head is hair, glasses or jewellery
const HATS = {
  archaeologist: [[.19, .10, .04], [.54, .06, .03]], baker: [[.82, .59, .32], [.50, .04, .03]], beekeeper: [[.66, .54, .27], [.70, .56, .26], [.86, .79, .62], [.03, .02, .02]], chef: [[.80, .77, .69]],
  civileng: [[.80, .77, .69], [.73, .72, .67], [.92, .89, .81]], dentist: [[.72, .69, .63], [.30, .48, .57]], electrician: [[.71, .36, .01], [.68, .37, .01], [.82, .42, .01]], farmer: [[.56, .35, .11]],
  guard: [[.22, .11, .04], [.59, .34, .04], [.01, .01, .01], [.70, .40, .05], [.58, .24, .04]], hunter: [[.11, .06, .03], [.12, .05, .02], [.58, .25, .05]], nurse: [[.74, .66, .57]],
  pilot: [[.11, .08, .06], [.65, .41, .06], [.77, .48, .08], [.01, .01, .01, 656]], plumber: [[.31, .03, .02]], police: [[.09, .05, .09], [.59, .37, .06], [.70, .44, .07, 120], [.58, .26, .05], [.01, .01, .01, 656]],
  soldier: [[.13, .01, .02], [.58, .25, .05]], surgeon: [[.02, .16, .14], [.02, .13, .11]], tamada: [[.89, .85, .75], [.01, .01, .01]], taxi: [[.16, .12, .07], [.10, .07, .05], [.17, .12, .08]]
};
const GREY = [.36, .345, .325], SUIT = "rgb(112,118,130)";

/** Pieces of a mesh that hang together: { of: piece of every point, list: [{ n, colour, head }] }, head: how much of it moves with the head. */
function pieces(mesh) {
  const g = mesh.geometry; if (g.userData.pieces) return g.userData.pieces;
  const p = g.attributes.position, c = g.attributes.color, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = p.count, up = new Int32Array(n).map((_, i) => i), root = (a) => { while (up[a] !== a) a = up[a] = up[up[a]]; return a; }, seen = new Map(), hi = mesh.skeleton.bones.findIndex((b) => b.name === "head");
  for (let i = 0; i < n; i++) { const k = p.getX(i) + "," + p.getY(i) + "," + p.getZ(i), o = seen.get(k); if (o === undefined) seen.set(k, i); else up[root(i)] = root(o); }
  const x = g.index; for (let i = 0; i < x.count; i += 3) { const a = root(x.getX(i)); up[root(x.getX(i + 1))] = a; up[root(x.getX(i + 2))] = a; }
  const at = new Map(), of = new Int32Array(n), list = [];
  for (let i = 0; i < n; i++) {
    const r = root(i); let k = at.get(r); if (k === undefined) { at.set(r, k = list.length); list.push({ n: 0, colour: [0, 0, 0], head: 0 }); } of[i] = k; const o = list[k]; o.n++;
    if (c) { o.colour[0] += c.getX(i); o.colour[1] += c.getY(i); o.colour[2] += c.getZ(i); } for (let q = 0; q < 4; q++) if (si.getComponent(i, q) === hi) o.head += sw.getComponent(i, q);
  }
  for (const o of list) { o.colour = o.colour.map((v) => v / o.n); o.head /= o.n; }
  return g.userData.pieces = { of, list };
}
/** Draws only the pieces that keep() wants. */
function only(mesh, keep) {
  const g = mesh.geometry, x = g.userData.whole ??= g.index, { of, list } = pieces(mesh), ok = list.map(keep); if (ok.every(Boolean)) { g.setIndex(x); mesh.visible = true; return; }
  const out = []; for (let i = 0; i < x.count; i += 3) if (ok[of[x.getX(i)]]) out.push(x.getX(i), x.getX(i + 1), x.getX(i + 2)); mesh.visible = out.length > 0; g.setIndex(out);
}

// what everybody wore before a card was open, and keeps on while the face is a secret
const SUIT_PARTS = /^(eyes|mask|hood|hands)/, OVER = { tamada: 1.17, surgeon: 1.12 }, WIDER = 1.09;      // a flat cap lies closer to the head than a hat
/** The hood, the gas mask, the glasses and the gloves of the bunker suit on the joints of g. Both skeletons are the same, so they move with g; the pictures and shapes stay those of the one shared file. */
function mask(g, suit) {
  const bones = {}, own = g.parts.find((p) => p.name === "jacket").o, out = []; g.model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  // the glasses sit in the mask, not in the eyes of the person behind it
  let sk = null; suit.model.traverse((o) => { sk ??= o.skeleton; }); const at = (n) => sk.boneInverses[sk.bones.findIndex((b) => b.name === n)];
  for (const n of ["eyeL", "eyeR"]) { const b = new THREE.Bone(); at("head").clone().multiply(at(n).clone().invert()).decompose(b.position, b.quaternion, b.scale); bones.head.add(b); bones[n] = b; }
  suit.model.traverse((o) => {
    if (!o.isSkinnedMesh || !(SUIT_PARTS.test(o.name) || SUIT_PARTS.test(o.parent.name))) return;
    const m = new THREE.SkinnedMesh(o.geometry, o.material); m.bind(new THREE.Skeleton(o.skeleton.bones.map((b) => bones[b.name]), o.skeleton.boneInverses), o.bindMatrix); m.name = "masked"; m.userData.shared = true;
    m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.layers.mask = own.layers.mask; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; out.push(m);
  });
  for (const m of out) own.parent.add(m); return out;
}
/** A hat was made for a bare head. Over the hood it is a little wider and sits a little higher. */
function roomy(mesh, on, isHat, bones, k) {
  const g = mesh.geometry, { of, list } = pieces(mesh), ok = list.map((q) => q.head >= .5 && isHat(q)); if (!ok.some(Boolean)) return; if (!on) { if (g.userData.place) g.setAttribute("position", g.userData.place); return; }
  const old = g.userData.place ??= g.attributes.position, p = g.userData.wide ??= new THREE.BufferAttribute(new Float32Array(old.count * 3), 3), sk = mesh.skeleton, inv = new THREE.Matrix4().copy(mesh.bindMatrix).invert(), c = new V().setFromMatrixPosition(new THREE.Matrix4().copy(sk.boneInverses[sk.bones.indexOf(bones.head)]).invert()).applyMatrix4(inv), q = new V();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(old, i); if (ok[of[i]]) q.sub(c).multiplyScalar(k).add(c); p.setXYZ(i, q.x, q.y, q.z); } g.setAttribute("position", p);
}

/** Everything a plain suit is made of: the folds of the cloth stay, its colour goes. */
function plain(jacket) {
  const m = jacket.material.clone(), i = m.map?.image; if (i) { const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d"); x.filter = "grayscale(1) contrast(.55) brightness(.72)"; x.drawImage(i, 0, 0); x.filter = "none"; x.globalCompositeOperation = "multiply"; x.fillStyle = SUIT; x.fillRect(0, 0, c.width, c.height); const t = m.map.clone(); t.image = c; t.needsUpdate = true; m.map = t; } m.color.set("#ffffff"); return m;
}
/** The surgeon's shirt has a piece of bare neck painted on it. While the mask is on, the dark suit is under it. */
const BARE = ["surgeon"];
function covered(jacket) {
  const m = jacket.material.clone(), i = m.map?.image; if (!i) return m; const c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
  for (let q = 0; q < a.length; q += 4) { const k = clamp((a[q] - a[q + 2] - 6) / 26, 0, 1) * (a[q] > a[q + 1] ? 1 : 0); if (k) { const l = (a[q] + a[q + 1] + a[q + 2]) / 3 * .26; a[q] += (l - a[q]) * k; a[q + 1] += (l * 1.03 - a[q + 1]) * k; a[q + 2] += (l * 1.12 - a[q + 2]) * k; } }
  x.putImageData(d, 0, 0); const t = m.map.clone(); t.image = c; t.needsUpdate = true; m.map = t; return m;
}
function grey(mesh, k, hair) {
  const a = mesh.geometry.attributes.color; if (!a) return; const old = mesh.geometry.userData.colour ??= a.clone(), { of, list } = pieces(mesh); for (let i = 0; i < a.count; i++) { const w = hair(list[of[i]]) ? k : 0; a.setXYZ(i, ...GREY.map((g, q) => { const v = old.getComponent(i, q); return v + (Math.max(v, g) - v) * w; })); } a.needsUpdate = true;
}

const hat = (id, o) => (HATS[id] || []).some(([r, g, b, n]) => (!n || n === o.n) && Math.hypot(o.colour[0] - r, o.colour[1] - g, o.colour[2] - b) < (r < .05 ? .011 : .035));
/** g: a person of the cast. face: may the face be seen, or else suit: the stranger whose mask covers it; job: may the clothes be seen; age: from the biology card, or undefined. */
export function dressUp(g, { face = true, job = true, age, suit } = {}) {
  if (!face && !suit && !g.masked) face = true; const key = [face, job, age].join("/"); if (g.dressed === key) return g; g.dressed = key; const kind = g.cfg.id, all = g.parts ??= (() => { const l = []; g.model.traverse((o) => { if (o.isMesh) l.push({ o, name: o.geometry.morphAttributes.position && /^skin/.test(o.material.name) ? "face" : /^(eyes|facehair|hands|jacket|wear)/.exec(o.name)?.[1] || /^(eyes|facehair|hands|jacket|wear)/.exec(o.parent.name)?.[1] || (/^skin/.test(o.material.name) ? "face" : "still") }); }); return l; })();
  if (!face) g.masked ??= mask(g, suit); if (g.masked) for (const m of g.masked) m.visible = !face; g.cfg.stranger = !face;      // behind the mask only head and shoulders can speak
  for (const { o, name } of all) {
    if (name === "face" || name === "eyes" || name === "facehair" || name === "hands") o.visible = face;
    else if (name === "wear") {
      roomy(o, !face, (q) => hat(kind, q), g.bones, OVER[kind] || WIDER); only(o, (q) => q.head < .5 ? job : hat(kind, q) ? job : face);
      if (age !== undefined) grey(o, clamp((age - 44) / 26, 0, .85), (q) => q.head >= .5 && !hat(kind, q) && o.material.name.startsWith("soft"));
    } else if (name === "jacket") { if (g.own_) o.material = g.own_; if (!job) { g.own_ ??= o.material; o.material = g.suit_ ??= plain(o); } else if (!face && BARE.includes(kind)) { g.own_ ??= o.material; o.material = g.over_ ??= covered(o); } else if (g.own_) o.material = g.own_; } else if (name === "still") o.visible = job;
  }
  if (g.still) g.still.visible = job; return g;
}

/** Whose face: the right sex, an age it can pass for, and not one that already sits at the table. Only what everybody may know decides. */
export function donor(people, sex, age, no, taken = []) {
  const far = (p) => Math.max(p.age[0] - age, age - p.age[1], 0), all = Object.keys(people).filter((k) => !people[k].as && people[k].sex === sex && !taken.includes(k)).sort((a, b) => far(people[a]) - far(people[b])), best = all.filter((k) => far(people[k]) <= far(people[all[0]])); return best[no % best.length];
}

/** A card has changed hands and the figure of the job is of the other sex, or far too young: the clothes and the things of job go onto person. Their joints have the same names, so the clothes follow. */
export function borrow(person, job) {
  dressUp(person, { job: false, age: person.age }); dressUp(job, {}); const bones = {}; person.model.traverse((o) => { if (o.isBone) bones[o.name] = o; }); const own = person.parts.find((p) => p.name === "jacket").o;
  for (const { o, name } of job.parts) {
    if (name !== "jacket" && name !== "wear") continue; const list = o.skeleton.bones.map((b) => bones[b.name]); if (list.some((b) => !b)) continue; if (name === "wear") only(o, (q) => q.head < .5);
    const m = new THREE.SkinnedMesh(o.geometry, o.material); m.bind(new THREE.Skeleton(list, o.skeleton.boneInverses), o.bindMatrix); m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.visible = o.visible; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; own.parent.add(m); o.removeFromParent();
  }
  own.visible = false; return person;
}

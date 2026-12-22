/*
 * BUNKER — the aquarium in the left wall, alive: fish that swim where they like, plants in the current, bubbles, light through the water.
 * Used by assets/chars3d/room.js. The tank reaches back into the wall; the glass is a window: only what is seen through it is painted.
 *   const water = aquarium({ light, time, small })
 *   water.tick(camera, dt)   moves everything; false when the tank is out of the picture (then nothing has to be painted)
 */
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// the window in metres: the same tank as in assets/src/build_look.py. The silver frame stands out: 6 cm at the sides, 11 above and below
const GLASS = -4.28, ZC = -2, YC = 1.55, HL = 1.1425, HH = .47, DEEP = 1.05, FLOOR = YC - HH - .01;
const rnd = (a, b) => a + Math.random() * (b - a), V = THREE.Vector3;

const HEAD = `uniform float light, red, time; uniform vec3 tint; varying vec3 w;
  vec2 through(float x){ float t = (x - cameraPosition.x) / (w.x - cameraPosition.x); return (cameraPosition + t * (w - cameraPosition)).zy - vec2(${ZC.toFixed(3)}, ${YC.toFixed(3)}); }
  float pane(){ vec2 a = vec2(${HL}, ${HH}) - max(abs(through(${GLASS})), vec2(abs(through(-4.225)).x, abs(through(-4.175)).y)); return min(a.x, a.y); }
  float ripple(vec2 p){ vec2 q = p; float s = 0.; for (int i = 0; i < 3; i++) { float t = time * (.6 + .2 * float(i)); q = p + vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x)); s += 1. / length(vec2(sin(q.x + t), cos(q.y + t)) * 6. + .35); } return s / 3.; }
  vec3 deep(float y){ float h = clamp((y - ${FLOOR.toFixed(3)}) / ${(HH * 2).toFixed(3)}, 0., 1.); return mix(vec3(.006, .022, .062), vec3(.055, .20, .46), h * h); }
  vec3 wet(vec3 c){ float far = max(0., ${GLASS} - w.x) / ${DEEP}; return mix(c, deep(w.y), 1. - exp(-far * far * 1.5 - far * .25)); }
  void done(vec3 c, float a){ c = mix(c, vec3(1.9, .07, .05) * dot(c, vec3(.35, .5, .15)), red); gl_FragColor = vec4(c * light * tint, a); }`;
const END = "\n#include <colorspace_fragment>\n}";
const PLAIN = "varying vec3 w; varying vec3 n; varying vec2 u; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; n = normalize(mat3(modelMatrix) * normal); u = uv; gl_Position = projectionMatrix * viewMatrix * p; }";

/** A fish, one unit long, nose at +x. part: 0 the body, 1 a fin, 2 the eye. bend: how much the tail beat moves this point. */
function fishShape(tall, tail) {
  const pos = [], nor = [], part = [], ray = [], idx = [], N = 16, R = 12;
  const add = (x, y, z, nx, ny, nz, p, r) => { pos.push(x, y, z); nor.push(nx, ny, nz); part.push(p); ray.push(r); return pos.length / 3 - 1; };
  const h = (s) => tall * Math.pow(Math.sin(Math.PI * Math.pow(s, .62)), .8) * (1 - .1 * s) + .035 * s, x = (s) => .5 - s * .82;                // s: 0 the nose, 1 the root of the tail
  for (let i = 0; i <= N; i++) for (let j = 0; j <= R; j++) { const s = Math.max(.004, i / N), a = j / R * Math.PI * 2, H = h(s), c = Math.cos(a), q = Math.sin(a), n = new V(.25 * (1 - 2 * s), c, q * 2.1).normalize(); add(x(s), H * c + .012 * Math.sin(s * 3), H * .42 * q, n.x, n.y, n.z, 0, c); }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * (R + 1) + j, b = a + R + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  /** A sheet between two lines: from the body outwards. */
  const fin = (from, to, n = 9, m = 4) => { const a = pos.length / 3; for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const p = from(i / n), q = to(i / n), t = j / m; add(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, (p[2] || 0) + ((q[2] || 0) - (p[2] || 0)) * t, 0, .35, 1, 1 + t * .9, i / n * 11); } for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = a + i * (m + 1) + j, l = k + m + 1; idx.push(k, l, k + 1, k + 1, l, l + 1); } };
  fin((t) => [-.30, (t - .5) * .07], (t) => { const e = (t - .5) * 2; return [-.42 - tail * (.55 + .45 * Math.pow(Math.abs(e), 1.4)), e * tail * .78 - .02]; }, 14, 6);
  fin((t) => [.22 - t * .42, h(.34 + t * .5) * .92], (t) => [.12 - t * .52, h(.34 + t * .5) + tall * (.62 * Math.sin(Math.PI * Math.min(1, .25 + t * .7)) + .06)], 12);
  fin((t) => [-.02 - t * .22, -h(.63 + t * .27) * .9], (t) => [-.10 - t * .30, -h(.63 + t * .27) - tall * .52 * Math.sin(Math.PI * (.2 + t * .7))], 9);
  for (const k of [-1, 1]) { fin((t) => [.20 - t * .03, -.03 - t * .05, k * tall * .34], (t) => [.03 - t * .03, -.06 - t * .15, k * (tall * .42 + .10)], 5, 3); fin((t) => [.13 - t * .05, -h(.45) * .88, k * .02], (t) => [.03 - t * .06, -h(.45) - tall * .38, k * .05], 4, 3); }
  for (const k of [-1, 1]) { const g = new THREE.SphereGeometry(.026, 8, 6), a = pos.length / 3, q = g.attributes.position, m = g.attributes.normal; for (let i = 0; i < q.count; i++) add(q.getX(i) + .365, q.getY(i) + .022, q.getZ(i) + k * h(.165) * .34, m.getX(i), m.getY(i), m.getZ(i), 2.5, 0); for (const i of g.index.array) idx.push(i + a); }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("part", new THREE.Float32BufferAttribute(part, 1)); g.setAttribute("ray", new THREE.Float32BufferAttribute(ray, 1)); g.setIndex(idx); return g;
}

export function aquarium({ light, time, small }) {
  const scene = new THREE.Scene(), uniforms = { ...light, time }, mat = (vertexShader, body, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: HEAD + body + END, side: THREE.DoubleSide, ...o });
  const put = (g, m, order = 0) => { const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = order; scene.add(q); return q; };

  // the water itself: the back, the sand, the surface seen from below, beams of moonlight
  const box = new THREE.BoxGeometry(DEEP, HH * 2 + .02, HL * 2 + .02); box.translate(GLASS - DEEP / 2, YC, ZC);
  put(box, mat(PLAIN, `varying vec3 n; varying vec2 u; void main(){ float p = pane(), a = clamp(p / fwidth(p) + .5, 0., 1.); if (a <= 0.) discard; vec3 c = deep(w.y);
    if (n.y > .5) { float r = ripple(w.zx * 9.); c = mix(vec3(.10, .30, .62), vec3(.75, .92, 1.), clamp(r * 1.7 - .25, 0., 1.)); }
    else if (n.y < -.5) { float g = fract(sin(dot(floor(w.zx * 160.), vec2(12.9, 78.2))) * 43758.5); c = vec3(.055, .075, .105) * (.75 + .5 * g) + vec3(.20, .42, .66) * pow(ripple(w.zx * 7.), 1.6) * .8; c = wet(c); }
    else { float s = w.z + (w.y - 2.) * .28, b = pow(.5 + .5 * sin(s * 7. + sin(time * .21 + s * 3.) * 1.4), 3.) * (.6 + .4 * sin(s * 23. - time * .5)); float h = clamp((w.y - ${FLOOR.toFixed(3)}) / ${(HH * 2).toFixed(3)}, 0., 1.); c += vec3(.16, .36, .58) * b * h; c *= abs(n.z) > .5 ? .72 : 1.; }
    done(c, a);`, { side: THREE.BackSide, transparent: true, depthWrite: false }), -5);

  // black marble rocks and red coral
  const LIT = `varying vec3 n; varying vec2 u; uniform vec3 color; void main(){ if (pane() < 0.) discard; vec3 m = normalize(n); float top = clamp(m.y * .6 + .4, 0., 1.), rim = pow(1. - abs(dot(m, normalize(cameraPosition - w))), 3.);`;
  const stuff = (color, extra = "") => { const m = mat(PLAIN, LIT + `vec3 c = color * (.10 + 1.5 * top * top) * vec3(.80, .92, 1.1); ${extra} c += vec3(.12, .26, .45) * rim * .5 + color * vec3(.5, .8, 1.) * pow(ripple(w.zx * 7. + w.y * 3.), 1.6) * top * 1.6; done(wet(c), 1.);`); m.uniforms = { ...uniforms, color: { value: new THREE.Color(color) } }; return m; };
  const stone = stuff("#2a323e", "float v = abs(sin(w.x * 31. + sin(w.y * 27. + w.z * 9.) * 2.6 + w.z * 17.)); c += vec3(.30, .36, .44) * smoothstep(.16, .0, v) * top * .35;"), coral = stuff("#e0141c");
  const rock = (z, x, s, flat) => { const raw = new THREE.IcosahedronGeometry(1, 6); raw.deleteAttribute("uv"); raw.deleteAttribute("normal"); const g = mergeVertices(raw), p = g.attributes.position, k = rnd(0, 9), v = new V(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = 1 + .22 * Math.sin(v.x * 3.1 + k) * Math.cos(v.z * 2.7 + k) + .13 * Math.sin(v.y * 6 + v.x * 5 + k) + .05 * Math.sin(v.x * 13 + k) * Math.sin(v.z * 11 + v.y * 9); p.setXYZ(i, v.x * q, v.y * q * flat, v.z * q); } g.computeVertexNormals(); const m = put(g, stone); m.position.set(GLASS - x, FLOOR + s * flat * .25, ZC + z); m.scale.setScalar(s); m.rotation.y = k; };
  rock(-.78, .62, .25, .95); rock(-.44, .74, .17, .8); rock(-.98, .30, .11, .8); rock(.62, .60, .20, .75); rock(.90, .50, .28, .7); rock(.12, .80, .12, .7);
  {
    const parts = []; const grow = (p, d, len, r, left) => { const q = p.clone().addScaledVector(d, len), g = new THREE.CylinderGeometry(r * .72, r, len, 6, 1, !!left); g.translate(0, len / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d)); g.translate(p.x, p.y, p.z); parts.push(g); if (left) for (let i = 0, n = left > 2 ? 3 : 2; i < n; i++) grow(q, d.clone().add(new V(rnd(-.5, .5), rnd(0, .35), rnd(-.95, .95))).normalize(), len * rnd(.68, .86), r * .72, left - 1); };
    for (const [z, x, len] of [[-.42, .55, .13], [.70, .42, .115], [-.92, .50, .10]]) for (let i = 0; i < 2; i++) grow(new V(GLASS - x, FLOOR + .03, ZC + z + i * .05), new V(rnd(-.1, .1), 1, rnd(-.3, .3)).normalize(), len, .013, 4);
    put(mergeGeometries(parts), coral); parts.forEach((g) => g.dispose());
  }

  // plants: long leaves, the current goes through them
  {
    const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1, 2, 14)); g.translate(0, .5, 0); const at = [], how = [];
    for (const [z, x, n, tall] of [[-1.02, .62, 12, .62], [-.62, .80, 12, .74], [.38, .84, 12, .66], [1.0, .74, 14, .78], [-.15, .92, 10, .5], [.66, .95, 10, .84], [-.98, .95, 10, .86], [.98, .22, 7, .36], [-1.06, .16, 7, .34]]) for (let i = 0; i < n; i++) { at.push(GLASS - x + rnd(-.09, .09), FLOOR, ZC + z + rnd(-.13, .13)); how.push(tall * rnd(.6, 1.12), rnd(.016, .030), rnd(0, 6.3), rnd(-1.2, 1.2)); }
    g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute("how", new THREE.InstancedBufferAttribute(new Float32Array(how), 4)); g.instanceCount = at.length / 3;
    put(g, mat(`uniform float time; attribute vec3 at; attribute vec4 how; varying vec3 w; varying vec2 u; varying float s; void main(){ u = uv; float h = uv.y; s = how.z; float wide = how.y * (1. - pow(h, 3.)) * (.55 + .45 * sin(h * 3.)); vec3 p = at + vec3(sin(how.w), 0., cos(how.w)) * position.x * wide * 2.; p.y += h * how.x * (1. - .10 * h);
      p.z += h * h * (.10 * sin(time * .7 + how.z + h * 2.6) + .05 * sin(time * 1.3 + how.z * 2. + h * 4.)) + h * h * how.w * .05; p.x += h * h * .05 * sin(time * .55 + how.z * 1.7 + h * 2.); w = p; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
    `varying vec2 u; varying float s; void main(){ if (pane() < 0.) discard; vec3 c = mix(vec3(.008, .035, .030), vec3(.10, .34, .20), u.y * u.y) * (.75 + .5 * fract(s * 3.7)); c *= .75 + .6 * smoothstep(.10, .0, abs(u.x - .5)); c += vec3(.10, .26, .30) * ripple(w.zy * 6.) * u.y * .8; done(wet(c), 1.);`));
  }

  // the fish
  const shoals = [], SWIM = `uniform float time; attribute vec3 at, dir; attribute vec4 how; attribute float part, ray; varying vec3 w, n, l; varying float p, r; varying vec4 o;
    void main(){ vec3 q = position; float b = clamp(.42 - q.x, 0., 2.); q.z += how.w * b * b * sin(how.y + q.x * 5.2) * .30; if (part >= 1. && part < 2.) q.z += (part - 1.) * .035 * sin(how.y * .8 + ray * .5 + q.x * 6.);
      vec3 f = normalize(dir), side = normalize(cross(f, vec3(0., 1., 0.))), up = cross(side, f); l = position; p = part; r = ray; o = how; n = normalize(f * normal.x + up * normal.y + side * normal.z); w = at + (f * q.x + up * q.y + side * q.z) * how.x; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
  const shoal = (count, geometry, look, o) => {
    const at = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3), dir = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3), how = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4); for (const [k, a] of [["at", at], ["dir", dir], ["how", how]]) { a.setUsage(THREE.DynamicDrawUsage); geometry.setAttribute(k, a); } geometry.instanceCount = count;
    put(geometry, mat(SWIM, `varying vec3 n, l; varying float p, r; varying vec4 o; void main(){ if (pane() < 0.) discard; vec3 m = normalize(n), v = normalize(cameraPosition - w); if (dot(m, v) < 0.) m = -m; float top = .5 + .5 * m.y, shine = pow(max(0., dot(reflect(-normalize(vec3(.35, 1., .2)), m), v)), 22.); vec3 c; ${look}
      c *= .30 + 1.05 * top + .30 * max(0., dot(m, vec3(.8, .2, .5))); c += vec3(.55, .78, 1.) * shine * (p < 1. ? .55 : .12) + c * pow(ripple(w.zx * 8.), 1.5) * top * 1.3; if (p > 2.) c = vec3(.01) + vec3(.9) * shine; done(wet(c), 1.);`));
    const fish = Array.from({ length: count }, (_, i) => ({ at: new V(GLASS - rnd(.18, DEEP - .15), rnd(YC - HH * .5, YC + HH * .7), ZC + rnd(-HL * .85, HL * .85)), v: new V(rnd(-.02, .02), 0, (i % 2 ? 1 : -1) * o.speed), d: new V(0, 0, i % 2 ? 1 : -1), to: new V(), size: rnd(...o.size), beat: rnd(0, 6), kind: rnd(0, 1), wait: 0, want: o.speed }));
    shoals.push({ fish, at, dir, how, ...o });
  };
  const SCALES = "float sc = .5 + .5 * sin(l.x * 95.) * sin(l.y * 95. + floor(l.x * 15.) * 3.14);";
  shoal(small ? 6 : 7, fishShape(.17, .40), `${SCALES} if (p < 1.) { c = mix(vec3(.62, .012, .018), vec3(1., .12, .05), smoothstep(-.10, .12, -l.y)) * (.72 + .5 * sc); c = mix(c, vec3(.13, .004, .01), smoothstep(.03, .10, l.y + .02 * sin(l.x * 40.)) * (.35 + .5 * o.z)); c = mix(c, vec3(1., .42, .16), smoothstep(-.05, -.12, l.y) * .6); c *= 1. - .35 * smoothstep(.012, .0, abs(length((l.xy - vec2(.33, .0)) * vec2(1., .8)) - .10)) * step(l.x, .30); } else c = mix(vec3(.75, .02, .02), vec3(1., .22, .10), (p - 1.) * .9) * (.62 + .5 * abs(sin(r * 3.14)));`, { speed: .13, size: [.15, .25], beat: 5.2, alone: true });
  shoal(small ? 12 : 18, fishShape(.115, .20), `${SCALES} if (p < 1.) { c = mix(vec3(.10, .13, .18), vec3(.72, .80, .90), smoothstep(.06, -.05, l.y)) * (.8 + .35 * sc); c = mix(c, vec3(.95, .05, .04), smoothstep(.016, .006, abs(l.y - .012))); } else c = vec3(.35, .44, .55) * (.6 + .5 * abs(sin(r * 3.14)));`, { speed: .19, size: [.075, .10], beat: 9, alone: false });

  // bubbles: they come out of the rocks, in little chains
  const BUB = small ? 34 : 54, spots = [[-.72, .5], [.84, .45], [-.2, .8]], bub = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), seed = new Float32Array(BUB * 4);
  for (let i = 0; i < BUB; i++) { const s = spots[i % 3]; seed.set([GLASS - s[1] + rnd(-.02, .02), ZC + s[0] + rnd(-.03, .03), Math.random(), rnd(.005, .014)], i * 4); } bub.setAttribute("seed", new THREE.InstancedBufferAttribute(seed, 4)); bub.instanceCount = BUB;
  put(bub, mat(`uniform float time; attribute vec4 seed; varying vec3 w; varying vec2 u; void main(){ u = uv * 2. - 1.; float t = fract(seed.z + time * (.10 + seed.w * 4.)); vec3 c = vec3(seed.x, ${FLOOR.toFixed(3)} + .1 + t * ${(HH * 2 - .1).toFixed(3)}, seed.y) + vec3(.4, 0., 1.) * .022 * sin(t * 15. + seed.z * 40.) * (.3 + t); float s = seed.w * (.6 + .7 * t) * (1. + .1 * sin(time * 9. + seed.z * 50.));
    vec4 v = viewMatrix * vec4(c, 1.); v.xy += position.xy * 2. * s; w = c; gl_Position = projectionMatrix * v; }`,
  `varying vec2 u; void main(){ if (pane() < 0.) discard; float d = length(u); if (d > 1.) discard; float e = smoothstep(.55, .95, d) * smoothstep(1., .92, d) + smoothstep(.32, .05, length(u - vec2(-.35, .42))) * 1.6; done(vec3(.55, .80, 1.), e * .75);`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), 5);

  // the pane: a breath of the cold ceiling light on it, brighter at a flat angle
  const pane = new THREE.PlaneGeometry(HL * 2 + .02, HH * 2 + .02); pane.rotateY(Math.PI / 2); pane.translate(GLASS, YC, ZC);
  put(pane, mat(PLAIN, `varying vec3 n; varying vec2 u; void main(){ if (pane() < 0.) discard; vec3 v = normalize(w - cameraPosition), q = reflect(v, vec3(1., 0., 0.)); float f = .03 + .5 * pow(1. - abs(v.x), 4.), a = q.z * 2.2 + q.y * 3.1; done(vec3(.55, .72, 1.) * smoothstep(.10, .0, abs(fract(a) - .5) - .07) + vec3(.9, .04, .03) * smoothstep(.03, .0, abs(fract(a + .28) - .5)), f * .55);`, { transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }), 9);

  const ball = new THREE.Sphere(new V(GLASS, YC, ZC), 1.35), view = new THREE.Frustum(), both = new THREE.Matrix4(), t = new V(), LO = new V(GLASS - DEEP + .12, YC - HH * .62, ZC - HL + .16), HI = new V(GLASS - .13, YC + HH * .74, ZC + HL - .16);
  function swim(dt) {
    for (const s of shoals) {
      const lead = s.fish[0];
      s.fish.forEach((f, i) => {
        if ((f.wait -= dt) < 0 || f.at.distanceToSquared(f.to) < .012) { f.wait = rnd(3, 9); f.want = s.speed * rnd(.45, 1.35); if (s.alone || !i) f.to.set(rnd(LO.x, HI.x), rnd(LO.y, HI.y), THREE.MathUtils.clamp(f.at.z + (f.at.z > ZC + rnd(-.8, .8) ? -1 : 1) * rnd(.5, 1.5), LO.z, HI.z)); }
        if (!s.alone && i) { f.want = lead.want * (1 + .25 * Math.sin(f.beat * .11 + f.kind * 9)); f.to.copy(lead.at).addScaledVector(lead.d, .12).add(t.set(Math.sin(i * 2.4) * .13, Math.cos(i * 3.7) * .11, Math.sin(i * 5.1) * .24)); }      // the small ones keep together
        t.copy(f.to).sub(f.at); t.y *= .55; t.normalize().multiplyScalar(f.want);
        for (const o of s.fish) if (o !== f) { const d = f.at.distanceToSquared(o.at), r = (f.size + o.size) * (s.alone ? 1.15 : .6); if (d < r * r && d > 1e-6) t.addScaledVector(both2.copy(f.at).sub(o.at), (s.alone ? .13 : .2) * (r * r - d) / (r * r) / Math.sqrt(d)); }
        for (const k of ["x", "y", "z"]) { const m = f.size * .35; if (f.at[k] < LO[k] + m) t[k] += (LO[k] + m - f.at[k]) * 1.4; if (f.at[k] > HI[k] - m) t[k] -= (f.at[k] - HI[k] + m) * 1.4; }
        f.v.lerp(t, 1 - Math.exp(-dt * (s.alone ? 1.1 : 2))); f.at.addScaledVector(f.v, dt); f.at.clamp(LO, HI); const go = f.v.length();
        if (go > .004) { t.copy(f.v).divideScalar(go); t.y = THREE.MathUtils.clamp(t.y, -.42, .42); f.d.lerp(t, 1 - Math.exp(-dt * 2.6)); if (f.d.lengthSq() < .02) f.d.x += .2; f.d.normalize(); }
        f.beat += dt * s.beat * (.45 + go / s.speed); s.at.setXYZ(i, f.at.x, f.at.y, f.at.z); s.dir.setXYZ(i, f.d.x, f.d.y, f.d.z); s.how.setXYZW(i, f.size, f.beat, f.kind, .55 + .6 * Math.min(1.4, go / s.speed));
      }); s.at.needsUpdate = s.dir.needsUpdate = s.how.needsUpdate = true;
    }
  }
  const both2 = new V(); for (let i = 0; i < 90; i++) swim(.05);
  return {
    scene, shoals,
    tick(camera, dt) { if (!view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)).intersectsSphere(ball)) return false; swim(Math.min(dt, .05)); return true; },
    dispose() { scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); }
  };
}

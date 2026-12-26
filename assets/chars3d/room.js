// The room round the table, as real shapes instead of one flat picture. Every wall, chair and lamp has its true form (room.bin.gz) and wears
// a picture taken from your seat, so when your head moves, near things pass in front of far ones. Made by assets/src/render_depth.py and pack_depth.py.
//   const room = await createRoom(renderer, { base, tex, small, home, light })
//   room.draw(camera, dt)     paints everything that is behind the people; room.walls: a scene for things that hang on the walls
//   room.env                  the picture that shines on the people; room.dispose()
import * as THREE from "three";
import { aquarium } from "../../js/aquarium.js";

const D = Math.PI / 180, SIZE = 6;
// which part of the view each sharp picture covers, in degrees: AREA in render_depth.py
const BELT = [-100, 100, -34, 38], THINGS = [-82, 82, -56, 20];

const VERT = "attribute float kind; varying vec3 w; varying float k; void main(){ vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; k = floor(kind * 32767. + .5); gl_Position = projectionMatrix * viewMatrix * p; }";
const frag = ([x0, x1, y0, y1], extra) => `uniform sampler2D map, hd; uniform float light, red, time; uniform vec3 tint, home; varying vec3 w; varying float k;
  float ripple(vec2 p){ vec2 q = p; float s = 0.; for (int i = 0; i < 3; i++) { float t = time * (.55 + .2 * float(i)); q = p + vec2(cos(t - q.x) + sin(t + q.y), sin(t - q.y) + cos(t + q.x)); s += 1. / length(vec2(sin(q.x + t), cos(q.y + t)) * 6. + .35); } return s / 3.; }
  void main(){ vec3 n = normalize(w - home); float yaw = atan(n.x, -n.z), pit = asin(clamp(n.y, -1., 1.));
    vec4 c = texture2D(map, vec2(.5 + yaw / 6.28318530718, .5 + pit / 3.14159265359)); vec2 p = vec2((yaw - ${(x0 * D).toFixed(6)}) / ${((x1 - x0) * D).toFixed(6)}, (pit - ${(y0 * D).toFixed(6)}) / ${((y1 - y0) * D).toFixed(6)}), e = smoothstep(vec2(0.), vec2(.02), p) * smoothstep(vec2(0.), vec2(.02), 1. - p);
    c = mix(c, texture2D(hd, clamp(p, 0., 1.)), e.x * e.y);
    ${extra}
    c.rgb = mix(c.rgb, vec3(1.9, .07, .05) * dot(c.rgb, vec3(.35, .5, .15)), red); gl_FragColor = vec4(c.rgb * light * tint, 1.);
    #include <colorspace_fragment>
  }`;
// the water throws moving light on the wall and the floor round the aquarium, and its mirror image on the marble trembles
const WATER = `vec3 a = w - vec3(-4.2, 1.3, -2.); float near = exp(-dot(a, a) * .32); if (near > .01) { float r = min(ripple(w.zy * 2.6 + w.xx * 2.), .7); r = smoothstep(.12, .7, r); float blue = clamp((c.b - c.r) * 2.5, 0., 1.);
      c.rgb *= 1. + (k > 2.5 ? blue : .35) * near * (r * 1.5 - .35); c.rgb += vec3(.16, .34, .62) * near * r * (.022 + .55 * dot(c.rgb, vec3(.3, .5, .2))); }`;
// cut glass: it sparkles when you move
const GLASS = "if (k > .5 && k < 1.5) { vec3 v = normalize(cameraPosition - w), g = floor(w * 70.); float s = fract(sin(dot(g, vec3(12.99, 78.23, 37.72))) * 43758.5); float dull = 1. - smoothstep(.35, .7, dot(c.rgb, vec3(.33))); c.rgb *= 1. + dull * .9 * pow(.5 + .5 * sin(s * 6.283 + dot(v, vec3(90., 60., 75.)) + time * (.25 + s * .5)), 10.); }";

async function shapes(url) {
  const r = await fetch(url).catch(() => fetch(url)); if (!r.ok) throw new Error(`${r.status} ${url}`);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(), v = new DataView(b), out = []; let at = 0;
  while (at < b.byteLength) {
    const points = v.getUint32(at, true), corners = v.getUint32(at + 4, true); at += 8; const g = new THREE.BufferGeometry(), all = new THREE.InterleavedBuffer(new Int16Array(b.slice(at, at + points * 8)), 4); at += points * 8;
    g.setAttribute("position", new THREE.InterleavedBufferAttribute(all, 3, 0, true)); g.setAttribute("kind", new THREE.InterleavedBufferAttribute(all, 1, 3, true)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(b.slice(at, at + corners * 4)), 1)); at += corners * 4; out.push(g);
  }
  return out;
}

export async function createRoom(renderer, { base, tex, small, home, light }) {
  const s = small ? "-s" : "", [env, bare, belt, things, [shell, front]] = await Promise.all([...["base", "bare", "belt", "things"].map((n) => tex(`../room/${n}${s}.webp`)), shapes(`${base}../room/room.bin.gz`)]);
  if (!small) for (const t of [belt, things]) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; }
  const time = { value: 0 }, walls = new THREE.Scene(), near = new THREE.Scene();
  const layer = (scene, geometry, map, hd, area, extra) => { const m = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms: { ...light, time, home: { value: home.clone() }, map: { value: map }, hd: { value: hd } }, vertexShader: VERT, fragmentShader: frag(area, extra), side: THREE.DoubleSide })); m.scale.setScalar(SIZE); m.frustumCulled = false; scene.add(m); return m; };
  layer(walls, shell, bare, belt, BELT, WATER); layer(near, front, env, things, THINGS, GLASS);
  const water = aquarium({ light, time, small });
  return {
    env, walls, water, scenes: [walls, water.scene, near],
    /** From the back to the front. Each layer starts with an empty depth, they never stand in each other. */
    draw(camera, dt, solid) {      // solid: from behind you the painted chairs stand in front of people, so their depth stays
      time.value = (time.value + dt) % 3600; renderer.render(walls, camera); renderer.clearDepth(); if (water.tick(camera, dt)) { renderer.render(water.scene, camera); renderer.clearDepth(); } renderer.render(near, camera); if (!solid) renderer.clearDepth();
    },
    dispose() { for (const t of [env, bare, belt, things]) t.dispose(); for (const g of [shell, front]) g.dispose(); for (const q of [walls, near]) q.traverse((o) => o.material?.dispose()); water.dispose(); }
  };
}

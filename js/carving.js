/*
 * BUNKER — "ethy was here", cut by hand into the side wall between two pillars, like Brooks did in the film, with the days counted
 * under it. For the person who made this game: only those who look round find it. Used by table3d.js.
 *   carving(stage)   -> { mesh, dispose() }
 * Painted stroke by stroke on a canvas: every cut of the knife is a few passes that miss each other a little. No picture file.
 */
import * as THREE from "three";

// each letter is the cuts it takes: points in letter heights, 0 = the line it stands on, 1 = the height of an "a"
const CUTS = {
  e: [.74, [[.04, .5], [.68, .58]], [[.68, .58], [.58, .94], [.28, 1], [.03, .6], [.1, .16], [.38, 0], [.7, .15]]],
  t: [.62, [[.31, 1.52], [.27, .12], [.42, 0], [.6, .1]], [[0, 1], [.6, 1.07]]],
  h: [.72, [[.07, 1.62], [.06, 0]], [[.07, .6], [.36, .98], [.6, .82], [.63, 0]]],
  y: [.74, [[.02, 1.02], [.35, .3]], [[.7, 1.05], [.16, -.58]]],
  w: [.94, [[0, 1.02], [.2, 0]], [[.2, 0], [.43, .74]], [[.43, .74], [.64, 0]], [[.64, 0], [.88, 1.06]]],
  a: [.78, [[.62, .86], [.3, 1], [.03, .55], [.15, .05], [.42, .06], [.63, .42]], [[.66, 1.02], [.61, .12], [.76, 0]]],
  s: [.64, [[.58, .88], [.28, 1.02], [.08, .76], [.52, .42], [.54, .12], [.26, -.02], [0, .15]]],
  r: [.56, [[.06, 1.02], [.08, 0]], [[.08, .58], [.28, .96], [.54, .9]]]
};

// at: the middle in metres, w x h: the size; cut: the open stone, lit: the edge that catches the light, dark: the edge in the shade
const WALL = { at: [-4.52, 1.62, .72], turn: [0, Math.PI / 2, .03], w: 1.12, h: .95, lines: ["ethy", "was here"], days: 13, width: .12, passes: 4, rough: .045, cut: "232,238,248", lit: "250,252,255", dark: "0,0,0", alpha: .85 };

function draw(o) {
  let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  const W = 2048, H = Math.round(W * o.h / o.w), c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d"), wide = (s) => [...s].reduce((n, k) => n + (k === " " ? .5 : CUTS[k][0] + .2), -.2);
  const rows = o.lines.length + (o.days ? .8 : 0), u = Math.min(W * .94 / Math.max(...o.lines.map(wide)), H / (rows * 2.55));
  /** One cut: starts thin, gets deep, runs out thin and a little too far. */
  function knife(a, b, first, last) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, dx = (b[0] - a[0]) / L, dy = (b[1] - a[1]) / L, r = o.rough * u;
    for (let k = 0; k < o.passes; k++) {
      const over = first ? rnd(0, .07) * u : 0, past = last ? rnd(0, .11) * u : rnd(0, .03) * u, w = o.width * u * (k ? rnd(.25, .5) : 1);
      const x0 = a[0] - dx * over + rnd(-r, r) * (k ? 1 : .3), y0 = a[1] - dy * over + rnd(-r, r) * (k ? 1 : .3), x1 = b[0] + dx * past + rnd(-r, r) * (k ? 1 : .3), y1 = b[1] + dy * past + rnd(-r, r) * (k ? 1 : .3);
      const N = 14, side = []; for (let i = 0; i <= N; i++) { const t = i / N, thick = w * (.35 + .65 * Math.sin(Math.PI * Math.min(1, .16 + t * .84))) * rnd(.78, 1.12) / 2; side.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, thick]); }
      const blade = (ox, oy, colour, al, f) => { g.beginPath(); side.forEach(([x, y, q], i) => g[i ? "lineTo" : "moveTo"](x - dy * q * f + ox, y + dx * q * f + oy)); side.slice().reverse().forEach(([x, y, q]) => g.lineTo(x + dy * q * f + ox, y - dx * q * f + oy)); g.closePath(); g.fillStyle = `rgba(${colour},${al})`; g.fill(); };
      const d = o.width * u * .16;
      blade(-d, -d, o.dark, k ? .2 : .75, 1.1); blade(d, d, o.lit, k ? .12 : .3, 1.05); blade(0, 0, o.cut, (k ? .5 : 1) * o.alpha, 1);
      if (!k) blade(-w * .1, -w * .12, o.dark, .3, .16);                     // the bottom of the groove
    }
    for (let i = 0; i < L / u * 9; i++) { const t = rnd(0, 1), q = rnd(-1, 1) * o.width * u * 1.3, s = rnd(.5, 1) * o.width * u * .16; g.fillStyle = `rgba(${o.cut},${rnd(.25, .7) * o.alpha})`; g.fillRect(a[0] + (b[0] - a[0]) * t - dy * q, a[1] + (b[1] - a[1]) * t + dx * q, s, s); }   // chips
  }
  o.lines.forEach((line, n) => {
    let x = (W - wide(line) * u) / 2 + (o.lines.length > 1 ? (n ? .12 : -.5) * u : 0); const base = u * (1.85 + n * 2.35);
    for (const k of line) {
      if (k === " ") { x += .5 * u; continue; }
      const [w, ...cuts] = CUTS[k], up = rnd(-.07, .07), big = rnd(.94, 1.07), lean = rnd(-.05, .05);
      for (const pts of cuts) for (let i = 1; i < pts.length; i++) { const at = ([px, py]) => [x + (px * big + py * lean) * u, base - (py * big + up) * u]; knife(at(pts[i - 1]), at(pts[i]), i === 1, i === pts.length - 1); }
      x += (w + .2) * u;
    }
  });
  if (o.days) { const y = u * (1.85 + o.lines.length * 2.35 - .5); for (let i = 0; i < o.days; i++) { const five = Math.floor(i / 5), x = W * .1 + five * u * 1.5 + (i % 5) * u * .24; if (i % 5 === 4) knife([x - u * 1.12, y - u * .1], [x + u * .02, y - u * .72], true, true); else knife([x, y - u * .8 + rnd(-.05, .05) * u], [x + rnd(-.04, .04) * u, y], true, true); } }
  return c;
}

export function carving(stage) {
  const o = WALL, tex = new THREE.CanvasTexture(draw(o)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.w, o.h), mat); mesh.position.set(...o.at); mesh.rotation.set(...o.turn); mesh.renderOrder = -4;
  mesh.onBeforeRender = () => { const t = stage.room.tint.value, k = stage.room.light.value * .8; mat.color.setRGB(t.x * k, t.y * k, t.z * k); };   // the lamps go down, the letters with them
  stage.walls.add(mesh);
  return { mesh, dispose() { mesh.removeFromParent(); mesh.geometry.dispose(); mat.dispose(); tex.dispose(); } };
}

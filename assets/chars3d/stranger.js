// The stranger: one sealed suit for everybody whose job is still secret. One file is loaded once and copied; each copy only gets its own painted number.
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { Person } from "./person.js";

// digits in a box of 100 by 140, drawn as thick strokes, so no font has to be loaded
const DIGIT = {
  0: "M50 14C22 14 17 38 17 70S22 126 50 126 83 102 83 70 78 14 50 14Z", 1: "M24 40 54 16V140", 2: "M17 48C17 25 30 14 50 14S83 26 83 46C83 78 24 92 20 126H88", 3: "M17 38C20 22 32 14 49 14 69 14 81 26 81 42S68 67 44 67C70 67 84 80 84 97S70 126 48 126C30 126 18 116 15 99",
  4: "M66 140V14L16 98H94", 5: "M82 14H26L22 66C30 58 39 55 50 55 71 55 84 69 84 90S70 126 48 126C31 126 20 118 15 103", 6: "M76 22C44 6 17 32 17 82 17 111 29 126 50 126S84 112 84 90 71 58 51 58 18 72 18 90", 7: "M12 14H84C62 52 48 90 44 140",
  8: "M50 14C31 14 21 25 21 40S32 66 50 66 79 55 79 40 69 14 50 14ZM50 66C28 66 16 79 16 96S28 126 50 126 84 113 84 96 72 66 50 66Z", 9: "M24 118C56 134 83 108 83 58 83 29 71 14 50 14S16 28 16 50 29 82 49 82 82 68 82 50" };
const painted = {};
/** The number on the chest, as a small see-through picture. */
function paint(n) {
  if (painted[n]) return painted[n]; const c = document.createElement("canvas"), W = c.width = 256, H = c.height = 208, g = c.getContext("2d"), s = String(n), k = s.length > 1 ? 1.12 : 1.26, wide = s.length * 100 + (s.length - 1) * 8;
  g.translate(W / 2 - wide * k / 2, H / 2 - 70 * k); g.scale(k, k); g.strokeStyle = "#e8edf5"; g.lineWidth = 27; g.lineJoin = "miter"; g.beginPath(); for (const [i, d] of [...s].entries()) { g.save(); g.translate(i * 108, 0); g.stroke(new Path2D(DIGIT[d])); g.restore(); }
  const t = painted[n] = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

/** The suit: dark grey cloth, black rubber, silver, red straps and red glasses. The cloth keeps its folds and seams, only the colour of the picture changes. */
const CLOTH = "rgb(120,125,135)", DRESS = { soft: "#a30d14", rubber: "#0c0d10", firm: "#59616c", eye: "#9c100c" };
function dye(root) {
  const done = new Set(); root.traverse((o) => { for (const m of [o.material].flat()) {
    const t = m?.map; if (!t || done.has(t)) continue; done.add(t);
    const i = t.image, c = document.createElement("canvas"); c.width = i.width; c.height = i.height; const x = c.getContext("2d");
    x.filter = "grayscale(1) contrast(1.12) brightness(.95)"; x.drawImage(i, 0, 0); x.filter = "none"; x.globalCompositeOperation = "multiply"; x.fillStyle = CLOTH; x.fillRect(0, 0, c.width, c.height); t.image = c; t.needsUpdate = true;
  } });
}
function dress(root) {
  root.traverse((o) => { for (const m of [o.material].flat()) if (m && !m.map) for (const k in DRESS) if (m.name.startsWith(k)) { m.vertexColors = false; m.color.set(DRESS[k]); m.needsUpdate = true; } });
}

/** gltf: the unpacked stranger.glbz, cfg: stranger.json plus the scene's own settings, n: seat number 1 to 12. */
export function stranger(gltf, cfg, n) {
  if (!gltf.dyed) { gltf.dyed = true; dye(gltf.scene); }
  const r = Math.sin(n * 12.9898) * 43758.5453, u = r - Math.floor(r), g = new Person({ scene: clone(gltf.scene), animations: gltf.animations }, { ...cfg, offset: (n * 5.23) % 13, pace: (cfg.pace ?? 1) * (.95 + .10 * u), first: n % 2, slouch: (u - .5) * .07 });      // everybody starts at another moment and sits a little differently, which says nothing about who they are
  const m = g.root.getObjectByName("number"); m.material = new THREE.MeshStandardMaterial({ map: paint(n), transparent: true, depthWrite: false, roughness: .82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.castShadow = false; g.seatNo = n; dress(g.root); return g;
}

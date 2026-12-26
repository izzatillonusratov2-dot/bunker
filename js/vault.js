/*
 * BUNKER — the blast door as a real thing, after the vault door of the website. Used by entrance3d.js.
 * assets/entrance/door.glbz is built by assets/src/vault.py; worn.webp is one small picture of scratches for every metal part.
 *   const door = await vault(unpack, base)     { root, leaf, wheel, unlock(k), fall(k), swing(k) }
 *   door.unlock(k)      0: locked, 1: the wheel has turned, the rods and the bolts are drawn back
 *   door.fall(k)        how far a leaf of some tons has come after this part of the time: it starts slowly, and settles at the end
 *   door.swing(k)       0: shut, 1: open
 */
import * as THREE from "three";

const OPEN = 112 * Math.PI / 180, clamp = THREE.MathUtils.clamp;
const LOOK = {
  steel: { roughness: .62, bumpScale: .5, envMapIntensity: 1.15 }, machined: { roughness: .46, bumpScale: .3, envMapIntensity: 1.25 }, enamel: { roughness: .56, bumpScale: .35, envMapIntensity: 1.35 },
  chrome: { roughness: .22, envMapIntensity: 1.5 }, brass: { roughness: .42, envMapIntensity: 1.3 }, red: { roughness: .44, envMapIntensity: 1.1 }, rubber: { roughness: 1 }, glass: { roughness: .10, envMapIntensity: 1 }
};
export async function vault(unpack, base) {
  const [file, worn] = await Promise.all([unpack("../entrance/door.glbz"), new THREE.TextureLoader().loadAsync(base + "worn.webp")]);
  worn.wrapS = worn.wrapT = THREE.RepeatWrapping; worn.repeat.set(8, 8); worn.anisotropy = 4; const root = file.scene, part = (n) => root.getObjectByName(n), done = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = o.receiveShadow = true; const m = o.material; if (done.has(m)) return; done.add(m); const look = LOOK[m.name] || {};
    if (m.name !== "rubber" && m.name !== "glass") { m.roughnessMap = worn; if (look.bumpScale) m.bumpMap = worn; } Object.assign(m, look); if (m.name === "glass") { m.emissive.set("#ff2a22"); m.emissiveIntensity = .85; }
  });
  const hinge = part("hinge"), leaf = part("leaf"), wheel = part("wheel"), bolts = part("bolts"), rods = [part("rodsL"), part("rodsR")];
  return {
    root, leaf, wheel,
    unlock(k) { wheel.rotation.z = -k * 7.5; const t = clamp((k - .25) / .7, 0, 1); rods[0].position.x = t * .10; rods[1].position.x = -t * .10; bolts.position.x = t * .085; },
    fall(k) { const e = k * k * (3 - 2 * k); return clamp(e * (1 - .35 * (1 - k)) + .018 * Math.sin(clamp((k - .78) / .22, 0, 1) * Math.PI), 0, 1.02); },
    swing(k) { hinge.rotation.y = k * OPEN; }
  };
}

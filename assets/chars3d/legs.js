// Trousers and boots, and arms that hang down: the people were made for sitting at a table and end at the hips. Good enough to be seen between others, in half shadow or against the light.
import * as THREE from "three";

let parts = null;
/** Average colour of a texture. */
function mean(map) { const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(map.image, 0, 0, 1, 1); const [r, g, b] = x.getImageData(0, 0, 1, 1).data; return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); }
/** A tube along y with folds in the cloth: rows of [height, radius]. */
function tube(rows, folds, flat = 1) {
  const g = new THREE.LatheGeometry(rows.map(([y, r]) => new THREE.Vector2(r, y)), 28), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + folds * (Math.sin(y * 74 + Math.sin(a * 2) * 2.2) * .6 + Math.sin(y * 31 + a * 3) * .5 + Math.sin(a * 5 + y * 13) * .35); p.setXYZ(i, x * k, y, z * k * flat); }
  g.computeVertexNormals(); return g;
}
/** cloth: a material to take the colour from. dark: plain dark trousers for people in their own clothes, seen against the light. */
export function trousers(cloth, dark) {
  const suit = dark ? new THREE.MeshStandardMaterial({ color: "#1f1f22", roughness: .95 }) : new THREE.MeshStandardMaterial({ color: cloth.map ? mean(cloth.map).multiply(cloth.color) : cloth.color.clone(), roughness: .92 }), rubber = new THREE.MeshStandardMaterial({ color: "#1d1b16", roughness: .55 });
  const smooth = (rows) => new THREE.CatmullRomCurve3(rows.map(([y, r]) => new THREE.Vector3(r, y, 0))).getPoints(44).map((v) => [v.y, Math.max(.001, v.x)]);
  const leg = tube(smooth([[.13, .070], [.17, .092], [.24, .086], [.42, .088], [.52, .098], [.70, .108], [.90, .118], [1.0, .10]]), .045);
  const hips = tube(smooth([[.80, .06], [.84, .15], [.92, .195], [1.02, .195], [1.1, .16]]), .03, .74);
  const boot = new THREE.CapsuleGeometry(.052, .16, 6, 16).rotateX(Math.PI / 2).scale(1, .95, 1).translate(0, .052, .06), shaft = new THREE.CylinderGeometry(.066, .058, .16, 20).translate(0, .11, 0);
  return { suit, rubber, leg, hips, boot, shaft };
}
/** Adds them to a person. walk(phase, amount) moves them, walk.off() takes them away again. m: from trousers(), else the strangers share one set. */
export function legs(g, m = null) {
  if (!m) { const jacket = g.root.getObjectByName("jacket"); m = parts ??= trousers([jacket.material].flat()[0]); } const all = new THREE.Group(), add = (to, geo, mat) => { const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  add(all, m.hips, m.suit); const pair = [-1, 1].map((s) => { const l = new THREE.Group(), in_ = new THREE.Group(); l.position.set(s * .098, .92, 0); in_.position.y = -.92; in_.rotation.y = s * .16; l.add(in_); add(in_, m.leg, m.suit); add(in_, m.boot, m.rubber); add(in_, m.shaft, m.rubber); all.add(l); return l; });
  g.root.add(all); const walk = (phase, amount) => pair.forEach((l, i) => { l.rotation.x = Math.sin(phase + i * Math.PI) * .42 * amount; }); walk.off = () => all.removeFromParent(); return walk;
}
/** The shared shapes, when the last stranger is gone; or one set of trousers(). */
export function forget(m = parts) { if (!m) return; for (const k in m) m[k].dispose(); if (m === parts) parts = null; }

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
/** Lets the arms hang (k 0 to 1), swing: with the step. Turns each arm bone towards the floor, after update(). */
export function hang(g, k, swing = 0) {
  if (k < .01) return; const b = g.bones, yaw = g.root.rotation.y;
  for (const [side, dir] of [["L", 1], ["R", -1]]) for (const [bone, child, x, z] of [["arm", "fore", .20, .02 + swing * dir], ["fore", "hand", .03, .22 + swing * dir]]) {
    const n = b[bone + side]; n.getWorldPosition(v1); b[child + side].getWorldPosition(v2); v2.sub(v1).normalize(); v3.set(x * dir, -1, z).normalize().applyAxisAngle(UP, yaw);
    q1.setFromUnitVectors(v2, v3); q2.identity().slerp(q1, k); n.parent.getWorldQuaternion(q1); n.quaternion.premultiply(q3.copy(q1).invert().multiply(q2).multiply(q1)); n.updateMatrixWorld(true);
  }
}

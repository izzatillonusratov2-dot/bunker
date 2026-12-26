// What only shows when the table is seen from behind you: your own chair (the painted room has none, because the camera sat on it), and the laps of people who end at the hips.
import * as THREE from "three";

const V = THREE.Vector3;
/** A rounded board. */
function board(w, h, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(-x - r, y); s.quadraticCurveTo(-x, y, -x, y + r); s.lineTo(-x, -y - r); s.quadraticCurveTo(-x, -y, -x - r, -y); s.lineTo(x + r, -y); s.quadraticCurveTo(x, -y, x, -y - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return new THREE.ExtrudeGeometry(s, { depth: d - .016, bevelEnabled: true, bevelSize: .008, bevelThickness: .008, bevelSegments: 3, curveSegments: 6 }).translate(0, 0, -d / 2 + .008);
}
const tube = (a, b, r) => { const d = new V().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), 14); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };

/** Red leather on a chrome frame, like the painted ones. It looks along -z; the ground is y 0. */
export function armchair() {
  const g = new THREE.Group(), red = new THREE.MeshStandardMaterial({ color: "#5e0a12", roughness: .42, envMapIntensity: 1.1 }), steel = new THREE.MeshStandardMaterial({ color: "#c9d0da", roughness: .16, metalness: 1, envMapIntensity: 1.5 });
  const add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; g.add(o); };
  add(board(.44, .44, .05, .03).rotateX(-Math.PI / 2).translate(0, .455, .02), red); add(board(.42, .29, .035, .03).rotateX(-.10).translate(0, .80, .285), red);
  for (const s of [-1, 1]) { const x = s * .225; add(tube(new V(x, 0, .27), new V(x, .47, .235), .0125), steel); add(tube(new V(x, .47, .235), new V(x, .985, .305), .0125), steel); add(tube(new V(x, 0, -.20), new V(x, .47, -.18), .0125), steel); add(tube(new V(x, .43, -.18), new V(x, .43, .235), .010), steel); }
  add(tube(new V(-.225, .43, .235), new V(.225, .43, .235), .010), steel); add(tube(new V(-.225, .43, -.18), new V(.225, .43, -.18), .010), steel); return g;
}

let shapes = null;
/** Thighs, shins and shoes of somebody who sits. They hang on the person, so they come and go with them. */
export function lap(g) {
  shapes ??= { cloth: new THREE.MeshStandardMaterial({ color: "#1b1c20", roughness: .92 }), shoe: new THREE.MeshStandardMaterial({ color: "#0d0d0f", roughness: .45 }) };
  const all = new THREE.Group(), size = g.root.scale.x, hips = g.root.worldToLocal(g.bones.hips.getWorldPosition(new V())), ground = -g.root.position.y / size, y = Math.max(ground + .50, hips.y - .02), add = (geo, m) => { const o = new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = true; all.add(o); };
  add(new THREE.SphereGeometry(.17, 24, 16).scale(1.08, .72, .92).translate(0, y + .02, hips.z), shapes.cloth);
  for (const s of [-1, 1]) { const x = s * .095, knee = new V(s * .13, y - .005, hips.z + .43), foot = new V(s * .12, ground + .09, hips.z + .40), limb = (a, b, r) => { const d = new V().subVectors(b, a); return new THREE.CapsuleGeometry(r, d.length(), 6, 18).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V(0, 1, 0), d.normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
    add(limb(new V(x, y, hips.z + .02), knee, .078), shapes.cloth); add(limb(knee, foot, .056), shapes.cloth); add(new THREE.CapsuleGeometry(.045, .15, 6, 14).rotateX(Math.PI / 2).translate(s * .12, ground + .045, hips.z + .46), shapes.shoe); }
  g.root.add(all); return all;
}

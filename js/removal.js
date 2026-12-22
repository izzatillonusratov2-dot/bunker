/*
 * BUNKER — somebody has to go. Used by table3d.js.
 * The verdict: the lamps go down, the room turns red, one white beam stands on the chosen chair.
 * The removal: a trapdoor. The floor glows, the person drops, the hatch in the floor slams, the lamps come back over an empty chair.
 * Below there is a way out: whoever has dropped stands in front of the closed door and looks in through the round window.
 *
 *   const trap = removal(stage, { calm, tags })
 *   trap.judge(seat | "you" | null)     the person the vote has chosen; null: it is over
 *   await trap.fall(seat, onSlam)       the chair is empty when it ends
 *   await trap.you(onSlam)              the floor under your own chair
 *   trap.cut()                          straight to the end; trap.tick(dt) every picture; trap.dispose()
 */
import * as THREE from "three";
const snd = (n, ...a) => window.BUNKER_SOUND?.[n]?.(...a);

export function removal(stage, { calm = false, tags } = {}) {
  const { scene } = stage, room = stage.room, dim = stage.light;
  // always in the scene, so the pictures of the people do not have to be prepared again when they are lit
  const beam = new THREE.SpotLight("#eef4ff", 0, 0, .20, .55, 2), wash = new THREE.PointLight("#ff1d12", 0, 0, 2), pit = new THREE.PointLight("#ff1a10", 0, 3, 2); wash.position.set(0, 2.5, -.4); scene.add(beam, beam.target, wash, pit);
  const TOP = 2.75, LOW = .45, shaft = new THREE.CylinderGeometry(.07, .50, TOP - LOW, 64, 1, true); shaft.translate(0, (TOP + LOW) / 2, 0);
  const cone = new THREE.Mesh(shaft, new THREE.ShaderMaterial({ uniforms: { k: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: "varying vec3 n, e; varying float h; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; h = uv.y; gl_Position = projectionMatrix * p; }",
    fragmentShader: "uniform float k; varying vec3 n, e; varying float h; void main(){ float f = abs(dot(normalize(n), normalize(e))); gl_FragColor = vec4(vec3(.78, .87, 1.) * pow(f, 2.2) * smoothstep(0., .45, h) * (.35 + .65 * h) * k, 1.); }" })); cone.renderOrder = 6; cone.visible = false; scene.add(cone);
  const c = document.createElement("canvas"); c.width = c.height = 128; { const x = c.getContext("2d"), g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, "rgba(255,70,50,1)"); g.addColorStop(.35, "rgba(225,18,14,.55)"); g.addColorStop(1, "rgba(120,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }
  const heat = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); heat.scale.set(1.7, 1.5, 1); heat.renderOrder = -3; scene.add(heat);

  const now = { dark: 0, red: 0, beam: 0, pit: 0 }, goal = { ...now }; let base = 1, verdict = null, busy = 0, drop = null, alive = true;
  let cuts = [], fast = false; const later = (s) => fast ? Promise.resolve() : new Promise((ok) => { const n = setTimeout(ok, s * 1000); cuts.push(() => { clearTimeout(n); ok(); }); });
  stage.light = (k) => { base = k; dim(base * (1 - now.dark)); };
  const aim = (s) => { beam.position.set(s.head.x, TOP + .25, s.head.z + .12); beam.target.position.set(s.head.x, .8, s.head.z); cone.position.set(s.head.x, 0, s.head.z); pit.position.set(s.head.x, .35, s.head.z + .1); heat.position.set(s.head.x, .62, s.head.z - .06); };
  const set = (o) => Object.assign(goal, o), quiet = () => set({ dark: 0, red: 0, beam: 0, pit: 0 });
  const jolt = (px) => { if (!calm) stage.renderer.domElement.animate([0, 1, -.7, .45, -.25, 0].map((k) => ({ transform: `translate(${k * px * .4}px, ${k * px}px)` })), { duration: 420, easing: "ease-out" }); };

  return {
    /** The person the vote has chosen (a seat), "you", or null when it is over. */
    judge(s) {
      if (s === verdict) return; verdict = s; if (busy) return;
      if (!s) return quiet(); if (s !== "you") aim(s); set({ dark: .74, red: .85, beam: s === "you" ? 0 : 1, pit: 0 });
    },
    /** The trapdoor. Ends when the chair is empty and the hatch is shut. */
    async fall(s, onSlam = () => {}) {
      const g = s.g; if (!g) { onSlam(); return; } busy++; cuts = []; fast = false; aim(s); tags.classList.add("is-falling"); document.body.classList.add("is-removing");
      try {
        set({ dark: .80, red: 1, beam: 1, pit: 1 }); g.hush(); g.feel("shock", 4); if (!calm) g.play("shock", .12); g.eyes = "table"; snd("stamp", true); jolt(3); await later(.62);
        if (calm) g.root.visible = false; else drop = { g, t: performance.now(), y: g.root.position.y, still: g.still?.position.y, size: g.root.scale.y };
        snd("flip"); await later(.72);
        goal.pit = 0; now.pit = .15; snd("clang"); jolt(9); onSlam(); await later(.12); goal.beam = .8; await later(1.25);
      } finally { drop = null; g.root.visible = false; if (!--busy) { tags.classList.remove("is-falling"); document.body.classList.remove("is-removing"); setTimeout(() => { if (alive && !busy && !verdict) quiet(); }, 350); } }
    },
    /** It is you: the light goes, the floor opens and the room flies upwards. */
    async you(onSlam = () => {}) {
      busy++; cuts = []; fast = false; set({ dark: .9, red: 1, beam: 0, pit: 0 }); snd("stamp", true); jolt(6); await later(.5); const c = stage.renderer.domElement;
      if (!calm) c.animate([{ transform: "translateY(0)" }, { transform: "translateY(-105%)" }], { duration: 520, easing: "cubic-bezier(.6, 0, .9, .5)", fill: "forwards" }).id = "fall";
      await later(calm ? .1 : .56); set({ dark: 1 }); now.dark = 1; onSlam(); await later(.4); busy--;
    },
    /** After you(): the room stands still again, for the view through the window. */
    rest() { for (const a of stage.renderer.domElement.getAnimations()) if (a.id === "fall") a.cancel(); if (!busy) { quiet(); Object.assign(now, goal); } },
    cut() { fast = true; const list = cuts; cuts = []; list.forEach((f) => f()); },
    tick(dt) {
      const e = 1 - Math.exp(-dt * (calm ? 60 : 5.5)), f = 1 - Math.exp(-dt * 11); for (const k in now) now[k] += (goal[k] - now[k]) * (k === "pit" || k === "beam" ? f : e);
      if (Math.abs(goal.dark - now.dark) < .002) now.dark = goal.dark; dim(base * (1 - now.dark)); room.red.value = now.red;
      beam.intensity = 62 * now.beam; cone.visible = now.beam > .01; cone.material.uniforms.k.value = .20 * now.beam; wash.intensity = 5.5 * now.red * now.dark; pit.intensity = 3.2 * now.pit; heat.material.opacity = .9 * now.pit; heat.visible = now.pit > .01;
      if (drop) { const t = (performance.now() - drop.t) / 1000, y = Math.min(2.2, 4.9 * t * t); drop.g.root.position.y = drop.y - y; if (drop.g.still) drop.g.still.position.y = drop.still + y / drop.size; }
    },
    dispose() { alive = false; this.cut(); document.body.classList.remove("is-removing"); heat.material.map.dispose(); }
  };
}

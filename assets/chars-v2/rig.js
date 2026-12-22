/*
 * BunkerRig: the drawn cartoon characters (style D, ink comic), built as a puppet so they can move.
 * Everything is vector, made in code: no image files.
 *
 *   const a = BunkerRig.create("cook");   // "hazmat" | "cook" | "guard"
 *   parent.append(a.el);
 *   a.look(-1..1)  a.talk(on)  a.vote(on)  a.shock()  a.stand(on)  a.turnAway(on)  a.walk(on)
 *
 * Frame: viewBox 0 0 300 780. The top 400 units are the seated framing that assets/room/seats.json
 * expects (head top ~12 %, forearms on the table line at y=296). Below that sit the hips and legs,
 * shown only when the character stands up (the body rises 150 units, feet land on the floor at y~621).
 */
(function (root) {
  const INK = "#1d1712";
  const SHADE = "rgba(24,16,10,.34)";
  const W = 300, H = 780;
  const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ------------------------------------------------------------ drawing helpers (style D, ink)
  let UID = 0;
  function kit(uid) {
    const a = (o) => Object.entries(o).map(([k, v]) => `${k}="${v}"`).join(" ");
    return {
      fill: (tag, o, fill, extra = "") => `<${tag} ${a(o)} fill="${fill}" stroke="${INK}" stroke-width="4.2" stroke-linejoin="round" ${extra}/>`,
      flat: (tag, o, fill) => `<${tag} ${a(o)} fill="${fill}"/>`,
      limb: (d, col, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 8.4}" stroke-linecap="round" stroke-linejoin="round"/>` +
                           `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
      shade: (d) => `<path d="${d}" fill="${SHADE}"/>`,
      hatch: (d) => `<path d="${d}" fill="url(#hatch-${uid})"/>`,
      line: (d, w = 3, col = INK) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`,
      defs: `<pattern id="hatch-${uid}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
               <line x1="0" y1="0" x2="0" y2="7" stroke="${INK}" stroke-width="1.7" opacity=".6"/></pattern>
             <filter id="wob-${uid}" x="-5%" y="-5%" width="110%" height="110%"><feTurbulence type="fractalNoise" baseFrequency=".03" numOctaves="2" seed="7" result="t"/>
               <feDisplacementMap in="SourceGraphic" in2="t" scale="2.6"/></filter>`,
    };
  }

  // ------------------------------------------------------------ shared body geometry
  const G = {
    torso: "M58 222C62 200 92 190 122 188L178 188C208 190 238 200 242 222L246 446L54 446Z",
    torsoShade: "M206 198C230 206 240 216 242 232L246 446L214 446C216 360 214 260 206 198Z",
    chinShade: "M106 196C122 207 178 207 194 196C184 213 116 213 106 196Z",
    neck: "M131 150L169 150L172 200L128 200Z",
    neckShade: "M131 150L169 150L170 172Q150 184 130 172Z",
    // arms resting on the table
    restUpL: "M86 214C66 236 62 264 72 286", restLoL: "M72 286L126 286",
    restUpR: "M214 214C234 236 238 264 228 286", restLoR: "M228 286L174 286",
    // arms hanging (standing)
    hangUpL: "M84 214C68 250 62 280 64 312", hangLoL: "M64 312C62 340 62 368 66 396",
    hangUpR: "M216 214C232 250 238 280 236 312", hangLoR: "M236 312C238 340 238 368 234 396",
    // right arm raised (vote)
    raiseUp: "M214 214C238 202 252 184 256 160", raiseLo: "M256 160C258 140 258 122 256 104",
    head: { cx: 150, cy: 118, rx: 54, ry: 60 },
    headShade: "M172 64C197 80 208 104 204 132C200 160 184 176 160 180C180 160 190 136 188 112C186 92 182 78 172 64Z",
    legL: "M124 436L120 600L118 752", legR: "M176 436L180 600L182 752",
  };

  // ------------------------------------------------------------ characters
  const CAST = {
    hazmat: {
      skin: "#2f312c", sleeve: "#7f876b", sleeve2: "#7f876b", leg: "#757d62", shoe: "#2a2c27", masked: true,
      torso(k) {
        return k.fill("path", { d: G.torso }, "#7f876b") + k.shade(G.torsoShade) + k.hatch(G.torsoShade) +
          k.line("M150 206L150 446", 3, "#545b45") + k.fill("rect", { x: 176, y: 236, width: 34, height: 28, rx: 3 }, "#7f876b") +
          k.line("M120 198q-5 18 2 32M180 198q5 18 -2 32", 3, "#545b45") +
          k.fill("rect", { x: 60, y: 420, width: 180, height: 24, rx: 4 }, "#5f6650");
      },
      torsoBack(k) {
        return k.fill("path", { d: G.torso }, "#7f876b") + k.shade(G.torsoShade) + k.line("M150 206L150 446", 3, "#545b45") +
          k.fill("rect", { x: 60, y: 420, width: 180, height: 24, rx: 4 }, "#5f6650");
      },
      head(k) {
        return `<g class="r-hood">` +
          k.fill("path", { d: "M82 150C76 76 110 44 150 44C190 44 224 76 218 150C216 178 202 196 186 202L114 202C98 196 84 178 82 150Z" }, "#7f876b") +
          k.shade("M176 52C206 66 222 98 218 150C216 178 202 196 186 202L176 202C196 180 204 150 202 118C200 90 192 68 176 52Z") +
          k.line("M150 46L150 70", 3, "#545b45") + `</g>` +
          `<g class="r-face">` +
          k.fill("ellipse", { cx: 150, cy: 130, rx: 46, ry: 52 }, "#2c2e2a") +
          `<g class="r-eyes">` +
          k.fill("circle", { cx: 129, cy: 120, r: 16 }, "#30403d") + k.fill("circle", { cx: 171, cy: 120, r: 16 }, "#30403d") +
          `<circle cx="129" cy="120" r="16" fill="none" stroke="#a7a999" stroke-width="5"/><circle cx="171" cy="120" r="16" fill="none" stroke="#a7a999" stroke-width="5"/>` +
          `<ellipse class="r-glint" cx="123" cy="114" rx="5.5" ry="3.2" fill="rgba(255,236,190,.85)" transform="rotate(-30 123 114)"/>` +
          `<ellipse class="r-glint" cx="165" cy="114" rx="5.5" ry="3.2" fill="rgba(255,236,190,.85)" transform="rotate(-30 165 114)"/></g>` +
          k.fill("circle", { cx: 150, cy: 150, r: 11 }, "#3b3e37") +
          k.fill("path", { d: "M131 160h38v24a8 8 0 0 1-8 8h-22a8 8 0 0 1-8-8z" }, "#545a4e") +
          k.line("M134 168h32M134 176h32M134 184h32", 2.6, "#3b4037") + `</g>`;
      },
      headBack(k) {
        return k.fill("path", { d: "M82 150C76 76 110 44 150 44C190 44 224 76 218 150C216 178 202 196 186 202L114 202C98 196 84 178 82 150Z" }, "#7f876b") +
          k.shade("M176 52C206 66 222 98 218 150C216 178 202 196 186 202L176 202C196 180 204 150 202 118C200 90 192 68 176 52Z") +
          k.line("M150 46L150 196", 3, "#545b45") + k.line("M118 150q32 14 64 0", 3, "#545b45");
      },
    },

    cook: {
      skin: "#c98f68", sleeve: "#ece5d4", sleeve2: "#c98f68", leg: "#3d3c3a", shoe: "#1f1d1b", hair: "#231a16",
      torso(k) {
        return k.fill("path", { d: G.torso }, "#ece5d4") + k.shade(G.torsoShade) +
          k.shade(G.chinShade) + k.fill("path", { d: "M122 186L150 208L178 186L180 198L150 220L120 198Z" }, "#ece5d4") +
          k.fill("path", { d: "M116 240L184 240L196 446L104 446Z" }, "#a8946a") + k.hatch("M170 240L184 240L196 446L178 446Z") +
          k.line("M120 242L136 196M180 242L164 196", 6, "#6e5f40") +
          `<ellipse cx="134" cy="300" rx="7" ry="4" fill="rgba(80,55,30,.4)"/><ellipse cx="170" cy="334" rx="9" ry="5" fill="rgba(80,55,30,.4)"/>` +
          k.fill("circle", { cx: 134, cy: 228, r: 4.5 }, "#b9ae95") + k.fill("circle", { cx: 166, cy: 228, r: 4.5 }, "#b9ae95");
      },
      torsoBack(k) {
        return k.fill("path", { d: G.torso }, "#ece5d4") + k.shade(G.torsoShade) + k.line("M150 200L150 446", 3, "#c7bea9") +
          k.line("M104 404C130 398 170 398 196 404", 5, "#6e5f40") +
          k.fill("path", { d: "M150 402C136 390 124 392 126 404C128 414 140 412 150 404C160 412 172 414 174 404C176 392 164 390 150 402Z" }, "#a8946a") +
          k.line("M146 406L134 438M154 406L166 438", 5, "#6e5f40");
      },
      head(k) {
        return k.fill("path", { d: "M194 132C214 150 218 172 206 190L192 176C200 162 198 148 188 140Z" }, "#37496a") +
          k.fill("circle", { cx: 97, cy: 126, r: 10 }, "#c98f68") + k.fill("circle", { cx: 203, cy: 126, r: 10 }, "#c98f68") +
          k.fill("ellipse", G.head, "#c98f68") + k.shade(G.headShade) +
          `<g class="r-face">` + face(k, "#231a16", "#7a3b30", { cheeks: true }) + `</g>` +
          k.fill("path", { d: "M98 118C98 92 116 78 150 78C184 78 202 92 202 118L202 150C196 132 196 114 188 104C172 98 160 100 150 106C140 100 128 98 112 104C104 114 104 132 98 150Z" }, "#231a16") +
          k.fill("path", { d: "M92 120C88 70 118 46 150 46C182 46 212 70 208 120C200 102 182 90 150 90C118 90 100 102 92 120Z" }, "#4a6283") +
          k.shade("M168 50C192 58 208 80 208 120C202 108 196 100 186 94C184 76 178 60 168 50Z") + k.hatch("M168 50C192 58 208 80 208 120C202 108 196 100 186 94C184 76 178 60 168 50Z");
      },
      headBack(k) {
        return k.fill("circle", { cx: 97, cy: 126, r: 10 }, "#c98f68") + k.fill("circle", { cx: 203, cy: 126, r: 10 }, "#c98f68") +
          k.fill("ellipse", G.head, "#231a16") +
          k.fill("path", { d: "M92 132C88 72 118 46 150 46C182 46 212 72 208 132C190 148 110 148 92 132Z" }, "#4a6283") +
          k.shade("M168 50C192 58 208 80 208 132C200 138 194 140 186 142C190 110 182 70 168 50Z") +
          k.fill("path", { d: "M150 140C136 132 128 140 136 150C142 156 148 150 150 146C152 150 158 156 164 150C172 140 164 132 150 140Z" }, "#37496a") +
          k.fill("path", { d: "M146 150L136 188L150 180L162 190L154 150Z" }, "#37496a");
      },
    },

    guard: {
      skin: "#c69173", sleeve: "#727b67", sleeve2: "#727b67", leg: "#646d5a", shoe: "#1b1a18", hair: "#bdb8ad",
      torso(k) {
        return k.fill("path", { d: G.torso }, "#727b67") + k.shade(G.torsoShade) + k.hatch(G.torsoShade) + k.shade(G.chinShade) +
          k.fill("path", { d: "M120 186L150 214L180 186L186 200L150 228L114 200Z" }, "#727b67") +
          k.fill("path", { d: "M78 204L118 196L120 210L82 220Z" }, "#5b6352") + k.fill("path", { d: "M222 204L182 196L180 210L218 220Z" }, "#5b6352") +
          k.line("M96 207l14-3M190 204l14 3", 2.6, "#c89a46") +
          k.line("M150 228L150 446", 3, "#4f5747") +
          [244, 280, 316, 352].map((y) => k.fill("circle", { cx: 160, cy: y, r: 4.6 }, "#c89a46")).join("") +
          k.fill("path", { d: "M90 262h40v6c0 10-40 10-40 0z" }, "#6a735e") + k.fill("path", { d: "M170 262h40v6c0 10-40 10-40 0z" }, "#6a735e") +
          k.line("M132 214C128 250 140 290 156 300", 2.4, "#2b2620") + k.fill("rect", { x: 150, y: 296, width: 16, height: 9, rx: 3 }, "#a8a8a0") +
          k.fill("rect", { x: 56, y: 418, width: 188, height: 26, rx: 3 }, "#4a3a2a") + k.fill("rect", { x: 140, y: 418, width: 22, height: 26, rx: 3 }, "#c89a46");
      },
      torsoBack(k) {
        return k.fill("path", { d: G.torso }, "#727b67") + k.shade(G.torsoShade) +
          k.fill("path", { d: "M78 204L118 196L120 210L82 220Z" }, "#5b6352") + k.fill("path", { d: "M222 204L182 196L180 210L218 220Z" }, "#5b6352") +
          k.line("M150 196L150 418", 3, "#4f5747") + k.fill("rect", { x: 56, y: 418, width: 188, height: 26, rx: 3 }, "#4a3a2a");
      },
      head(k) {
        return k.fill("circle", { cx: 96, cy: 128, r: 11 }, "#c69173") + k.fill("circle", { cx: 204, cy: 128, r: 11 }, "#c69173") +
          k.fill("ellipse", { cx: 150, cy: 122, rx: 55, ry: 60 }, "#c69173") + k.shade(G.headShade) +
          k.fill("path", { d: "M96 110C96 132 100 146 104 154L110 116Z" }, "#bdb8ad") + k.fill("path", { d: "M204 110C204 132 200 146 196 154L190 116Z" }, "#bdb8ad") +
          `<g class="r-face">` + face(k, "#9c968a", "#6c3a2e", { brows: "heavy", wrinkles: true, moustache: true }) + `</g>` +
          // cap
          k.fill("path", { d: "M84 86C80 56 112 38 150 38C188 38 222 56 216 86C200 96 100 96 84 86Z" }, "#727b67") + k.shade("M182 42C204 50 220 66 216 86C208 90 200 92 190 93C196 74 192 56 182 42Z") +
          k.fill("rect", { x: 96, y: 82, width: 108, height: 18, rx: 4 }, "#3e3a30") + k.fill("circle", { cx: 150, cy: 90, r: 6 }, "#c89a46") +
          k.fill("path", { d: "M98 98C112 92 188 92 202 98C196 112 104 112 98 98Z" }, "#1d1a16");
      },
      headBack(k) {
        return k.fill("circle", { cx: 96, cy: 128, r: 11 }, "#c69173") + k.fill("circle", { cx: 204, cy: 128, r: 11 }, "#c69173") +
          k.fill("ellipse", { cx: 150, cy: 122, rx: 55, ry: 60 }, "#c69173") +
          k.fill("path", { d: "M96 100C96 140 110 170 150 174C190 170 204 140 204 100Z" }, "#bdb8ad") + k.line("M118 156q32 10 64 0", 2.4, "#8e897e") +
          k.fill("path", { d: "M84 86C80 56 112 38 150 38C188 38 222 56 216 86C200 96 100 96 84 86Z" }, "#727b67") +
          k.fill("rect", { x: 96, y: 82, width: 108, height: 18, rx: 4 }, "#3e3a30");
      },
    },
  };

  // eyes, brows, nose, mouth; groups the rig animates
  function face(k, browCol, lip, o = {}) {
    const eye = (x) => `<path d="M${x - 11} 122Q${x} 112 ${x + 11} 122Q${x} 130 ${x - 11} 122Z" fill="#f4eedf" stroke="${INK}" stroke-width="2.8"/>` +
      `<circle class="r-pupil" cx="${x}" cy="122" r="4.2" fill="${INK}"/>`;
    const bw = o.brows === "heavy" ? 7 : 4.4;
    return `<g class="r-eyes">${eye(128)}${eye(172)}</g>` +
      `<g class="r-brows">${k.line(o.brows === "heavy" ? "M110 104Q126 96 142 104" : "M114 106Q127 99 140 105", bw, browCol)}` +
      `${k.line(o.brows === "heavy" ? "M158 104Q174 96 190 104" : "M160 105Q173 99 186 106", bw, browCol)}</g>` +
      k.line("M150 126Q143 141 153 143", 3) +
      (o.cheeks ? `<ellipse cx="116" cy="145" rx="9" ry="5" fill="rgba(214,104,82,.3)"/><ellipse cx="184" cy="145" rx="9" ry="5" fill="rgba(214,104,82,.3)"/>` : "") +
      (o.wrinkles ? k.line("M112 136q4 6 2 12M188 136q-4 6 -2 12M132 92q18 -5 36 0", 2.2, "#8a5a44") : "") +
      `<g class="r-mouth-closed">${k.line("M138 160Q150 164 162 160", 3.6, lip)}</g>` +
      `<g class="r-mouth-open"><ellipse cx="150" cy="161" rx="8.5" ry="6.5" fill="#4d221c" stroke="${INK}" stroke-width="2.4"/></g>` +
      `<g class="r-mouth-o"><ellipse cx="150" cy="163" rx="6" ry="8.5" fill="#4d221c" stroke="${INK}" stroke-width="2.4"/></g>` +
      (o.moustache ? k.fill("path", { d: "M150 147C138 143 120 148 116 162C126 158 138 156 150 156C162 156 174 158 184 162C180 148 162 143 150 147Z" }, "#bdb8ad") : "");
  }

  // ------------------------------------------------------------ assembly
  function svgFor(who, uid, wobble) {
    const c = CAST[who], k = kit(uid);
    const hand = (cx, cy) => k.fill("ellipse", { cx, cy, rx: 15, ry: 13 }, c.masked ? "#2f312c" : c.skin);
    const handCol = c.masked ? "#2f312c" : c.skin;
    const cuff = (x) => (c.sleeve2 !== c.sleeve ? k.fill("ellipse", { cx: x, cy: 282, rx: 16, ry: 10 }, c.sleeve) : "");
    const restL = k.limb(G.restLoL, c.sleeve2, 28) + k.limb(G.restUpL, c.sleeve, 36) + cuff(74) + k.fill("ellipse", { cx: 138, cy: 284, rx: 19, ry: 14 }, handCol);
    const restR = k.limb(G.restLoR, c.sleeve2, 28) + k.limb(G.restUpR, c.sleeve, 36) + cuff(226) + k.fill("ellipse", { cx: 163, cy: 285, rx: 19, ry: 14 }, handCol);
    const hangL = k.limb(G.hangLoL, c.sleeve2, 26) + k.limb(G.hangUpL, c.sleeve, 34) + hand(66, 406);
    const hangR = k.limb(G.hangLoR, c.sleeve2, 26) + k.limb(G.hangUpR, c.sleeve, 34) + hand(234, 406);
    const raised = k.limb(G.raiseLo, c.sleeve2, 26) + k.limb(G.raiseUp, c.sleeve, 34) +
      k.fill("path", { d: "M244 104C240 86 246 72 256 70C266 72 272 86 268 104Z" }, c.masked ? "#2f312c" : c.skin) +
      k.fill("ellipse", { cx: 241, cy: 100, rx: 6, ry: 10, transform: "rotate(-30 241 100)" }, c.masked ? "#2f312c" : c.skin);
    const leg = (d, x) => k.limb(d, c.leg, 42) + k.fill("path", { d: `M${x - 22} 774C${x - 22} 756 ${x - 10} 750 ${x} 750C${x + 16} 750 ${x + 26} 760 ${x + 26} 774Z` }, c.shoe);
    return `<svg class="rig rig--${who}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" overflow="visible">
      <defs>${k.defs}</defs>
      <g class="r-turn" style="transform-origin:150px 400px"><g class="r-bob"><g class="r-rise" ${wobble ? `filter="url(#wob-${uid})"` : ""}>
        <g class="r-legs">
          <g class="r-leg r-leg--l" style="transform-origin:124px 436px">${leg(G.legL, 116)}</g>
          <g class="r-leg r-leg--r" style="transform-origin:176px 436px">${leg(G.legR, 184)}</g>
        </g>
        <g class="r-breathe" style="transform-origin:150px 446px">
          <g class="r-front">${k.fill("path", { d: G.neck }, c.masked ? "#7f876b" : c.skin)}${k.shade(G.neckShade)}${c.torso(k)}</g>
          <g class="r-back">${k.fill("path", { d: G.neck }, c.masked ? "#7f876b" : c.skin)}${c.torsoBack(k)}</g>
          <g class="r-arms-rest r-arm-rest--r r-front">${restR}</g>
          <g class="r-arms-rest r-arm-rest--l r-front">${restL}</g>
          <g class="r-arm-hang r-arm-hang--l" style="transform-origin:84px 214px">${hangL}</g>
          <g class="r-arm-hang r-arm-hang--r" style="transform-origin:216px 214px">${hangR}</g>
          <g class="r-arm-raise" style="transform-origin:216px 214px">${raised}</g>
          <g class="r-head" style="transform-origin:150px 200px"><g class="r-nod" style="transform-origin:150px 200px">
            <g class="r-front">${c.head(k)}</g><g class="r-back">${c.headBack(k)}</g>
          </g></g>
        </g>
      </g></g></g></svg>`;
  }

  function create(who, opts = {}) {
    const uid = `r${++UID}`;
    const el = document.createElement("div");
    el.className = "rig-actor";
    el.style.setProperty("--d", `-${(Math.random() * 5).toFixed(2)}s`);
    el.innerHTML = svgFor(who, uid, !!opts.wobble);
    const svg = el.firstElementChild, q = (s) => svg.querySelector(s);
    const head = q(".r-head"), faces = svg.querySelectorAll(".r-face");
    const state = { look: 0, target: null, talking: false, timers: {} };
    const masked = !!CAST[who].masked;

    function setLook(x) {
      x = Math.max(-1, Math.min(1, x));
      if (Math.abs(x - state.look) < 0.04) return;
      state.look = x;
      head.style.rotate = `${(x * 9).toFixed(2)}deg`;
      head.style.translate = `${(x * 8).toFixed(1)}px 0`;
      faces.forEach((f) => { f.style.translate = `${(x * 14).toFixed(1)}px 0`; });
    }
    // with no one to look at, glance around now and then
    function idle() {
      if (state.target === null && !reduce) setLook(Math.random() < 0.45 ? 0 : (Math.random() * 2 - 1) * 0.8);
      state.timers.idle = setTimeout(idle, 1800 + Math.random() * 3800);
    }
    function blink() {
      if (!masked && !reduce) {
        el.classList.add("is-blink"); setTimeout(() => el.classList.remove("is-blink"), 120);
        if (Math.random() < 0.18) setTimeout(() => { el.classList.add("is-blink"); setTimeout(() => el.classList.remove("is-blink"), 110); }, 250);
      }
      state.timers.blink = setTimeout(blink, 2000 + Math.random() * 4200);
    }
    function mouth() {
      if (!state.talking) return;
      el.classList.toggle("is-mouth");
      state.timers.mouth = setTimeout(mouth, 90 + Math.random() * 170);
    }
    state.timers.idle = setTimeout(idle, Math.random() * 2500);
    state.timers.blink = setTimeout(blink, 500 + Math.random() * 3000);

    const api = {
      el, who,
      look(x) { state.target = x; if (x === null) return; setLook(x); },
      talk(on) {
        state.talking = !!on && !masked; el.classList.toggle("is-talking", !!on);
        clearTimeout(state.timers.mouth); el.classList.remove("is-mouth");
        if (state.talking && !reduce) mouth();
      },
      vote(on) { el.classList.toggle("is-voting", !!on); },
      shock() {
        el.classList.remove("is-shock"); void el.offsetWidth; el.classList.add("is-shock");
        clearTimeout(state.timers.shock); state.timers.shock = setTimeout(() => el.classList.remove("is-shock"), 1300);
      },
      stand(on) { el.classList.toggle("is-standing", !!on); },
      turnAway(on) {
        // squash to a sliver, swap front and back, open up again
        el.classList.add("is-turning");
        setTimeout(() => { el.classList.toggle("is-back", !!on); }, reduce ? 0 : 160);
        setTimeout(() => el.classList.remove("is-turning"), reduce ? 0 : 330);
      },
      walk(on) { el.classList.toggle("is-walking", !!on); },
      reset() { ["is-standing", "is-back", "is-walking", "is-voting", "is-shock", "is-talking"].forEach((c) => el.classList.remove(c)); state.talking = false; },
      destroy() { Object.values(state.timers).forEach(clearTimeout); el.remove(); },
    };
    return api;
  }

  root.BunkerRig = { create, cast: Object.keys(CAST), frame: { width: W, height: H, seated: 400 } };
})(typeof window !== "undefined" ? window : globalThis);

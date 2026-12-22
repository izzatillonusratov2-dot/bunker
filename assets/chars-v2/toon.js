/*
 * BUNKER v2 cartoon characters, drawn by hand as SVG (no AI images).
 * One skeleton, four rendering styles (A-D) for the owner to choose from.
 *
 *   BunkerToon.svg(style, who, uid) -> SVG string
 *     style: "A" flat | "B" outline | "C" paper | "D" ink
 *     who:   "hazmat" | "cook"
 *
 * Frame: viewBox 0 0 300 400 (3:4). Head top ~14%, forearms on the table line at y=296 (74%),
 * the same framing as assets/room/seats.json expects. Parts are grouped for animation:
 *   .ch-body (breathing) > .ch-head (glances, nods) > .ch-eyes (blinks), .mouth-open / .mouth-closed (talk)
 */
(function (root) {
  const INK = "#1f1a15";

  // ---------------------------------------------------------------- palettes
  const PAL = {
    skin: "#c98f68", skinShade: "#a66f4e", hair: "#231a16", scarf: "#4a6283", scarfShade: "#37496a",
    jacket: "#ebe4d3", jacketShade: "#c7bea9", apron: "#a8946a", apronShade: "#86744f", button: "#b9ae95",
    lip: "#7a3b30", mouth: "#4d221c", cheek: "rgba(214,104,82,.28)",
    suit: "#7d846a", suitShade: "#5f6650", rubber: "#2c2e2a", rubber2: "#3b3e37", glove: "#30322e",
    rim: "#a7a999", glass: "#30403d", can: "#545a4e", canDark: "#3b4037",
  };
  const PAPER = Object.assign({}, PAL, { skin: "#d29c76", suit: "#87906f", jacket: "#f1ebdc", scarf: "#55709a" });
  const MUTED = Object.assign({}, PAL, { skin: "#cf9f7c", suit: "#858a70", scarf: "#5a6d86", apron: "#b29f78", jacket: "#efe8d8" });

  // ---------------------------------------------------------------- shared geometry
  const G = {
    torso: "M58 222C62 200 92 190 122 188L178 188C208 190 238 200 242 222L250 400L50 400Z",
    torsoShade: "M204 200C228 206 240 214 242 230L250 400L212 400C214 320 212 250 204 200Z",
    underChin: "M104 196C120 206 180 206 196 196C186 212 114 212 104 196Z",
    neck: "M131 150L169 150L172 200L128 200Z",
    neckShade: "M131 150L169 150L170 170Q150 182 130 170Z",
    armUpL: "M84 214C66 236 62 264 72 286",
    armUpR: "M216 214C234 236 238 264 228 286",
    foreL: "M72 286L128 286",
    foreR: "M228 286L172 286",
    head: { cx: 150, cy: 118, rx: 54, ry: 60 },
    headShade: "M170 64C196 78 208 104 204 130C200 158 184 174 162 178C180 160 190 136 188 112C186 92 182 76 170 64Z",
    // cook
    hair: "M98 118C98 92 116 78 150 78C184 78 202 92 202 118L202 152C196 134 196 114 188 104C172 98 160 100 150 106C140 100 128 98 112 104C104 114 104 134 98 152Z",
    scarf: "M92 120C88 70 118 46 150 46C182 46 212 70 208 120C200 102 182 90 150 90C118 90 100 102 92 120Z",
    scarfShade: "M168 50C192 58 208 80 208 120C202 108 196 100 186 94C184 76 178 60 168 50Z",
    scarfTail: "M194 132C214 150 218 172 206 190L192 176C200 162 198 148 188 140Z",
    collar: "M122 186L150 208L178 186L180 198L150 220L120 198Z",
    apron: "M116 240L184 240L198 400L102 400Z",
    apronShade: "M170 240L184 240L198 400L176 400Z",
    straps: "M120 242L136 196M180 242L164 196",
    jacketLine: "M150 220L150 400",
    stains: [[134, 300, 7, 4], [170, 330, 9, 5], [126, 356, 6, 4]],
    // hazmat
    hood: "M82 150C76 76 110 44 150 44C190 44 224 76 218 150C216 178 202 196 186 202L114 202C98 196 84 178 82 150Z",
    hoodShade: "M176 52C206 66 222 98 218 150C216 178 202 196 186 202L176 202C196 180 204 150 202 118C200 90 192 68 176 52Z",
    hoodSeam: "M150 46L150 70",
    cords: "M120 198q-5 18 2 32M180 198q5 18 -2 32",
    zip: "M150 206L150 400",
    pocket: "M176 236h34v28h-34z",
  };

  // ---------------------------------------------------------------- style renderers
  // Each style decides how a filled shape, a limb (thick stroke), eyes and shading look.
  function makeStyle(style, uid) {
    const id = (n) => `${n}-${uid}`;
    const attrs = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null).map(([k, v]) => `${k}="${v}"`).join(" ");
    const S = { defs: "", pal: PAL, rootAttrs: "" };

    if (style === "A") {            // Flat: no outlines, two tones, dot eyes
      S.pal = MUTED;
      S.shape = (tag, a, fill) => `<${tag} ${attrs(Object.assign({}, a, { fill }))}/>`;
      S.limb = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      S.shade = (d, a = 0.2) => `<path d="${d}" fill="rgba(45,28,14,${a})"/>`;
      S.line = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
      S.eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="4.6" ry="6.2" fill="${INK}"/>`;
      S.light = `<ellipse cx="136" cy="74" rx="26" ry="8" fill="rgba(255,240,210,.22)"/>`;
    }
    if (style === "B") {            // Bold outline cartoon
      const sw = 5;
      S.shape = (tag, a, fill) => `<${tag} ${attrs(Object.assign({}, a, { fill, stroke: INK, "stroke-width": sw, "stroke-linejoin": "round" }))}/>`;
      S.limb = (d, col, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + sw * 2}" stroke-linecap="round" stroke-linejoin="round"/>` +
                              `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      S.shade = (d, a = 0.22) => `<path d="${d}" fill="rgba(35,20,8,${a})"/>`;
      S.line = (d, col, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 0.5}" stroke-linecap="round"/>`;
      S.eye = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="9.5" ry="10.5" fill="#fbf6ea" stroke="${INK}" stroke-width="3"/>` +
                        `<circle cx="${x + 1}" cy="${y + 1.5}" r="5" fill="${INK}"/><circle cx="${x + 2.6}" cy="${y - 0.6}" r="1.6" fill="#fff"/>`;
      S.light = `<path d="M118 72C128 62 144 58 158 60" fill="none" stroke="rgba(255,245,220,.55)" stroke-width="5" stroke-linecap="round"/>`;
    }
    if (style === "C") {            // Paper cut-out: torn edges, each piece casts a small shadow, grain
      S.pal = PAPER;
      S.defs = `
        <filter id="${id("cut")}" x="-10%" y="-10%" width="120%" height="125%">
          <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3" result="t"/>
          <feDisplacementMap in="SourceGraphic" in2="t" scale="3.2" result="d"/>
          <feDropShadow in="d" dx="0" dy="2.2" stdDeviation="1.4" flood-color="#1b130b" flood-opacity=".45"/>
        </filter>
        <filter id="${id("grain")}"><feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="8" result="n"/>
          <feColorMatrix in="n" values="0 0 0 0 .2  0 0 0 0 .15  0 0 0 0 .1  0 0 0 .55 -.18" result="g"/>
          <feComposite in="g" in2="SourceAlpha" operator="in" result="gi"/>
          <feBlend in="SourceGraphic" in2="gi" mode="multiply"/></filter>`;
      const f = `url(#${id("cut")})`;
      S.rootAttrs = `filter="url(#${id("grain")})"`;
      S.shape = (tag, a, fill) => `<${tag} ${attrs(Object.assign({}, a, { fill, filter: f }))}/>`;
      S.limb = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" filter="${f}"/>`;
      S.shade = (d, a = 0.22) => `<path d="${d}" fill="rgba(40,26,12,${a * 0.9})" filter="${f}"/>`;
      S.line = (d, col, w) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`;
      S.eye = (x, y) => `<circle cx="${x}" cy="${y}" r="6" fill="#f6f0e2" filter="${f}"/><circle cx="${x}" cy="${y + 1}" r="3.6" fill="${INK}"/>`;
      S.light = "";
    }
    if (style === "D") {            // Ink comic: hand-inked contours, hatched shadows
      S.pal = MUTED;
      S.defs = `
        <pattern id="${id("hatch")}" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
          <line x1="0" y1="0" x2="0" y2="7" stroke="${INK}" stroke-width="1.6" opacity=".7"/></pattern>
        <filter id="${id("wobble")}"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="2" seed="5" result="t"/>
          <feDisplacementMap in="SourceGraphic" in2="t" scale="2.4"/></filter>`;
      S.rootAttrs = `filter="url(#${id("wobble")})"`;
      S.shape = (tag, a, fill) => `<${tag} ${attrs(Object.assign({}, a, { fill, stroke: INK, "stroke-width": 3, "stroke-linejoin": "round" }))}/>`;
      S.limb = (d, col, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${w + 6}" stroke-linecap="round" stroke-linejoin="round"/>` +
                              `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
      S.shade = (d) => `<path d="${d}" fill="url(#${id("hatch")})"/>`;
      S.line = (d, col, w) => `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${Math.max(2.4, w - 0.6)}" stroke-linecap="round"/>`;
      S.eye = (x, y) => `<path d="M${x - 10} ${y}Q${x} ${y - 9} ${x + 10} ${y}Q${x} ${y + 7} ${x - 10} ${y}Z" fill="#f4eedf" stroke="${INK}" stroke-width="2.6"/>` +
                        `<circle cx="${x}" cy="${y}" r="3.8" fill="${INK}"/>`;
      S.light = "";
    }
    return S;
  }

  // ---------------------------------------------------------------- characters
  function cook(S) {
    const p = S.pal, H = G.head;
    return `
    <g class="ch-body">
      ${S.shape("path", { d: G.scarfTail }, p.scarfShade)}
      ${S.shape("path", { d: G.neck }, p.skin)}
      ${S.shade(G.neckShade, 0.28)}
      ${S.shape("path", { d: G.torso }, p.jacket)}
      ${S.shade(G.torsoShade, 0.16)}
      ${S.shade(G.underChin, 0.22)}
      ${S.shape("path", { d: G.collar }, p.jacket)}
      ${S.shape("path", { d: G.apron }, p.apron)}
      ${S.shade(G.apronShade, 0.16)}
      ${S.line(G.straps, p.apronShade, 6)}
      ${G.stains.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="rgba(80,55,30,.35)"/>`).join("")}
      ${[[134, 214], [166, 214]].map(([x, y]) => S.shape("circle", { cx: x, cy: y + 14, r: 4.5 }, p.button)).join("")}
      ${S.limb(G.foreL, p.skin, 28)}${S.limb(G.foreR, p.skin, 28)}
      ${S.limb(G.armUpL, p.jacket, 36)}${S.limb(G.armUpR, p.jacket, 36)}
      ${S.shape("ellipse", { cx: 74, cy: 280, rx: 17, ry: 10 }, p.jacket)}
      ${S.shape("ellipse", { cx: 226, cy: 280, rx: 17, ry: 10 }, p.jacket)}
      ${S.shape("ellipse", { cx: 138, cy: 284, rx: 19, ry: 14 }, p.skin)}
      ${S.shape("ellipse", { cx: 163, cy: 285, rx: 19, ry: 14 }, p.skin)}
      ${S.line("M151 276q6 8 0 18", p.skinShade, 2.6)}
      <path d="M164 280l10 -2" stroke="rgba(190,90,80,.6)" stroke-width="2.4" stroke-linecap="round"/>
      <g class="ch-head">
        ${S.shape("circle", { cx: 97, cy: 126, r: 10 }, p.skin)}
        ${S.shape("circle", { cx: 203, cy: 126, r: 10 }, p.skin)}
        ${S.shape("ellipse", H, p.skin)}
        ${S.shade(G.headShade, 0.2)}
        ${S.shape("path", { d: G.hair }, p.hair)}
        ${S.shape("path", { d: G.scarf }, p.scarf)}
        ${S.shade(G.scarfShade, 0.2)}
        ${S.light}
        ${S.line("M114 106Q127 99 140 105", p.hair, 4.4)}${S.line("M160 105Q173 99 186 106", p.hair, 4.4)}
        <g class="ch-eyes">${S.eye(128, 122)}${S.eye(172, 122)}</g>
        ${S.line("M150 126Q143 141 153 143", p.skinShade, 3)}
        <ellipse cx="117" cy="145" rx="9" ry="5" fill="${p.cheek}"/><ellipse cx="183" cy="145" rx="9" ry="5" fill="${p.cheek}"/>
        <g class="mouth-closed">${S.line("M138 159Q150 163 162 159", p.lip, 3.6)}</g>
        <g class="mouth-open"><ellipse cx="150" cy="161" rx="8.5" ry="6" fill="${p.mouth}"/></g>
      </g>
    </g>`;
  }

  function hazmat(S) {
    const p = S.pal;
    return `
    <g class="ch-body">
      ${S.shape("path", { d: G.torso }, p.suit)}
      ${S.shade(G.torsoShade, 0.2)}
      ${S.line(G.zip, p.suitShade, 3)}
      ${S.shape("path", { d: G.pocket }, p.suit)}
      ${S.limb(G.foreL, p.suit, 32)}${S.limb(G.foreR, p.suit, 32)}
      ${S.limb(G.armUpL, p.suit, 38)}${S.limb(G.armUpR, p.suit, 38)}
      ${S.shape("ellipse", { cx: 138, cy: 285, rx: 20, ry: 15 }, p.glove)}
      ${S.shape("ellipse", { cx: 163, cy: 286, rx: 20, ry: 15 }, p.glove)}
      <g class="ch-head">
        ${S.shape("path", { d: G.hood }, p.suit)}
        ${S.shade(G.hoodShade, 0.2)}
        ${S.line(G.hoodSeam, p.suitShade, 3)}
        ${S.line(G.cords, p.suitShade, 3)}
        ${S.shape("ellipse", { cx: 150, cy: 130, rx: 46, ry: 52 }, p.rubber)}
        ${S.shape("circle", { cx: 129, cy: 120, r: 16 }, p.glass)}
        ${S.shape("circle", { cx: 171, cy: 120, r: 16 }, p.glass)}
        <circle cx="129" cy="120" r="16" fill="none" stroke="${p.rim}" stroke-width="5"/>
        <circle cx="171" cy="120" r="16" fill="none" stroke="${p.rim}" stroke-width="5"/>
        <g class="ch-glint"><ellipse cx="123" cy="114" rx="5.5" ry="3.2" fill="rgba(255,236,190,.85)" transform="rotate(-30 123 114)"/>
        <ellipse cx="165" cy="114" rx="5.5" ry="3.2" fill="rgba(255,236,190,.85)" transform="rotate(-30 165 114)"/></g>
        ${S.shape("circle", { cx: 150, cy: 150, r: 11 }, p.rubber2)}
        ${S.shape("path", { d: "M131 160h38v24a8 8 0 0 1-8 8h-22a8 8 0 0 1-8-8z" }, p.can)}
        ${S.line("M134 168h32M134 176h32M134 184h32", p.canDark, 2.6)}
        <g class="mouth-closed"></g><g class="mouth-open"></g>
      </g>
    </g>`;
  }

  function svg(style, who, uid = Math.random().toString(36).slice(2, 8)) {
    const S = makeStyle(style, uid);
    const body = who === "cook" ? cook(S) : hazmat(S);
    return `<svg class="toon toon--${style}" viewBox="0 0 300 400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `<defs>${S.defs}</defs><g ${S.rootAttrs}>${body}</g></svg>`;
  }

  root.BunkerToon = { svg, styles: { A: "Flat", B: "Bold outline", C: "Paper cut-out", D: "Ink comic" } };
})(typeof window !== "undefined" ? window : globalThis);

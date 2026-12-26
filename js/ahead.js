/*
 * BUNKER — what is loaded when. First the buttons, then the hall in 3D, then what the table will need, the background sounds last:
 * they are big, and on a slow line they used to keep everybody waiting for the people.
 *   BUNKER_AHEAD.hall()     the parts of the 3D hall are asked for all at once instead of one after the other
 *   BUNKER_AHEAD.table()    while people wait in the lobby the pictures of the room come in, one at a time; ends when they are here
 */
(function (root) {
  "use strict";
  const at = (p) => new URL(p, document.baseURI).href;
  let hall = false, table = null;
  function modules(list) {
    for (const href of list) { const l = document.createElement("link"); l.rel = "modulepreload"; l.href = href; document.head.append(l); }
  }
  function lib() {
    try { const m = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports; return [m.three, ...["loaders/GLTFLoader.js", "utils/SkeletonUtils.js", "utils/BufferGeometryUtils.js"].map((f) => m["three/addons/"] + f)]; } catch (e) { return []; }
  }
  root.BUNKER_AHEAD = {
    hall() { if (hall) return; hall = true; modules([...lib(), ...["js/entrance3d.js", "js/vault.js", ...["stage", "person", "stranger", "legs"].map((n) => `assets/chars3d/${n}.js`)].map(at)]); },
    table() {
      return table ??= (async () => {
        modules(["js/table3d.js", "js/removal.js", "js/carving.js", "js/aquarium.js", ...["room", "looks", "seat"].map((n) => `assets/chars3d/${n}.js`)].map(at));
        const small = Math.min(root.screen.width, root.screen.height) < 700;      // the same rule as SMALL in stage.js
        for (const f of ["assets/room/room.bin.gz", ...["belt", "things", "bare", "base"].map((n) => `assets/room/${n}${small ? "-s" : ""}.webp`)]) await fetch(at(f), { priority: "low" }).then((r) => r.arrayBuffer()).catch(() => {});
      })();
    }
  };
})(window);

/*
 * BUNKER — transport.
 * Two transports with one interface:
 *   Net.host(code, handlers) -> { send(connId, msg), close() }
 *   Net.join(code, handlers) -> { send(msg), close() }
 * handlers: onOpen, onConnect(connId), onData(connId?, msg), onClose(connId?), onError(key)
 * Real mode uses PeerJS (WebRTC). Local mode (?local=1) uses BroadcastChannel between tabs.
 */
(function (root) {
  "use strict";

  const PREFIX = "bnkr-urnov-";
  const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

  function iceServers() {
    const list = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" }
    ];
    const cfg = root.BUNKER_CONFIG || {};
    (cfg.turn || []).forEach((t) => { if (t && t.urls) list.push(t); });
    return list;
  }

  function randomCode() {
    let s = "";
    for (let i = 0; i < 4; i++) s += CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)];
    return s;
  }
  function randomId(n) {
    const a = new Uint8Array(n || 9);
    (root.crypto || {}).getRandomValues ? root.crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.random() * 256; });
    return Array.from(a, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, (n || 9) * 2);
  }

  /* ---------------- local mode ---------------- */
  function localHost(code, h) {
    const ch = new BroadcastChannel("bunker-" + code);
    const conns = new Set();
    const probeId = "probe-" + randomId(4);
    let closed = false, ready = false;
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.to !== "host") return;
      if (m.type === "probe") { if (m.from !== probeId) ch.postMessage({ from: "host", to: m.from, type: "probe-ok" }); return; }
      if (m.type === "open") {
        conns.add(m.from);
        ch.postMessage({ from: "host", to: m.from, type: "accept" });
        h.onConnect && h.onConnect(m.from);
      } else if (m.type === "data") {
        if (conns.has(m.from)) h.onData && h.onData(m.from, m.data);
        else if (ready) ch.postMessage({ from: "host", to: m.from, type: "close" }); // a line from before this page was loaded
      } else if (m.type === "close" && conns.has(m.from)) {
        conns.delete(m.from);
        h.onClose && h.onClose(m.from);
      }
    };
    // refuse to start if another tab already hosts this code
    let taken = false;
    const probeCh = new BroadcastChannel("bunker-" + code);
    probeCh.onmessage = (e) => { if (e.data && e.data.to === probeId && e.data.type === "probe-ok") taken = true; };
    probeCh.postMessage({ from: probeId, to: "host", type: "probe" });
    setTimeout(() => {
      probeCh.close();
      if (taken) { ch.close(); h.onError && h.onError("idTaken"); }
      else { ready = true; h.onOpen && h.onOpen(); }
    }, 250);
    return {
      send(connId, msg) { if (!closed) ch.postMessage({ from: "host", to: connId, type: "data", data: msg }); },
      drop(connId) { if (!closed) { conns.delete(connId); ch.postMessage({ from: "host", to: connId, type: "close" }); } },
      close() { if (closed) return; closed = true; conns.forEach((id) => ch.postMessage({ from: "host", to: id, type: "close" })); ch.close(); }
    };
  }

  function localJoin(code, h) {
    const ch = new BroadcastChannel("bunker-" + code);
    const me = "c-" + randomId(6);
    let open = false, closed = false;
    const timer = setTimeout(() => { if (!open && !closed) { closed = true; ch.close(); h.onError && h.onError("errNoRoom"); } }, 2500);
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.to !== me) return;
      if (m.type === "accept") { open = true; clearTimeout(timer); h.onOpen && h.onOpen(); }
      else if (m.type === "data") h.onData && h.onData(m.data);
      else if (m.type === "close") { if (!closed) { closed = true; ch.close(); h.onClose && h.onClose(); } }
    };
    ch.postMessage({ from: me, to: "host", type: "open" });
    return {
      send(msg) { if (!closed && open) ch.postMessage({ from: me, to: "host", type: "data", data: msg }); },
      close() { if (closed) return; closed = true; clearTimeout(timer); ch.postMessage({ from: me, to: "host", type: "close" }); ch.close(); }
    };
  }

  /* ---------------- PeerJS mode ---------------- */
  function peerOpts() {
    return { debug: 0, config: { iceServers: iceServers() } };
  }

  function peerHost(code, h) {
    if (!root.Peer) { setTimeout(() => h.onError && h.onError("errServer"), 0); return { send() {}, drop() {}, close() {} }; }
    const conns = new Map();
    let peer = null, closed = false, opened = false, wait = 1000, timer = null;
    // the line to the connection server is lost: try again, with longer and longer pauses
    function later() {
      clearTimeout(timer);
      timer = setTimeout(revive, wait);
      wait = Math.min(wait * 2, 15000);
    }
    function revive() {
      if (closed) return;
      if (peer.destroyed) make();
      else if (peer.disconnected) { try { peer.reconnect(); } catch (e) { /* */ } later(); }
    }
    function make() {
      peer = new root.Peer(PREFIX + code, peerOpts());
      peer.on("open", () => {
        wait = 1000; clearTimeout(timer);
        if (opened) { h.onSignal && h.onSignal(true); return; }
        opened = true; h.onOpen && h.onOpen();
      });
      peer.on("connection", (conn) => {
        const id = conn.connectionId || conn.peer + "-" + randomId(3);
        let up = false;
        conn.on("open", () => { up = true; conns.set(id, conn); h.onConnect && h.onConnect(id); });
        conn.on("data", (d) => { h.onData && h.onData(id, typeof d === "string" ? safeParse(d) : d); });
        const gone = () => { if (conns.has(id)) { conns.delete(id); h.onClose && h.onClose(id); } };
        conn.on("close", gone);
        conn.on("error", () => { if (!up) h.onUnreachable && h.onUnreachable(); gone(); });
      });
      peer.on("disconnected", () => { if (!closed && opened) { h.onSignal && h.onSignal(false); later(); } });
      peer.on("error", (e) => {
        if (closed) return;
        const t = e && e.type;
        if (t === "peer-unavailable") return; // a client went away
        if (!opened) h.onError && h.onError(t === "unavailable-id" ? "idTaken" : "errServer");
        else if (t !== "webrtc") later();
      });
    }
    make();
    return {
      send(connId, msg) { const c = conns.get(connId); if (c && c.open) { try { c.send(msg); } catch (e) { /* dropped */ } } },
      drop(connId) { const c = conns.get(connId); if (c) { conns.delete(connId); setTimeout(() => { try { c.close(); } catch (e) { /* */ } }, 300); } },
      check() { if (!opened || closed) return; wait = 1000; if (peer.destroyed || peer.disconnected) revive(); },
      close() { if (closed) return; closed = true; clearTimeout(timer); conns.forEach((c) => { try { c.close(); } catch (e) { /* */ } }); try { peer.destroy(); } catch (e) { /* */ } }
    };
  }

  /* What went wrong, so the player can be told what to do:
   *   errServer     the connection server does not answer     errNoRoom   nobody has this code
   *   errHostQuiet  the room is there, the host is silent     errDirect   the two phones can't reach each other */
  function peerJoin(code, h) {
    if (!root.Peer) { setTimeout(() => h.onError && h.onError("errServer"), 0); return { send() {}, close() {} }; }
    const peer = new root.Peer(undefined, peerOpts());
    let conn = null, open = false, closed = false, found = false;
    const fail = (key) => { if (closed) return; closed = true; clearTimeout(timer); try { peer.destroy(); } catch (e) { /* */ } h.onError && h.onError(key); };
    // an answer from the host means both sides talked through the server, and only the direct line is missing
    const why = () => { const pc = conn && conn.peerConnection; return !found ? "errServer" : pc && pc.remoteDescription ? "errDirect" : "errHostQuiet"; };
    const timer = setTimeout(() => { if (!open) fail(why()); }, 15000);
    peer.on("open", () => {
      if (conn) return;
      found = true;
      conn = peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
      conn.on("open", () => { open = true; clearTimeout(timer); h.onOpen && h.onOpen(); });
      conn.on("data", (d) => { h.onData && h.onData(typeof d === "string" ? safeParse(d) : d); });
      conn.on("close", () => { if (closed) return; if (!open) return fail("errDirect"); closed = true; try { peer.destroy(); } catch (e) { /* */ } h.onClose && h.onClose(); });
      conn.on("error", () => { if (!open) fail("errDirect"); });
    });
    peer.on("error", (e) => {
      const t = e && e.type;
      if (t === "peer-unavailable") fail("errNoRoom");
      else if (!open) fail(t === "webrtc" ? "errDirect" : "errServer");
    });
    return {
      send(msg) { if (conn && open && !closed) { try { conn.send(msg); } catch (e) { /* */ } } },
      close() { if (closed) return; closed = true; clearTimeout(timer); try { conn && conn.close(); } catch (e) { /* */ } try { peer.destroy(); } catch (e) { /* */ } }
    };
  }

  function safeParse(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  const Net = {
    randomCode, randomId, iceServers, CODE_LETTERS,
    host(code, h, local) { return local ? localHost(code, h) : peerHost(code, h); },
    join(code, h, local) { return local ? localJoin(code, h) : peerJoin(code, h); }
  };

  root.BUNKER_NET = Net;
})(typeof window !== "undefined" ? window : globalThis);

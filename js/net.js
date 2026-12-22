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
    let closed = false;
    ch.onmessage = (e) => {
      const m = e.data || {};
      if (m.to !== "host") return;
      if (m.type === "probe") { if (m.from !== probeId) ch.postMessage({ from: "host", to: m.from, type: "probe-ok" }); return; }
      if (m.type === "open") {
        conns.add(m.from);
        ch.postMessage({ from: "host", to: m.from, type: "accept" });
        h.onConnect && h.onConnect(m.from);
      } else if (m.type === "data" && conns.has(m.from)) {
        h.onData && h.onData(m.from, m.data);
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
      else h.onOpen && h.onOpen();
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
    if (!root.Peer) { setTimeout(() => h.onError && h.onError("errNetwork"), 0); return { send() {}, drop() {}, close() {} }; }
    const peer = new root.Peer(PREFIX + code, peerOpts());
    const conns = new Map();
    let closed = false, opened = false;
    peer.on("open", () => { opened = true; h.onOpen && h.onOpen(); });
    peer.on("connection", (conn) => {
      const id = conn.connectionId || conn.peer + "-" + randomId(3);
      conn.on("open", () => { conns.set(id, conn); h.onConnect && h.onConnect(id); });
      conn.on("data", (d) => { h.onData && h.onData(id, typeof d === "string" ? safeParse(d) : d); });
      const gone = () => { if (conns.has(id)) { conns.delete(id); h.onClose && h.onClose(id); } };
      conn.on("close", gone);
      conn.on("error", gone);
    });
    peer.on("disconnected", () => { if (!closed) { try { peer.reconnect(); } catch (e) { /* retry later */ } } });
    peer.on("error", (e) => {
      if (closed) return;
      const t = e && e.type;
      if (t === "unavailable-id") h.onError && h.onError("idTaken");
      else if (t === "peer-unavailable") { /* a client went away; ignore */ }
      else if (!opened) h.onError && h.onError("errNetwork");
    });
    return {
      send(connId, msg) { const c = conns.get(connId); if (c && c.open) { try { c.send(msg); } catch (e) { /* dropped */ } } },
      drop(connId) { const c = conns.get(connId); if (c) { conns.delete(connId); setTimeout(() => { try { c.close(); } catch (e) { /* */ } }, 300); } },
      close() { if (closed) return; closed = true; conns.forEach((c) => { try { c.close(); } catch (e) { /* */ } }); try { peer.destroy(); } catch (e) { /* */ } }
    };
  }

  function peerJoin(code, h) {
    if (!root.Peer) { setTimeout(() => h.onError && h.onError("errNetwork"), 0); return { send() {}, close() {} }; }
    const peer = new root.Peer(undefined, peerOpts());
    let conn = null, open = false, closed = false;
    const fail = (key) => { if (closed) return; closed = true; clearTimeout(timer); try { peer.destroy(); } catch (e) { /* */ } h.onError && h.onError(key); };
    const timer = setTimeout(() => { if (!open) fail("errNetwork"); }, 15000);
    peer.on("open", () => {
      conn = peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
      conn.on("open", () => { open = true; clearTimeout(timer); h.onOpen && h.onOpen(); });
      conn.on("data", (d) => { h.onData && h.onData(typeof d === "string" ? safeParse(d) : d); });
      conn.on("close", () => { if (closed) return; closed = true; try { peer.destroy(); } catch (e) { /* */ } h.onClose && h.onClose(); });
      conn.on("error", () => { if (!open) fail("errNetwork"); });
    });
    peer.on("error", (e) => {
      const t = e && e.type;
      if (t === "peer-unavailable") fail("errNoRoom");
      else if (!open) fail("errNetwork");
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

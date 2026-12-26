/*
 * BUNKER — host. Runs inside the host player's tab and is the authority for the room.
 * Wraps the engine: lobby, intents -> engine, timers, per-player views, heartbeat,
 * reconnect by token, kick, offline handling, bots, and save/restore so a
 * host refresh doesn't end the game.
 */
(function (root) {
  "use strict";
  const E = root.BUNKER_ENGINE;
  const Net = root.BUNKER_NET;

  const MAX_PLAYERS = 12;
  const SAVE_KEY = "bunker-host";
  const OFFLINE_MS = 10000;
  const AWAY_MS = 15000;    // on top of that: how long the game waits for somebody it is waiting for
  const RESTORE_MS = 30000; // after a reload of the host: how long everybody has to come back
  const SLEPT_MS = 5000;    // a longer hole between two ticks means the page was asleep
  const CHAT_KEEP = 50, CHAT_LONG = 200, CHAT_RUN = 3, CHAT_MS = 3000; // lines kept, letters in one, and so many lines in so much time

  /** One plain line of text, or "" when nothing can be seen in it. */
  function clean(text) {
    if (typeof text !== "string") return "";
    const s = text.slice(0, 2000)
      .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "")   // signs nobody sees, or that turn the text round
      .replace(/[\u0000-\u001f\u007f-\u009f\s]+/g, " ").replace(/(\p{M}{3})\p{M}+/gu, "$1").trim();
    return /[^\p{C}\p{Z}\p{M}]/u.test(s) ? Array.from(s).slice(0, CHAT_LONG).join("").trim() : "";
  }

  function createHost(opts) {
    // opts: { code, name, token, local, dev, onLocal(msg), restore }
    const minPlayers = opts.local || opts.dev ? 2 : 4;
    const H = {
      code: opts.code,
      local: !!opts.local,
      hostId: null,
      players: [], // {id, name, token, online, bot, lastSeen, offAt, hushed}; hushed: the host muted them, voice and chat
      settings: { timers: false, turnTime: 60, discussTime: 120, actions: true, events: true, botVoices: true },
      game: null,
      rngState: null,
      conns: new Map(), // connId -> playerId
      net: null,
      timers: [],
      tabs: new Map(), // connId -> which open page it is
      botTimers: new Map(),
      talk: null, // the discussion of the bots: { at, timer, n }
      ask: null, // somebody wrote to a bot: { pid, text, tries, timer }
      told: { at: "", n: 0, last: 0 }, // how often the bots answered in this part of the game
      botSees: new Map(), // what each waiting bot was looking at
      said: [], // the bots' lines used in this game
      spoke: 0,
      destroyed: false,
      voice: {}, // playerId -> { muted, n }: who is in the voice room
      chat: [], // the last lines: { n, pid, name, text, out }. Not a part of the game: a game played again from its seed stays the same
      chatN: 0,
      wrote: new Map(), // playerId -> when they wrote their last lines
      gagged: [] // tokens of muted people who left the lobby: whoever comes back is still muted
    };
    let rng = null;

    if (opts.restore) {
      const r = opts.restore;
      H.code = r.code; H.hostId = r.hostId;
      // the friends are not connected yet: they show as away until they say hello
      H.players = r.players.map((p) => { const here = p.bot || p.id === r.hostId; return Object.assign({}, p, { online: here, lastSeen: Date.now(), offAt: here || p.kicked ? null : Date.now() + RESTORE_MS }); });
      H.settings = Object.assign({ timers: false }, r.settings); H.game = r.game; H.rngState = r.rngState; H.said = r.said || [];
      if (root.BUNKER_BOTS && root.BUNKER_BOTS.recall) root.BUNKER_BOTS.recall(r.bots);
      H.chat = r.chat || []; H.chatN = r.chatN || 0; H.gagged = r.gagged || [];
      if (H.game) {
        rng = E.makeRng(1); rng.setState(r.rngState);
        H.game = E.apply(H.game, { type: "slept", ms: Date.now() - r.savedAt }, Date.now(), rng).state;
        H.game = E.apply(H.game, { type: "setOnline", pid: H.hostId, online: true }, Date.now(), rng).state;
      }
    } else {
      H.hostId = "h-" + Net.randomId(5);
      H.players.push({ id: H.hostId, name: opts.name, token: opts.token, online: true, bot: false, lastSeen: Date.now() });
    }

    /* ---------- persistence ---------- */
    function save() {
      try {
        const data = {
          code: H.code, hostId: H.hostId, local: H.local, settings: H.settings,
          players: H.players.map((p) => ({ id: p.id, name: p.name, token: p.token, bot: p.bot, kicked: p.kicked, hushed: p.hushed })),
          game: H.game, said: H.said, bots: H.game && root.BUNKER_BOTS && root.BUNKER_BOTS.keep ? root.BUNKER_BOTS.keep() : null, chat: H.chat, chatN: H.chatN, gagged: H.gagged, rngState: rng ? rng.getState() : null, savedAt: Date.now(), hostToken: H.players[0] && H.players.find((p) => p.id === H.hostId).token
        };
        localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      } catch (e) { /* storage full or blocked */ }
    }

    /* ---------- views ---------- */
    const P = (id) => H.players.find((p) => p.id === id);
    function meta(pid) {
      return {
        code: H.code, hostId: H.hostId, you: pid, local: H.local, min: minPlayers, max: MAX_PLAYERS,
        roster: H.players.map((p) => ({ id: p.id, name: p.name, online: !!p.online, bot: !!p.bot, isHost: p.id === H.hostId, hushed: !!p.hushed, kicked: !!p.kicked })),
        settings: H.settings
      };
    }
    function viewOf(pid) {
      const m = meta(pid);
      if (!H.game) return Object.assign({ phase: "lobby" }, m);
      return Object.assign(E.viewFor(H.game, pid), { meta: m });
    }
    function eventsFor(pid, events) {
      return (events || []).filter((e) => !e.to || e.to === pid);
    }
    function sendTo(pid, events) {
      const p = P(pid);
      if (!p || p.bot) return;
      const msg = { t: "view", view: viewOf(pid), events: eventsFor(pid, events), now: Date.now() };
      if (pid === H.hostId) { opts.onLocal && opts.onLocal(msg); return; }
      H.conns.forEach((owner, connId) => { if (owner === pid) H.net.send(connId, msg); });
    }
    function broadcast(events) {
      H.players.forEach((p) => sendTo(p.id, events));
      save();
      scheduleBots();
      scheduleTalk();
    }
    function toast(pid, key, vars) {
      const msg = { t: "toast", key, vars: vars || {} };
      if (pid === H.hostId) { opts.onLocal && opts.onLocal(msg); return; }
      H.conns.forEach((owner, connId) => { if (owner === pid) H.net.send(connId, msg); });
    }
    function errorTo(pid, key) {
      const msg = { t: "error", key };
      if (pid === H.hostId) { opts.onLocal && opts.onLocal(msg); return; }
      H.conns.forEach((owner, connId) => { if (owner === pid) H.net.send(connId, msg); });
    }

    /* ---------- voice: the host keeps the list and passes notes, the sound goes from player to player ---------- */
    function post(pid, msg) {
      if (pid === H.hostId) { opts.onLocal && opts.onLocal(msg); return; }
      H.conns.forEach((owner, connId) => { if (owner === pid) H.net.send(connId, msg); });
    }
    // the host's own page comes last: it answers at once, and the others should have the list by then
    function voiceList() {
      H.players.filter((p) => !p.bot).sort((a, b) => (a.id === H.hostId) - (b.id === H.hostId)).forEach((p) => post(p.id, voiceNow()));
    }
    // hushed: whoever is on this list is heard by nobody. The sound does not pass through the host, so every page has to shut it out itself
    const voiceNow = () => ({ t: "voice", members: Object.assign({}, H.voice), hushed: H.players.filter((p) => p.hushed).map((p) => p.id) });
    function voiceOut(pid) { if (H.voice[pid]) { delete H.voice[pid]; voiceList(); } }
    function voiceIn(pid, msg) {
      if (!P(pid)) return;
      if (msg.t === "voice") {
        if (msg.on) { H.voice[pid] = { muted: !!msg.muted, n: Number(msg.n) || 0 }; voiceList(); }
        else voiceOut(pid);
      } else if (msg.t === "rtc" && H.voice[pid] && H.voice[msg.to]) post(msg.to, { t: "rtc", from: pid, data: msg.data });
    }

    /* ---------- the text chat, and muting a person ---------- */
    const chatAll = (pid) => post(pid, { t: "chat", all: H.chat });
    function chatIn(pid, text) {
      const p = P(pid), line = clean(text);
      if (!p || !line) return;
      if (p.hushed) return post(pid, { t: "chat", no: "hushedYou" });
      const now = Date.now(), lately = (H.wrote.get(pid) || []).filter((at) => now - at < CHAT_MS);
      if (lately.length >= CHAT_RUN) return post(pid, { t: "chat", no: "errChatFast" });
      H.wrote.set(pid, lately.concat(now));
      const m = { n: ++H.chatN, pid, name: p.name, text: line }, seat = H.game && H.game.players.find((x) => x.id === pid);
      if (seat && seat.out) m.out = true;
      H.wroteAt = Date.now();
      H.chat = H.chat.concat(m).slice(-CHAT_KEEP);
      H.players.filter((x) => !x.bot).forEach((x) => post(x.id, { t: "chat", add: m }));
      askBots(pid, line);
      save();
    }
    function hush(id, on) {
      const p = P(id);
      if (!p || p.bot || p.kicked || p.id === H.hostId || !!p.hushed === on) return;
      p.hushed = on;
      if (!on) H.gagged = H.gagged.filter((k) => k !== p.token);
      voiceList();
      broadcast();
    }

    /* ---------- engine ---------- */
    function applyGame(intent) {
      if (!H.game) return null;
      const before = H.game;
      const r = E.apply(H.game, intent, Date.now(), rng);
      const changed = r.state !== H.game;
      H.game = r.state;
      const errs = r.events.filter((e) => e.t === "error");
      errs.forEach((e) => { if (e.to) errorTo(e.to, e.key); });
      const rest = r.events.filter((e) => e.t !== "error");
      if (changed) { broadcast(rest); botTalk(before, rest, intent); }
      return r;
    }

    /* ---------- what the bots say: the line goes out as an id, each player reads their own language ---------- */
    function botTalk(before, events, intent) {
      const B = root.BUNKER_BOTS;
      if (!B || !B.line || !H.game) return;
      const l = B.line(before, H.game, { events, intent, said: H.said });
      if (!l || (!l.urgent && Date.now() - H.spoke < 4000 / B.speed)) return;
      tellLine(l);
      save();
    }
    /** about: the person the bot means, shown on the plate; nobody has to be meant. to: whoever wrote to it. */
    function tellLine(l) {
      H.spoke = Date.now();
      H.said.push(l.id);
      const B = root.BUNKER_BOTS, msg = { t: "say", pid: l.pid, id: l.id }, voice = B && B.voice ? B.voice(H.game, l.pid) : null;
      if (l.about) msg.about = l.about;
      if (l.to) msg.to = l.to;
      if (H.settings.botVoices !== false) msg.voice = voice || "mask";        // which recording fits; the same muffled voice for everybody while neither job nor age is open
      if (B && B.heard) B.heard(l, H.game);
      H.players.filter((p) => !p.bot).forEach((p) => post(p.id, msg));
    }

    /* ---------- somebody writes to a bot: one answer after a moment, never a flood ---------- */
    function askBots(pid, text) {
      const B = root.BUNKER_BOTS;
      if (!H.game || !B || !B.answer) return;
      B.overheard(H.game, pid, text);
      if (!B.asks(H.game, pid, text)) return;
      const timer = H.ask && H.ask.timer;                          // only the newest question counts
      H.ask = { pid, text, tries: 0, timer: timer || setTimeout(reply, B.pause("chat")) };
    }
    function reply() {
      const a = H.ask, B = root.BUNKER_BOTS;
      if (!a) return;
      const g = H.game, at = g ? [g.round, g.done, g.phase].join("/") : "", p = P(a.pid), again = () => { a.timer = setTimeout(reply, B.pause("chat")); };
      if (H.told.at !== at) H.told = { at, n: 0, last: H.told.last };
      if (H.destroyed || !g || g.paused || !B || !B.answer || !p || p.hushed || H.told.n >= 6 || a.tries++ > 3) { H.ask = null; return; }
      if (voices() || Date.now() - H.told.last < 7000 / B.speed || Date.now() - H.spoke < 2500 / B.speed) return again();
      H.ask = null;
      const l = B.answer(g, (id) => E.viewFor(H.game, id), { from: a.pid, text: a.text, said: H.said });
      if (!l) return;
      H.told.n++; H.told.last = Date.now();
      tellLine(l); save();
    }

    /* ---------- intents ---------- */
    function handleIntent(pid, intent) {
      if (!intent || typeof intent.type !== "string") return;
      const isHost = pid === H.hostId;
      const it = Object.assign({}, intent, { pid });
      switch (intent.type) {
        case "settings": {
          if (!isHost || H.game) return;
          const s = intent.settings || {};
          if ([30, 45, 60, 90, 120].includes(s.turnTime)) H.settings.turnTime = s.turnTime;
          if ([60, 90, 120, 180, 240].includes(s.discussTime)) H.settings.discussTime = s.discussTime;
          if (typeof s.actions === "boolean") H.settings.actions = s.actions;
          if (typeof s.events === "boolean") H.settings.events = s.events;
          if (typeof s.botVoices === "boolean") H.settings.botVoices = s.botVoices;
          if (typeof s.timers === "boolean") H.settings.timers = s.timers;
          broadcast();
          return;
        }
        case "addBot": {
          if (!isHost || H.game) return;
          if (H.players.length >= MAX_PLAYERS) return errorTo(pid, "errFull");
          const n = H.players.filter((p) => p.bot).length + 1;
          const names = root.BUNKER_BOTNAMES || ["Bot"];
          const name = names[(n - 1) % names.length] + (n > names.length ? " " + Math.ceil(n / names.length) : "");
          H.players.push({ id: "b-" + Net.randomId(4), name, token: null, online: true, bot: true, lastSeen: Date.now() });
          broadcast();
          return;
        }
        case "kick": {
          if (!isHost || intent.target === H.hostId) return;
          const t = P(intent.target);
          if (!t || t.kicked || (H.game && H.game.phase === "end")) return; // at the ending everybody goes home by themselves
          toast(t.id, "errKicked");
          voiceOut(t.id);
          H.conns.forEach((owner, connId) => { if (owner === t.id) { H.net.send(connId, { t: "kicked" }); H.net.drop(connId); H.conns.delete(connId); } });
          if (!H.game) {
            H.players = H.players.filter((p) => p.id !== t.id);
            broadcast();
          } else {
            t.kicked = true; t.online = false; t.token = null;
            applyGame({ type: "kick", pid: t.id });
            broadcast();                                                      // somebody who was out already changes nothing in the game
          }
          return;
        }
        case "hush": if (isHost) hush(intent.target, intent.on === true); return;
        case "start": {
          if (!isHost || H.game) return;
          if (H.players.length < minPlayers) return errorTo(pid, "needMoreErr");
          const seed = (Math.random() * 4294967295) >>> 0;
          rng = E.makeRng(seed);
          const seats = H.players.map((p) => ({ id: p.id, name: p.name, bot: p.bot }));
          // ?botspeed=N (tests) also shortens the pause for special cards before the host may move on
          const speed = (root.BUNKER_BOTS && root.BUNKER_BOTS.speed) || 1;
          H.said = [];
          if (root.BUNKER_BOTS && root.BUNKER_BOTS.reset) root.BUNKER_BOTS.reset();
          H.game = E.createGame(seats, Object.assign({}, H.settings, { resultTime: E.DEFAULTS.resultTime / speed }), rng, seenCards());
          keepSeen(H.game);
          H.players.forEach((p) => { if (!p.online && !p.bot) H.game = E.apply(H.game, { type: "setOnline", pid: p.id, online: false }, Date.now(), rng).state; });
          broadcast([{ t: "start" }]);
          return;
        }
        case "playAgain": {
          if (!isHost || !H.game || H.game.phase !== "end") return;
          H.game = null; rng = null;
          H.players = H.players.filter((p) => !p.kicked);
          broadcast([{ t: "lobby" }]);
          return;
        }
        case "skip": case "addTime": case "pause": case "resume": {
          if (!isHost) return;
          applyGame(intent.type === "skip" ? { type: "skip", pid, by: "host" } : { type: intent.type });
          return;
        }
        case "nextPlayer": case "startDiscussion": case "openCard": case "startVote": case "closeVote":
        case "nextRound": case "endDefense": case "closeResult": case "closeEvent": {
          if (!isHost) return;
          applyGame({ type: intent.type, pid });
          return;
        }
        case "tick": case "setOnline": case "slept": return; // engine-internal, never from a client
        default: {
          if (!H.game) return;
          applyGame(it);
        }
      }
    }

    /* ---------- connections ---------- */
    function onConnect(connId) { H.conns.set(connId, null); }
    function onData(connId, msg) {
      if (!msg || typeof msg !== "object") return;
      const pid = H.conns.get(connId);
      if (msg.t === "hello") return hello(connId, msg);
      if (!pid) return;
      const p = P(pid);
      if (!p) return;
      p.lastSeen = Date.now();
      if (!p.online) setOnline(p, true);
      if (msg.t === "ping") { H.net.send(connId, { t: "pong" }); return; }
      if (msg.t === "intent") handleIntent(pid, msg.intent);
      if (msg.t === "voice" || msg.t === "rtc") voiceIn(pid, msg);
      if (msg.t === "chat") chatIn(pid, msg.text);
      if (msg.t === "leave") {
        H.conns.delete(connId); H.tabs.delete(connId);
        voiceOut(pid);
        if (!H.game) { if (p.hushed) H.gagged = H.gagged.concat(p.token).slice(-40); H.players = H.players.filter((x) => x.id !== pid); broadcast(); }
        else setOnline(p, false, true);
      }
    }
    function onClose(connId) {
      const pid = H.conns.get(connId);
      H.conns.delete(connId); H.tabs.delete(connId);
      if (!pid) return;
      const still = Array.from(H.conns.values()).includes(pid);
      const p = P(pid);
      if (p && !still) setOnline(p, false);
    }
    function turnAway(connId, key) { H.net.send(connId, { t: "error", key, fatal: true }); H.net.drop(connId); }
    function hello(connId, msg) {
      const name = String(msg.name || "").trim().slice(0, 24);
      const token = String(msg.token || "").slice(0, 64), was = String(msg.was || "").slice(0, 64), tab = String(msg.tab || "").slice(0, 24);
      const seat = (k) => (k ? H.players.find((x) => x.token && x.token === k && !x.bot) : null);
      let p = seat(token);
      if (p && p.id === H.hostId) return turnAway(connId, "errHostTab"); // the host seat can't be claimed remotely
      if (!p) {
        // the tab was closed and the code typed in again: the phone still knows its old seat
        const old = seat(was);
        if (old && old.id !== H.hostId && (!old.online || old.name === name)) { p = old; p.token = token; }
      }
      if (p) {
        // one seat, one page: the newest wins and the older one is told to stop
        H.conns.forEach((owner, c) => {
          if (owner !== p.id || c === connId) return;
          if (H.tabs.get(c) !== tab) H.net.send(c, { t: "elsewhere" });
          H.net.drop(c); H.conns.delete(c); H.tabs.delete(c);
        });
        H.conns.set(connId, p.id); H.tabs.set(connId, tab);
        p.lastSeen = Date.now();
        if (name && !p.hushed) p.name = name; // a new name would be one more way to say something
        delete H.voice[p.id]; // a reloaded page has no microphone; one that only lost the line says so again
        setOnline(p, true, true);
        voiceList(); chatAll(p.id);
        return;
      }
      if (H.game) return turnAway(connId, "errStarted");
      if (H.players.length >= MAX_PLAYERS) return turnAway(connId, "errFull");
      if (!name) return turnAway(connId, "errName");
      p = { id: "p-" + Net.randomId(5), name, token, online: true, bot: false, lastSeen: Date.now() };
      const gag = [token, was].find((k) => k && H.gagged.includes(k));
      if (gag) { p.hushed = true; H.gagged = H.gagged.filter((k) => k !== gag); }
      H.players.push(p);
      H.conns.set(connId, p.id); H.tabs.set(connId, tab);
      broadcast();
      if (gag) voiceList(); else post(p.id, voiceNow());
      chatAll(p.id);
    }
    /** Does the game stand still until this person does something? */
    function waitedFor(p) {
      const g = H.game;
      if (!g || g.settings.timers) return false;
      if (g.phase === "reveal") return !!g.turn && g.turn.pid === p.id;
      if (g.phase === "defense") return !!g.defense && g.defense.queue[g.defense.idx] === p.id;
      if (g.phase === "event") return !!g.event && g.event.stage === "ask" && g.event.pid === p.id;
      if (g.phase === "vote") return !!g.vote && !g.vote.votes[p.id];
      return g.phase === "revenge" && !!g.revenge && g.revenge.pid === p.id;
    }
    /** now: they said goodbye. Otherwise a locked phone gets a while before the game goes on without it. */
    function setOnline(p, on, force) {
      if (on) p.offAt = null;
      if (p.online === on && !force) return;
      p.online = on;
      if (!on) voiceOut(p.id);
      if (!on && !force && waitedFor(p)) p.offAt = Date.now() + AWAY_MS;
      else if (H.game) applyGame({ type: "setOnline", pid: p.id, online: on });
      broadcast();
    }

    /* ---------- timers ---------- */
    function tick() {
      if (H.destroyed) return;
      const now = Date.now(), hole = now - ticked;
      ticked = now;
      // the host's phone slept: it has not heard anybody, that is not their silence
      if (hole > SLEPT_MS) {
        H.players.forEach((p) => { p.lastSeen = now; if (p.offAt) p.offAt += hole; });
        if (H.game && !H.game.paused) applyGame({ type: "slept", ms: hole });
      }
      H.players.forEach((p) => {
        if (p.bot || p.id === H.hostId) return;
        if (p.offAt && now >= p.offAt) { p.offAt = null; if (H.game) applyGame({ type: "setOnline", pid: p.id, online: false }); }
        if (p.online && now - p.lastSeen > OFFLINE_MS) setOnline(p, false);
      });
      if (!H.game || H.game.paused) return;
      const due = E.dueAt(H.game);
      if ((H.game.deadline != null && now >= H.game.deadline) || (due != null && now >= due)) applyGame({ type: "tick" });
    }
    let ticked = Date.now();
    function heartbeat() {
      H.conns.forEach((pid, connId) => { if (pid) H.net.send(connId, { t: "ping", now: Date.now() }); });
      if (ready) save(); // a reload knows how long the page was gone
    }

    /* ---------- bots ---------- */
    function scheduleBots() {
      const B = root.BUNKER_BOTS;
      if (!H.game || !B) return;
      H.players.forEach((p) => {
        if (!p.bot) return;
        const view = E.viewFor(H.game, p.id), sees = B.situation ? B.situation(view, p.id) : "";
        if (H.botTimers.has(p.id)) {
          if (H.botSees.get(p.id) === sees) return;
          clearTimeout(H.botTimers.get(p.id)); // something new is on the table: the wait starts again
          H.botTimers.delete(p.id);
        }
        const plan = B.decide(view, p.id);
        if (!plan) return;
        const t = setTimeout(() => {
          H.botTimers.delete(p.id);
          if (H.destroyed || !H.game || !root.BUNKER_BOTS) return;
          const fresh = root.BUNKER_BOTS.decide(E.viewFor(H.game, p.id), p.id);
          if (fresh) handleIntent(p.id, fresh.intent);
          scheduleBots();
        }, plan.delay);
        H.botTimers.set(p.id, t);
        H.botSees.set(p.id, sees);
      });
    }

    /* ---------- the bots in the discussion: a few remarks, then the people have the word ---------- */
    const voices = () => { const V = root.BUNKER_VOICE; return !!(V && V.joined) && Object.values(V.state().levels).some((l) => l > .08); };
    const peopleTalk = () => Date.now() - (H.wroteAt || 0) < 7000 || voices();
    function scheduleTalk() {
      const B = root.BUNKER_BOTS, g = H.game, at = g && g.phase === "discuss" ? g.round + "/" + g.done : null;
      if (H.talk && H.talk.at !== at) { clearTimeout(H.talk.timer); H.talk = null; }
      if (!at || H.talk || !B || !B.discuss || !g.players.some((p) => p.bot && !p.out)) return;
      const T = H.talk = { at, timer: null, n: 0 };
      const most = Math.min(8, 3 + g.players.filter((p) => p.bot && !p.out).length), soon = (k) => { T.timer = setTimeout(next, B.pause(k)); };
      function next() {
        if (H.destroyed || H.talk !== T || !H.game || H.game.phase !== "discuss") return;
        if (H.game.paused || peopleTalk() || H.ask || Date.now() - H.spoke < 3000 / B.speed) return soon("reply");             // nobody is interrupted
        const l = B.discuss(H.game, (id) => E.viewFor(H.game, id), { said: H.said });
        if (!l) return;
        tellLine(l); save();
        if (++T.n < most) soon(l.about && (P(l.about) || {}).bot ? "reply" : "talk");
      }
      soon("talkFirst");
    }

    /* ---------- start ---------- */
    let ready = false, again = null;
    const status = (key) => opts.onStatus && opts.onStatus(key);
    // a room that existed is never given up: the connection server may need a moment to let the old page go
    function later(attempt) {
      clearTimeout(again);
      again = setTimeout(() => { if (!H.destroyed) startNet(attempt + 1); }, Math.min(10000, 1500 + attempt * 1000));
    }
    function startNet(attempt) {
      if (H.net) H.net.close();
      H.net = Net.host(H.code, {
        onOpen() {
          ready = true;
          status(null);
          opts.onReady && opts.onReady(H.code);
          broadcast();
          if (opts.restore) { post(H.hostId, voiceNow()); chatAll(H.hostId); }
        },
        onConnect, onData, onClose,
        onSignal(up) { status(up ? null : "netServer"); },
        onUnreachable() { opts.onLocal && opts.onLocal({ t: "error", key: "errGuestDirect" }); },
        onError(key) {
          if (opts.restore) { status(key === "idTaken" ? "netHostOpening" : "netServer"); later(attempt); return; }
          if (key === "idTaken" && attempt < 5) { H.code = Net.randomCode(); startNet(attempt + 1); return; }
          opts.onFatal && opts.onFatal(key === "idTaken" ? "errServer" : key);
        }
      }, H.local);
    }
    startNet(0);
    H.timers.push(setInterval(tick, 250));
    H.timers.push(setInterval(heartbeat, 3000));

    return {
      get code() { return H.code; },
      get hostId() { return H.hostId; },
      intent(intent) { handleIntent(H.hostId, intent); },
      refresh() { sendTo(H.hostId); },
      voice(msg) { voiceIn(H.hostId, msg); },
      chat(text) { chatIn(H.hostId, text); },
      /** The page is looked at again, or the internet is back. */
      wake() {
        if (H.destroyed) return;
        tick(); heartbeat();
        if (!ready) { clearTimeout(again); startNet(1); } else if (H.net.check) H.net.check();
      },
      /** The page is about to go away (reload, closed tab): the friends start waiting at once. */
      away() { save(); H.conns.forEach((pid, connId) => H.net.send(connId, { t: "away" })); },
      /** keep: the room is not closed, only this page stops running it. */
      close(keep) {
        H.destroyed = true;
        clearTimeout(again);
        if (!keep) H.conns.forEach((pid, connId) => H.net && H.net.send(connId, { t: "bye" }));
        H.timers.forEach(clearInterval);
        H.botTimers.forEach(clearTimeout); if (H.talk) clearTimeout(H.talk.timer); if (H.ask) clearTimeout(H.ask.timer);
        setTimeout(() => H.net && H.net.close(), 150);
        if (!keep) clearSaved();
      },
      _debug: H
    };
  }

  // which cards came in the last games on this device, so that the next game starts with others
  const SEEN_KEY = "bunker-seen-cards";
  function seenCards() { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || "null"); } catch (e) { return null; } }
  function keepSeen(game) { try { localStorage.setItem(SEEN_KEY, JSON.stringify(E.seenAfter(seenCards(), game))); } catch (e) { /* */ } }

  function savedHost() {
    try {
      const d = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
      if (!d || !d.code || Date.now() - d.savedAt > 6 * 3600 * 1000) return null;
      if (d.game && !E.knownCards(d.game)) return null;   // saved by a version with other cards
      return d;
    } catch (e) { return null; }
  }
  function clearSaved() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { /* */ } }

  root.BUNKER_HOST = { createHost, savedHost, clearSaved, MAX_PLAYERS };
})(typeof window !== "undefined" ? window : globalThis);

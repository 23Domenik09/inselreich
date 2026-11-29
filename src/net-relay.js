})(window);

/* Inselreich – Mehrspieler ohne Konto: Verbindung über öffentliche MQTT-Server (früher PeerJS / WebRTC).
   Gleiche Schnittstelle wie die Datenbank-Variante in net.js, damit die Oberfläche unverändert bleibt.
   Der Gastgeber hält die Partie und verteilt jede Änderung an alle Mitspieler. */
(function (root) {
  'use strict';
  const Net = root.Net;
  const PFX = 'h-';
  const P = { peer: null, role: null, code: null, conns: new Set(), conn: null, queue: [], game: null, joins: {}, resp: {}, chat: {}, w: { game: [], joins: [], resp: [], chat: [] }, synced: false, retryT: null, closed: false, lastSeen: 0, lastPush: null, dial: null };
  setInterval(() => {
    if (P.role === 'host') P.conns.forEach(c => { try { if (c.open) c.send({ t: 'ping' }); } catch (e) { } });
    else if (P.role === 'client' && P.dial && P.synced && Date.now() - P.lastSeen > 9000) { status('lost', 'Verbindung zum Gastgeber verloren – verbinde neu …'); P.lastSeen = Date.now(); try { if (P.conn) P.conn.close(); } catch (e) { } P.conn = null; P.dial(); }
  }, 3000);
  /* Verbindung über öffentliche MQTT-Server (WebSocket). Alle Nachrichten laufen über einen Server,
     daher funktioniert es in jedem Netz (WLAN, mobile Daten). Mehrere Server gleichzeitig für Ausfallsicherheit.
     RelayPeer/RelayConn bilden die Teile der PeerJS-Schnittstelle nach, die unten verwendet werden. */
  const BROKERS = root.IR_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt']; // IR_BROKERS: nur für Tests
  const NS = 'inselreich/v3/';
  const TE = new TextEncoder(), TD = new TextDecoder();
  const rnd = n => Array.from({ length: n }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
  const mstr = s => { const b = TE.encode(s); const o = new Uint8Array(2 + b.length); o[0] = b.length >> 8; o[1] = b.length & 255; o.set(b, 2); return o; };
  const cat = parts => { let n = 0; parts.forEach(p => n += p.length); const o = new Uint8Array(n); let i = 0; parts.forEach(p => { o.set(p, i); i += p.length; }); return o; };
  const pkt = (type, body) => { const lb = []; let x = body.length; do { let d = x % 128; x = Math.floor(x / 128); if (x > 0) d |= 128; lb.push(d); } while (x > 0); const o = new Uint8Array(1 + lb.length + body.length); o[0] = type; o.set(lb, 1); o.set(body, 1 + lb.length); return o; };

  function Mqtt(url, onMsg, onState) { Object.assign(this, { url, onMsg, onState, subs: new Set(), ok: false, pid: 1, buf: new Uint8Array(0), delay: 800, ws: null }); this.connect(); }
  Mqtt.prototype.connect = function () {
    let ws; try { ws = new WebSocket(this.url, ['mqtt']); } catch (e) { return this.later(); }
    ws.binaryType = 'arraybuffer'; this.ws = ws; this.buf = new Uint8Array(0);
    const tmo = setTimeout(() => { if (this.ws === ws && !this.ok) try { ws.close(); } catch (e) { } }, 9000);
    ws.onopen = () => { try { ws.send(pkt(0x10, cat([mstr('MQTT'), new Uint8Array([4, 2, 0, 45]), mstr('ir' + rnd(16))]))); } catch (e) { } };
    ws.onmessage = e => { if (this.ws === ws) this.feed(new Uint8Array(e.data)); };
    ws.onclose = ws.onerror = () => {
      if (this.ws !== ws) return; clearTimeout(tmo); this.ws = null; clearInterval(this.pingT);
      const was = this.ok; this.ok = false; if (was) this.onState(); this.later();
    };
  };
  Mqtt.prototype.later = function () { clearTimeout(this.rt); this.rt = setTimeout(() => this.connect(), this.delay); this.delay = Math.min(this.delay * 1.7, 15000); };
  Mqtt.prototype.raw = function (b) { try { if (this.ok && this.ws && this.ws.readyState === 1) { this.ws.send(b); return true; } } catch (e) { } return false; };
  Mqtt.prototype.sendSub = function (t) { this.pid = this.pid % 65000 + 1; this.raw(pkt(0x82, cat([new Uint8Array([this.pid >> 8, this.pid & 255]), mstr(t), new Uint8Array([0])]))); };
  Mqtt.prototype.sub = function (t) { this.subs.add(t); this.sendSub(t); };
  Mqtt.prototype.unsub = function (t) { this.subs.delete(t); this.pid = this.pid % 65000 + 1; this.raw(pkt(0xA2, cat([new Uint8Array([this.pid >> 8, this.pid & 255]), mstr(t)]))); };
  Mqtt.prototype.pub = function (t, payload, retain) { return this.raw(pkt(0x30 | (retain ? 1 : 0), cat([mstr(t), TE.encode(payload)]))); };
  Mqtt.prototype.feed = function (chunk) {
    let b = this.buf.length ? cat([this.buf, chunk]) : chunk;
    for (;;) {
      if (b.length < 2) break;
      let len = 0, mul = 1, i = 1, d;
      do { if (i >= b.length) { len = -1; break; } d = b[i++]; len += (d & 127) * mul; mul *= 128; } while (d & 128 && i < 5);
      if (len < 0 || b.length < i + len) break;
      const type = b[0] >> 4, flags = b[0] & 15, body = b.subarray(i, i + len);
      b = b.subarray(i + len);
      if (type === 2) {
        if (body[1] === 0) { this.ok = true; this.delay = 800; this.subs.forEach(t => this.sendSub(t)); clearInterval(this.pingT); this.pingT = setInterval(() => this.raw(new Uint8Array([0xC0, 0])), 20000); this.onState(); }
        else try { this.ws.close(); } catch (e) { }
      } else if (type === 3) {
        const tl = (body[0] << 8) | body[1]; const topic = TD.decode(body.subarray(2, 2 + tl));
        let p = 2 + tl; if ((flags >> 1) & 3) p += 2;
        try { this.onMsg(topic, TD.decode(body.subarray(p))); } catch (e) { console.error(e); }
      }
    }
    this.buf = b.length ? b.slice() : new Uint8Array(0);
  };

  const Hub = {
    conns: [], h: new Map(), seen: new Map(), waiters: [], started: false,
    start() { if (this.started) return; this.started = true; this.conns = BROKERS.map(u => new Mqtt(u, (t, m) => this.onMsg(t, m), () => this.onState())); },
    anyOk() { return this.conns.some(c => c.ok); },
    onState() { if (this.anyOk()) { const w = this.waiters; this.waiters = []; w.forEach(f => f(true)); } },
    ready(ms) { this.start(); if (this.anyOk()) return Promise.resolve(true); return new Promise(res => { const f = v => { clearTimeout(t); res(v); }; const t = setTimeout(() => { this.waiters = this.waiters.filter(x => x !== f); res(false); }, ms); this.waiters.push(f); }); },
    onMsg(topic, s) {
      let m = null; if (s) { try { m = JSON.parse(s); } catch (e) { return; } }
      if (m && m._m) { if (this.seen.has(m._m)) return; this.seen.set(m._m, Date.now()); if (this.seen.size > 3000) { const lim = Date.now() - 120000; this.seen.forEach((v, k) => { if (v < lim) this.seen.delete(k); }); } }
      const set = this.h.get(topic); if (set) set.forEach(f => { try { f(m); } catch (e) { console.error(e); } });
    },
    sub(t, f) { let set = this.h.get(t); if (!set) { set = new Set(); this.h.set(t, set); this.conns.forEach(c => c.sub(t)); } set.add(f); return () => { set.delete(f); if (!set.size && this.h.get(t) === set) { this.h.delete(t); this.conns.forEach(c => c.unsub(t)); } }; },
    pub(t, obj, retain) {
      const s = obj == null ? '' : JSON.stringify(retain ? obj : Object.assign({ _m: rnd(12) }, obj));
      let any = false; this.conns.forEach(c => { if (c.pub(t, s, retain)) any = true; }); return any;
    },
    peek(t, ms) { // gespeicherten (retained) Wert lesen
      return new Promise(res => {
        let done = false; const fin = v => { if (done) return; done = true; clearTimeout(tm); un(); res(v); };
        const un = this.sub(t, m => { if (m) fin(m); });
        this.conns.forEach(c => { if (c.ok && c.subs.has(t)) c.sendSub(t); });
        const tm = setTimeout(() => fin(null), ms);
      });
    }
  };
  const inbox = id => NS + 'i/' + id, presence = id => NS + 'p/' + id;

  function Emitter() { this.ev = {}; }
  Emitter.prototype.on = function (k, f) { (this.ev[k] = this.ev[k] || []).push(f); return this; };
  Emitter.prototype.emit = function (k, ...a) { (this.ev[k] || []).slice().forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); };

  function RelayConn(peer, remote, cid) { Emitter.call(this); Object.assign(this, { peer, remote, cid, open: false, done: false, sOut: 0, sIn: 0, lastIn: Date.now() }); }
  RelayConn.prototype = Object.create(Emitter.prototype);
  RelayConn.prototype.out = function (k, extra) { return Hub.pub(inbox(this.remote), Object.assign({ k, from: this.peer.id, cid: this.cid }, extra)); };
  RelayConn.prototype.send = function (d) { if (this.open) this.out('d', { s: ++this.sOut, d }); };
  RelayConn.prototype.close = function () { if (this.done) return; this.out('x'); this._closed(); };
  RelayConn.prototype._opened = function () {
    if (this.open || this.done) return; this.open = true; this.lastIn = Date.now(); clearInterval(this.knock);
    this.kaT = setInterval(() => { this.out('ka'); if (Date.now() - this.lastIn > 30000) this._closed(); }, 5000);
    this.emit('open');
  };
  RelayConn.prototype._recv = function (m) { this.lastIn = Date.now(); if (m.k === 'd' && m.s > this.sIn) { this.sIn = m.s; this.emit('data', m.d); } };
  RelayConn.prototype._closed = function () { if (this.done) return; this.done = true; this.open = false; clearInterval(this.kaT); clearInterval(this.knock); this.peer.conns.delete(this.cid); this.emit('close'); };

  function RelayPeer(id) {
    Emitter.call(this);
    Object.assign(this, { id: id || ('c' + rnd(12)), isHost: !!id, open: false, destroyed: false, conns: new Map(), unsubs: [] });
    this._init();
  }
  RelayPeer.prototype = Object.create(Emitter.prototype);
  RelayPeer.prototype._init = async function () {
    if (this.initing || this.open || this.destroyed) return; this.initing = true;
    const ok = await Hub.ready(10000);
    if (this.destroyed) return;
    if (!ok) { this.initing = false; this.emit('error', { type: 'network' }); return; }
    if (this.isHost) {
      const p = await Hub.peek(presence(this.id), 1800);
      if (this.destroyed) return;
      if (p && p.uid && p.uid !== root.Net.uid && Date.now() - (p.t || 0) < 60000) { this.initing = false; this.emit('error', { type: 'unavailable-id' }); return; }
    }
    this.unsubs.push(Hub.sub(inbox(this.id), m => this._in(m)));
    if (this.isHost) {
      const beat = () => Hub.pub(presence(this.id), { uid: root.Net.uid, t: Date.now() }, true);
      beat(); this.beatT = setInterval(beat, 15000);
      this.onHide = () => Hub.pub(presence(this.id), null, true);
      addEventListener('pagehide', this.onHide);
      this.onShow = () => { if (!this.destroyed) beat(); };
      addEventListener('pageshow', this.onShow);
    }
    this.initing = false; this.open = true; this.emit('open', this.id);
  };
  RelayPeer.prototype._in = function (m) {
    if (!m || !m.cid || !m.from) return;
    let c = this.conns.get(m.cid);
    if (m.k === 'open') {
      if (!this.isHost) return;
      if (!c) { c = new RelayConn(this, String(m.from), String(m.cid)); this.conns.set(c.cid, c); this.emit('connection', c); c._opened(); }
      c.out('ack');
      return;
    }
    if (!c) { if (m.k === 'd' || m.k === 'ka') Hub.pub(inbox(String(m.from)), { k: 'x', from: this.id, cid: m.cid }); return; }
    if (m.k === 'ack') c._opened();
    else if (m.k === 'x') c._closed();
    else c._recv(m);
  };
  RelayPeer.prototype.connect = function (remote) {
    const c = new RelayConn(this, remote, 'k' + rnd(12)); this.conns.set(c.cid, c);
    (async () => {
      if (!Hub.anyOk()) await Hub.ready(10000);
      const p = await Hub.peek(presence(remote), 2500);
      if (c.done || this.destroyed) return;
      if (!p) { c.done = true; this.conns.delete(c.cid); this.emit('error', { type: 'peer-unavailable' }); return; }
      let n = 0; c.out('open');
      c.knock = setInterval(() => { if (c.open || c.done || ++n > 60) return clearInterval(c.knock); c.out('open'); }, 2000);
    })();
    return c;
  };
  RelayPeer.prototype.reconnect = function () { if (!this.open) this._init(); };
  RelayPeer.prototype.destroy = function () {
    if (this.destroyed) return; this.destroyed = true; this.open = false;
    clearInterval(this.beatT); this.conns.forEach(c => c.close()); this.unsubs.forEach(f => f());
    if (this.isHost) { Hub.pub(presence(this.id), null, true); removeEventListener('pagehide', this.onHide); removeEventListener('pageshow', this.onShow); }
  };
  const OPTS = {};
  const step = (k, msg) => { if (Net.onStep) try { Net.onStep(k, msg); } catch (e) { } };
  function loadLib() { return Hub.ready(10000); }
  const status = (k, msg) => { if (Net.onStatus) try { Net.onStatus(k, msg); } catch (e) { } };
  const list = (obj, sort) => { const l = Object.keys(obj).map(id => Object.assign({ id }, obj[id])); if (sort) l.sort((a, b) => (a.t || 0) - (b.t || 0)); return l; };
  function emit(kind) {
    const run = (k, v) => P.w[k].slice().forEach(cb => { try { cb(v); } catch (e) { console.error(e); } });
    if (!kind || kind === 'game') run('game', P.game ? Object.assign({}, P.game) : null);
    if (!kind || kind === 'joins') run('joins', list(P.joins, true));
    if (!kind || kind === 'resp') run('resp', list(P.resp));
    if (!kind || kind === 'chat') run('chat', list(P.chat));
  }
  const snap = () => ({ t: 'sync', game: P.game, joins: P.joins, resp: P.resp, chat: P.chat });
  const hostKey = c => 'ir_p2phost_' + c;
  function persist() { try { localStorage.setItem(hostKey(P.code), JSON.stringify({ game: P.game, joins: P.joins, chat: P.chat })); } catch (e) { } }
  function broadcast() { const m = snap(); P.conns.forEach(c => { try { if (c.open) c.send(m); } catch (e) { } }); persist(); }

  /* ---------- Gastgeber ---------- */
  function applyOp(uid, m) {
    switch (m.op) {
      case 'join': P.joins[uid] = Object.assign({ t: Date.now() }, m.data); break;
      case 'leave': delete P.joins[uid]; break;
      case 'update': if (P.game && m.patch) Object.assign(P.game, m.patch); break;
      case 'push': if (P.game && m.v > (P.game.v || 0)) Object.assign(P.game, { s: m.s, v: m.v, status: m.status }); else return false; break;
      case 'resp': P.resp[uid] = Object.assign({ t: Date.now() }, m.data); break;
      case 'chat': P.chat[uid] = { msgs: (m.msgs || []).slice(-12), t: Date.now() }; break;
      default: return false;
    }
    return true;
  }
  function onHostConn(c) {
    c.on('data', m => {
      if (!m || typeof m !== 'object') return;
      if (m.op === 'hello') { c.uid = String(m.uid || '').slice(0, 40); P.conns.add(c); try { c.send(snap()); } catch (e) { } status('peer-in', ''); return; }
      if (!c.uid) return;
      if (applyOp(c.uid, m)) { emit(); broadcast(); }
      else if (m.op === 'push') { try { c.send(snap()); } catch (e) { } } // veralteter Stand: aktuellen zurückschicken
    });
    c.on('close', () => { P.conns.delete(c); status('peer-out', c.uid); });
    c.on('error', () => { P.conns.delete(c); });
  }
  function startHost(code, restore) {
    return new Promise((res, rej) => {
      const peer = new RelayPeer(PFX + code, OPTS);
      let opened = false;
      peer.on('open', () => { opened = true; P.peer = peer; P.role = 'host'; P.code = code; res(code); });
      peer.on('connection', onHostConn);
      peer.on('disconnected', () => { if (!P.closed) setTimeout(() => { try { peer.reconnect(); } catch (e) { } }, 1500); });
      peer.on('error', e => { if (!opened) { try { peer.destroy(); } catch (x) { } rej(e); } else if (e && e.type === 'network') status('net', 'Verbindung zum Vermittlungsdienst unterbrochen …'); });
    });
  }
  async function resumeHost(code, saved) {
    P.game = saved.game; P.joins = saved.joins || {}; P.chat = saved.chat || {}; P.resp = {}; P.code = code; P.role = 'host'; P.synced = true;
    emit();
    for (let i = 0; i < 15; i++) {
      try { await startHost(code); status('ok', 'Partie wieder geöffnet – Mitspieler verbinden sich neu.'); return; }
      catch (e) { if (!e || e.type !== 'unavailable-id') { status('err', 'Verbindung fehlgeschlagen (' + (e && e.type || e) + ').'); return; } await new Promise(r => setTimeout(r, 2000)); }
    }
    status('err', 'Der Code ist noch belegt. Lade die Seite in einer Minute neu.');
  }

  /* ---------- Mitspieler ---------- */
  function send(m) { if (P.role === 'host') { if (applyOp(Net.uid, m)) { emit(); broadcast(); } return Promise.resolve(); } if (P.conn && P.conn.open) P.conn.send(m); else P.queue.push(m); return Promise.resolve(); }
  function connectClient(code) {
    P.role = 'client'; P.code = code;
    const go = () => {
      if (P.closed) return;
      const peer = P.peer && !P.peer.destroyed ? P.peer : new RelayPeer(undefined, OPTS);
      P.peer = peer;
      const dial = () => {
        step('dial', 'Suche die Partie ' + code + ' …');
        const c = peer.connect(PFX + code, { reliable: true, serialization: 'json' });
        P.conn = c;
        clearTimeout(P.dialT);
        P.dialT = setTimeout(() => { if (c === P.conn && !c.open) step('slow', 'Der Gastgeber antwortet noch nicht. Ist sein Fenster noch offen (Handy nicht gesperrt)? Ich versuche es weiter …'); }, 12000);
        c.on('open', () => { clearTimeout(P.dialT); step('open', 'Mit dem Gastgeber verbunden.'); P.lastSeen = Date.now(); c.send({ op: 'hello', uid: Net.uid }); const q = P.queue; P.queue = []; q.forEach(m => c.send(m)); status('ok', P.synced ? 'Wieder verbunden.' : ''); });
        c.on('data', m => {
          if (c !== P.conn) return;
          P.lastSeen = Date.now();
          if (m && m.t === 'sync') {
            if (!P.synced) step('done', '');
            P.game = m.game; P.joins = m.joins || {}; P.resp = m.resp || {}; P.chat = m.chat || {}; P.synced = true;
            if (P.lastPush && P.game && (P.game.v || 0) < P.lastPush.v) { try { c.send(P.lastPush); } catch (e) { } } // Zug ging verloren: nochmals senden
            else P.lastPush = null;
            if (P.myChat) { const mine = P.chat[Net.uid]; if (!mine || (mine.msgs || []).length < P.myChat.msgs.length) try { c.send(P.myChat); } catch (e) { } }
            emit();
          }
        });
        c.on('close', () => { if (P.closed || c !== P.conn) return; status('lost', 'Verbindung zum Gastgeber verloren – verbinde neu …'); clearTimeout(P.retryT); P.retryT = setTimeout(dial, 3000); });
      };
      P.dial = dial;
      step('server', 'Verbinde mit dem Online-Server …');
      const srvT = setTimeout(() => { if (!peer.open) step('fail', 'Der Online-Server ist nicht erreichbar. Prüfe die Internetverbindung oder versuche es gleich nochmals.'); }, 10000);
      if (peer.open) { clearTimeout(srvT); dial(); } else peer.on('open', () => { clearTimeout(srvT); step('server-ok', 'Online-Server erreicht.'); dial(); });
      peer.on('error', e => {
        if (e && e.type === 'peer-unavailable') {
          if (!P.synced) { step('fail', 'Keine Partie mit dem Code ' + code + ' gefunden. Stimmt der Code und ist das Fenster des Gastgebers noch offen?'); P.game = null; P.w.game.slice().forEach(cb => cb(null)); }
          else { status('lost', 'Gastgeber ist gerade nicht erreichbar – neuer Versuch …'); clearTimeout(P.retryT); P.retryT = setTimeout(dial, 4000); }
        } else if (e && e.type === 'browser-incompatible') { step('fail', 'Dieser Browser unterstützt keine Direktverbindungen. Öffne die Datei in Chrome, Safari oder Firefox (nicht in der Vorschau einer App).');
        } else if (e && (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error')) { step('server', 'Online-Server nicht erreichbar – neuer Versuch …'); status('lost', 'Keine Verbindung zum Online-Server – neuer Versuch …'); clearTimeout(P.retryT); P.retryT = setTimeout(() => { try { peer.reconnect(); } catch (x) { } }, 4000); }
      });
      peer.on('disconnected', () => { if (!P.closed) setTimeout(() => { try { peer.reconnect(); } catch (x) { } }, 2000); });
    };
    go();
  }
  function reset() {
    P.closed = true; clearTimeout(P.retryT);
    try { if (P.conn) P.conn.close(); } catch (e) { }
    try { if (P.peer) P.peer.destroy(); } catch (e) { }
    Object.assign(P, { peer: null, role: null, code: null, conns: new Set(), conn: null, queue: [], game: null, joins: {}, resp: {}, chat: {}, synced: false, closed: false, lastSeen: 0, lastPush: null, dial: null, myChat: null });
    P.w = { game: [], joins: [], resp: [], chat: [] };
  }
  function ensure(id) {
    if (P.code === id) return;
    reset();
    let saved = null; try { saved = JSON.parse(localStorage.getItem(hostKey(id)) || 'null'); } catch (e) { }
    if (saved && saved.game && saved.game.host === Net.uid) resumeHost(id, saved);
    else connectClient(id);
  }
  const watcher = (kind, id, cb) => {
    ensure(id); P.w[kind].push(cb);
    if (P.synced) setTimeout(() => { if (P.w[kind].includes(cb)) { const v = kind === 'game' ? (P.game ? Object.assign({}, P.game) : null) : list(P[kind], kind === 'joins'); cb(v); } }, 0);
    return () => { P.w[kind] = P.w[kind].filter(f => f !== cb); };
  };

  Net.p2p = {
    async init() {
      const ok = await loadLib();
      if (!ok) { Net.reason = 'Der Online-Server ist gerade nicht erreichbar – prüfe die Internetverbindung und lade die Seite neu. Lokal spielen geht trotzdem.'; return false; }
      Net.mode = 'p2p'; Net.reason = ''; Net.ready = true;
      Net.createGame = async (hostName, opts) => {
        reset();
        for (let i = 0; i < 6; i++) {
          const code = Net.newCode();
          try {
            await startHost(code);
            P.game = { status: 'lobby', t: Date.now(), ver: root.IR_VERSION, host: Net.uid, hostName: String(hostName).slice(0, 24), opts: JSON.stringify(opts), bots: '[]', v: 0, s: '' };
            P.joins = {}; P.resp = {}; P.chat = {}; P.synced = true; persist();
            return code;
          } catch (e) { if (!e || e.type !== 'unavailable-id') throw new Error(e && e.type === 'network' ? 'Keine Verbindung zum Online-Server.' : (e && e.type || 'Fehler')); }
        }
        throw new Error('Kein freier Code gefunden.');
      };
      Net.getGame = async () => P.game;
      Net.watchGame = (id, cb) => watcher('game', id, cb);
      Net.watchJoins = (id, cb) => watcher('joins', id, cb);
      Net.watchResponses = (id, cb) => watcher('resp', id, cb);
      Net.watchChat = (id, cb) => watcher('chat', id, cb);
      Net.watchOpen = cb => { cb([]); return () => { }; };
      Net.join = (id, data) => send({ op: 'join', data });
      Net.leave = () => send({ op: 'leave' });
      Net.updateGame = (id, patch) => send({ op: 'update', patch });
      Net.pushState = (id, state, st) => { const m = { op: 'push', s: JSON.stringify(state), v: state.v, status: st || (state.phase === 'end' ? 'end' : 'play') }; if (P.role !== 'host') P.lastPush = m; return send(m); };
      Net.respond = (id, data) => send({ op: 'resp', data });
      Net.sendChat = (id, msgs) => { const m = { op: 'chat', msgs }; if (P.role !== 'host') P.myChat = m; return send(m); };
      Net.close = reset;
      Net.isHost = () => P.role === 'host';
      return true;
    }
  };
})(window);


/* Inselreich – Online-Anbindung über die Artefakt-Datenbank */
(function (root) {
  'use strict';
  const Net = { db: null, user: null, uid: null, ready: false, reason: '', canWrite: null };
  const CODE = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

  function localId() {
    try { let id = localStorage.getItem('ir_uid'); if (!id) { id = 'L' + Math.random().toString(36).slice(2, 10); localStorage.setItem('ir_uid', id); } return id; }
    catch (e) { return 'L' + Math.random().toString(36).slice(2, 10); }
  }

  Net.init = async function () {
    Net.uid = localId();
    const C = root.claude;
    if (!C || typeof C.use !== 'function') return Net.p2p ? Net.p2p.init() : false; // heruntergeladene Datei: direkte Verbindung
    Net.mode = 'db';
    try {
      const [db, user] = await Promise.all([C.use('db'), C.use('user')]);
      Net.db = db; Net.user = user;
      if (user) { try { const id = await user.id(); if (id) Net.uid = String(id); } catch (e) { } try { Net.canWrite = await user.can('data.write'); } catch (e) { } }
      if (!db) { Net.reason = 'Online-Speicher nicht verfügbar (bist du angemeldet?).'; return false; }
      if (Net.canWrite === false) { Net.reason = 'Du hast nur Leserechte. Bitte den Besitzer, dich als Editor bzw. Contributor einzuladen.'; }
      Net.ready = true; return true;
    } catch (e) { Net.reason = 'Online-Modus konnte nicht starten.'; return false; }
  };

  const g = id => Net.db.doc('games/' + id);
  let queue = Promise.resolve();
  function serial(fn) { const p = queue.then(fn, fn); queue = p.catch(() => { }); return p; }
  async function retry(fn) { try { return await fn(); } catch (e) { if (e && e.code === 'unavailable') { await new Promise(r => setTimeout(r, 400 + Math.random() * 600)); return fn(); } throw e; } }

  Net.newCode = () => Array.from({ length: 4 }, () => CODE[Math.floor(Math.random() * CODE.length)]).join('');

  Net.createGame = async function (hostName, opts) {
    let id = Net.newCode();
    for (let i = 0; i < 5; i++) { const s = await g(id).get(); if (!s.exists) break; id = Net.newCode(); }
    await retry(() => g(id).set({ status: 'lobby', t: Date.now(), host: Net.uid, hostName: String(hostName).slice(0, 24), opts: JSON.stringify(opts), bots: '[]', v: 0, s: '' }));
    return id;
  };
  Net.getGame = async id => { const s = await g(id).get(); return s.exists ? s.data() : null; };
  Net.updateGame = (id, patch) => serial(() => retry(() => g(id).update(patch)));
  Net.pushState = (id, state, status) => serial(() => retry(() => g(id).update({ s: JSON.stringify(state), v: state.v, status: status || (state.phase === 'end' ? 'end' : 'play') })));

  Net.watchGame = function (id, cb, onErr) {
    return g(id).onSnapshot(snap => cb(snap.exists ? snap.data() : null, snap.metadata), e => onErr && onErr(e));
  };
  Net.watchOpen = function (cb) {
    return Net.db.collection('games').orderBy('t', 'desc').limit(30).onSnapshot(snap => {
      const now = Date.now();
      cb(snap.docs.map(d => Object.assign({ id: d.id }, d.data())).filter(x => x.status === 'lobby' && now - x.t < 1000 * 60 * 60 * 6));
    }, () => cb([]));
  };
  Net.watchMine = function (cb) {
    return Net.db.collection('games').orderBy('t', 'desc').limit(30).onSnapshot(snap => {
      cb(snap.docs.map(d => Object.assign({ id: d.id }, d.data())));
    }, () => cb([]));
  };
  Net.join = (id, data) => serial(() => retry(() => g(id).collection('j').doc(Net.uid).set(Object.assign({ t: Date.now() }, data))));
  Net.leave = id => serial(() => retry(() => g(id).collection('j').doc(Net.uid).delete()));
  Net.watchJoins = (id, cb) => g(id).collection('j').orderBy('t').onSnapshot(snap => cb(snap.docs.map(d => Object.assign({ id: d.id }, d.data()))), () => { });
  Net.respond = (id, data) => serial(() => retry(() => g(id).collection('r').doc(Net.uid).set(Object.assign({ t: Date.now() }, data))));
  Net.watchResponses = (id, cb) => g(id).collection('r').onSnapshot(snap => cb(snap.docs.map(d => Object.assign({ id: d.id }, d.data()))), () => { });
  Net.sendChat = (id, msgs) => serial(() => retry(() => g(id).collection('c').doc(Net.uid).set({ msgs, t: Date.now() })));
  Net.watchChat = (id, cb) => g(id).collection('c').onSnapshot(snap => cb(snap.docs.map(d => Object.assign({ id: d.id }, d.data()))), () => { });

  root.Net = Net;

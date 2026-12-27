
/* Inselreich – Oberfläche */
{
'use strict';
const { RES, RES_DE, DEV_DE, COST, GEO, PIPS, TERRAIN_RES } = G;
const $ = (s, el) => (el || document).querySelector(s);
const $$ = (s, el) => [...(el || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const I = ART.icon;
const COLORS = { red: { hex: '#d64545', de: 'Rot' }, blue: { hex: '#3a6fd8', de: 'Blau' }, orange: { hex: '#f08a24', de: 'Orange' }, white: { hex: '#f2eee6', de: 'Weiss' }, green: { hex: '#3e9b4f', de: 'Grün' }, purple: { hex: '#8e5bc4', de: 'Violett' } };
const CORDER = ['red', 'blue', 'orange', 'white', 'green', 'purple'];
const maxPlayers = o => (o && o.size === 'big') ? 6 : 4;
const NEUTRAL = '#8c8c8c';
const APP_VERSION = '5.9.0'; window.IR_VERSION = APP_VERSION;
const CHIP_SCALE = 1.32; // Zahlenplättchen: ein Drittel grösser für gute Lesbarkeit
const GAME_URL = 'https://claude.ai/artifact/PRarV7UVGLfwLb4uirXAZ3';
const webHosted = () => /^https?:$/.test(location.protocol) && !/claude\.ai|claudeusercontent|anthropic/.test(location.hostname);
const inviteLink = id => (Net.mode === 'p2p' && webHosted() ? location.origin + location.pathname : GAME_URL) + '#spiel-' + id;
const BOTNAMES = ['Kapitän Kurt', 'Bäuerin Berta', 'Händler Hugo', 'Fischerin Frida', 'Schmied Sepp', 'Müllerin Mia'];
const store = { get(k, d) { try { const v = localStorage.getItem('ir_' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ir_' + k, JSON.stringify(v)); } catch (e) { } } };

const A = {
  screen: 'home', mode: null, gid: null, game: null, S: null, me: null,
  build: null, sel: null, lastEv: 0, introSeen: {}, introRunning: false,
  sound: store.get('sound', true), cam: { k: 1, x: 0, y: 0 }, form: null, userModal: null,
  resp: {}, myResp: {}, chat: [], myChat: [], joins: [], unsub: [], botTimer: null, coverFor: null, shownCover: null,
  name: store.get('name', ''), lastActive: Date.now(), modalKey: null
};

/* ---------- Ton ---------- */
const Snd = {
  ctx: null,
  ensure() { if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } if (this.ctx && this.ctx.state !== 'running') this.ctx.resume(); return this.ctx; },
  tone(f, d, type, vol, delay) {
    if (!A.sound) return; const c = this.ensure(); if (!c) return;
    const t = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.15, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + 0.05);
  },
  noise(d, vol, delay, hp) {
    if (!A.sound) return; const c = this.ensure(); if (!c) return;
    const t = c.currentTime + (delay || 0), len = Math.floor(c.sampleRate * d), b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    const src = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter();
    fl.type = 'highpass'; fl.frequency.value = hp || 800; src.buffer = b; g.gain.value = vol || 0.2;
    src.connect(fl).connect(g).connect(c.destination); src.start(t);
  },
  dice() { for (let i = 0; i < 6; i++) this.noise(0.05, 0.25, i * 0.11 + Math.random() * 0.04, 1500); },
  build() { this.tone(180, 0.18, 'triangle', 0.25); this.noise(0.08, 0.15, 0, 300); },
  card() { this.noise(0.12, 0.12, 0, 3000); },
  turn() { this.tone(660, 0.18, 'sine', 0.12); this.tone(880, 0.25, 'sine', 0.12, 0.12); },
  // Glocke: Grundton mit schnell verklingenden Obertönen, zweimal angeschlagen
  bell() { [0, .32].forEach((d, k) => [[1, 1.5, .3], [2.01, 1, .16], [2.99, .6, .09], [4.17, .35, .06]].forEach(([m, len, v]) => this.tone((k ? 988 : 784) * m, len, 'sine', v, d))); },
  bad() { this.tone(220, 0.3, 'sawtooth', 0.06); },
  tick() { this.tone(1200, 0.04, 'square', 0.03); },
  win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => this.tone(f, 0.35, 'triangle', 0.15, i * 0.14)); }
};

/* ---------- Hintergrundmusik (im Spiel erzeugt: Laute, Flöte, Bordun, Rahmentrommel) ---------- */
const Music = {
  on: store.get('music', true), vol: store.get('musicVol', 0.5), playing: false, master: null, timer: null, next: 0, step: 0,
  BPM: 84,
  CH: { Dm: [50, 53, 57], C: [48, 52, 55], F: [53, 57, 60], G: [55, 59, 62], Am: [57, 60, 64], A: [57, 61, 64], Bb: [46, 50, 53] },
  A: { mel: [[69, 67, 65, 67], [64, 0, 62, 64], [65, 67, 69, 72], [71, 0, 69, 0], [69, 67, 65, 64], [62, 64, 65, 67], [65, 64, 62, 61], [62, 0, 0, 0]], ch: ['Dm', 'C', 'F', 'G', 'Dm', 'C', 'A', 'Dm'] },
  B: { mel: [[74, 0, 72, 69], [72, 0, 71, 67], [69, 72, 74, 76], [74, 0, 0, 72], [71, 69, 67, 69], [65, 67, 69, 67], [65, 64, 61, 64], [62, 0, 0, 0]], ch: ['Bb', 'C', 'F', 'Dm', 'G', 'F', 'A', 'Dm'] },
  hz: m => 440 * Math.pow(2, (m - 69) / 12),
  start() {
    if (this.playing || !this.on) return;
    const c = Snd.ensure(); if (!c) return;
    this.master = c.createGain(); this.master.gain.value = 0.0001; this.master.connect(c.destination);
    this.master.gain.exponentialRampToValueAtTime(Math.max(0.0001, this.vol * 0.32), c.currentTime + 2);
    this.playing = true; this.next = c.currentTime + 0.2; this.step = 0;
    this.drone();
    this.timer = setInterval(() => this.tick(), 90);
  },
  stop() {
    if (!this.playing) return; const c = Snd.ctx; this.playing = false; clearInterval(this.timer);
    const m = this.master; if (m && c) { m.gain.cancelScheduledValues(c.currentTime); m.gain.setValueAtTime(m.gain.value, c.currentTime); m.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.6); setTimeout(() => { try { m.disconnect(); } catch (e) { } }, 800); }
    (this.drones || []).forEach(o => { try { o.stop(c.currentTime + 0.7); } catch (e) { } }); this.drones = [];
  },
  setVol(v) { this.vol = v; store.set('musicVol', v); const c = Snd.ctx; if (this.master && c) this.master.gain.setTargetAtTime(Math.max(0.0001, v * 0.32), c.currentTime, 0.2); },
  toggle() { this.on = !this.on; store.set('music', this.on); if (this.on) this.start(); else this.stop(); },
  drone() {
    const c = Snd.ctx; this.drones = [];
    [[38, 0.05], [45, 0.03]].forEach(([m, g]) => {
      const o = c.createOscillator(), f = c.createBiquadFilter(), gn = c.createGain();
      o.type = 'sawtooth'; o.frequency.value = this.hz(m); f.type = 'lowpass'; f.frequency.value = 320; gn.gain.value = g;
      o.connect(f).connect(gn).connect(this.master); o.start(); this.drones.push(o);
    });
  },
  lute(m, t, v) {
    const c = Snd.ctx, o = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = 'triangle'; o2.type = 'sawtooth'; o.frequency.value = o2.frequency.value = this.hz(m); o2.detune.value = 6;
    f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(500, t + 0.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    const g2 = c.createGain(); g2.gain.value = 0.35; o.connect(f); o2.connect(g2).connect(f); f.connect(g).connect(this.master);
    o.start(t); o2.start(t); o.stop(t + 1.2); o2.stop(t + 1.2);
  },
  flute(m, t, d) {
    const c = Snd.ctx, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sine'; o.frequency.value = this.hz(m); lfo.frequency.value = 5.2; lg.gain.value = this.hz(m) * 0.006;
    lfo.connect(lg).connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 2400;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.07); g.gain.setValueAtTime(0.16, t + d * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(f).connect(g).connect(this.master); o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
    const n = Snd.ctx.createBufferSource(), len = Math.floor(c.sampleRate * 0.08), b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len) * 0.4;
    const nf = c.createBiquadFilter(), ng = c.createGain(); nf.type = 'bandpass'; nf.frequency.value = this.hz(m) * 2; ng.gain.value = 0.05; n.buffer = b; n.connect(nf).connect(ng).connect(this.master); n.start(t);
  },
  drum(t, v) {
    const c = Snd.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(48, t + 0.18);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.35);
  },
  tick() {
    const c = Snd.ctx; if (!c || !this.playing) return;
    const e = 60 / this.BPM / 2; // Achtel
    while (this.next < c.currentTime + 0.35) {
      const bar = Math.floor(this.step / 8) % 24, pos = this.step % 8, sec = bar < 8 ? this.A : bar < 16 ? this.B : this.A, b = bar % 8, melody = bar < 16;
      const ch = this.CH[sec.ch[b]], pat = [0, 1, 2, 1, 0, 2, 1, 2];
      this.lute(ch[pat[pos]] + (pos % 4 === 0 ? 0 : 12), this.next, pos % 4 === 0 ? 0.16 : 0.09);
      if (pos === 0 || pos === 4) this.drum(this.next, pos === 0 ? 0.22 : 0.12);
      if (pos === 6 && b % 2 === 1) this.drum(this.next, 0.08);
      if (melody && pos % 2 === 0) {
        const q = pos / 2, m = sec.mel[b][q];
        if (m) { let len = 1; while (q + len < 4 && sec.mel[b][q + len] === 0) len++; this.flute(m, this.next, len * e * 2 * 0.95); }
      }
      this.next += e; this.step++;
    }
  }
};
document.addEventListener('visibilitychange', () => { if (document.hidden) Music.stop(); else if (Music.on && A.screen === 'game') Music.start(); });
const musicBtnHTML = () => `<button class="tbtn" data-act="music" aria-label="Musik an/aus" id="musBtn" title="Hintergrundmusik">${I(Music.on ? 'note' : 'nonote')}</button>`;

/* ---------- Helfer ---------- */
const S = () => A.S;
function pcolor(i) { if (i === 'N') return NEUTRAL; const p = A.S && A.S.players[i]; return p ? COLORS[p.color].hex : '#999'; }
function ckey(i) { if (i === 'N') return 'N'; const p = A.S && A.S.players[i]; return p ? p.color : 'N'; }
function pname(i) { if (i === 'N') return 'Neutral'; const p = A.S.players[i]; return p ? p.name : '?'; }
function pTag(i) { return `<b style="color:${pcolor(i) === '#f2eee6' ? '#fff' : pcolor(i)}">${esc(pname(i))}</b>`; }
function resIcon(r, cls) { if (window.IMG && IMG.cards[r]) return `<img class="ri rimg ${cls || ''}" src="${IMG.cards[r]}" alt="${RES_DE[r]}" title="${RES_DE[r]}">`; return `<svg class="ri ${cls || ''}" viewBox="-10 -10 20 20"><use href="#i-${r}" x="-10" y="-10" width="20" height="20"/></svg>`; }
function logHTML(m) {
  return esc(m).replace(/\{p(\d+)\}/g, (_, i) => pTag(+i)).replace(/\{r:(\w+)\}/g, (_, r) => resIcon(r));
}
function miniRes(o) { const out = RES.filter(r => o[r]).map(r => `${o[r]}×${resIcon(r)}`).join(' '); return `<span class="mini">${out || '–'}</span>`; }
function costIcons(c) { return `<span class="cost">${Object.keys(c).map(r => Array(c[r]).fill(resIcon(r, 'cimg')).join('')).join('')}</span>`; }
function toast(msg, err) {
  const w = $('#toasts');
  if ([...w.children].some(d => d.innerHTML === msg)) return; const d = document.createElement('div'); d.className = 'toast' + (err ? ' err' : ''); d.innerHTML = msg; w.appendChild(d);
  setTimeout(() => d.remove(), 3300); if (err) Snd.bad();
}
function banner(text) { const b = $('#banner'); b.innerHTML = `<div>${esc(text)}</div>`; b.classList.remove('hidden'); clearTimeout(banner.t); banner.t = setTimeout(() => b.classList.add('hidden'), 1700); }
function show(id) { ['home', 'lobby', 'localSetup', 'game'].forEach(s => $('#' + s).classList.toggle('hidden', s !== id)); A.screen = id; setTimeout(keepAwake, 0); }

function mySeat() {
  const s = A.S; if (!s) return null;
  if (A.mode === 'online') { const i = s.players.findIndex(p => p.id === Net.uid); return i < 0 ? null : i; }
  const a = G.actor(s);
  if (a !== null && a !== undefined && !s.players[a].bot) { A.lastHuman = a; return a; }
  if (A.lastHuman !== undefined) return A.lastHuman;
  const h = s.players.findIndex(p => !p.bot); return h < 0 ? null : h;
}
function canAct() { const s = A.S; if (!s || s.phase === 'end' || A.introRunning) return false; const a = G.actor(s); return a !== null && a === A.me && !s.players[a].bot; }

/* ---------- Startseite ---------- */
function renderHome() {
  show('home');
  $('#home').innerHTML = `<div class="home-card">
    <div class="home-hero" id="heroWrap"><div class="hero-tilt" id="heroTilt">
      ${window.IMG2 ? `<img src="${IMG2.hero}" alt="Eine Insel aus Landschaftsfeldern mit Dörfern und Schiffen" class="hero-img"><div class="hero-shine"></div>` : ART.heroSVG()}
    </div></div>
    <div class="frame home-frame">
      <h1 class="logo">Inselreich</h1>
      <div class="orn" aria-hidden="true"><span></span>${compass()}<span></span></div>
      <p class="home-sub">Besiedle die Insel, handle mit Rohstoffen und baue dein Reich – mit 2 bis 6 Spielern, online oder an einem Gerät.</p>
      <label class="field"><input id="nameIn" maxlength="18" placeholder="Dein Name …" value="${esc(A.name)}" aria-label="Dein Name">${I('quill')}</label>
      <h3 class="caps">Online spielen</h3>
      <div id="onlineBox"><p class="note">Verbinde …</p></div>
      <h3 class="caps">An diesem Gerät</h3>
      <div class="vlist">
        ${(() => { const v = loadLocalSave(); if (!v) return ''; const d = new Date(v.t); return `<button class="btn gold big" data-act="resumeLocal">${I('play')} Letzte Partie fortsetzen</button><p class="note">Gespeichert am ${d.toLocaleDateString('de-CH')} um ${d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' })} · ${v.s.players.map(p => esc(p.name)).join(', ')}</p>`; })()}
        <button class="btn green big" data-act="localSetup">${I('play')} Lokales Spiel einrichten</button>
        <button class="btn" data-act="quickBot">${I('robotico')} Schnellstart gegen 2 Computer</button>
        <div class="row"><button class="btn ghost" style="flex:1" data-act="help">${I('help')} Spielregeln</button><button class="btn ghost" style="flex:1" data-act="intro">▶ Intro</button><button class="btn ghost" style="flex:1" data-act="music" id="homeMus">${I(Music.on ? 'note' : 'nonote')} Musik ${Music.on ? 'an' : 'aus'}</button></div>
      </div>
    </div></div>`;
  $('#nameIn').addEventListener('input', e => { A.name = e.target.value.trim(); store.set('name', A.name); });
  const wrap = $('#heroWrap'), tilt = $('#heroTilt');
  if (wrap && tilt && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    $('#home').onpointermove = e => { const r = wrap.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; tilt.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg'); tilt.style.setProperty('--ry', (x * 9).toFixed(2) + 'deg'); };
    $('#home').onpointerleave = () => { tilt.style.setProperty('--rx', '0deg'); tilt.style.setProperty('--ry', '0deg'); };
  }
  renderOnlineBox();
}
function compass() { return `<svg viewBox="-12 -12 24 24" class="compass" aria-hidden="true"><circle r="7" fill="none" stroke="currentColor" stroke-width="1"/><path d="M0-11L2-2L11 0L2 2L0 11L-2 2L-11 0L-2-2Z" fill="currentColor"/><path d="M0-11L2-2L0 0ZM11 0L2 2L0 0ZM0 11L-2 2L0 0ZM-11 0L-2-2L0 0Z" fill="rgba(0,0,0,.35)"/></svg>`; }
function recentGames() { return store.get('recent', []).filter(g => Date.now() - g.t < 1000 * 60 * 60 * 24 * 7); }
function rememberGame(id) { const r = recentGames().filter(g => g.id !== id); r.unshift({ id, t: Date.now() }); store.set('recent', r.slice(0, 6)); }
function renderOnlineBox() {
  const box = $('#onlineBox'); if (!box) return;
  if (!Net.ready) {
    box.innerHTML = `<div class="infobox"><p class="note warn">${esc(Net.reason || 'Verbinde …')}</p>
      <p class="note">Für das Online-Spiel brauchen alle Geräte Internet. Lokal am selben Gerät kannst du jederzeit spielen.</p></div>`;
    return;
  }
  const list = (A.openGames || []), rec = recentGames();
  box.innerHTML = `${Net.reason ? `<p class="note warn">${esc(Net.reason)}</p>` : ''}
    ${Net.mode === 'p2p' ? '<p class="note">Online über das Internet – ohne Konto. Alle öffnen diese Spieldatei, einer erstellt die Partie, die anderen geben den Code ein.</p>' : ''}
    <div class="joinbox">
      <button class="btn primary big" data-act="newOnline">${I('play')} Neue Partie erstellen</button>
      <div class="codejoin"><label for="codeIn" class="note">Code von Freunden:</label>
        <div class="row"><input id="codeIn" class="codein" maxlength="4" placeholder="ABCD" autocomplete="off" spellcheck="false" aria-label="Partie-Code"><button class="btn green" data-act="joinCode">Beitreten</button></div></div>
    </div>
    ${list.length ? `<p class="note" style="margin:12px 0 6px">Offene Partien – einfach antippen:</p><div class="open-list">${list.map(g => `<div class="open-item"><span><b class="mono">${esc(g.id)}</b> · ${esc(g.hostName || 'Gastgeber')}</span><button class="btn" data-act="openGame" data-id="${esc(g.id)}">Beitreten</button></div>`).join('')}</div>` : ''}
    ${rec.length ? `<p class="note" style="margin:12px 0 6px">Zuletzt gespielt – weiterspielen:</p><div class="open-list">${rec.map(g => `<div class="open-item"><span><b class="mono">${esc(g.id)}</b></span><button class="btn ghost" data-act="openGame" data-id="${esc(g.id)}">Öffnen</button></div>`).join('')}</div>` : ''}`;
  const ci = $('#codeIn'); if (ci) { ci.addEventListener('input', () => { ci.value = ci.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); }); ci.addEventListener('keydown', e => { if (e.key === 'Enter') openGame(ci.value); }); }
}
function inviteHTML(id) {
  if (Net.mode === 'p2p') return `<div class="invite">
    <div class="codebig" aria-label="Partie-Code">${[...id].map(c => `<span>${esc(c)}</span>`).join('')}</div>
    <div class="row wrap">${webHosted() ? '<button class="btn primary" data-act="copyLink">Einladungslink kopieren</button>' : ''}<button class="btn ${webHosted() ? '' : 'primary'}" data-act="copyCode">Code kopieren</button><button class="btn" data-act="copyInvite">Einladungstext kopieren</button></div>
    ${webHosted() ? `<input class="linkbox" readonly value="${esc(inviteLink(id))}" aria-label="Einladungslink" onclick="this.select()">` : ''}
    <details class="howto" open><summary>So kommen deine Freunde dazu</summary><ol>
      <li>${webHosted() ? 'Schicke ihnen den Einladungslink – sie landen direkt in deiner Partie.' : 'Schicke ihnen einmalig diese Spieldatei (Inselreich.html), z. B. per WhatsApp oder E-Mail.'}</li>
      <li>Sie öffnen die Datei im Browser (Handy oder Computer), geben ihren Namen und den Code <b class="mono">${esc(id)}</b> ein und tippen auf „Beitreten“.</li>
      <li>Alle brauchen Internet. Lass dieses Fenster offen – du bist der Gastgeber, über dich läuft die Partie.</li>
    </ol></details></div>`;
  return `<div class="invite">
    <div class="codebig" aria-label="Partie-Code">${[...id].map(c => `<span>${esc(c)}</span>`).join('')}</div>
    <div class="row wrap"><button class="btn primary" data-act="copyLink">${I('trade')} Einladungslink kopieren</button><button class="btn" data-act="copyInvite">Einladungstext kopieren</button><button class="btn ghost" data-act="copyCode">Nur Code kopieren</button></div>
    <input class="linkbox" readonly value="${esc(inviteLink(id))}" aria-label="Einladungslink" onclick="this.select()">
    <details class="howto"><summary>So kommen deine Freunde dazu</summary><ol>
      <li><b>Einmalig freigeben:</b> Öffne Inselreich auf claude.ai, tippe oben auf „Teilen“ und lade deine Freunde per E-Mail mit Bearbeitungsrecht ein. Nur mit diesem Recht können sie Züge machen.</li>
      <li><b>Link oder Code schicken</b>, zum Beispiel per WhatsApp.</li>
      <li>Deine Freunde melden sich bei Claude an (ein kostenloses Konto reicht), öffnen den Link und landen direkt in deiner Partie. Alternativ tippen sie auf der Startseite den Code ein.</li>
    </ol></details></div>`;
}
function joinPromptHTML(id) {
  return `<h2>Einladung zu Partie ${esc(id)}</h2><p>Du wurdest zu einer Inselreich-Partie eingeladen. Wie heisst du?</p>
    <label class="field"><input id="joinName" maxlength="18" placeholder="Dein Name …" value="${esc(A.name)}" aria-label="Dein Name"></label>
    <div class="foot"><button class="btn ghost" data-act="close">Abbrechen</button><button class="btn green" data-act="joinFromLink" data-id="${esc(id)}">Partie beitreten</button></div>`;
}
async function copyText(t, okMsg) {
  try { await navigator.clipboard.writeText(t); toast(okMsg); }
  catch (e) { toast('Kopieren nicht möglich – markiere den Text und kopiere ihn von Hand.', true); }
}

/* ---------- Optionen ---------- */
const OPTS = [
  { g: 'Spielablauf', k: 'vp', t: 'Siegpunkte', d: 'Punkte zum Sieg (Standard 10)', ic: 'o_trophy', step: [5, 15] },
  { g: 'Spielablauf', k: 'extraBuild', t: 'Extra-Bauphase', d: 'Nur bei 5–6 Spielern: Nach jedem Zug dürfen alle anderen kurz bauen', ic: 'b_house' },
  { g: 'Spielablauf', k: 'events', t: 'Ereigniskarten', d: 'Zu Beginn jeder Runde kann ein Ereignis eintreten – mit Erklärung im Spiel', ic: 'o_cards', vals: [0, 1, 2], labels: ['aus', 'selten', 'normal'] },
  { g: 'Spielablauf', k: 'timer', t: 'Zug-Timer', d: 'Zeit pro Zug, danach endet er automatisch', ic: 'o_mount', vals: [0, 60, 90, 120], svg: 'hourglass' },
  { g: 'Fairness', k: 'fairBoard', t: 'Fairer Spielplan', d: 'Keine gleichen Zahlen nebeneinander, 6 und 8 nie benachbart', ic: 'o_mount' },
  { g: 'Fairness', k: 'fairDice', t: 'Faire Würfel', d: 'Würfe aus gemischtem Stapel aller 36 Kombinationen', ic: 'o_dice' },
  { g: 'Fairness', k: 'seven', t: 'Die 7 (Räuber)', d: '„Seltener“: Die 7 fällt nur noch etwa jeden 10. statt jeden 6. Wurf', ic: 'o_dice', vals: [1, 0.5], labels: ['normal', 'seltener'] },
  { g: 'Fairness', k: 'friendly', t: 'Freundlicher Räuber', d: 'Wer höchstens 2 Punkte hat, wird verschont', robber: true },
  { g: 'Komfort & Optik', k: 'tips', t: 'Starthilfe', d: 'Gute Startplätze werden mit Stern markiert', svg: 'star' },
  { g: 'Komfort & Optik', k: 'xmas', t: 'Weihnachts-Skin', d: 'Verschneite Insel, Lichterketten und Schnee', svg: 'tree' }
];
function optIcon(o) {
  if (o.robber && window.IMG) return `<img src="${IMG.robber}" alt="" class="oico robber-ico">`;
  if (o.svg) return `<span class="oico svgico">${I(o.svg)}</span>`;
  return window.IMG2 && IMG2[o.ic] ? `<img src="${IMG2[o.ic]}" alt="" class="oico">` : '';
}
const CHOICES = [
  { k: 'mode', t: 'Spielmodus', items: [['island', 'Insel', 'Das klassische Spiel: besiedle die Insel', 'o_mount'], ['sea', 'Seefahrt', 'Inselwelt: mit Expeditionsschiffen kleine Inseln besiedeln, Gold und Piraten', 'o_ship']] },
  { k: 'scen', t: 'Szenario (Seefahrt)', onlyIf: o => o.mode === 'sea', items: [['inseln', 'Inselwelt', 'Viele kleine Inseln · Startinseln frei wählbar · Entdecker-Bonus für die meisten Inseln · 11 Punkte', 'mapsea:inseln'], ['nebel', 'Inselwelt im Nebel', 'Die fernen Inseln sind verborgen, bis ein Schiff sie erreicht · 11 Punkte', 'mapsea:nebel']] },
  { k: 'size', t: 'Inselgrösse', items: [['normal', 'Normal', o => (o.mode === 'sea' ? '10 Inseln · 30 Landfelder' : '19 Landfelder') + ' · 2–4 Spieler', 'map'], ['big', 'Gross', o => (o.mode === 'sea' ? '13 Inseln · 38 Landfelder' : '30 Landfelder') + ' · 2–6 Spieler · mehr Platz', 'map']] }
];
function miniMap(id) {
  const L = G.LAYOUTS[id]; if (!L) return '';
  const S3 = Math.sqrt(3), cols = ['#3f7d2c', '#9cc25a', '#e2b64a', '#b8643a', '#8c8c8c'], hx = [];
  for (let q = -6; q <= 6; q++) for (let r = -6; r <= 6; r++) if (L.isLand(q, r)) hx.push([1.5 * q, S3 * (r + q / 2), L.fog && L.fog(q, r) ? '#b8bcc6' : L.sea && !L.home(q, r) ? '#d8bd6a' : cols[((q * 7 + r * 13) % 5 + 5) % 5]]);
  const cx = (Math.min(...hx.map(h => h[0])) + Math.max(...hx.map(h => h[0]))) / 2, cy = (Math.min(...hx.map(h => h[1])) + Math.max(...hx.map(h => h[1]))) / 2;
  const pts = (x, y) => [0, 1, 2, 3, 4, 5].map(k => `${(x + .92 * Math.cos(k * Math.PI / 3)).toFixed(2)},${(y + .92 * Math.sin(k * Math.PI / 3)).toFixed(2)}`).join(' ');
  const vb = L.sea ? 10.6 : 7.5;
  return `<svg viewBox="-${vb} -${vb} ${vb * 2} ${vb * 2}" class="minimap" aria-hidden="true"><circle r="${vb - .2}" fill="#2f6f9a"/>${hx.map(([x, y, c]) => `<polygon points="${pts(x - cx, y - cy)}" fill="${c}" stroke="#2a1a10" stroke-width=".15"/>`).join('')}</svg>`;
}
function choiceHTML(o, editable) {
  if (o.scen !== 'nebel') o.scen = 'inseln';
  return `<div class="choices">${CHOICES.filter(c => !c.onlyIf || c.onlyIf(o)).map(c => `<div class="chgroup"><h4 class="caps">${c.t}</h4><div class="chrow">${c.items.map(([v, label, desc, ic, soon]) => `<button class="chcard ${o[c.k] === v ? 'on' : ''}" data-optchoice="${c.k}" data-v="${v}" ${soon || !editable ? 'disabled' : ''} aria-pressed="${o[c.k] === v}"><span class="chimg">${ic === 'map' ? miniMap(o.mode === 'sea' ? 'sea_' + (o.scen === 'nebel' ? 'nebel' : 'inseln') + '_' + v : v) : ic.startsWith('mapsea:') ? miniMap('sea_' + ic.slice(7) + '_' + (o.size === 'big' ? 'big' : 'normal')) : (window.IMG2 && IMG2[ic] ? `<img src="${IMG2[ic]}" alt="">` : '')}</span><b>${label}</b><small>${typeof desc === 'function' ? desc(o) : desc}</small>${soon ? '<span class="soon">bald</span>' : ''}</button>`).join('')}</div></div>`).join('')}</div>`;
}
function optsHTML(o, editable, noChoices) {
  const groups = [...new Set(OPTS.map(x => x.g))];
  return (noChoices ? '' : choiceHTML(o, editable)) + groups.map(g => `<div class="ogroup"><h4 class="caps">${g}</h4><div class="opts">${OPTS.filter(x => x.g === g).map(x => {
    let ctl;
    if (x.step) ctl = `<div class="stepper"><button data-optstep="${x.k}" data-d="-1" ${editable ? '' : 'disabled'} aria-label="weniger">−</button><b>${o[x.k]}</b><button data-optstep="${x.k}" data-d="1" ${editable ? '' : 'disabled'} aria-label="mehr">+</button></div>`;
    else if (x.vals) ctl = `<select data-opt="${x.k}" ${editable ? '' : 'disabled'} aria-label="${x.t}">${x.vals.map((v, vi) => `<option value="${v}" ${o[x.k] === v ? 'selected' : ''}>${x.labels ? x.labels[vi] : (!v ? 'aus' : v + ' s')}</option>`).join('')}</select>`;
    else ctl = `<button class="switch ${o[x.k] ? 'on' : ''}" data-opt="${x.k}" ${editable ? '' : 'disabled'} role="switch" aria-checked="${!!o[x.k]}" aria-label="${x.t}"></button>`;
    return `<div class="opt">${optIcon(x)}<span class="otx"><b>${x.t}</b><small>${x.d}</small></span>${ctl}</div>`;
  }).join('')}</div></div>`).join('');
}
function bindOpts(root, o, onChange) {
  $$('[data-optchoice]', root).forEach(el => el.addEventListener('click', () => {
    const k = el.dataset.optchoice; o[k] = el.dataset.v;
    $$(`[data-optchoice="${k}"]`, root).forEach(x => { x.classList.toggle('on', x === el); x.setAttribute('aria-pressed', x === el); });
    onChange(k);
  }));
  $$('[data-opt]', root).forEach(el => {
    const k = el.dataset.opt;
    if (el.tagName === 'SELECT') el.addEventListener('change', () => { o[k] = +el.value; onChange(k); });
    else el.addEventListener('click', () => { o[k] = !o[k]; el.classList.toggle('on', o[k]); el.setAttribute('aria-checked', o[k]); onChange(k); });
  });
  $$('[data-optstep]', root).forEach(el => el.addEventListener('click', () => {
    const k = el.dataset.optstep, def = OPTS.find(x => x.k === k);
    o[k] = Math.max(def.step[0], Math.min(def.step[1], (o[k] || 10) + +el.dataset.d));
    el.parentElement.querySelector('b').textContent = o[k]; onChange();
  }));
}

/* ---------- Lokales Spiel ---------- */
const TYPES = [['human', 'Mensch'], ['easy', 'Computer – leicht'], ['normal', 'Computer – normal'], ['hard', 'Computer – schwer']];
function loadLocalCfg() {
  let c = store.get('localCfg', null);
  if (c && c.seats && !c.players) c = { players: c.seats.filter(x => x.on).map(x => ({ name: x.name, color: x.color, type: x.bot ? 'normal' : 'human' })), opts: c.opts };
  if (!c || !c.players || c.players.length < 2) c = { players: [{ name: A.name || 'Spieler 1', color: 'red', type: 'human' }, { name: BOTNAMES[0], color: 'blue', type: 'normal' }, { name: BOTNAMES[1], color: 'orange', type: 'normal' }], opts: G.defaultOpts() };
  c.opts = Object.assign(G.defaultOpts(), c.opts || {});
  return c;
}
function meeple(col, dim) { return `<svg class="meeple" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5a3.6 3.6 0 0 1 3.6 3.6c0 1.2-.6 2.2-1.4 2.9l5.3 2.2c1 .4 1.4 1.6.9 2.5c-.4.7-1.2 1-2 .8l-2.4-.7l2.2 6.8c.2.7-.3 1.4-1 1.4h-3l-2.2-4.6l-2.2 4.6h-3c-.7 0-1.2-.7-1-1.4l2.2-6.8l-2.4.7c-.8.2-1.6-.1-2-.8c-.5-.9-.1-2.1.9-2.5l5.3-2.2a3.6 3.6 0 0 1-1.4-2.9A3.6 3.6 0 0 1 12 2.5Z" fill="${dim ? '#6a5a48' : col}" stroke="rgba(0,0,0,.55)" stroke-width=".8"/><path d="M10.2 4.4a2 2 0 0 1 2.4-.4" stroke="rgba(255,255,255,.5)" stroke-width="1" fill="none" stroke-linecap="round"/></svg>`; }
function renderLocalSetup() {
  show('localSetup');
  const cfg = A.localCfg = A.localCfg || loadLocalCfg();
  const P = cfg.players, n = P.length;
  const el = $('#localSetup');
  const rows = P.map((pl, i) => `<div class="prow">
      ${meeple(COLORS[pl.color].hex)}
      <input data-lp="name" data-i="${i}" value="${esc(pl.name)}" maxlength="18" aria-label="Name Spieler ${i + 1}">
      <select data-lp="type" data-i="${i}" aria-label="Typ Spieler ${i + 1}">${TYPES.map(([v, l]) => `<option value="${v}" ${pl.type === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <div class="colors">${CORDER.map(c => `<button class="cdot ${pl.color === c ? 'sel' : ''}" style="background:${COLORS[c].hex}" data-act="lpColor" data-i="${i}" data-c="${c}" aria-label="Farbe ${COLORS[c].de}"></button>`).join('')}</div>
      <div class="ordbtns"><button class="sqbtn" data-act="lpMove" data-i="${i}" data-d="-1" ${i ? '' : 'disabled'} aria-label="Nach oben">${I('up')}</button><button class="sqbtn" data-act="lpMove" data-i="${i}" data-d="1" ${i < n - 1 ? '' : 'disabled'} aria-label="Nach unten">${I('down')}</button><button class="sqbtn del" data-act="lpDel" data-i="${i}" ${n > 2 ? '' : 'disabled'} aria-label="Spieler entfernen">${I('trash')}</button></div>
    </div>`).join('') + Array.from({ length: Math.max(0, maxPlayers(cfg.opts) - n) }, (_, k) => `<div class="prow inactive">${meeple('', true)}<span class="ph">Spieler ${n + k + 1} – freier Platz</span>${k === 0 ? `<button class="btn" data-act="lpAdd">+ Spieler hinzufügen</button>` : '<span></span>'}</div>`).join('');
  el.innerHTML = `<div class="local-wrap">
    <aside class="local-art" aria-hidden="true">${window.IMG2 ? `<img src="${IMG2.landscape}" alt="">` : ''}</aside>
    <div class="local-main">
      <div class="ribbon"><h1>Lokales Spiel</h1><p>Mit Freunden an einem Gerät – oder gegen den Computer</p></div>
      <button class="btn back" data-act="home">${I('back')} Zurück</button>
      <div class="frame parch" id="lchoice">${choiceHTML(cfg.opts, true)}</div>
      <div class="frame plist-frame">${rows}</div>
      <p class="note">Die Reihenfolge der Liste bestimmt die Sitzplätze. Wer im Spiel beginnt, wird zu Beginn ausgewürfelt. Mindestens ein Mensch muss mitspielen.</p>
      <div class="frame parch"><div class="tabhead">Optionen</div><div id="lopts">${optsHTML(cfg.opts, true, true)}</div></div>
      <div class="startrow"><button class="btn gold huge" data-act="startLocal">${window.IMG2 ? `<img src="${IMG2.o_swords}" alt="" class="swords">` : ''} Spiel starten</button></div>
    </div></div>`;
  const save = () => store.set('localCfg', cfg);
  $$('[data-lp]', el).forEach(c => {
    const i = +c.dataset.i, k = c.dataset.lp;
    c.addEventListener('change', () => {
      if (k === 'name') P[i].name = c.value.trim().slice(0, 18) || ('Spieler ' + (i + 1));
      if (k === 'type') { const was = P[i].type; P[i].type = c.value; if (was === 'human' && c.value !== 'human' && /^Spieler \d$/.test(P[i].name)) { P[i].name = BOTNAMES.find(b => !P.some(x => x.name === b)) || P[i].name; renderLocalSetup(); } }
      save();
    });
  });
  bindOpts($('#lopts'), cfg.opts, save);
  bindOpts($('#lchoice'), cfg.opts, k => { if (k === 'mode') cfg.opts.vp = cfg.opts.mode === 'sea' ? 11 : 10; if (k === 'scen') cfg.opts.vp = 11; save(); renderLocalSetup(); });
}
function localAction(act, b) {
  const cfg = A.localCfg, P = cfg.players, i = +b.dataset.i;
  if (act === 'lpColor') { const c = b.dataset.c, j = P.findIndex(x => x.color === c); if (j >= 0 && j !== i) P[j].color = P[i].color; P[i].color = c; }
  if (act === 'lpMove') { const j = i + +b.dataset.d; if (j >= 0 && j < P.length) [P[i], P[j]] = [P[j], P[i]]; }
  if (act === 'lpDel' && P.length > 2) P.splice(i, 1);
  if (act === 'lpAdd' && P.length < maxPlayers(cfg.opts)) { const used = new Set(P.map(x => x.color)); P.push({ name: BOTNAMES.find(nm => !P.some(x => x.name === nm)) || 'Spieler ' + (P.length + 1), color: CORDER.find(c => !used.has(c)), type: 'normal' }); }
  store.set('localCfg', cfg); renderLocalSetup();
}
function startLocal(cfgOverride) {
  const cfg = cfgOverride || A.localCfg;
  if (!cfg.players.some(s => s.type === 'human')) { toast('Mindestens ein Mensch muss mitspielen.', true); return; }
  if (cfg.players.length > 4 && cfg.opts.size !== 'big') { cfg.opts.size = 'big'; toast('Für 5–6 Spieler wird die grosse Insel verwendet.'); }
  const players = cfg.players.map((s, i) => ({ id: 'local' + i, name: s.name, color: s.color, bot: s.type !== 'human', level: s.type === 'human' ? 'normal' : s.type }));
  A.mode = 'local'; A.gid = 'local-' + Date.now();
  startGame(G.createGame(players, cfg.opts, (Math.random() * 4294967295) >>> 0));
}
function quickBot() {
  const opts = Object.assign(G.defaultOpts(), (A.localCfg || loadLocalCfg()).opts);
  startLocal({ players: [{ name: A.name || 'Spieler 1', color: 'red', type: 'human' }, { name: BOTNAMES[0], color: 'blue', type: 'normal' }, { name: BOTNAMES[1], color: 'orange', type: 'normal' }], opts });
}

/* ---------- Online-Lobby ---------- */
async function newOnline() {
  if (!A.name) { toast('Bitte zuerst deinen Namen eingeben.', true); $('#nameIn') && $('#nameIn').focus(); return; }
  try {
    const opts = store.get('onlineOpts', G.defaultOpts());
    const id = await Net.createGame(A.name, opts);
    openGame(id);
  } catch (e) { toast('Partie konnte nicht erstellt werden: ' + esc(e && e.message || e), true); }
}
function stopWatch() { A.unsub.forEach(u => { try { u(); } catch (e) { } }); A.unsub = []; }
function noRights(e) {
  modal(`<h2>Keine Berechtigung zum Mitspielen</h2><p>Du kannst die Partie sehen, aber keine Züge machen (${esc(e && e.code || 'kein Schreibrecht')}).</p><p>Bitte den Gastgeber, dich auf claude.ai über „Teilen“ per E-Mail mit Bearbeitungsrecht einzuladen. Danach lädst du diese Seite neu.</p><div class="foot"><button class="btn primary" data-act="close">Verstanden</button></div>`);
}
function connHTML(id, lines, final) {
  return `<h2>Verbinde mit Partie ${esc(id)}</h2><div class="steps">${lines.map(l => `<div class="stp ${l.k}"><span class="sic">${l.k === 'ok' ? '✓' : l.k === 'bad' ? '!' : '…'}</span><span>${esc(l.m)}</span></div>`).join('')}</div>
    <div class="foot"><button class="btn ghost" data-act="cancelJoin">${final ? 'Schliessen' : 'Abbrechen'}</button></div>`;
}
function showConn(id) {
  A.connLines = []; A.connId = id;
  Net.onStep = (k, m) => {
    if (A.connId !== id) return;
    if (k === 'done') { A.connId = null; closeModal(); return; }
    const L = A.connLines; if (L.length) L[L.length - 1].k = (k === 'fail' || k === 'slow') ? L[L.length - 1].k : 'ok';
    if (m) L.push({ k: k === 'fail' || k === 'slow' ? 'bad' : k === 'open' || k === 'server-ok' ? 'ok' : 'run', m });
    modal(connHTML(id, L, k === 'fail'));
  };
  modal(connHTML(id, [{ k: 'run', m: 'Starte …' }]));
}
async function openGame(id) {
  id = String(id || '').toUpperCase().trim();
  if (A.gid === id && A.mode === 'online' && A.unsub.length && A.screen !== 'home') return;
  if (!/^[A-Z0-9]{4}$/.test(id)) { toast('Ungültiger Code.', true); return; }
  if (!A.name) { toast('Bitte zuerst deinen Namen eingeben.', true); return; }
  stopWatch(); A.mode = 'online'; A.gid = id; A.S = null; A.game = null; A.joins = []; A.resp = {}; A.chat = [];
  try { location.hash = 'spiel-' + id; } catch (e) { }
  rememberGame(id);
  let joinedChecked = false;
  if (Net.mode === 'p2p' && !(Net.isHost && Net.isHost() && A.gid === id)) showConn(id);
  const loadTimer = Net.mode === 'p2p' ? null : setTimeout(() => { if (!A.game) toast('Die Partie lässt sich gerade nicht laden …', true); }, 10000);
  A.unsub.push(Net.watchGame(id, (data) => {
    clearTimeout(loadTimer);
    if (data && data.ver && data.ver !== APP_VERSION && !A.verWarned) { A.verWarned = true; toast('Der Gastgeber nutzt eine andere Version des Spiels. Bitte ladet beide die Seite neu.', true); }
    if (!data) { toast(Net.mode === 'p2p' ? 'Partie ' + esc(id) + ' nicht gefunden – stimmt der Code und ist der Gastgeber online?' : 'Partie ' + esc(id) + ' gibt es nicht.', true); stopWatch(); renderHome(); watchHome(); return; }
    A.game = data;
    if (A.connId === id) { A.connId = null; closeModal(); }
    if (data.status === 'lobby') { if (A.screen !== 'lobby') renderLobby(); else renderLobbyBody(); }
    else if (data.s) {
      const ns = JSON.parse(data.s);
      if (!A.S && !ns.players.some(p => p.id === Net.uid)) toast('Diese Partie läuft schon – du schaust zu.');
      if (!A.S || ns.v > A.S.v || (A.S.seed !== ns.seed)) {
        const fresh = !A.S || A.S.seed !== ns.seed;
        if (fresh) startGame(ns, true); else setState(ns, false);
      }
    }
  }, (e) => toast('Verbindung verloren (' + esc(e.code) + ').', true)));
  A.unsub.push(Net.watchJoins(id, (list) => {
    A.joins = list;
    if (!joinedChecked && A.game && A.game.status === 'lobby') {
      joinedChecked = true;
      if (!list.some(j => j.id === Net.uid)) {
        const taken = new Set(list.map(j => j.color).concat(JSON.parse(A.game.bots || '[]').map(b => b.color)));
        if (list.length + JSON.parse(A.game.bots || '[]').length >= maxPlayers(JSON.parse(A.game.opts || '{}'))) { toast('Diese Partie ist voll.', true); return; }
        Net.join(id, { name: A.name, color: CORDER.find(c => !taken.has(c)) || 'red', ready: false }).catch(e => noRights(e));
      }
    }
    if (A.screen === 'lobby') renderLobbyBody();
  }));
  A.unsub.push(Net.watchResponses(id, (list) => {
    if (!A.S) return;
    list.forEach(r => { const seat = A.S.players.findIndex(p => p.id === r.id); if (seat >= 0 && r.tid) { (A.resp[r.tid] = A.resp[r.tid] || {})[seat] = r; } });
    if (A.screen === 'game') renderModal();
  }));
  A.unsub.push(Net.watchChat(id, (list) => {
    const all = [];
    list.forEach(d => (d.msgs || []).forEach(m => all.push({ uid: d.id, t: m.t, x: String(m.x || '').slice(0, 140) })));
    all.sort((a, b) => a.t - b.t);
    const known = new Set(A.chat.map(c => c.uid + c.t));
    const fresh = all.filter(c => !known.has(c.uid + c.t));
    A.chat = all.slice(-40);
    if (A.S && A.screen === 'game') { renderChat(); fresh.forEach(c => { if (Date.now() - c.t < 15000) bubble(A.S.players.findIndex(p => p.id === c.uid), c.x); }); }
  }));
}
function renderLobby() { show('lobby'); $('#lobby').innerHTML = `<div class="lobby-card" id="lobbyCard"></div>`; renderLobbyBody(); }
function renderLobbyBody() {
  const card = $('#lobbyCard'); if (!card || !A.game) return;
  const g = A.game, host = g.host === Net.uid, bots = JSON.parse(g.bots || '[]'), opts = JSON.parse(g.opts || '{}');
  const me = A.joins.find(j => j.id === Net.uid);
  const taken = new Set(A.joins.filter(j => j.id !== Net.uid).map(j => j.color).concat(bots.map(b => b.color)));
  const seats = A.joins.map(j => ({ name: j.name, color: j.color, ready: j.ready, host: j.id === g.host, me: j.id === Net.uid })).concat(bots.map((b, i) => ({ name: b.name, color: b.color, bot: true, i })));
  const colorsUsed = seats.map(s => s.color);
  const dup = colorsUsed.length !== new Set(colorsUsed).size;
  const allReady = A.joins.every(j => j.ready || j.id === g.host);
  const canStart = host && seats.length >= 2 && seats.length <= maxPlayers(opts) && !dup && allReady;
  const focus = document.activeElement && document.activeElement.id;
  card.innerHTML = `
    <div class="lobby-head"><h1 class="lobbytitle">Warteraum</h1><button class="btn ghost" data-act="leaveLobby">${I('home')} Verlassen</button></div>
    ${inviteHTML(A.gid)}
    <h3 class="caps">Spieler (${seats.length}/${maxPlayers(opts)})</h3>
    <div class="seats">${seats.map(s => `<div class="seat">
       <svg class="sw" viewBox="-10 -10 20 20" style="color:${COLORS[s.color] ? COLORS[s.color].hex : '#999'}"><use href="#i-house" x="-10" y="-10" width="20" height="20"/></svg>
       <span class="nm">${esc(s.name)} ${s.me ? '<span class="tag">du</span>' : ''}</span>
       <span>${s.host ? '<span class="tag">Gastgeber</span>' : s.bot ? '<span class="tag">Computer</span>' : s.ready ? '<span class="tag ok">bereit</span>' : '<span class="tag">wartet</span>'}</span>
       ${s.bot && host ? `<button class="btn ghost" data-act="rmBot" data-i="${s.i}" aria-label="Computer entfernen">✕</button>` : '<span></span>'}
     </div>`).join('')}
     ${host && seats.length < maxPlayers(opts) ? `<button class="btn" data-act="addBot">+ Computer-Gegner hinzufügen</button>` : ''}</div>
    ${me ? `<div class="home-panel"><div class="row"><input id="lname" value="${esc(me.name)}" maxlength="18" aria-label="Dein Name"><div class="colors">${CORDER.map(c => `<button class="cdot ${me.color === c ? 'sel' : ''}" style="background:${COLORS[c].hex}" data-act="pickColor" data-c="${c}" ${taken.has(c) ? 'disabled' : ''} aria-label="${COLORS[c].de}"></button>`).join('')}</div>
      ${host ? '' : `<button class="btn ${me.ready ? '' : 'primary'}" data-act="toggleReady">${me.ready ? 'Doch nicht bereit' : 'Ich bin bereit'}</button>`}</div></div>` : '<p class="note">Trete bei …</p>'}
    <h3 style="color:var(--gold2)">Optionen ${host ? '' : '<span class="note">(stellt der Gastgeber ein)</span>'}</h3>
    <div id="oopts">${optsHTML(Object.assign(G.defaultOpts(), opts), host)}</div>
    ${host ? `<div class="row" style="justify-content:flex-end"><span class="note">${dup ? 'Zwei Spieler haben dieselbe Farbe.' : !allReady ? 'Warte, bis alle bereit sind.' : seats.length < 2 ? 'Mindestens 2 Spieler.' : ''}</span><button class="btn primary" data-act="startOnline" ${canStart ? '' : 'disabled'}>Spiel starten</button></div>` : '<p class="note">Der Gastgeber startet das Spiel, sobald alle bereit sind.</p>'}`;
  if (host) { const o = Object.assign(G.defaultOpts(), opts); bindOpts($('#oopts'), o, k => { if (k === 'mode' || k === 'scen') o.vp = o.mode === 'sea' ? 11 : 10; store.set('onlineOpts', o); Net.updateGame(A.gid, { opts: JSON.stringify(o) }); }); }
  const ln = $('#lname'); if (ln) { ln.addEventListener('change', () => { const n = ln.value.trim().slice(0, 18); if (n) { A.name = n; store.set('name', n); Net.join(A.gid, Object.assign({}, me, { name: n, t: me.t })); } }); if (focus === 'lname') ln.focus(); }
}
function startOnline() {
  const g = A.game, bots = JSON.parse(g.bots || '[]'), opts = Object.assign(G.defaultOpts(), JSON.parse(g.opts || '{}'));
  const players = A.joins.map(j => ({ id: j.id, name: j.name, color: j.color, bot: false })).concat(bots.map((b, i) => ({ id: 'bot' + i, name: b.name, color: b.color, bot: true }))).slice(0, maxPlayers(opts));
  if (players.length > 4) opts.size = 'big';
  const s = G.createGame(players, opts, (Math.random() * 4294967295) >>> 0);
  Net.pushState(A.gid, s, 'play').catch(e => toast('Start fehlgeschlagen: ' + esc(e.code || e.message), true));
}

/* ---------- Spielbildschirm ---------- */
function buildGameDOM() {
  $('#game').innerHTML = `
  <header class="topbar"><div class="plist" id="plist"></div>
    <div class="tools">
      <button class="tbtn desk-only" data-act="help" aria-label="Spielregeln">${I('help')}</button>
      ${musicBtnHTML()}
      <button class="tbtn desk-only" data-act="sound" aria-label="Ton an/aus" id="sndBtn">${I(A.sound ? 'sound' : 'mute')}</button>
      <button class="tbtn mobile-only" data-act="side" aria-label="Verlauf und Chat">${I('log')}</button>
      <button class="tbtn" data-act="menu" aria-label="Menü">${I('home')}</button>
    </div></header>
  <main class="stage" id="stage">
    <svg id="board" viewBox="-5.9 -6.4 11.8 12.9" preserveAspectRatio="xMidYMid meet" aria-label="Spielbrett">
      <g id="cam">
      <g id="gHex"></g><g id="gLight" pointer-events="none"></g><g id="gHarb"></g><g id="gGlow"></g><g id="gChip"></g><g id="gRoad"></g><g id="gBld"></g><g id="gRob"></g><g id="gTips"></g><g id="gHi"></g><g id="gCollect"></g></g>
    </svg>
    <div class="prompt" id="prompt"></div>
    <div class="dice hidden" id="dice"></div>
    <div id="confirm"></div>
    <div class="zoomctl"><button class="tbtn" data-act="zoomIn" aria-label="Vergrössern">+</button><button class="tbtn" data-act="zoomOut" aria-label="Verkleinern">−</button></div>
  </main>
  <aside class="side" id="side">
    <h3 class="loghead">${window.IMG2 ? `<img src="${IMG2.i_scroll}" alt="" class="scroll-ico">` : ''}Ereignisprotokoll <button class="tbtn mobile-only" data-act="side" aria-label="Schliessen">✕</button></h3>
    <div class="log" id="log"></div>
    <div class="chatbox"><div class="log" id="chat" style="max-height:130px;padding:0"></div>
      <div class="emojis">${['👏', '😂', '😱', '😤', '🎲', '🎄'].map(e => `<button data-act="emoji" data-e="${e}" aria-label="Emoji ${e}">${e}</button>`).join('')}</div>
      <form class="row" id="chatForm"><input id="chatIn" maxlength="140" placeholder="Nachricht …" aria-label="Chat-Nachricht"><button class="btn">Senden</button></form></div>
  </aside>
  <footer class="dock"><div class="hand" id="hand"></div><div class="actions" id="actions"></div></footer>`;
  $('#chatForm').addEventListener('submit', e => { e.preventDefault(); const x = $('#chatIn').value.trim(); if (x) { sendChat(x); $('#chatIn').value = ''; } });
  initPanZoom();
}

function startGame(s, fromNet) {
  A.pend = {}; clearTimeout(A.pendT); A.stealVictim = null;
  if (Music.on) Music.start();
  A.S = s; A.lastEv = s.evN; A.build = null; A.sel = null; A.userModal = null; A.resp = A.resp || {}; A.coverFor = null; A.shownCover = null;
  A.lastHuman = undefined; A.cam = { k: 1, x: 0, y: 0 };
  G.useLayout(s.layout); const bx = GEO.box; Object.assign(BASE, { x: bx.x0, y: bx.y0, w: bx.x1 - bx.x0, h: bx.y1 - bx.y0 });
  show('game'); buildGameDOM(); applyCam();
  document.body.classList.toggle('xmas', !!s.opts.xmas); snow(!!s.opts.xmas);
  A.me = mySeat();
  drawStatic();
  const key = (A.gid || '') + ':' + s.seed;
  const needIntro = !A.introSeen[key] && (s.phase === 'order' || (s.phase === 'setup' && s.setup.i === 0 && s.setup.stage === 'settle'));
  A.introSeen[key] = true;
  render();
  if (needIntro) runIntro(); else afterChange();
}

function setState(ns, local) {
  G.useLayout(ns.layout);
  const prev = A.S; A.S = ns;
  if (prev && prev.board && ns.board && A.screen === 'game' && prev.seed === ns.seed && prev.board.terrain.join() !== ns.board.terrain.join()) { try { drawStatic(); } catch (e) { } }
  if (local && A.mode === 'online') Net.pushState(A.gid, ns).catch(e => toast('Speichern fehlgeschlagen (' + esc(e.code || '') + '). Hast du Schreibrechte?', true));
  if (prev && prev.trade && (!ns.trade || ns.trade.id !== prev.trade.id)) { A.myResp = {}; if (A.userModal === 'respond') A.userModal = null; }
  if (ns.phase !== 'turn' || (ns.turn.mode !== 'main' && ns.turn.mode !== 'sbp') || G.actor(ns) !== A.me) { if (A.build && !(ns.turn && ns.turn.mode === 'roadBuilding')) A.build = null; }
  A.sel = null;
  if (!(ns.phase === 'turn' && ns.turn.mode === 'steal')) A.stealVictim = null;
  A.me = mySeat();
  processEvents();
  render();
  afterChange();
}
function afterChange() { scheduleBots(); localCover(); saveLocal(); setupSignal(); keepAwake(); }
/* ---------- „Du bist dran“: Glocke und Vibration, Bildschirm bleibt an ---------- */
function turnSignal() {
  Snd.bell();
  if (navigator.vibrate) { try { navigator.vibrate([180, 90, 180]); } catch (e) { } }
}
function setupSignal() { // auch in der Gründungsphase melden, sobald man an die Reihe kommt
  const s = A.S, a = s && s.phase === 'setup' ? G.actor(s) : null;
  if (a !== null && a !== A.sigActor && a === A.me && !s.players[a].bot) turnSignal();
  A.sigActor = a;
}
let wakeLock = null, wakeBusy = false;
async function keepAwake() {
  const want = A.screen === 'game' && A.S && A.S.phase !== 'end' && !document.hidden;
  if (!navigator.wakeLock || wakeBusy || want === !!wakeLock) return;
  wakeBusy = true;
  try {
    if (want) { const w = await navigator.wakeLock.request('screen'); wakeLock = w; w.addEventListener('release', () => { if (wakeLock === w) wakeLock = null; }); }
    else { const w = wakeLock; wakeLock = null; await w.release(); }
  } catch (e) { } // z. B. Energiesparmodus: dann bleibt das normale Verhalten
  wakeBusy = false;
}
document.addEventListener('visibilitychange', keepAwake);
setInterval(keepAwake, 15000);
/* ---------- Lokale Partie automatisch speichern (Browser dieses Geräts) ---------- */
function saveLocal() {
  const s = A.S; if (A.mode !== 'local' || !s) return;
  if (s.phase === 'end') { clearLocalSave(); return; }
  try { localStorage.setItem('ir_localSave', JSON.stringify({ gid: A.gid, t: Date.now(), s })); } catch (e) { }
}
function clearLocalSave() { try { localStorage.removeItem('ir_localSave'); } catch (e) { } }
function loadLocalSave() { try { const v = JSON.parse(localStorage.getItem('ir_localSave') || 'null'); return v && v.s && v.s.phase !== 'end' ? v : null; } catch (e) { return null; } }
function resumeLocal() {
  const v = loadLocalSave(); if (!v) { toast('Kein gespeichertes Spiel gefunden.', true); renderHome(); return; }
  A.mode = 'local'; A.gid = v.gid || ('local-' + v.t);
  A.introSeen[(A.gid || '') + ':' + v.s.seed] = true;
  if (v.s.deadline && v.s.opts && v.s.opts.timer) v.s.deadline = Date.now() + v.s.opts.timer * 1000; // Zeitlimit neu starten
  if (v.s.turn && v.s.turn.deadline) v.s.turn.deadline = Date.now() + 30000;
  startGame(v.s);
}

/* ---------- Statisches Brett ---------- */
function drawStatic() {
  const s = A.S, H = ART.HEXPTS(.985);
  let h = '';
  GEO.H.forEach((hx, i) => {
    const t = s.board.terrain[i];
    h += `<g class="hex" data-h="${i}" transform="translate(${hx.x.toFixed(3)} ${hx.y.toFixed(3)})"><g class="hin">` +
      `<polygon points="${H}" transform="translate(.03 .2)" fill="rgba(0,0,0,.45)" filter="url(#soft)"/>` +
      `<polygon points="${H}" transform="translate(0 .13)" fill="url(#gSide)"/>` +
      `<use href="#t-${t}-${i % ((window.IMG && IMG.tiles[t]) ? IMG.tiles[t].length : 1)}" x="-1" y="-1" width="2" height="2"/>` +
      (!hx.land ? `<g clip-path="url(#hexClip)" class="shim" style="animation-delay:-${(i * 0.7) % 6}s"><use href="#t-sea-${(i + 1) % 3}" x="-1" y="-1" width="2" height="2" opacity=".32"/></g>` : '') +
      (s.opts.xmas && hx.land ? xmasLayer(t, i) : '') +
      `<polygon points="${ART.HEXPTS(.965)}" fill="none" stroke="url(#gRim)" stroke-width=".05"/><polygon points="${ART.HEXPTS(.93)}" fill="none" stroke="rgba(0,0,0,.25)" stroke-width=".02"/>` +
      (hx.land ? `<g class="back" style="opacity:0"><polygon points="${H}" fill="#7a5232"/><polygon points="${ART.HEXPTS(.75)}" fill="none" stroke="#c99a5e" stroke-width=".05"/><circle r=".28" fill="#c99a5e"/><circle r=".18" fill="#7a5232"/></g>` : '') +
      `</g></g>`;
  });
  GEO.H.forEach((hx, i) => { if (s.board.terrain[i] === 'fog') h += `<g transform="translate(${hx.x.toFixed(3)} ${hx.y.toFixed(3)})" pointer-events="none"><text y=".2" text-anchor="middle" font-family="Cinzel,Georgia,serif" font-weight="900" font-size=".62" fill="rgba(90,100,120,.55)">?</text></g>`; });
  $('#gHex').innerHTML = h;
  $('#gLight').innerHTML = `<circle r="${(Math.max(GEO.box.x1 - GEO.box.x0, GEO.box.y1 - GEO.box.y0) * .47).toFixed(2)}" fill="url(#gLightGrad)"/>`;
  let c = '';
  GEO.land.forEach(i => {
    const n = s.board.num[i]; if (!n) return;
    const hx = GEO.H[i], red = n === 6 || n === 8, p = PIPS[n];
    let pips = ''; for (let k = 0; k < p; k++) pips += `<circle cx="${((k - (p - 1) / 2) * .065).toFixed(3)}" cy=".17" r=".024" fill="${red ? '#c0392b' : '#3a2a1c'}"/>`;
    c += `<g class="chip" data-h="${i}" transform="translate(${hx.x.toFixed(3)} ${hx.y.toFixed(3)})"><g class="cin"><g transform="scale(${CHIP_SCALE})"><circle r=".32" cy=".03" fill="rgba(0,0,0,.35)"/><circle r=".31" fill="url(#gradChip)" stroke="#8b6b43" stroke-width=".022"/><circle r=".26" fill="none" stroke="rgba(139,107,67,.35)" stroke-width=".01"/>` +
      `<text y=".08" text-anchor="middle" font-family="Alegreya SC,Georgia,serif" font-weight="800" font-size="${red ? .3 : .27}" fill="${red ? '#c0392b' : '#2b2118'}">${n}</text>${pips}</g></g></g>`;
  });
  $('#gChip').innerHTML = c;
  let hb = '';
  s.board.harbors.forEach(hr => {
    const sh = GEO.H[hr.sea], e = GEO.E[hr.e], va = GEO.V[e.a], vb = GEO.V[e.b];
    const mx = (va.x + vb.x) / 2, my = (va.y + vb.y) / 2;
    const bx = sh.x + (mx - sh.x) * .15, by = sh.y + (my - sh.y) * .15;
    const pier = (v) => { const px = v.x + (bx - v.x) * .55, py = v.y + (by - v.y) * .55; return `<line x1="${v.x.toFixed(3)}" y1="${v.y.toFixed(3)}" x2="${px.toFixed(3)}" y2="${py.toFixed(3)}" stroke="#5a3a1c" stroke-width=".13" stroke-linecap="round"/><line x1="${v.x.toFixed(3)}" y1="${v.y.toFixed(3)}" x2="${px.toFixed(3)}" y2="${py.toFixed(3)}" stroke="#b07a45" stroke-width=".08" stroke-linecap="round" stroke-dasharray=".06 .03"/>`; };
    const BH = window.IMG_BOATS, jx = mx + (sh.x - mx) * .32, jy = my + (sh.y - my) * .32;
    const jetty = BH ? `<image href="${BH.harbor}" x="${(jx - .5).toFixed(3)}" y="${(jy - .42).toFixed(3)}" width="1" height=".81"/>` : pier(va) + pier(vb);
    hb += `<g class="harb">${jetty}<g transform="translate(${bx.toFixed(3)} ${by.toFixed(3)}) scale(${BH ? 1.08 : 1.1})"><circle r=".36" fill="rgba(0,0,0,.3)" cy=".04"/><circle r=".35" fill="#f6ead0" stroke="#8b6b43" stroke-width=".025"/>` +
      (hr.type !== 'any' && window.IMG ? `<rect x="-.135" y="-.29" width=".27" height=".38" rx=".03" fill="#efe0bd" stroke="#8b6b43" stroke-width=".015"/><image href="${IMG.cards[hr.type]}" x="-.115" y="-.27" width=".23" height=".34" preserveAspectRatio="xMidYMid slice"/>` : `<use href="#i-${hr.type}" x="-.2" y="-.29" width=".4" height=".4"/>`) +
      `<text y=".24" text-anchor="middle" font-family="Alegreya Sans,sans-serif" font-weight="900" font-size=".16" fill="#5a3a1c">${hr.type === 'any' ? '3:1' : '2:1'}</text></g></g>`;
  });
  const RT = s.board.route || GEO.route;
  if (s.fleet && RT && RT.length) {
    const pts = RT.concat([RT[0]]).map(h => GEO.H[h].x.toFixed(2) + ',' + GEO.H[h].y.toFixed(2)).join(' ');
    hb = `<g class="pirroute" pointer-events="none"><polyline points="${pts}" fill="none" stroke="rgba(20,10,5,.35)" stroke-width=".16" stroke-linejoin="round"/><polyline points="${pts}" fill="none" stroke="rgba(190,40,30,.75)" stroke-width=".07" stroke-dasharray=".22 .16" stroke-linejoin="round"/>` +
      RT.map((h, k) => { const a = GEO.H[h], b = GEO.H[RT[(k + 1) % RT.length]], ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI; return `<path transform="translate(${((a.x + b.x) / 2).toFixed(2)} ${((a.y + b.y) / 2).toFixed(2)}) rotate(${ang.toFixed(0)})" d="M-.09 -.09 L.07 0 L-.09 .09" fill="none" stroke="rgba(190,40,30,.85)" stroke-width=".05"/>`; }).join('') + `</g>` + hb;
  }
  $('#gHarb').innerHTML = hb;
}
function xmasLayer(t, i) {
  let g = `<g clip-path="url(#hexClip)"><path d="M-1-1H1V-.52Q.5-.66 0-.55T-1-.5Z" fill="#fff" opacity=".85"/><path d="M-1 .7Q-.5 .6 0 .72T1 .68V1H-1Z" fill="#fff" opacity=".6"/></g>`;
  if (t === 'forest') { const cols = ['#ff4d4d', '#ffd24d', '#4dd2ff', '#7dff6a']; for (let k = 0; k < 14; k++) { const a = k * 2.4 + i, r = .2 + (k % 5) * .12; g += `<circle cx="${(Math.cos(a) * r).toFixed(3)}" cy="${(Math.sin(a) * r).toFixed(3)}" r=".025" fill="${cols[k % 4]}"><animate attributeName="opacity" values="1;.3;1" dur="${1 + (k % 3) * .4}s" repeatCount="indefinite"/></circle>`; } }
  if (t === 'desert') g += `<polygon points="${ART.HEXPTS(.9)}" fill="#dff1ff" opacity=".5"/>`;
  return g;
}

/* ---------- Dynamische Ebenen ---------- */
function renderPieces(dropKeys) {
  const s = A.S; dropKeys = dropKeys || A.dropKeys || new Set();
  let r = '';
  for (const e in s.roads) {
    const E = GEO.E[e];
    r += `<g transform="translate(${E.x.toFixed(3)} ${E.y.toFixed(3)}) rotate(${(E.ang * 180 / Math.PI).toFixed(1)})"><g class="${dropKeys.has('e' + e) ? 'drop' : ''}">${ART.piece('road', ckey(s.roads[e]))}</g></g>`;
  }
  for (const b of (s.fleet || [])) {
    const H = GEO.H[b.h], dx = b.h === s.board.pirate ? -.38 : 0;
    r += `<g transform="translate(${(H.x + dx).toFixed(3)} ${(H.y + .08).toFixed(3)}) scale(1.9)" data-ship="${b.id}" data-h="${b.h}"><g class="${dropKeys.has('h' + b.h) ? 'drop' : ''}">${shipSVG(pcolor(b.p))}</g></g>`;
  }
  $('#gRoad').innerHTML = r;
  let b = '';
  const keys = Object.keys(s.bld).sort((x, y) => GEO.V[x].y - GEO.V[y].y);
  for (const v of keys) {
    const B = s.bld[v], V = GEO.V[v];
    b += `<g transform="translate(${V.x.toFixed(3)} ${V.y.toFixed(3)})" color="${pcolor(B.p)}" data-v="${v}"><g class="${dropKeys.has('v' + v) ? 'drop' : ''}">${ART.piece(B.city ? 'city' : 'house', ckey(B.p))}</g></g>`;
  }
  $('#gBld').innerHTML = b;
  const rh = GEO.H[s.board.robber];
  let rob = $('#robber');
  if (!rh) { if (rob) rob.remove(); }
  else if (!rob) { $('#gRob').insertAdjacentHTML('afterbegin', `<g id="robber" class="robber" style="transform:translate(${rh.x - .42}px,${rh.y + .12}px)">${ART.piece('robber')}</g>`); }
  else rob.style.transform = `translate(${rh.x - .42}px,${(rh.y + .12)}px)`;
  let pir = $('#pirate');
  if (s.board.pirate >= 0) { const ph = GEO.H[s.board.pirate]; if (!pir) { $('#gRob').insertAdjacentHTML('beforeend', `<g id="pirate" class="robber" style="transform:translate(${ph.x}px,${ph.y}px) scale(2.2)">${shipSVG('#111', true)}</g>`); } else pir.style.transform = `translate(${ph.x}px,${ph.y}px) scale(2.2)`; }
  else if (pir) pir.remove();
  A.dropKeys = new Set();
}


function shipSVG(col, pirate) {
  const B = window.IMG_BOATS;
  if (B) {
    if (pirate) return `<g class="shippc"><ellipse cx="0" cy=".19" rx=".25" ry=".06" fill="rgba(0,0,0,.4)"/><image href="${B.pirate}" x="-.23" y="-.5" width=".46" height=".7"/></g>`;
    return `<g class="shippc"><ellipse cx="0" cy=".19" rx=".24" ry=".06" fill="rgba(0,0,0,.35)"/><image href="${B.ship}" x="-.223" y="-.5" width=".446" height=".7"/><rect x="-.223" y="-.5" width=".446" height=".7" fill="${col}" mask="url(#shipSailMask)" style="mix-blend-mode:multiply" opacity=".88"/></g>`;
  }
  const sail = pirate ? '#1a1410' : col, stroke = pirate ? '#000' : 'rgba(0,0,0,.55)';
  return `<g class="shippc"><ellipse cx="0" cy=".16" rx=".3" ry=".07" fill="rgba(0,0,0,.35)"/><path d="M-.3 .02 L.3 .02 L.22 .15 Q0 .2 -.22 .15 Z" fill="#6b4422" stroke="#2a1606" stroke-width=".02"/><path d="M0 -.38 V.03" stroke="#2a1606" stroke-width=".03"/><path d="M.02 -.36 Q.24 -.18 .02 -.02 Z" fill="${sail}" stroke="${stroke}" stroke-width=".02"/><path d="M-.02 -.3 Q-.19 -.15 -.02 -.03 Z" fill="${sail}" stroke="${stroke}" stroke-width=".02" opacity=".9"/>${pirate ? '<circle cx=".09" cy="-.2" r=".035" fill="#fff"/>' : `<path d="M0 -.38 L.12 -.34 L0 -.3 Z" fill="${col}"/>`}</g>`;
}
function targets() {
  const s = A.S; const out = { v: [], e: [], h: [], tips: [] };
  if (!canAct()) return out;
  const me = A.me;
  if (s.phase === 'setup') {
    const step = s.setup.seq[s.setup.i];
    if (s.setup.stage === 'settle') { out.v = G.legalSettlements(s, -9, true); if (s.opts.tips && step.owner !== 'N') out.tips = G.topStartSpots(s, 5); }
    else out.e = G.legalRoads(s, step.owner === 'N' ? 'N' : me, s.setup.lastV);
  } else if (s.phase === 'turn') {
    const m = s.turn.mode;
    if (m === 'robber') out.h = G.robberTargets(s, me);
    else if (m === 'steal' && A.stealVictim == null) out.vict = GEO.H[s.board.robber].v.filter(v => s.bld[v] && s.turn.victims.includes(s.bld[v].p));
    else if (m === 'roadBuilding') out.e = G.legalRoads(s, me);
    else if ((m === 'main' || m === 'sbp') && A.build) {
      if (A.build === 'road') out.e = G.legalRoads(s, me);
      if (A.build === 'ship') out.h = G.shipBuildSpots(s, me);
      if (A.build === 'moveShip') out.h = A.shipFrom == null ? G.movableShips(s, me).map(id => s.fleet.find(b => b.id === id).h) : Object.keys(G.shipReach(s, A.shipFrom)).map(Number);
      if (A.build === 'settlement') out.v = G.legalSettlements(s, me, false);
      if (A.build === 'city') out.v = G.legalCities(s, me);
    }
  }
  return out;
}
function renderHighlights() {
  const t = targets(); let g = '';
  t.e.forEach(e => {
    const E = GEO.E[e], sel = A.sel && A.sel.e === e;
    g += `<g transform="translate(${E.x.toFixed(3)} ${E.y.toFixed(3)}) rotate(${(E.ang * 180 / Math.PI).toFixed(1)})" data-e="${e}"><rect x="-.3" y="-.16" width=".6" height=".32" fill="transparent"/><rect class="${sel ? '' : 'vhi'}" x="-.22" y="-.045" width=".44" height=".09" rx=".045" fill="${sel ? '#f2b84b' : 'rgba(255,248,225,.92)'}" stroke="${sel ? '#fff' : '#f2b84b'}" stroke-width=".03"/></g>`;
  });
  t.v.forEach(v => {
    const V = GEO.V[v], sel = A.sel && A.sel.v === v;
    g += `<g transform="translate(${V.x.toFixed(3)} ${V.y.toFixed(3)})" data-v="${v}"><circle r=".27" fill="transparent"/><circle class="${sel ? '' : 'vhi'}" r="${sel ? .17 : .12}" fill="${sel ? '#f2b84b' : 'rgba(255,248,225,.92)'}" stroke="${sel ? '#fff' : '#f2b84b'}" stroke-width=".04"/></g>`;
  });
  const seaSel = A.build === 'ship' || A.build === 'moveShip';
  t.h.forEach(h => {
    const H = GEO.H[h], sel = A.sel && A.sel.h === h;
    g += `<g transform="translate(${H.x.toFixed(3)} ${H.y.toFixed(3)})" data-h="${h}"><polygon points="${ART.HEXPTS(.9)}" fill="${sel ? 'rgba(242,184,75,.45)' : seaSel ? 'rgba(255,248,225,.28)' : 'rgba(255,248,225,.08)'}" stroke="${seaSel && !sel ? '#fff3c4' : '#f2b84b'}" stroke-width="${sel ? .08 : seaSel ? .06 : .04}" stroke-dasharray="${sel ? '' : '.15 .1'}" class="${sel ? '' : 'vhi'}"/></g>`;
  });
  if (A.build === 'moveShip' && A.shipFrom != null && A.S.fleet) { const b = A.S.fleet.find(x => x.id === A.shipFrom); if (b) { const H = GEO.H[b.h]; g += `<circle cx="${H.x.toFixed(3)}" cy="${H.y.toFixed(3)}" r=".72" fill="none" stroke="#ffe27a" stroke-width=".07" class="vhi" pointer-events="none"/>`; } }
  (t.vict || []).forEach(v => { const V = GEO.V[v]; g += `<circle class="vhi" cx="${V.x.toFixed(3)}" cy="${(V.y - .15).toFixed(3)}" r=".42" fill="rgba(255,226,122,.18)" stroke="#ffe27a" stroke-width=".05" pointer-events="none"/>`; });
  $('#gHi').innerHTML = g;
  $('#gTips').innerHTML = t.tips.map(v => `<use href="#i-star" x="${(GEO.V[v].x + .1).toFixed(3)}" y="${(GEO.V[v].y - .42).toFixed(3)}" width=".3" height=".3" pointer-events="none"/>`).join('');
}

/* ---------- Spielerleiste ---------- */
function portraitIdx(i) {
  const s = A.S; if (s._pix && s._pix.length === s.players.length) return s._pix[i];
  const used = new Set(), n = (window.IMG2 ? IMG2.portraits.length : 2);
  const pix = s.players.map(p => { const fem = /(in|a)$/i.test(p.name.split(' ')[0]) || /Bäuerin|Fischerin|Händlerin/.test(p.name); const pref = (fem ? [2, 1, 5, 0, 4, 3, 6] : /Händler/.test(p.name) ? [3, 4, 0, 6, 1, 2, 5] : /Kapitän|Kapitan/.test(p.name) ? [4, 0, 3, 6, 1, 2, 5] : /Müllerin/.test(p.name) ? [5, 2, 1, 0, 4, 3, 6] : [0, 4, 3, 6, 1, 2, 5]).filter(k => k < n); const k = pref.find(x => !used.has(x)) ?? 0; used.add(k); return k; });
  Object.defineProperty(s, '_pix', { value: pix, enumerable: false, configurable: true }); return pix[i];
}
function avatar(i) {
  const J = window.IMG2, seat = A.S.players[i].seat ?? i;
  if (!J) return `<svg class="av" viewBox="-10 -10 20 20" style="color:${pcolor(i)}"><use href="#i-house" x="-10" y="-10" width="20" height="20"/></svg>`;
  const pic = J.portraits[portraitIdx(i)], flip = false;
  return `<span class="crest" style="--pc:${pcolor(i)}"><img src="${pic}" alt="" style="${flip ? 'transform:scaleX(-1);filter:sepia(.35) hue-rotate(' + (seat * 40) + 'deg)' : ''}">${A.S.players[i].bot ? `<span class="botmark" title="Computer">${I('robotico')}</span>` : ''}</span>`;
}
function renderPlayers() {
  const s = A.S, a = G.actor(s);
  const order = s.turnOrder.length ? s.turnOrder : s.players.map((_, i) => i);
  $('#plist').className = 'plist n' + s.players.length;
  $('#plist').innerHTML = order.map(i => {
    const p = s.players[i];
    const vp = G.vpOf(s, i, i === A.me || s.phase === 'end');
    const cards = G.total(p.res), devs = p.dev.length;
    return `<div class="pchip ${a === i && s.phase !== 'end' ? 'active' : ''} ${s.turn && s.turn.mode === 'sbp' && s.cur === i ? 'wasturn' : ''}" style="--pc:${pcolor(i)}" id="pc${i}">
      ${avatar(i)}
      <div class="pinfo"><span class="nm">${esc(p.name)}${i === A.me ? ' <small>(du)</small>' : ''}</span>
      <span class="st"><span title="Rohstoffkarten">${I('rcards', 's')}${cards}</span><span title="Entwicklungskarten">${I('devc', 's')}${devs}</span><span title="Gespielte Ritter">${I('knight', 's')}${p.knights}</span>${s.fleet ? `<span title="Besiedelte Inseln">🏝${p.isl || 0}</span>` : `<span title="Längste Strasse">${I('road', 's')}${p.roadLen}</span>`}</span></div>
      <span class="vp" title="Siegpunkte">${vp}</span>
      <span class="badges">${s.longest === i ? '<span class="badge">Strasse +2</span>' : ''}${s.explorer === i ? '<span class="badge">Entdecker +2</span>' : ''}${s.army === i ? '<span class="badge">Ritter +2</span>' : ''}</span>
    </div>`;
  }).join('');
}
function bubble(seat, x) {
  if (seat < 0) return; const chip = $('#pc' + seat); if (!chip) return;
  const short = [...x].length <= 2;
  const b = document.createElement('span'); b.className = 'bubble'; b.textContent = short ? x : '💬'; chip.appendChild(b); setTimeout(() => b.remove(), 2300);
}

/* ---------- Hinweiszeile ---------- */
function promptText() {
  const s = A.S, a = G.actor(s), me = A.me, mine = canAct();
  const who = i => esc(pname(i));
  if (A.introRunning) return 'Die Insel entsteht …';
  if (s.phase === 'order') return mine ? 'Würfle für die Startreihenfolge!' : `${who(a)} würfelt die Reihenfolge aus …`;
  if (s.phase === 'setup') {
    const st = s.setup.seq[s.setup.i];
    if (!mine) return `${who(a)} ${s.setup.stage === 'settle' ? 'setzt eine Siedlung' : 'baut eine Strasse'} …`;
    return s.setup.stage === 'settle' ? (st.second ? 'Setze deine zweite Siedlung – du erhältst ihre Rohstoffe' : 'Setze deine erste Siedlung – du erhältst ihre Rohstoffe') : 'Baue eine Strasse an deine neue Siedlung';
  }
  if (s.phase === 'end') return `🏆 ${who(s.winner)} hat gewonnen!`;
  const m = s.turn.mode;
  if (m === 'discard') { const d = s.turn.discard[0]; return d.p === me ? `Die 7! Gib ${d.n} Karten ab` : `Die 7! ${who(d.p)} gibt Karten ab …`; }
  if (m === 'robber') return mine ? 'Versetze den Räuber auf ein Feld' : `${who(a)} versetzt den Räuber …`;
  if (m === 'gold') { const g = s.turn.gold[0]; return g.p === me ? `Goldfluss! Wähle ${g.n} Rohstoff${g.n > 1 ? 'e' : ''}` : `${who(g.p)} wählt Rohstoffe aus dem Goldfluss …`; }
  if (m === 'steal') return mine ? 'Wähle, wen du beraubst' : `${who(a)} wählt ein Opfer …`;
  if (m === 'sbp') return mine ? (A.build ? { road: 'Wähle einen Platz für die Strasse', settlement: 'Wähle einen Platz für die Siedlung', city: 'Welche Siedlung wird zur Stadt?', ship: 'Wähle das Meerfeld vor deinem Hafen' }[A.build] : 'Extra-Bauphase: Du darfst jetzt bauen (nicht handeln)') : `Extra-Bauphase: ${who(a)} darf bauen …`;
  if (m === 'roadBuilding') return mine ? `Strassenbau: noch ${s.turn.freeRoads} Gratis-Strasse${s.turn.freeRoads > 1 ? 'n' : ''}` : `${who(a)} baut Strassen …`;
  if (!mine) return `${who(a)} ist am Zug`;
  if (!s.turn.rolled) return 'Du bist dran – würfle!';
  if (A.build) return { road: 'Wähle einen Platz für die Strasse', settlement: 'Wähle einen Platz für die Siedlung', city: 'Welche Siedlung wird zur Stadt?', ship: 'Wähle das Meerfeld vor deinem Hafen für das Schiff', moveShip: A.shipFrom == null ? 'Welches Schiff soll segeln?' : `Wohin segelt das Schiff? (noch ${G.SHIP_STEPS - ((s.turn.shipSteps || {})[A.shipFrom] || 0)} Felder in diesem Zug)` }[A.build];
  return 'Handeln und bauen – dann Zug beenden';
}
function renderPrompt() {
  const s = A.S, a = G.actor(s);
  let timer = '';
  if (s.opts.timer && s.deadline && s.phase === 'turn') { const left = Math.max(0, Math.ceil((s.deadline - Date.now()) / 1000)); timer = `<span class="timer ${left <= 10 ? 'low' : ''}">${left}s</span>`; }
  const dot = a !== null && a !== undefined && s.phase !== 'end' ? `<span class="dot" style="background:${pcolor(a)}"></span>` : '';
  const evb = s.event && G.EVENTS[s.event.id] ? `<button class="evbadge" data-act="evinfo" title="Aktuelles Ereignis – antippen für Erklärung">${evIcon(s.event.id, 'evb-ic')}<span>${esc(G.EVENTS[s.event.id].t)}</span></button>` : '';
  $('#prompt').innerHTML = `${dot}<span class="t">${promptText()}</span>${timer}${evb}`;
}

/* ---------- Hand & Aktionen ---------- */
function renderDock() {
  const s = A.S, me = A.me;
  if (me === null || me === undefined) { $('#hand').innerHTML = '<span class="note">Du schaust zu.</span>'; $('#actions').innerHTML = ''; return; }
  const p = s.players[me];
  let h = `<span class="handlbl">Ressourcen</span>` + RES.map(r => { const n = p.res[r] - pendingOf(r); return `<div class="rcard r-${r} ${n ? '' : 'zero'}" title="${RES_DE[r]}">${I(r)}<span class="n">${n}</span><span class="lb">${RES_DE[r]}</span></div>`; }).join('');
  const groups = {};
  p.dev.forEach(d => { const k = d.t; groups[k] = groups[k] || { n: 0, fresh: 0 }; groups[k].n++; if (d.turn === s.turnNo) groups[k].fresh++; });
  const dk = Object.keys(groups);
  if (dk.length) h += `<span class="sep"></span>` + dk.map(t => `<button class="dcard ${t === 'vp' ? 'vpc' : ''} ${groups[t].fresh === groups[t].n ? 'new' : ''}" data-act="dev" data-t="${t}" title="${DEV_DE[t]}">${t === 'vp' ? '' : I(t)}<span class="lb">${DEV_DE[t]}</span>${groups[t].n > 1 ? `<span class="n">${groups[t].n}</span>` : ''}</button>`).join('');
  $('#hand').innerHTML = h;
  const mine = canAct(), main = mine && s.phase === 'turn' && s.turn.mode === 'main', sbp = mine && s.phase === 'turn' && s.turn.mode === 'sbp', rolled = (main && s.turn.rolled) || sbp;
  const can = c => G.canPay(p.res, c);
  const J = window.IMG2, bi = (k, fb) => J && J[k] ? `<img src="${J[k]}" alt="" class="bico">` : I(fb);
  const dice = J ? `<img src="${IMG.dice}" alt="" class="dico">` : I('dice');
  const primary = sbp ? `<button class="bigbtn pulse" data-act="sbpDone">${dice}<span>Fertig gebaut</span></button>` : !main ? `<button class="bigbtn" disabled>${dice}<span>Warten …</span></button>`
    : !s.turn.rolled ? `<button class="bigbtn pulse" data-act="roll">${dice}<span>Würfeln</span></button>`
      : `<button class="bigbtn" data-act="endTurn">${dice}<span>Zug beenden</span></button>`;
  let acts = '';
  if (s.undo && s.undo.p === me && main) acts += `<button class="abtn" data-act="undo" title="Letzten Bau zurücknehmen">${I('undo')}<span>Zurück</span></button>`;
  if (s.phase === 'turn' && s.turn.mode === 'roadBuilding' && mine) acts += `<button class="abtn" data-act="endRB">${I('end')}<span>Fertig</span></button>`;
  const ab = (k, label, cost, ok, act, icon, fb) => `<button class="abtn ${A.build === k ? 'on' : ''}" data-act="${act}" data-cost="${k}" ${act === 'build' ? `data-k="${k}"` : ''} ${ok ? '' : 'aria-disabled="true"'}>${bi(icon, fb)}<span>${label}</span>${costIcons(cost)}</button>`;
  let bOpts = '';
  bOpts += ab('road', 'Strasse', G.costOf(s, 'road'), rolled && can(G.costOf(s, 'road')), 'build', 'b_road', 'roadico');
  bOpts += ab('settlement', 'Siedlung', COST.settlement, rolled && can(COST.settlement), 'build', 'b_house', 'house');
  bOpts += ab('city', 'Stadt', COST.city, rolled && can(COST.city) && G.legalCities(s, me).length, 'build', 'b_city', 'vp');
  if (s.fleet) {
    bOpts += ab('ship', 'Schiff', G.costOf(s, 'ship'), rolled && can(G.costOf(s, 'ship')) && G.shipBuildSpots(s, me).length, 'build', 'o_ship', 'ship');
    bOpts += `<button class="abtn ${A.build === 'moveShip' ? 'on' : ''}" data-act="build" data-cost="moveShip" data-k="moveShip" ${main && s.turn.rolled && G.movableShips(s, me).length ? '' : 'aria-disabled="true"'}>${bi('o_ship', 'ship')}<span>Schiff segeln</span><span class="cost"><small>bis ${G.SHIP_STEPS} Felder</small></span></button>`;
  }
  bOpts += ab('dev', 'Entwicklung', COST.dev, rolled && can(COST.dev) && s.devDeck.length, 'buyDev', 'b_knight', 'cards');
  if (!rolled) A.bmenu = false;
  const bLabel = { road: 'Strasse', settlement: 'Siedlung', city: 'Stadt', ship: 'Schiff', moveShip: 'Segeln' }[A.build] || 'Bauen';
  acts += `<button class="abtn bmtog ${A.build ? 'on' : ''} ${A.bmenu ? 'open' : ''}" data-act="bmenu" data-cost="all" aria-expanded="${A.bmenu ? 'true' : 'false'}" ${rolled ? '' : 'aria-disabled="true"'}>${bi('b_house', 'house')}<span>${bLabel}</span></button><div class="bmenu ${A.bmenu ? 'open' : ''}" id="bmenu"><div class="bmhead">Was möchtest du bauen?</div>${bOpts}</div>`;
  acts += `<button class="abtn" data-act="trade" ${rolled && !sbp ? '' : 'disabled'}>${I('trade')}<span>Handel</span></button>`;
  $('#actions').innerHTML = acts + primary;
}

document.addEventListener('click', e => {
  if (!A.bmenu || (e.target.closest && e.target.closest('.bmenu,.bmtog'))) return;
  A.bmenu = false; const m = $('#bmenu'); if (m) m.classList.remove('open'); const t = $('.bmtog'); if (t) { t.classList.remove('open'); t.setAttribute('aria-expanded', 'false'); }
}, true);

/* ---------- Baukosten: Bautaste gedrückt halten ---------- */
const HOLD_MS = 350;
const COST_NAMES = { road: 'Strasse', settlement: 'Siedlung', city: 'Stadt', ship: 'Schiff', dev: 'Entwicklungskarte', moveShip: 'Schiff segeln' };
function costRow(k) {
  const s = A.S, res = s.players[A.me].res, cost = G.costOf(s, k) || COST[k], miss = [];
  const cards = Object.keys(cost).map(r => {
    const need = cost[r], have = Math.min(need, res[r] || 0); if (have < need) miss.push(`${need - have}× ${RES_DE[r]}`);
    return `<span class="ct-res ${have < need ? 'miss' : 'ok'}">${resIcon(r)}<b>${have}/${need}</b><small>${RES_DE[r]}</small></span>`;
  }).join('');
  return { cards, miss };
}
function costTipHTML(k) {
  if (k === 'moveShip') return `<h4>${COST_NAMES[k]}</h4><p class="ct-ok">Kostet nichts – bis ${G.SHIP_STEPS} Felder weit.</p>`;
  if (k === 'all') return `<h4>Baukosten</h4>` + ['road', 'settlement', 'city'].concat(A.S.fleet ? ['ship'] : [], 'dev').map(x => { const c = costRow(x); return `<div class="ct-line ${c.miss.length ? '' : 'can'}"><b>${COST_NAMES[x]}</b><span class="ct-cards">${c.cards}</span></div>`; }).join('');
  const c = costRow(k);
  return `<h4>${COST_NAMES[k]}</h4><div class="ct-cards">${c.cards}</div>` + (c.miss.length ? `<p class="ct-miss">Dir fehlt: ${c.miss.join(', ')}</p>` : `<p class="ct-ok">Du hast alles, was du brauchst.</p>`);
}
function hideCostTip() { const o = $('#costTip'); if (o) o.remove(); }
function showCostTip(k, rect) {
  hideCostTip();
  const o = document.createElement('div'); o.id = 'costTip'; o.className = 'costtip' + (k === 'all' ? ' all' : ''); o.setAttribute('role', 'tooltip'); o.innerHTML = costTipHTML(k);
  document.body.appendChild(o);
  const w = o.offsetWidth, h = o.offsetHeight;
  o.style.left = Math.max(8, Math.min(innerWidth - w - 8, rect.left + rect.width / 2 - w / 2)) + 'px';
  o.style.top = Math.max(8, rect.top - h - 12) + 'px';
}
(function initCostHold() {
  let timer = null, held = false, at = null;
  const end = () => { clearTimeout(timer); timer = null; at = null; hideCostTip(); if (held) setTimeout(() => { held = false; }, 60); };
  document.addEventListener('pointerdown', e => {
    end(); held = false;
    const b = e.target.closest && e.target.closest('[data-cost]');
    if (!b || !e.isPrimary || e.button > 0 || !A.S || A.me === null || A.me === undefined) return;
    const k = b.dataset.cost, rect = b.getBoundingClientRect(); at = { x: e.clientX, y: e.clientY };
    timer = setTimeout(() => { timer = null; if (!A.S) return; held = true; showCostTip(k, rect); }, HOLD_MS);
    // Falls die Leiste während des Haltens neu gezeichnet wird, meldet sich nur noch das alte Element
    e.target.addEventListener('touchend', end, { once: true }); e.target.addEventListener('touchcancel', end, { once: true });
  }, true);
  document.addEventListener('pointermove', e => { if (timer && at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 14) { clearTimeout(timer); timer = null; } }, true);
  ['pointerup', 'pointercancel'].forEach(n => window.addEventListener(n, end, true));
  window.addEventListener('blur', end);
  document.addEventListener('visibilitychange', () => { if (document.hidden) end(); });
  // Nach dem Halten darf das Loslassen nichts bauen; langes Drücken öffnet kein Browser-Menü
  document.addEventListener('click', e => { if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  document.addEventListener('contextmenu', e => { if (e.target.closest && e.target.closest('[data-cost]')) e.preventDefault(); });
})();

/* ---------- Verlauf & Chat ---------- */
function logIcon(m, pc) {
  const J = window.IMG2, img = src => `<img src="${src}" alt="" class="lic">`;
  const col = pc !== null && A.S.players[pc] ? A.S.players[pc].color : 'red';
  if (/gewinnt/.test(m)) return `<span class="lic">${I('star')}</span>`;
  if (/Stadt/.test(m) && J) return img(J['city_' + col]);
  if (/Siedlung/.test(m) && J) return img(J['house_' + col]);
  if (/Strasse(?! wird)/.test(m) && !/Handelsstrasse/.test(m) && J) return img(J['road_' + col]);
  if (/würfelt|Die 7/.test(m)) return `<span class="lic">${I('dice')}</span>`;
  if (/Räuber|raubt/.test(m) && window.IMG) return img(IMG.robber);
  if (/handelt|tauscht|bietet/.test(m)) return `<span class="lic">${I('trade')}</span>`;
  if (/Entwicklungskarte|spielt|Ritter/.test(m)) return `<span class="lic">${I('cards')}</span>`;
  const r = /\{r:(\w+)\}/.exec(m); if (r) return `<span class="lic">${resIcon(r[1])}</span>`;
  return `<span class="lic">${I('log')}</span>`;
}
function hhmm(t) { if (!t) return ''; const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
function renderLog() {
  const el = $('#log'); const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  el.innerHTML = A.S.log.map(l => {
    const pm = /\{p(\d+)\}/.exec(l.m), pc = pm ? +pm[1] : null;
    const hot = /gewinnt|Längste|Rittermacht|Die 7|Gleichstand|Reihenfolge|beginnt/.test(l.m);
    return `<div class="l ${hot ? 'hot' : ''}"><span class="ldot" style="background:${pc !== null ? pcolor(pc) : 'transparent'}"></span>${logIcon(l.m, pc)}<span class="ltx">${logHTML(l.m)}</span><time>${hhmm(l.t)}</time></div>`;
  }).join('');
  if (atBottom || !renderLog.once) { el.scrollTop = el.scrollHeight; renderLog.once = true; }
}
function renderChat() {
  const el = $('#chat'); if (!el) return;
  el.innerHTML = A.chat.slice(-30).map(c => { const seat = A.mode === 'online' ? A.S.players.findIndex(p => p.id === c.uid) : c.seat; return `<div class="l chat">${seat >= 0 ? pTag(seat) : '?'}: ${esc(c.x)}</div>`; }).join('');
  el.scrollTop = el.scrollHeight;
}
function sendChat(x) {
  const t = Date.now();
  if (A.mode === 'online') { A.myChat = (A.myChat || []).concat({ t, x }).slice(-12); Net.sendChat(A.gid, A.myChat).catch(() => toast('Nachricht nicht gesendet.', true)); }
  else { const seat = A.me; A.chat.push({ seat, t, x }); renderChat(); bubble(seat, x); }
}

/* ---------- Dialoge ---------- */
function modal(html, cls) { const m = $('#modal'); m.className = 'modal ' + (cls || ''); m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`; m.classList.remove('hidden'); }
function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; A.modalKey = null; }

function renderModal() {
  if (A.screen !== 'game' || !A.S) return;
  const s = A.S, me = A.me, mine = canAct();
  if (A.introRunning || A.replay) { closeModal(); return; }
  if (A.coverFor !== null && A.coverFor !== undefined) return;
  if (A.userModal === 'menu') { /* Menü hat Vorrang, damit die Lautstärke bedienbar bleibt */ }
  // Phasen-Dialoge
  if (s.phase === 'order') return keyed('order:' + JSON.stringify(s.order) + mine, orderHTML, '');
  if (s.phase === 'end') return keyed('end:' + s.seed + ':' + s.v, endHTML, '');
  if (s.phase === 'turn' && s.turn.mode === 'discard' && s.turn.discard[0].p === me && !s.players[me].bot) {
    if (!A.form || A.form.kind !== 'discard') A.form = { kind: 'discard', c: G.zero() };
    return keyed('discard:' + JSON.stringify(A.form.c) + s.v, discardHTML, '');
  }
  if (s.phase === 'turn' && s.turn.mode === 'gold' && s.turn.gold[0].p === me && !s.players[me].bot) {
    if (!A.form || A.form.kind !== 'gold') A.form = { kind: 'gold', c: G.zero() };
    return keyed('gold:' + JSON.stringify(A.form.c) + s.v, goldHTML, '');
  }
  if (s.phase === 'turn' && s.turn.mode === 'steal' && mine) return keyed('steal:' + s.v + ':' + A.stealVictim, stealHTML, 'soft steal');
  if (s.trade && s.phase === 'turn') {
    if (s.trade.from === me && mine) return keyed('tstat:' + s.trade.id + JSON.stringify(A.resp[s.trade.id] || {}) + s.v, tradeStatusHTML, '');
    if (s.trade.from !== me && me !== null && (s.trade.to == null || s.trade.to === me) && A.mode === 'online' && !A.myResp[s.trade.id] && A.userModal !== 'counter')
      return keyed('offer:' + s.trade.id + s.v, offerHTML, 'soft');
  }
  if (A.userModal) return keyed('u:' + A.userModal + JSON.stringify(A.form || {}) + s.v, () => userModalHTML(A.userModal), '');
  closeModal();
}
function keyed(key, fn, cls) { if (A.modalKey === key) return; A.modalKey = key; modal(fn(), cls); }

function orderHTML() {
  const s = A.S, me = A.me, a = G.actor(s);
  const done = new Set(Object.keys(s.order.rolls).map(Number));
  const ranked = s.players.map((p, i) => i).sort((x, y) => (s.order.rolls[y] || 0) - (s.order.rolls[x] || 0));
  return `<h2>Wer beginnt?</h2><p>Alle würfeln einmal. Die höchste Zahl beginnt, danach geht es absteigend weiter. Bei Gleichstand wird nachgewürfelt.</p>
  <div class="order-list">${ranked.map(i => `<div class="order-row ${a === i ? 'cur' : ''}"><svg class="ico" viewBox="-10 -10 20 20" style="color:${pcolor(i)}"><use href="#i-house" x="-10" y="-10" width="20" height="20"/></svg><span><b>${esc(pname(i))}</b>${s.order.hist[i] && s.order.hist[i].length > 1 ? ` <span class="note">(${s.order.hist[i].join(' → ')})</span>` : ''}${a === i ? ' <span class="note">würfelt …</span>' : ''}</span><span class="sum">${done.has(i) ? s.order.rolls[i] : '–'}</span></div>`).join('')}</div>
  <div class="foot">${canAct() ? `<button class="btn primary pulse" data-act="orderRoll">${I('dice')} Würfeln</button>` : `<span class="note">Warte auf ${esc(pname(a))} …</span>`}</div>`;
}
function discardHTML() {
  const s = A.S, me = A.me, need = s.turn.discard[0].n, c = A.form.c, p = s.players[me], n = G.total(c);
  return `<h2>Die 7 – Karten abgeben</h2><p>Du hast mehr als 7 Karten. Wähle <b>${need}</b> Karten, die du abgibst.</p>
  <div class="picker">${RES.map(r => `<div class="pick"><div class="rcard r-${r}">${I(r)}<span class="n">${p.res[r] - c[r]}</span></div><div class="step"><button data-act="dsc" data-r="${r}" data-d="-1" aria-label="weniger">−</button><b>${c[r]}</b><button data-act="dsc" data-r="${r}" data-d="1" aria-label="mehr">+</button></div></div>`).join('')}</div>
  <div class="foot"><span class="note">${n} / ${need}</span><button class="btn primary" data-act="doDiscard" ${n === need ? '' : 'disabled'}>Abgeben</button></div>`;
}
function goldHTML() {
  const s = A.S, me = A.me, need = s.turn.gold[0].n, c = A.form.c, n = G.total(c);
  return `<h2>Goldfluss!</h2><p>Dein Goldfluss bringt dir <b>${need}</b> Rohstoff${need > 1 ? 'e' : ''} deiner Wahl.</p>
  <div class="picker">${RES.map(r => `<div class="pick"><div class="rcard r-${r}">${I(r)}<span class="n">${s.players[me].res[r] + c[r]}</span></div><div class="step"><button data-act="gsc" data-r="${r}" data-d="-1" aria-label="weniger">−</button><b>${c[r]}</b><button data-act="gsc" data-r="${r}" data-d="1" aria-label="mehr" ${s.bank[r] - c[r] > 0 ? '' : 'disabled'}>+</button></div></div>`).join('')}</div>
  <div class="foot"><span class="note">${n} / ${need}</span><button class="btn primary" data-act="doGold" ${n === need ? '' : 'disabled'}>Nehmen</button></div>`;
}
function stealHTML() {
  const s = A.S, V = s.turn.victims;
  if (V.length === 1 && A.stealVictim == null) A.stealVictim = V[0];
  if (A.stealVictim == null) {
    return `<h2>Wen beraubst du?</h2><p>Tippe auf eine leuchtende Siedlung am Räuberfeld oder wähle hier.</p><div class="vlist">${V.map(v => `<button class="btn victim" data-act="stealWho" data-v="${v}">${avatar(v)}<span>${esc(pname(v))}</span><span class="note">${G.total(s.players[v].res)} Karten</span></button>`).join('')}</div>`;
  }
  const v = A.stealVictim, n = G.total(s.players[v].res), spread = Math.min(70, n * 9);
  const cards = Array.from({ length: n }, (_, k) => { const t = n > 1 ? k / (n - 1) - .5 : 0; return `<button class="fanc" data-act="stealPick" data-k="${k}" style="--rot:${(t * spread).toFixed(1)}deg;--dx:${(t * Math.min(n * 34, 300)).toFixed(0)}px;--dy:${(Math.abs(t) * 18).toFixed(0)}px;background-image:url(${IMG.back})" aria-label="Karte ${k + 1} ziehen"></button>`; }).join('');
  return `<h2>Ziehe eine Karte von ${esc(pname(v))}</h2><p>${esc(pname(v))} hält dir ${n} verdeckte Karten hin – tippe eine an.</p><div class="fan">${cards}</div>${V.length > 1 ? '<div class="foot"><button class="btn ghost" data-act="stealBack">Anderen Spieler wählen</button></div>' : ''}`;
}
function tradeStatusHTML() {
  const s = A.S, t = s.trade, me = A.me, R = A.resp[t.id] || {};
  const rows = s.players.map((p, i) => {
    if (i === me || (t.to != null && t.to !== i)) return '';
    let r = R[i];
    if (p.bot && !r) { r = BOT.respond(s, i, t); R[i] = r; A.resp[t.id] = R; }
    let st = '<span class="note">wartet …</span>', btn = '';
    const hotseat = A.mode === 'local' && !p.bot;
    if (r && r.kind === 'accept') { st = '<span class="tag ok">nimmt an</span>'; btn = `<button class="btn primary" data-act="acceptResp" data-i="${i}">Handeln</button>`; }
    else if (r && r.kind === 'reject') st = '<span class="tag">lehnt ab</span>';
    else if (r && r.kind === 'counter') { st = `<span class="tag ok">Gegenangebot:</span> du gibst ${miniRes(r.give)} für ${miniRes(r.get)}`; btn = `<button class="btn primary" data-act="acceptResp" data-i="${i}">Annehmen</button>`; }
    else if (hotseat) btn = `<button class="btn" data-act="hsResp" data-i="${i}" data-k="accept" ${G.canPay(p.res, t.get) ? '' : 'disabled'}>${esc(p.name)} nimmt an</button><button class="btn ghost" data-act="hsResp" data-i="${i}" data-k="reject">lehnt ab</button>`;
    return `<div class="resp"><span><b style="color:${pcolor(i)}">${esc(p.name)}</b> ${st}</span><span class="row">${btn}</span></div>`;
  }).join('');
  return `<h2>Dein Angebot</h2><p>Du gibst ${miniRes(t.give)} und möchtest ${miniRes(t.get)}.</p><div class="vlist">${rows}</div>
   <div class="foot"><button class="btn ghost" data-act="cancelOffer">Angebot zurückziehen</button></div>`;
}
function offerHTML() {
  const s = A.S, t = s.trade, me = A.me, p = s.players[me];
  const ok = G.canPay(p.res, t.get);
  return `<h2>${esc(pname(t.from))} bietet dir</h2><p>Du bekommst ${miniRes(t.give)} und gibst ${miniRes(t.get)}.</p>
  <div class="foot"><button class="btn ghost" data-act="respond" data-k="reject">Ablehnen</button><button class="btn" data-act="counter">Gegenangebot</button><button class="btn primary" data-act="respond" data-k="accept" ${ok ? '' : 'disabled'}>Annehmen</button></div>${ok ? '' : '<p class="note">Dir fehlen Karten dafür.</p>'}`;
}
function stepRow(side, r, val, max) { return `<div class="pick"><div class="rcard r-${r}">${I(r)}${max !== undefined ? `<span class="n">${max}</span>` : ''}</div><div class="step"><button data-act="tstep" data-side="${side}" data-r="${r}" data-d="-1" aria-label="weniger">−</button><b>${val}</b><button data-act="tstep" data-side="${side}" data-r="${r}" data-d="1" aria-label="mehr">+</button></div></div>`; }
function userModalHTML(k) {
  const s = A.S, me = A.me, p = s.players[me];
  if (k === 'help') return helpHTML();
  if (k === 'install') return installHTML();
  if (k === 'menu') return `<h2>Menü</h2><div class="vlist"><button class="btn" data-act="help">${I('help')} Spielregeln</button><button class="btn" data-act="sound">${I(A.sound ? 'sound' : 'mute')} Geräusche ${A.sound ? 'aus' : 'an'}schalten</button><button class="btn" data-act="music">${I(Music.on ? 'note' : 'nonote')} Musik ${Music.on ? 'aus' : 'an'}schalten</button><label class="volrow">${I('note')} Lautstärke Musik<input type="range" id="musVol" min="0" max="1" step="0.05" value="${Music.vol}" aria-label="Lautstärke der Musik"></label><button class="btn" data-act="sideFromMenu">${I('log')} Verlauf & Chat</button><button class="btn" data-act="intro">▶ Intro ansehen</button>${canInstall() ? `<button class="btn" data-act="install">${I('down')} Als App installieren</button>` : ''}</div><h2 style="font-size:20px">Spiel verlassen?</h2><p>${A.mode === 'online' ? 'Du kannst jederzeit über den Code zurückkehren – die Partie wird gespeichert.' : 'Das lokale Spiel geht dabei verloren.'}</p><div class="foot"><button class="btn ghost" data-act="close">Weiterspielen</button><button class="btn primary" data-act="home">Zur Startseite</button></div>`;
  if (k === 'trade' || k === 'counter') {
    const f = A.form;
    const counter = k === 'counter';
    const tabs = counter ? '' : `<div class="tabs"><button class="${f.tab === 'players' ? 'on' : ''}" data-act="ttab" data-t="players">Mit Mitspielern</button><button class="${f.tab === 'bank' ? 'on' : ''}" data-act="ttab" data-t="bank">Mit der Bank</button></div>`;
    if (!counter && f.tab === 'bank') {
      return `<h2>Handel</h2>${tabs}<p>Gib Rohstoffe an die Bank ab. Häfen verbessern den Kurs.</p>
        <p class="note">Ich gebe:</p><div class="picker">${RES.map(r => { const ratio = G.effectiveRatio(s, me, r); return `<button class="pick ${f.bg === r ? 'sel' : ''}" data-act="bsel" data-side="bg" data-r="${r}" ${p.res[r] >= ratio ? '' : 'disabled style="opacity:.4"'}><div class="rcard r-${r}">${I(r)}<span class="n">${p.res[r]}</span></div><b>${ratio}:1</b></button>`; }).join('')}</div>
        <p class="note">Ich bekomme:</p><div class="picker">${RES.map(r => `<button class="pick ${f.bget === r ? 'sel' : ''}" data-act="bsel" data-side="bget" data-r="${r}" ${s.bank[r] ? '' : 'disabled style="opacity:.4"'}><div class="rcard r-${r}">${I(r)}</div><span class="note">${s.bank[r]}</span></button>`).join('')}</div>
        <div class="foot"><button class="btn ghost" data-act="close">Schliessen</button><button class="btn primary" data-act="bankTrade" ${f.bg && f.bget && f.bg !== f.bget ? '' : 'disabled'}>Tauschen</button></div>`;
    }
    const t = s.trade;
    const giveLbl = counter ? `Du gibst (${esc(pname(t.from))} bekommt)` : 'Ich gebe';
    const getLbl = counter ? 'Du bekommst' : 'Ich möchte';
    const others = s.players.map((o, i) => i).filter(i => i !== me);
    return `<h2>${counter ? 'Gegenangebot' : 'Handel'}</h2>${tabs}
      <p class="note">${giveLbl}:</p><div class="picker">${RES.map(r => stepRow('give', r, f.give[r], p.res[r])).join('')}</div>
      <p class="note">${getLbl}:</p><div class="picker">${RES.map(r => stepRow('get', r, f.get[r])).join('')}</div>
      ${counter ? '' : `<div class="row"><span class="note">An:</span><select id="tradeTo" aria-label="Empfänger"><option value="">alle</option>${others.map(i => `<option value="${i}" ${f.to === i ? 'selected' : ''}>${esc(pname(i))}</option>`).join('')}</select></div>`}
      <div class="foot"><button class="btn ghost" data-act="close">Abbrechen</button><button class="btn primary" data-act="${counter ? 'sendCounter' : 'sendOffer'}" ${G.total(f.give) && G.total(f.get) && G.canPay(p.res, f.give) ? '' : 'disabled'}>${counter ? 'Senden' : 'Anbieten'}</button></div>`;
  }
  if (k === 'dev') {
    const t = A.form.t;
    const desc = { knight: 'Versetze den Räuber und raube einem Mitspieler eine Karte. Ab 3 Rittern winkt die Grösste Rittermacht (2 Punkte).', road: 'Baue sofort 2 Strassen gratis.', yop: 'Nimm dir 2 beliebige Rohstoffe aus dem Vorrat.', mono: 'Wähle einen Rohstoff – alle Mitspieler müssen dir alle Karten dieser Sorte geben.', vp: 'Zählt 1 Siegpunkt. Bleibt verdeckt, bis du gewinnst.' }[t];
    const card = p.dev.find(d => d.t === t && d.turn !== s.turnNo);
    let why = '';
    if (t === 'vp') why = 'Siegpunktkarten werden nicht ausgespielt.';
    else if (!canAct() || s.phase !== 'turn' || s.turn.mode !== 'main') why = 'Nur in deinem Zug spielbar.';
    else if (s.turn.devPlayed) why = 'Du hast in diesem Zug schon eine Karte gespielt.';
    else if (!card) why = 'Erst im nächsten Zug spielbar (diesen Zug gekauft).';
    let extra = '';
    if (!why && t === 'yop') extra = `<p class="note">Wähle 2 Rohstoffe (auch zweimal denselben):</p><div class="picker">${RES.map(r => stepRow('yop', r, A.form.yop[r])).join('')}</div>`;
    if (!why && t === 'mono') extra = `<p class="note">Welchen Rohstoff?</p><div class="picker">${RES.map(r => `<button class="pick ${A.form.mono === r ? 'sel' : ''}" data-act="bsel" data-side="mono" data-r="${r}"><div class="rcard r-${r}">${I(r)}</div></button>`).join('')}</div>`;
    const ready = !why && (t !== 'yop' || G.total(A.form.yop) === 2) && (t !== 'mono' || A.form.mono);
    return `<h2>${DEV_DE[t]}</h2><div class="row"><div class="dcard" style="width:70px;height:98px">${I(t)}</div><p style="flex:1">${desc}</p></div>${extra}
      ${why ? `<p class="note warn">${why}</p>` : ''}<div class="foot"><button class="btn ghost" data-act="close">Schliessen</button>${t !== 'vp' ? `<button class="btn primary" data-act="playDev" ${ready ? '' : 'disabled'}>Ausspielen</button>` : ''}</div>`;
  }
  return '';
}
function helpHTML() {
  return `<div class="help"><h2>So spielt man</h2>
  <p>Ziel: Als Erste oder Erster <b>${A.S ? A.S.opts.vp : 10} Siegpunkte</b> im eigenen Zug erreichen.</p>
  <h4>Ablauf</h4><ul><li>Zu Beginn wird die Reihenfolge ausgewürfelt (höchste Zahl beginnt).</li><li>Gründung: Jeder setzt eine Siedlung mit Strasse, dann in umgekehrter Reihenfolge eine zweite. Für jede Startsiedlung gibt es sofort je 1 Rohstoff pro angrenzendem Landfeld.</li><li>Im Zug: würfeln → alle mit Siedlungen an Feldern dieser Zahl erhalten Rohstoffe (Stadt = 2) → handeln und bauen → Zug beenden.</li></ul>
  <h4>Inselgrösse</h4><ul><li><b>Normal:</b> 19 Landfelder, 2–4 Spieler.</li><li><b>Gross:</b> 30 Landfelder, 2–6 Spieler, mehr Rohstoffe (je 24) und 34 Entwicklungskarten. Mehr Platz zum Ausbreiten.</li><li><b>Extra-Bauphase</b> (bei 5–6 Spielern): Nach jedem Zug dürfen alle anderen der Reihe nach bauen oder Karten kaufen – aber nicht handeln und keine Karten ausspielen. Mit „Fertig gebaut“ ist der Nächste dran.</li></ul>
  <h4>Seefahrt-Modus (Inselwelt)</h4><ul><li>Die Welt besteht aus vielen <b>kleinen Inseln</b> (2–4 Felder). Grüne <b>Startinseln</b> darfst du für deine beiden Startsiedlungen frei wählen; die übrigen Inseln erreichst du nur per Schiff.</li><li><b>Expeditionsschiff</b> (2 Holz, 1 Wolle, 1 Getreide): wird nur an einem <b>Hafen</b> gebaut, an dem du eine Siedlung oder Stadt hast – es startet auf dem Meerfeld vor dem Hafen.</li><li><b>Segeln:</b> Jedes Schiff fährt pro Zug bis zu 3 Meerfelder weit (Tipp: Schiff antippen). Liegt es an einer Küste, darfst du dort zum normalen Preis eine <b>Siedlung</b> bauen – die Siedler gehen an Land und das Schiff ist verbraucht.</li><li><b>Entdecker-Bonus</b> (+2 Punkte, statt Längster Handelsstrasse): Wer auf den meisten Inseln Siedlungen oder Städte hat (mindestens 3), bekommt ihn. Bei Gleichstand behält ihn der bisherige Besitzer.</li><li><b>Goldfluss</b> (nur auf den fernen Inseln, höchstens 2, nur Zahlen 2, 3, 11 und 12): bringt einen Rohstoff nach Wahl (Stadt: zwei).</li><li><b>Piratenschiff:</b> Fährt zu Beginn jeder Runde 2 Felder auf seiner roten Route weiter. Wer an seinem neuen Meerfeld eine Siedlung, Stadt oder ein Schiff hat, gibt 1 zufällige Karte an die Bank ab – ebenso jedes Schiff, über das er unterwegs hinwegfährt. Schiffe können nicht durch das Piratenfeld fahren. Die 7 versetzt nur noch den Räuber.</li><li><b>Inselwelt im Nebel:</b> Die fernen Inseln sind verborgen. Kommt ein Schiff daneben, wird die ganze Insel aufgedeckt und du erhältst 1 Rohstoff davon.</li></ul>
  <h4>Ereigniskarten (Option)</h4><p>Sind sie eingeschaltet, kann zu Beginn jeder Runde eine Karte gezogen werden (bei „selten“ etwa jede dritte Runde). Sie gilt bis zum Ende der Runde; das aktuelle Ereignis steht oben in der Hinweiszeile und lässt sich antippen.</p><ul>${Object.keys(G.EVENTS).map(k => `<li><b>${G.EVENTS[k].t}${G.EVENTS[k].sea ? ' (nur Seefahrt)' : ''}:</b> ${G.EVENTS[k].d}</li>`).join('')}</ul>
  <h4>Baukosten</h4>
  <div class="costrow"><span>Strasse (0 P.)</span>${miniRes(COST.road)}</div><div class="costrow"><span>Siedlung (1 P.)</span>${miniRes(COST.settlement)}</div><div class="costrow"><span>Stadt (2 P.)</span>${miniRes(COST.city)}</div><div class="costrow"><span>Entwicklungskarte</span>${miniRes(COST.dev)}</div>
  <h4>Wichtige Regeln</h4><ul><li><b>Abstandsregel:</b> Zwischen zwei Siedlungen müssen mindestens zwei Wege liegen.</li><li>Siedlungen brauchen eine eigene Strasse als Anschluss; fremde Siedlungen unterbrechen Strassen.</li><li><b>Die 7:</b> Wer mehr als 7 Karten hat, gibt die Hälfte ab (abgerundet). Dann wird der Räuber versetzt: Das Feld bringt nichts mehr, und du raubst einem Nachbarn eine Karte.</li><li><b>Handel:</b> Nur mit dem Spieler am Zug. Bank 4:1, Hafen 3:1, Spezialhafen 2:1 (nur dessen Rohstoff).</li><li><b>Entwicklungskarten:</b> 1 pro Zug ausspielen, nicht im selben Zug wie gekauft (Ausnahme: Siegpunkt zum Sieg).</li><li><b>Längste Handelsstrasse</b> (ab 5) und <b>Grösste Rittermacht</b> (ab 3 Rittern): je 2 Punkte, wechseln, wenn jemand mehr hat.</li><li><b>Keine Begrenzung</b> der Spielfiguren: Strassen, Siedlungen, Städte und Schiffe darfst du so viele bauen, wie du bezahlen kannst.</li><li>Vorrat knapp: Reicht ein Rohstoff nicht für alle, bekommt niemand davon.</li></ul>
  <h4>Bedienung</h4><ul><li>Tippe ein Bauwerk an, wähle einen leuchtenden Platz und bestätige.</li><li>Brett mit zwei Fingern oder Mausrad zoomen, ziehen zum Verschieben.</li></ul>
  <div class="foot"><button class="btn primary" data-act="close">Alles klar</button></div></div>`;
}
function endHTML() {
  const s = A.S, w = s.winner;
  const rank = s.players.map((p, i) => i).sort((a, b) => G.vpOf(s, b, true) - G.vpOf(s, a, true));
  const mins = Math.max(1, Math.round((s.stats.end - s.stats.start) / 60000));
  const exp = [0, 0, 1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1].map(x => x / 36);
  const rolls = s.stats.dice.reduce((a, b) => a + b, 0) || 1;
  const maxBar = Math.max(...s.stats.dice.slice(2).map(x => x / rolls), ...exp) || 1;
  let bars = '';
  for (let n = 2; n <= 12; n++) {
    const x = 10 + (n - 2) * 28, h1 = s.stats.dice[n] / rolls / maxBar * 120, h2 = exp[n] / maxBar * 120;
    bars += `<rect x="${x}" y="${140 - h1}" width="18" height="${h1}" rx="3" fill="#f2b84b"/><rect x="${x - 2}" y="${140 - h2}" width="22" height="2.5" fill="#fff" opacity=".7"/><text x="${x + 9}" y="156" text-anchor="middle" font-size="11" fill="#cdbb9c">${n}</text>`;
  }
  const hist = s.stats.vpHist; const mx = Math.max(s.opts.vp, ...hist.flat());
  const lines = s.players.map((p, i) => { const pts = hist.map((r, k) => `${(10 + k * (300 / Math.max(1, hist.length - 1))).toFixed(1)},${(150 - r[i] / mx * 135).toFixed(1)}`).join(' '); return `<polyline points="${pts}" fill="none" stroke="${pcolor(i)}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`; }).join('');
  const host = A.mode === 'local' || (A.game && A.game.host === Net.uid);
  return `<h2>🏆 ${esc(pname(w))} gewinnt!</h2><p>${s.opts.xmas ? 'Frohe Weihnachten! ' : ''}Nach ${s.turnNo} Zügen und rund ${mins} Minuten.</p>
  <div class="rank">${rank.map((i, k) => `<div><span>${k + 1}. <b style="color:${pcolor(i)}">${esc(pname(i))}</b></span><span>${G.vpOf(s, i, true)} Punkte</span></div>`).join('')}</div>
  <h3 style="color:var(--gold2);font-size:18px">Punkteverlauf</h3><svg class="chart" viewBox="0 0 320 160" role="img" aria-label="Punkteverlauf je Runde">${lines}</svg>
  <h3 style="color:var(--gold2);font-size:18px">Würfelglück <span class="note">(Balken = gewürfelt, Strich = erwartet)</span></h3><svg class="chart" viewBox="0 0 320 160" role="img" aria-label="Verteilung der Würfe">${bars}</svg>
  <div class="stats-grid">${s.players.map((p, i) => `<div class="stat"><span style="color:${pcolor(i)};font-weight:800">${esc(p.name)}</span><b>${s.stats.got[i]}</b><span>Rohstoffe erhalten · ${s.stats.stole[i]}× geraubt · ${s.stats.lost[i]}× beraubt · ${p.knights} Ritter · Strasse ${p.roadLen}</span></div>`).join('')}</div>
  ${awardsHTML(s)}
  <div class="foot"><button class="btn ghost" data-act="home">Startseite</button>${s.chron && s.chron.length ? '<button class="btn" data-act="replay">▶ Rückblick ansehen</button>' : ''}<button class="btn ghost" data-act="saveImg">Als Bild speichern</button>${host ? '<button class="btn primary" data-act="rematch">Revanche (neue Insel)</button>' : '<span class="note">Der Gastgeber kann eine Revanche starten.</span>'}</div>`;
}

/* ---------- Bestätigungsleiste ---------- */
function renderConfirm() {
  const el = $('#confirm'); const s = A.S;
  if (A.sel && A.sel.h !== undefined && !A.build && !(s.phase === 'turn' && s.turn.mode === 'robber')) A.sel = null; // veraltete Feldauswahl
  if (!A.sel || !canAct()) { el.innerHTML = ''; return; }
  let info = '';
  if (A.sel.v !== undefined) {
    const hs = GEO.V[A.sel.v].hexes.filter(h => s.board.num[h]);
    info = hs.map(h => `${resIcon(TERRAIN_RES[s.board.terrain[h]])}<b>${s.board.num[h]}</b>`).join(' ') || 'kein Ertrag';
    const hb = s.board.harbors.find(x => GEO.E[x.e].a === A.sel.v || GEO.E[x.e].b === A.sel.v);
    if (hb) info += ` · Hafen ${hb.type === 'any' ? '3:1' : '2:1 ' + resIcon(hb.type)}`;
  } else if (A.sel.h !== undefined && A.build === 'ship') {
    info = 'Expeditionsschiff hier zu Wasser lassen?';
  } else if (A.sel.h !== undefined && A.build === 'moveShip') {
    const d = G.shipReach(s, A.shipFrom)[A.sel.h] || 0;
    info = `${d} Feld${d > 1 ? 'er' : ''} weit segeln` + (GEO.H[A.sel.h].v.some(v => v !== undefined && GEO.V[v].hexes.some(h => G.isLandHex(s, h))) ? ' · Küste: hier kannst du danach siedeln' : '');
  } else if (A.sel.h !== undefined) {
    const v = G.stealTargets(s, A.me, A.sel.h);
    info = v.length ? 'Beraubbar: ' + v.map(pTag).join(', ') : 'Niemand zu berauben';
  } else info = 'Strasse hier bauen?';
  const lbl = A.sel.h !== undefined ? (A.build === 'moveShip' ? 'Hierhin segeln' : A.build === 'ship' ? 'Schiff bauen' : 'Räuber hierhin') : 'Hier bauen';
  el.innerHTML = `<div class="confirm"><span class="info">${info}</span><button class="btn ghost" data-act="cancelSel">Abbrechen</button><button class="btn primary" data-act="confirmSel">${lbl}</button></div>`;
}

/* ---------- Gesamt-Render ---------- */
function render() {
  if (A.screen !== 'game' || !A.S) return;
  renderPlayers(); renderPieces(); renderHighlights(); renderPrompt(); renderDock(); renderLog(); renderChat(); renderConfirm(); renderModal();
}

/* ---------- Aktionen ausführen ---------- */
function dispatch(action) {
  if (!canAct()) { toast('Du bist gerade nicht dran.', true); return false; }
  if (Object.keys(A.pend).length) collectAll();
  try { const ns = G.apply(A.S, A.me, action, Date.now()); setState(ns, true); return true; }
  catch (e) { toast(logHTML(e.message || String(e)), true); if (!e.rule) console.error(e); return false; }
}
function confirmSel() {
  const s = A.S, sel = A.sel; if (!sel) return;
  A.sel = null; setTimeout(() => { if (A.screen === 'game' && A.S) render(); }, 0); // Auswahl nie hängen lassen
  if (s.phase === 'setup') { if (sel.v !== undefined) dispatch({ type: 'setupSettle', v: sel.v }); else dispatch({ type: 'setupRoad', e: sel.e }); return; }
  if (s.turn.mode === 'robber') { dispatch({ type: 'moveRobber', h: sel.h }); return; }
  if (s.turn.mode === 'roadBuilding') { dispatch({ type: 'buildRoad', e: sel.e }); return; }
  if (A.build === 'moveShip' && A.shipFrom == null && sel.h !== undefined && s.fleet) { const b = s.fleet.find(x => x.h === sel.h && x.p === A.me); if (b) { A.shipFrom = b.id; A.sel = null; render(); } return; }
  if (A.build === 'moveShip' && A.shipFrom != null) { const id = A.shipFrom; A.shipFrom = null; A.build = null; dispatch({ type: 'moveShip', id, to: sel.h }); return; }
  const k = A.build; A.build = null;
  if (k === 'ship') dispatch({ type: 'buildShip', h: sel.h });
  else if (k === 'road') dispatch({ type: 'buildRoad', e: sel.e });
  else if (k === 'settlement') dispatch({ type: 'buildSettlement', v: sel.v });
  else if (k === 'city') dispatch({ type: 'buildCity', v: sel.v });
}
function boardClick(target) {
  const ce = target.closest('[data-collect]');
  if (ce) { collect(ce.dataset.collect); return; }
  if (A.S && A.S.phase === 'turn' && A.S.turn.mode === 'steal' && canAct() && A.stealVictim == null) {
    const be = target.closest('#gBld [data-v]');
    if (be) { const b = A.S.bld[be.dataset.v]; if (b && A.S.turn.victims.includes(b.p)) { A.stealVictim = b.p; A.modalKey = null; renderModal(); renderHighlights(); return; } }
  }
  if (!canAct()) return;
  const S = A.S, shipEl = target.closest('[data-ship]');
  if (shipEl && S.fleet && S.phase === 'turn' && S.turn.mode === 'main' && S.turn.rolled && (!A.build || (A.build === 'moveShip' && A.shipFrom == null)) && G.movableShips(S, A.me).includes(+shipEl.dataset.ship)) {
    A.build = 'moveShip'; A.shipFrom = +shipEl.dataset.ship; A.sel = null; A.bmenu = false; Snd.tick(); render(); return;
  }
  const t = targets();
  const ve = target.closest('[data-v]'), ee = target.closest('[data-e]'), he = target.closest('[data-h]');
  let sel = null;
  if (ee && t.e.includes(+ee.dataset.e)) sel = { e: +ee.dataset.e };
  else if (ve && t.v.includes(+ve.dataset.v)) sel = { v: +ve.dataset.v };
  else if (he && t.h.includes(+he.dataset.h)) sel = { h: +he.dataset.h };
  if (!sel) { if (A.sel) { A.sel = null; renderHighlights(); renderConfirm(); } return; }
  if (sel.h !== undefined && A.build === 'moveShip' && A.shipFrom == null && A.S.fleet) { // Schiff auswählen → sofort Ziele zeigen
    const b = A.S.fleet.find(x => x.h === sel.h && x.p === A.me);
    if (b) { A.shipFrom = b.id; A.sel = null; Snd.tick(); render(); return; }
  }
  const same = A.sel && JSON.stringify(A.sel) === JSON.stringify(sel);
  A.sel = sel; Snd.tick();
  if (same) { confirmSel(); return; }
  renderHighlights(); renderConfirm();
}

document.addEventListener('input', e => { if (e.target.id === 'musVol') { Music.setVol(+e.target.value); if (Music.on && !Music.playing) Music.start(); } });
document.addEventListener('click', e => {
  Snd.ensure(); if (Music.on && !Music.playing) Music.start();
  const b = e.target.closest('[data-act]'); if (!b || b.disabled || b.getAttribute('aria-disabled') === 'true') return;
  const act = b.dataset.act, s = A.S;
  switch (act) {
    case 'localSetup': renderLocalSetup(); break;
    case 'startLocal': startLocal(); break;
    case 'resumeLocal': resumeLocal(); break;
    case 'quickBot': quickBot(); break;
    case 'lpColor': case 'lpMove': case 'lpDel': case 'lpAdd': localAction(act, b); break;
    case 'home': closeModal(); stopWatch(); A.S = null; A.mode = null; clearTimeout(A.botTimer); document.body.classList.remove('xmas'); snow(false); try { history.replaceState(null, '', location.pathname); } catch (er) { } renderHome(); if (Net.ready) watchHome(); break;
    case 'intro': A.userModal = null; closeModal(); playIntro(); break;
    case 'install': installApp(); break;
    case 'help': A.userModal = 'help'; if (A.screen === 'game') renderModal(); else modal(helpHTML()); break;
    case 'close': A.userModal = null; A.form = null; closeModal(); renderModal(); break;
    case 'newOnline': newOnline(); break;
    case 'joinCode': openGame(($('#codeIn') || {}).value); break;
    case 'cancelJoin': A.connId = null; closeModal(); if (!A.game) { stopWatch(); if (Net.close) Net.close(); A.gid = null; renderHome(); watchHome(); } break;
    case 'openGame': openGame(b.dataset.id); break;
    case 'copyCode': copyText(A.gid, 'Code ' + esc(A.gid) + ' kopiert.'); break;
    case 'copyLink': copyText(inviteLink(A.gid), 'Einladungslink kopiert – jetzt z. B. per WhatsApp schicken.'); break;
    case 'copyInvite': copyText(Net.mode === 'p2p' ? (webHosted() ? `Spiel mit mir Inselreich! 🏝️\n${inviteLink(A.gid)}\n(Code: ${A.gid})` : `Spiel mit mir Inselreich! 🏝️\nÖffne die Datei Inselreich.html, gib deinen Namen ein und tippe beim Online-Spiel den Code ${A.gid} ein.`) : `Spiel mit mir Inselreich! 🏝️\nLink: ${inviteLink(A.gid)}\nOder auf der Startseite den Code ${A.gid} eingeben.\n(Du brauchst ein Claude-Konto und meine Freigabe.)`, 'Einladungstext kopiert.'); break;
    case 'joinFromLink': { const n = ($('#joinName') || {}).value; if (!n || !n.trim()) { toast('Bitte gib deinen Namen ein.', true); break; } A.name = n.trim().slice(0, 18); store.set('name', A.name); closeModal(); openGame(b.dataset.id); break; }
    case 'leaveGameOnline': break;
    case 'leaveLobby': Net.leave(A.gid).catch(() => { }); stopWatch(); renderHome(); watchHome(); break;
    case 'pickColor': { const me = A.joins.find(j => j.id === Net.uid); if (me) Net.join(A.gid, Object.assign({}, me, { color: b.dataset.c, t: me.t })); break; }
    case 'toggleReady': { const me = A.joins.find(j => j.id === Net.uid); if (me) Net.join(A.gid, Object.assign({}, me, { ready: !me.ready, t: me.t })); break; }
    case 'addBot': { const bots = JSON.parse(A.game.bots || '[]'); const taken = new Set(A.joins.map(j => j.color).concat(bots.map(x => x.color))); const c = CORDER.find(x => !taken.has(x)); if (c) { bots.push({ name: BOTNAMES[bots.length % BOTNAMES.length], color: c }); Net.updateGame(A.gid, { bots: JSON.stringify(bots) }); } break; }
    case 'rmBot': { const bots = JSON.parse(A.game.bots || '[]'); bots.splice(+b.dataset.i, 1); Net.updateGame(A.gid, { bots: JSON.stringify(bots) }); break; }
    case 'startOnline': startOnline(); break;
    case 'sound': A.sound = !A.sound; store.set('sound', A.sound); { const sb = $('#sndBtn'); if (sb) sb.innerHTML = I(A.sound ? 'sound' : 'mute'); } if (A.userModal === 'menu') { A.modalKey = null; renderModal(); } break;
    case 'side': $('#side').classList.toggle('open'); break;
    case 'music': Music.toggle(); { const mb = $('#musBtn'); if (mb) mb.innerHTML = I(Music.on ? 'note' : 'nonote'); const hb = $('#homeMus'); if (hb) hb.innerHTML = I(Music.on ? 'note' : 'nonote') + ' Musik ' + (Music.on ? 'an' : 'aus'); } if (A.userModal === 'menu') { A.modalKey = null; renderModal(); } break;
    case 'sideFromMenu': A.userModal = null; closeModal(); $('#side').classList.add('open'); break;
    case 'menu': A.userModal = 'menu'; renderModal(); break;
    case 'zoomIn': zoom(1.25); break;
    case 'zoomOut': zoom(0.8); break;
    case 'orderRoll': dispatch({ type: 'orderRoll' }); break;
    case 'roll': dispatch({ type: 'roll' }); break;
    case 'endTurn': A.build = null; dispatch({ type: 'endTurn' }); break;
    case 'undo': dispatch({ type: 'undo' }); break;
    case 'endRB': dispatch({ type: 'endRoadBuilding' }); break;
    case 'bmenu': A.bmenu = !A.bmenu; { const m = $('#bmenu'); if (m) m.classList.toggle('open', A.bmenu); b.classList.toggle('open', A.bmenu); b.setAttribute('aria-expanded', A.bmenu ? 'true' : 'false'); } break;
    case 'build': A.bmenu = false; A.shipFrom = null; A.build = A.build === b.dataset.k ? null : b.dataset.k; A.sel = null; render(); break;
    case 'evinfo': if (A.S && A.S.event) showEventCard(A.S.event.id, null, true); break;
    case 'evClose': { const o = $('#evcard'); if (o) o.remove(); break; }
    case 'sbpDone': A.bmenu = false; A.build = null; dispatch({ type: 'sbpDone' }); break;
    case 'buyDev': A.bmenu = false; { const m = $('#bmenu'); if (m) m.classList.remove('open'); } dispatch({ type: 'buyDev' }); break;
    case 'cancelSel': A.sel = null; renderHighlights(); renderConfirm(); break;
    case 'confirmSel': confirmSel(); break;
    case 'dev': A.form = { kind: 'dev', t: b.dataset.t, yop: G.zero(), mono: null }; A.userModal = 'dev'; renderModal(); break;
    case 'playDev': { const f = A.form, a = { type: 'playDev', t: f.t }; if (f.t === 'yop') { a.res = []; RES.forEach(r => { for (let i = 0; i < f.yop[r]; i++) a.res.push(r); }); } if (f.t === 'mono') a.res = f.mono; A.userModal = null; A.form = null; closeModal(); dispatch(a); break; }
    case 'trade': collectAll(); A.form = { kind: 'trade', tab: 'players', give: G.zero(), get: G.zero(), to: null, bg: null, bget: null }; A.userModal = 'trade'; renderModal(); break;
    case 'ttab': A.form.tab = b.dataset.t; A.modalKey = null; renderModal(); break;
    case 'tstep': { const f = A.form, side = b.dataset.side, r = b.dataset.r, d = +b.dataset.d; const p = s.players[A.me];
      if (side === 'yop') { const n = G.total(f.yop) + d; if (n < 0 || n > 2 || f.yop[r] + d < 0) break; f.yop[r] += d; }
      else { const v = f[side][r] + d; if (v < 0 || v > 19) break; if (side === 'give' && v > p.res[r]) break; f[side][r] = v; if (f.give[r] && f.get[r]) { const o = side === 'give' ? 'get' : 'give'; f[o][r] = 0; } }
      A.modalKey = null; renderModal(); break; }
    case 'bsel': A.form[b.dataset.side] = b.dataset.r; A.modalKey = null; renderModal(); break;
    case 'bankTrade': { const f = A.form; if (dispatch({ type: 'bankTrade', give: f.bg, get: f.bget })) { Snd.card(); A.modalKey = null; renderModal(); } break; }
    case 'sendOffer': { const f = A.form, sel = $('#tradeTo'); const to = sel && sel.value !== '' ? +sel.value : null; A.userModal = null; dispatch({ type: 'offer', give: f.give, get: f.get, to }); break; }
    case 'cancelOffer': dispatch({ type: 'cancelOffer' }); break;
    case 'acceptResp': { const i = +b.dataset.i, r = (A.resp[s.trade.id] || {})[i]; const give = r.kind === 'counter' ? r.give : s.trade.give, get = r.kind === 'counter' ? r.get : s.trade.get; dispatch({ type: 'acceptOffer', with: i, give, get }); break; }
    case 'hsResp': { const i = +b.dataset.i; (A.resp[s.trade.id] = A.resp[s.trade.id] || {})[i] = { kind: b.dataset.k }; A.modalKey = null; renderModal(); break; }
    case 'respond': { const t = s.trade; A.myResp[t.id] = true; Net.respond(A.gid, { tid: t.id, kind: b.dataset.k }).catch(() => toast('Antwort nicht gesendet.', true)); closeModal(); toast(b.dataset.k === 'accept' ? 'Du hast angenommen – warte auf die Bestätigung.' : 'Abgelehnt.'); break; }
    case 'counter': { const t = s.trade; A.form = { kind: 'counter', give: Object.assign({}, t.get), get: Object.assign({}, t.give) }; A.userModal = 'counter'; A.modalKey = null; renderModal(); break; }
    case 'sendCounter': { const t = s.trade, f = A.form; A.myResp[t.id] = true; Net.respond(A.gid, { tid: t.id, kind: 'counter', give: f.get, get: f.give }).catch(() => toast('Nicht gesendet.', true)); A.userModal = null; A.form = null; closeModal(); toast('Gegenangebot gesendet.'); break; }
    case 'dsc': { const f = A.form, r = b.dataset.r, d = +b.dataset.d, p = s.players[A.me], need = s.turn.discard[0].n; const v = f.c[r] + d; if (v < 0 || v > p.res[r] || (d > 0 && G.total(f.c) >= need)) break; f.c[r] = v; A.modalKey = null; renderModal(); break; }
    case 'gsc': { const f = A.form, r = b.dataset.r, d = +b.dataset.d, need = s.turn.gold[0].n; const v = f.c[r] + d; if (v < 0 || (d > 0 && (G.total(f.c) >= need || s.bank[r] - f.c[r] <= 0))) break; f.c[r] = v; A.modalKey = null; renderModal(); break; }
    case 'doGold': { const c = A.form.c; A.form = null; dispatch({ type: 'pickGold', res: c }); break; }
    case 'doDiscard': { const c = A.form.c; A.form = null; dispatch({ type: 'discard', cards: c }); break; }
    case 'stealWho': A.stealVictim = +b.dataset.v; A.modalKey = null; renderModal(); renderHighlights(); break;
    case 'stealBack': A.stealVictim = null; A.modalKey = null; renderModal(); renderHighlights(); break;
    case 'stealPick': { const v = A.stealVictim; b.classList.add('picked'); A.stealVictim = null; setTimeout(() => dispatch({ type: 'steal', victim: v, pick: +b.dataset.k }), 220); break; }
    case 'emoji': sendChat(b.dataset.e); break;
    case 'rematch': rematch(); break;
    case 'replay': startReplay(); break;
    case 'saveImg': saveSummaryImage(); break;
    case 'rpPlay': if (A.replay) { if (A.replay.i >= A.replay.n) A.replay.i = 0; A.replay.play = !A.replay.play; renderReplay(); scheduleReplay(); } break;
    case 'rpPrev': if (A.replay) { A.replay.play = false; replayJump(-1); } break;
    case 'rpNext': if (A.replay) { A.replay.play = false; replayJump(1); } break;
    case 'rpSpeed': if (A.replay) { A.replay.speed = A.replay.speed >= 4 ? 1 : A.replay.speed * 2; renderReplay(); } break;
    case 'rpClose': stopReplay(); break;
    case 'skipIntro': skipIntro(); break;
    case 'uncover': A.shownCover = A.coverFor; A.coverFor = null; $('#cover').classList.add('hidden'); render(); break;
  }
});

function rematch() {
  const s = A.S;
  const players = s.players.map(p => ({ id: p.id, name: p.name, color: p.color, bot: p.bot }));
  const ns = G.createGame(players, s.opts, (Math.random() * 4294967295) >>> 0);
  closeModal();
  if (A.mode === 'online') Net.pushState(A.gid, ns, 'play').catch(e => toast('Revanche fehlgeschlagen (' + esc(e.code || '') + ').', true));
  else startGame(ns);
}

/* ---------- Ereignisse animieren ---------- */
let animQ = Promise.resolve();
/* Rohstoffe einsammeln: Die Karten sind regelgerecht schon gutgeschrieben, werden aber erst nach dem Antippen
   des Feldes (oder automatisch nach 8 s bzw. bei der nächsten Aktion) sichtbar in die Hand gelegt. */
A.pend = {};
function pendingOf(r) { let n = (A.stealHold === r ? 1 : 0); for (const h in A.pend) if (A.pend[h].r === r) n += A.pend[h].n; return n; }
function addPending(ev) {
  const s = A.S, me = A.me;
  if (me === null || me === undefined || !s.players[me] || s.players[me].bot || ev.start || !ev.gains[me]) return false;
  const left = Object.assign({}, ev.gains[me]);
  for (const h of ev.hexes) {
    const r = TERRAIN_RES[s.board.terrain[h]]; if (!left[r]) continue;
    let n = 0; for (const v of GEO.H[h].v) { const b = s.bld[v]; if (b && b.p === me) n += b.city ? 2 : 1; }
    const tr = s.board.terrain[h]; if ((tr === 'fields' && G.evOn(s, 'harvest')) || (tr === 'hills' && G.evOn(s, 'landslide'))) n *= 2;
    n = Math.min(n, left[r]); if (!n) continue; left[r] -= n;
    A.pend[h] = { r, n: (A.pend[h] && A.pend[h].r === r ? A.pend[h].n : 0) + n };
  }
  return true;
}
function renderCollect() {
  const g = $('#gCollect'); if (!g) return;
  g.innerHTML = Object.keys(A.pend).map(h => {
    const H = GEO.H[h], p = A.pend[h];
    return `<g class="ctok" data-collect="${h}" transform="translate(${H.x.toFixed(3)} ${(H.y - .52).toFixed(3)})"><g class="cbob"><circle r=".5" fill="rgba(255,226,122,.0)"/><circle class="cring" r=".36" fill="none" stroke="#ffe27a" stroke-width=".05"/>` +
      `<rect x="-.2" y="-.29" width=".4" height=".58" rx=".05" fill="#f3e2b8" stroke="#fff" stroke-width=".03"/><image href="${IMG.cards[p.r]}" x="-.17" y="-.26" width=".34" height=".52" preserveAspectRatio="xMidYMid slice"/>` +
      (p.n > 1 ? `<circle cx=".2" cy="-.26" r=".11" fill="#1a110b" stroke="#fff" stroke-width=".02"/><text x=".2" y="-.22" text-anchor="middle" font-size=".13" font-weight="900" fill="#fff">${p.n}</text>` : '') + `</g></g>`;
  }).join('');
  clearTimeout(A.pendT);
  if (Object.keys(A.pend).length) A.pendT = setTimeout(() => collectAll(), 8000);
}
function handSlot(r) { const c = $('#hand .r-' + r); if (!c) return null; const q = c.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2, el: c }; }
function collect(h, delay) {
  const p = A.pend[h]; if (!p) return;
  delete A.pend[h]; renderCollect();
  const a = hexScreen(+h), b = handSlot(p.r);
  setTimeout(() => {
    Snd.card(); Snd.tone(880 + Math.random() * 120, .08, 'triangle', .06);
    if (!a || !b) { renderDock(); return; }
    for (let i = 0; i < p.n; i++) {
      const d = document.createElement('div'); d.className = 'flycard'; d.style.backgroundImage = `url(${IMG.cards[p.r]})`; document.body.appendChild(d);
      const x0 = a.x - 33, y0 = a.y - 48, x1 = b.x - 33, y1 = b.y - 48;
      d.animate([
        { transform: `translate(${x0}px,${y0}px) scale(.35) rotateY(180deg)`, opacity: 0 },
        { transform: `translate(${x0}px,${y0 - 70}px) scale(1.25) rotateY(0deg)`, opacity: 1, offset: .38 },
        { transform: `translate(${x0}px,${y0 - 76}px) scale(1.25) rotateY(0deg)`, opacity: 1, offset: .55 },
        { transform: `translate(${x1}px,${y1}px) scale(.7)`, opacity: .95 }
      ], { duration: 1150, delay: i * 140, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'backwards' }).onfinish = () => {
        d.remove();
        if (i === p.n - 1) { renderDock(); const s2 = handSlot(p.r); if (s2) { s2.el.classList.add('bump'); setTimeout(() => s2.el.classList.remove('bump'), 450); } }
      };
    }
  }, delay || 0);
}
function collectAll() { clearTimeout(A.pendT); Object.keys(A.pend).forEach((h, i) => collect(h, i * 120)); }

function processEvents() {
  const s = A.S; const fresh = s.evs.filter(e => e.id > A.lastEv);
  A.lastEv = s.evN;
  if (fresh.length > 8) { collectAll(); return; } // nach längerer Pause nicht alles nachspielen
  fresh.forEach(ev => { if (ev.k === 'steal' && ev.p === A.me && A.S.players[ev.p] && !A.S.players[ev.p].bot) A.stealHold = ev.r; if (ev.k === 'prod') { if (Object.keys(A.pend).length) collectAll(); ev.mine = addPending(ev); } });
  A.dropKeys = new Set(fresh.filter(e => e.k === 'build').map(e => e.v !== undefined ? 'v' + e.v : e.h !== undefined ? 'h' + e.h : 'e' + e.e));
  fresh.forEach(ev => { animQ = animQ.then(() => animate(ev)).catch(() => { }); });
}
const wait = ms => new Promise(r => setTimeout(r, ms));
async function animate(ev) {
  const s = A.S; if (!s || A.screen !== 'game') return;
  switch (ev.k) {
    case 'dice': await showDice(ev.d); break;
    case 'prod': {
      ev.hexes.forEach(h => glowHex(h));
      if (ev.blocked !== null && ev.blocked !== undefined) toast('Der Räuber blockiert ein Feld mit der ' + ev.sum + '.');
      let k = 0;
      if (ev.mine) { renderCollect(); renderDock(); A.hintN = (A.hintN || 0) + 1; if (A.hintN <= 2) toast('Tippe auf deine leuchtenden Felder, um die Karten einzusammeln.'); }
      for (const p in ev.gains) for (const r of RES) for (let i = 0; i < ev.gains[p][r]; i++) {
        if (ev.mine && +p === A.me) continue;
        const fromHex = ev.hexes.find(h => TERRAIN_RES[s.board.terrain[h]] === r && GEO.H[h].v.some(v => s.bld[v] && s.bld[v].p === +p)) ?? ev.hexes[0];
        setTimeout(() => flyCard(fromHex, +p, r), k++ * 110);
      }
      if (k) setTimeout(() => Snd.card(), 100);
      await wait(Math.min(1200, 300 + k * 110));
      break;
    }
    case 'build': Snd.build(); break;
    case 'robber': Snd.noise(0.3, 0.2, 0, 200); break;
    case 'steal': {
      const involved = ev.p === A.me || ev.victim === A.me;
      toast(`${pTag(ev.p)} raubt ${pTag(ev.victim)} eine Karte${involved ? ': ' + resIcon(ev.r) : ''}.`);
      Snd.card();
      if (ev.p === A.me && !s.players[ev.p].bot) await stealReveal(ev.r);
      else if (ev.victim === A.me && !s.players[ev.victim].bot) { await stealLose(ev.r, ev.p); }
      else { flyBetween(ev.victim, ev.p, null); await wait(600); }
      break;
    }
    case 'turn': if (ev.p === A.me && !s.players[ev.p].bot) { banner('Du bist am Zug!'); turnSignal(); } break;
    case 'special': if (ev.p !== null) { if (ev.what === 'explorer') banner(`${pname(ev.p)} erhält den Entdecker-Bonus! +2`); toast(`${pTag(ev.p)} erhält ${ev.what === 'road' ? 'die Längste Handelsstrasse' : ev.what === 'explorer' ? 'den Entdecker-Bonus (meiste besiedelte Inseln)' : 'die Grösste Rittermacht'} (+2).`); } break;
    case 'dev': if (ev.p === A.me) toast(`Neue Karte: <b>${DEV_DE[ev.t]}</b>${ev.t === 'vp' ? ' (+1 Punkt, geheim)' : ''}`); else toast(`${pTag(ev.p)} kauft eine Entwicklungskarte.`); break;
    case 'play': toast(`${pTag(ev.p)} spielt <b>${DEV_DE[ev.t]}</b>${ev.t === 'mono' ? ' auf ' + resIcon(ev.res) + ' (+' + ev.n + ')' : ''}.`); break;
    case 'trade': toast(`${pTag(ev.p)} und ${pTag(ev.o)} handeln.`); Snd.card(); break;
    case 'win': Snd.win(); confetti(); break;
    case 'evcard': await showEventCard(ev.card, ev.gains); break;
    case 'reveal': drawStatic(); glowHex(ev.h); Snd.card(); toast(`${pTag(ev.p)} entdeckt: ${({ sea: 'offenes Meer', forest: 'Wald', pasture: 'Weide', fields: 'Ackerland', hills: 'Hügelland', mountains: 'Gebirge', gold: 'Goldfluss', desert: 'Wüste' })[ev.t] || ''}`); await wait(350); break;
    case 'pirate': glowHex(ev.h); if (ev.lost && ev.lost.length) { Snd.noise(0.4, 0.25, 0, 300); toast(`🏴‍☠️ Die Piraten plündern ${[...new Set(ev.lost)].map(pTag).join(', ')} – ${ev.lost.length > 1 ? 'je ' : ''}1 Karte an die Bank${ev.lost.length > new Set(ev.lost).size ? ' (auch für überfahrene Schiffe)' : ''}.`); await wait(500); } break;
    case 'disc': banner(`${esc(pname(ev.p))} entdeckt eine neue Insel! +2`); Snd.turn(); break;
  }
}
function showDice(d) {
  const el = $('#dice'); if (!el) return Promise.resolve();
  const face = { 1: 'rotateX(0deg) rotateY(0deg)', 2: 'rotateY(-90deg)', 3: 'rotateX(-90deg)', 4: 'rotateX(90deg)', 5: 'rotateY(90deg)', 6: 'rotateY(180deg)' };
  const pipPos = { 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] };
  const faceHTML = n => { let g = ''; for (let c = 1; c <= 9; c++) g += pipPos[n].includes(c) ? '<i></i>' : '<span></span>'; return g; };
  const T = { 1: 'translateZ(var(--h))', 6: 'rotateY(180deg) translateZ(var(--h))', 2: 'rotateY(90deg) translateZ(var(--h))', 5: 'rotateY(-90deg) translateZ(var(--h))', 3: 'rotateX(90deg) translateZ(var(--h))', 4: 'rotateX(-90deg) translateZ(var(--h))' };
  const size = innerWidth <= 900 ? 50 : 64;
  el.innerHTML = d.map((v, k) => `<div class="die" id="die${k}" style="--h:${size / 2}px">${[1, 2, 3, 4, 5, 6].map(n => `<div class="f" style="transform:${T[n]}">${faceHTML(n)}</div>`).join('')}</div>`).join('');
  el.classList.remove('hidden'); Snd.dice();
  d.forEach((v, k) => {
    const die = $('#die' + k); if (!die) return;
    const sx = (k ? 1 : -1) * (140 + Math.random() * 60);
    die.animate([
      { transform: `translate(${sx}px,${-120 - Math.random() * 60}px) rotateX(${720 + Math.random() * 360}deg) rotateY(${540 + Math.random() * 360}deg) rotateZ(${Math.random() * 180}deg)` },
      { transform: `translate(${sx * .2}px,10px) rotateX(${180 + Math.random() * 90}deg) rotateY(${90 + Math.random() * 90}deg)`, offset: .7 },
      { transform: `translate(0,0) ${face[v]}` }
    ], { duration: 950, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' });
  });
  return wait(1000).then(() => {
    const sum = d[0] + d[1];
    const r = document.createElement('div'); r.className = 'dice-result'; r.textContent = sum === 7 ? '7 – Räuber!' : sum; $('#stage').appendChild(r);
    return wait(900).then(() => { el.classList.add('hidden'); r.remove(); });
  });
}
function hexScreen(h) { const el = $(`#gHex [data-h="${h}"]`); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function chipScreen(p) { const el = $('#pc' + p); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }
function flyCard(h, p, r) {
  const a = hexScreen(h), b = p === A.me ? (() => { const c = $('#hand .r-' + r); if (!c) return chipScreen(p); const q = c.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; })() : chipScreen(p);
  if (!a || !b) return;
  const d = document.createElement('div'); d.className = 'fly r-' + r; d.innerHTML = I(r); document.body.appendChild(d);
  d.animate([{ transform: `translate(${a.x - 15}px,${a.y - 21}px) scale(.4)`, opacity: 0 }, { transform: `translate(${a.x - 15}px,${a.y - 50}px) scale(1.1)`, opacity: 1, offset: .25 }, { transform: `translate(${b.x - 15}px,${b.y - 21}px) scale(.7)`, opacity: .9 }], { duration: 850, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => d.remove();
}
function flyBetween(from, to, r) {
  const a = chipScreen(from), b = chipScreen(to); if (!a || !b) return;
  const d = document.createElement('div'); d.className = 'fly ' + (r ? 'r-' + r : ''); d.style.background = r ? '' : 'linear-gradient(160deg,#3a3352,#1f1a30)'; d.innerHTML = r ? I(r) : ''; document.body.appendChild(d);
  d.animate([{ transform: `translate(${a.x - 15}px,${a.y}px)` }, { transform: `translate(${b.x - 15}px,${b.y}px)` }], { duration: 700, easing: 'ease-in-out' }).onfinish = () => d.remove();
}
function stealReveal(r) {
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'flycard big'; document.body.appendChild(d);
    d.innerHTML = `<div class="fc-in"><div class="fc-f" style="background-image:url(${IMG.back})"></div><div class="fc-b" style="background-image:url(${IMG.cards[r]})"></div></div>`;
    const cx = innerWidth / 2 - 55, cy = innerHeight / 2 - 80, b = handSlot(r) || { x: innerWidth / 2, y: innerHeight - 60 };
    const inner = d.querySelector('.fc-in');
    d.animate([{ transform: `translate(${cx}px,${cy + 60}px) scale(.5)`, opacity: 0 }, { transform: `translate(${cx}px,${cy}px) scale(1)`, opacity: 1 }], { duration: 300, fill: 'forwards', easing: 'ease-out' });
    inner.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(180deg)' }], { duration: 500, delay: 300, fill: 'forwards', easing: 'ease-in-out' });
    setTimeout(() => { Snd.tone(990, .12, 'triangle', .08); }, 600);
    setTimeout(() => {
      d.animate([{ transform: `translate(${cx}px,${cy}px) scale(1)` }, { transform: `translate(${b.x - 55}px,${b.y - 80}px) scale(.45)`, opacity: .9 }], { duration: 550, fill: 'forwards', easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { d.remove(); A.stealHold = null; renderDock(); const s2 = handSlot(r); if (s2) { s2.el.classList.add('bump'); setTimeout(() => s2.el.classList.remove('bump'), 450); } res(); };
    }, 1250);
  });
}
function stealLose(r, thief) {
  return new Promise(res => {
    const a = handSlot(r) || { x: innerWidth / 2, y: innerHeight - 60 }, b = chipScreen(thief) || { x: innerWidth / 2, y: 40 };
    const d = document.createElement('div'); d.className = 'flycard'; d.style.backgroundImage = `url(${IMG.cards[r]})`; document.body.appendChild(d);
    d.animate([{ transform: `translate(${a.x - 33}px,${a.y - 48}px) scale(.8)` }, { transform: `translate(${a.x - 33}px,${a.y - 140}px) scale(1.2) rotate(-8deg)`, offset: .35 }, { transform: `translate(${b.x - 33}px,${b.y - 48}px) scale(.4) rotate(12deg)`, opacity: .6 }], { duration: 1100, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => { d.remove(); res(); };
  });
}
function glowHex(h) {
  const H = GEO.H[h]; const g = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
  g.setAttribute('points', ART.HEXPTS(.95)); g.setAttribute('transform', `translate(${H.x} ${H.y})`); g.setAttribute('fill', '#ffe27a'); g.setAttribute('class', 'hexglow');
  $('#gGlow').appendChild(g); setTimeout(() => g.remove(), 1700);
}
function confetti() {
  const cols = ['#f2b84b', '#d64545', '#3a6fd8', '#5fbf6a', '#fff'];
  for (let i = 0; i < 90; i++) {
    const d = document.createElement('div'); d.style.cssText = `position:fixed;z-index:70;left:${Math.random() * 100}vw;top:-12px;width:9px;height:14px;background:${cols[i % 5]};border-radius:2px;pointer-events:none`;
    document.body.appendChild(d);
    d.animate([{ transform: `translateY(0) rotate(0)` }, { transform: `translate(${(Math.random() - .5) * 200}px,${innerHeight + 40}px) rotate(${Math.random() * 1080}deg)` }], { duration: 2200 + Math.random() * 1800, delay: Math.random() * 600, easing: 'cubic-bezier(.3,.6,.6,1)' }).onfinish = () => d.remove();
  }
}

/* ---------- Aufbau-Animation ---------- */
let introAnims = [];
function runIntro() {
  A.introRunning = true; render();
  const stage = $('#stage');
  const sk = document.createElement('button'); sk.className = 'btn skip'; sk.dataset.act = 'skipIntro'; sk.textContent = 'Überspringen'; stage.appendChild(sk);
  introAnims = [];
  const sea = GEO.sea, land = GEO.land.slice().sort((a, b) => (GEO.H[b].d - GEO.H[a].d) || (Math.atan2(GEO.H[a].y, GEO.H[a].x) - Math.atan2(GEO.H[b].y, GEO.H[b].x)));
  const hexEl = i => $(`#gHex [data-h="${i}"] .hin`);
  $$('#gHex .hin, #gChip .cin, #gHarb .harb, #robber').forEach(el => { el.style.opacity = 0; });
  let t = 250;
  sea.forEach((i, k) => {
    const el = hexEl(i), H = GEO.H[i], ang = Math.atan2(H.y, H.x);
    introAnims.push(el.animate([{ transform: `translate(${Math.cos(ang) * 2}px,${Math.sin(ang) * 2}px) scale(.7)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 500, delay: t + k * 45, easing: 'cubic-bezier(.3,1.4,.5,1)', fill: 'both' }));
  });
  t += sea.length * 45 + 300;
  setTimeout(() => { if (A.introRunning) toast('Die Landfelder werden gemischt …'); }, t - 200);
  land.forEach((i, k) => {
    const el = hexEl(i), H = GEO.H[i], back = $(`#gHex [data-h="${i}"] .back`);
    const d = t + k * 170;
    introAnims.push(el.animate([
      { transform: `translate(${-H.x}px,${-H.y + .3}px) scale(.55) rotate(-10deg)`, opacity: 0 },
      { transform: `translate(${-H.x}px,${-H.y}px) scale(.6)`, opacity: 1, offset: .12 },
      { transform: 'translate(0,-.25px) scale(1.06)', offset: .6 },
      { transform: 'scaleX(0.02)', offset: .78 },
      { transform: 'none', opacity: 1 }
    ], { duration: 700, delay: d, easing: 'ease-out', fill: 'both' }));
    introAnims.push(back.animate([{ opacity: 1 }, { opacity: 1, offset: .78 }, { opacity: 0, offset: .781 }, { opacity: 0 }], { duration: 700, delay: d, fill: 'both' }));
    setTimeout(() => { if (A.introRunning) Snd.tick(); }, d + 420);
  });
  t += land.length * 170 + 600;
  $$('#gHarb .harb').forEach((el, k) => introAnims.push(el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: t + k * 60, fill: 'both' })));
  t += 300;
  const chips = $$('#gChip .chip');
  chips.forEach((el, k) => {
    const c = el.querySelector('.cin');
    introAnims.push(c.animate([{ transform: 'translate(-2px,-1.2px) rotate(-200deg) scale(.3)', opacity: 0 }, { transform: 'rotate(15deg) scale(1.15)', opacity: 1, offset: .75 }, { transform: 'none', opacity: 1 }], { duration: 520, delay: t + k * 75, easing: 'ease-out', fill: 'both' }));
    setTimeout(() => { if (A.introRunning) Snd.tone(900 + k * 25, .05, 'triangle', .04); }, t + k * 75 + 380);
  });
  t += chips.length * 75 + 500;
  const rob = $('#robber');
  if (rob) introAnims.push(rob.animate([{ opacity: 0, translate: '0 -2px' }, { opacity: 1, translate: '0 0' }], { duration: 450, delay: t, easing: 'cubic-bezier(.5,0,.7,1.6)', fill: 'both' }));
  t += 600;
  A.introTimer = setTimeout(finishIntro, t);
}
function skipIntro() { introAnims.forEach(a => { try { a.finish(); } catch (e) { } }); clearTimeout(A.introTimer); finishIntro(); }
function finishIntro() {
  if (!A.introRunning) return;
  A.introRunning = false;
  introAnims.forEach(a => { try { a.cancel(); } catch (e) { } }); introAnims = [];
  $$('#gHex .hin, #gChip .cin, #gHarb .harb, #robber').forEach(el => { el.style.opacity = ''; });
  $$('#gHex .back').forEach(el => { el.style.opacity = 0; });
  const sk = $('.skip'); if (sk) sk.remove();
  banner('Die Insel ist bereit!'); Snd.win();
  render(); afterChange();
}

/* ---------- Computer-Gegner ---------- */
function botRunner() {
  if (A.mode === 'local') return true;
  if (!A.game) return false;
  if (A.game.host === Net.uid) return true;
  // Ersatz: Wenn der Gastgeber lange nicht reagiert, übernimmt der erste menschliche Mitspieler
  const humans = A.S.players.filter(p => !p.bot && p.id !== A.game.host);
  return humans.length && humans[0].id === Net.uid && Date.now() - A.lastActive > 15000;
}
function scheduleBots() {
  clearTimeout(A.botTimer);
  const s = A.S; if (!s || s.phase === 'end' || A.introRunning || A.screen !== 'game') return;
  const a = G.actor(s); if (a === null || a === undefined) return;
  if (!s.players[a].bot) { // Extra-Bauphase: wer nicht reagiert, wird nach 30 s übersprungen (macht der Gastgeber)
    if (s.turn && s.turn.mode === 'sbp' && A.mode === 'online' && botRunner()) A.botTimer = setTimeout(() => { if (A.S === s) { try { setState(G.apply(s, a, { type: 'sbpDone' }, Date.now()), true); } catch (e) { } } }, Math.max(1000, (s.turn.deadline || 0) - Date.now() + 1500));
    return;
  }
  A.lastActive = Date.now();
  const delay = s.phase === 'setup' || s.phase === 'order' ? 900 : 650 + Math.random() * 500;
  const tick = () => {
    const s2 = A.S; if (s2 !== s) return;
    if (!botRunner()) { A.botTimer = setTimeout(tick, 2000); return; }
    let act = BOT.act(s2, a), ns = null;
    try { ns = G.apply(s2, a, act, Date.now()); }
    catch (e) { try { ns = G.apply(s2, a, s2.turn && s2.turn.rolled ? { type: 'endTurn' } : { type: 'roll' }, Date.now()); } catch (e2) { console.error('Bot hängt', e, e2); return; } }
    setState(ns, true);
  };
  A.botTimer = setTimeout(tick, delay);
}
setInterval(() => {
  const s = A.S; if (!s || A.screen !== 'game') return;
  if (s.opts.timer && s.deadline && s.phase === 'turn') {
    renderPrompt();
    if (Date.now() > s.deadline && canAct()) forceMove();
  }
}, 1000);
function forceMove() {
  const s = A.S, me = A.me;
  let a;
  if (s.turn.mode === 'main') a = s.turn.rolled ? { type: 'endTurn' } : { type: 'roll' };
  else if (s.turn.mode === 'roadBuilding') a = { type: 'endRoadBuilding' };
  else if (s.turn.mode === 'sbp') a = { type: 'sbpDone' };
  else a = BOT.act(s, me);
  toast('Zeit abgelaufen!', true); A.form = null; A.userModal = null; A.build = null; dispatch(a);
}
function localCover() {
  const s = A.S; if (A.mode !== 'local' || !s || s.phase === 'end' || A.introRunning) return;
  const humans = s.players.filter(p => !p.bot).length; if (humans < 2) return;
  const a = G.actor(s); if (a === null || s.players[a].bot) return;
  if (A.shownCover === a) return;
  A.coverFor = a; collectAll();
  const c = $('#cover');
  c.innerHTML = `<div><h1 style="font-size:44px;color:${pcolor(a)}">${esc(pname(a))}</h1><p class="home-sub">ist dran – gib das Gerät weiter.</p><button class="btn primary" data-act="uncover">Los geht's</button></div>`;
  c.classList.remove('hidden'); closeModal();
}

/* ---------- Kamera (Zoom & Verschieben) ---------- */
const BASE = { x: -5.9, y: -6.4, w: 11.8, h: 12.9 };
function applyCam() {
  const c = A.cam, w = BASE.w / c.k, h = BASE.h / c.k;
  const lim = (BASE.w - w) / 2 + 1, limy = (BASE.h - h) / 2 + 1;
  c.x = Math.max(-lim, Math.min(lim, c.x)); c.y = Math.max(-limy, Math.min(limy, c.y));
  const svg = $('#board'); if (svg) svg.setAttribute('viewBox', `${(BASE.x + (BASE.w - w) / 2 + c.x).toFixed(3)} ${(BASE.y + (BASE.h - h) / 2 + c.y).toFixed(3)} ${w.toFixed(3)} ${h.toFixed(3)}`);
}
function zoom(f) { A.cam.k = Math.max(1, Math.min(3.2, A.cam.k * f)); if (A.cam.k === 1) { A.cam.x = 0; A.cam.y = 0; } applyCam(); }
function initPanZoom() {
  const svg = $('#board'); const pts = new Map(); let downTarget = null, moved = false, start = null, pinch = null;
  const unit = () => { const r = svg.getBoundingClientRect(); return Math.max(BASE.w / A.cam.k / r.width, BASE.h / A.cam.k / r.height); };
  svg.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 1) { downTarget = e.target; moved = false; start = { x: e.clientX, y: e.clientY, cx: A.cam.x, cy: A.cam.y }; }
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: A.cam.k }; moved = true; }
  });
  svg.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); A.cam.k = Math.max(1, Math.min(3.2, pinch.k * d / pinch.d)); applyCam(); return; }
    if (pts.size === 1 && start) {
      const dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (!moved && Math.hypot(dx, dy) > 8 && A.cam.k > 1.01) { moved = true; try { svg.setPointerCapture(e.pointerId); } catch (er) { } }
      if (moved && A.cam.k > 1.01) { const u = unit(); A.cam.x = start.cx - dx * u; A.cam.y = start.cy - dy * u; applyCam(); }
    }
  });
  const up = e => {
    const wasSingle = pts.size === 1; pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (e.type === 'pointerup' && wasSingle && !moved && downTarget) boardClick(downTarget);
    if (!pts.size) { downTarget = null; start = null; }
  };
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);
  svg.addEventListener('wheel', e => { e.preventDefault(); zoom(e.deltaY < 0 ? 1.12 : 0.89); }, { passive: false });
  svg.addEventListener('dblclick', () => { A.cam = { k: 1, x: 0, y: 0 }; applyCam(); });
}

/* ---------- Schnee ---------- */
let snowRAF = null;
function snow(on) {
  const cv = $('#snow'); cancelAnimationFrame(snowRAF);
  if (!on || matchMedia('(prefers-reduced-motion: reduce)').matches) { cv.classList.add('hidden'); return; }
  cv.classList.remove('hidden');
  const ctx = cv.getContext('2d'); let flakes = [];
  const resize = () => { cv.width = innerWidth; cv.height = innerHeight; flakes = Array.from({ length: Math.round(innerWidth / 12) }, () => ({ x: Math.random() * cv.width, y: Math.random() * cv.height, r: 1 + Math.random() * 2.5, s: .4 + Math.random() * 1, w: Math.random() * 6 })); };
  resize(); addEventListener('resize', resize);
  const step = () => { ctx.clearRect(0, 0, cv.width, cv.height); ctx.fillStyle = 'rgba(255,255,255,.8)'; flakes.forEach(f => { f.y += f.s; f.w += .01; f.x += Math.sin(f.w) * .4; if (f.y > cv.height) { f.y = -5; f.x = Math.random() * cv.width; } ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); }); snowRAF = requestAnimationFrame(step); };
  step();
}

/* ---------- Start ---------- */
function watchHome() {
  if (A.homeUnsub) A.homeUnsub.forEach(u => u());
  A.homeUnsub = [Net.watchOpen(list => { A.openGames = list; renderOnlineBox(); })];
}
/* ---------- Partie-Rückblick ---------- */
function awards(s) {
  const P = s.players.map((_, i) => i), st = s.stats, out = [];
  const best = (f, min) => { let b = -1, bv = min; P.forEach(i => { const v = f(i); if (v > bv) { bv = v; b = i; } }); return b < 0 ? null : { p: b, v: bv }; };
  const add = (t, x, d) => { if (x) out.push({ t, p: x.p, d: d(x.v) }); };
  if (s.fleet) add('Weltenbummler', best(i => s.players[i].isl || 0, 2), v => `${v} Inseln besiedelt`);
  else add('Strassenkönig', best(i => s.players[i].roadLen, 2), v => `längste Strasse: ${v}`);
  add('Ritterheld', best(i => s.players[i].knights, 0), v => `${v} Ritter ausgespielt`);
  add('Glückspilz', best(i => st.got[i], 0), v => `${v} Rohstoffe erhalten`);
  if (st.gotRes) add('Schafbaron', best(i => st.gotRes[i].wool, 2), v => `${v}× Wolle`);
  add('Räuberhauptmann', best(i => st.stole[i], 0), v => `${v}× geraubt`);
  add('Pechvogel', best(i => st.lost[i], 0), v => `${v}× beraubt`);
  add('Baumeister', best(i => st.builds[i], 0), v => `${v} Bauwerke`);
  return out;
}
function awardsHTML(s) {
  const a = awards(s); if (!a.length) return '';
  return `<h3 style="color:var(--gold2);font-size:18px">Auszeichnungen</h3><div class="awards">${a.map(x => `<div class="award"><b>${x.t}</b><span>${pTag(x.p)}</span><small>${esc(x.d)}</small></div>`).join('')}</div>`;
}
function turningPoints(s) {
  const out = []; let lead = null;
  (s.stats.vpHist || []).forEach((r, k) => { const mx = Math.max(...r); const ls = r.map((v, i) => v === mx ? i : -1).filter(i => i >= 0); if (ls.length === 1 && ls[0] !== lead && mx > 2) { if (lead !== null) out.push({ round: k, p: ls[0] }); lead = ls[0]; } });
  return out;
}
function replayState(i) {
  const s = A.S, R = Object.assign({}, s, { bld: {}, roads: {}, fleet: s.fleet ? [] : undefined, board: Object.assign({}, s.board) });
  const des = GEO.land.find(h => s.board.terrain[h] === 'desert'); R.board.robber = des === undefined ? -1 : des; if (s.fleet) { const RT = s.board.route || GEO.route; R.board.pirate = RT.length ? RT[0] : -1; }
  for (let k = 0; k < i; k++) {
    const [t, p, c, v] = s.chron[k];
    if (c === 's') R.bld[v] = { p, city: false }; else if (c === 'c') R.bld[v] = { p, city: true }; else if (c === 'r') R.roads[v] = p; else if (c === 'R') R.board.robber = v; else if (c === 'P') R.board.pirate = v;
    else if (R.fleet && (c === 'b' || c === 'm')) { const [id, h] = String(v).split(':').map(Number); const b = R.fleet.find(x => x.id === id); if (b) b.h = h; else R.fleet.push({ id, p, h }); }
    else if (R.fleet && c === 'u') R.fleet = R.fleet.filter(x => x.id !== +v);
  }
  return R;
}
function replayText(e) {
  const [t, p, c, v] = e, n = p >= 0 ? pTag(p) : '';
  return ({ d: `${n} würfelt <b>${v}</b>`, s: `${n} baut eine Siedlung`, c: `${n} baut eine Stadt`, r: `${n} baut eine Strasse`, R: `${n} versetzt den Räuber`, b: `${n} baut ein Expeditionsschiff`, m: `${n} segelt mit einem Schiff`, u: `${n} geht mit dem Schiff an Land`, P: `🏴‍☠️ Die Piraten segeln weiter`, X: `${n} erhält den Entdecker-Bonus`, e: `Ereignis: <b>${esc((G.EVENTS[v] || {}).t || '')}</b>`, A: `${n} erhält die Grösste Rittermacht`, L: `${n} erhält die Längste Handelsstrasse`, W: `🏆 ${n} gewinnt!` })[c] || '';
}
function startReplay() {
  const s = A.S; if (!s || !s.chron || !s.chron.length) { toast('Für diese Partie gibt es keinen Rückblick.', true); return; }
  A.userModal = null; A.replay = { i: 0, n: s.chron.length, play: true, speed: 1, timer: null, tp: turningPoints(s), shownTp: -1 };
  closeModal(); document.body.classList.add('replaying');
  const o = document.createElement('div'); o.id = 'replay'; o.className = 'replay';
  o.innerHTML = `<div class="rp-top"><div class="rp-title">Rückblick</div><div class="rp-cap" id="rpCap"></div><button class="tbtn" data-act="rpClose" aria-label="Rückblick beenden">✕</button></div>
    <div class="rp-bot"><svg class="rp-chart" id="rpChart" viewBox="0 0 320 90" preserveAspectRatio="none" aria-label="Punkteverlauf"></svg>
    <div class="rp-ctl"><button class="tbtn" data-act="rpPrev" aria-label="Zurück">⏮</button><button class="tbtn rp-play" data-act="rpPlay" id="rpPlay" aria-label="Abspielen oder Pause">❚❚</button><button class="tbtn" data-act="rpNext" aria-label="Weiter">⏭</button>
    <input type="range" id="rpRange" min="0" max="${A.replay.n}" value="0" aria-label="Zeitleiste"><button class="btn small" data-act="rpSpeed" id="rpSpeed">1×</button></div></div>
    <div class="rp-end hidden" id="rpEnd"></div>`;
  document.body.appendChild(o);
  $('#rpRange').addEventListener('input', e => { A.replay.play = false; A.replay.i = +e.target.value; renderReplay(); scheduleReplay(); });
  renderReplay(); scheduleReplay();
}
function replayJump(d) {
  const R = A.replay, C = A.S.chron; let i = R.i + d;
  while (i > 0 && i < R.n && C[i - 1][2] !== 'd') i += d; // bis zum nächsten Würfelwurf
  R.i = Math.max(0, Math.min(R.n, i)); renderReplay(); scheduleReplay();
}
function renderReplay() {
  const R = A.replay, s = A.S; if (!R || !$('#replay')) return;
  const real = A.S, last = s.chron[R.i - 1];
  const drop = new Set(); if (last && (last[2] === 's' || last[2] === 'c')) drop.add('v' + last[3]); if (last && last[2] === 'r') drop.add('e' + last[3]);
  A.S = replayState(R.i); try { renderPieces(drop); } finally { A.S = real; }
  const t = last ? last[0] : 0, rounds = Math.max(1, Math.ceil((s.turnNo + 1) / s.players.length));
  $('#rpCap').innerHTML = `<span class="rp-turn">Zug ${t + 1}</span> ${last ? replayText(last) : 'Die Insel ist noch unbebaut …'}`;
  $('#rpRange').value = R.i; $('#rpPlay').textContent = R.play ? '❚❚' : '▶'; $('#rpSpeed').textContent = R.speed + '×';
  const hist = s.stats.vpHist || [], mx = Math.max(s.opts.vp, ...hist.flat(), 1), W = 320, H = 90;
  const xr = k => 6 + k * ((W - 12) / Math.max(1, hist.length - 1));
  const cur = Math.min(hist.length - 1, Math.floor(t / s.players.length) + 1);
  $('#rpChart').innerHTML = s.players.map((p, i) => `<polyline points="${hist.slice(0, cur + 1).map((r, k) => `${xr(k).toFixed(1)},${(H - 6 - r[i] / mx * (H - 14)).toFixed(1)}`).join(' ')}" fill="none" stroke="${pcolor(i)}" stroke-width="2.5" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`).join('') + `<line x1="${xr(Math.max(0, cur)).toFixed(1)}" x2="${xr(Math.max(0, cur)).toFixed(1)}" y1="2" y2="${H - 2}" stroke="#ffe6a0" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>`;
  const tp = R.tp.filter(x => x.round <= cur).pop();
  if (tp && R.tp.indexOf(tp) > R.shownTp && R.play) { R.shownTp = R.tp.indexOf(tp); toast(`Wendepunkt in Runde ${tp.round}: ${pTag(tp.p)} übernimmt die Führung!`); }
  const end = $('#rpEnd');
  if (R.i >= R.n) { end.classList.remove('hidden'); end.innerHTML = `<h2>🏆 ${esc(pname(s.winner))} gewinnt!</h2>${awardsHTML(s)}<div class="foot"><button class="btn ghost" data-act="saveImg">Als Bild speichern</button><button class="btn primary" data-act="rpClose">Schliessen</button></div>`; }
  else end.classList.add('hidden');
}
function scheduleReplay() {
  const R = A.replay; if (!R) return; clearTimeout(R.timer);
  if (!R.play || R.i >= R.n) { if (R.i >= R.n) { R.play = false; renderReplay(); } return; }
  const nx = A.S.chron[R.i], dly = (nx && nx[2] === 'd' ? 650 : nx && nx[2] === 'e' ? 1100 : 380) / R.speed;
  R.timer = setTimeout(() => { if (!A.replay) return; R.i++; if (A.S.chron[R.i - 1] && /[scr]/.test(A.S.chron[R.i - 1][2])) { try { Snd.build(); } catch (e) { } } renderReplay(); scheduleReplay(); }, dly);
}
function stopReplay() {
  if (!A.replay) return; clearTimeout(A.replay.timer); A.replay = null;
  const o = $('#replay'); if (o) o.remove(); document.body.classList.remove('replaying');
  A.modalKey = null; renderPieces(); renderModal();
}
function saveSummaryImage() {
  const s = A.S; if (!s) return;
  const c = document.createElement('canvas'), W = 1080, Hh = 1350; c.width = W; c.height = Hh; const x = c.getContext('2d');
  const g = x.createLinearGradient(0, 0, 0, Hh); g.addColorStop(0, '#3e2616'); g.addColorStop(1, '#1d120a'); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
  x.strokeStyle = '#b8873b'; x.lineWidth = 6; x.strokeRect(24, 24, W - 48, Hh - 48);
  x.textAlign = 'center'; x.fillStyle = '#ffd98a'; x.font = '900 84px Cinzel, Georgia, serif'; x.fillText('INSELREICH', W / 2, 140);
  x.fillStyle = '#f3d58e'; x.font = '700 38px Georgia, serif'; x.fillText(`${pname(s.winner)} gewinnt!`, W / 2, 210);
  x.fillStyle = '#d9c39a'; x.font = '28px sans-serif'; x.fillText(`${new Date(s.stats.end || Date.now()).toLocaleDateString('de-CH')} · ${s.turnNo} Züge · ${s.layout === 'big' ? 'Grosse Insel' : 'Normale Insel'}`, W / 2, 256);
  const rank = s.players.map((p, i) => i).sort((a, b) => G.vpOf(s, b, true) - G.vpOf(s, a, true));
  x.textAlign = 'left'; rank.forEach((i, k) => { const y = 330 + k * 54; x.fillStyle = pcolor(i); x.beginPath(); x.arc(120, y - 12, 16, 0, 7); x.fill(); x.fillStyle = '#f6ecd9'; x.font = '700 34px sans-serif'; x.fillText(`${k + 1}. ${pname(i)}`, 150, y); x.textAlign = 'right'; x.fillText(`${G.vpOf(s, i, true)} Punkte`, W - 110, y); x.textAlign = 'left'; });
  const top = 330 + rank.length * 54 + 30, ch = 330, hist = s.stats.vpHist || [], mx = Math.max(s.opts.vp, ...hist.flat(), 1);
  x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(90, top, W - 180, ch);
  s.players.forEach((p, i) => { x.strokeStyle = pcolor(i); x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); hist.forEach((r, k) => { const px = 110 + k * ((W - 220) / Math.max(1, hist.length - 1)), py = top + ch - 20 - r[i] / mx * (ch - 40); k ? x.lineTo(px, py) : x.moveTo(px, py); }); x.stroke(); });
  let y = top + ch + 70; x.fillStyle = '#ffd98a'; x.font = '700 36px Georgia, serif'; x.fillText('Auszeichnungen', 90, y); y += 20;
  awards(s).slice(0, 6).forEach(a => { y += 50; x.fillStyle = '#f3d58e'; x.font = '700 30px sans-serif'; x.fillText(a.t, 90, y); x.fillStyle = pcolor(a.p); x.fillText(pname(a.p), 430, y); x.fillStyle = '#d9c39a'; x.font = '26px sans-serif'; x.fillText(a.d, 700, y); });
  c.toBlob(async b => {
    if (!b) { toast('Bild konnte nicht erstellt werden.', true); return; }
    let dl = null;
    try { if (window.claude && typeof window.claude.use === 'function') dl = await window.claude.use('downloads'); } catch (e) { }
    if (dl) {
      try { await dl.save({ filename: 'inselreich-rueckblick.png', data: b }); toast('Bild gespeichert.'); }
      catch (e) { if (!e || e.code !== 'declined') toast('Speichern ist hier nicht möglich – mach am besten einen Screenshot.', true); }
      return;
    }
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'inselreich-rueckblick.png'; document.body.appendChild(a); a.click(); a.remove(); toast('Bild wird gespeichert … (falls nichts passiert: Screenshot machen)'); } catch (e) { toast('Speichern ist hier nicht möglich – mach am besten einen Screenshot.', true); }
  }, 'image/png');
}

/* ---------- Ereigniskarten ---------- */
function evIcon(id, cls) {
  const src = window.EVENT_IMG && EVENT_IMG[id];
  return src ? `<img src="${src}" alt="" class="${cls}">` : `<span class="${cls} evfall">${I('cards')}</span>`;
}
function showEventCard(id, gains, manual) {
  const E = G.EVENTS[id]; if (!E) return Promise.resolve();
  const old = $('#evcard'); if (old) old.remove();
  const g = gains && Object.keys(gains).length ? `<p class="evgain">${Object.keys(gains).map(p => `${pTag(+p)} +${RES.filter(r => gains[p][r]).map(r => resIcon(r)).join('')}`).join(' · ')}</p>` : '';
  const o = document.createElement('div'); o.id = 'evcard'; o.className = 'evover';
  o.innerHTML = `<div class="evflip"><div class="evcard"><div class="evkick">${manual ? 'Aktuelles Ereignis' : 'Neue Runde – Ereignis!'}</div>${evIcon(id, 'evimg')}<h3>${esc(E.t)}</h3><p>${esc(E.d)}</p>${g}<p class="evnote">Gilt bis zum Ende dieser Runde.</p><button class="btn primary" data-act="evClose">Verstanden</button></div></div>`;
  document.body.appendChild(o);
  if (!manual) { try { Snd.card(); } catch (e) { } }
  return new Promise(res => { const done = () => { if (o.isConnected) o.remove(); res(); }; o.addEventListener('click', e => { if (e.target === o || (e.target.closest && e.target.closest('[data-act=evClose]'))) done(); }); setTimeout(done, manual ? 20000 : 7000); });
}

/* ---------- Intro-Trailer ---------- */
function isXmasTime() { const d = new Date(), m = d.getMonth(), t = d.getDate(); return (m === 11 && t <= 26) || store.get('xmasSkin', false); }
function playIntro() {
  if (!window.Trailer) return;
  Trailer.play({ xmas: isXmasTime(), onStart: () => { try { Music.start(); } catch (e) { } } });
}

/* ---------- Als App installieren (nur auf der Webseite, nicht in der heruntergeladenen Datei) ---------- */
let installEvt = null;
const isApp = () => ['fullscreen', 'standalone', 'minimal-ui'].some(m => matchMedia(`(display-mode: ${m})`).matches && !document.fullscreenElement) || navigator.standalone === true;
const canInstall = () => webHosted() && !isApp();
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; });
addEventListener('appinstalled', () => { installEvt = null; toast('Inselreich ist installiert.'); });
if (webHosted() && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
async function installApp() {
  if (installEvt) { const ev = installEvt; installEvt = null; ev.prompt(); try { await ev.userChoice; } catch (e) { } A.modalKey = null; renderModal(); return; }
  A.userModal = 'install'; renderModal();
}
function installHTML() {
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const steps = ios ? ['Öffne diese Seite in <b>Safari</b>.', 'Tippe auf das <b>Teilen-Symbol</b> (Quadrat mit Pfeil nach oben).', 'Wähle <b>„Zum Home-Bildschirm“</b> und dann <b>„Hinzufügen“</b>.']
    : /Android/.test(ua) ? ['Öffne diese Seite in <b>Chrome</b>.', 'Tippe oben rechts auf das <b>Menü ⋮</b>.', 'Wähle <b>„Zum Startbildschirm hinzufügen“</b> oder <b>„App installieren“</b>.']
      : ['Öffne diese Seite in <b>Chrome</b> oder <b>Edge</b>.', 'Klicke rechts in der Adresszeile auf das <b>Installieren-Symbol</b>.', 'Bestätige mit <b>„Installieren“</b>.'];
  return `<h2>Als App installieren</h2><ol class="inst">${steps.map(x => `<li>${x}</li>`).join('')}</ol><p class="note">Danach startest du Inselreich über das Symbol auf deinem Startbildschirm. Gegen Computer geht das auch ohne Internet.</p><div class="foot"><button class="btn primary" data-act="close">Verstanden</button></div>`;
}

/* ---------- Neue Version verfügbar ---------- */
function checkUpdate() {
  if (!webHosted() || !window.fetch) return;
  fetch(location.origin + location.pathname.replace(/[^/]*$/, '') + 'version.json?t=' + Date.now(), { cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).then(j => {
      if (!j || !j.v || j.v === APP_VERSION || $('#updBar')) return;
      const d = document.createElement('div'); d.id = 'updBar'; d.className = 'updbar';
      d.innerHTML = '<span>Neue Version von Inselreich verfügbar</span><button class="btn small primary" data-act="reload">Neu laden</button><button class="tbtn" data-act="closeUpd" aria-label="Schliessen">✕</button>';
      document.body.appendChild(d);
    }).catch(() => { });
}
setInterval(checkUpdate, 10 * 60 * 1000);
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#updBar [data-act]'); if (!b) return; if (b.dataset.act === 'reload') location.reload(); else $('#updBar').remove(); });

function boot() {
  setTimeout(checkUpdate, 4000);
  document.body.insertAdjacentHTML('afterbegin', ART.sprite());
  if (window.IMG) {
    const st = document.createElement('style');
    st.textContent = RES.map(r => `.r-${r}{background:#333 url(${IMG.cards[r]}) center/cover no-repeat!important}`).join('') +
      `.rcard svg{display:none}.fly svg{display:none}.rcard{border:2px solid #e9d7ae}.rcard .lb{background:linear-gradient(0deg,rgba(0,0,0,.65),transparent);border-radius:0 0 7px 7px;padding:6px 0 2px;bottom:0}` +
      `.dcard{background:#2a3f78 url(${IMG.back}) center/cover no-repeat;border-color:#d8c9a8}.dcard.vpc{background:#efe2c4 url(${IMG.vpcard}) center/cover no-repeat}` +
      `.dcard svg{filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}.dcard .lb{background:rgba(0,0,0,.55);padding:2px 0;bottom:0;border-radius:0 0 7px 7px}` +
      (window.IMG2 ? `body{background-image:radial-gradient(120% 90% at 50% 35%,rgba(255,190,110,.16),rgba(0,0,0,.55) 75%),url(${IMG2.table})!important;background-size:auto,640px auto!important;background-repeat:no-repeat,repeat!important}` : '');
    document.head.appendChild(st);
  }
  Net.onStatus = (k, msg) => { if (msg) toast(esc(msg), k === 'err' || k === 'lost'); };
  renderHome();
  if (!store.get('introSeen', false) && !/^#spiel-/i.test(location.hash || '') && window.Trailer) playIntro();
  Net.init().then(ok => {
    renderOnlineBox();
    if (ok) {
      watchHome();
      const m = /^#spiel-([A-Z0-9]{4})$/i.exec(location.hash || '');
      if (m) { if (A.name) openGame(m[1]); else modal(joinPromptHTML(m[1].toUpperCase())); }
    }
  });
  addEventListener('keydown', e => {
    if (A.screen !== 'game' || e.target.tagName === 'INPUT') return;
    if (e.key === 'Escape') { if (A.sel) { A.sel = null; renderHighlights(); renderConfirm(); } else if (A.build) { A.build = null; render(); } else if (A.userModal) { A.userModal = null; renderModal(); } }
    if (e.key === 'Enter' && A.sel) confirmSel();
    if (e.key === ' ' && canAct() && A.S.phase === 'turn' && A.S.turn.mode === 'main') { e.preventDefault(); dispatch(A.S.turn.rolled ? { type: 'endTurn' } : { type: 'roll' }); }
  });
  window.__A = A; window.__T = { setState: ns => setState(ns, false) }; // für Tests
}
boot();
}


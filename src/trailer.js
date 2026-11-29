
/* Inselreich – Intro-Trailer (ca. 27 s). Bilder: window.TRAILER_IMG (nightsea, island, village), sonst gemalte Platzhalter.
   Trailer.play({ onStart, xmas }) → Promise, wird beim Ende oder Überspringen erfüllt. */
(function (root) {
  'use strict';
  const reduce = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const h = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };

  const SHIP = (xmas) => `<svg viewBox="0 0 240 200" class="tr-shipsvg" aria-hidden="true">
    <defs><radialGradient id="trLan" r=".5"><stop offset="0" stop-color="#ffe7a0"/><stop offset=".35" stop-color="rgba(255,190,90,.55)"/><stop offset="1" stop-color="rgba(255,170,70,0)"/></radialGradient></defs>
    <circle cx="178" cy="112" r="46" fill="url(#trLan)" class="tr-glow"/>
    <path d="M118 18 L118 140 M70 40 L70 140 M160 52 L160 140" stroke="#120c08" stroke-width="5"/>
    <path d="M120 22 Q160 50 120 120 Z" fill="#1a130d"/><path d="M116 24 Q74 60 116 118 Z" fill="#22180f"/>
    <path d="M72 44 Q100 70 72 120 Z" fill="#1a130d"/><path d="M162 56 Q188 80 162 122 Z" fill="#1d150e"/>
    <path d="M10 138 L230 138 L208 176 Q120 186 34 176 Z" fill="#140e09"/>
    <path d="M24 150 L214 150" stroke="#2c1f14" stroke-width="3"/>
    ${[52, 78, 104, 130, 156].map(x => `<rect x="${x}" y="156" width="9" height="7" rx="2" fill="#ffcf7a" class="tr-win"/>`).join('')}
    <path d="M118 18 L136 24 L118 30 Z" fill="${xmas ? '#c0392b' : '#7a2a1c'}"/>
    <circle cx="178" cy="112" r="6" fill="#fff1c2"/><path d="M174 104 h8 v-6 h-8 z" fill="#140e09"/>
    ${xmas ? [30, 60, 90, 120, 150, 180, 210].map((x, i) => `<circle cx="${x}" cy="${140 - Math.abs(120 - x) * 0.06}" r="3" fill="${['#ff5a4f', '#ffd65a', '#5ad1ff', '#7dff8a'][i % 4]}" class="tr-xl" style="animation-delay:${i * .2}s"/>`).join('') : ''}
  </svg>`;

  function fallbackBG(kind) {
    if (kind === 'nightsea') return 'linear-gradient(180deg,#050a1a 0%,#0d1b3a 45%,#1d3557 52%,#0a1630 100%)';
    if (kind === 'island') return 'radial-gradient(40% 22% at 50% 58%,#5f8f3a 0%,#3d6b2a 60%,transparent 62%),linear-gradient(180deg,#f2b880 0%,#b9c9d6 45%,#3b6e8f 55%,#1f4a66 100%)';
    return 'radial-gradient(60% 40% at 50% 55%,#8fb35a,#5f8f3a 60%,#3b6e2a)';
  }

  const Trailer = {
    playing: false,
    play(opts) {
      opts = opts || {};
      if (this.playing) return Promise.resolve();
      this.playing = true;
      const IMG = root.TRAILER_IMG || {}, G2 = root.IMG2 || {}, G1 = root.IMG || {};
      const xmas = !!opts.xmas;
      const ov = h('div', 'trailer' + (xmas ? ' xmas' : '') + (reduce() ? ' calm' : ''));
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', 'Intro');
      const stage = h('div', 'tr-stage');
      const layer = (kind, extra) => { const d = h('div', 'tr-layer ' + (extra || '')); d.style.background = IMG[kind] ? `#0a1020 url(${IMG[kind]}) center/cover no-repeat` : fallbackBG(kind); stage.appendChild(d); return d; };
      const L1 = layer('nightsea', 'on'), dawn = h('div', 'tr-dawn'); stage.appendChild(dawn);
      const shoot = h('div', 'tr-shoot'); stage.appendChild(shoot);
      const ship = h('div', 'tr-ship', SHIP(xmas)); stage.appendChild(ship);
      const L2 = layer('island'); const fogs = [0, 1, 2, 3].map(i => { const f = h('div', 'tr-fog f' + i); stage.appendChild(f); return f; });
      const L3 = layer('village', 'tr-v'); const smoke = [[66, 25], [77, 31], [58.5, 34]].map(([x, y], i) => { const s = h('div', 'tr-smoke'); s.style.left = x + '%'; s.style.top = y + '%'; s.style.animationDelay = (i * .7) + 's'; stage.appendChild(s); return s; });
      const birds = h('div', 'tr-birds', '<svg viewBox="0 0 120 40"><path d="M4 20 q8 -10 16 0 q8 -10 16 0 M50 10 q6 -8 12 0 q6 -8 12 0 M84 26 q7 -9 14 0 q7 -9 14 0" fill="none" stroke="#2a1d12" stroke-width="2.5" stroke-linecap="round"/></svg>'); stage.appendChild(birds);
      // Spieltisch-Szene
      const table = h('div', 'tr-table'); if (G2.table) table.style.backgroundImage = `radial-gradient(90% 70% at 50% 45%,rgba(255,190,110,.18),rgba(0,0,0,.6) 80%),url(${G2.table})`;
      const isle = h('div', 'tr-isle'); if (G2.hero) isle.style.backgroundImage = `url(${G2.hero})`; table.appendChild(isle);
      const pieces = [['house_red', 42, 40], ['house_blue', 56, 46], ['city_orange', 47, 55], ['house_white', 60, 36], ['road_red', 50, 43]].filter(p => G2[p[0]]).map(([k, x, y], i) => {
        const im = h('img', 'tr-piece'); im.src = G2[k]; im.alt = ''; im.style.left = x + '%'; im.style.top = y + '%'; if (/road/.test(k)) im.classList.add('road'); table.appendChild(im); return im; });
      const pip = n => ({ 1: [5], 2: [1, 9], 3: [1, 5, 9], 4: [1, 3, 7, 9], 5: [1, 3, 5, 7, 9], 6: [1, 3, 4, 6, 7, 9] })[n].map(k => `<span class="tr-pip" style="grid-area:${Math.ceil(k / 3)}/${(k - 1) % 3 + 1}"></span>`).join('');
      const dice = [5, 6].map((n, i) => { const d = h('div', 'tr-die d' + i, pip(n)); table.appendChild(d); return d; });
      const cards = ['wood', 'brick', 'wool', 'grain', 'ore'].map((r, i) => { const c = h('div', 'tr-card'); const cimg = (G1.cards && G1.cards[r]) || G1[r]; if (cimg) c.style.backgroundImage = `url(${cimg})`; c.style.setProperty('--i', i - 2); table.appendChild(c); return c; });
      stage.appendChild(table);
      ov.appendChild(stage);
      const vign = h('div', 'tr-vign'); ov.appendChild(vign);
      const snow = xmas ? h('canvas', 'tr-snow') : null; if (snow) ov.appendChild(snow);
      const cap = h('div', 'tr-cap'); ov.appendChild(cap);
      const title = h('div', 'tr-title', `<div class="tr-logo">INSELREICH</div><div class="tr-sub">Besiedle. Handle. Baue dein Reich.</div>${xmas ? '<div class="tr-xmas">Frohe Weihnachten!</div>' : ''}<button class="tr-go" type="button">Los geht's</button>`);
      ov.appendChild(title);
      const skip = h('button', 'tr-skip', 'Überspringen ⏭'); skip.type = 'button'; ov.appendChild(skip);
      const gate = h('div', 'tr-gate', `<div class="tr-gate-in"><div class="tr-logo small">INSELREICH</div><button class="tr-start" type="button">▶ Abenteuer beginnen</button><p>Mit Ton am schönsten</p></div>`);
      ov.appendChild(gate);
      document.body.appendChild(ov);

      const timers = []; let raf = 0, done = false, resolveP;
      const at = (t, fn) => timers.push(setTimeout(fn, t * 1000));
      const anim = (el, kf, dur, o) => el.animate(kf, Object.assign({ duration: dur * 1000, fill: 'forwards', easing: 'ease-in-out' }, o || {}));
      const say = (txt, dur) => { cap.textContent = txt; cap.classList.remove('show'); void cap.offsetWidth; cap.classList.add('show'); timers.push(setTimeout(() => cap.classList.remove('show'), (dur || 4) * 1000)); };
      const fadeIn = (el, d) => { el.classList.add('on'); anim(el, [{ opacity: 0 }, { opacity: 1 }], d || 1.4); };

      function finish() {
        if (done) return; done = true;
        timers.forEach(clearTimeout); cancelAnimationFrame(raf);
        try { localStorage.setItem('ir_introSeen', '1'); } catch (e) { }
        ov.classList.add('out');
        setTimeout(() => { ov.remove(); Trailer.playing = false; removeEventListener('keydown', onKey); resolveP(); }, 600);
      }
      const onKey = e => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); if (!gate.isConnected || gate.classList.contains('gone')) finish(); else start(); } };
      addEventListener('keydown', onKey);
      skip.onclick = finish; title.querySelector('.tr-go').onclick = finish;

      function snowLoop() {
        const c = snow, ctx = c.getContext('2d'); const fl = [];
        const fit = () => { c.width = innerWidth; c.height = innerHeight; }; fit();
        for (let i = 0; i < 90; i++) fl.push({ x: Math.random() * c.width, y: Math.random() * c.height, r: 1 + Math.random() * 2.6, s: .4 + Math.random() * 1.1, w: Math.random() * 6 });
        const step = () => { if (done) return; if (c.width !== innerWidth) fit(); ctx.clearRect(0, 0, c.width, c.height); ctx.fillStyle = 'rgba(255,255,255,.85)';
          fl.forEach(f => { f.y += f.s; f.w += .012; f.x += Math.sin(f.w) * .5; if (f.y > c.height) { f.y = -4; f.x = Math.random() * c.width; } ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 7); ctx.fill(); });
          raf = requestAnimationFrame(step); };
        step();
      }

      function start() {
        if (gate.classList.contains('gone')) return;
        gate.classList.add('gone'); setTimeout(() => gate.remove(), 700);
        try { opts.onStart && opts.onStart(); } catch (e) { }
        if (snow) snowLoop();
        const calm = reduce();
        // 1) Nachtmeer
        anim(L1, [{ transform: 'scale(1.1) translateY(1.5%)' }, { transform: 'scale(1) translateY(0)' }], 11, { easing: 'ease-out' });
        at(.6, () => say('Eine stille Nacht auf dem weiten Meer …', 4));
        if (!calm) at(2.4, () => anim(shoot, [{ opacity: 0, transform: 'translate(0,0) rotate(-18deg)' }, { opacity: 1, offset: .2 }, { opacity: 0, transform: 'translate(-38vh,14vh) rotate(-18deg)' }], 1.1, { easing: 'ease-out' }));
        // 2) Schiff & Morgendämmerung
        at(3.6, () => { ship.classList.add('on'); anim(ship, calm ? [{ opacity: 0 }, { opacity: 1 }] : [{ transform: 'translateX(-34vh)', opacity: 0 }, { opacity: 1, offset: .15 }, { transform: 'translateX(26vh)', opacity: 1 }], calm ? 1 : 7.6, { easing: 'linear' }); });
        at(4.8, () => say('Ein Schiff voller Siedler sucht neues Land.', 4.2));
        at(5.5, () => anim(dawn, [{ opacity: 0 }, { opacity: 1 }], 5));
        // 3) Insel im Nebel
        at(10.2, () => { fadeIn(L2, 1.6); anim(ship, [{ opacity: 1 }, { opacity: 0 }], 1.2); anim(L2, [{ transform: 'scale(1.18)' }, { transform: 'scale(1.02)' }], 6.5, { easing: 'ease-out' }); fogs.forEach((f, i) => { f.classList.add('on'); anim(f, [{ opacity: .95, transform: 'translateX(0) scale(1)' }, { opacity: 0, transform: `translateX(${i % 2 ? 40 : -40}%) scale(1.3)` }], 4.5 + i * .4, { delay: 900 }); }); });
        at(11, () => say('Im Morgengrauen taucht eine Insel auf.', 4.2));
        // 4) Dorf entsteht
        at(16, () => { fadeIn(L3, 1.4); anim(L3, [{ transform: 'scale(1.0)' }, { transform: 'scale(1.09) translateX(-1.5%)' }], 6, { easing: 'linear' }); smoke.forEach(s => s.classList.add('on')); if (!calm) { birds.classList.add('on'); anim(birds, [{ transform: 'translateX(-30vh)' }, { transform: 'translateX(40vh)' }], 6, { easing: 'linear' }); } });
        at(16.6, () => say('Felder, Häuser, Strassen – ein neues Zuhause entsteht.', 4.4));
        // 5) Spieltisch: Insel, Figuren, Würfel, Karten
        at(21.4, () => {
          fadeIn(table, 1); anim(isle, [{ transform: 'translate(-50%,-50%) scale(.6) rotate(-6deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1 }], 1.4, { easing: 'cubic-bezier(.2,1.3,.4,1)' });
          pieces.forEach((p, i) => anim(p, [{ transform: 'translate(-50%,-260%) scale(1.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 1 }], .55, { delay: 900 + i * 260, easing: 'cubic-bezier(.3,1.6,.5,1)' }));
          dice.forEach((d, i) => anim(d, [{ transform: 'translate(-60vh,10vh) rotate(-540deg)', opacity: 0 }, { opacity: 1, offset: .2 }, { transform: 'translate(0,0) rotate(0deg)', opacity: 1 }], 1.3, { delay: 1500 + i * 120, easing: 'cubic-bezier(.2,.9,.3,1)' }));
          cards.forEach((c, i) => anim(c, [{ transform: 'translate(-50%,60vh) rotate(0deg)', opacity: 0 }, { transform: `translate(calc(-50% + var(--i) * 34px), 0) rotate(calc(var(--i) * 9deg))`, opacity: 1 }], .7, { delay: 2100 + i * 90, easing: 'cubic-bezier(.2,1.2,.4,1)' }));
        });
        at(21.8, () => say('Doch wer baut das grösste Reich?', 3.6));
        // 6) Titel
        at(25.6, () => { title.classList.add('on'); skip.classList.add('gone'); });
        at(33, finish);
      }
      gate.querySelector('.tr-start').onclick = start;
      return new Promise(r => { resolveP = r; });
    }
  };
  root.Trailer = Trailer;
})(window);

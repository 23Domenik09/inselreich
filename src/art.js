
/* Inselreich – Grafiken (eigene SVG-Zeichnungen) */
(function (root) {
  'use strict';
  const HEXPTS = (r) => [0, 1, 2, 3, 4, 5].map(k => { const a = Math.PI / 180 * (60 * k); return (r * Math.cos(a)).toFixed(4) + ',' + (r * Math.sin(a)).toFixed(4); }).join(' ');
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const f = n => +n.toFixed(3);
  function scatter(n, rad, minD) {
    const pts = []; let guard = 0;
    while (pts.length < n && guard++ < 3000) {
      const x = (rand() * 2 - 1) * rad, y = (rand() * 2 - 1) * rad;
      if (Math.abs(x) > 0.8 * rad || Math.abs(y) + Math.abs(x) * 0.577 > rad) continue;
      if (pts.some(p => (p[0] - x) ** 2 + (p[1] - y) ** 2 < minD * minD)) continue;
      pts.push([x, y]);
    }
    return pts.sort((a, b) => a[1] - b[1]);
  }

  function tree(x, y, s) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s)})"><ellipse cy=".02" rx=".1" ry=".035" fill="rgba(0,0,0,.28)"/><rect x="-.014" y="-.03" width=".028" height=".055" fill="#5b3a1e"/>` +
      `<path d="M0-.27L.1-.09H-.1Z" fill="#2a7a37"/><path d="M0-.27L.1-.09H0Z" fill="#1d5f2a"/><path d="M0-.18L.125 0H-.125Z" fill="#2f8a3d"/><path d="M0-.18L.125 0H0Z" fill="#216b2f"/><path d="M0-.27L-.03-.2" stroke="#7fcf7a" stroke-width=".012"/></g>`;
  }
  function sheep(x, y, s, flip) {
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${flip ? -s : s} ${s})"><ellipse cy=".07" rx=".13" ry=".03" fill="rgba(0,0,0,.2)"/>` +
      `<path d="M-.07.03V.08M-.03.04V.08M.04.04V.08M.07.03V.08" stroke="#2f2620" stroke-width=".02" stroke-linecap="round"/>` +
      `<g fill="#fbf8f0" stroke="#d9d1bf" stroke-width=".008"><circle cx="-.06" cy="0" r=".05"/><circle cx="0" cy="-.025" r=".055"/><circle cx=".05" cy="0" r=".05"/><circle cx="-.01" cy=".025" r=".05"/></g>` +
      `<ellipse cx=".11" cy="-.02" rx=".04" ry=".032" fill="#3a302a"/><circle cx=".125" cy="-.03" r=".006" fill="#fff"/></g>`;
  }

  function terrainArt(t) {
    seed = { forest: 11, pasture: 23, fields: 37, hills: 41, mountains: 53, desert: 67, sea: 71 }[t];
    let g = '';
    if (t === 'forest') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gForest)"/>`;
      for (let i = 0; i < 26; i++) { const x = (rand() * 2 - 1) * .8, y = (rand() * 2 - 1) * .8; g += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(.04 + rand() * .06)}" fill="#245a2b" opacity=".5"/>`; }
      scatter(17, .78, .19).forEach(([x, y]) => { g += tree(x, y, .95 + rand() * .45); });
      g += `<g transform="translate(.28 .5)"><rect x="-.08" y="-.06" width=".16" height=".1" fill="#8a5a33"/><path d="M-.1-.06L0-.14L.1-.06Z" fill="#6b3d1f"/><rect x="-.02" y="-.02" width=".04" height=".06" fill="#3b2412"/></g>`;
    } else if (t === 'pasture') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gPasture)"/>`;
      for (let i = 0; i < 40; i++) { const x = (rand() * 2 - 1) * .8, y = (rand() * 2 - 1) * .8; g += `<path d="M${f(x)} ${f(y)}l.015-.05l.012.05l.02-.04" stroke="#5d9133" stroke-width=".014" fill="none" stroke-linecap="round"/>`; }
      g += `<circle cx="-.4" cy="-.35" r=".09" fill="#5e9a3a"/><circle cx="-.33" cy="-.4" r=".07" fill="#6aa843"/>`;
      g += `<path d="M-.75.45L-.2.62M-.7.4V.52M-.5.47V.59M-.3.53V.65" stroke="#8a6440" stroke-width=".022" stroke-linecap="round"/>`;
      g += sheep(-.22, -.05, 1.25, false) + sheep(.32, .2, 1.1, true) + sheep(.15, -.42, .95, false);
    } else if (t === 'fields') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gFields)"/>`;
      for (let i = -9; i <= 9; i++) {
        const y = i * .1;
        g += `<path d="M-1 ${f(y + .25)}Q0 ${f(y - .05)} 1 ${f(y + .25)}" stroke="${i % 2 ? '#c99530' : '#e9be53'}" stroke-width=".05" fill="none"/>`;
        if (i % 2 === 0) for (let k = -4; k <= 4; k++) g += `<ellipse cx="${f(k * .2 + (i % 4 ? .1 : 0))}" cy="${f(y + .1 - .03 * Math.cos(k * .4))}" rx=".018" ry=".035" fill="#a8741f" opacity=".7"/>`;
      }
      g += `<path d="M-.2 1Q-.05.3.25-.1T.45-1" stroke="#d9b679" stroke-width=".07" fill="none" opacity=".75"/>`;
      g += `<g transform="translate(-.42 .28)"><path d="M0 .1L-.06-.12M0 .1L0-.14M0 .1L.06-.12M0 .1L-.03-.13M0 .1L.03-.13" stroke="#9a6a1a" stroke-width=".016"/><rect x="-.035" y="0" width=".07" height=".025" fill="#7a4a12"/></g>`;
    } else if (t === 'hills') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gHills)"/>`;
      [[-.4, -.35, .35], [.35, -.3, .3], [-.1, .1, .42], [.45, .35, .28], [-.45, .45, .25]].forEach(([x, y, r]) => {
        g += `<ellipse cx="${x}" cy="${y + .05}" rx="${r}" ry="${r * .45}" fill="#9e4a28"/><ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * .42}" fill="#d98653"/><ellipse cx="${x - r * .25}" cy="${y - r * .12}" rx="${r * .45}" ry="${r * .16}" fill="#e9a47a" opacity=".7"/>`;
      });
      g += `<g transform="translate(.05 .45)">`;
      [[-.12, 0], [0, 0], [.12, 0], [-.06, -.065], [.06, -.065], [0, -.13]].forEach(([x, y]) => { g += `<rect x="${f(x - .055)}" y="${f(y - .03)}" width=".11" height=".06" rx=".008" fill="#a8432a" stroke="#f0c9a0" stroke-width=".01"/>`; });
      g += `</g>`;
    } else if (t === 'mountains') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gMount)"/>`;
      const peak = (x, y, w, h) => `<path d="M${x - w} ${y}L${x} ${y - h}L${x + w} ${y}Z" fill="#8a909b"/><path d="M${x} ${y - h}L${x + w} ${y}H${x + w * .1}Z" fill="#5f6570"/>` +
        `<path d="M${f(x - w * .33)} ${f(y - h * .67)}L${x} ${y - h}L${f(x + w * .33)} ${f(y - h * .67)}L${f(x + w * .1)} ${f(y - h * .6)}L${f(x - w * .05)} ${f(y - h * .7)}L${f(x - w * .2)} ${f(y - h * .58)}Z" fill="#f4f6f8"/>`;
      g += peak(-.42, .05, .32, .55) + peak(.4, .15, .3, .5) + peak(0, .3, .45, .78) + peak(-.25, .65, .25, .35) + peak(.3, .68, .22, .3);
      g += `<path d="M-.15.48l.06-.03.05.04-.04.05z" fill="#c9d6e8"/><circle cx="-.1" cy=".47" r=".012" fill="#fff"/>`;
    } else if (t === 'desert') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gDesert)"/>`;
      [-.5, -.15, .2, .55].forEach((y, i) => { g += `<path d="M-1 ${y + .1}Q-.4 ${y - .12} 0 ${y + .05}T1 ${y}" stroke="${i % 2 ? '#c99d52' : '#f6e2ad'}" stroke-width=".05" fill="none" opacity=".8"/>`; });
      g += `<g transform="translate(.38 .05)"><ellipse cy=".18" rx=".14" ry=".035" fill="rgba(0,0,0,.18)"/><path d="M0 .18V-.18" stroke="#3c8a45" stroke-width=".09" stroke-linecap="round"/><path d="M0 .02H-.08V-.08M0-.02H.08V-.1" stroke="#3c8a45" stroke-width=".06" stroke-linecap="round" fill="none"/></g>`;
      g += `<g transform="translate(-.42 -.2)"><path d="M0 .2Q.02 0-.02-.15" stroke="#7a5a32" stroke-width=".035" fill="none"/><path d="M-.02-.15q-.15-.03-.2.06M-.02-.15q.15-.05.2.03M-.02-.15q-.06-.12-.17-.12M-.02-.15q.08-.12.18-.1" stroke="#3f8f4a" stroke-width=".045" fill="none" stroke-linecap="round"/></g>`;
    } else if (t === 'sea') {
      g += `<polygon points="${HEXPTS(1)}" fill="url(#gSea)"/>`;
      g += `<g class="waves" stroke="rgba(220,240,255,.38)" stroke-width=".025" fill="none" stroke-linecap="round" stroke-dasharray=".25 .15">`;
      for (let i = 0; i < 6; i++) { const x = (rand() * 2 - 1) * .55, y = (rand() * 2 - 1) * .6; g += `<path d="M${f(x - .18)} ${f(y)}q.09-.07.18 0t.18 0"/>`; }
      g += `</g>`;
    }
    return g;
  }

  /* Rohstoff-Icons (viewBox -10 -10 20 20) */
  const ICONS = {
    wood: `<g><rect x="-8" y="-1" width="15" height="5.4" rx="2.7" fill="#9c6a3a" stroke="#5a3a1c" stroke-width=".8"/><circle cx="-5.5" cy="1.7" r="2.7" fill="#e3b77e" stroke="#5a3a1c" stroke-width=".8"/><circle cx="-5.5" cy="1.7" r="1.2" fill="none" stroke="#a6743e" stroke-width=".6"/>` +
      `<rect x="-6" y="-6.2" width="14" height="5.4" rx="2.7" fill="#b07a45" stroke="#5a3a1c" stroke-width=".8"/><circle cx="-3.5" cy="-3.5" r="2.7" fill="#efc78f" stroke="#5a3a1c" stroke-width=".8"/><circle cx="-3.5" cy="-3.5" r="1.2" fill="none" stroke="#a6743e" stroke-width=".6"/></g>`,
    brick: `<g stroke="#6e2a14" stroke-width=".7"><rect x="-8.5" y="1" width="8" height="4" rx=".6" fill="#c75a35"/><rect x=".5" y="1" width="8" height="4" rx=".6" fill="#b84e2c"/><rect x="-4" y="-3.6" width="8" height="4" rx=".6" fill="#d66a40"/><rect x="-8.5" y="-3.6" width="3.8" height="4" rx=".6" fill="#c75a35"/><rect x="4.7" y="-3.6" width="3.8" height="4" rx=".6" fill="#b84e2c"/><rect x="-4" y="-8.2" width="8" height="4" rx=".6" fill="#e07a4c"/></g>`,
    wool: `<g><path d="M-5 4.5V7.5M-2 5V7.5M2.5 5V7.5M5 4.5V7.5" stroke="#3a2f28" stroke-width="1.3" stroke-linecap="round"/><g fill="#fbf8f0" stroke="#bdb39f" stroke-width=".6"><circle cx="-4.5" cy="1" r="3.6"/><circle cx="0" cy="-1.5" r="4"/><circle cx="3.8" cy="1" r="3.6"/><circle cx="-.5" cy="2.6" r="3.6"/></g><ellipse cx="7.3" cy="-1.5" rx="2.7" ry="2.2" fill="#3a302a"/><circle cx="8.2" cy="-2.2" r=".45" fill="#fff"/></g>`,
    grain: `<g><path d="M0 8L-4.5-6M0 8L-1.5-7.5M0 8L1.5-7.5M0 8L4.5-6M0 8L0-8" stroke="#a87720" stroke-width="1" fill="none"/><g fill="#e8b445" stroke="#a87720" stroke-width=".4"><ellipse cx="-4.5" cy="-6.5" rx="1.3" ry="2.5" transform="rotate(-18 -4.5 -6.5)"/><ellipse cx="-1.6" cy="-8" rx="1.3" ry="2.5" transform="rotate(-6 -1.6 -8)"/><ellipse cx="1.6" cy="-8" rx="1.3" ry="2.5" transform="rotate(6 1.6 -8)"/><ellipse cx="4.5" cy="-6.5" rx="1.3" ry="2.5" transform="rotate(18 4.5 -6.5)"/><ellipse cx="0" cy="-8.6" rx="1.3" ry="2.5"/></g><rect x="-2.6" y="1.2" width="5.2" height="2" rx=".6" fill="#7a4a12"/></g>`,
    ore: `<g stroke="#2e3138" stroke-width=".7"><path d="M-8 6L-6-1L-1-3L2 2L0 6Z" fill="#6c727d"/><path d="M-6-1L-1-3L-3 1Z" fill="#9aa1ad"/><path d="M-1 6L2-4L7-5L9 3L6 6Z" fill="#7b818c"/><path d="M2-4L7-5L5-1Z" fill="#b3bac6"/><path d="M-4 2l1.4-1 1 1.2-1.3 1z" fill="#8fd0ff" stroke="none"/><path d="M5 1.5l1-.7.8 1-1 .8z" fill="#ffe28a" stroke="none"/></g>`,
    any: `<g><circle r="8" fill="#f6ead0" stroke="#8b6b43"/><text y="4" text-anchor="middle" font-size="12" font-weight="900" fill="#5a3a1c" font-family="Georgia,serif">?</text></g>`,
    knight: `<g><path d="M0-8L7-5V1Q7 6 0 9Q-7 6-7 1V-5Z" fill="#c7cdd8" stroke="#3a3f4a" stroke-width=".9"/><path d="M0-8L7-5V1Q7 6 0 9Z" fill="#9aa2b0"/><path d="M-3.5-2H3.5M0-5.5V5" stroke="#b5372c" stroke-width="1.8"/></g>`,
    road: `<g><rect x="-8" y="-5" width="16" height="3.4" rx="1" transform="rotate(-20)" fill="#c58b4f" stroke="#5a3a1c" stroke-width=".7"/><rect x="-8" y="1.5" width="16" height="3.4" rx="1" transform="rotate(-20)" fill="#b07a45" stroke="#5a3a1c" stroke-width=".7"/></g>`,
    yop: `<g><path d="M0-8a5.5 5.5 0 0 1 3.4 9.8V4h-6.8V1.8A5.5 5.5 0 0 1 0-8Z" fill="#ffd257" stroke="#8a5d0c" stroke-width=".8"/><rect x="-3" y="4.6" width="6" height="1.6" rx=".6" fill="#8a8f99"/><rect x="-2.4" y="6.6" width="4.8" height="1.4" rx=".6" fill="#6c717b"/><path d="M-1.5-4.5a2.5 2.5 0 0 1 2-1" stroke="#fff" stroke-width=".9" fill="none"/></g>`,
    mono: `<g><path d="M-8 4L-7-5L-3.5-1L0-7L3.5-1L7-5L8 4Z" fill="#ffcc4d" stroke="#8a5d0c" stroke-width=".8"/><rect x="-8" y="4" width="16" height="3" rx=".8" fill="#e8a92a" stroke="#8a5d0c" stroke-width=".8"/><circle cx="0" cy="1" r="1.3" fill="#d6443a"/><circle cx="-4.5" cy="2" r="1" fill="#3a8fd6"/><circle cx="4.5" cy="2" r="1" fill="#3aa86b"/></g>`,
    vp: `<g><path d="M-7 7V-1L0-7L7-1V7Z" fill="#efe3c8" stroke="#5a3a1c" stroke-width=".8"/><path d="M-9-1L0-9L9-1" fill="none" stroke="#b5372c" stroke-width="1.6" stroke-linejoin="round"/><rect x="-1.8" y="2" width="3.6" height="5" fill="#6b4422"/><circle cx="0" cy="-2" r="1.6" fill="#ffd257" stroke="#8a5d0c" stroke-width=".5"/></g>`,
    dice: `<g><rect x="-8" y="-8" width="16" height="16" rx="3.5" fill="#f6ead0" stroke="#5a3a1c" stroke-width="1"/><circle cx="-3.6" cy="-3.6" r="1.6" fill="#2a1d14"/><circle r="1.6" fill="#2a1d14"/><circle cx="3.6" cy="3.6" r="1.6" fill="#2a1d14"/></g>`,
    hammer: `<g><rect x="-1.4" y="-3" width="2.8" height="12" rx="1" fill="#b07a45" stroke="#5a3a1c" stroke-width=".7" transform="rotate(35)"/><rect x="-6.5" y="-8" width="11" height="5" rx="1.2" fill="#9aa1ad" stroke="#3a3f4a" stroke-width=".8" transform="rotate(35)"/></g>`,
    trade: `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M-7-3H6M2-7L6-3L2 1"/><path d="M7 3H-6M-2-1L-6 3L-2 7"/></g>`,
    end: `<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M-7 1L-2 6L8-5"/></g>`,
    help: `<g><circle r="8.5" fill="none" stroke="currentColor" stroke-width="1.8"/><text y="4.5" text-anchor="middle" font-size="13" font-weight="900" fill="currentColor" font-family="Georgia,serif">?</text></g>`,
    sound: `<g fill="currentColor"><path d="M-8-3H-4L1-7V7L-4 3H-8Z"/><path d="M4-4Q7 0 4 4M6-7Q11 0 6 7" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></g>`,
    mute: `<g fill="currentColor"><path d="M-8-3H-4L1-7V7L-4 3H-8Z"/><path d="M4-4L10 4M10-4L4 4" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></g>`,
    log: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M-7-5H7M-7 0H7M-7 5H3"/></g>`,
    undo: `<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M-6-4H3A5 5 0 0 1 3 6H-3"/><path d="M-3-8L-7-4L-3 0"/></g>`,
    home: `<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M-8 0L0-7L8 0M-5.5-2V7H5.5V-2"/></g>`,
    cards: `<g><rect x="-7" y="-6" width="9" height="13" rx="1.5" fill="#3a3352" stroke="#d8c9a8" stroke-width=".8" transform="rotate(-12)"/><rect x="-2" y="-7" width="9" height="13" rx="1.5" fill="#4a4268" stroke="#d8c9a8" stroke-width=".8" transform="rotate(10)"/></g>`,
    quill: `<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M-7 8L4-5Q8-9 9-8Q10-7 6-3L-5 8Z" fill="rgba(242,184,75,.35)"/><path d="M-7 8L-8 9M-2 3L1 6"/></g>`,
    play: `<path d="M-5-7L8 0L-5 7Z" fill="currentColor"/>`,
    robotico: `<g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><rect x="-7" y="-4" width="14" height="11" rx="3"/><path d="M0-4V-8M-2-8H2" stroke-linecap="round"/><circle cx="-3" cy="1" r="1.4" fill="currentColor"/><circle cx="3" cy="1" r="1.4" fill="currentColor"/><path d="M-9 0V3M9 0V3" stroke-linecap="round"/></g>`,
    up: `<path d="M0-8L7 0H3V8H-3V0H-7Z" fill="currentColor"/>`,
    down: `<path d="M0 8L7 0H3V-8H-3V0H-7Z" fill="currentColor"/>`,
    trash: `<g fill="currentColor"><rect x="-8" y="-7" width="16" height="2.4" rx="1"/><rect x="-3" y="-9" width="6" height="2.4" rx="1"/><path d="M-6-3H6L5 8H-5Z"/></g>`,
    back: `<path d="M8-2H-2V-7L-9 0L-2 7V2H8Z" fill="currentColor"/>`,
    hourglass: `<g><path d="M-6-9H6M-6 9H6" stroke="#8a5d0c" stroke-width="2" stroke-linecap="round"/><path d="M-5-8Q-5-2 0 0Q-5 2-5 8H5Q5 2 0 0Q5-2 5-8Z" fill="#f6ead0" stroke="#5a3a1c" stroke-width="1"/><path d="M-3 7Q0 3 3 7Z" fill="#e8b445"/><path d="M-3-5H3L0-1Z" fill="#e8b445"/></g>`,
    tree: `<g><path d="M0-9L5-3H2L7 3H3L8 8H-8L-3 3H-7L-2-3H-5Z" fill="#2f8a3d" stroke="#1b4f24" stroke-width=".8"/><rect x="-1.2" y="8" width="2.4" height="2" fill="#6b4422"/><circle cx="-3" cy="5" r="1" fill="#ff4d4d"/><circle cx="3" cy="1" r="1" fill="#ffd24d"/><circle cx="-1" cy="-3" r="1" fill="#4dd2ff"/><path d="M0-11L.8-9.3L2.6-9.2L1.2-8L1.7-6.3L0-7.2L-1.7-6.3L-1.2-8L-2.6-9.2L-.8-9.3Z" fill="#ffd257"/></g>`,
    note: `<g fill="currentColor"><path d="M-2 5V-7L7-9V3" fill="none" stroke="currentColor" stroke-width="1.8"/><ellipse cx="-4.5" cy="5.5" rx="3" ry="2.2"/><ellipse cx="4.5" cy="3.5" rx="3" ry="2.2"/></g>`,
    nonote: `<g fill="currentColor" opacity=".9"><path d="M-2 5V-7L7-9V3" fill="none" stroke="currentColor" stroke-width="1.8"/><ellipse cx="-4.5" cy="5.5" rx="3" ry="2.2"/><ellipse cx="4.5" cy="3.5" rx="3" ry="2.2"/><path d="M-9-9L9 9" stroke="#e2604f" stroke-width="2.2" stroke-linecap="round"/></g>`,
    devc: `<g><rect x="-6" y="-8" width="12" height="16" rx="2" fill="#4a4268" stroke="#d8c9a8" stroke-width="1"/><text y="4" text-anchor="middle" font-size="10" font-weight="900" fill="#e8deff" font-family="Georgia,serif">?</text></g>`,
    rcards: `<g><rect x="-7" y="-6" width="9" height="13" rx="1.5" fill="#d98653" stroke="#fff8e8" stroke-width=".8" transform="rotate(-12)"/><rect x="-2" y="-7" width="9" height="13" rx="1.5" fill="#4c8d45" stroke="#fff8e8" stroke-width=".8" transform="rotate(10)"/></g>`,
    star: `<path d="M0-8L2.4-2.6L8-2.2L3.7 1.6L5 7.5L0 4.5L-5 7.5L-3.7 1.6L-8-2.2L-2.4-2.6Z" fill="#ffd257" stroke="#8a5d0c" stroke-width=".9"/>`,
    house: `<g><path d="M-6 7V-1L0-7L6-1V7Z" fill="currentColor" stroke="rgba(0,0,0,.6)" stroke-width="1"/><path d="M0-7L6-1V7H2V0Z" fill="rgba(0,0,0,.22)"/></g>`,
    shield: `<path d="M0-8L7-5V1Q7 6 0 9Q-7 6-7 1V-5Z" fill="currentColor" stroke="rgba(0,0,0,.6)" stroke-width="1"/>`,
    roadico: `<rect x="-8" y="-2" width="16" height="4" rx="1.2" transform="rotate(-25)" fill="currentColor" stroke="rgba(0,0,0,.6)" stroke-width=".9"/>`,
    robber: `<g><ellipse cy="8" rx="5" ry="1.6" fill="rgba(0,0,0,.35)"/><path d="M-4.5 7.5Q-5.5 4-3 0Q-4-3-2.5-4.5Q0-6 2.5-4.5Q4-3 3 0Q5.5 4 4.5 7.5Z" fill="#2c2a2a"/><circle cy="-6" r="3" fill="#2c2a2a"/><path d="M-1.5-7.5a2 2 0 0 1 2-.8M-2-1q-.5 3 .3 6" stroke="rgba(255,255,255,.35)" stroke-width=".9" fill="none" stroke-linecap="round"/></g>`
  };

  /* Holzfiguren aus der Vorlage (Brett-Einheiten, Ursprung = Standpunkt) */
  function piece(kind, colorKey) {
    const I = root.IMG, J = root.IMG2; colorKey = colorKey || 'red';
    if (kind === 'robber') return `<image href="${I.robber}" x="-.22" y="-.78" width=".44" height=".9" preserveAspectRatio="xMidYMax meet" filter="url(#f-plain)"/>`;
    if (!J) return '';
    const D = J.dims;
    if (kind === 'house') { const w = .98, h = w * D.house[1] / D.house[0]; return `<image href="${J['house_' + colorKey]}" x="${-w / 2}" y="${(-h * .86).toFixed(3)}" width="${w}" height="${h.toFixed(3)}"/>`; }
    if (kind === 'city') { const w = 1.32, h = w * D.city[1] / D.city[0]; return `<image href="${J['city_' + colorKey]}" x="${-w / 2}" y="${(-h * .88).toFixed(3)}" width="${w}" height="${h.toFixed(3)}"/>`; }
    if (kind === 'road') { const w = .82, h = w * D.road[1] / D.road[0] * 2; return `<image href="${J['road_' + colorKey]}" x="${-w / 2}" y="${(-h * .55).toFixed(3)}" width="${w}" height="${h.toFixed(3)}" preserveAspectRatio="none"/>`; }
    return '';
  }
  /* Spielfiguren (Brett-Einheiten, Ursprung = Standpunkt) */
  const PIECE = {
    house: `<ellipse cy=".11" rx=".2" ry=".06" fill="rgba(0,0,0,.35)"/>` +
      `<path d="M-.13.1V-.04L0-.17L.13-.04V.1Z" fill="currentColor"/>` +
      `<path d="M.13.1L.2.05V-.08L.13-.04Z" fill="currentColor"/><path d="M.13.1L.2.05V-.08L.13-.04Z" fill="rgba(0,0,0,.35)"/>` +
      `<path d="M0-.17L.07-.21L.2-.08L.13-.04Z" fill="currentColor"/><path d="M0-.17L.07-.21L.2-.08L.13-.04Z" fill="rgba(0,0,0,.18)"/>` +
      `<path d="M-.13.1V-.04L0-.17L.07-.21L.2-.08V.05L.13.1Z" fill="none" stroke="rgba(0,0,0,.65)" stroke-width=".016" stroke-linejoin="round"/>` +
      `<path d="M-.11-.03L0-.14" stroke="rgba(255,255,255,.55)" stroke-width=".014" stroke-linecap="round"/>`,
    city: `<ellipse cy=".12" rx=".3" ry=".07" fill="rgba(0,0,0,.35)"/>` +
      `<path d="M-.04.11V-.03L.08-.12L.2-.03V.11Z" fill="currentColor"/>` +
      `<path d="M.2.11L.26.07V-.06L.2-.03Z" fill="currentColor"/><path d="M.2.11L.26.07V-.06L.2-.03Z" fill="rgba(0,0,0,.35)"/>` +
      `<path d="M.08-.12L.14-.15L.26-.06L.2-.03Z" fill="currentColor"/><path d="M.08-.12L.14-.15L.26-.06L.2-.03Z" fill="rgba(0,0,0,.18)"/>` +
      `<path d="M-.22.11V-.14L-.13-.26L-.04-.14V.11Z" fill="currentColor"/>` +
      `<path d="M-.04.11L.01.08V-.17L-.04-.14Z" fill="currentColor"/><path d="M-.04.11L.01.08V-.17L-.04-.14Z" fill="rgba(0,0,0,.35)"/>` +
      `<path d="M-.13-.26L-.08-.29L.01-.17L-.04-.14Z" fill="currentColor"/><path d="M-.13-.26L-.08-.29L.01-.17L-.04-.14Z" fill="rgba(0,0,0,.2)"/>` +
      `<path d="M-.22.11V-.14L-.13-.26L-.08-.29L.01-.17V-.09L.08-.12L.14-.15L.26-.06V.07L.2.11Z" fill="none" stroke="rgba(0,0,0,.65)" stroke-width=".016" stroke-linejoin="round"/>` +
      `<rect x="-.155" y="-.12" width=".05" height=".07" rx=".02" fill="rgba(0,0,0,.45)"/>` +
      `<path d="M-.2-.13L-.13-.23" stroke="rgba(255,255,255,.55)" stroke-width=".014" stroke-linecap="round"/>`,
    robber: `<ellipse cy=".17" rx=".2" ry=".06" fill="rgba(0,0,0,.4)"/>` +
      `<path d="M-.15.16Q-.18.05-.09-.03Q-.13-.1-.08-.14Q0-.19.08-.14Q.13-.1.09-.03Q.18.05.15.16Q0 .2-.15.16Z" fill="#2c2a2a"/>` +
      `<circle cy="-.2" r=".085" fill="#2c2a2a"/>` +
      `<path d="M-.05-.25a.06.06 0 0 1 .05-.03M-.08-.03q-.04.1 0 .17" stroke="rgba(255,255,255,.4)" stroke-width=".018" fill="none" stroke-linecap="round"/>`
  };

  function sprite() {
    let s = `<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>`;
    const grad = (id, a, b) => `<linearGradient id="${id}" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    s += grad('gForest', '#3f8a42', '#285e2c') + grad('gPasture', '#a7d564', '#78ad40') + grad('gFields', '#f3cf68', '#d9a537') +
      grad('gHills', '#d98653', '#b55c34') + grad('gMount', '#a3a9b3', '#727884') + grad('gDesert', '#f0dca2', '#d9b86c') +
      `<radialGradient id="gSea" cx=".4" cy=".35" r=".9"><stop offset="0" stop-color="#3a8cc2"/><stop offset="1" stop-color="#1d5c8c"/></radialGradient>` +
      `<radialGradient id="gradChip" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#fffaf0"/><stop offset="1" stop-color="#ead8b2"/></radialGradient>` +
      `<clipPath id="hexClip" clipPathUnits="userSpaceOnUse"><polygon points="${HEXPTS(.985)}"/></clipPath>` +
      `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy=".06" stdDeviation=".05" flood-color="#000" flood-opacity=".45"/></filter>`;
    const IMG = root.IMG;
    for (const t of ['forest', 'pasture', 'fields', 'hills', 'mountains', 'desert', 'sea', 'gold', 'fog']) {
      if (IMG && IMG.tiles[t]) IMG.tiles[t].forEach((src, n) => { s += `<symbol id="t-${t}-${n}" viewBox="-1 -1 2 2" overflow="visible"><image href="${src}" x="-1" y="-.8661" width="2" height="1.7322" preserveAspectRatio="none" clip-path="url(#hexClip)"/></symbol>`; });
      else s += `<symbol id="t-${t}-0" viewBox="-1 -1 2 2" overflow="visible"><g clip-path="url(#hexClip)">${terrainArt(t)}</g></symbol>`;
    }
    // Farbfilter für Holzfiguren: Holzmaserung bleibt, Farbe wird darübergelegt, dazu Kontur und Schatten
    const tintF = (id, col, k) => `<filter id="${id}" x="-30%" y="-30%" width="160%" height="170%" color-interpolation-filters="sRGB">` +
      `<feColorMatrix in="SourceGraphic" type="saturate" values="0" result="g"/>` +
      `<feComponentTransfer in="g" result="g2"><feFuncR type="linear" slope="${k}" intercept="${(1 - k) * .55}"/><feFuncG type="linear" slope="${k}" intercept="${(1 - k) * .55}"/><feFuncB type="linear" slope="${k}" intercept="${(1 - k) * .55}"/></feComponentTransfer>` +
      `<feFlood flood-color="${col}"/><feBlend in2="g2" mode="multiply" result="c"/><feComposite in="c" in2="SourceAlpha" operator="in" result="pc"/>` +
      `<feMorphology in="SourceAlpha" operator="dilate" radius=".018" result="ol"/><feFlood flood-color="#1a120b" flood-opacity=".85"/><feComposite in2="ol" operator="in" result="olc"/>` +
      `<feGaussianBlur in="SourceAlpha" stdDeviation=".035" result="sb"/><feOffset in="sb" dx=".02" dy=".05" result="so"/><feFlood flood-color="#000" flood-opacity=".55"/><feComposite in2="so" operator="in" result="sh"/>` +
      `<feMerge><feMergeNode in="sh"/><feMergeNode in="olc"/><feMergeNode in="pc"/></feMerge></filter>`;
    s += tintF('f-red', '#e04a3f', 1.15) + tintF('f-blue', '#3d74e6', 1.15) + tintF('f-orange', '#ffa53a', 1.25) + tintF('f-white', '#fffaf0', 1.0) + tintF('f-N', '#9a9a9a', 1.1);
    s += `<filter id="f-plain" x="-30%" y="-30%" width="160%" height="170%"><feGaussianBlur in="SourceAlpha" stdDeviation=".035"/><feOffset dx=".03" dy=".06" result="so"/><feFlood flood-color="#000" flood-opacity=".55"/><feComposite in2="so" operator="in" result="sh"/><feMerge><feMergeNode in="sh"/><feMergeNode in="SourceGraphic"/></feMerge></filter>`;
    s += `<linearGradient id="gSide" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c79a55"/><stop offset=".5" stop-color="#8a6230"/><stop offset="1" stop-color="#4a3216"/></linearGradient>` +
      `<radialGradient id="gLightGrad" cx=".32" cy=".25" r=".85"><stop offset="0" stop-color="#fff2cf" stop-opacity=".16"/><stop offset=".55" stop-color="#fff2cf" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;
    s += `<linearGradient id="gRim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f3d58e"/><stop offset=".5" stop-color="#b98a45"/><stop offset="1" stop-color="#7a5528"/></linearGradient>`;
    const BO = root.IMG_BOATS;
    if (BO) s += `<mask id="shipSailMask" maskUnits="userSpaceOnUse" maskContentUnits="userSpaceOnUse" x="-.3" y="-.6" width=".6" height=".9"><image href="${BO.shipMask}" x="-.223" y="-.5" width=".446" height=".7"/></mask>`;
    for (const k in ICONS) s += `<symbol id="i-${k}" viewBox="-10 -10 20 20" overflow="visible">${ICONS[k]}</symbol>`;
    s += `</defs></svg>`;
    return s;
  }
  const icon = (id, cls) => `<svg class="ico ${cls || ''}" viewBox="-10 -10 20 20" aria-hidden="true"><use href="#i-${id}" x="-10" y="-10" width="20" height="20"/></svg>`;

  // Kleine Insel für die Startseite
  function heroSVG() {
    const S3 = Math.sqrt(3); const cells = [];
    const T = ['forest', 'fields', 'pasture', 'mountains', 'hills', 'fields', 'forest', 'desert', 'pasture', 'hills', 'mountains', 'pasture', 'forest', 'fields', 'pasture', 'forest', 'hills', 'fields', 'mountains'];
    let k = 0;
    for (let r = -3; r <= 3; r++) for (let q = -3; q <= 3; q++) {
      const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); if (d > 3) continue;
      cells.push({ x: 1.5 * q, y: S3 * (r + q / 2), t: d <= 2 ? T[k++] : 'sea', d });
    }
    const nv = t => (root.IMG && root.IMG.tiles[t] ? root.IMG.tiles[t].length : 1);
    let g = `<svg viewBox="-5.9 -6.4 11.8 13.2" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Eine Insel aus Sechseckfeldern">`;
    g += `<ellipse cx="0" cy="6.2" rx="5.2" ry=".5" fill="rgba(0,0,0,.4)"/>`;
    cells.forEach((c, i) => {
      g += `<g transform="translate(${f(c.x)} ${f(c.y)})"><g style="animation:heroIn .7s ${(0.03 * i).toFixed(2)}s both cubic-bezier(.3,1.5,.5,1)"><polygon points="${HEXPTS(.98)}" transform="translate(0 .1)" fill="${c.t === 'sea' ? '#14354f' : '#5b4423'}"/><use href="#t-${c.t}-${i % nv(c.t)}" x="-.98" y="-.98" width="1.96" height="1.96"/><polygon points="${HEXPTS(.97)}" fill="none" stroke="url(#gRim)" stroke-width=".05"/></g></g>`;
    });
    g += `<g transform="translate(-.75 -.43)">${piece('house', 'red')}</g><g transform="translate(1.5 1.3)">${piece('city', 'blue')}</g><g transform="translate(.75 -2.6)">${piece('robber')}</g>`;
    g += `<style>@keyframes heroIn{from{transform:translateY(-1.5px) scale(.4);opacity:0}}</style></svg>`;
    return g;
  }

  root.ART = { sprite, icon, PIECE, HEXPTS, heroSVG, piece };
})(window);

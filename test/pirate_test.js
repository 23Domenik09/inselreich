// Piratenschiff: node test/pirate_test.js [Karten je Szenario] – prüft Route und echte Fahrt in Computer-Partien
const path = require('path'), G = require(path.join(__dirname, '../src/logic.js')), BOT = require(path.join(__dirname, '../src/ai.js'));
const N = +process.argv[2] || 300; let bad = 0;
for (const L of ['sea_inseln_normal', 'sea_inseln_big', 'sea_nebel_normal', 'sea_nebel_big']) {
  G.useLayout(L); let spur = 0, gap = 0, len = [], miss = 0, far = 0, hb = 0, even = 0;
  for (let k = 1; k <= N; k++) {
    const b = G.genBoard(k * 7919, true), R = b.route, n = R.length; len.push(n); if (n % 2 === 0) even++;
    for (let i = 0; i < n; i++) { if (R[i] === R[(i + 2) % n]) spur++; if (!G.GEO.H[R[i]].nb.includes(R[(i + 1) % n]) || b.terrain[R[i]] !== 'sea') gap++; }
    b.harbors.forEach(h => { hb++; if (!R.includes(h.sea)) { miss++; if (!G.GEO.H[h.sea].nb.some(x => R.includes(x))) far++; } });
  }
  bad += spur + gap;
  console.log(`${L}: Länge ${Math.min(...len)}–${Math.max(...len)}, Umkehrstellen ${spur}, Lücken ${gap}, gerade Länge ${even}/${N}, Häfen neben statt auf der Route ${miss}/${hb}, weiter weg ${far}`);
}
const C = ['red', 'blue', 'orange', 'white', 'green', 'brown'], LV = ['easy', 'normal', 'hard'];
let games = 0, moves = 0, still = 0, off = 0, minVis = 99;
for (const scen of ['inseln', 'nebel']) for (const [size, np] of [['normal', 3], ['normal', 4], ['big', 6]]) for (let g = 0; g < 5; g++) {
  let s = G.createGame(Array.from({ length: np }, (_, i) => ({ id: 'b' + i, name: 'B' + i, color: C[i], bot: true, level: LV[i % 3] })), { mode: 'sea', scen, size, vp: 11 }, g * 977 + np), now = 1, last = null, run = 0; const vis = new Set();
  let ev = 0;
  for (let k = 0; k < 20000 && s.phase !== 'end'; k++) {
    const p = G.actor(s), a = BOT.act(s, p), before = s.board.pirate, seen = s.evN;
    try { s = G.apply(s, p, a, now += 500); } catch (e) { s = G.apply(s, p, { type: s.turn.mode === 'sbp' ? 'sbpDone' : 'endTurn' }, now += 500); }
    for (const e of s.evs) if (e.id > seen && e.k === 'pirate') { moves++; vis.add(e.h); if (e.h === before) still++; const R = s.board.route, n = R.length; if (!R.some((h, i) => h === before && R[(i + e.steps) % n] === e.h) || (e.steps !== 2 && e.steps !== 4)) off++; }
  }
  games++; minVis = Math.min(minVis, vis.size); if (s.phase !== 'end') bad++;
}
bad += still + off;
console.log(`${games} Partien, ${moves} Piratenfahrten: stehen geblieben ${still}, falsche Schrittzahl ${off}, mindestens ${minVis} verschiedene Felder je Partie`);
process.exit(bad ? 1 : 0);

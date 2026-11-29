// Computer-gegen-Computer-Simulation: node test/sim.js [anzahl] [spieler] [optsJSON]
const path = require('path');
const G = require(path.join(__dirname, '../src/logic.js'));
const BOT = require(path.join(__dirname, '../src/ai.js'));
const N = +process.argv[2] || 20, NP = +process.argv[3] || 4;
const extra = process.argv[4] ? JSON.parse(process.argv[4]) : {};
const COLORS = ['red', 'blue', 'orange', 'white', 'green', 'brown'];
const LV = ['easy', 'normal', 'hard'];
let illegal = 0, wins = 0, errors = 0, stuck = 0, turns = 0, maxState = 0; const byLevel = {};
for (let g = 0; g < N; g++) {
  const players = Array.from({ length: NP }, (_, i) => ({ id: 'b' + i, name: 'Bot ' + i, color: COLORS[i], bot: true, level: LV[i % 3] }));
  let s = G.createGame(players, Object.assign({}, extra), (g * 7919 + 13) >>> 0);
  let steps = 0, now = 1000;
  while (s.phase !== 'end' && steps < 20000) {
    const p = G.actor(s);
    if (p === null || p === undefined || p < 0) { stuck++; break; }
    let a;
    try { a = BOT.act(s, p); } catch (e) { errors++; console.error('act', e.message); break; }
    if (!a) { stuck++; console.error('kein Zug', s.phase, s.turn && s.turn.mode); break; }
    try { s = G.apply(s, p, a, now += 500); } catch (e) {
      if (a.type !== 'endTurn' && a.type !== 'sbpDone') { illegal++; try { s = G.apply(s, p, { type: s.turn && s.turn.mode === 'sbp' ? 'sbpDone' : 'endTurn' }, now += 500); } catch (e2) { errors++; console.error('apply', a.type, e.message, '|', e2.message); break; } }
      else { errors++; console.error('apply', a.type, e.message); break; }
    }
    steps++;
    if (steps % 200 === 0) maxState = Math.max(maxState, JSON.stringify(s).length);
  }
  maxState = Math.max(maxState, JSON.stringify(s).length);
  if (s.phase === 'end') { wins++; turns += s.turnNo; const lv = s.players[s.winner].level; byLevel[lv] = (byLevel[lv] || 0) + 1; }
  else if (steps >= 20000) { stuck++; console.error('Zuglimit', s.phase, s.turn && s.turn.mode); }
}
console.log(`Partien ${N} (${NP} Spieler): beendet ${wins}, Fehler ${errors}, hängengeblieben ${stuck}, Ø Züge ${(turns / Math.max(1, wins)).toFixed(0)}, max. Spielstand ${(maxState / 1024).toFixed(1)} KB, Siege nach Stufe ${JSON.stringify(byLevel)}, ungültige Computer-Züge ${illegal}`);
process.exit(errors || stuck ? 1 : 0);

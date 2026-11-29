
/* Inselreich – Computer-Gegner (einfache, vernünftige Heuristik) */
(function (root) {
  'use strict';
  const G = (typeof module !== 'undefined' && module.exports) ? require('./logic.js') : root.G;
  const { RES, COST, GEO, PIPS, TERRAIN_RES } = G;

  function need(res, cost) { const n = {}; for (const k in cost) { const d = cost[k] - (res[k] || 0); if (d > 0) n[k] = d; } return n; }
  const sumObj = o => Object.values(o).reduce((a, b) => a + b, 0);

  function production(s, p) { G.useLayout(s.layout);
    const prod = G.zero();
    for (const v in s.bld) {
      const b = s.bld[v]; if (b.p !== p) continue;
      for (const h of GEO.V[v].hexes) { const n = s.board.num[h]; const r = TERRAIN_RES[s.board.terrain[h]]; if (r && n && s.board.robber !== h) prod[r] += PIPS[n] * (b.city ? 2 : 1); }
    }
    return prod;
  }

  // Bester Ziel-Bau und wie man hinkommt
  function goals(s, p) {
    const g = [];
    const cities = G.legalCities(s, p);
    if (cities.length && G.countPieces(s, p, 'city') < 4) g.push({ kind: 'city', cost: COST.city, w: 10 });
    const settles = G.legalSettlements(s, p, false);
    if (settles.length && G.countPieces(s, p, 'settlement') < 5) g.push({ kind: 'settlement', cost: COST.settlement, w: 9 });
    if (s.devDeck.length) g.push({ kind: 'dev', cost: COST.dev, w: settles.length ? 4 : 6 });
    if (!settles.length && G.countPieces(s, p, 'road') < 15 && roadTarget(s, p) !== null) g.push({ kind: 'road', cost: G.costOf(s, 'road'), w: 7 });
    else if (G.countPieces(s, p, 'road') < 15 && s.players[p].roadLen >= 4 && s.longest !== p) g.push({ kind: 'road', cost: G.costOf(s, 'road'), w: 3 });
    if (s.ships && G.countPieces(s, p, 'ship') < 15 && shipTarget(s, p) !== null) g.push({ kind: 'ship', cost: G.costOf(s, 'ship'), w: settles.length ? (s.board.terrain.includes('fog') ? (G.countPieces(s, p, 'ship') < 3 ? 9.5 : 8) : 3.5) : 7.5 });
    return g.sort((a, b) => b.w - a.w);
  }
  // Seefahrt: Schiff in Richtung der lohnendsten freien Küste (neue Insel / Nebel)
  function shipTarget(s, p) { G.useLayout(s.layout);
    if (!s.ships) return null;
    const legal = G.legalShips(s, p); if (!legal.length) return null;
    const val = {};
    const me = s.players[p];
    for (let v = 0; v < GEO.V.length; v++) {
      const V = GEO.V[v];
      if (s.bld[v] || V.adj.some(a => s.bld[a])) continue;
      let sc = 0;
      if (V.hexes.some(h => G.isLandHex(s, h))) {
        sc = G.vertexScore(s, v, p);
        if (V.hexes.some(h => GEO.H[h].isl > 0 && !(me.disc || []).includes(GEO.H[h].isl))) sc += 6;
        if (V.hexes.every(h => GEO.H[h].home)) sc = 0; // Heimatinsel erreicht man mit Strassen
      }
      if ((V.all || []).some(h => s.board.terrain[h] === 'fog')) sc += 7;
      if (sc > 0) val[v] = sc;
    }
    const goals = Object.keys(val).map(Number); if (!goals.length) return null;
    const passable = e => { const E = GEO.E[e], hs = E.hexes; return s.roads[e] === undefined && (s.ships[e] === undefined || s.ships[e] === p) && hs.some(h => s.board.terrain[h] === 'sea' || s.board.terrain[h] === 'fog') && !hs.every(h => G.isLandHex(s, h)); };
    // Mehrfach-Breitensuche: Entfernung jeder Kreuzung zum besten Ziel (Wert / (Schritte + 1))
    const best = {}; let frontier = goals.map(v => { best[v] = val[v]; return [v, val[v], 0]; });
    while (frontier.length) {
      const nx = [];
      for (const [v, gv, d] of frontier) for (const e of GEO.V[v].edges) {
        if (!passable(e)) continue;
        const o = GEO.E[e].a === v ? GEO.E[e].b : GEO.E[e].a, sc = gv / (d + 2);
        if (d < 12 && (best[o] === undefined || sc > best[o])) { best[o] = sc; nx.push([o, gv, d + 1]); }
      }
      frontier = nx;
    }
    let bestE = null, bs = 0;
    for (const e of legal) { const E = GEO.E[e]; const sc = Math.max(best[E.a] || 0, best[E.b] || 0) + (E.hexes.some(h => s.board.terrain[h] === 'fog') ? 8 : 0); if (sc > bs) { bs = sc; bestE = e; } }
    return bestE;
  }

  // Strasse, die Richtung bester freier Kreuzung führt (BFS bis Tiefe 3)
  function roadTarget(s, p) { G.useLayout(s.layout);
    const roads = G.legalRoads(s, p);
    if (!roads.length) return null;
    let best = null, bestSc = -1;
    for (const e of roads) {
      const E = GEO.E[e];
      for (const v of [E.a, E.b]) {
        // Ziel: freie Kreuzung (Abstandsregel), die über diese Strasse erreichbar wird
        const cand = [v, ...GEO.V[v].adj];
        for (const c of cand) {
          if (s.bld[c] || GEO.V[c].adj.some(a => s.bld[a])) continue;
          const dist = c === v ? 1 : 2;
          const sc = G.vertexScore(s, c, p) / dist;
          if (sc > bestSc) { bestSc = sc; best = e; }
        }
      }
    }
    return best !== null ? best : (roads.length ? roads[0] : null);
  }

  const lvl = (s, p) => (s.players[p] && s.players[p].level) || 'normal';
  function act(s, p) { G.useLayout(s.layout);
    const L = lvl(s, p);
    if (s.phase === 'order') return { type: 'orderRoll' };
    if (s.phase === 'setup') {
      if (s.setup.stage === 'settle') {
        const step = s.setup.seq[s.setup.i];
        const spots = G.legalSettlements(s, -9, true);
        let best = spots[0], bs = -1;
        for (const v of spots) {
          let sc = G.vertexScore(s, v, step.owner === 'N' ? null : p);
          sc += Math.random() * (L === 'easy' ? 9 : L === 'hard' ? 0.2 : 0.8);
          if (sc > bs) { bs = sc; best = v; }
        }
        return { type: 'setupSettle', v: best };
      }
      const roads = G.legalRoads(s, -9, s.setup.lastV).filter(e => s.roads[e] === undefined);
      let best = roads[0], bs = -1;
      for (const e of roads) {
        const o = GEO.E[e].a === s.setup.lastV ? GEO.E[e].b : GEO.E[e].a;
        let sc = Math.max(0, ...GEO.V[o].adj.filter(c => !s.bld[c] && !GEO.V[c].adj.some(a => s.bld[a])).map(c => G.vertexScore(s, c, p)));
        sc += Math.random() * 0.3;
        if (sc > bs) { bs = sc; best = e; }
      }
      return { type: 'setupRoad', e: best };
    }
    if (s.phase !== 'turn') return null;
    const t = s.turn, me = s.players[p];
    if (t.mode === 'discard') return { type: 'discard', cards: chooseDiscard(s, p, t.discard[0].n) };
    if (t.mode === 'gold') {
      const n = t.gold[0].n, g = goals(s, p)[0], c = { wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 };
      const want = []; if (g) { const nd = need(me.res, g.cost); for (const k in nd) for (let i = 0; i < nd[k]; i++) want.push(k); }
      for (let i = 0; i < n; i++) { let r = want[i] || RES.slice().sort((a, b) => (me.res[a] + c[a]) - (me.res[b] + c[b]))[0]; if (s.bank[r] - c[r] <= 0) r = RES.find(x => s.bank[x] - c[x] > 0); if (r) c[r]++; }
      return { type: 'pickGold', res: c };
    }
    if (t.mode === 'robber') {
      if (L === 'easy') { const opts = G.robberTargets(s, p).filter(h => !GEO.H[h].v.some(v => s.bld[v] && s.bld[v].p === p)); const l = opts.length ? opts : G.robberTargets(s, p); return { type: 'moveRobber', h: l[Math.floor(Math.random() * l.length)] }; }
      if (s.ships && L !== 'easy') {
        let lead = -1, lv = -1; s.players.forEach((o, i) => { if (i !== p) { const v = G.vpOf(s, i); if (v > lv) { lv = v; lead = i; } } });
        const tg = G.robberTargets(s, p).filter(h => s.board.terrain[h] === 'sea' && G.stealTargets(s, p, h).includes(lead));
        if (tg.length && Math.random() < 0.35) return { type: 'moveRobber', h: tg[0] };
      }
      return { type: 'moveRobber', h: chooseRobber(s, p) };
    }
    if (t.mode === 'steal') {
      const v = t.victims.slice().sort((a, b) => G.vpOf(s, b) - G.vpOf(s, a) || G.total(s.players[b].res) - G.total(s.players[a].res));
      return { type: 'steal', victim: v[0] };
    }
    if (t.mode === 'roadBuilding') {
      const e = roadTarget(s, p);
      return e === null ? { type: 'endRoadBuilding' } : { type: 'buildRoad', e };
    }
    if (t.mode === 'sbp') { // Extra-Bauphase: nur bauen
      if (L === 'easy' && Math.random() < 0.5) return { type: 'sbpDone' };
      for (const g of goals(s, p)) {
        if (!G.canPay(me.res, g.cost)) continue;
        if (g.kind === 'city' && G.legalCities(s, p).length) return { type: 'buildCity', v: G.legalCities(s, p).sort((a, b) => G.vertexScore(s, b) - G.vertexScore(s, a))[0] };
        if (g.kind === 'settlement') { const l = G.legalSettlements(s, p, false); if (l.length) return { type: 'buildSettlement', v: l.sort((a, b) => G.vertexScore(s, b, p) - G.vertexScore(s, a, p))[0] }; }
        if (g.kind === 'dev' && s.devDeck.length) return { type: 'buyDev' };
        if (g.kind === 'road') { const e = roadTarget(s, p); if (e !== null) return { type: 'buildRoad', e }; }
        if (g.kind === 'ship') { const e = shipTarget(s, p); if (e !== null) return { type: 'buildShip', e }; }
      }
      return { type: 'sbpDone' };
    }
    // main
    const playable = me.dev.filter(d => d.turn !== s.turnNo && d.t !== 'vp');
    if (L === 'easy' && t.rolled && !t.lazy && Math.random() < 0.35) return { type: 'endTurn' }; // leichter Gegner lässt Chancen liegen
    if (!t.devPlayed && playable.length && (L !== 'easy' || Math.random() < 0.4)) {
      const hasK = playable.some(d => d.t === 'knight');
      const robberOnMe = GEO.H[s.board.robber].v.some(v => s.bld[v] && s.bld[v].p === p);
      const armyClose = (L === 'hard' ? me.knights >= 1 : me.knights >= 2) && (s.army === null || (s.army !== p && me.knights + 1 > s.players[s.army].knights));
      if (hasK && !t.rolled && (robberOnMe || armyClose)) return { type: 'playDev', t: 'knight' };
      if (t.rolled) {
        if (playable.some(d => d.t === 'road') && G.legalRoads(s, p).length && G.countPieces(s, p, 'road') <= 13) return { type: 'playDev', t: 'road' };
        if (playable.some(d => d.t === 'mono')) {
          let br = null, bn = 0;
          for (const r of RES) { const n = s.players.reduce((a, o, i) => a + (i === p ? 0 : o.res[r]), 0); if (n > bn) { bn = n; br = r; } }
          if (bn >= 3) return { type: 'playDev', t: 'mono', res: br };
        }
        if (playable.some(d => d.t === 'yop')) {
          const g = goals(s, p)[0];
          if (g) {
            const n = need(me.res, g.cost); const want = [];
            for (const k in n) for (let i = 0; i < n[k]; i++) want.push(k);
            if (want.length && want.length <= 2) { while (want.length < 2) want.push(want[0]); return { type: 'playDev', t: 'yop', res: want.slice(0, 2) }; }
          }
        }
        if (hasK && robberOnMe) return { type: 'playDev', t: 'knight' };
      }
    }
    if (!t.rolled) return { type: 'roll' };
    const gs = goals(s, p);
    for (const g of gs) {
      if (G.canPay(me.res, g.cost)) {
        if (g.kind === 'city') {
          const c = G.legalCities(s, p).sort((a, b) => G.vertexScore(s, b) - G.vertexScore(s, a))[0];
          return { type: 'buildCity', v: c };
        }
        if (g.kind === 'settlement') {
          const v = G.legalSettlements(s, p, false).sort((a, b) => G.vertexScore(s, b, p) - G.vertexScore(s, a, p))[0];
          return { type: 'buildSettlement', v };
        }
        if (g.kind === 'dev') return { type: 'buyDev' };
        if (g.kind === 'road') { const e = roadTarget(s, p); if (e !== null) return { type: 'buildRoad', e }; }
        if (g.kind === 'ship') { const e = shipTarget(s, p); if (e !== null) return { type: 'buildShip', e }; }
      }
    }
    // Bankhandel Richtung wichtigstem Ziel
    const maxTrades = L === 'easy' ? 0 : L === 'hard' ? 7 : 4, maxNeed = L === 'hard' ? 3 : 2;
    if ((t.bankTrades || 0) < maxTrades && gs.length) {
      const g = gs[0];
      const n = need(me.res, g.cost);
      const missing = Object.keys(n);
      if (missing.length && sumObj(n) <= maxNeed) {
        for (const r of RES) {
          const keep = g.cost[r] || 0;
          const ratio = G.effectiveRatio(s, p, r);
          if (me.res[r] - keep >= ratio && s.bank[missing[0]] > 0) return { type: 'bankTrade', give: r, get: missing[0] };
        }
      }
    }
    return { type: 'endTurn' };
  }

  function chooseDiscard(s, p, n) { G.useLayout(s.layout);
    const r = Object.assign({}, s.players[p].res); const out = G.zero();
    const g = goals(s, p)[0]; const keep = g ? g.cost : {};
    for (let i = 0; i < n; i++) {
      let best = null, bs = -1e9;
      for (const k of RES) { if (r[k] <= 0) continue; const sc = r[k] - (keep[k] || 0) * 1.5; if (sc > bs) { bs = sc; best = k; } }
      r[best]--; out[best]++;
    }
    return out;
  }

  function chooseRobber(s, p) { G.useLayout(s.layout);
    const legal = G.robberTargets(s, p);
    let best = legal[0], bs = -1e9;
    const leader = s.players.map((_, i) => i).filter(i => i !== p).sort((a, b) => G.vpOf(s, b) - G.vpOf(s, a))[0];
    const lw = lvl(s, p) === 'hard' ? 2.4 : 1.6;
    for (const h of legal) {
      const n = s.board.num[h]; const pip = n ? PIPS[n] : 0;
      let sc = 0, mine = false;
      for (const v of GEO.H[h].v) {
        const b = s.bld[v]; if (!b) continue;
        if (b.p === p) mine = true;
        else if (b.p !== 'N') sc += pip * (b.city ? 2 : 1) * (b.p === leader ? lw : 1) + (G.total(s.players[b.p].res) ? 1 : 0);
      }
      if (mine) sc -= 50;
      sc += Math.random() * 0.2;
      if (sc > bs) { bs = sc; best = h; }
    }
    return best;
  }

  // Antwort auf ein Handelsangebot. Rückgabe: {kind:'accept'} | {kind:'reject'}
  function respond(s, p, trade) { G.useLayout(s.layout);
    const me = s.players[p];
    if (!G.canPay(me.res, trade.get)) return { kind: 'reject' };
    const L = lvl(s, p);
    if (G.vpOf(s, trade.from) >= s.opts.vp - (L === 'hard' ? 3 : L === 'easy' ? 1 : 2)) return { kind: 'reject' };
    const g = goals(s, p)[0];
    const n = g ? need(me.res, g.cost) : {};
    let gain = 0, loss = 0;
    for (const r of RES) {
      gain += Math.min(trade.give[r], n[r] || 0) * 2 + Math.max(0, trade.give[r] - (n[r] || 0)) * 0.6;
      const keep = g ? (g.cost[r] || 0) : 0;
      loss += trade.get[r] * (me.res[r] - trade.get[r] < keep ? 2.2 : 0.8);
    }
    const k = L === 'easy' ? 0.7 : L === 'hard' ? 1.25 : 1;
    return gain > loss * k ? { kind: 'accept' } : { kind: 'reject' };
  }

  const B = { act, respond, chooseDiscard, chooseRobber, roadTarget, shipTarget, production };
  if (typeof module !== 'undefined' && module.exports) module.exports = B; else root.BOT = B;
})(typeof window !== 'undefined' ? window : globalThis);

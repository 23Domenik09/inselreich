
/* Inselreich – Spiellogik (rein, ohne UI). Läuft im Browser (window.G) und in Node (module.exports). */
(function (root) {
  'use strict';
  const RES = ['wood', 'brick', 'wool', 'grain', 'ore'];
  const RES_DE = { wood: 'Holz', brick: 'Lehm', wool: 'Wolle', grain: 'Getreide', ore: 'Erz' };
  const TERRAIN_RES = { forest: 'wood', hills: 'brick', pasture: 'wool', fields: 'grain', mountains: 'ore', desert: null, sea: null };
  const COST = {
    road: { wood: 1, brick: 1 },
    settlement: { wood: 1, brick: 1, wool: 1, grain: 1 },
    city: { grain: 2, ore: 3 },
    dev: { wool: 1, grain: 1, ore: 1 },
    ship: { wood: 2, wool: 1, grain: 1 }
  };
  const LIMIT = { road: Infinity, settlement: Infinity, city: Infinity, ship: Infinity }; // keine Begrenzung (Hausregel)
  const PIPS = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3, 11: 2, 12: 1 };
  const DEV_DE = { knight: 'Ritter', road: 'Strassenbau', yop: 'Erfindung', mono: 'Monopol', vp: 'Siegpunkt' };
  /* ---------- Ereigniskarten (gelten jeweils eine Runde) ---------- */
  const EVENTS = {
    harvest: { t: 'Gute Ernte', d: 'Ackerland liefert in dieser Runde doppelt so viel Getreide.' },
    storm: { t: 'Sturm', d: 'Alle Häfen sind geschlossen – mit der Bank wird diese Runde nur 4:1 getauscht.' },
    market: { t: 'Markttag', d: 'Alle tauschen diese Runde mit der Bank 3:1 (2:1-Häfen bleiben 2:1).' },
    wolves: { t: 'Wolfsrudel', d: 'Die Schafe verstecken sich: Weideland liefert diese Runde keine Wolle.' },
    craft: { t: 'Fleissige Handwerker', d: 'Strassen kosten diese Runde nur 1 Holz (kein Lehm).' },
    landslide: { t: 'Erdrutsch', d: 'Das Gebirge liefert diese Runde kein Erz, dafür liefert Hügelland doppelt Lehm.' },
    mercy: { t: 'Gnädiger Räuber', d: 'Der Räuber stiehlt diese Runde nichts – versetzt wird er trotzdem, und bei einer 7 wird weiterhin abgeworfen.' },
    neighbor: { t: 'Grosszügiger Nachbar', d: 'Wer am wenigsten Siegpunkte hat, erhält sofort 1 Rohstoff – den, von dem er am wenigsten besitzt.' },
    tax: { t: 'Steuereintreiber', d: 'Wer mehr als 7 Karten hat, gibt sofort 1 zufällige Karte an die Bank ab.' },
    festival: { t: 'Volksfest', d: 'Alle feiern: Jeder erhält sofort 1 Rohstoff von einem Feld, an dem er baut.' },
    calm: { t: 'Ruhige See', d: 'Spiegelglattes Meer: Expeditionsschiffe kosten diese Runde nur 1 Holz und 1 Getreide.', sea: true },
    pirate: { t: 'Piratenalarm', d: 'Rückenwind für die Piraten: Das Piratenschiff fährt diese Runde 4 statt 2 Felder weit.', sea: true }
  };

  /* ---------- Zufall ---------- */
  function mulberry(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Zustandsgebundener Zufall: s.rs wird weitergezählt (reproduzierbar, synchron speicherbar)
  function rnd(s) {
    s.rs = (s.rs + 0x6D2B79F5) | 0;
    let t = s.rs;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(arr, rand) {
    for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
    return arr;
  }

  /* ---------- Geometrie (spitze Sechsecke, axiale Koordinaten) ---------- */
  /* ---------- Brett-Vorlagen ---------- */
  function hd(q, r) { return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); }
  // Seefahrt (Inselwelt): Brett = Sechseck mit Radius R, viele kleine Inseln [Felder, Startinsel?], feste Piratenroute
  function archLayout(R, islands, fogX, mat, route) {
    const id = {}, home = {};
    islands.forEach(([cells, h], k) => cells.forEach(([q, r]) => { id[q + ',' + r] = k + 1; home[q + ',' + r] = h; }));
    return {
      sea: true, inBoard: (q, r) => hd(q, r) <= R, isLand: (q, r) => !!id[q + ',' + r],
      home: (q, r) => !!home[q + ',' + r], islandOf: (q, r) => id[q + ',' + r] || -1,
      fog: fogX ? (q, r) => !!id[q + ',' + r] && !home[q + ',' + r] : () => false, mat, route
    };
  }
  const ISL_N = [[[[0, 2], [-1, 2], [0, 1], [1, 1]], true], [[[1, -3], [2, -4], [2, -3], [3, -4]], true], [[[-3, 0], [-4, 1], [-4, 0], [-3, 1]], true], [[[-1, 0], [0, -1], [-1, -1]], true], [[[-3, 3], [-4, 3], [-4, 4]], true],
    [[[-2, 4], [-1, 4]], false], [[[3, -2], [2, -1]], false], [[[-1, -3], [-2, -2], [0, -4]], false], [[[2, 2], [1, 3]], false], [[[3, 0], [4, -1], [4, 0]], false]];
  const ROUTE_N = [[-2, -1], [-1, -2], [0, -2], [1, -2], [2, -2], [3, -3], [4, -3], [4, -2], [3, -1], [2, 0], [2, 1], [1, 2], [0, 3], [-1, 3], [-2, 3], [-2, 2], [-3, 2], [-2, 1], [-2, 0]];
  const ISL_B = [[[[0, 4], [-1, 5], [-1, 4], [-2, 5]], true], [[[4, 0], [3, 0], [3, 1], [2, 1]], true], [[[3, -4], [4, -5], [3, -5], [4, -4]], true], [[[-1, -3], [-2, -3], [-2, -2]], true], [[[-4, 2], [-5, 3], [-5, 2]], true], [[[2, -2], [1, -1], [2, -1]], true], [[[-2, 1], [-2, 0], [-1, 0]], true],
    [[[1, -3], [0, -2]], false], [[[1, -5], [0, -5]], false], [[[4, -2], [5, -3]], false], [[[-4, 5], [-4, 4], [-5, 5]], false], [[[0, 2], [0, 1]], false], [[[-4, -1], [-5, 0], [-4, 0]], false]];
  const ROUTE_B = [[-3, 1], [-3, 0], [-3, -1], [-2, -1], [-1, -2], [0, -3], [0, -4], [1, -4], [2, -4], [2, -3], [3, -3], [3, -2], [3, -1], [2, 0], [1, 1], [1, 2], [0, 3], [-1, 3], [-2, 4], [-3, 4], [-3, 3], [-4, 3], [-3, 2]];
  const MAT_N = { home: { forest: 4, pasture: 4, fields: 4, hills: 3, mountains: 3 }, isl: { gold: 2, desert: 1, forest: 2, pasture: 2, fields: 1, hills: 2, mountains: 2 },
    harbors: 10, bank: 19, dev: { knight: 14, road: 2, yop: 2, mono: 2, vp: 5 }, maxPlayers: 4, vp: 11 };
  const MAT_B = { home: { forest: 5, pasture: 5, fields: 5, hills: 4, mountains: 5 }, isl: { gold: 2, desert: 1, forest: 2, pasture: 3, fields: 2, hills: 2, mountains: 2 },
    harbors: 13, bank: 24, dev: { knight: 20, road: 3, yop: 3, mono: 3, vp: 5 }, maxPlayers: 6, vp: 11 };
  // isLand(q, r): Landfeld? Meer = alle Nachbarfelder von Land, die selbst kein Land sind.
  const LAYOUTS = {
    normal: {
      isLand: (q, r) => Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) <= 2,
      mat: {
        terrains: { forest: 4, pasture: 4, fields: 4, hills: 3, mountains: 3, desert: 1 },
        chips: [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12],
        harbors: ['any', 'any', 'any', 'any', 'wood', 'brick', 'wool', 'grain', 'ore'],
        bank: 19, dev: { knight: 14, road: 2, yop: 2, mono: 2, vp: 5 }, maxPlayers: 4
      }
    },
    sea_inseln_normal: archLayout(5, ISL_N, false, MAT_N, ROUTE_N),
    sea_inseln_big: archLayout(6, ISL_B, false, MAT_B, ROUTE_B),
    sea_nebel_normal: archLayout(5, ISL_N, true, MAT_N, ROUTE_N),
    sea_nebel_big: archLayout(6, ISL_B, true, MAT_B, ROUTE_B),
    big: {
      // 7 Spalten mit 3-4-5-6-5-4-3 Feldern
      isLand: (q, r) => Math.abs(q) <= 3 && r >= -3 - Math.min(q, 0) && r <= 2 - Math.max(q, 0),
      mat: {
        terrains: { forest: 6, pasture: 6, fields: 6, hills: 5, mountains: 5, desert: 2 },
        chips: [2, 2, 3, 3, 3, 4, 4, 4, 5, 5, 5, 6, 6, 6, 8, 8, 8, 9, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
        harbors: ['any', 'any', 'any', 'any', 'any', 'wood', 'brick', 'wool', 'wool', 'grain', 'ore'],
        bank: 24, dev: { knight: 20, road: 3, yop: 3, mono: 3, vp: 5 }, maxPlayers: 6
      }
    }
  };
  function buildGeo(def) {
    const S3 = Math.sqrt(3);
    const H = [], isL = {};
    for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) if (def.isLand(q, r)) isL[q + ',' + r] = 1;
    const NB = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    for (let q = -8; q <= 8; q++) for (let r = -8; r <= 8; r++) {
      const land = !!isL[q + ',' + r];
      const sea = !land && (def.sea ? def.inBoard(q, r) : NB.some(([a, b]) => isL[(q + a) + ',' + (r + b)]));
      if (land || sea) H.push({ q, r, d: 0, land, x: 1.5 * q, y: S3 * (r + q / 2), home: def.sea ? def.home(q, r) : land, isl: def.sea ? def.islandOf(q, r) : (land ? 0 : -1), fog: def.sea ? def.fog(q, r) : false });
    }
    // Brett zentrieren
    const lx = H.filter(h => h.land), cx = (Math.min(...lx.map(h => h.x)) + Math.max(...lx.map(h => h.x))) / 2, cy = (Math.min(...lx.map(h => h.y)) + Math.max(...lx.map(h => h.y))) / 2;
    H.forEach(h => { h.x -= cx; h.y -= cy; });
    const hidx = {}; H.forEach((h, i) => { hidx[h.q + ',' + h.r] = i; });
    const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    H.forEach(h => { h.nb = DIRS.map(([a, b]) => hidx[(h.q + a) + ',' + (h.r + b)]).filter(i => i !== undefined); });
    const vmap = {}, VS = [];
    H.forEach((h, hi) => {
      h.corners = [];
      for (let k = 0; k < 6; k++) {
        const a = Math.PI / 180 * (60 * k);
        const x = h.x + Math.cos(a), y = h.y + Math.sin(a);
        const key = Math.round(x * 1000) + ',' + Math.round(y * 1000);
        let vi = vmap[key];
        if (vi === undefined) { vi = VS.length; vmap[key] = vi; VS.push({ x, y, hexes: [] }); }
        VS[vi].hexes.push(hi); h.corners.push(vi);
      }
    });
    const emap = {}, ES = [];
    H.forEach((h, hi) => {
      for (let k = 0; k < 6; k++) {
        const a = h.corners[k], b = h.corners[(k + 1) % 6];
        const key = Math.min(a, b) + '-' + Math.max(a, b);
        let ei = emap[key];
        if (ei === undefined) { ei = ES.length; emap[key] = ei; ES.push({ a: Math.min(a, b), b: Math.max(a, b), hexes: [] }); }
        ES[ei].hexes.push(hi);
      }
    });
    const V = [], vRe = {};
    const edgeOk = e => e.hexes.some(j => H[j].land) || (def.sea && e.hexes.length === 2);
    const vUsed = new Set(); ES.forEach(e => { if (edgeOk(e)) { vUsed.add(e.a); vUsed.add(e.b); } });
    VS.forEach((v, i) => {
      if (v.hexes.some(j => H[j].land) || vUsed.has(i)) { vRe[i] = V.length; V.push({ x: v.x, y: v.y, hexes: v.hexes.filter(j => H[j].land), all: v.hexes.slice(), edges: [], adj: [] }); }
    });
    const E = [];
    ES.forEach(e => {
      if (edgeOk(e)) E.push({ a: vRe[e.a], b: vRe[e.b], hexes: e.hexes, x: (VS[e.a].x + VS[e.b].x) / 2, y: (VS[e.a].y + VS[e.b].y) / 2, ang: Math.atan2(VS[e.b].y - VS[e.a].y, VS[e.b].x - VS[e.a].x) });
    });
    E.forEach((e, i) => { V[e.a].edges.push(i); V[e.b].edges.push(i); V[e.a].adj.push(e.b); V[e.b].adj.push(e.a); });
    H.forEach(h => { h.v = h.corners.map(c => vRe[c]); });
    const land = H.map((h, i) => i).filter(i => H[i].land);
    const sea = H.map((h, i) => i).filter(i => !H[i].land)
      .sort((a, b) => Math.atan2(H[a].y, H[a].x) - Math.atan2(H[b].y, H[b].x));
    H.forEach(h => { h.v = h.v || []; });
    const coast = {};
    sea.forEach(si => { coast[si] = E.map((e, i) => i).filter(i => E[i].hexes.includes(si) && E[i].hexes.some(j => H[j].land)); });
    const xs = H.map(h => h.x), ys = H.map(h => h.y);
    const box = { x0: Math.min(...xs) - 1.4, y0: Math.min(...ys) - 1.2, x1: Math.max(...xs) + 1.4, y1: Math.max(...ys) + 1.2 };
    const route = (def.route || []).map(([q, r]) => hidx[q + ',' + r]).filter(i => i !== undefined);
    return { H, V, E, land, sea, coast, box, route };
  }
  const GEO = {}, GEO_CACHE = {};
  // Setzt die Geometrie der laufenden Partie (dasselbe Objekt, damit alle Verweise gültig bleiben)
  function useLayout(id) {
    id = LAYOUTS[id] ? id : 'normal';
    if (GEO.id === id) return GEO;
    const g = GEO_CACHE[id] || (GEO_CACHE[id] = buildGeo(LAYOUTS[id]));
    Object.keys(GEO).forEach(k => delete GEO[k]);
    Object.assign(GEO, g, { id, mat: LAYOUTS[id].mat });
    return GEO;
  }
  const useS = s => useLayout(s && s.layout);
  useLayout('normal');

  /* ---------- Spielbrett erzeugen ---------- */
  const TERRAINS = [].concat(
    Array(4).fill('forest'), Array(4).fill('pasture'), Array(4).fill('fields'),
    Array(3).fill('hills'), Array(3).fill('mountains'), ['desert']);
  const CHIPS = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12];
  const HARBORS = ['any', 'any', 'any', 'any', 'wood', 'brick', 'wool', 'grain', 'ore'];

  function boardOk(terrain, num, fair) {
    for (const i of GEO.land) {
      const n = num[i]; if (!n) continue;
      for (const j of GEO.H[i].nb) {
        const m = num[j]; if (!m) continue;
        if ((n === 6 || n === 8) && (m === 6 || m === 8)) return false;
        if (fair && n === m) return false;
      }
    }
    if (fair) {
      for (const t of ['forest', 'pasture', 'fields', 'hills', 'mountains']) {
        const ns = GEO.land.filter(i => terrain[i] === t).map(i => num[i]);
        if (ns.every(n => [2, 3, 11, 12].includes(n))) return false;
        // kein Rohstoff mit beiden 6/8-artigen Spitzenzahlen doppelt (verhindert Monopole)
        if (ns.filter(n => n === 6 || n === 8).length > 2) return false;
      }
    }
    return true;
  }

  function chipPool(n) {
    const base = [2, 3, 3, 4, 4, 5, 5, 6, 6, 8, 8, 9, 9, 10, 10, 11, 11, 12], drop = [12, 2, 11, 3, 10, 4, 9, 5], extra = [5, 9, 6, 8, 4, 10, 3, 11, 2, 12];
    if (n <= 0) return [];
    const out = base.slice(); let k = 0, miss = 0;
    while (out.length > n) { const i = out.indexOf(drop[k++ % drop.length]); if (i >= 0) { out.splice(i, 1); miss = 0; } else if (++miss > drop.length) out.pop(); }
    k = 0; while (out.length < n) out.push(extra[k++ % extra.length]);
    return out;
  }
  const bag = obj => [].concat(...Object.keys(obj || {}).map(t => Array(obj[t]).fill(t)));
  const GOLD_NUMS = [2, 3, 11, 12];
  // Piratenroute: Rundkurs, der an jedem Hafen (dessen Meerfeld) vorbeiführt
  function pirateRoute(seaHexes, terrain) {
    let hs = [...new Set(seaHexes)].sort((a, b) => Math.atan2(GEO.H[a].y, GEO.H[a].x) - Math.atan2(GEO.H[b].y, GEO.H[b].x));
    if (hs.length < 2) return GEO.route.slice();
    const isSea = h => terrain[h] === 'sea', route = [];
    // möglichst kurze Rundfahrt (2-opt) – so kreuzt sich die Route kaum
    const dist = hs.map(a => { const d = { [a]: 0 }, q = [a]; while (q.length) { const h = q.shift(); for (const n of GEO.H[h].nb) if (d[n] === undefined && isSea(n)) { d[n] = d[h] + 1; q.push(n); } } return hs.map(b => d[b] === undefined ? 999 : d[b]); });
    let ord = hs.map((_, i) => i), better = true, guard = 0;
    while (better && guard++ < 200) {
      better = false;
      for (let i = 0; i < ord.length - 1; i++) for (let j = i + 2; j < ord.length; j++) {
        const a = ord[i], b = ord[i + 1], c = ord[j], d = ord[(j + 1) % ord.length]; if (d === a) continue;
        if (dist[a][c] + dist[b][d] < dist[a][b] + dist[c][d]) { ord = ord.slice(0, i + 1).concat(ord.slice(i + 1, j + 1).reverse(), ord.slice(j + 1)); better = true; }
      }
    }
    hs = ord.map(i => hs[i]);
    for (let i = 0; i < hs.length; i++) {
      const a = hs[i], b = hs[(i + 1) % hs.length];
      // kürzester Weg a → b, möglichst ohne auf das eben verlassene Feld zurückzufahren
      const seg = seaPath(a, b, route.length ? route[route.length - 1] : -1, isSea) || seaPath(a, b, -1, isSea);
      if (!seg) return GEO.route.slice();
      route.push(a, ...seg.slice(0, -1));
    }
    return trimSpurs(route);
  }
  // Breitensuche über (Feld, Vorgänger): verbietet direktes Umkehren. Liefert die Felder nach a bis und mit b.
  function seaPath(a, b, from, isSea) {
    const key = (h, p) => h * 1000 + p + 1, seen = { [key(a, from)]: null }, q = [[a, from]];
    while (q.length) {
      const [h, p] = q.shift();
      if (h === b) { const out = []; let c = [h, p]; while (c) { out.push(c[0]); c = seen[key(c[0], c[1])]; } return out.reverse().slice(1); }
      for (const n of GEO.H[h].nb) { if (n === p || !isSea(n) || seen[key(n, h)] !== undefined) continue; seen[key(n, h)] = [h, p]; q.push([n, h]); }
    }
    return null;
  }
  // Sackgassen (x, y, x) aus dem Rundkurs schneiden – sonst stünde das Schiff nach 2 Feldern wieder am selben Ort
  function trimSpurs(route) {
    const R = route.slice(); let again = true;
    while (again && R.length > 4) {
      again = false;
      for (let k = 0; k < R.length; k++) {
        const n = R.length, a = R[k], b = R[(k + 1) % n], c = R[(k + 2) % n];
        if (a === b) R.splice(k, 1);
        else if (a === c) [(k + 1) % n, (k + 2) % n].sort((x, y) => y - x).forEach(i => R.splice(i, 1));
        else continue;
        again = true; break;
      }
    }
    return R;
  }
  function islandsVaried(terrain) {
    const cnt = {};
    for (const h of GEO.land) { const k = GEO.H[h].isl + ':' + terrain[h]; cnt[k] = (cnt[k] || 0) + 1; if (cnt[k] > 2) return false; }
    return true;
  }
  function genSeaBoard(seed, fair) {
    const M = GEO.mat, rand = mulberry(seed);
    const terrain = GEO.H.map(h => (h.land ? null : 'sea')), num = GEO.H.map(() => 0);
    const homeH = GEO.land.filter(i => GEO.H[i].home), islH = GEO.land.filter(i => !GEO.H[i].home);
    const fog = islH.some(i => GEO.H[i].fog), visH = fog ? [] : islH;
    let ok = false, tries = 0;
    while (!ok && tries < 20000) {
      if (tries % 200 === 0) {
        for (let t = 0; t < 2000; t++) { // keine Insel mit demselben Landschaftstyp mehr als 2×
          const th = shuffle(bag(M.home), rand); homeH.forEach((h, k) => { terrain[h] = th[k]; });
          const ti = shuffle(bag(M.isl), rand); islH.forEach((h, k) => { terrain[h] = ti[k]; });
          if (islandsVaried(terrain)) break;
        }
      }
      const numbered = homeH.concat(visH).filter(h => terrain[h] !== 'desert' && terrain[h] !== 'gold');
      const cs = shuffle(chipPool(numbered.length), rand);
      GEO.land.forEach(h => { num[h] = 0; }); numbered.forEach((h, k) => { num[h] = cs[k]; });
      const gn = shuffle(GOLD_NUMS.slice(), rand); let gi = 0;
      visH.forEach(h => { if (terrain[h] === 'gold') num[h] = gn[gi++ % gn.length]; });
      ok = boardOk(terrain, num, fair) && !GEO.land.some(i => terrain[i] === 'desert' && GEO.H[i].nb.some(j => terrain[j] === 'desert')); tries++;
    }
    if (fog) islH.forEach(h => { terrain[h] = 'fog'; num[h] = 0; });
    // Häfen: jede Insel bekommt genau einen Hafen
    const isls = [...new Set(GEO.land.map(h => GEO.H[h].isl))].sort((x, y) => x - y);
    let harbors = [];
    for (let t = 0; t < 400; t++) {
      const used = new Set(), hs = []; let ok = true;
      for (const k of shuffle(isls.slice(), rand)) {
        const cand = shuffle(GEO.E.map((e, i) => i).filter(i => { const E = GEO.E[i], hx = E.hexes; return hx.length === 2 && hx.some(h => GEO.H[h].land && GEO.H[h].isl === k) && hx.some(h => terrain[h] === 'sea') && !used.has(E.a) && !used.has(E.b); }), rand);
        if (!cand.length) { ok = false; break; }
        const e = cand[0], E = GEO.E[e];
        [E.a, E.b].forEach(v => { used.add(v); GEO.V[v].adj.forEach(x => used.add(x)); });
        hs.push({ sea: E.hexes.find(h => terrain[h] === 'sea'), e });
      }
      if (ok) { harbors = hs; break; }
    }
    const spec = ['wood', 'brick', 'wool', 'grain', 'ore'], extra = ['wool', 'grain', 'ore', 'wood', 'brick'];
    const nSpec = Math.min(harbors.length, 5 + Math.max(0, Math.round((harbors.length - 10) * 0.6)));
    const types = shuffle(spec.concat(extra).slice(0, nSpec).concat(Array(Math.max(0, harbors.length - nSpec)).fill('any')), rand);
    harbors.forEach((h, i) => { h.type = types[i]; });
    const des = GEO.land.find(i => terrain[i] === 'desert');
    const robber = des === undefined ? -1 : des; // im Nebel startet der Räuber neben dem Brett
    const route = pirateRoute(harbors.map(h => h.sea), terrain);
    const pirate = route.length ? route[0] : -1;
    const fogStack = fog ? shuffle(bag(M.isl), rand) : [];
    const fogChips = fog ? shuffle(chipPool(fogStack.filter(t => t !== 'gold' && t !== 'desert').length), rand) : [];
    const goldChips = shuffle(GOLD_NUMS.slice(), rand);
    return { terrain, num, harbors, robber, pirate, fogStack, fogChips, goldChips, route };
  }
  const HARBORS_ALL = ['any', 'any', 'wood', 'brick', 'wool', 'grain', 'ore', 'any', 'wool'];
  function genBoard(seed, fair, layout) {
    if (layout) useLayout(layout);
    if (LAYOUTS[GEO.id].sea) return genSeaBoard(seed, fair);
    const M = GEO.mat;
    const TERRAINS = [].concat(...Object.keys(M.terrains).map(t => Array(M.terrains[t]).fill(t)));
    const CHIPS = M.chips, HARBORS = M.harbors;
    const rand = mulberry(seed);
    const terrain = GEO.H.map(h => (h.land ? null : 'sea'));
    const num = GEO.H.map(() => 0);
    let ok = false, tries = 0;
    while (!ok && tries < 20000) {
      if (tries % 200 === 0) {
        const ts = shuffle(TERRAINS.slice(), rand);
        GEO.land.forEach((hi, k) => { terrain[hi] = ts[k]; });
      }
      const cs = shuffle(CHIPS.slice(), rand); let k = 0;
      GEO.land.forEach(hi => { num[hi] = terrain[hi] === 'desert' ? 0 : cs[k++]; });
      ok = boardOk(terrain, num, fair) && !GEO.land.some(i => terrain[i] === 'desert' && GEO.H[i].nb.some(j => terrain[j] === 'desert')); tries++;
    }
    // Häfen: 9 Meerfelder (jedes zweite im Ring), je eine Küstenkante, keine gemeinsamen Ecken
    let harbors = null;
    for (let t = 0; t < 2000 && !harbors; t++) {
      const off = Math.floor(rand() * 2);
      const picks = GEO.sea.filter((_, i) => i % 2 === off);
      const used = new Set(); const hs = []; let bad = false;
      for (const si of picks) {
        const opts = GEO.coast[si].filter(e => !used.has(GEO.E[e].a) && !used.has(GEO.E[e].b));
        if (!opts.length) { bad = true; break; }
        const e = opts[Math.floor(rand() * opts.length)];
        used.add(GEO.E[e].a); used.add(GEO.E[e].b);
        // auch Nachbarecken sperren, damit Häfen nicht direkt aneinander kleben
        GEO.V[GEO.E[e].a].adj.forEach(v => used.add(v)); GEO.V[GEO.E[e].b].adj.forEach(v => used.add(v));
        hs.push({ sea: si, e });
      }
      if (!bad) harbors = hs;
    }
    const types = shuffle(HARBORS.slice(), rand);
    harbors.forEach((h, i) => { h.type = types[i]; });
    const robber = GEO.land.find(i => terrain[i] === 'desert');
    return { terrain, num, harbors, robber };
  }

  /* ---------- Hilfen ---------- */
  const zero = () => ({ wood: 0, brick: 0, wool: 0, grain: 0, ore: 0 });
  const total = r => RES.reduce((a, k) => a + (r[k] || 0), 0);
  const canPay = (r, c) => Object.keys(c).every(k => (r[k] || 0) >= c[k]);
  function pay(s, p, c) { for (const k in c) { s.players[p].res[k] -= c[k]; s.bank[k] += c[k]; } }
  const clone = o => JSON.parse(JSON.stringify(o));
  const other = (e, v) => (GEO.E[e].a === v ? GEO.E[e].b : GEO.E[e].a);

  function log(s, msg) { s.log.push({ n: ++s.logN, m: msg, t: s._now || 0 }); if (s.log.length > 120) s.log.shift(); }
  function event(s, ev) { ev.id = ++s.evN; s.ev = ev; s.evs.push(ev); if (s.evs.length > 12) s.evs.shift(); chron(s, ev); }
  // Kompakte Chronik für den Rückblick: [Zug, Spieler, Art, Wert]
  function chron(s, ev) {
    const c = s.chron || (s.chron = []), t = s.turnNo;
    if (ev.k === 'build' && ev.what === 'ship') c.push([t, ev.p, 'b', ev.id + ':' + ev.h]);
    else if (ev.k === 'build' && ev.what === 'shipmove') c.push([t, ev.p, 'm', ev.id + ':' + ev.h]);
    else if (ev.k === 'build' && ev.what === 'shipland') c.push([t, ev.p, 'u', ev.id]);
    else if (ev.k === 'pirate') c.push([t, -1, 'P', ev.h]);
    else if (ev.k === 'build') c.push([t, ev.p, ev.what === 'road' ? 'r' : ev.what === 'city' ? 'c' : 's', ev.what === 'road' ? ev.e : ev.v]);
    else if (ev.k === 'dice' && !ev.order) c.push([t, ev.p, 'd', ev.d[0] + ev.d[1]]);
    else if (ev.k === 'robber') c.push([t, ev.p, 'R', ev.h]);
    else if (ev.k === 'evcard') c.push([t, -1, 'e', ev.card]);
    else if (ev.k === 'special') c.push([t, ev.p, ev.what === 'army' ? 'A' : ev.what === 'explorer' ? 'X' : 'L', 0]);
    else if (ev.k === 'win') c.push([t, ev.p, 'W', 0]);
  }

  /* ---------- Spiel anlegen ---------- */
  // players: [{id,name,color,bot}] in Sitzreihenfolge; opts siehe defaultOpts
  function defaultOpts() {
    return { vp: 10, fairBoard: true, fairDice: false, friendly: false, timer: 0, tips: true, xmas: false, mode: 'island', size: 'normal', scen: 'inseln', extraBuild: true, events: 0, seven: 0.5 };
  }
  function createGame(players, opts, seed) {
    opts = Object.assign(defaultOpts(), opts || {});
    seed = (seed >>> 0) || 1;
    const layout = opts.mode === 'sea' ? 'sea_' + (opts.scen === 'nebel' ? 'nebel' : 'inseln') + '_' + (opts.size === 'big' ? 'big' : 'normal') : (opts.size === 'big' ? 'big' : 'normal');
    if (opts.mode === 'sea' && opts.vp === 10) opts.vp = LAYOUTS[layout].mat.vp;
    useLayout(layout);
    const M = GEO.mat;
    const board = genBoard(seed, opts.fairBoard);
    const s = {
      v: 1, seed, rs: seed ^ 0x9e3779b9, opts, layout, board,
      players: players.map((p, i) => ({
        id: p.id, name: p.name, color: p.color, bot: !!p.bot, level: p.level || 'normal', seat: i,
        res: zero(), dev: [], knights: 0, roadLen: 0, disc: []
      })),
      bld: {}, roads: {}, fleet: LAYOUTS[layout].sea ? [] : undefined, fleetN: 0, explorer: null,
      bank: { wood: M.bank, brick: M.bank, wool: M.bank, grain: M.bank, ore: M.bank },
      devDeck: [], phase: 'order',
      order: { buckets: [players.map((_, i) => i)], pending: players.map((_, i) => i), rolls: {}, hist: {} },
      turnOrder: [], setup: null, cur: null, turn: null, turnNo: 0,
      longest: null, army: null, trade: null, winner: null, undo: null,
      log: [], logN: 0, ev: null, evs: [], evN: 0, diceDeck: [],
      twoP: players.length === 2,
      stats: { dice: Array(13).fill(0), got: players.map(() => 0), stole: players.map(() => 0), lost: players.map(() => 0), vpHist: [], start: 0, end: 0, builds: players.map(() => 0) }
    };
    const deck = [].concat(...Object.keys(M.dev).map(t => Array(M.dev[t]).fill(t)));
    s.devDeck = shuffle(deck, () => rnd(s));
    log(s, 'Neue Insel entdeckt! Würfelt aus, wer beginnt.');
    return s;
  }

  /* ---------- Siegpunkte ---------- */
  function vpOf(s, p, hidden) { useS(s);
    let n = 0;
    for (const v in s.bld) { const b = s.bld[v]; if (b.p === p) n += b.city ? 2 : 1; }
    if (s.longest === p) n += 2;
    if (s.army === p) n += 2;
    if (s.explorer === p) n += 2;
    if (hidden) n += s.players[p].dev.filter(d => d.t === 'vp').length;
    return n;
  }
  const countPieces = (s, p, kind) => kind === 'road' ? Object.values(s.roads).filter(x => x === p).length
    : kind === 'ship' ? (s.fleet || []).filter(b => b.p === p).length
    : Object.values(s.bld).filter(b => b.p === p && (kind === 'city' ? b.city : !b.city)).length;

  /* ---------- Bauregeln ---------- */
  function vertexFreeByDistance(s, v) {
    if (s.bld[v]) return false;
    return GEO.V[v].adj.every(a => !s.bld[a]);
  }
  function isLandHex(s, h) { const t = s.board.terrain[h]; return !!t && t !== 'sea' && t !== 'fog'; }
  function canSettleAt(s, p, v, setup) {
    if (!vertexFreeByDistance(s, v)) return false;
    if (!GEO.V[v].hexes.some(h => isLandHex(s, h))) return false;
    if (setup) return !s.fleet || GEO.V[v].hexes.some(h => GEO.H[h].home && isLandHex(s, h));
    return GEO.V[v].edges.some(e => s.roads[e] === p) || landingShip(s, p, v) >= 0;
  }
  /* ---------- Expeditionsschiffe (Seefahrt) ---------- */
  // Ein Schiff steht auf einem Meerfeld, fährt bis zu 3 Felder pro Zug und bringt Siedler an jede Küste seines Feldes.
  const SHIP_STEPS = 3;
  const hexVs = h => GEO.H[h].v.filter(v => v !== undefined);
  function seaFree(s, h) { return s.board.terrain[h] === 'sea' && h !== s.board.pirate && !s.fleet.some(b => b.h === h); }
  function landingShip(s, p, v) { return s.fleet ? s.fleet.findIndex(b => b.p === p && hexVs(b.h).includes(v)) : -1; }
  function shipBuildSpots(s, p) { useS(s);
    if (!s.fleet) return [];
    // nur an einem Hafen, an dem man eine Siedlung oder Stadt besitzt
    const hv = new Set();
    for (const hb of s.board.harbors) { const E = GEO.E[hb.e]; for (const v of [E.a, E.b]) if (s.bld[v] && s.bld[v].p === p) hv.add(v); }
    if (!hv.size) return [];
    return GEO.H.map((x, i) => i).filter(h => seaFree(s, h) && hexVs(h).some(v => hv.has(v)));
  }
  function shipReach(s, id) { useS(s);
    const b = s.fleet && s.fleet.find(x => x.id === id); if (!b) return {};
    const left = SHIP_STEPS - ((s.turn && s.turn.shipSteps && s.turn.shipSteps[id]) || 0);
    const dist = { [b.h]: 0 }, q = [b.h];
    while (q.length) {
      const h = q.shift(); if (dist[h] >= left) continue;
      for (const n of GEO.H[h].nb) { if (dist[n] !== undefined || s.board.terrain[n] !== 'sea' || n === s.board.pirate) continue; dist[n] = dist[h] + 1; q.push(n); }
    }
    delete dist[b.h];
    for (const k in dist) if (s.fleet.some(x => x.h === +k)) delete dist[k];
    return dist;
  }
  function movableShips(s, p) { useS(s);
    if (!s.fleet) return [];
    return s.fleet.filter(b => b.p === p && Object.keys(shipReach(s, b.id)).length).map(b => b.id);
  }
  // Nebel: Sobald ein Schiff neben einer verborgenen Insel steht, wird die ganze Insel aufgedeckt (+1 Rohstoff).
  function revealNear(s, p, h) {
    for (const n of [h].concat(GEO.H[h].nb)) {
      if (s.board.terrain[n] !== 'fog') continue;
      const k = GEO.H[n].isl, hexes = GEO.land.filter(i => GEO.H[i].isl === k && s.board.terrain[i] === 'fog');
      let r = null;
      const seen = {};
      for (const i of hexes) {
        const st = s.board.fogStack; let j = st.length - 1;
        while (j > 0 && (seen[st[j]] || 0) >= 2) j--; // höchstens 2× derselbe Typ pro Insel
        const t = st.length ? st.splice(j, 1)[0] : 'forest'; seen[t] = (seen[t] || 0) + 1;
        s.board.terrain[i] = t;
        s.board.num[i] = t === 'desert' ? 0 : t === 'gold' ? (s.board.goldChips.pop() || 12) : (s.board.fogChips.pop() || 6);
        if (t === 'desert' && !(s.board.robber >= 0)) s.board.robber = i;
        if (!r && t !== 'desert') r = t === 'gold' ? RES.slice().sort((a, b) => s.players[p].res[a] - s.players[p].res[b])[0] : TERRAIN_RES[t];
        event(s, { k: 'reveal', h: i, t, p });
      }
      if (r && s.bank[r] > 0) { s.bank[r]--; s.players[p].res[r]++; s.stats.got[p]++; }
      log(s, '{p' + p + '} entdeckt eine neue Insel' + (r ? ' und erhält 1× {r:' + r + '}' : '') + '.');
    }
  }
  /* ---------- Entdecker-Bonus: meiste Inseln mit eigenem Gebäude ---------- */
  function islandsOf(s, p) { useS(s);
    const set = new Set();
    for (const v in s.bld) { if (s.bld[v].p !== p) continue; for (const h of GEO.V[v].hexes) { const k = GEO.H[h].isl; if (k > 0) set.add(k); } }
    return set.size;
  }
  function updateExplorer(s) {
    const L = s.players.map((pl, i) => islandsOf(s, i));
    L.forEach((l, i) => { s.players[i].isl = l; });
    const max = Math.max(...L), h = s.explorer == null ? null : s.explorer;
    let nh = null;
    if (max >= 3) { const lead = L.map((l, i) => i).filter(i => L[i] === max); nh = lead.length === 1 ? lead[0] : (h !== null && lead.includes(h) ? h : null); }
    if (nh !== h && nh !== null) {
      s.explorer = nh;
      log(s, '{p' + nh + '} erhält den Entdecker-Bonus (' + L[nh] + ' Inseln) +2.');
      event(s, { k: 'special', what: 'explorer', p: nh });
    }
  }
  function canRoadAt(s, p, e, fromV) {
    if (s.roads[e] !== undefined) return false;
    const E = GEO.E[e];
    // Strasse muss mindestens ein Landfeld berühren (zwischen zwei Meerfeldern unzulässig)
    if (!E.hexes.some(h => isLandHex(s, h))) return false;
    if (fromV !== undefined) return E.a === fromV || E.b === fromV;
    for (const v of [E.a, E.b]) {
      const b = s.bld[v];
      if (b && b.p === p) return true;
      if (b && b.p !== p) continue; // fremde Siedlung blockiert Durchgang
      if (GEO.V[v].edges.some(x => x !== e && s.roads[x] === p)) return true;
    }
    return false;
  }
  function legalSettlements(s, p, setup) { useS(s);
    const out = []; for (let v = 0; v < GEO.V.length; v++) if (canSettleAt(s, p, v, setup)) out.push(v); return out;
  }
  function legalRoads(s, p, fromV) { useS(s);
    const out = []; for (let e = 0; e < GEO.E.length; e++) if (canRoadAt(s, p, e, fromV)) out.push(e); return out;
  }
  function legalCities(s, p) { return Object.keys(s.bld).map(Number).filter(v => s.bld[v].p === p && !s.bld[v].city); }

  /* ---------- Längste Handelsstrasse ---------- */
  function longestFor(s, p) { useS(s);
    let best = 0;
    const kind = e => s.roads[e] === p ? 'r' : null;
    const mine = Object.keys(s.roads).map(Number).filter(e => s.roads[e] === p);
    if (!mine.length) return 0;
    const blocked = v => { const b = s.bld[v]; return !!b && b.p !== p; };
    const own = v => { const b = s.bld[v]; return !!b && b.p === p; };
    const used = new Set();
    function dfs(v, len, k) {
      if (len > best) best = len;
      if (len > 0 && blocked(v)) return;
      for (const e of GEO.V[v].edges) {
        const ke = kind(e);
        if (!ke || used.has(e)) continue;
        used.add(e); dfs(other(e, v), len + 1, ke); used.delete(e);
      }
    }
    for (const e of mine) { dfs(GEO.E[e].a, 0, null); dfs(GEO.E[e].b, 0, null); }
    return best;
  }
  function updateLongest(s) {
    if (s.fleet) { s.players.forEach((pl, i) => { pl.roadLen = longestFor(s, i); }); updateExplorer(s); return; } // Seefahrt: Entdecker statt Handelsstrasse
    const prev = s.players.map(pl => pl.roadLen);
    const L = s.players.map((pl, i) => longestFor(s, i));
    L.forEach((l, i) => { s.players[i].roadLen = l; });
    const max = Math.max(...L);
    const h = s.longest;
    let nh;
    if (max < 5) nh = null;
    else {
      const leaders = L.map((l, i) => i).filter(i => L[i] === max);
      if (leaders.length === 1) nh = leaders[0];
      else if (h !== null && leaders.includes(h) && L[h] >= prev[h]) nh = h; // Gleichzug durch Ausbau: Besitzer behält
      else if (h === null) nh = null;
      else nh = null; // nach Unterbrechung Gleichstand: Karte wird beiseitegelegt
    }
    if (nh !== h) {
      s.longest = nh;
      if (nh === null) log(s, 'Die Längste Handelsstrasse wird beiseitegelegt.');
      else log(s, '{p' + nh + '} erhält die Längste Handelsstrasse (' + L[nh] + ').');
      event(s, { k: 'special', what: 'road', p: nh });
    }
  }

  /* ---------- Wer ist gerade gefordert? ---------- */
  function actor(s) { useS(s);
    if (s.phase === 'order') return s.order.pending[0];
    if (s.phase === 'setup') return s.setup.seq[s.setup.i].p;
    if (s.phase === 'turn') {
      if (s.turn.mode === 'discard') return s.turn.discard[0].p;
      if (s.turn.mode === 'sbp') return s.turn.sbp[0];
      if (s.turn.mode === 'gold') return s.turn.gold[0].p;
      return s.cur;
    }
    return null;
  }

  /* ---------- Würfel ---------- */
  function rollDice(s) {
    const d = rollDice1(s), k = s.opts.seven == null ? 1 : +s.opts.seven;
    if (d[0] + d[1] === 7 && k < 1 && rnd(s) >= k) return rollDice1(s); // „Die 7 seltener“: eine 7 wird teilweise neu gewürfelt
    return d;
  }
  function rollDice1(s) {
    if (s.opts.fairDice) {
      if (s.diceDeck.length < 6) {
        const d = []; for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) d.push([a, b]);
        s.diceDeck = shuffle(d, () => rnd(s));
      }
      return s.diceDeck.pop();
    }
    return [1 + Math.floor(rnd(s) * 6), 1 + Math.floor(rnd(s) * 6)];
  }

  /* ---------- Aktionen ---------- */
  function err(m) { const e = new Error(m); e.rule = true; throw e; }

  function apply(s0, p, a, now) { useS(s0);
    const s = clone(s0);
    now = now || Date.now();
    s._now = now;
    const keepUndo = a.type === 'undo';
    const undoable = ['buildRoad', 'buildSettlement', 'buildCity'].includes(a.type) && s.phase === 'turn' && s.turn.mode === 'main';
    const before = undoable ? Object.assign(clone(s0), { undo: null }) : null;
    if (actor(s) !== p) err('Du bist gerade nicht dran.');
    const fn = ACTIONS[a.type];
    if (!fn) err('Unbekannte Aktion');
    fn(s, p, a, now);
    if (!keepUndo) s.undo = before ? { p, state: before } : null;
    // Sieg prüfen (nur Spieler am Zug kann gewinnen)
    if (s.phase === 'turn' && s.winner === null) {
      const c = s.cur;
      if (vpOf(s, c, true) >= s.opts.vp) {
        s.winner = c; s.phase = 'end'; s.stats.end = now; s.undo = null;
        pushVpHist(s);
        log(s, '🏆 {p' + c + '} gewinnt mit ' + vpOf(s, c, true) + ' Siegpunkten!');
        event(s, { k: 'win', p: c });
      }
    }
    if (s.phase === 'turn' && s.opts.timer && (a.type === 'endTurn' || a.type === 'setupRoad')) s.deadline = now + s.opts.timer * 1000;
    s.v = s0.v + 1;
    return s;
  }

  function pushVpHist(s) { s.stats.vpHist.push(s.players.map((_, i) => vpOf(s, i, true))); }

  const ACTIONS = {
    /* Startreihenfolge */
    orderRoll(s, p, a, now) {
      if (s.phase !== 'order') err('Falsche Phase');
      const d = [1 + Math.floor(rnd(s) * 6), 1 + Math.floor(rnd(s) * 6)];
      const sum = d[0] + d[1];
      s.order.rolls[p] = sum;
      (s.order.hist[p] = s.order.hist[p] || []).push(sum);
      s.order.pending.shift();
      log(s, '{p' + p + '} würfelt ' + sum + ' für die Startreihenfolge.');
      event(s, { k: 'dice', p, d, order: true });
      if (!s.order.pending.length) {
        // Gruppe mit Gleichstand aufteilen
        const bi = s.order.buckets.findIndex(b => b.length > 1);
        const b = s.order.buckets[bi];
        const sums = [...new Set(b.map(x => s.order.rolls[x]))].sort((x, y) => y - x);
        const parts = sums.map(sm => b.filter(x => s.order.rolls[x] === sm));
        s.order.buckets.splice(bi, 1, ...parts);
        const next = s.order.buckets.find(bb => bb.length > 1);
        if (next) {
          s.order.pending = next.slice();
          log(s, 'Gleichstand! ' + next.map(x => '{p' + x + '}').join(' und ') + ' würfeln nochmals.');
        } else {
          s.turnOrder = s.order.buckets.map(bb => bb[0]);
          log(s, 'Reihenfolge: ' + s.turnOrder.map(x => '{p' + x + '}').join(' → '));
          startSetup(s, now);
        }
      }
    },
    setupSettle(s, p, a) {
      if (s.phase !== 'setup' || s.setup.stage !== 'settle') err('Falsche Phase');
      const step = s.setup.seq[s.setup.i];
      if (!canSettleAt(s, step.owner === 'N' ? -9 : p, a.v, true)) err('Hier darf keine Siedlung stehen (Abstandsregel).');
      const owner = step.owner === 'N' ? 'N' : p;
      s.bld[a.v] = { p: owner, city: false };
      s.setup.stage = 'road'; s.setup.lastV = a.v;
      event(s, { k: 'build', what: 'settlement', v: a.v, p: owner });
      log(s, '{p' + p + '} gründet eine Siedlung.');
      if (owner !== 'N') { // Hausregel (gewünscht): jede Startsiedlung bringt sofort je 1 Rohstoff pro angrenzendem Landfeld
        const gain = zero();
        for (const h of GEO.V[a.v].hexes) {
          let r = TERRAIN_RES[s.board.terrain[h]];
          if (s.board.terrain[h] === 'gold') r = RES.slice().sort((x, y) => (s.players[p].res[x] + gain[x]) - (s.players[p].res[y] + gain[y]))[0];
          if (r && s.bank[r] > 0) { gain[r]++; s.bank[r]--; s.players[p].res[r]++; }
        }
        s.stats.got[p] += total(gain);
        event(s, { k: 'prod', gains: { [p]: gain }, hexes: GEO.V[a.v].hexes.slice(), start: true });
        log(s, '{p' + p + '} erhält Startrohstoffe: ' + fmtRes(gain) + '.');
      }
    },
    setupRoad(s, p, a, now) {
      if (s.phase !== 'setup' || s.setup.stage !== 'road') err('Falsche Phase');
      const step = s.setup.seq[s.setup.i];
      const owner = step.owner === 'N' ? 'N' : p;
      if (!canRoadAt(s, owner, a.e, s.setup.lastV)) err('Die Strasse muss an die neue Siedlung anschliessen.');
      s.roads[a.e] = owner;
      event(s, { k: 'build', what: 'road', e: a.e, p: owner });
      s.setup.i++; s.setup.stage = 'settle'; s.setup.lastV = null;
      if (s.setup.i >= s.setup.seq.length) {
        s.phase = 'turn'; s.turnNo = 1; s.cur = s.turnOrder[0];
        s.turn = newTurn(); s.stats.start = now; pushVpHist(s); drawEvent(s);
        updateLongest(s);
        log(s, 'Die Gründung ist abgeschlossen. {p' + s.cur + '} beginnt!');
        event(s, { k: 'turn', p: s.cur });
      }
    },

    /* Normaler Zug */
    roll(s, p) {
      needMain(s); if (s.turn.rolled) err('Schon gewürfelt.');
      const d = rollDice(s), sum = d[0] + d[1];
      s.turn.rolled = true; s.turn.dice = d; s.stats.dice[sum]++;
      log(s, '{p' + p + '} würfelt ' + sum + '.');
      event(s, { k: 'dice', p, d });
      if (sum === 7) {
        const q = [];
        const ord = s.turnOrder.slice(s.turnOrder.indexOf(p)).concat(s.turnOrder.slice(0, s.turnOrder.indexOf(p)));
        for (const i of ord) { const t = total(s.players[i].res); if (t > 7) q.push({ p: i, n: Math.floor(t / 2) }); }
        if (q.length) { s.turn.mode = 'discard'; s.turn.discard = q; log(s, 'Die 7! ' + q.map(x => '{p' + x.p + '}').join(', ') + ' müssen Karten abgeben.'); }
        else { s.turn.mode = 'robber'; log(s, 'Die 7! {p' + p + '} versetzt den Räuber.'); }
        return;
      }
      produce(s, sum);
    },
    discard(s, p, a) {
      if (s.phase !== 'turn' || s.turn.mode !== 'discard') err('Falsche Phase');
      const need = s.turn.discard[0];
      const c = a.cards || {};
      if (total(c) !== need.n) err('Du musst genau ' + need.n + ' Karten abgeben.');
      if (!canPay(s.players[p].res, c)) err('So viele Karten hast du nicht.');
      pay(s, p, c);
      log(s, '{p' + p + '} gibt ' + need.n + ' Karten ab.');
      s.turn.discard.shift();
      if (!s.turn.discard.length) { s.turn.mode = 'robber'; delete s.turn.discard; }
    },
    moveRobber(s, p, a) {
      if (s.phase !== 'turn' || s.turn.mode !== 'robber') err('Falsche Phase');
      const legal = robberTargets(s, p);
      if (!legal.includes(a.h)) err('Dorthin darf der Räuber nicht.');
      s.board.robber = a.h;
      event(s, { k: 'robber', h: a.h, p });
      const vict = stealTargets(s, p, a.h);
      log(s, '{p' + p + '} versetzt den Räuber.');
      if (vict.length && evOn(s, 'mercy')) log(s, 'Der gnädige Räuber stiehlt diese Runde nichts.');
      if (vict.length === 0 || evOn(s, 'mercy')) s.turn.mode = 'main';
      else { s.turn.mode = 'steal'; s.turn.victims = vict; } // Opfer (auch nur eines) zieht man selbst verdeckt
    },
    steal(s, p, a) {
      if (s.phase !== 'turn' || s.turn.mode !== 'steal') err('Falsche Phase');
      if (!s.turn.victims.includes(a.victim)) err('Ungültig');
      doSteal(s, p, a.victim, a.pick); s.turn.mode = 'main'; delete s.turn.victims;
    },
    buildRoad(s, p, a) {
      const free = s.phase === 'turn' && s.turn.mode === 'roadBuilding';
      if (!free) { needBuild(s); needRolled(s); }
      if (countPieces(s, p, 'road') >= LIMIT.road) err('Keine Strassen mehr im Vorrat.');
      if (!canRoadAt(s, p, a.e)) err('Hier kann keine Strasse gebaut werden.');
      if (!free) { const c = costOf(s, 'road'); if (!canPay(s.players[p].res, c)) err('Nicht genug Rohstoffe.'); pay(s, p, c); }
      s.roads[a.e] = p; s.stats.builds[p]++;
      event(s, { k: 'build', what: 'road', e: a.e, p });
      log(s, '{p' + p + '} baut eine Strasse' + (free ? ' (gratis).' : '.'));
      if (free) {
        s.turn.freeRoads--;
        if (s.turn.freeRoads <= 0 || !legalRoads(s, p).length || countPieces(s, p, 'road') >= LIMIT.road) { s.turn.mode = 'main'; delete s.turn.freeRoads; }
      }
      updateLongest(s);
    },
    buildShip(s, p, a) {
      needBuild(s); needRolled(s);
      if (!s.fleet) err('Schiffe gibt es nur im Seefahrt-Modus.');
      if (countPieces(s, p, 'ship') >= LIMIT.ship) err('Keine Schiffe mehr im Vorrat.');
      if (!shipBuildSpots(s, p).includes(a.h)) err('Schiffe werden an einem Hafen gebaut, an dem du eine Siedlung oder Stadt hast.');
      const c = costOf(s, 'ship'); if (!canPay(s.players[p].res, c)) err('Nicht genug Rohstoffe.');
      pay(s, p, c); const id = ++s.fleetN; s.fleet.push({ id, p, h: a.h }); s.stats.builds[p]++;
      event(s, { k: 'build', what: 'ship', h: a.h, id, p });
      log(s, '{p' + p + '} baut ein Expeditionsschiff.');
      revealNear(s, p, a.h);
    },
    moveShip(s, p, a) {
      needMain(s); needRolled(s);
      const b = s.fleet && s.fleet.find(x => x.id === a.id);
      if (!b || b.p !== p) err('Das ist nicht dein Schiff.');
      const d = shipReach(s, a.id)[a.to];
      if (!d) err('So weit kommt das Schiff nicht (höchstens ' + SHIP_STEPS + ' Felder pro Zug, nur übers offene Meer).');
      const from = b.h; b.h = a.to;
      const st = s.turn.shipSteps || (s.turn.shipSteps = {}); st[a.id] = (st[a.id] || 0) + d;
      event(s, { k: 'build', what: 'shipmove', h: a.to, from, id: a.id, p });
      log(s, '{p' + p + '} segelt mit dem Expeditionsschiff ' + d + ' Feld' + (d > 1 ? 'er' : '') + ' weit.');
      revealNear(s, p, a.to);
    },
    pickGold(s, p, a) {
      if (s.phase !== 'turn' || s.turn.mode !== 'gold') err('Falsche Phase');
      const need = s.turn.gold[0], c = cleanRes(a.res);
      if (total(c) !== need.n) err('Wähle genau ' + need.n + ' Rohstoff(e).');
      for (const r of RES) if (c[r] > s.bank[r]) err('So viel ' + RES_DE[r] + ' hat die Bank nicht mehr.');
      for (const r of RES) { s.bank[r] -= c[r]; s.players[p].res[r] += c[r]; s.stats.got[p] += c[r]; }
      log(s, '{p' + p + '} nimmt aus dem Goldfluss: ' + fmtRes(c) + '.');
      event(s, { k: 'prod', gains: { [p]: c }, hexes: [], start: true });
      s.turn.gold.shift();
      if (!s.turn.gold.length) { delete s.turn.gold; s.turn.mode = s.turn.afterGold || 'main'; delete s.turn.afterGold; }
    },
    endRoadBuilding(s, p) {
      if (s.phase !== 'turn' || s.turn.mode !== 'roadBuilding') err('Falsche Phase');
      s.turn.mode = 'main'; delete s.turn.freeRoads;
    },
    buildSettlement(s, p, a) {
      needBuild(s); needRolled(s);
      if (countPieces(s, p, 'settlement') >= LIMIT.settlement) err('Keine Siedlungen mehr im Vorrat.');
      if (!canSettleAt(s, p, a.v, false)) err('Hier darf keine Siedlung stehen.');
      if (!canPay(s.players[p].res, COST.settlement)) err('Nicht genug Rohstoffe.');
      const byRoad = GEO.V[a.v].edges.some(e => s.roads[e] === p), si = byRoad ? -1 : landingShip(s, p, a.v);
      pay(s, p, COST.settlement); s.bld[a.v] = { p, city: false }; s.stats.builds[p]++;
      log(s, '{p' + p + '} baut eine Siedlung.');
      event(s, { k: 'build', what: 'settlement', v: a.v, p });
      if (si >= 0) {
        const sh = s.fleet.splice(si, 1)[0];
        log(s, 'Die Siedler gehen an Land – das Schiff von {p' + p + '} ist verbraucht.');
        event(s, { k: 'build', what: 'shipland', h: sh.h, id: sh.id, p });
      }
      updateLongest(s);
    },
    buildCity(s, p, a) {
      needBuild(s); needRolled(s);
      const b = s.bld[a.v];
      if (!b || b.p !== p || b.city) err('Nur eigene Siedlungen können zur Stadt werden.');
      if (countPieces(s, p, 'city') >= LIMIT.city) err('Keine Städte mehr im Vorrat.');
      if (!canPay(s.players[p].res, COST.city)) err('Nicht genug Rohstoffe.');
      pay(s, p, COST.city); b.city = true; s.stats.builds[p]++;
      log(s, '{p' + p + '} baut eine Stadt.');
      event(s, { k: 'build', what: 'city', v: a.v, p });
    },
    buyDev(s, p) {
      needBuild(s); needRolled(s);
      if (!s.devDeck.length) err('Keine Entwicklungskarten mehr.');
      if (!canPay(s.players[p].res, COST.dev)) err('Nicht genug Rohstoffe.');
      pay(s, p, COST.dev);
      const t = s.devDeck.pop();
      s.players[p].dev.push({ t, turn: s.turnNo });
      log(s, '{p' + p + '} kauft eine Entwicklungskarte.');
      event(s, { k: 'dev', p, t });
    },
    playDev(s, p, a) {
      if (s.phase !== 'turn' || s.turn.mode !== 'main') err('Jetzt nicht möglich.');
      if (s.turn.devPlayed) err('Pro Zug nur eine Entwicklungskarte.');
      const pl = s.players[p];
      const idx = pl.dev.findIndex(d => d.t === a.t && d.turn !== s.turnNo);
      if (a.t === 'vp') err('Siegpunktkarten bleiben verdeckt.');
      if (idx < 0) err(pl.dev.some(d => d.t === a.t) ? 'Diese Karte hast du erst in diesem Zug gekauft.' : 'Diese Karte hast du nicht.');
      if ((a.t === 'road' || a.t === 'yop' || a.t === 'mono') && false) needRolled(s);
      pl.dev.splice(idx, 1); s.turn.devPlayed = true;
      if (a.t === 'knight') {
        pl.knights++;
        log(s, '{p' + p + '} spielt einen Ritter.');
        event(s, { k: 'play', p, t: 'knight' });
        if (pl.knights >= 3 && (s.army === null || pl.knights > s.players[s.army].knights) && s.army !== p) {
          s.army = p; log(s, '{p' + p + '} erhält die Grösste Rittermacht.');
          event(s, { k: 'special', what: 'army', p });
        }
        s.turn.mode = 'robber';
      } else if (a.t === 'road') {
        log(s, '{p' + p + '} spielt Strassenbau.');
        event(s, { k: 'play', p, t: 'road' });
        const left = LIMIT.road - countPieces(s, p, 'road');
        if (left > 0 && legalRoads(s, p).length) { s.turn.mode = 'roadBuilding'; s.turn.freeRoads = Math.min(2, left); }
      } else if (a.t === 'yop') {
        const want = a.res || [];
        if (want.length !== 2 || !want.every(r => RES.includes(r))) err('Wähle 2 Rohstoffe.');
        const g = zero();
        for (const r of want) if (s.bank[r] > 0) { s.bank[r]--; pl.res[r]++; g[r]++; }
        log(s, '{p' + p + '} spielt Erfindung: ' + fmtRes(g) + '.');
        event(s, { k: 'play', p, t: 'yop' });
      } else if (a.t === 'mono') {
        const r = a.res; if (!RES.includes(r)) err('Wähle einen Rohstoff.');
        let n = 0;
        s.players.forEach((o, i) => { if (i !== p) { n += o.res[r]; pl.res[r] += o.res[r]; o.res[r] = 0; } });
        log(s, '{p' + p + '} spielt Monopol auf ' + RES_DE[r] + ' und erhält ' + n + ' Karten.');
        event(s, { k: 'play', p, t: 'mono', res: r, n });
      }
    },
    bankTrade(s, p, a) {
      needMain(s); needRolled(s);
      const { give, get } = a;
      if (!RES.includes(give) || !RES.includes(get) || give === get) err('Ungültiger Tausch');
      const ratio = bankRatio(s, p, give);
      if (s.players[p].res[give] < ratio) err('Du brauchst ' + ratio + '× ' + RES_DE[give] + '.');
      if (s.bank[get] < 1) err('Die Bank hat kein ' + RES_DE[get] + ' mehr.');
      s.players[p].res[give] -= ratio; s.bank[give] += ratio; s.bank[get]--; s.players[p].res[get]++;
      s.turn.bankTrades = (s.turn.bankTrades || 0) + 1;
      log(s, '{p' + p + '} tauscht ' + ratio + '× {r:' + give + '} gegen 1× {r:' + get + '} mit der Bank.');
    },
    offer(s, p, a) {
      needMain(s); needRolled(s);
      const give = cleanRes(a.give), get = cleanRes(a.get);
      if (!total(give) || !total(get)) err('Gib und verlange mindestens eine Karte.');
      if (!canPay(s.players[p].res, give)) err('So viele Karten hast du nicht.');
      s.trade = { id: (s.trade ? s.trade.id : 0) + 1 + Math.floor(rnd(s) * 1000), from: p, give, get, to: a.to == null ? null : a.to };
      log(s, '{p' + p + '} bietet ' + fmtRes(give) + ' für ' + fmtRes(get) + '.');
    },
    cancelOffer(s) { s.trade = null; },
    acceptOffer(s, p, a) {
      // a: {with, give, get} aus Sicht des aktiven Spielers (give = was der aktive Spieler abgibt)
      needMain(s); needRolled(s);
      const o = a.with; if (o === p || !s.players[o]) err('Ungültig');
      const give = cleanRes(a.give), get = cleanRes(a.get);
      if (!total(give) || !total(get)) err('Leerer Handel');
      if (!canPay(s.players[p].res, give)) err('Dir fehlen Karten für diesen Handel.');
      if (!canPay(s.players[o].res, get)) err('{p' + o + '} hat die Karten nicht mehr.');
      for (const r of RES) { s.players[p].res[r] += get[r] - give[r]; s.players[o].res[r] += give[r] - get[r]; }
      s.trade = null;
      log(s, '{p' + p + '} handelt mit {p' + o + '}: ' + fmtRes(give) + ' gegen ' + fmtRes(get) + '.');
      event(s, { k: 'trade', p, o });
    },
    undo(s, p) {
      if (!s.undo || s.undo.p !== p) err('Nichts rückgängig zu machen.');
      const prev = s.undo.state;
      for (const k of Object.keys(s)) delete s[k];
      Object.assign(s, prev); s.undo = null;
      log(s, '{p' + p + '} nimmt den letzten Bau zurück.');
    },
    endTurn(s, p, a, now) {
      needMain(s); needRolled(s);
      s.trade = null;
      if (extraBuild(s)) {
        const i = s.turnOrder.indexOf(p), o = s.turnOrder;
        const q = o.slice(i + 1).concat(o.slice(0, i));
        s.turn = { rolled: true, dice: null, devPlayed: true, mode: 'sbp', sbp: q, deadline: (now || 0) + 20000 };
        log(s, 'Extra-Bauphase: Alle anderen dürfen jetzt der Reihe nach bauen.');
        event(s, { k: 'sbp', p: q[0] });
        return;
      }
      advanceTurn(s, p);
    },
    sbpDone(s, p, a, now) {
      if (s.phase !== 'turn' || s.turn.mode !== 'sbp') err('Jetzt nicht möglich.');
      s.turn.sbp.shift(); s.turn.deadline = (now || 0) + 20000;
      if (!s.turn.sbp.length) advanceTurn(s, s.cur);
      else event(s, { k: 'sbp', p: s.turn.sbp[0] });
    }
  };

  function cleanRes(r) { const o = zero(); for (const k of RES) o[k] = Math.max(0, Math.floor((r && r[k]) || 0)); return o; }
  function needMain(s) { if (s.phase !== 'turn' || s.turn.mode !== 'main') err('Jetzt nicht möglich.'); }
  function needBuild(s) { if (s.phase !== 'turn' || (s.turn.mode !== 'main' && s.turn.mode !== 'sbp')) err('Jetzt nicht möglich.'); }
  function extraBuild(s) { return s.opts.extraBuild !== false && s.players.length >= 5; }
  function advanceTurn(s, p) {
    const i = s.turnOrder.indexOf(p);
    const ni = (i + 1) % s.turnOrder.length;
    if (ni === 0) pushVpHist(s);
    s.cur = s.turnOrder[ni]; s.turnNo++; s.turn = newTurn();
    if (ni === 0) { drawEvent(s); movePirate(s, evOn(s, 'pirate') ? 4 : 2); }
    event(s, { k: 'turn', p: s.cur });
  }
  function evOn(s, id) { return !!(s.event && s.event.id === id); }
  function drawEvent(s) {
    s.event = null;
    const lv = +s.opts.events || 0; if (!lv) return;
    s.round = (s.round || 0) + 1;
    if (lv === 1 && rnd(s) >= 1 / 3) return;
    if (!s.evDeck || !s.evDeck.length) s.evDeck = shuffle(Object.keys(EVENTS).filter(k => !EVENTS[k].sea || s.fleet), () => rnd(s));
    const id = s.evDeck.pop();
    s.event = { id, turn: s.turnNo };
    log(s, '📜 Ereignis: ' + EVENTS[id].t + ' – ' + EVENTS[id].d);
    const gains = {};
    const give = (p, r) => { if (r && s.bank[r] > 0) { s.bank[r]--; s.players[p].res[r]++; (gains[p] = gains[p] || zero())[r]++; } };
    if (id === 'neighbor') {
      const vps = s.players.map((_, i) => vpOf(s, i, false)), min = Math.min(...vps);
      s.players.forEach((pl, i) => { if (vps[i] !== min) return; const r = RES.slice().sort((a, b) => (pl.res[a] - pl.res[b]) || (s.bank[b] - s.bank[a]))[0]; give(i, r); });
    }
    if (id === 'festival') {
      s.players.forEach((pl, i) => {
        const opts = []; for (const v in s.bld) if (s.bld[v].p === i) GEO.V[v].hexes.forEach(h => { const r = TERRAIN_RES[s.board.terrain[h]]; if (r) opts.push(r); });
        if (opts.length) give(i, opts[Math.floor(rnd(s) * opts.length)]);
      });
    }
    if (id === 'tax') {
      s.players.forEach((pl, i) => {
        if (total(pl.res) <= 7) return;
        const pool = []; RES.forEach(r => { for (let k = 0; k < pl.res[r]; k++) pool.push(r); });
        const r = pool[Math.floor(rnd(s) * pool.length)]; pl.res[r]--; s.bank[r]++;
        log(s, '{p' + i + '} gibt 1× {r:' + r + '} an den Steuereintreiber.');
      });
    }
    for (const p in gains) log(s, '{p' + p + '} erhält ' + fmtRes(gains[p]) + '.');
    event(s, { k: 'evcard', card: id, gains });
  }
  // Piratenschiff: fährt zu Beginn jeder Runde seine Route weiter und plündert alle, die an seinem Meerfeld bauen oder ankern.
  function movePirate(s, steps) {
    const R = s.board.route || GEO.route; if (!s.fleet || !R || !R.length) return;
    // Die Route kann ein Meerfeld mehrmals kreuzen: darum die Position auf der Route merken, nicht nur das Feld.
    const from = s.board.pirate;
    let i = s.board.pirI; if (i === undefined || R[i] !== from) i = Math.max(0, R.indexOf(from));
    for (let g = 0; g < R.length && R[(i + steps) % R.length] === from; g++) steps++; // nie stehen bleiben (auch bei älteren Spielständen)
    s.board.pirI = (i + steps) % R.length;
    const h = R[s.board.pirI]; s.board.pirate = h;
    const hit = new Set(), passed = [];
    for (const v of hexVs(h)) { const b = s.bld[v]; if (b && b.p !== 'N') hit.add(b.p); }
    for (const b of s.fleet) if (b.h === h) hit.add(b.p);
    for (let k = 1; k < steps; k++) { const ph = R[(i + k) % R.length]; for (const b of s.fleet) if (b.h === ph && ph !== h) passed.push(b.p); } // überfahrene Schiffe
    const lost = [];
    const rob = (p, why) => {
      const pl = s.players[p], pool = []; RES.forEach(r => { for (let k = 0; k < pl.res[r]; k++) pool.push(r); });
      if (!pool.length) return;
      const r = pool[Math.floor(rnd(s) * pool.length)]; pl.res[r]--; s.bank[r]++; s.stats.lost[p]++; lost.push(p);
      log(s, '🏴‍☠️ Die Piraten plündern {p' + p + '}' + why + ': 1 Karte geht an die Bank.');
    };
    for (const p of passed) rob(p, ' (Schiff überfahren)');
    for (const p of [...hit].sort((x, y) => x - y)) rob(p, '');
    if (!lost.length) log(s, '🏴‍☠️ Das Piratenschiff segelt weiter' + (hit.size || passed.length ? ' – bei ' + [...new Set([...hit, ...passed])].map(x => '{p' + x + '}').join(', ') + ' gibt es nichts zu holen.' : '.'));
    event(s, { k: 'pirate', h, lost, steps });
  }
  function costOf(s, kind) {
    if (kind === 'road' && evOn(s, 'craft')) return { wood: 1 };
    if (kind === 'ship' && evOn(s, 'calm')) return { wood: 1, grain: 1 };
    return COST[kind];
  }
  function needRolled(s) { if (!s.turn.rolled) err('Zuerst würfeln.'); }
  function newTurn() { return { rolled: false, dice: null, devPlayed: false, mode: 'main' }; }
  function fmtRes(g) { const parts = RES.filter(r => g[r]).map(r => g[r] + '× {r:' + r + '}'); return parts.length ? parts.join(', ') : 'nichts'; }

  function startSetup(s) {
    const o = s.turnOrder;
    let seq;
    seq = o.map(p => ({ p })).concat(o.slice().reverse().map(p => ({ p, second: true })));
    s.phase = 'setup'; s.setup = { seq, i: 0, stage: 'settle', lastV: null };
  }

  function produce(s, sum) {
    const want = {}, goldOwed = {}; // res -> {p: n}
    const hexes = [];
    GEO.land.forEach(h => {
      if (s.board.num[h] !== sum || s.board.robber === h) return;
      hexes.push(h);
      const r = TERRAIN_RES[s.board.terrain[h]], tr = s.board.terrain[h];
      if (tr === 'gold') { for (const v of GEO.H[h].v) { const b = s.bld[v]; if (b && b.p !== 'N') goldOwed[b.p] = (goldOwed[b.p] || 0) + (b.city ? 2 : 1); } return; }
      const mult = ((tr === 'fields' && evOn(s, 'harvest')) || (tr === 'hills' && evOn(s, 'landslide'))) ? 2 : ((tr === 'pasture' && evOn(s, 'wolves')) || (tr === 'mountains' && evOn(s, 'landslide'))) ? 0 : 1;
      if (!mult) return;
      for (const v of GEO.H[h].v) {
        const b = s.bld[v]; if (!b || b.p === 'N') continue;
        want[r] = want[r] || {}; want[r][b.p] = (want[r][b.p] || 0) + (b.city ? 2 : 1) * mult;
      }
    });
    const gains = {};
    let blockedHex = null;
    GEO.land.forEach(h => { if (s.board.num[h] === sum && s.board.robber === h) blockedHex = h; });
    for (const r in want) {
      const tot = Object.values(want[r]).reduce((x, y) => x + y, 0);
      const ps = Object.keys(want[r]);
      if (tot <= s.bank[r]) {
        for (const p of ps) give(p, r, want[r][p]);
      } else if (ps.length === 1) {
        if (s.bank[r] > 0) give(ps[0], r, s.bank[r]);
        log(s, 'Der Vorrat an {r:' + r + '} reicht nicht ganz.');
      } else log(s, 'Der Vorrat an {r:' + r + '} reicht nicht für alle – niemand erhält ' + RES_DE[r] + '.');
    }
    function give(p, r, n) {
      p = +p; s.bank[r] -= n; s.players[p].res[r] += n; s.stats.got[p] += n;
      const gr = s.stats.gotRes || (s.stats.gotRes = s.players.map(() => zero())); gr[p][r] += n;
      (gains[p] = gains[p] || zero())[r] += n;
    }
    for (const p in gains) log(s, '{p' + p + '} erhält ' + fmtRes(gains[p]) + '.');
    const gq = s.turnOrder.slice(s.turnOrder.indexOf(s.cur)).concat(s.turnOrder.slice(0, s.turnOrder.indexOf(s.cur))).filter(p => goldOwed[p]).map(p => ({ p, n: goldOwed[p] }));
    if (gq.length && s.turn) { s.turn.gold = gq; s.turn.afterGold = s.turn.mode; s.turn.mode = 'gold'; log(s, 'Goldfluss! ' + gq.map(x => '{p' + x.p + '}').join(', ') + ' dürfen Rohstoffe wählen.'); }
    if (!Object.keys(gains).length && !gq.length) log(s, 'Niemand erhält Rohstoffe.');
    event(s, { k: 'prod', sum, gains, hexes, blocked: blockedHex });
  }

  function isProtected(s, i) { return s.opts.friendly && vpOf(s, i, false) <= 2; }
  function robberTargets(s, p) { useS(s);
    return landRobberTargets(s, p);
  }
  function landRobberTargets(s, p) {
    const all = GEO.land.filter(h => h !== s.board.robber && isLandHex(s, h));
    if (!s.opts.friendly) return all;
    const ok = all.filter(h => !GEO.H[h].v.some(v => { const b = s.bld[v]; return b && b.p !== 'N' && b.p !== p && isProtected(s, b.p); }));
    return ok.length ? ok : all;
  }
  function stealTargets(s, p, h) { useS(s);
    const set = new Set();
    for (const v of GEO.H[h].v) { const b = s.bld[v]; if (b && b.p !== 'N' && b.p !== p && total(s.players[b.p].res) > 0 && !isProtected(s, b.p)) set.add(b.p); }
    return [...set];
  }
  function doSteal(s, p, victim, pick) {
    const vr = s.players[victim].res;
    const pool = []; RES.forEach(r => { for (let i = 0; i < vr[r]; i++) pool.push(r); });
    if (!pool.length) return;
    shuffle(pool, () => rnd(s)); // verdeckt gemischt – die gewählte Position bleibt zufällig
    const k = Number.isInteger(pick) && pick >= 0 ? pick % pool.length : Math.floor(rnd(s) * pool.length);
    const r = pool[k];
    vr[r]--; s.players[p].res[r]++;
    s.stats.stole[p]++; s.stats.lost[victim]++;
    log(s, '{p' + p + '} raubt {p' + victim + '} eine Karte.');
    event(s, { k: 'steal', p, victim, r, n: pool.length, pick: k });
  }
  function harborsOf(s, p) { useS(s);
    const set = new Set();
    for (const h of s.board.harbors) {
      const e = GEO.E[h.e];
      for (const v of [e.a, e.b]) if (s.bld[v] && s.bld[v].p === p) set.add(h.type);
    }
    return set;
  }
  function bankRatio(s, p, r) {
    if (evOn(s, 'storm')) return 4;
    const hs = harborsOf(s, p);
    if (hs.has(r)) return 2;
    if (hs.has('any') || evOn(s, 'market')) return 3;
    return 4;
  }
  function effectiveRatio(s, p, r) {
    return bankRatio(s, p, r);
  }

  /* ---------- Bewertung von Kreuzungen (Tipps & Computer) ---------- */
  function vertexScore(s, v, p) { useS(s);
    let sc = 0; const seen = new Set();
    for (const h of GEO.V[v].hexes) {
      const n = s.board.num[h]; if (!n) continue;
      let pip = PIPS[n]; if (s.board.robber === h) pip *= 0.4;
      sc += pip; seen.add(TERRAIN_RES[s.board.terrain[h]]);
    }
    sc += seen.size * 1.2;
    if (p !== undefined && p !== null) {
      const have = new Set();
      for (const vv in s.bld) if (s.bld[vv].p === p) GEO.V[vv].hexes.forEach(h => have.add(TERRAIN_RES[s.board.terrain[h]]));
      seen.forEach(r => { if (r && !have.has(r)) sc += 1.5; });
    }
    for (const h of s.board.harbors) { const e = GEO.E[h.e]; if (e.a === v || e.b === v) sc += (h.type === 'any' ? 1 : 0.8) + (s.fleet ? 2.5 : 0); } // Seefahrt: Schiffe nur am Hafen
    return sc;
  }
  function topStartSpots(s, n) { useS(s);
    return legalSettlements(s, -9, true).map(v => [v, vertexScore(s, v)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  }

  root_export({
    RES, RES_DE, DEV_DE, COST, LIMIT, PIPS, TERRAIN_RES, GEO,
    LAYOUTS, useLayout, createGame, apply, actor, vpOf, total, canPay, legalSettlements, legalRoads, legalCities,
    robberTargets, stealTargets, bankRatio, effectiveRatio, harborsOf, longestFor, countPieces,
    vertexScore, topStartSpots, defaultOpts, extraBuild, EVENTS, costOf, evOn, isLandHex, shipBuildSpots, shipReach, movableShips, islandsOf, landingShip, SHIP_STEPS, genBoard, zero, clone, rnd, isProtected
  });
  function root_export(obj) {
    if (typeof module !== 'undefined' && module.exports) module.exports = obj; else root.G = obj;
  }
})(typeof window !== 'undefined' ? window : globalThis);

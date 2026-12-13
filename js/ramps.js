// ---------- Uscite, entrate e anelli dello svincolo fatti a mano (11/12, richiesta dell'utente) ----------
// L'utente ha mandato la foto del quadrifoglio e di un'uscita: vuole costruire gli svincoli da solo, a pezzi.
// - Uscita / entrata (strumento 'mwRamp'): primo clic sull'autostrada a carreggiate dove esce la rampa (sempre a
//   destra), secondo clic dove arriva: un'altra autostrada (la rampa entra a destra), una strada o un prato (lì finisce
//   con un tile di strada da continuare). Al contrario (primo clic su una strada o un prato, secondo sull'autostrada)
//   è un'entrata. La curva la sceglie il gioco: archi e rettilinei (percorsi di Dubins, come gli aerei) col raggio più
//   largo che ci sta senza passare sopra strade, edifici, acqua.
// - Anello dello svincolo (strumento 'cloverLoop'): clic in uno dei 4 angoli dell'incrocio di due autostrade a
//   carreggiate: l'anello esce a destra da una, gira di 270 gradi ed entra a destra nell'altra (svolta a sinistra).
//   Grandezza 3x3 ... 9x9 (tasto V o il pulsante) = raggio delle curve; esce ed entra appena fuori dal cavalcavia.
// Sono svincoli come il quadrifoglio (game.interchanges, type 'ramp' / 'loop'): rampe a terra a una corsia, stessi
// nodi del traffico e stesso disegno (interchange.js). Nei salvataggi ci sono i numeri per rifare la stessa forma.

const RAMPKIT = { radii: [5, 4.5, 4, 3.5, 3, 2.5, 2], roadRadii: [4, 3.5, 3, 2.5, 2, 1.5], sizes: [3, 4, 5, 6, 7, 8, 9], endHalf: 0.34, tries: 90 };
// Strada normale curva a doppio senso (12/12, l'utente: "metti lo svincolo anche per le strade normali"): larga come un
// tile di strada (marciapiede 0,15 + asfalto), una corsia per senso a 0,19 dal centro (come sui tile: 0,18-0,2)
const RK_ROAD = { half: 0.5, asphalt: 0.35, lane: 0.19 };

const rkAng = d => Math.atan2(DIRS[d].dy, DIRS[d].dx);
const rkRight = d => DIRS[(d + 1) % 4];

// punti di un percorso di Dubins (stesse formule degli aerei, airport.js) ogni 0,05 tile, con la direzione
function rkDubinsPts(x, y, th, word, R) {
  const pts = [], ST = 0.05;
  for (let k = 0; k < 3; k++) {
    const m = word[0][k], L = word[k + 1] * R;
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.ceil(L / ST)), x0 = x, y0 = y, t0 = th;
    for (let i = 1; i <= n; i++) {
      const sl = L * i / n;
      if (m === 'S') { x = x0 + Math.cos(t0) * sl; y = y0 + Math.sin(t0) * sl; th = t0; }
      else if (m === 'L') { th = t0 + sl / R; x = x0 + R * (Math.sin(th) - Math.sin(t0)); y = y0 - R * (Math.cos(th) - Math.cos(t0)); }
      else { th = t0 - sl / R; x = x0 - R * (Math.sin(th) - Math.sin(t0)); y = y0 + R * (Math.cos(th) - Math.cos(t0)); }
      pts.push({ x, y, a: th });
    }
  }
  return pts;
}

// Inizio della rampa (A = { x, y, d, mw }): dall'autostrada esce dalla corsia di destra (dal bordo dietro del tile,
// spostamento di lato in 1,5 tile come il quadrifoglio); da una strada parte dal bordo del tile verso d
function rkStart(A) {
  const D = DIRS[A.d], Rt = rkRight(A.d), a = rkAng(A.d);
  if (A.mw) return clTurtle(A.x + 0.5 - D.dx * 0.5 + Rt.dx * 0.2, A.y + 0.5 - D.dy * 0.5 + Rt.dy * 0.2, a).scurve(0.8, 1.5).pts;
  return [{ x: A.x + 0.5 + D.dx * 0.5, y: A.y + 0.5 + D.dy * 0.5, a }];
}
// Fine della rampa (B.d = senso di marcia all'arrivo): nell'autostrada entra nella corsia di destra e finisce sul
// bordo davanti del tile; in una strada arriva sul bordo del tile
function rkEnd(B) {
  const D = DIRS[B.d], Rt = rkRight(B.d), a = rkAng(B.d);
  if (B.mw) {
    const ex = B.x + 0.5 + D.dx * 0.5 + Rt.dx * 0.2, ey = B.y + 0.5 + D.dy * 0.5 + Rt.dy * 0.2;
    return clTurtle(ex - D.dx * 1.5 + Rt.dx * 0.8, ey - D.dy * 1.5 + Rt.dy * 0.8, a).scurve(-0.8, 1.5).pts;
  }
  return [{ x: B.x + 0.5 - D.dx * 0.5, y: B.y + 0.5 - D.dy * 0.5, a }];
}

// Rampe in salita (12/12): nelle mappe vere le due autostrade (o l'autostrada e la strada) sono spesso a quote
// diverse. La quota va da e1 (all'inizio) a e2 (alla fine) in modo morbido, piana dove la rampa corre accanto
// all'autostrada (i primi e gli ultimi 1,6 tile). Sotto la rampa il terreno sta al livello intero più basso che tocca
// e la rampa ci sta sopra su una scarpata d'erba (drawRampTile).
const RK_SLOPE = 1 / 3;   // al massimo un livello ogni 3 tile
function rkSetZ(pts, e1, e2) {
  let S = 0; const ss = [0];
  for (let i = 1; i < pts.length; i++) { S += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); ss.push(S); }
  const a = Math.min(1.6, S * 0.2), b = Math.max(a, S - Math.min(1.6, S * 0.2));
  for (let i = 0; i < pts.length; i++) {
    const t = b > a ? Math.max(0, Math.min(1, (ss[i] - a) / (b - a))) : 0, f = t * t * (3 - 2 * t);
    pts[i] = Object.assign({}, pts[i], { z: e1 + (e2 - e1) * f });
  }
  return pts;
}
// quota di un punto della rampa (le rampe in piano non hanno z)
function rkZ(p, ix) { return p.z != null ? p.z : ix.e; }
// la salita più ripida (livelli per tile)
function rkSteep(pts) { let m = 0; for (let i = 4; i < pts.length; i += 4) { const d = Math.hypot(pts[i].x - pts[i - 4].x, pts[i].y - pts[i - 4].y); if (d > 1e-6) m = Math.max(m, Math.abs(rkZ(pts[i], { e: 0 }) - rkZ(pts[i - 4], { e: 0 })) / d); } return m; }

// punti della rampa fatta a mano (null se la forma salvata non torna più)
function rkRampPts(ix) {
  const s = rkStart(ix.A), e = rkEnd(ix.B), p0 = s[s.length - 1], p1 = e[0];
  // tratto di Dubins da q0 a q1 (parola e raggio salvati), senza l'ultimo punto
  const leg = (q0, q1, word, R) => {
    const w = airDubinsWords(q0.x, q0.y, q0.a, q1.x, q1.y, q1.a, R).find(o => o[0] === word);
    if (!w) return null;
    const m = rkDubinsPts(q0.x, q0.y, q0.a, w, R);
    if (m.length && Math.hypot(m[m.length - 1].x - q1.x, m[m.length - 1].y - q1.y) > 0.08) return null;
    if (m.length) m.pop();
    return m;
  };
  // curva esterna del quadrifoglio: passa da un punto in mezzo (via) per girare larga intorno all'anello
  const m1 = leg(p0, ix.via || p1, ix.w, ix.R), m2 = ix.via ? leg(ix.via, p1, ix.w2, ix.R2) : [];
  if (!m1 || !m2) return null;
  const pts = [...s, ...m1, ...(ix.via ? [Object.assign({}, ix.via)] : []), ...m2, ...e];
  // dove arriva su una strada normale la rampa si stringe come la strada (niente gradino sul marciapiede)
  const taper = (from, to, step) => { let d = 0; for (let i = from; i !== to; i += step) { if (i !== from) d += Math.hypot(pts[i].x - pts[i - step].x, pts[i].y - pts[i - step].y); if (d >= 1) break; pts[i] = Object.assign({}, pts[i], { h: RAMPKIT.endHalf + (CLOVER.HALF - RAMPKIT.endHalf) * d }); } };
  if (!ix.two && !ix.A.mw && !ix.A.st) taper(0, pts.length, 1);
  if (!ix.two && !ix.B.mw && !ix.B.st) taper(pts.length - 1, -1, -1);
  if (ix.e2 != null && ix.e2 !== ix.e) rkSetZ(pts, ix.e, ix.e2);
  return pts;
}

// anello: nello stesso sistema del quadrifoglio (angolo +x, +y dell'incrocio, poi girato di k quarti). Esce dalla
// corsia di destra s tile dopo il centro, gira a destra di 270 gradi con curve di raggio R (archi e un rettilineo in
// diagonale: con R = 4 e s = 4 è il cerchio del quadrifoglio, più piccolo diventa una goccia, come tanti svincoli veri)
// ed entra nell'altra autostrada s tile prima del centro. s lo sceglie planLoop: il più piccolo fuori dal cavalcavia.
function rkLoopGeom(ix) {
  const R = ix.R, s1 = ix.s1 || ix.s, s2 = ix.s2 || ix.s;   // s1 = dove esce, s2 = dove entra (prima uguali: s)
  const a = clTurtle(s1, 0.7, 0).scurve(0.8, 1.5).pts, b = clTurtle(1.5, s2 + 1.5, -Math.PI / 2).scurve(-0.8, 1.5).pts;
  const p0 = a[a.length - 1], p1 = b[0];
  const w = airDubinsWords(p0.x, p0.y, p0.a, p1.x, p1.y, p1.a, R).find(o => o[0] === 'LSL');
  let mid = w ? rkDubinsPts(p0.x, p0.y, p0.a, w, R) : [];
  if (mid.length) mid.pop();
  const loc = [...a, ...mid, ...b];
  const pts = loc.map(q => { let x = q.x, y = q.y; for (let i = 0; i < ix.k; i++) [x, y] = [-y, x]; return { x: x + ix.cu, y: y + ix.cv, a: q.a + ix.k * Math.PI / 2 }; });
  if (ix.e2 != null && ix.e2 !== ix.e) rkSetZ(pts, ix.e, ix.e2);
  return { pts, L: 1.5 };
}

// svolte dello svincolo fatto a mano (cloverGeo in interchange.js)
function rampKitMoves(ix) {
  if (ix.air) return skyMoves(ix);   // curva alzata (elevated.js)
  if (ix.type === 'loop') {
    const { pts, L } = rkLoopGeom(ix), mv = cloverMove(pts, 'loop');
    mv.mwIn = L; mv.mwOut = L;
    return [mv];
  }
  const pts = rkRampPts(ix);
  if (!pts) return [];
  if (ix.two) {   // strada a doppio senso: una svolta per senso, ognuna nella sua corsia (a destra)
    const o = RK_ROAD.lane;
    const fw = pts.map(p => Object.assign({}, p, { x: p.x - Math.sin(p.a) * o, y: p.y + Math.cos(p.a) * o }));
    const bk = pts.slice().reverse().map(p => Object.assign({}, p, { x: p.x + Math.sin(p.a) * o, y: p.y - Math.cos(p.a) * o, a: p.a + Math.PI }));
    return [fw, bk].map(l => Object.assign(cloverMove(l, 'ramp'), { mwIn: 0, mwOut: 0, roadIn: true, roadOut: true }));
  }
  const mv = cloverMove(pts, 'ramp');
  mv.mwIn = ix.A.mw ? 1.5 : 0; mv.mwOut = ix.B.mw ? 1.5 : 0;
  mv.roadIn = !ix.A.mw; mv.roadOut = !ix.B.mw;
  return [mv];
}

// banda da disegnare della strada a doppio senso: la linea di mezzo, larga come una strada
function rampKitBands(ix) {
  if (ix.air) return skyBands(ix);
  const pts = rkRampPts(ix);
  if (!pts) return [];
  return [Object.assign(cloverMove(pts.map(p => Object.assign({}, p, { h: RK_ROAD.half })), 'road'), { style: 'road' })];
}

// tile d'autostrada dove la rampa esce o entra: [x, y, senso, deve essere dritta e senza ponti]
function rkMotorTiles(mv) {
  const out = [];
  if (mv.mwIn) {
    out.push([...mv.M, mv.din, false, 0]);
    const f = mv.runs[0], D = DIRS[mv.din];
    for (let j = 0; j < Math.ceil(mv.mwIn - 1e-6); j++) out.push([f.x + D.dx * j, f.y + D.dy * j, mv.din, true, 0]);
  }
  if (mv.mwOut) {
    out.push([...mv.T, mv.dout, false, 1]);
    const l = mv.runs[mv.runs.length - 1], D = DIRS[mv.dout];
    for (let j = 0; j < Math.ceil(mv.mwOut - 1e-6); j++) out.push([l.x - D.dx * j, l.y - D.dy * j, mv.dout, true, 1]);
  }
  return out;
}
function rkMotorOk(ix, mv) {
  return rkMotorTiles(mv).every(([x, y, d, strict, end]) => {
    const t = inMap(x, y) && game.map[y][x];
    return t && isMw(x, y, d) && t.elev === rkEndE(ix, end) && (!strict || (!t.bridge && !bridgesAtHead(x, y).length));
  });
}

// quota del terreno sotto la rampa nel tile k (il livello intero più basso che la rampa tocca lì)
function rkGround(g, k, ix) { const v = g.tz && g.tz.get(k); return v != null ? v : ix.e; }
// quota di un capo della rampa (0 = inizio, 1 = fine)
function rkEndE(ix, end) { return end && ix.e2 != null ? ix.e2 : ix.e; }
// Controllo di un pezzo: { ok, msg, ix, bad, cost, land, newRoad }
function rkCheck(ix, taken) {
  const g = cloverGeo(ix), N = game.size, bad = [], land = [];
  const plan = { ok: false, msg: null, ix, bad, land, cost: 0, newRoad: null };
  const mv = g.mvs[0];
  if (!mv) return Object.assign(plan, { msg: TR('Qui la rampa non ci sta'), ix: null });
  let msg = null;
  const why = (x, y, m) => { bad.push([x, y]); msg = msg || m; };
  if (mv.pts.some(p => p.x < 0.6 || p.y < 0.6 || p.x > N - 0.6 || p.y > N - 0.6)) msg = TR('Fuori dalla mappa');
  const allowed = new Set();
  if (!msg && rkSteep(mv.pts) > RK_SLOPE + 1e-6) msg = TR('La rampa sarebbe troppo ripida: i due capi sono a quote troppo diverse');
  for (const [x, y, d, strict, end] of rkMotorTiles(mv)) {
    const t = inMap(x, y) && game.map[y][x];
    if (t) allowed.add(y * N + x);
    if (!(t && isMw(x, y, d) && t.elev === rkEndE(ix, end) && (!strict || (!t.bridge && !bridgesAtHead(x, y).length))))
      why(x, y, TR("Dove esce o entra la rampa l'autostrada deve essere dritta, in piano e senza ponti"));
  }
  let roadCost = 0;
  for (const [x, y, end] of [...(mv.roadIn ? [[...mv.M, 0]] : []), ...(mv.roadOut ? [[...mv.T, 1]] : [])]) {   // strade dove la rampa comincia o finisce
    const t = inMap(x, y) && game.map[y][x];
    if (!t) { msg = msg || TR('Fuori dalla mappa'); continue; }
    allowed.add(y * N + x);
    const E = end ? ix.B : ix.A;
    if (t.path) {
      if (E.st) {   // dritti dalla fine (o nell'inizio) di una carreggiata dell'autostrada
        if (t.path !== 'motorway' || t.dir !== E.d || t.main || t.bridge) why(x, y, TR("Qui l'autostrada non finisce: la curva parte dalla fine di una carreggiata"));
        else if (cornerHeights(x, y).some(h => h !== rkEndE(ix, end))) why(x, y, TR('La strada dove comincia o finisce la curva deve essere in piano'));
      }
      else if (netOf(t.path) !== 'road' || PATHS[t.path].motor || t.path === 'highway' || t.main || t.rb || t.bridge) why(x, y, TR("La rampa deve arrivare su una strada normale, un viale o un prato (o sull'autostrada a carreggiate)"));
      else if (ix.two && t.path !== 'road') why(x, y, TR('Le curve a doppio senso si attaccano solo alle strade normali'));
      else if (cornerHeights(x, y).some(h => h !== rkEndE(ix, end))) why(x, y, TR('La strada dove comincia o finisce la curva deve essere in piano'));
    } else {
      if (t.building) why(x, y, TR("Dove finisce la rampa c'è un edificio"));
      else if (t.type === T.WATER) why(x, y, TR("Le rampe non possono andare sull'acqua"));
      else if (t.bridge || t.ramp || t.field || t.air) why(x, y, TR("Dove finisce la rampa il tile deve essere libero"));
      else if (!end && ix.two) why(x, y, TR('Il primo clic va su una strada'));
      else { plan.newRoad = [x, y]; plan.newPath = E.st ? 'motorway' : 'road'; plan.newDir = E.d; roadCost = PATHS[plan.newPath].cost; land.push(y * N + x); }
    }
  }
  let lev = 0, trees = 0, tiles = 0;
  for (const k of g.cover.keys()) {
    if (allowed.has(k)) continue;
    const x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (t.ramp || (taken && taken.has(k))) why(x, y, TR("C'è già uno svincolo"));
    else if (t.air && skyClear(x, y) - Math.max(0, rkGround(g, k, ix) - t.elev) < BRIDGE.clearPath) why(x, y, TR('Sopra passa una strada alzata troppo bassa: qui sotto non ci sta'));
    else if (t.building) why(x, y, TR('Sotto le rampe ci sono degli edifici: demoliscili prima'));
    else if (t.path) why(x, y, TR('Sotto le rampe ci sono delle strade: demoliscile prima'));
    else if (t.field) why(x, y, TR('Sotto le rampe ci sono dei campi: demoliscili prima'));
    else if (t.type === T.WATER) why(x, y, TR("Le rampe non possono andare sull'acqua"));
    else if (t.bridge) why(x, y, TR('Sotto le rampe passa un ponte o un tunnel'));
    else { land.push(k); tiles++; }
  }
  for (const k of land) { const x = k % N, y = (k - x) / N, t = game.map[y][x]; lev += Math.abs(t.elev - rkGround(g, k, ix)); if (t.type === T.FOREST) trees++; }
  plan.cost = tiles * (ix.two ? CLOVER.roadTileCost : CLOVER.tileCost) + lev * COSTS.terrain + trees * COSTS.clearForest + roadCost;
  plan.roadCost = roadCost;
  if (!msg && game.money < plan.cost) msg = TR('Fondi insufficienti');
  plan.ok = !msg; plan.msg = msg;
  return plan;
}

// ---------- uscita / entrata e curva: piano tra il primo e il secondo clic ----------
// (12/12, l'utente: via l'anello e il quadrifoglio; "una funzione che permette di fare cerchi un po' come uscita /
// entrata però invece di crearlo al lato lo fa andando dritto, e metti lo svincolo anche per le strade normali")
// - mode 'ramp' (Uscita / entrata): dall'autostrada esce di lato a destra; da una strada normale parte da un lato
//   qualsiasi del tile (lì nasce un incrocio).
// - mode 'curve' (Curva): continua DRITTO dalla fine della strada (o della carreggiata dell'autostrada) e poi curva
//   fino al secondo clic. Sul prato finisce con un tile di strada (o d'autostrada) da cui si può ripartire: una curva
//   dopo l'altra si fanno anelli e cerchi. R = direzione d'arrivo (game.curveDir).
// Tra due strade normali la curva è una strada normale a doppio senso (ix.two); se un capo è l'autostrada è una
// rampa a senso unico come prima.
function rkIsMw(p) { const t = p && inMap(p.x, p.y) && game.map[p.y][p.x]; return !!(t && t.path === 'motorway'); }
function rkLinks(x, y) { return [0, 1, 2, 3].filter(d => roadLinked(x, y, d) || bridgeFromHead(x, y, d) || rampArm(x, y, d)); }
// da dove può partire la curva dal tile a: elenco di capi, o { msg }
var MW_ONLY = true;     // false = curve e uscite anche tra strade normali (come in 0.22/0.23; i pezzi già costruiti restano)
function rkCurveStarts(a) {
  const t = game.map[a.y][a.x];
  if (t.path === 'motorway') {
    const D = DIRS[t.dir], nx = a.x + D.dx, ny = a.y + D.dy;
    if (t.main || (inMap(nx, ny) && game.map[ny][nx].path === 'motorway') || rampArm(a.x, a.y, t.dir)) return { msg: TR("Clicca sulla FINE dell'autostrada (per uscire di lato c'è Uscita / entrata)") };
    return [{ x: a.x, y: a.y, d: t.dir, st: true }];
  }
  // 13/12 (richiesta dell'utente): curve e uscite solo per l'autostrada a carreggiate (sulle strade normali stonavano col resto)
  if (MW_ONLY) return { msg: TR("La curva si fa solo con l'autostrada a carreggiate: clicca sulla FINE di una carreggiata") };
  if (t.path !== 'road' || t.main || t.rb || t.bridge) return { msg: TR("La curva parte dalla fine di una strada normale o di un'autostrada a carreggiate") };
  const L = rkLinks(a.x, a.y);
  if (!L.length) return [0, 1, 2, 3].map(d => ({ x: a.x, y: a.y, d }));
  const out = L.map(d => (d + 2) % 4).filter(d => !L.includes(d));   // dritti rispetto a un braccio, dove la strada non continua
  return out.length ? out.map(d => ({ x: a.x, y: a.y, d })) : { msg: TR('Clicca sulla FINE di una strada: da lì la curva continua dritta') };
}
function curveDirName() { return game.curveDir == null ? TR('automatica') : [TR('verso nord-est'), TR('verso sud-est'), TR('verso sud-ovest'), TR('verso nord-ovest')][game.curveDir]; }
function cycleCurveDir() {
  game.curveDir = game.curveDir == null ? 0 : game.curveDir === 3 ? null : game.curveDir + 1;
  game.cloverKey = null;
  setTool(game.tool);
  return true;
}
function planRampTool(a, b, mode) {
  if (!a) return null;
  mode = mode || 'ramp';
  if (a.air) return planSkyCurve(a, b);   // dalla punta di una strada alzata (elevated.js)
  const curve = mode === 'curve';
  const ta = game.map[a.y][a.x], mwA = ta.path === 'motorway';
  let As;
  if (curve) {
    if (!ta.path) return { ok: false, start: a, bad0: true, msg: MW_ONLY ? TR("La curva si fa solo con l'autostrada a carreggiate: clicca sulla FINE di una carreggiata") : TR("La curva parte dalla fine di una strada normale o di un'autostrada a carreggiate") };
    As = rkCurveStarts(a);
    if (As.msg) return { ok: false, start: a, bad0: true, msg: As.msg };
  } else As = mwA ? [{ x: a.x, y: a.y, d: ta.dir, mw: true }] : [0, 1, 2, 3].map(d => ({ x: a.x, y: a.y, d }));
  if (!curve && MW_ONLY && !mwA && ta.path && netOf(ta.path) !== 'road') return { ok: false, start: a, bad0: true, msg: TR("Uscite ed entrate solo per l'autostrada a carreggiate: un clic va sull'autostrada") };
  if (!b || (a.x === b.x && a.y === b.y))
    return { ok: false, start: a, msg: curve ? TR('Ora clicca dove arriva la curva: un prato o un\'altra strada') : mwA ? TR('Ora clicca dove arriva la rampa: un\'altra autostrada, una strada o un prato') : ta.path ? TR('Ora clicca dove arriva: un\'altra strada, un prato o l\'autostrada') : TR("Ora clicca sull'autostrada a carreggiate dove entra la rampa") };
  const tb = game.map[b.y][b.x], mwB = tb.path === 'motorway';
  if (!curve && !ta.path && !mwB) return { ok: false, start: a, msg: TR('Il primo clic va su una strada') };
  if (MW_ONLY && !mwA && !mwB) return { ok: false, start: a, msg: curve ? TR("La curva si fa solo con l'autostrada a carreggiate: clicca sulla FINE di una carreggiata") : TR("Uscite ed entrate solo per l'autostrada a carreggiate: un clic va sull'autostrada") };
  const two = !mwA && !mwB;   // tra strade normali: strada a doppio senso
  let Bs = [];
  if (mwB) {
    const Db = DIRS[tb.dir], px = b.x - Db.dx, py = b.y - Db.dy, behind = inMap(px, py) && game.map[py][px];
    if (curve && !(behind && (behind.path || behind.ramp))) Bs.push({ x: b.x, y: b.y, d: tb.dir, st: true });   // dentro l'inizio della carreggiata, dritti
    Bs.push({ x: b.x, y: b.y, d: tb.dir, mw: true });
  } else {
    Bs = [0, 1, 2, 3].map(d => ({ x: b.x, y: b.y, d, st: !tb.path && mwA && curve ? true : undefined }));
    if (!tb.path && game.curveDir != null) Bs = Bs.filter(B => B.d === game.curveDir);   // direzione d'arrivo scelta con R
  }
  const e = ta.elev, e2 = tb.elev;   // i due capi possono stare a quote diverse: la rampa sale piano (rkSetZ)
  const cand = [];
  for (const A of As) for (const B of Bs) {
    const s = rkStart(A), en = rkEnd(B), p0 = s[s.length - 1], p1 = en[0], dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    for (const R of two ? RAMPKIT.roadRadii : RAMPKIT.radii) for (const w of airDubinsWords(p0.x, p0.y, p0.a, p1.x, p1.y, p1.a, R)) {
      const len = (w[1] + w[2] + w[3]) * R;
      if (len > dist * 2.2 + 3 * Math.PI * R) continue;   // giri inutili
      cand.push({ A, B, R, w: w[0], score: len + 7 * (5 / R - 1) });   // curve larghe: più belle e si va più forte
    }
  }
  cand.sort((p, q) => p.score - q.score);
  let first = null;
  for (const c of cand.slice(0, RAMPKIT.tries)) {
    const ix = { type: 'ramp', A: c.A, B: c.B, R: c.R, w: c.w, e, e2 };
    if (two) ix.two = true;
    const p = rkCheck(ix);
    if (p.ok) return Object.assign(p, { start: a });
    if (!first && p.ix) first = p;
  }
  return Object.assign(first || { ok: false, msg: TR('Qui la rampa non ci sta') }, { start: a, ok: false });
}

// ---------- anello: un clic in un angolo dell'incrocio ----------
// incrocio di due autostrade a carreggiate (una sopra l'altra) vicino a h: { cu, cv } = angolo in mezzo ai 4 tile
function rkCrossingNear(h) {
  let best = null, bd = 1e9;
  const mwX = (x, y) => { const t = inMap(x, y) && game.map[y][x], o = t && bridgeOver(t); return !!(t && t.path === 'motorway' && o && bridgePath(o) === 'motorway'); };
  for (let cv = h.y - 14; cv <= h.y + 15; cv++) for (let cu = h.x - 14; cu <= h.x + 15; cu++) {
    if (!mwX(cu - 1, cv - 1) || !mwX(cu, cv - 1) || !mwX(cu - 1, cv) || !mwX(cu, cv)) continue;
    const d = Math.hypot(cu - 0.5 - h.x, cv - 0.5 - h.y);
    if (d < bd) { bd = d; best = { cu, cv }; }
  }
  return best;
}
// Anello rifatto il 12/12 (l'utente: "ho provato e non vanno, devono essere come l'uscita/entrata"): nelle mappe vere
// le due autostrade salgono e scendono, e con lo stesso s per l'uscita e l'entrata non si trovava quasi mai un posto in
// piano alla stessa quota. Adesso uscita (s1) ed entrata (s2) si cercano a parte, sui tratti dritti senza ponti, alla
// stessa quota, e come l'uscita si prova anche un'altra grandezza se quella scelta non ci sta.
// tile del quarto k: coordinate locali del quarto 0 (angolo +x +y dell'incrocio) girate come i punti di cloverGeo
function rkLT(c, k, a, b) { for (let i = 0; i < k; i++) [a, b] = [-b - 1, a]; return [c.cu + a, c.cv + b]; }
// quota di un pezzo d'autostrada (tile locali [a, b, senza ponti], senso locale dl), -1 se non va
function rkRunOk(c, k, tiles, dl) {
  const d = (dl + k) % 4; let e = null;
  for (const [a, b, st] of tiles) {
    const [x, y] = rkLT(c, k, a, b), t = inMap(x, y) && game.map[y][x];
    if (!t || !isMw(x, y, d) || (st && (t.bridge || bridgesAtHead(x, y).length))) return -1;
    if (e === null) e = t.elev; else if (t.elev !== e) return -1;
  }
  return e;
}
function rkSizeOrder(pref) { return RAMPKIT.sizes.slice().sort((a, b) => Math.abs(a - pref) - Math.abs(b - pref) || b - a); }
const RK_MAXS = 14;
// anello nel quarto k dell'incrocio c: il primo che ci sta (grandezze nell'ordine dato), taken = tile già presi
function rkLoopPlan(c, k, sizes, taken) {
  const ex = [], en = [];
  for (let s = 1; s <= RK_MAXS; s++) {
    const e1 = rkRunOk(c, k, [[s - 1, 0, 0], [s, 0, 1], [s + 1, 0, 1]], 1); if (e1 >= 0) ex.push([s, e1]);
    const e2 = rkRunOk(c, k, [[0, s - 1, 0], [0, s, 1], [0, s + 1, 1]], 0); if (e2 >= 0) en.push([s, e2]);
  }
  if (!ex.length || !en.length) return { ok: false, msg: TR("Le autostrade devono continuare dritte, in piano e senza ponti vicino all'incrocio") };
  const pairs = [];
  for (const [s1, e1] of ex) for (const [s2, e2] of en) if (Math.abs(e1 - e2) <= 3 && Math.abs(s1 - s2) <= 6) pairs.push([s1, s2, e1, e2]);
  if (!pairs.length) return { ok: false, msg: TR("Vicino all'incrocio le due autostrade sono a quote troppo diverse: prova un altro angolo o livella il terreno") };
  const pc = p => p[0] + p[1] + Math.abs(p[0] - p[1]) + 3 * Math.abs(p[2] - p[3]);   // meglio vicino e in piano
  pairs.sort((p, q) => pc(p) - pc(q));
  let first = null, n = 0;
  for (const size of sizes) for (const [s1, s2, e, e2] of pairs) {
    const R = (size - 1) / 2;
    if (Math.abs(e - e2) > (3 * Math.PI * R / 2 + s1 + s2) * RK_SLOPE) continue;   // troppo ripida anche per l'anello più lungo
    if (++n > 220) return first || { ok: false, msg: TR('Qui la rampa non ci sta') };
    const ix = { type: 'loop', cu: c.cu, cv: c.cv, k, R, s: s1, s1, s2, e };
    if (e2 !== e) ix.e2 = e2;
    const p = rkCheck(ix, taken);
    if (p.ok) return Object.assign(p, { size });
    if (!first && p.ix) first = Object.assign(p, { size });
  }
  return first || { ok: false, msg: TR('Qui la rampa non ci sta') };
}
function rkQuarter(c, h) { const qx = h.x + 0.5 - c.cu, qy = h.y + 0.5 - c.cv; return qx >= 0 ? (qy >= 0 ? 0 : 3) : (qy >= 0 ? 1 : 2); }
let RK_LOOP_CACHE = { key: null, plan: null };
function planLoop(h, size) {
  if (!h) return null;
  const c = rkCrossingNear(h);
  if (!c) return { ok: false, msg: TR("Clicca in un angolo dell'incrocio di due autostrade a carreggiate (una passa sopra l'altra)") };
  const k = rkQuarter(c, h);
  const key = [c.cu, c.cv, k, size, game.pathVer, game.terrVer, (game.interchanges || []).length, game.buildings.size].join(',');
  if (RK_LOOP_CACHE.key !== key) RK_LOOP_CACHE = { key, plan: rkLoopPlan(c, k, rkSizeOrder(size), null) };
  const p = RK_LOOP_CACHE.plan;
  if (p.ok && game.money < p.cost) return Object.assign({}, p, { ok: false, msg: TR('Fondi insufficienti') });
  return p;
}

// curva esterna del quadrifoglio nel quarto k (svolta a destra, gira intorno all'anello L dello stesso quarto):
// esce dall'autostrada che arriva da +y (colonna 0, verso -y) prima dell'entrata dell'anello ed entra in quella
// che va verso +x (riga 0) dopo la sua uscita
function rkOuterPlan(c, k, L, taken) {
  const cand = [];
  // fin dove arriva l'anello (coordinate del quarto 0): la curva esterna gli gira intorno, come nei quadrifogli veri:
  // esce, si sposta di lato fino a una corsia parallela fuori dall'anello (punto via), poi curva di 90 gradi ed entra
  const lp = rkLoopGeom(Object.assign({}, L.ix, { k: 0, cu: 0, cv: 0 })).pts;
  const lx = Math.max(...lp.map(p => p.x)), ly = Math.max(...lp.map(p => p.y));
  const W = (x, y, a) => { for (let i = 0; i < k; i++) [x, y] = [-y, x]; return { x: x + c.cu, y: y + c.cv, a: a + k * Math.PI / 2 }; };
  const okA = [], okB = [];
  for (let ya = Math.ceil(ly) + 2; ya <= Math.ceil(ly) + 22; ya++) { const e = rkRunOk(c, k, [[0, ya + 1, 0], [0, ya, 1], [0, ya - 1, 1]], 0); if (e >= 0) okA.push([ya, e]); }
  for (let xb = Math.ceil(lx) + 2; xb <= Math.ceil(lx) + 22; xb++) { const e = rkRunOk(c, k, [[xb + 1, 0, 0], [xb, 0, 1], [xb - 1, 0, 1]], 1); if (e >= 0) okB.push([xb, e]); }
  const turnSum = w => w[1] + w[3];
  for (const X of [lx + 0.9, lx + 1.6, lx + 2.6]) for (const R2 of [5, 4, 3, 2.5, 2]) {
    const Yv = 1.5 + R2, via = W(X, Yv, -Math.PI / 2);
    for (const [ya, ea] of okA.filter(o => o[0] >= Yv + 2).slice(0, 6)) {
      const [ax, ay] = rkLT(c, k, 0, ya), A = { x: ax, y: ay, d: k % 4, mw: true };
      const st = rkStart(A), p0 = st[st.length - 1];
      for (const R1 of [5, 3.5, 2.5, 2]) for (const w1 of airDubinsWords(p0.x, p0.y, p0.a, via.x, via.y, via.a, R1)) {
        if (turnSum(w1) > Math.PI * 0.7 || (w1[0] !== 'LSR' && w1[0] !== 'RSL')) continue;   // si sposta di lato e torna dritto, niente giri
        const l1 = (w1[1] + w1[2] + w1[3]) * R1;
        for (const [xb, eb] of okB.filter(o => o[0] >= X + R2 + 1).slice(0, 4)) {
          if (Math.abs(eb - ea) > 3) continue;
          const [bx, by] = rkLT(c, k, xb, 0), B = { x: bx, y: by, d: (1 + k) % 4, mw: true };
          const p1 = rkEnd(B)[0];
          for (const w2 of airDubinsWords(via.x, via.y, via.a, p1.x, p1.y, p1.a, R2)) {
            if (w2[0] !== 'LSL' || turnSum(w2) > Math.PI * 0.6) continue;
            const len = l1 + (w2[1] + w2[2] + w2[3]) * R2;
            if (Math.abs(eb - ea) > (len - 1) * RK_SLOPE) continue;
            cand.push({ A, B, R: R1, w: w1, p0, via, R2, w2, e: ea, e2: eb, score: len + 6 * (5 / R2 - 1) + 4 * (5 / R1 - 1) + 3 * Math.abs(eb - ea) });
          }
        }
      }
    }
  }
  cand.sort((p, q) => p.score - q.score);
  let first = null, n = 0;
  const N = game.size;
  const hits = pts => {   // scarto veloce: passa sopra un tile già preso (l'anello), una strada, un edificio, l'acqua?
    for (let i = 0; i < pts.length; i += 4) for (const f of [-0.45, 0, 0.45]) {
      const p = pts[i], x = Math.floor(p.x - Math.sin(p.a) * f), y = Math.floor(p.y + Math.cos(p.a) * f);
      if (!inMap(x, y)) return true;
      const t = game.map[y][x];
      if (taken.has(y * N + x) || t.ramp || t.building || (t.path && !(t.path === 'motorway' && i < 40)) || t.type === T.WATER) return true;
    }
    return false;
  };
  for (const o of cand) {
    const ix = Object.assign({ type: 'ramp', A: o.A, B: o.B, R: o.R, w: o.w[0], via: o.via, R2: o.R2, w2: o.w2[0], e: o.e }, o.e2 !== o.e ? { e2: o.e2 } : {});
    if (hits(rkDubinsPts(o.p0.x, o.p0.y, o.p0.a, o.w, o.R)) || hits(rkDubinsPts(o.via.x, o.via.y, o.via.a, o.w2, o.R2))) {
      if (!first) first = rkCheck(ix, taken);
      continue;
    }
    if (++n > 80) break;
    const p = rkCheck(ix, taken);
    if (p.ok) return p;
    if (!first && p.ix) first = p;
  }
  return first && first.ix ? first : { ok: false, msg: TR("Le autostrade devono continuare dritte, in piano e senza ponti vicino all'incrocio") };
}
// quadrifoglio fatto con gli stessi pezzi: 4 anelli + 4 curve esterne, ognuno dove ci sta (come l'uscita/entrata)
let RK_CLOVER_CACHE = { key: null, plan: null };
function rkCloverTry(c, order) {
  const taken = new Set(), parts = [], N = game.size;
  let fail = null;
  const cov = (p, into) => { for (const q of cloverGeo(p.ix).cover.keys()) { const x = q % N, y = (q - x) / N; if (!game.map[y][x].path) into.add(q); } return into; };
  // per ogni quarto l'anello più grande che ci sta insieme alla sua curva esterna; se la curva non ci sta, almeno l'anello
  for (const k of order) {
    let got = null, loopOnly = null, err = null;
    for (const size of [9, 7, 5, 3]) {
      const L = rkLoopPlan(c, k, [size], taken);
      if (!L.ok) { err = err || L; continue; }
      loopOnly = loopOnly || L;
      const O = rkOuterPlan(c, k, L, cov(L, new Set(taken)));
      if (O.ok) { got = [L, O]; break; }
      err = err || O;
    }
    if (!got && loopOnly) got = [loopOnly];
    if (got) for (const p of got) { parts.push(p); cov(p, taken); }
    if (!got || got.length < 2) fail = fail || err;
  }
  return { parts, fail };
}
function planCloverKit(c) {
  const key = [c.cu, c.cv, game.pathVer, game.terrVer, (game.interchanges || []).length, game.buildings.size].join(',');
  if (RK_CLOVER_CACHE.key === key) return RK_CLOVER_CACHE.plan;
  let best = null;
  for (const order of [[0, 1, 2, 3], [1, 2, 3, 0], [2, 3, 0, 1], [3, 0, 1, 2]]) {   // a volte un quarto ci sta solo se si fa prima
    const r = rkCloverTry(c, order);
    if (!best || r.parts.length > best.parts.length) best = r;
    if (r.parts.length === 8) break;
  }
  const { parts, fail } = best;
  const cost = parts.reduce((m, p) => m + p.cost, 0);
  let plan;
  if (!parts.length) plan = { ok: false, msg: fail ? fail.msg : TR('Qui la rampa non ci sta'), parts: fail && fail.ix ? [fail] : [], bad: (fail && fail.bad) || [], cost };
  else plan = { ok: true, msg: null, parts, bad: parts.length < 8 && fail ? fail.bad || [] : [], cost,
    note: parts.length < 8 ? TR('{n} rampe su 8: le altre qui non ci stanno ({m})', { n: parts.length, m: fail ? fail.msg : '' }) : null };
  RK_CLOVER_CACHE = { key, plan };
  return plan;
}

// ---------- costruzione (tutti e due i pezzi) ----------
function buildRampKit(plan) {
  if (!plan || !plan.ok) return { ok: false, msg: plan && plan.msg };
  if (plan.ix && plan.ix.air) return buildSkyPiece(plan);
  if (game.money < plan.cost) return { ok: false, msg: TR('Fondi insufficienti') };
  if (!spend(plan.cost - (plan.roadCost || 0))) return { ok: false, msg: TR('Fondi insufficienti') };
  game.interchanges = game.interchanges || [];
  const ix = plan.ix;
  delete ix._geo;
  ix.id = game.interchanges.reduce((m, o) => Math.max(m, o.id), 0) + 1;
  ix.cost = plan.cost;
  for (const k of plan.land) {   // prato in piano alla quota dell'autostrada, niente alberi
    const x = k % game.size, y = (k - x) / game.size, t = game.map[y][x];
    const ge = rkGround(cloverGeo(ix), k, ix);
    if (t.elev !== ge) setElevation(x, y, ge);
    if (t.type === T.FOREST || t.type === T.SAND || t.type === T.ROCK || t.type === T.SNOW) t.type = T.GRASS;
  }
  if (plan.newRoad) {   // dove finisce sul prato: un tile di strada (o d'autostrada, con il suo senso) da continuare
    const keep = game.pathDir;
    if (plan.newPath === 'motorway') game.pathDir = plan.newDir;
    useTool(plan.newPath || 'road', plan.newRoad[0], plan.newRoad[1]);
    game.pathDir = keep;
  }
  game.interchanges.push(ix);
  markClover(ix, ix.id);
  rampRebuild();
  game.terrVer = (game.terrVer || 0) + 1;
  game.pathVer = (game.pathVer || 0) + 1;
  game.elecVer = (game.elecVer || 0) + 1;   // cavi e tubi passano anche sotto la curva
  game.dirty = true;
  return { ok: true, cost: plan.cost };
}

// grandezza dell'anello scelta (tasto V o il pulsante)
function loopSize() { return game.loopSize || 5; }
function cycleLoopSize() {
  const s = RAMPKIT.sizes, i = s.indexOf(loopSize());
  game.loopSize = s[(i + 1) % s.length];
  game.cloverKey = null;
  setTool('cloverLoop');
}

// anteprima: il tile del primo clic (verde) mentre si sceglie il secondo
function drawRampStart(c) {
  if (game.tool !== 'mwRamp' && game.tool !== 'roadCurve') return;
  let a = game.rampStart, col = '#5dff7a';
  // curva, prima del primo clic: la fine di strada sotto il mouse in verde (da lì si può partire) o in rosso
  if (!a && game.tool === 'roadCurve' && game.hover && inMap(game.hover.x, game.hover.y) && game.hover.deck) {   // sulla punta di una strada alzata (elevated.js)
    const J0 = skyJointAt(game.hover.x, game.hover.y);
    if (J0) { a = { x: J0.x, y: J0.y, air: true }; if (J0.used) col = '#ff5d5d'; }
  }
  else if (!a && game.tool === 'roadCurve' && game.hover && inMap(game.hover.x, game.hover.y) && game.map[game.hover.y][game.hover.x].path) {
    a = game.hover; if (rkCurveStarts(a).msg) col = '#ff5d5d';
  }
  if (!a || !inMap(a.x, a.y)) return;
  const J = a.air ? skyJointAt(a.x, a.y) : null;   // punta di una strada alzata: il riquadro alla sua quota
  const P = J ? (u, v) => iso(a.x, a.y, u, v, J.e) : surface(a.x, a.y), m = 0.06, k = 1 - m;
  c.save(); c.strokeStyle = col; c.lineWidth = 2;
  c.beginPath(); c.moveTo(...P(m, m)); c.lineTo(...P(k, m)); c.lineTo(...P(k, k)); c.lineTo(...P(m, k)); c.closePath(); c.stroke();
  c.restore();
}

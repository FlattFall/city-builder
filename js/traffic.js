// ---------- Traffico (richiesta dell'utente del 30/11: "se non lo fai bene si creano ingorghi") ----------
// Il giocatore non regola niente a mano: costruisce le strade e il gioco fa il resto.
//  - Incroci: il controllo dipende solo dalle strade che si incontrano (roadClass): precedenza a destra tra
//    strade uguali, stop per la strada più piccola, semaforo dove si incontrano due viali (o più grandi).
//    Un veicolo entra nell'incrocio solo se ha la precedenza e c'è posto dall'altra parte ("prenota"
//    l'incrocio: J.holders); dopo JUNC.maxWait s passa comunque (niente città bloccate per sempre).
//  - Traffico: ogni secondo si misura per ogni tile di strada quanti veicoli ci sono e quanti sono fermi
//    (game.traffic.lvl 0..1: verde, giallo, rosso). I percorsi nuovi evitano le strade intasate (findRoute).
//  - Viaggi quotidiani: gli abitanti vanno al lavoro, a scuola, a fare la spesa e al parco, poi tornano.
//    Vicino = a piedi, con una fermata servita = bus, altrimenti in auto (le auto si vedono in strada).
//  - Vista del traffico (tasto T): città scurita e strade colorate.
const TRAFFIC = { every: 1, alpha: 0.3, cost: 2.5, yellow: 0.3, red: 0.6 };
const JUNC = { stopT: 0.6, look: 1.7, maxWait: 8, line: 0.14, lightMin: 7, lightMax: 18, allRed: 1, amber: 1.2, minGreen: 2, rightWait: 4 };
const TRIPS = { cycle: 260, walk: 6, waveEvery: 150, waveLen: 25, waveMul: 2, carMax: 3, carsBase: 10, carsPerRes: 0.15, maxCars: 120, backMin: 15, backMax: 50, every: 0.5 };

// 0 terra, 1 strada (anche senso unico), 2 viale, 3 autostrada
function roadClass(p) { return p === 'dirt' ? 0 : p === 'avenue' ? 2 : p === 'highway' || p === 'motorway' ? 3 : 1; }
function laneCount(p) { return (PATHS[p] && PATHS[p].lanes) || 1; }
function trafficAt(k) { const tr = game.traffic; return tr && tr.map === game.map && k < tr.lvl.length ? tr.lvl[k] : 0; }
function trafficLevelColor(v) { return v >= TRAFFIC.red ? '#e04a3a' : v >= TRAFFIC.yellow ? '#f0c030' : '#3fbf5a'; }

// ---- griglia dei veicoli: blockedAhead guarda solo quelli vicini (con 150 veicoli tutti contro tutti era lento) ----
let vGrid = null;
function vCell(mx, my) { return (Math.floor(mx / 2) + 16) * 8192 + Math.floor(my / 2) + 16; }
function vGridBuild() {
  vGrid = new Map();
  for (const v of vehicles) {
    if (!v.pts) continue;
    const p = v.sp = vehiclePos(v), k = vCell(p.mx, p.my);   // v.sp = posizione in questo passo (v.pos è quella del disegno: con la velocità 2x/5x era vecchia)
    let l = vGrid.get(k); if (!l) vGrid.set(k, l = []);
    l.push(v);
  }
  if (typeof marchGhosts === 'function') for (const g of marchGhosts()) { const k = vCell(g.sp.mx, g.sp.my); let l = vGrid.get(k); if (!l) vGrid.set(k, l = []); l.push(g); }   // manifestanti in strada (protest.js): le auto dietro aspettano
  if (typeof lotGhosts === 'function') for (const g of lotGhosts()) { const k = vCell(g.sp.mx, g.sp.my); let l = vGrid.get(k); if (!l) vGrid.set(k, l = []); l.push(g); }   // auto che si muovono dentro i parcheggi col cancello (anim.js): i veicoli veri le aspettano
}
function nearVehicles(mx, my) {
  if (!vGrid) return vehicles;
  const out = [], cx = Math.floor(mx / 2) + 16, cy = Math.floor(my / 2) + 16;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = vGrid.get((cx + i) * 8192 + cy + j); if (l) for (const v of l) out.push(v); }
  return out;
}

// ---- incroci ----
// due file dello stesso viale/autostrada affiancate (vanno in senso opposto): non è un incrocio
function pairedSide(x, y, d) {
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (!inMap(nx, ny)) return false;
  const t = game.map[y][x], n = game.map[ny][nx], pt = PATHS[t.path];
  return !!(pt && pt.pair && t.path === n.path && n.dir === (t.dir + 2) % 4 && d % 2 !== t.dir % 2);
}
// Fine di un'autostrada a carreggiate con lo spazio per fare inversione (14/12, l'utente: "nell'autostrada si può
// fare inversione, si crea già lo spazio per far girare la macchina"): (x, y) è l'ultimo tile della sua carreggiata e
// quello accanto a sinistra (senso opposto) è il primo dell'altra; lì niente spartitraffico e si passa da una all'altra
function motorTurnEnd(x, y) {
  const t = game.map[y][x];
  if (t.path !== 'motorway' || t.main || t.bridge || t.ramp || t.air) return false;
  const L = (t.dir + 3) % 4, nx = x + DIRS[L].dx, ny = y + DIRS[L].dy;
  if (!inMap(nx, ny)) return false;
  const n = game.map[ny][nx];
  if (n.path !== 'motorway' || n.dir !== (t.dir + 2) % 4 || n.main || n.bridge || n.ramp || n.air || !roadLinked(x, y, L)) return false;
  const f = t.dir;
  const open = (a, b) => {   // dopo (nel senso f) non continua niente
    const ax = a + DIRS[f].dx, ay = b + DIRS[f].dy;
    if (!inMap(ax, ay)) return true;
    return !roadLinked(a, b, f) && !(typeof bridgeFromHead === 'function' && bridgeFromHead(a, b, f));
  };
  return open(x, y) && open(nx, ny);
}
function juncLink(x, y, d) {
  if (typeof bridgeFromHead === 'function' && bridgeFromHead(x, y, d)) return true;
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  if (!(roadLinked(x, y, d) && roadAt(nx, ny) && !pairedSide(x, y, d))) return false;
  const t = game.map[y][x], n = game.map[ny][nx];
  if (PATHS[t.path].motor && PATHS[n.path] && PATHS[n.path].motor) {   // due carreggiate che si toccano: conta solo se ci si passa
    const b = (d + 2) % 4;
    return (onewayOk(t, d) && onewayOk(n, d) && pairMoveOk(x, y, d, nx, ny)) || (onewayOk(n, b) && onewayOk(t, b) && pairMoveOk(nx, ny, b, x, y));
  }
  return true;
}
function junctionData() {
  const ver = (game.pathVer || 0) + ':' + game.bridges.size + ':' + (game.nextBridgeId || 0);
  const old = game.junc;
  if (old && old.ver === ver && old.map === game.map) return old;
  const N = game.size, jt = new Set();
  for (const k of game.pathKeys) {
    const x = k % N, y = (k - x) / N;
    if (!roadAt(x, y)) continue;
    let c = 0;
    for (let d = 0; d < 4; d++) if (juncLink(x, y, d)) c++;
    if (c >= 3) jt.add(k);
  }
  for (const k of [...jt]) {   // la fila accanto di un viale attraversato fa parte dello stesso incrocio
    const x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (!PATHS[t.path].pair) continue;
    const d = (t.dir + 3) % 4;
    if (pairedSide(x, y, d)) jt.add((y + DIRS[d].dy) * N + x + DIRS[d].dx);
  }
  const byTile = new Map(), list = [];
  for (const k of jt) {
    if (byTile.has(k)) continue;
    const J = { id: list.length + 1, tiles: new Set(), arms: [], holders: new Set(), app: [], phase: 0, phaseT: JUNC.lightMin, allRed: 0 };
    list.push(J);
    const stack = [k]; byTile.set(k, J);
    while (stack.length) {
      const q = stack.pop(), x = q % N, y = (q - x) / N;
      J.tiles.add(q);
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy, nk = ny * N + nx;
        if (!inMap(nx, ny) || !jt.has(nk) || byTile.has(nk)) continue;
        if (!roadLinked(x, y, d)) continue;
        byTile.set(nk, J); stack.push(nk);
      }
    }
    // bracci: strade fuori dall'incrocio collegate a un suo tile
    for (const q of J.tiles) {
      const x = q % N, y = (q - x) / N;
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy, nk = ny * N + nx;
        if (J.tiles.has(nk) || !juncLink(x, y, d)) continue;
        const br = typeof bridgeFromHead === 'function' && bridgeFromHead(x, y, d);
        const p = br ? bridgePath(br) : game.map[ny][nx].path;
        J.arms.push({ x, y, d: (d + 2) % 4, cls: roadClass(p) });
      }
    }
    const cls = J.arms.map(a => a.cls), top = Math.max(...cls, 0);
    const motor = [...J.tiles].some(q => game.map[(q - q % N) / N][q % N].path === 'motorway');
    const highAxes = new Set(J.arms.filter(a => a.cls >= 2).map(a => a.d % 2));
    J.top = top;
    J.type = motor ? 'stop' : highAxes.size === 2 ? 'light' : cls.every(c => c === top) ? 'yield' : 'stop';
    // due viali che si incrociano: nel quadrato ci si gira anche (inversione), quindi dentro passa una
    // direzione alla volta (altrimenti chi gira in tondo e chi va dritto si bloccano a vicenda per sempre)
    J.box = !motor && [...J.tiles].filter(q => PATHS[game.map[(q - q % N) / N][q % N].path].pair).length >= 4 &&
      new Set([...J.tiles].map(q => game.map[(q - q % N) / N][q % N].dir % 2)).size === 2;
  }
  game.junc = { ver, map: game.map, byTile, list };
  return game.junc;
}
function junctionAt(x, y) { const jd = game.junc; return jd && jd.map === game.map ? jd.byTile.get(y * game.size + x) || null : null; }

// dove si trova il veicolo lungo il percorso: tile attuale, prossimo tile e quanto manca al bordo
function vehStep(v) {
  // i punti in più prima e dopo il percorso (manovre nel parcheggio, anim.js) valgono come il primo e l'ultimo tile
  const o = v.ptOff || 0, j = Math.max(0, Math.min(2 * (v.tiles.length - 1), v.seg - o));
  if (j % 2 === 0) return { cur: v.tiles[j / 2], next: v.tiles[j / 2 + 1], i: j / 2 };
  const i = (j + 1) / 2;
  return { cur: v.tiles[i], next: null, i };
}
const tileKeyOf = n => n[1] * game.size + n[0];

function updateLights(jd, dt) {
  // semaforo "intelligente" (richiesta dell'utente): il verde resta a chi ha macchine; se da questa parte non
  // arriva nessuno e dall'altra sì, si passa subito (dopo JUNC.minGreen); con macchine da tutte e due le parti
  // si alterna con il verde più lungo dove la coda è più lunga. Giallo (JUNC.amber), poi tutto rosso (allRed).
  for (const J of jd.list) {
    if (J.type !== 'light') continue;
    if (J.amber > 0) {
      J.amber -= dt;
      if (J.amber <= 0) { J.phase = 1 - J.phase; J.allRed = JUNC.allRed; }
      continue;
    }
    if (J.allRed > 0) { J.allRed -= dt; if (J.allRed <= 0) { J.phaseT = J.next || JUNC.lightMin; J.green = 0; } continue; }
    J.phaseT -= dt; J.green = (J.green || 0) + dt;
    const dem = [0, 0];
    for (const v of J.app) dem[v._ap.d % 2]++;
    const mine = dem[J.phase], other = dem[1 - J.phase];
    if (other && ((!mine && J.green >= JUNC.minGreen) || J.phaseT <= 0)) {
      J.amber = JUNC.amber;
      J.next = Math.max(JUNC.lightMin, Math.min(JUNC.lightMax, JUNC.lightMin + 1.5 * other));
    } else if (J.phaseT <= 0) J.phaseT = 0.01;   // nessuno dall'altra parte: il verde resta
  }
}

// prima di muovere i veicoli: griglia, incroci, semafori, traffico, viaggi
function trafficPrepare(dt) {
  game.simT = (game.simT || 0) + dt;
  vGridBuild();
  const jd = junctionData();
  for (const J of jd.list) { J.app = []; J.inside = 0; }
  for (const v of vehicles) {
    v._ap = null; v._in = null;
    if (!v.tiles || v.kind === 'ship') continue;
    const s = vehStep(v);
    const curJ = s.cur && !s.cur[2] ? jd.byTile.get(tileKeyOf(s.cur)) : null;
    v._in = curJ || null;
    if (curJ) curJ.inside++;
    if (s.next && !s.next[2] && s.cur) {
      const J = jd.byTile.get(tileKeyOf(s.next));
      if (J && J !== curJ) {
        const b = v.pts[v.seg + 1], p = vehiclePos(v);
        const d = DIRS.findIndex(D => D.dx === s.next[0] - s.cur[0] && D.dy === s.next[1] - s.cur[1]);
        let cls = 1;
        if (s.cur[2]) { const br = bridgeAt(s.cur[0], s.cur[1]); cls = roadClass(bridgePath(br)); }
        else cls = roadClass(game.map[s.cur[1]][s.cur[0]].path);
        v._ap = { J, d, cls, rem: Math.hypot(b[0] - p.mx, b[1] - p.my), i: s.i };
        J.app.push(v);
      }
    }
  }
  for (const J of jd.list) for (const h of J.holders) if (h._in !== J && !(h._ap && h._ap.J === J) || !vehicles.includes(h)) { J.holders.delete(h); if (h.jGrant === J.id) h.jGrant = 0; }
    // ha il permesso ma è fermo PRIMA dell'incrocio (in coda dietro a qualcuno): lo restituisce, così non blocca chi
    // attraversa; lo richiederà alla linea (prima tenevano fermo l'incrocio e si formava l'ingorgo a griglia)
    else if (h._in !== J && (h.waited || 0) > 2) { J.holders.delete(h); if (h.jGrant === J.id) h.jGrant = 0; }
  updateLights(jd, dt);
  trafficTick(dt);
  tripsTick(dt);
}

// il primo tile dopo l'incrocio ha già una coda ferma? allora non si entra (si resterebbe in mezzo)
function exitFree(v, a) {
  let k = a.i + 1;
  while (k < v.tiles.length && !v.tiles[k][2] && a.J.tiles.has(tileKeyOf(v.tiles[k]))) k++;
  const e = v.tiles[k];
  if (!e || e[2]) return true;
  const p = k > 0 ? v.tiles[k - 1] : e, dOut = DIRS.findIndex(D => D.dx === e[0] - p[0] && D.dy === e[1] - p[1]);
  let n = 0;
  for (const o of nearVehicles(e[0] + 0.5, e[1] + 0.5)) {
    if (o === v || o.kind === 'ship' || !o.sp) continue;
    if (Math.floor(o.sp.mx) !== e[0] || Math.floor(o.sp.my) !== e[1] || o.sp.layer) continue;
    if (vehicleDir(o) !== dOut) continue;
    if ((o.waited || 0) > 0.3 || (o.jWait || 0) > 0.3) n++;
    // c'è spazio dopo l'incrocio? chi è ancora all'inizio del tile d'uscita occupa il posto (si resterebbe in mezzo)
    else { const into = DIRS[dOut].dx ? (DIRS[dOut].dx > 0 ? o.sp.mx - e[0] : e[0] + 1 - o.sp.mx) : (DIRS[dOut].dy > 0 ? o.sp.my - e[1] : e[1] + 1 - o.sp.my); if (into < 0.35 && laneCount(game.map[e[1]][e[0]].path) < 2) n++; }
  }
  if (n >= laneCount(game.map[e[1]][e[0]].path)) return false;
  return linkRoom(v, a, k, dOut);
}
// C'è posto per tutta l'auto nel tratto dopo l'incrocio, fino al prossimo incrocio? (01/12, segnalazione dell'utente: in
// una città densa con incroci ogni 3 tile chi entrava restava fermo in mezzo all'incrocio perché la coda dopo era piena,
// e due incroci vicini si bloccavano a vicenda per sempre). Si contano le auto nel tratto nella stessa direzione e chi
// ha già il permesso verso la stessa uscita; se non c'è posto si aspetta sulla linea, senza occupare l'incrocio.
function linkRoom(v, a, k, dOut) {
  const keys = new Map(); let len = 0;
  for (let m = k; m < v.tiles.length && len < 6; m++) {
    const t = v.tiles[m]; if (t[2] || junctionAt(t[0], t[1])) break;
    const q = v.tiles[m - 1], d = DIRS.findIndex(D => D.dx === t[0] - q[0] && D.dy === t[1] - q[1]);
    if (d !== dOut && len > 0) { keys.set(tileKeyOf(t), d); len++; break; }   // il percorso gira (verso casa): basta così
    keys.set(tileKeyOf(t), d); len++;
  }
  if (k + len >= v.tiles.length) return true;              // si arriva a destinazione nel tratto
  const lanes = laneCount(game.map[v.tiles[k][1]][v.tiles[k][0]].path);
  let occ = 2 * halfLen(v) + 0.12;
  const seen = new Set();
  for (const key of keys.keys()) {
    const x = key % game.size, y = (key - x) / game.size;
    for (const o of nearVehicles(x + 0.5, y + 0.5)) {
      if (o === v || seen.has(o) || o.kind === 'ship' || o.kind === 'ped' || !o.sp || o.sp.layer) continue;
      if (Math.floor(o.sp.mx) !== x || Math.floor(o.sp.my) !== y || vehicleDir(o) !== keys.get(key)) continue;
      seen.add(o); occ += 2 * halfLen(o) + 0.12;
    }
  }
  for (const h of a.J.holders) if (h !== v && !seen.has(h) && (h.jOut ?? h.jDir) === dOut) occ += 2 * halfLen(h) + 0.12;
  return occ <= len * lanes + 0.05;
}
// i tile dell'incrocio che il veicolo attraversa sono liberi da auto ferme (non si entra per restare bloccati in mezzo)
function boxClear(v, a) {
  for (let k = a.i + 1; k < v.tiles.length && !v.tiles[k][2] && a.J.tiles.has(tileKeyOf(v.tiles[k])); k++) {
    const e = v.tiles[k];
    for (const o of nearVehicles(e[0] + 0.5, e[1] + 0.5)) {
      if (o === v || o.kind === 'ship' || !o.sp || o.sp.layer) continue;
      if (Math.floor(o.sp.mx) === e[0] && Math.floor(o.sp.my) === e[1] && ((o.waited || 0) > 0.3 || (o.jWait || 0) > 0.3)) return false;
    }
  }
  return true;
}
// chi sta davvero arrivando all'incrocio: un'auto ferma in coda vicino all'incrocio non arriva (prima chi era allo
// stop la aspettava fino a maxWait e dietro si formava una fila enorme, segnalazione dell'utente)
// Dove esce il veicolo dall'incrocio (senso di marcia all'uscita) e se due manovre si tagliano la strada
// (richiesta dell'utente del 01/12: le auto aspettavano tanto per attraversare; ora si aspetta solo chi ci taglia
// davvero: chi gira a destra si incrocia solo con chi va nella stessa strada, chi va dritto non aspetta chi arriva
// di fronte e va dritto, chi gira a sinistra aspetta chi viene di fronte)
function moveOut(v, a) {
  if (a.out != null) return a.out;
  let k = a.i + 1;
  while (k < v.tiles.length && !v.tiles[k][2] && a.J.tiles.has(tileKeyOf(v.tiles[k]))) k++;
  const e = v.tiles[k], p = v.tiles[k - 1];
  a.out = e && p ? DIRS.findIndex(D => D.dx === e[0] - p[0] && D.dy === e[1] - p[1]) : a.d;
  if (a.out < 0) a.out = a.d;
  return a.out;
}
function turnOf(i, o) { return o === i ? 'straight' : o === (i + 1) % 4 ? 'right' : 'left'; }
// Conflitti dalla geometria vera (01/12: prima una tabella a regole, ma chi girava a destra e chi girava a sinistra
// dall'altra strada passavano dallo stesso punto e si scontravano di muso): il percorso di ogni manovra dentro il tile
// (come routePoints: bordo d'entrata, punto di mezzo, bordo d'uscita, corsia a destra di 0.18) e due manovre si tagliano
// se i percorsi passano a meno di MOVE_GAP
const MOVE_GAP = 0.28;
function movePath(i, o) {
  const right = d => [-DIRS[d].dy, DIRS[d].dx], from = (i + 2) % 4, ri = right(i), ro = right(o), off = 0.18;
  const A = [MID_UV[from][0] + ri[0] * off, MID_UV[from][1] + ri[1] * off], B = [MID_UV[o][0] + ro[0] * off, MID_UV[o][1] + ro[1] * off];
  const M = i % 2 !== o % 2 ? turnMid(i, o, off, off) : [0.5 + (ri[0] + ro[0]) / 2 * off, 0.5 + (ri[1] + ro[1]) / 2 * off];
  const pts = [];
  for (let k = 0; k <= 10; k++) { const t = k / 10, a = t < 0.5 ? A : M, b = t < 0.5 ? M : B, f = t < 0.5 ? t * 2 : t * 2 - 1; pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return pts;
}
let MOVE_CONF = null;
function movesConflict(i1, o1, i2, o2) {
  if (i1 === i2) return false;            // stessa corsia: si va in fila
  if (o1 === o2) return true;             // si entra nella stessa strada
  if (!MOVE_CONF) {
    MOVE_CONF = new Uint8Array(256);
    const P = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) P[a * 4 + b] = movePath(a, b);
    for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) {
      let m = 9; for (const p of P[x]) for (const q of P[y]) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1]));
      MOVE_CONF[x * 16 + y] = m < MOVE_GAP ? 1 : 0;
    }
  }
  return MOVE_CONF[(i1 * 4 + o1) * 16 + i2 * 4 + o2] === 1;
}
// (anche chi è fermo sulla sua linea: prima contava come in arrivo e allo stop si aspettava lui, che magari aspettava a sua volta)
// Incroci di più tile (viale con una strada, 01/12): si confronta il percorso vero delle due auto dentro l'incrocio
// (punti ogni 0.1 tile, conflitto sotto MOVE_GAP). Prima bastava andare sullo stesso asse: chi girava a sinistra
// tagliava la strada a chi arrivava di fronte e si scontravano di muso (segnalazione dell'utente).
function junctionPath(v, J) {
  // solo il pezzo dei prossimi JUNC_LOOK tile: negli incroci lunghi (una strada accanto a un viale fa un incrocio di
  // 20-30 tile) chi è lontano non taglia la strada a nessuno; prima si aspettava un'auto in fondo all'incrocio
  if (v._jp && v._jp.J === J && v._jp.pts === v.pts && v._jp.seg === v.seg) return v._jp.s;
  const s = []; let inside = false, len = 0;
  const P = vehiclePos(v);
  let px = P.mx, py = P.my;
  for (let k = Math.max(0, v.seg); k < v.pts.length - 1 && len < JUNC_LOOK; k++) {
    const A = k === v.seg ? [px, py, 0, 0, v.pts[k][4]] : v.pts[k], B = v.pts[k + 1], d = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.max(1, Math.ceil(d / 0.1));
    let any = false;
    for (let q = 0; q < n; q++) { const mx = A[0] + (B[0] - A[0]) * q / n, my = A[1] + (B[1] - A[1]) * q / n;
      if ((A[4] || 0) === 0 && J.tiles.has(Math.floor(my) * game.size + Math.floor(mx))) { s.push(mx, my); any = true; } }
    if (any) { inside = true; len += d; } else if (inside) break;
  }
  v._jp = { J, pts: v.pts, seg: v.seg, s };
  return s;
}
const JUNC_LOOK = 2.6;
function bigConflict(v, a, h, hd = h.jDir) {
  // stessa entrata e stessa uscita: si va in fila (con uscite diverse, es. chi fa inversione e chi gira, si guarda il percorso)
  if (hd === a.d && moveOut(v, a) === (h === v ? -1 : h._ap && h._ap.J === a.J ? moveOut(h, h._ap) : (h.jOut ?? h.jDir))) return false;
  const p = junctionPath(v, a.J), q = junctionPath(h, a.J), g2 = MOVE_GAP * MOVE_GAP;
  for (let i = 0; i < p.length; i += 2) for (let j = 0; j < q.length; j += 2) { const dx = p[i] - q[j], dy = p[i + 1] - q[j + 1]; if (dx * dx + dy * dy < g2) return true; }
  return false;
}
function coming(o) { return !((o.waited || 0) > 0.5) && !((o.jWait || 0) > 0.5) && !(o.crash > 0); }
function canEnter(v, a) {
  const J = a.J;
  // aspetta da troppo e l'incrocio è vuoto (nessuno dentro e nessuno con il permesso che sta entrando): passa.
  // Prima bastava che nessuno fosse sul tile: chi aveva il permesso ma era ancora sulla linea non contava, ed entravano
  // più auto dirette alla stessa uscita, che poi si bloccavano a vicenda per sempre (segnalazione dell'utente del 01/12)
  const othersIn = [...J.holders].some(h => h !== v);
  if ((v.jWait || 0) > JUNC.maxWait && !J.inside && !othersIn) return true;
  // ingorgo a griglia che non si scioglie: dopo un minuto passa comunque, ma solo se chi è dentro è fermo da tanto
  if ((v.jWait || 0) > 60 && [...J.holders].every(h => h === v || (h.waited || 0) > 20)) return true;
  // incroci grandi: niente auto ferme sul percorso dentro; incroci di un tile: basta chi ci taglia la strada (sotto)
  if (!exitFree(v, a) || (J.tiles.size > 1 && !boxClear(v, a))) return false;
  if (J.box) for (const h of J.holders) if (h !== v && h.jDir !== a.d) return false;   // quadrato di due viali: una direzione alla volta
  if (J.type === 'light' && !(J.allRed <= 0 && !(J.amber > 0) && J.phase === a.d % 2)) return false;
  const out = moveOut(v, a);
  // incrocio di un tile: si aspetta solo chi ci taglia la strada; incroci più grandi (viali): un asse alla volta come prima
  // (lì con più auto dentro insieme si bloccavano a vicenda)
  const small = J.tiles.size === 1;
  for (const h of J.holders) if (h !== v && (small ? movesConflict(a.d, out, h.jDir, h.jOut ?? h.jDir) : bigConflict(v, a, h))) return false;
  // chi aspetta da molto più tempo passa prima (01/12: negli incroci lunghi chi arrivava dopo entrava sempre e uno
  // restava fermo sulla linea per minuti). Solo se quello che aspetta potrebbe entrare (dopo ha posto), così non si blocca nessuno.
  const myW = v.jWait || 0;
  for (const o of J.app) {
    if (o === v || !((o.jWait || 0) > 4 && o.jWait > myW + 2) || o._ap.d === a.d) continue;
    const oo = moveOut(o, o._ap);
    if (!(small ? movesConflict(a.d, out, o._ap.d, oo) : bigConflict(v, a, o, o._ap.d))) continue;
    if (J.type === 'light' && !(J.allRed <= 0 && !(J.amber > 0) && J.phase === o._ap.d % 2)) continue;   // lui ha il rosso
    if (exitFree(o, o._ap)) return false;
  }
  if (J.type === 'light' && !small) return true;
  if (J.type === 'light') return true;
  if (a.cls < J.top) {   // stop: ci si ferma, poi si passa se dalla strada più grande non arriva nessuno
    if ((v.jWait || 0) < JUNC.stopT) return false;
    for (const o of J.app) if (o !== v && o._ap.cls > a.cls && o._ap.rem < JUNC.look && coming(o) && (!small || movesConflict(a.d, out, o._ap.d, moveOut(o, o._ap)))) return false;
  } else if (J.type === 'yield' && (v.jWait || 0) < JUNC.rightWait) {   // precedenza a chi arriva da destra
    const fromRight = (a.d + 3) % 4;
    for (const o of J.app) if (o !== v && o._ap.d === fromRight && o._ap.rem < JUNC.look && coming(o) && (!small || movesConflict(a.d, out, o._ap.d, moveOut(o, o._ap)))) return false;
  }
  return true;
}
// true = il veicolo resta fermo alla linea dell'incrocio (simUpdate non lo muove)
function junctionHold(v, dt) {
  const a = v._ap;
  if (!a || v.kind === 'police' || v.kind === 'ship' || ((v.kind === 'fire' || v.kind === 'ambulance') && !v.calm)) return false;   // con la sirena si passa
  if (v.jGrant === a.J.id) return false;
  const step = v.speed * ((v.pts[v.seg][3] || 1) + (v.pts[v.seg + 1][3] || 1)) / 2 * dt;
  if (a.rem - step > JUNC.line) return false;   // non arriva ancora alla linea
  if (canEnter(v, a)) { v.jGrant = a.J.id; v.jDir = a.d; v.jOut = moveOut(v, a); a.J.holders.add(v); v.jWait = 0; return false; }
  // si ferma proprio sulla linea
  const A = v.pts[v.seg], B = v.pts[v.seg + 1], len = Math.hypot(B[0] - A[0], B[1] - A[1]);
  if (a.rem > JUNC.line) v.s = Math.max(v.s, len - JUNC.line);
  v.jWait = (v.jWait || 0) + dt;
  return true;
}

// ---- misura del traffico ----
function trafficTick(dt) {
  const N = game.size;
  let tr = game.traffic;
  if (!tr || tr.map !== game.map) tr = game.traffic = { map: game.map, lvl: new Float32Array(N * N), t: 0 };
  if ((tr.t -= dt) > 0) return;
  tr.t = TRAFFIC.every;
  const moving = new Map(), waiting = new Map();
  for (const v of vehicles) {
    if (v.kind === 'ship' || !v.pts) continue;
    const p = vehiclePos(v);
    if (p.layer) continue;
    const x = Math.floor(p.mx), y = Math.floor(p.my);
    if (!inMap(x, y)) continue;
    const k = y * N + x, w = (v.waited || 0) > 0.3 || (v.jWait || 0) > 0.3 || v.crash > 0;
    const m = w ? waiting : moving;
    m.set(k, (m.get(k) || 0) + (v.kind === 'bus' ? 2 : 1));
  }
  let red = 0;
  for (const k of game.pathKeys) {
    const x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (netOf(t.path) !== 'road') { tr.lvl[k] = 0; continue; }
    const s = Math.min(1, ((waiting.get(k) || 0) * 0.45 + (moving.get(k) || 0) * 0.12) / laneCount(t.path));
    tr.lvl[k] = tr.lvl[k] * (1 - TRAFFIC.alpha) + s * TRAFFIC.alpha;
    if (tr.lvl[k] >= TRAFFIC.red) red++;
  }
  tr.red = red;
  // il primo ingorgo della partita: un consiglio (anche al posto di un passo fisso del tutorial)
  if (red >= 3 && !game.trafficTip && typeof toast === 'function') {
    game.trafficTip = true;
    toast(TR('🚗 Primo ingorgo! Premi {k} per la vista del traffico: fermate del bus e viali lo sciolgono.', { k: typeof keyOf === 'function' ? keyName(keyOf('traffic')) : 'T' }));
  }
  if (game.trafficView) requestDraw();
}

// ---- viaggi quotidiani ----
function tripsState() {
  if (!game.trips || game.trips.map !== game.map) game.trips = { map: game.map, acc: 0, wave: TRIPS.waveEvery, waveOn: 0, back: [], cur: { car: 0, bus: 0, walk: 0, metro: 0, ferry: 0 }, last: null, minT: 60, cache: null, cacheT: 0 };
  return game.trips;
}
// mete possibili (rifatte ogni 5 s): lavoro, negozi, parchi
function tripCache(S) {
  if (S.cache && S.cacheT > 0) return S.cache;
  S.cacheT = 5;
  const all = [...game.buildings.values()];
  S.cache = {
    jobs: all.filter(b => jobsOf(b) && (b.workers || 0) > 0 && accessTiles(b).length),
    shops: all.filter(b => SHOPS[b.kind] && (b.workers || 0) > 0 && accessTiles(b).length),
    parks: all.filter(b => (PARKS[b.kind] || SPORT[b.kind] || (typeof isLeisure === 'function' && isLeisure(b) && (b.workers || 0) > 0)) && accessTiles(b).length),   // anche al campetto, al cinema, a teatro, in piscina
    homes: all.filter(b => isHome(b) && (b.residents || 0) > 0 && accessTiles(b).length),
  };
  return S.cache;
}
function nearestOf(list, h, maxD, pick = 3) {
  const c = list.map(b => [distHome(b, h), b]).filter(([d]) => d <= maxD).sort((a, b) => a[0] - b[0]).slice(0, pick);
  return c.length ? c[Math.floor(Math.random() * c.length)][1] : null;
}
function pickTripDest(h, C) {
  const r = Math.random();
  if (r < 0.45 && (h.employed || 0) > 0) {   // al lavoro: un'azienda raggiungibile (vicina o con il bus)
    const ok = C.jobs.filter(b => distHome(b, h) <= jobRadiusOf(b.kind) || (typeof busLinked === 'function' && busLinked(h, b)));
    if (ok.length) return ok[Math.floor(Math.random() * ok.length)];
  }
  if (r < 0.6 && h.edu) { const ks = Object.keys(h.edu), s = game.buildings.get(h.edu[ks[Math.floor(Math.random() * ks.length)]]); if (s) return s; }
  if (r < 0.85) { const s = nearestOf(C.shops, h, 40); if (s) return s; }
  // al parco, o a trovare qualcuno in un'altra casa (così anche una città piccola ha un po' di traffico)
  return nearestOf(C.parks, h, 24) || (Math.random() < 0.5 && nearestOf(C.shops, h, 60)) || nearestOf(C.homes.filter(o => o !== h && distHome(o, h) > TRIPS.walk), h, 40, 8);
}
// tempo senza traffico del percorso (per sapere quanto si perde negli ingorghi)
function freeTime(pts, speed) {
  let t = 0;
  for (let i = 1; i < pts.length; i++) t += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) / (speed * ((pts[i][3] || 1) + (pts[i - 1][3] || 1)) / 2);
  return t;
}
// opt (anim.js) = auto che esce dal parcheggio del supermercato: { route, pre (punti della retromarcia prima del
// percorso), skip, color, model }: parte comunque, dal punto dove si trova
function spawnCommute(from, to, home, back, people = 1, opt) {
  // auto in giro per i viaggi in proporzione agli abitanti (prima fino a 120 anche in un paese: quando qualcosa
  // rallentava ne partivano sempre di nuove e l'ingorgo cresceva, segnalazione dell'utente del 01/12)
  if (!opt && vehicles.length >= Math.min(TRIPS.maxCars, TRIPS.carsBase + (game.population || 0) * TRIPS.carsPerRes)) return false;
  // chi torna a casa lascia l'auto nel posto di casa, in un Parcheggio vicino o in strada (parking.js)
  const hp = back && typeof homeParkGoal === 'function' ? ((opt && opt.hp) || homeParkGoal(home)) : null;
  const starts = accessTiles(from), goals = hp ? hp.goals : accessTiles(to);
  if (!opt && (!starts.length || !goals.length)) return false;
  let route = opt ? opt.route : findRoute(starts, goals);
  if (!route && hp && hp.type !== 'street') route = findRoute(starts, accessTiles(to));
  if (!route || route.length < 2) return false;
  const plan = hp ? homeParkPlan(home, hp, route) : null;
  if (plan) route = plan.route;
  let pts = routePoints(route, false), ptOff = 0;
  if (opt) { pts = [...opt.pre, ...pts.slice(opt.skip || 0)]; ptOff = opt.pre.length - (opt.skip || 0); }
  else if (!spotFree(pts[0])) return false;   // davanti alla porta c'è già un'auto ferma: non si parte una sopra l'altra
  const homeTile = plan ? plan.apply(pts) : null;
  // al supermercato si entra nel parcheggio e si parcheggia (anim.js): il percorso si allunga fino al posto
  const park = !back && (!opt || opt.park) && typeof lotReserve === 'function' && PARK[to.kind] && PARK[to.kind].door ? lotReserve(to, route, pts) : null;
  const t0 = game.simT, free = freeTime(pts, CAR_SPEED), hid = home.id, fid = to.id, oid = from.id;
  const v = spawnVehicle({ kind: 'car', commute: true, people, tiles: route, pts, ptOff, speed: CAR_SPEED,
    color: opt ? opt.color : CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], model: opt ? opt.model : undefined, lotTile: (opt && opt.lotTile) || (park ? park.tile : null), lotTile2: homeTile,
    arrive() {
      const h = game.buildings.get(hid);
      if (h && free > 0) { const r = Math.max(1, (game.simT - t0) / free); h.commute = h.commute == null ? r : h.commute * 0.7 + r * 0.3; }
      const car = park ? lotCarIn(park, this) : null;   // parcheggiata: al ritorno riparte la stessa auto
      if (plan) plan.arrived(this, people);
      if (!back) tripsState().back.push({ t: game.simT + TRIPS.backMin + Math.random() * (TRIPS.backMax - TRIPS.backMin), from: fid, to: oid, home: hid, people, car });
    },
    cancel() {} });
  if (park) lotOf(to).res[park.spot] = v;   // posto prenotato finché l'auto è in viaggio
  if (plan) plan.reserve(v);
  return true;
}
function noteTrip(mode, n = 1) { const S = tripsState(); S.cur[mode] += n; }
function tripsTick(dt) {
  const S = tripsState();
  S.cacheT -= dt;
  // (0.60.0) auto messe in coda dal giro di prima: ogni partenza cerca un percorso in tutta la città (1-3 ms nelle
  // città grandi) e prima ne partivano fino a 12 nello stesso passo; ora una subito e le altre nei passi dopo
  if (S.queue && S.queue.length) for (let k = Math.max(1, Math.ceil(S.queue.length / 4)); k > 0 && S.queue.length; k--) {
    const q = S.queue.shift(), h = game.buildings.get(q.h), dest = game.buildings.get(q.d);
    if (h && dest) spawnCommute(h, dest, h, false, q.p);
  }
  if ((S.minT -= dt) <= 0) { S.minT = 60; S.last = S.cur; S.cur = { car: 0, bus: 0, walk: 0, metro: 0, ferry: 0 }; }
  // ritorni a casa
  for (let i = S.back.length - 1; i >= 0; i--) {
    const r = S.back[i];
    if (r.t > game.simT) continue;
    S.back.splice(i, 1);
    const f = game.buildings.get(r.from), to = game.buildings.get(r.to), h = game.buildings.get(r.home);
    if (r.car != null && f && typeof lotCarLeave === 'function' && lotCarLeave(f, r)) continue;   // l'auto è nel parcheggio: la gente torna e riparte (anim.js)
    if (f && to && h && !spawnCommute(f, to, h, true, r.people || 1) && (r.n = (r.n || 0) + 1) < 5) { r.t = game.simT + 3; S.back.push(r); }   // riprova tra poco
  }
  // ondata (tutti al lavoro): ogni tanto per un po' partono più viaggi
  if ((S.wave -= dt) <= 0) { S.wave = TRIPS.waveEvery; S.waveOn = TRIPS.waveLen; }
  if (S.waveOn > 0) S.waveOn -= dt;
  if ((S.acc += dt) < TRIPS.every) return;
  const step = S.acc; S.acc = 0;
  if (!game.population) return;
  const C = tripCache(S);
  if (!C.homes.length) return;
  let n = game.population / TRIPS.cycle * step * (S.waveOn > 0 ? 1 + (TRIPS.waveMul - 1) * lawFx('commute') : 1) * tripHourMul();   // di notte si esce poco (daynight.js); lavoro da casa = ora di punta più leggera (laws.js)
  n = Math.floor(n) + (Math.random() < n % 1 ? 1 : 0);
  let cars = 0;
  for (let i = 0; i < Math.min(n, 12); i++) {
    // una casa a caso, pesata sugli abitanti
    let r = Math.random() * C.homes.reduce((s, b) => s + b.residents, 0), h = C.homes[0];
    for (const b of C.homes) { r -= b.residents; if (r <= 0) { h = b; break; } }
    if (!game.buildings.has(h.id)) continue;
    const dest = pickTripDest(h, C);
    if (!dest || !game.buildings.has(dest.id)) continue;
    const d = distHome(dest, h);
    if (d <= TRIPS.walk * walkMul() * lawFx('walkTrips') * footMul(h)) { noteTrip('walk'); continue; }   // con una via pedonale vicino a casa si va a piedi più lontano (footpath.js)   // domeniche a piedi (laws.js)   // con la pioggia si cammina meno (weather.js)
    if (typeof metroLinked === 'function' && metroLinked(h, dest)) { noteTrip('metro'); metroRide(h, dest); continue; }   // in metro (metro.js)
    if (typeof ferryLinked === 'function' && ferryLinked(h, dest)) { noteTrip('ferry'); ferryRide(h, dest); continue; }   // in traghetto (ferry.js)
    if (typeof busLinked === 'function' && busLinked(h, dest)) { noteTrip('bus'); continue; }
    // più persone della stessa casa nella stessa auto (richiesta dell'utente: prima una persona per auto)
    const p = Math.max(1, Math.min(TRIPS.carMax, h.residents, n - i, 1 + Math.floor(Math.random() * TRIPS.carMax)));
    noteTrip('car', p); i += p - 1;
    if (typeof homeCarTrip === 'function' && homeCarTrip(h, dest, p)) continue;   // con l'auto di casa parcheggiata: prima ci si va a piedi (parking.js)
    if (++cars > 1) { (S.queue || (S.queue = [])).push({ h: h.id, d: dest.id, p }); continue; }   // le altre nei prossimi passi
    spawnCommute(h, dest, h, false, p);
  }
}
// come si muove la gente (finestra Produzione): viaggi dell'ultimo minuto
function tripModes() {
  const S = game.trips && game.trips.map === game.map ? game.trips : null;
  if (!S) return null;
  const m = S.last || S.cur, tot = m.car + m.bus + m.walk + (m.metro || 0) + (m.ferry || 0);
  return tot ? { car: m.car, bus: m.bus, walk: m.walk, metro: m.metro || 0, ferry: m.ferry || 0, tot } : null;
}

// ---- vista del traffico (tasto T) ----
// (0.44.0: la usa ancora solo chi carica traffic.js da solo; nel gioco la sostituisce quella di mapviews.js, che apre le mappe a colori)
function toggleTrafficView() {
  if (!game.started) return;
  game.trafficView = !game.trafficView;
  const btn = document.getElementById('traffic-btn');
  if (btn) btn.classList.toggle('active', !!game.trafficView);
  if (typeof toast === 'function') toast(game.trafficView ? TR('Traffico: verde = scorre, giallo = rallenta, rosso = ingorgo') : TR('Vista del traffico nascosta'));
  requestDraw();
}
function drawTrafficOverlay(c) {
  const N = game.size, tr = game.traffic && game.traffic.map === game.map ? game.traffic : null;
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = 'rgba(14,18,26,0.55)'; c.fillRect(0, 0, c.canvas.width, c.canvas.height);
  c.restore();
  for (const k of game.pathKeys) {
    const x = k % N, y = (k - x) / N, t = game.map[y][x];
    if (netOf(t.path) !== 'road') continue;
    const h = cornerHeights(x, y), P = (u, v) => iso(x, y, u, v, heightIn(h, u, v));
    c.globalAlpha = 0.85;
    poly(c, [P(0.08, 0.08), P(0.92, 0.08), P(0.92, 0.92), P(0.08, 0.92)], trafficLevelColor(tr ? tr.lvl[k] : 0));
  }
  for (const br of game.bridges.values()) {   // sui ponti il colore delle teste
    if (isTunnel(br)) continue;
    const k = br.y0 * N + br.x0, col = trafficLevelColor(tr ? tr.lvl[k] : 0);
    c.strokeStyle = col; c.lineWidth = 4; c.globalAlpha = 0.85; c.beginPath();
    for (let s = 0; s <= 2 * br.n - (br.open ? 1 : 0); s++) {
      const mx = br.x0 + 0.5 + DIRS[br.d].dx * s / 2, my = br.y0 + 0.5 + DIRS[br.d].dy * s / 2;
      const p = iso(0, 0, mx, my, deckHeight(br, mx, my));
      if (s) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]);
    }
    c.stroke();
  }
  c.globalAlpha = 1;
}

// ---- semafori e cartelli agli incroci (disegnati con il tile, solo da vicino) ----
// Semafori e stop del tile: con JUNC_DEFER (un elenco) non si disegnano subito ma si mettono da parte con la
// loro profondità, così drawFrame li disegna in ordine con le auto dello stesso tile (segnalazione dell'utente:
// le auto ferme passavano sopra al cartello anche quando ci stavano dietro)
let JUNC_DEFER = null;
// lampioni lungo le strade (08/12, strade più curate): nei tratti dritti di strada, senso unico e viale, uno ogni
// tre tile sul marciapiede, con il braccio sopra la strada; messi da parte come i cartelli (in ordine con le auto)
// C'è un lampione su questo tile? null, o { m: 0, d } (strada: lato d) / { m: 1, e } (autostrada: sul muretto del lato e).
// (0.60.0) Si ricorda tra un fotogramma e l'altro (tmemoLamp, render.js): prima per ogni tile di strada sullo schermo si
// rifacevano a ogni fotogramma i collegamenti dei 4 lati (quasi 4 ms di JavaScript a zoom 1 in città) per poi scoprire,
// due volte su tre, che lì il lampione non c'è.
function lampSpot0(x, y, t) {
  if (t.air) return null;   // sotto una strada alzata in curva (elevated.js) i lampioni bucherebbero l'impalcato
  if (t.path === 'motorway' && !t.bridge) {
    const dv = pairDividers(x, y, t), e = dv[0] ? 0 : dv[3] ? 3 : -1;
    if (e < 0 || junctionAt(x, y)) return null;
    if (((e === 0) ? x : y) % 4 !== 0) return null;
    const d = t.dir ?? 1;
    if (!roadLinked(x, y, d) || !roadLinked(x, y, (d + 2) % 4)) return null;
    return { m: 1, e };
  }
  if (!(t.path === 'road' || t.path === 'oneway' || t.path === 'avenue') || t.bridge || t.rb) return null;
  const links = [0, 1, 2, 3].map(d => roadLinked(x, y, d));
  const av = t.path === 'avenue', dv = av ? pairDividers(x, y, t) : null;
  if (av) { const dd = t.dir ?? 1; if (!links[dd] || !links[(dd + 2) % 4] || junctionAt(x, y)) return null; }
  else if (links.filter(Boolean).length !== 2 || links[0] !== links[2]) return null;
  const alongU = av ? (t.dir ?? 1) % 2 === 1 : links[1];
  if ((alongU ? x : y) % 3 !== 0) return null;
  let sides = alongU ? [0, 2] : [1, 3];
  sides = sides.filter(d => !links[d] && !(av && dv[d]));
  // niente lampione davanti al parcheggio del supermercato: le auto ci entrano e ci passerebbero attraverso (anim.js)
  if (typeof parkOf === 'function') sides = sides.filter(d => { const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy, nb = inMap(nx, ny) && game.map[ny][nx].building; return !(nb && parkOf(nb) && lotFrontTiles(nb).some(e => e[0] === x && e[1] === y)); });
  if (!sides.length) return null;
  return { m: 0, d: sides.length === 2 ? sides[(x + y) % 2 ? 0 : 1] : sides[0] };
}
function lampSpot(x, y, t) { return typeof tmemoLamp === 'function' ? tmemoLamp(x, y, t) : lampSpot0(x, y, t); }
// (0.68.0) Lampioni copiati da immagini. Un lampione sono 5 comandi del canvas (piede, palo, riflesso, testa, vetro) e a
// zoom 1 in città se ne vedono 300: più comandi che per tutti gli edifici. Sui tile in piano il disegno è sempre lo
// stesso (cambia solo il lato): si fa una volta per lato e zoom su una tela piccola, con l'origine sull'angolo in alto
// del tile (numeri interi: gli stessi pixel del disegno dal vivo), e poi si copia. Sulle rampe, con la trasparenza
// (strada in anteprima) e sulle altre tele (icone, tutorial, vista da lontano) come prima. window.LAMP_SPR_OFF = come prima.
const LAMP_SPR = new Map(), LAMP_BOX = { x: TW / 2 + 3, up: 26, down: TH + 3 };
function lampSprite(c, kind, d, O, paint) {
  if (window.LAMP_SPR_OFF || c.globalAlpha !== 1 || typeof ctxScale !== 'function') return false;
  const s = ctxScale(c);
  if (!(s >= 1 && s <= 6 && s === Math.round(s))) return false;
  const B = LAMP_BOX, k = kind * 64 + d * 8 + s;
  let cv = LAMP_SPR.get(k);
  if (!cv) {
    cv = document.createElement('canvas'); cv.width = 2 * B.x * s; cv.height = (B.up + B.down) * s;
    const g = cv.getContext('2d');
    g.lineCap = c.lineCap; g.lineJoin = c.lineJoin; g.miterLimit = c.miterLimit;
    g.setTransform(s, 0, 0, s, B.x * s, B.up * s);
    paint(g);
    LAMP_SPR.set(k, cv);
  }
  c.drawImage(cv, O[0] - B.x, O[1] - B.up, 2 * B.x, B.up + B.down);
  return true;
}
function lampNear(p, O, q) { return Math.abs(p[0] - O[0] - q[0]) < 1e-6 && Math.abs(p[1] - O[1] - q[1]) < 1e-6; }   // il punto è dove sarebbe su un tile in piano
function lampPaint(c, base, tip) {
  const b = [base[0], base[1] - SW_UP], H = 14, top = [b[0], b[1] - H], hd = [tip[0], tip[1] - H - SW_UP + 0.5];
  c.fillStyle = '#1f2b24'; c.fillRect(b[0] - 0.9, b[1] - 1.2, 1.8, 1.2);                        // piede
  c.strokeStyle = '#24382c'; c.lineWidth = 0.8; c.beginPath(); c.moveTo(b[0], b[1]); c.lineTo(top[0], top[1]);
  c.quadraticCurveTo(top[0], top[1] - 1.5, (top[0] + hd[0]) / 2, (top[1] + hd[1]) / 2 - 1.2); c.lineTo(hd[0], hd[1]); c.stroke();
  c.strokeStyle = '#5f8f6d'; c.lineWidth = 0.3; c.beginPath(); c.moveTo(b[0] - 0.25, b[1] - 1); c.lineTo(top[0] - 0.25, top[1] + 0.5); c.stroke();   // riflesso
  c.fillStyle = '#1f2b24'; c.beginPath(); c.ellipse(hd[0], hd[1] + 0.2, 1.6, 0.7, 0, 0, Math.PI * 2); c.fill();     // testa
  c.fillStyle = '#ffe9a0'; c.beginPath(); c.ellipse(hd[0], hd[1] + 0.7, 1.1, 0.4, 0, 0, Math.PI * 2); c.fill();     // vetro
}
function drawStreetLamps(c, x, y, P) {
  const t = game.map[y][x], L = lampSpot(x, y, t);
  if (!L) return;
  if (L.m) return drawMotorwayLamp(c, x, y, P, L.e);
  const d = L.d;
  const inw = [-DIRS[d].dx, -DIRS[d].dy], M = MID_UV[d];
  const u = M[0] + inw[0] * SW * 0.5, v = M[1] + inw[1] * SW * 0.5, tu = M[0] + inw[0] * 0.34, tv = M[1] + inw[1] * 0.34;
  const base = P(u, v), tip = P(tu, tv);
  const draw = () => {
    const O = c === ctx ? P(0, 0) : null, b0 = O && iso(0, 0, u, v, 0), t0 = O && iso(0, 0, tu, tv, 0);
    if (!(O && lampNear(base, O, b0) && lampNear(tip, O, t0) && lampSprite(c, 0, d, O, g => lampPaint(g, b0, t0)))) lampPaint(c, base, tip);
    nightLamp(c, [tip[0], tip[1] - 14 - SW_UP + 0.5 + 0.7], tip, x + y);   // di notte si accende (daynight.js); tip = la strada sotto la lampada
  };
  if (JUNC_DEFER) JUNC_DEFER.push({ depth: x + u + y + v, draw }); else draw();
}
// lampione a due bracci sul muretto dell'autostrada a carreggiate, uno ogni 4 tile nei tratti dritti
// (lo disegna solo una delle due file: quella con lo spartitraffico sul lato 0 o 3)
function motorLampPaint(c, base, t1, t2) {
  const H = 17, b = [base[0], base[1] - 2.5], top = [b[0], b[1] - H];
  c.strokeStyle = '#24382c'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(...b); c.lineTo(...top); c.stroke();
  for (const tp of [t1, t2]) {
    const hd = [tp[0], tp[1] - H - 2];
    c.lineWidth = 0.7; c.beginPath(); c.moveTo(...top); c.quadraticCurveTo((top[0] + hd[0]) / 2, top[1] - 1.5, hd[0], hd[1]); c.stroke();
    c.fillStyle = '#1f2b24'; c.beginPath(); c.ellipse(hd[0], hd[1] + 0.2, 1.7, 0.7, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = '#ffe9a0'; c.beginPath(); c.ellipse(hd[0], hd[1] + 0.7, 1.2, 0.4, 0, 0, Math.PI * 2); c.fill();
  }
}
function drawMotorwayLamp(c, x, y, P, e) {   // e = lato dello spartitraffico (lampSpot0)
  const M = MID_UV[e], n = [DIRS[e].dx, DIRS[e].dy];
  const base = P(...M), t1 = P(M[0] + n[0] * 0.3, M[1] + n[1] * 0.3), t2 = P(M[0] - n[0] * 0.3, M[1] - n[1] * 0.3);
  const draw = () => {
    const O = c === ctx ? P(0, 0) : null, b0 = O && iso(0, 0, M[0], M[1], 0), q1 = O && iso(0, 0, M[0] + n[0] * 0.3, M[1] + n[1] * 0.3, 0), q2 = O && iso(0, 0, M[0] - n[0] * 0.3, M[1] - n[1] * 0.3, 0);
    if (!(O && lampNear(base, O, b0) && lampNear(t1, O, q1) && lampNear(t2, O, q2) && lampSprite(c, 1, e, O, g => motorLampPaint(g, b0, q1, q2)))) motorLampPaint(c, base, t1, t2);
    for (const tp of [t1, t2]) nightLamp(c, [tp[0], tp[1] - 17 - 2 + 0.7], [tp[0], tp[1]], x + y);   // daynight.js
  };
  if (JUNC_DEFER) JUNC_DEFER.push({ depth: x + M[0] + y + M[1], draw }); else draw();
}
function drawJunctionProps(c, x, y, P) {
  drawStreetLamps(c, x, y, P);
  if (!game.junc) return;
  const J = junctionAt(x, y);
  if (!J || J.type === 'yield') return;
  for (const a of J.arms) {
    if (a.x !== x || a.y !== y) continue;
    if (J.type === 'stop' && a.cls >= J.top) continue;
    // angolo a destra di chi entra, sul bordo da cui arriva
    const d = a.d, from = (d + 2) % 4, R = (d + 1) % 4;
    const u = 0.5 + DIRS[from].dx * 0.44 + DIRS[R].dx * 0.42, v = 0.5 + DIRS[from].dy * 0.44 + DIRS[R].dy * 0.42;
    if (JUNC_DEFER) { const base = P(u, v); JUNC_DEFER.push({ depth: x + u + y + v, draw: () => drawJunctionSign(c, J, d, base) }); continue; }
    drawJunctionSign(c, J, d, P(u, v));
  }
}
function drawJunctionSign(c, J, d, base) {
  {
    // più piccoli e snelli (richiesta dell'utente: prima erano troppo grandi)
    c.strokeStyle = '#3a3a42'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(base[0], base[1]); c.lineTo(base[0], base[1] - 8); c.stroke();
    if (J.type === 'light') {
      const mine = J.allRed <= 0 && J.phase === d % 2, yellow = mine && J.amber > 0, green = mine && !yellow;
      c.fillStyle = '#1a1c24'; c.fillRect(base[0] - 1.2, base[1] - 12.6, 2.4, 5);
      c.fillStyle = !mine ? '#ff4a3a' : '#4a2a2a'; c.fillRect(base[0] - 0.7, base[1] - 12.1, 1.4, 1.1);
      c.fillStyle = yellow ? '#ffd23a' : '#4a4228'; c.fillRect(base[0] - 0.7, base[1] - 10.6, 1.4, 1.1);
      c.fillStyle = green ? '#5aff6a' : '#24402a'; c.fillRect(base[0] - 0.7, base[1] - 9.1, 1.4, 1.1);
      animSeen = true;
    } else {
      c.fillStyle = '#d32f2f'; c.strokeStyle = '#ffffff'; c.lineWidth = 0.4;
      c.beginPath();
      for (let i = 0; i < 8; i++) { const an = Math.PI / 8 + i * Math.PI / 4; c.lineTo(base[0] + Math.cos(an) * 2, base[1] - 9.5 + Math.sin(an) * 2); }
      c.closePath(); c.fill(); c.stroke();
    }
  }
}

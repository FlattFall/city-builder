// ---------- Veicoli, abitanti e produzione ----------
// Le auto seguono le strade (asfalto e terra) tenendo la destra; nelle rotonde girano in senso
// antiorario. I nuovi abitanti arrivano in auto dalle estremità della strada principale.
// I furgoni portano il raccolto dalle fattorie ai magazzini e tornano indietro.

let vehicles = [];
let moveInTimer = 0, houseCursor = 0, jobsTimer = 0;
const CAR_COLORS = ['#d94141', '#3f6fd9', '#e8c23a', '#3fa34d', '#e8e8e8', '#2b2b33', '#e07b39', '#8e5bd1', '#9aa1aa', '#5fc0c8', '#24365e', '#7a2a33', '#2f5d3a', '#d8c9a3', '#c8d43a', '#e86a9a'];
// Quattro modelli di auto (richiesta dell'utente del 07/12): 0 berlina, 1 utilitaria, 2 SUV, 3 pick-up (CAR_PRO, più sotto).
function carModel(v) {
  if (v.kind === 'police' || v.kind === 'taxi') return 0;
  if (v.model != null) return v.model;
  let h = 7; for (const ch of String(v.color || '')) h = (h * 31 + ch.charCodeAt(0)) | 0;   // senza modello: dal colore
  return Math.abs(h) % CAR_PRO.length;
}
// Auto parcheggiate negli edifici: colore, modello e se il posto è occupato cambiano da edificio a edificio e,
// ogni PARK_EPOCH secondi di gioco, anche nello stesso posto (la gente va e viene). slot = numero del posto.
const PARK_EPOCH = 150, PARK_FULL = 0.78;
const PARKED_KINDS = new Set(['airport', 'supermarket', 'hypermarket', 'slaughterhouse', 'furnitureStore', 'hospital', 'warehouse', 'goodsWarehouse', 'mall', 'officeSmall', 'officeMid', 'healthLab', 'radioTelescope', 'geoCenter', 'collider', 'telecomTower', 'serverFarm', 'techUni', 'medUni']);   // mall: il parcheggio del centro commerciale (0.41.2)
function parkEpoch() { return Math.floor((game.simT || 0) / PARK_EPOCH); }
// maxL = mezza lunghezza massima del posto: i veicoli hanno grandezze diverse (il pick-up è più lungo
// dell'utilitaria), in un posto corto ci va solo un modello che ci sta (richiesta dell'utente)
function parkedCar(x, y, slot, maxL = 1) {
  const e = parkEpoch(), k = slot * 17 + 3;
  if (hash(x * 13 + k, y * 7 + e * 31, 91) > PARK_FULL) return null;
  const fit = [0, 1, 2, 3].filter(m => CAR_PRO[m].L <= maxL + 1e-6), list = fit.length ? fit : [1];
  return { color: CAR_COLORS[Math.floor(hash(x + k, y * 3 + e, 92) * CAR_COLORS.length) % CAR_COLORS.length], model: list[Math.floor(hash(x * 5 + k, y + e * 11, 93) * list.length) % list.length] };
}

function clearVehicles() { if (typeof TRAIN_RUN !== 'undefined') TRAIN_RUN.clear(); if (typeof AIR_RUN !== 'undefined') AIR_RUN.clear(); vehicles = []; moveInTimer = 0; if (typeof clearPeds === 'function') clearPeds(); if (typeof marchClear === 'function') marchClear(); if (typeof apWalkClear === 'function') apWalkClear(); }

// ---------- Percorsi in auto ----------
// Nelle rotonde da ogni quarto si può andare solo verso il quarto successivo (senso antiorario)
const RB_NEXT = { '0,0': 2, '0,1': 1, '1,1': 0, '1,0': 3 };

// Senso unico: non si può andare in direzione d se la freccia del tile punta al contrario
// (si può entrare e uscire di lato, agli incroci)
function onewayOk(t, d) { return !(PATHS[t.path] && PATHS[t.path].oneway && (t.dir ?? 1) === (d + 2) % 4); }
// Viale e autostrada a carreggiate (traffic.js): tra le due file non si passa (spartitraffico), tranne
// dove una strada le attraversa; in autostrada si entra e si esce solo verso destra.
function pairMoveOk(x, y, d, nx, ny) {
  const t = game.map[y][x], n = game.map[ny][nx], pt = PATHS[t.path], pn = PATHS[n.path];
  if (pt && pt.pair && pn && pn.pair && t.path === n.path && n.dir === (t.dir + 2) % 4 && d % 2 !== t.dir % 2) {
    // tra le due file si passa SOLO dove una strada attraversa il viale (richiesta dell'utente: niente
    // inversioni a metà strada o in fondo per arrivare alle case dall'altra parte)
    if (pt.motor) return d === (t.dir + 3) % 4 && motorTurnEnd(x, y);   // autostrada: niente attraversamenti, inversione solo in fondo (14/12)
    const bx = x - DIRS[d].dx, by = y - DIRS[d].dy, fx = nx + DIRS[d].dx, fy = ny + DIRS[d].dy;
    // c'è una strada che attraversa il viale; anche un altro viale di traverso: dove due viali si incrociano
    // il quadrato in mezzo è come una strada normale e ci si può girare (richiesta dell'utente)
    const side = (a, b) => { if (!inMap(a, b) || !roadAt(a, b)) return false; const q = game.map[b][a], Q = PATHS[q.path]; return !Q.pair || (!Q.motor && q.dir % 2 !== t.dir % 2); };
    return side(bx, by) || side(fx, fy);
  }
  if (pt && pt.motor && pn && pn.motor && d !== t.dir) {
    // da autostrada ad autostrada: avanti; si gira solo verso il senso del tile dopo, a destra o in fondo
    // (così nelle curve della strada principale non si salta sull'altra carreggiata)
    if (d !== n.dir) return false;
    const ax = x + DIRS[t.dir].dx, ay = y + DIRS[t.dir].dy;
    const ahead = inMap(ax, ay) && PATHS[game.map[ay][ax].path] && PATHS[game.map[ay][ax].path].motor && roadLinked(x, y, t.dir);
    return d === (t.dir + 1) % 4 || !ahead;
  }
  if (pt && pt.motor && d % 2 !== t.dir % 2 && !(pn && pn.motor)) return d === (t.dir + 1) % 4;   // uscita a destra
  if (pn && pn.motor && d % 2 !== n.dir % 2 && !(pt && pt.motor)) return d === (n.dir + 3) % 4;   // entrata da destra
  return true;
}

// Vicini raggiungibili in auto dal tile (x, y) al livello L (0 = a terra, 1 = sul ponte).
// Restituisce [nx, ny, livello]
// Durante la simulazione i vicini di ogni nodo si ricordano (NB_MEMO, insieme a LINK_MEMO: vedi simUpdate): il calcolo
// dei percorsi (un viaggio di ogni auto) li chiedeva da capo ogni volta ed era un quinto del tempo nelle città grandi.
let NB_MEMO = null;
function driveNeighbors(x, y, L) {
  if (!NB_MEMO) return driveNeighbors0(x, y, L);
  const k = nodeKey(x, y, L);
  let r = NB_MEMO.get(k);
  if (!r) { r = driveNeighbors0(x, y, L); NB_MEMO.set(k, r); }
  return r;
}
function driveNeighbors0(x, y, L) {
  const out = [];
  if (L >= 2) { const nd = RAMP.nodes[L - 2]; return nd && nd.next ? [nd.next] : out; }   // rampa dello svincolo (interchange.js): avanti e basta (niente dopo la punta di una strada alzata)
  const t = game.map[y][x];
  const ramps = RAMP.from.size ? RAMP.from.get(nodeKey(x, y, L)) : null;   // da qui parte una rampa dello svincolo
  if (ramps) out.push(...ramps);
  if (L === 1) {   // sul ponte: avanti o indietro lungo il ponte, alle teste si scende a terra
    const b = game.bridges.get(t.bridge.id), i = t.bridge.i;
    for (const j of [i - 1, i + 1]) {
      const [nx, ny] = bridgeTile(b, j);
      if (j === b.n && b.open) {   // la punta di un ponte che finisce per aria: non si va oltre, o si gira sul ponte di lato (bridges.js)
        const k = bridgeKid(b);
        if (k) { const [kx, ky] = bridgeTile(k, 1); out.push([kx, ky, 1]); }
        continue;
      }
      if (j === 0 && b.from) { out.push([b.x0, b.y0, 1]); continue; }   // ponte partito di lato: indietro si torna sulla punta dell'altro
      const head = j === 0 || j === b.n;
      const d = j > i ? b.d : (b.d + 2) % 4;
      if (head && !onewayOk(game.map[ny][nx], d)) continue;
      out.push([nx, ny, head ? 0 : 1]);
    }
    return out;
  }
  for (let d = 0; d < 4; d++) {
    const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
    if (bridgeFromHead(x, y, d)) { if (onewayOk(t, d)) out.push([nx, ny, 1]); continue; }   // si sale sul ponte
    if (!roadLinked(x, y, d) || !roadAt(nx, ny)) continue;
    if (sameRoundabout(x, y, nx, ny) && d !== RB_NEXT[(x - t.rb.ax) + ',' + (y - t.rb.ay)]) continue;
    if (!onewayOk(t, d) || !onewayOk(game.map[ny][nx], d)) continue;
    if (!pairMoveOk(x, y, d, nx, ny)) continue;
    out.push([nx, ny, 0]);
  }
  return out;
}

// Le strade si toccano ma non c'è un percorso perché l'autostrada non si attraversa (o per i sensi unici)?
// Ricerca senza sensi di marcia né spartitraffico (08/12, segnalazione dell'utente: porto e magazzino merci con
// l'autostrada in mezzo, il furgone non partiva e non si capiva perché)
function blockedByMotorway(starts, goals) {
  if (!starts.length || !goals.length) return false;
  const goal = new Set(goals.map(([x, y]) => y * game.size + x)), seen = new Set(), q = [];
  for (const [x, y] of starts) { const k = y * game.size + x; if (!seen.has(k)) { seen.add(k); q.push([x, y]); } }
  let motor = false;
  for (let h = 0; h < q.length && h < 60000; h++) {
    const [x, y] = q[h];
    if (goal.has(y * game.size + x)) return motor;
    for (let d = 0; d < 4; d++) {
      const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inMap(nx, ny) || !roadAt(nx, ny)) continue;
      const pa = PATHS[game.map[y][x].path], pb = PATHS[game.map[ny][nx].path];
      if (!roadLinked(x, y, d) && !(pa && pb && (pa.pair || pb.pair) && game.map[y][x].elev === game.map[ny][nx].elev)) continue;   // accanto all'autostrada conta come vicina
      const k = ny * game.size + nx; if (seen.has(k)) continue;
      seen.add(k); q.push([nx, ny]);
      const p = PATHS[game.map[ny][nx].path]; if (p && (p.motor || p.pair || p.oneway)) motor = true;
    }
  }
  return false;
}
function noRouteText(b) {
  return TR("Nessuna strada verso {b}: l'autostrada non si attraversa di lato. Trascina una strada da una parte all'altra sopra l'autostrada: il cavalcavia si fa da solo.", { b: buildingLabel(b) });
}

// Strade attaccate a un edificio (da qui si parte e qui si arriva).
// Fattoria e magazzino si raggiungono solo dalla loro entrata.
function accessTiles(b) {
  const ents = entrancesOf(b);
  if (ents.length) return ents.filter(e => roadAt(e.rx, e.ry)).map(e => [e.rx, e.ry]);
  const out = [], seen = new Set();
  for (const p of footprint(b.kind, b.ax, b.ay, b.rot))
    for (const D of DIRS) {
      const x = p.x + D.dx, y = p.y + D.dy, k = y * game.size + x;
      if (roadAt(x, y) && !seen.has(k)) { seen.add(k); out.push([x, y]); }
    }
  return out;
}

// Ricerca in ampiezza sulla rete stradale: da uno dei tile di partenza a uno di arrivo
// Chiave di un nodo della rete: tile + livello (sul ponte = +N*N)
function nodeKey(x, y, L) { return L >= 2 ? 2 * game.size * game.size + L - 2 : (L ? game.size * game.size : 0) + y * game.size + x; }   // L >= 2 = nodo di una rampa (interchange.js)
function nodeOf(k) {
  const N = game.size, NN = N * N;
  if (k >= 2 * NN) { const nd = RAMP.nodes[k - 2 * NN]; return nd ? [nd.x, nd.y, nd.L] : [0, 0, 0]; }
  const L = k >= NN ? 1 : 0, kk = k % NN;
  return [kk % N, (kk / N) | 0, L];
}

// Partenze e arrivi sono sempre a terra; il percorso è una lista di [x, y, livello]
// Percorso più RAPIDO (non il più corto, richiesta dell'utente): Dijkstra dove entrare in un tile costa
// 1 / velocità della strada (autostrada 2.2 = conviene anche se più lunga, terra 0.7 = si evita se c'è
// di meglio). Coda a priorità con un heap binario.
function nodeSpeed(x, y, L) {
  if (L >= 2) { const nd = RAMP.nodes[L - 2]; return (nd && nd.speed) || CLOVER.speed; }
  const t = game.map[y][x];
  if (L) { const b = game.bridges.get(t.bridge.id); return b && b.path ? PATHS[b.path].speed : BRIDGE.speed; }
  return ((PATHS[t.path] && PATHS[t.path].speed) || 1) * lawRoadSpeed(t.path);   // limite di 30 (laws.js)
}
function findRoute(starts, goals, avoid) {   // avoid: chiavi dei nodi da non attraversare (bus che non deve fare inversione)
  if (!starts.length || !goals.length) return null;
  const goalSet = new Set(goals.map(([x, y]) => nodeKey(x, y, 0)));
  const prev = new Map(), dist = new Map();
  const heap = [];   // [costo, chiave]
  const push = (d, k) => {
    heap.push([d, k]);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  for (const [x, y, L] of starts) { const k = nodeKey(x, y, L || 0); if (!dist.has(k)) { dist.set(k, 0); prev.set(k, -1); push(0, k); } }
  while (heap.length) {
    const [d, k] = pop();
    if (d > dist.get(k)) continue;   // già trovato un modo più rapido
    if (goalSet.has(k)) {
      const path = [];
      for (let c = k; c !== -1; c = prev.get(c)) path.push(nodeOf(c));
      return path.reverse();
    }
    for (const [nx, ny, nl] of driveNeighbors(...nodeOf(k))) {
      const nk = nodeKey(nx, ny, nl);
      if (avoid && avoid.has(nk)) continue;
      const nd = d + (nl ? 1 : 1 + TRAFFIC.cost * trafficAt(nk)) / nodeSpeed(nx, ny, nl);   // le strade intasate costano di più (traffic.js)
      if (!dist.has(nk) || nd < dist.get(nk) - 1e-9) { dist.set(nk, nd); prev.set(nk, k); push(nd, nk); }
    }
  }
  return null;
}

function entryTiles() { return game.entries.filter(e => roadAt(e.x, e.y)).map(e => [e.x, e.y]); }

// Punto (mx, my) della mappa -> altezza della superficie stradale in quel punto
function surfaceHeight(mx, my) {
  const tx = Math.min(game.size - 1, Math.max(0, Math.floor(mx)));
  const ty = Math.min(game.size - 1, Math.max(0, Math.floor(my)));
  return heightIn(cornerHeights(tx, ty), Math.min(1, Math.max(0, mx - tx)), Math.min(1, Math.max(0, my - ty)));
}

// Dai tile del percorso ai punti che l'auto segue: centro dei tile e bordi tra un tile
// e l'altro, spostati sulla corsia di destra (al centro sui sensi unici).
// Ogni punto è [mx, my, quota, velocità, livello]
// punto di mezzo della svolta da dIn a dOut dentro un tile (u, v da 0 a 1): A = bordo d'entrata, B = bordo d'uscita
// (spostati di lato della corsia), C = centro dell'arco (incrocio della retta d'entrata per B e di quella d'uscita per A)
function turnMid(dIn, dOut, offIn, offOut) {
  const right = d => [-DIRS[d].dy, DIRS[d].dx];
  const from = (dIn + 2) % 4, ri = right(dIn), ro = right(dOut);
  const A = [MID_UV[from][0] + ri[0] * offIn, MID_UV[from][1] + ri[1] * offIn];
  const B = [MID_UV[dOut][0] + ro[0] * offOut, MID_UV[dOut][1] + ro[1] * offOut];
  const C = DIRS[dIn].dx ? [A[0], B[1]] : [B[0], A[1]];   // retta per A parallela all'uscita x retta per B parallela all'entrata
  const k = Math.SQRT1_2;
  return [C[0] + ((A[0] - C[0]) + (B[0] - C[0])) * k, C[1] + ((A[1] - C[1]) + (B[1] - C[1])) * k];
}
function routePoints(tiles, fromOutside, toOutside) {
  const dirOf = (a, b) => DIRS.findIndex(D => D.dx === b[0] - a[0] && D.dy === b[1] - a[1]);
  const right = d => [-DIRS[d].dy, DIRS[d].dx];
  const n = tiles.length, pts = [];
  const info = tiles.map(([x, y, L]) => {
    if (L >= 2) { const nd = RAMP.nodes[L - 2]; return { L: 0, ramp: nd, off: 0.2, speed: (nd && nd.speed) || CLOVER.speed }; }   // rampa dello svincolo: punti suoi
    const t = game.map[y][x];
    if (L) { const b = game.bridges.get(t.bridge.id); return { L: 1, b, off: 0.18, speed: b.path ? PATHS[b.path].speed : BRIDGE.speed }; }
    const P = PATHS[t.path];
    return { L: 0, off: P && P.pair ? 0.2 : P && P.oneway ? 0 : 0.18, speed: ((P && P.speed) || 1) * lawRoadSpeed(t.path) * wearSpeed(x, y), pair: P && P.pair };   // wearSpeed: strade con le buche (roadcare.js)
  });
  // viale e autostrada a carreggiate: 2 corsie. Chi deve girare a sinistra va nella corsia interna
  // (verso lo spartitraffico), chi gira a destra in quella esterna; gli altri restano nella loro
  const keep = ((tiles[0][0] * 7 + tiles[0][1] * 13) & 1) ? 1 : -1;
  for (let i = 0; i < n; i++) {
    if (!info[i].pair) continue;
    // chi attraversa il viale di traverso (incrocio con una strada) è su una strada a doppio senso: tiene la destra.
    // Prima prendeva a caso anche la corsia di sinistra e si scontrava di muso con chi arrivava dall'altra parte
    // (segnalazione dell'utente del 01/12)
    const dHere = i > 0 ? dirOf(tiles[i - 1], tiles[i]) : n > 1 ? dirOf(tiles[0], tiles[1]) : -1, td = game.map[tiles[i][1]][tiles[i][0]].dir ?? 1;
    if (dHere >= 0 && dHere % 2 !== td % 2) { info[i].off = 0.18; continue; }
    // svincolo: prima dell'uscita e dopo l'immissione nella corsia di destra (le rampe escono e entrano a destra)
    if ((i > 0 && info[i - 1].ramp) || (i > 1 && info[i - 2].ramp) || tiles.slice(i + 1, i + 7).some(q => q[2] >= 2)) { info[i].off = 0.2; continue; }
    let lane = keep;
    for (let j = i; j < Math.min(n - 1, i + 8); j++) {
      const a = j > 0 ? dirOf(tiles[j - 1], tiles[j]) : dirOf(tiles[j], tiles[j + 1]), b = dirOf(tiles[j], tiles[j + 1]);
      if (a !== b) { lane = b === (a + 3) % 4 ? -1 : 1; break; }
    }
    info[i].off = 0.2 * lane;
  }
  const H = (mx, my, a, b) => {   // quota: sul ponte segue l'impalcato, a terra la superficie
    const br = (a && a.L && a.b) || (b && b.L && b.b);
    return br ? deckHeight(br, mx, my) : surfaceHeight(mx, my);
  };
  const dFirst = n > 1 ? dirOf(tiles[0], tiles[1]) : 1;
  if (fromOutside) { // arriva da fuori mappa: parte un tile prima del bordo
    const r = right(dFirst), o = info[0].off;
    const mx = tiles[0][0] + 0.5 - DIRS[dFirst].dx * 1.5 + r[0] * o, my = tiles[0][1] + 0.5 - DIRS[dFirst].dy * 1.5 + r[1] * o;
    pts.push([mx, my, surfaceHeight(mx, my), info[0].speed, 0]);
  }
  for (let i = 0; i < n; i++) {
    const [x, y] = tiles[i], I = info[i], J = info[i + 1];
    if (I.ramp) {   // rampa: in mezzo al tile e sul bordo verso il prossimo (il 6° valore = sulla rampa, per girare il muso)
      // strada alzata (elevated.js): livello 1 come sui ponti (si disegna dopo l'impalcato); a terra solo l'ultimo bordo
      const up = I.ramp.air ? 1 : 0;
      pts.push([...I.ramp.mid, I.speed, up, 1]);
      if (i < n - 1) pts.push([...I.ramp.exit, (I.speed + J.speed) / 2, up && ((J.ramp && J.ramp.air) || J.L) ? 1 : 0, 1]);
      continue;
    }
    const dIn = i > 0 ? dirOf(tiles[i - 1], tiles[i]) : dFirst;
    const dOut = i < n - 1 ? dirOf(tiles[i], tiles[i + 1]) : dIn;
    const ri = right(dIn), ro = right(dOut);
    let mx = x + 0.5 + (ri[0] + ro[0]) / 2 * I.off, my = y + 0.5 + (ri[1] + ro[1]) / 2 * I.off;
    if (dIn % 2 !== dOut % 2 && I.off > 0) {   // svolta: il punto di mezzo sta sull'arco vero (a destra curva stretta vicino
      // all'angolo, a sinistra larga dal centro). Prima chi girava a destra e chi girava a sinistra dall'altra strada
      // passavano per lo stesso punto e si scontravano di muso (segnalazione dell'utente del 01/12)
      const m = turnMid(dIn, dOut, i > 0 ? (info[i - 1].off + I.off) / 2 : I.off, J ? (I.off + J.off) / 2 : I.off);
      mx = x + m[0]; my = y + m[1];
    }
    pts.push([mx, my, H(mx, my, I), I.speed, I.L]);
    if (i < n - 1) {
      const o = (I.off + J.off) / 2;
      mx = x + MID_UV[dOut][0] + ro[0] * o; my = y + MID_UV[dOut][1] + ro[1] * o;
      pts.push([mx, my, H(mx, my, I, J), (I.speed + J.speed) / 2, Math.max(I.L, J.L)]);
    }
  }
  if (toOutside) { // esce dalla mappa: va avanti fino a un tile oltre il bordo
    const [x, y] = tiles[n - 1], N = game.size;
    const d = x === 0 ? 3 : x === N - 1 ? 1 : y === 0 ? 0 : 2;
    const r = right(d), o = info[n - 1].off;
    const mx = x + 0.5 + DIRS[d].dx * 1.5 + r[0] * o, my = y + 0.5 + DIRS[d].dy * 1.5 + r[1] * o;
    pts.push([mx, my, surfaceHeight(mx, my), info[n - 1].speed, 0]);
  }
  return pts;
}

// ---------- Cambi di programma ----------
// Prossimo nodo [x, y, livello] del percorso del veicolo (da lì si ricalcola la strada)
function vehicleNextNode(v) {
  const o = v.ptOff || 0;
  const ti = Math.min(v.tiles.length - 1, Math.max(0, Math.ceil((v.seg + 1 - o) / 2)));
  return v.tiles[ti];
}

// Il veicolo cambia destinazione senza sparire: da dove si trova va verso goals
// (tile di strada a terra). out = poi esce dalla mappa. false se non c'è strada.
function redirectVehicle(v, goals, out) {
  const start = vehicleNextNode(v);
  const route = start && findRoute([start], goals);
  if (!route) return false;
  const cur = vehiclePos(v), pts = routePoints(route, false, out);
  v.pts = [[cur.mx, cur.my, cur.h, pts[0][3], cur.layer], ...pts];
  v.ptOff = 1; v.tiles = route; v.seg = 0; v.s = 0;
  v.keys = new Set(route.map(([x, y, L]) => nodeKey(x, y, L)));
  return true;
}

// Case con posto libero, prima le più vicine al punto (x, y)
function housesWithRoom(x, y) {
  return [...game.buildings.values()]
    .filter(h => isHome(h) && h.residents + h.incoming < houseCap(h))
    .sort((a, b) => Math.abs(a.ax - x) + Math.abs(a.ay - y) - Math.abs(b.ax - x) - Math.abs(b.ay - y));
}

// Un'auto con n persone va a vivere in una casa con posto (o esce dalla mappa se non ce ne sono).
// v = auto già in strada da dirottare, oppure null per farne partire una nuova da starts.
function relocate(n, starts, v, color) {
  const here = v ? vehicleNextNode(v) : starts[0];
  if (!here) return;
  for (const h of housesWithRoom(here[0], here[1]).slice(0, 12)) {
    const take = Math.min(n, houseCap(h) - h.residents - h.incoming);
    const ok = v ? redirectVehicle(v, accessTiles(h)) : !!findRoute(starts, accessTiles(h));
    if (!ok) continue;
    h.incoming += take;
    const id = h.id;
    const arrive = () => { const hh = game.buildings.get(id); if (hh) { hh.incoming -= take; hh.residents += take; game.population += take; updateHud(); } };
    const cancel = () => { const hh = game.buildings.get(id); if (hh) hh.incoming -= take; };
    if (v) Object.assign(v, { target: id, people: take, arrive, cancel });
    else {
      const route = findRoute(starts, accessTiles(h));
      spawnVehicle({ kind: 'car', target: id, people: take, tiles: route, pts: routePoints(route, false), speed: CAR_SPEED,
        color: color || CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)], arrive, cancel });
    }
    if (take < n) relocate(n - take, starts && starts.length ? starts : [here], null, v && v.color);   // gli altri cercano un'altra casa
    return;
  }
  // nessuna casa libera: se ne vanno dalla mappa
  if (v) {
    if (redirectVehicle(v, entryTiles(), true)) Object.assign(v, { target: null, arrive() {}, cancel() {} });
    else vehicles = vehicles.filter(o => o !== v);
  } else leaveMap({ kind: 'car', color: color || CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)] }, starts);
}

// Fa partire un veicolo che esce dalla mappa (se c'è una strada fino al bordo)
function leaveMap(v, starts) {
  const route = findRoute(starts, entryTiles());
  if (!route) return false;
  spawnVehicle(Object.assign({ tiles: route, pts: routePoints(route, false, true), speed: v.kind === 'van' ? VAN_SPEED : CAR_SPEED,
    arrive() {}, cancel() {} }, v));
  return true;
}

// nessun veicolo a terra entro r dal punto p ([mx, my, ...]): si può far partire un veicolo da lì
function spotFree(p, r) {
  r = r || 0.5;
  for (const o of vehicles) {
    if (o.kind === 'ship' || !o.pts) continue;
    const q = vehiclePos(o);
    if (Math.hypot(q.mx - p[0], q.my - p[1]) < r && Math.abs(q.h - p[2]) < 0.7) return false;
  }
  return true;
}

function spawnVehicle(v) {
  v.seg = 0; v.s = 0;
  if (v.kind === 'car' && v.model == null) v.model = Math.floor(Math.random() * CAR_PRO.length);
  v.keys = new Set(v.tiles.map(([x, y, L]) => nodeKey(x, y, L)));
  vehicles.push(v);
  return v;
}

// ---------- Abitanti ----------
// Ricalcola quali case sono raggiungibili dalla strada principale (per il simbolo "non collegata"):
// una sola ricerca da tutte le entrate segna i tile di strada raggiungibili
let linkCheckTimer = 0;
const LINKS = { map: null, key: '', force: false, n: 0 };
function checkHouseLinks() {
  if ((linkCheckTimer -= MOVE_IN_EVERY) > 0) return;
  linkCheckTimer = 3;
  // (0.68.0) la ricerca su tutte le strade della città solo se sono cambiate le strade o le case, o se un'auto non ha
  // trovato la strada (LINKS.force); comunque una volta ogni 10
  const lk = simMemoKey() + '|' + homesIndex().ver;
  if (game.buildings.size >= HEAVY_MIN && LINKS.map === game.map && LINKS.key === lk && !LINKS.force && ++LINKS.n < 10) return;
  LINKS.map = game.map; LINKS.key = lk; LINKS.force = false; LINKS.n = 0;
  const seen = new Set();
  const queue = entryTiles().map(([x, y]) => nodeKey(x, y, 0));
  for (const k of queue) seen.add(k);
  for (let qi = 0; qi < queue.length; qi++) {
    for (const [nx, ny, nl] of driveNeighbors(...nodeOf(queue[qi]))) {
      const nk = nodeKey(nx, ny, nl);
      if (!seen.has(nk)) { seen.add(nk); queue.push(nk); }
    }
  }
  for (const b of game.buildings.values())
    if (isHome(b)) b.unreachable = !accessTiles(b).some(([x, y]) => seen.has(nodeKey(x, y, 0)));
}
// Ogni tanto un'auto parte da un'entrata della strada principale verso una casa con posti liberi
const FAMILY_SIZES = [1, 2, 2, 3, 3, 3, 4, 4];
const ARRIVE_MAX = 8;   // auto di nuovi abitanti in strada insieme (con 20 case nuove partiva una fila senza fine)
function spawnResident() {
  // prima di tutto (13/12): con le strade piene di auto in arrivo si usciva prima di guardare quali case sono collegate,
  // e il simbolo "non collegata" restava sbagliato finché le auto non diminuivano (la prova falliva ogni tanto per questo)
  checkHouseLinks();
  if (vehicles.length >= MAX_CARS) return;
  let arriving = 0; for (const v of vehicles) if (v.arrival) arriving++;
  if (arriving >= ARRIVE_MAX) return;
  const houses = [...game.buildings.values()].filter(b => isHome(b) && b.residents + b.incoming < houseCap(b) && !happyBlocksArrival(b));
  if (!houses.length) return;
  const entries = entryTiles();
  for (let tries = 0; tries < Math.min(5, houses.length); tries++) {
    const b = houses[(houseCursor++) % houses.length];
    // la famiglia arriva con la sua auto e la lascia nel posto di casa, in un Parcheggio vicino o in strada (parking.js)
    const hp = typeof homeParkGoal === 'function' ? homeParkGoal(b) : null;
    let route = findRoute(entries, hp ? hp.goals : accessTiles(b));
    if (!route && hp && hp.type !== 'street') route = findRoute(entries, accessTiles(b));
    if (!route) { b.unreachable = true; LINKS.force = true; continue; }
    b.unreachable = false;
    const plan = hp ? homeParkPlan(b, hp, route) : null;
    if (plan) route = plan.route;
    const pts = routePoints(route, true);
    if (!spotFree(pts[0])) return;
    const lotTile = plan ? plan.apply(pts) : null;   // c'è ancora l'auto di prima all'entrata: si aspetta (non una sopra l'altra)
    // una famiglia per auto: da 1 a 4 persone, più spesso 2-3 (richiesta dell'utente: prima 1-2, troppe auto)
    const n = Math.min(houseCap(b) - b.residents - b.incoming, FAMILY_SIZES[Math.floor(Math.random() * FAMILY_SIZES.length)]);
    b.incoming += n;
    const nv = spawnVehicle({
      kind: 'car', arrival: true, target: b.id, people: n, tiles: route, pts, ptOff: 1, lotTile2: lotTile,
      speed: CAR_SPEED, color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
      arrive() {
        const h = game.buildings.get(b.id);
        if (!h) return;
        h.incoming -= n; h.residents += n; game.population += n;
        if (plan) plan.arrived(this, n);
        updateHud();
      },
      cancel() { const h = game.buildings.get(b.id); if (h) h.incoming -= n; },
    });
    if (plan) plan.reserve(nv);
    return;
  }
}

// ---------- Aggiornamento ----------
// La velocità dipende dalla strada (autostrada più veloce, terra più lenta)
function moveVehicle(v, dt) {
  let left = dt;   // tempo che resta in questo fotogramma
  while (left > 0 && v.seg < v.pts.length - 1) {
    const a = v.pts[v.seg], b = v.pts[v.seg + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 0.0001;
    const sp = v.speed * ((a[3] || 1) + (b[3] || 1)) / 2 * (v.speedMul || 1) * (v.kind === 'ped' || v.kind === 'ship' || (WX_DRIVE < 1 && roadPlowed(a[0], a[1])) ? 1 : WX_DRIVE);   // speedMul: il bus che frena e riparte alla fermata; WX_DRIVE: con la neve più piano (weather.js)
    const need = (len - v.s) / sp;
    if (need <= left) { left -= need; v.seg++; v.s = 0; }
    else { v.s += sp * left; left = 0; }
  }
  return v.seg >= v.pts.length - 1;
}

// Distanza di sicurezza: un veicolo si ferma se ha un altro veicolo subito davanti nella
// stessa corsia (stessa direzione). Se resta fermo troppo a lungo riparte comunque,
// così una rotonda piena non si blocca per sempre.
// chi ha già il permesso di attraversare un incrocio non si ferma per chi aspetta sulla linea dello stesso incrocio
// (quello sta fuori e aspetta proprio lui): prima si aspettavano a vicenda, dopo 24 s entravano tutti e l'incrocio
// si bloccava per sempre anche in una città piccola (segnalazione dell'utente del 01/12)
function waitsForMe(v, o) { return !!v.jGrant && (o.jWait || 0) > 0 && !o.jGrant && o._ap && o._ap.J.id === v.jGrant; }
function blockedAhead(v) {
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 1e-6) return false;
  const dx = (b[0] - a[0]) / len, dy = (b[1] - a[1]) / len;
  const p = vehiclePos(v), ship = v.kind === 'ship';
  for (const o of ship ? vehicles : nearVehicles(p.mx, p.my)) {   // solo quelli vicini (griglia in traffic.js); le navi sono poche e lunghe: tutte
    if (o === v || (o.kind === 'ship') !== ship) continue;   // navi e auto non si incontrano
    if (o.bm && o.bm.phase === 'stop' && o.hold > 0 && (!o.bm.slide || (o.bayTot - o.hold) > BUS_BAY.slide)) continue;   // bus fermo dentro il golfo: si passa
    const q = vehiclePos(o);
    if (ship) {   // una nave aspetta solo quella davanti che va nella stessa direzione
      const oa = o.pts[o.seg], ob = o.pts[Math.min(o.seg + 1, o.pts.length - 1)];
      const ox = ob[0] - oa[0], oy = ob[1] - oa[1];
      if (ox * dx + oy * dy <= 0) continue;
      const rx = q.mx - p.mx, ry = q.my - p.my, ahead = rx * dx + ry * dy, side = Math.abs(-rx * dy + ry * dx);
      if (ahead > 0 && ahead < halfLen(v) + halfLen(o) + 0.3 && side < shipHalfW(v) + shipHalfW(o)) return o;
      continue;
    }
    if (Math.abs(q.h - p.h) > 0.7) continue;   // uno sul ponte e uno sotto: non si danno fastidio
    if (waitsForMe(v, o)) continue;
    const rx = q.mx - p.mx, ry = q.my - p.my;
    const ahead = rx * dx + ry * dy, side = Math.abs(-rx * dy + ry * dx);
    // distanza minima = mezza lunghezza di tutti e due + un po' di spazio (il furgone è più lungo)
    const gap = halfLen(v) + halfLen(o) + 0.1;
    if (ahead > 0 && ahead < gap && side < 0.14) return o;
  }
  // sta per girare (fine del tratto vicina): si guarda anche dove si va dopo la curva, così chi si immette
  // in una corsia non finisce sopra un'auto che sta già lì (prima le auto si sovrapponevano un po')
  const rem = len - v.s, c = v.pts[v.seg + 2];
  if (!ship && c && rem < 0.4) {
    const l2 = Math.hypot(c[0] - b[0], c[1] - b[1]);
    if (l2 > 1e-6) {
      const ex = (c[0] - b[0]) / l2, ey = (c[1] - b[1]) / l2;
      if (Math.abs(ex * dx + ey * dy) < 0.7) {   // curva vera (non un tratto dritto)
        const k = Math.min(l2, 0.3), px = b[0] + ex * k, py = b[1] + ey * k;
        for (const o of nearVehicles(px, py)) {
          if (o === v || o.kind === 'ship' || waitsForMe(v, o)) continue;
          const q = vehiclePos(o);
          if (Math.abs(q.h - p.h) > 0.7) continue;
          if (Math.hypot(q.mx - px, q.my - py) < halfLen(o) + 0.12) return o;
          // chi arriva nella corsia dove si entra ha la precedenza: si aspetta che passi
          const oa = o.pts[o.seg], ob = o.pts[Math.min(o.seg + 1, o.pts.length - 1)], ol = Math.hypot(ob[0] - oa[0], ob[1] - oa[1]);
          if (ol < 1e-6 || ((ob[0] - oa[0]) * ex + (ob[1] - oa[1]) * ey) / ol < 0.7) continue;
          const rx = q.mx - b[0], ry = q.my - b[1], al = rx * ex + ry * ey, sd = Math.abs(-rx * ey + ry * ex);
          if (sd < 0.14 && al < 0.3 && al > -(halfLen(v) + halfLen(o) + 0.35)) return o;
        }
      }
    }
  }
  return null;
}
function shipHalfW(v) { return v.shipType === 'fishing' ? FISH_HW : v.shipType === 'ferry' ? FERRY_HW : SHIP_HW; }
function halfLen(v) { return v.kind === 'march' ? 0.07 : v.kind === 'ship' ? (v.shipType === 'fishing' ? FISH_HL : v.shipType === 'ferry' ? FERRY_HL : SHIP_HL) : v.kind === 'bus' ? 0.4 : v.kind === 'van' || v.kind === 'fire' || v.kind === 'ambulance' || v.kind === 'garbage' ? 0.27 : v.kind === 'hearse' ? 0.25 : 0.22; }

// Collegamenti tra strade e vicini di ogni nodo: si ricordano finché strade, terreno, ponti e svincoli restano gli stessi
// (13/12; prima solo dentro un passo). Per sicurezza si rifanno comunque ogni SIM_MEMO_STEPS passi. Valgono solo dentro
// la simulazione: il disegno (anteprime che costruiscono per finta) non li usa.
// (0.60.0) da 30 a 300 passi: a ogni giro rifatto la prima ricerca di un percorso ricostruiva i collegamenti di tutta la
// città (10-13 ms in un passo solo, ogni 3 secondi); la chiave qui sotto copre già strade, terreno, ponti e svincoli
const SIM_MEMO = { key: '', map: null, links: null, nbs: null, n: 0 }, SIM_MEMO_STEPS = 300;
// Lavori pesanti che tornano ogni tanto (lavoro, felicità, reti di corrente, acqua e trasporti, inquinamento, proteste):
// nelle città grandi (da HEAVY_MIN edifici) al massimo UNO per passo di simulazione, gli altri al passo dopo. Prima
// capitavano tutti nello stesso passo (i timer partono insieme) ed erano scatti di 25-50 ms ogni 2 secondi.
const HEAVY_MIN = 300;
let SIM_STEP = 0, HEAVY_STEP = -1;
function heavyTurn() {
  if (game.buildings.size < HEAVY_MIN || window.__noHeavyTurn) return true;
  if (HEAVY_STEP === SIM_STEP) return false;
  HEAVY_STEP = SIM_STEP; return true;
}
function simMemoKey() { return (game.pathVer || 0) + ':' + (game.terrVer || 0) + ':' + game.bridges.size + ':' + (game.nextBridgeId || 0) + ':' + RAMP.ver + ':' + (game.interchanges || []).length + ':' + game.size; }
function simUpdate(dt) {
  if (!game.started || menuIsOpen()) return;
  const key = simMemoKey();
  SIM_STEP++;
  if (SIM_MEMO.map !== game.map || SIM_MEMO.key !== key || ++SIM_MEMO.n > SIM_MEMO_STEPS) { SIM_MEMO.map = game.map; SIM_MEMO.key = key; SIM_MEMO.links = new Map(); SIM_MEMO.nbs = new Map(); SIM_MEMO.n = 0; }
  LINK_MEMO = SIM_MEMO.links; NB_MEMO = SIM_MEMO.nbs;
  try { simUpdate0(dt); } finally { LINK_MEMO = null; NB_MEMO = null; if (simMemoKey() !== key) SIM_MEMO.map = null; }   // la simulazione ha cambiato le strade (raro): da capo
}
function simUpdate0(dt) {
  dt = Math.min(dt, 0.1);
  const done = [];
  trafficPrepare(dt);   // griglia dei veicoli, incroci, semafori, viaggi quotidiani (traffic.js)
  for (const v of vehicles) {
    if (v.crash > 0) { v.crash -= dt; v.waited = 0; v.blockBy = null; continue; }   // incidente: fermo, gli altri aspettano dietro
    if (v.hold > 0 && v.kind !== 'bus') {   // veicolo di servizio fermo sul posto (il bus alla fermata lo gestisce busHold: lì scende la gente ed esce dal golfo) (pompieri che spengono, ambulanza e carro funebre che caricano: services.js)
      v.hold -= dt; v.waited = 0; v.blockBy = null;
      if (v.hold <= 0 && v.onHold) { const f = v.onHold; v.onHold = null; f(v); }
      continue;
    }
    if (junctionHold(v, dt)) { v.waited = 0; v.blockBy = null; continue; }   // stop, precedenza o rosso al semaforo (traffic.js)
    // fermo troppo a lungo: riparte e per un po' non si ferma (prima ripartiva per un attimo e si
    // fermava di nuovo, e due veicoli uno contro l'altro sembravano bloccati per sempre)
    // Un veicolo non passa mai attraverso quello davanti: aspetta. Solo se si bloccano a vicenda
    // (incrocio, rotonda piena) dopo 3 s uno dei due passa per primo, e gli altri aspettano lui.
    if (v.kind === 'garbage' && v.stops && garbageHold(v)) { v.waited = 0; v.blockBy = null; continue; }   // carica la spazzatura (waste.js)
    if (v.kind === 'bus' && busHold(v, dt)) { v.waited = 0; v.blockBy = null; continue; }   // fermo alla fermata: sale e scende la gente (bus.js)
    if (v.force > 0) v.force -= dt;
    else {
      const o = blockedAhead(v);
      if (o) {
        v.waited = (v.waited || 0) + dt;
        v.blockBy = o;
        // blocco vero solo se la catena di chi aspetta chi torna a v (si aspettano a vicenda). Prima bastava che
        // quello davanti aspettasse: in una coda al semaforo dalla terza macchina in poi passavano sopra a
        // quelle davanti (segnalazione dell'utente)
        let deadlock = false;
        if (v.waited >= 3 && !(o.force > 0)) for (let q = o, k = 0; q && k < 8; q = q.blockBy, k++) if (q === v) { deadlock = true; break; }
        // ingorgo a griglia che non si scioglie (catena lunga o che passa da un incrocio): dopo 30 s uno passa
        if (!deadlock && v.waited >= 30 && (o.waited || 0) >= 30 && !(o.force > 0)) deadlock = true;
        if (!deadlock) continue;
        v.force = 1.5;
      }
    }
    v.waited = 0; v.blockBy = null;
    if (moveVehicle(v, dt)) done.push(v);
  }
  if (done.length) {
    vehicles = vehicles.filter(v => !done.includes(v));
    for (const v of done) v.arrive();
  }
  accidentTick(dt);
  jobsTimer -= dt;
  if (jobsTimer <= 0 && heavyTurn()) { jobsTimer = 1; updateJobs(); updateHud(); }
  moveInTimer -= dt;
  if (moveInTimer <= 0) { moveInTimer = MOVE_IN_EVERY; spawnResident(); }
  economyUpdate(dt);
  if (typeof pedsUpdate === 'function') pedsUpdate(dt);   // passanti (people.js)
  if (typeof apWalkUpdate === 'function') apWalkUpdate(dt);   // visitatori del parco divertimenti (amuse.js)
  if (typeof marchUpdate === 'function') marchUpdate(dt);   // corteo delle manifestazioni (protest.js)
  if (typeof lotsUpdate === 'function') lotsUpdate(dt);   // parcheggio del supermercato (anim.js)
  if (typeof parkingUpdate === 'function') parkingUpdate(dt);   // auto di casa: chi scende, chi parte (parking.js)
  if (typeof cityUpdate === 'function') cityUpdate(dt);   // felicità, ladri e polizia (city.js)
  game.forestT = (game.forestT || 0) + dt;   // orologio dei tagli degli alberi (forest.js)
  if (typeof trainsUpdate === 'function') trainsUpdate(dt);   // treni e tram (trains.js)
  if (typeof airportsUpdate === 'function') airportsUpdate(dt);   // aerei (airport.js)
  if (vehicles.length || (typeof peds !== 'undefined' && peds.length)) requestDraw();
}

// Un edificio demolito: i veicoli non spariscono, cambiano programma.
//  - auto dirette alla casa: vanno in un'altra casa con posto, altrimenti escono dalla mappa
//  - chi abitava nella casa prende l'auto e fa lo stesso
//  - furgoni diretti lì: tornano a casa con la merce; furgoni senza più casa: escono dalla mappa
function removeVehiclesFor(id, b) {
  for (const v of vehicles.slice()) {
    if (v.kind === 'ship' && v.shipType === 'ferry') { if (v.ferry === id || v.from === id || v.to === id) vehicles = vehicles.filter(o => o !== v); continue; }   // traghetti (ferry.js)
    if (v.kind === 'ship') {   // navi: se sparisce il porto tornano alla piattaforma; senza piattaforma vanno via
      if (v.moored && v.from === id) { vehicles = vehicles.filter(o => o !== v); continue; }   // peschereccio ormeggiato del porto di pesca demolito
      if (v.to === id) { const t = game.buildings.get(id); if (t && v.load) addTo(t.expect || {}, v.good, -v.load); redirectShip(v); }
      else if (v.from === id && !v.to) { v.from = null; v.arrive = () => {}; v.cancel = () => {}; }
      continue;
    }
    if (v.target === id) relocate(v.people || 1, null, v);
    else if (v.kind === 'van' && v.to === id) {
      const home = game.buildings.get(v.from), cargo = v.cargo || (v.good ? { [v.good]: v.load } : {}), fid = v.from;
      const giveBack = f => { for (const [g, q] of Object.entries(cargo)) addTo(f.store, g, q); };
      if (home && redirectVehicle(v, accessTiles(home))) {
        home.status = TR('Destinazione demolita: il furgone torna indietro');
        Object.assign(v, { to: null, arrive() { const f = game.buildings.get(fid); if (f) { giveBack(f); vanHome(f); f.status = ''; } },
          cancel() { const f = game.buildings.get(fid); if (f) { giveBack(f); vanHome(f); } } });
      } else if (redirectVehicle(v, entryTiles(), true)) Object.assign(v, { to: null, from: null, arrive() {}, cancel() {} });
      else { vehicles = vehicles.filter(o => o !== v); if (home) { vanHome(home); giveBack(home); } }
    } else if (v.kind === 'van' && v.from === id && !v.to) {   // furgone di ritorno verso un edificio che non c'è più
      if (redirectVehicle(v, entryTiles(), true)) Object.assign(v, { from: null, arrive() {}, cancel() {} });
      else vehicles = vehicles.filter(o => o !== v);
    }
    // i furgoni partiti da un edificio demolito finiscono la consegna (poi escono dalla mappa)
  }
  // chi abitava nella casa demolita trasloca
  if (b && isHome(b) && b.residents > 0) {
    const starts = accessTiles(b);
    if (starts.length) relocate(b.residents, starts, null);
  }
}

// Un ponte demolito: spariscono i veicoli che dovevano passarci sopra
function onBridgeRemoved(b) {
  const keys = [];
  for (let i = 1; i < b.n; i++) keys.push(nodeKey(...bridgeTile(b, i), 1));
  if (typeof trainsOnTrackRemoved === 'function') trainsOnTrackRemoved(keys);
  if (typeof pedsOnBridgeRemoved === 'function') pedsOnBridgeRemoved(b);
  dropOrReroute(new Set(keys));
}

// Una strada demolita: i veicoli che dovevano passarci spariscono (ci riproveranno)
function onRoadRemoved(x, y) {
  if (typeof parkingOnRoadRemoved === 'function') parkingOnRoadRemoved(x, y);
  if (typeof pedsOnRoadRemoved === 'function') pedsOnRoadRemoved(x, y);
  if (typeof marchOnRoadRemoved === 'function') marchOnRoadRemoved(x, y);   // corteo (protest.js)
  if (typeof trainsOnTrackRemoved === 'function') trainsOnTrackRemoved([nodeKey(x, y, 0)]);
  dropOrReroute(new Set([nodeKey(x, y, 0)]));
}
// 21/12: una strada o un ponte tolto: chi doveva passarci più avanti cerca un'altra strada da dove si trova, invece
// di sparire di colpo (richiesta dell'utente: mai veicoli che spariscono; prima spariva anche un furgone lontano,
// e un camion dei pompieri sparito "spegneva" l'incendio). Sparisce solo chi ci sta sopra o non trova un'altra
// strada; bus, camion della spazzatura e chi deve parcheggiare (manovre alla fine del percorso) come prima.
// Cercare un'altra strada costa (se la strada tolta era l'unica, la ricerca guarda tutta la città): al massimo
// REROUTE.ms millisecondi ogni 200 ms, gli altri spariscono come prima (niente scatti tagliando una strada piena)
const REROUTE = { t0: -1e9, used: 0, ms: 30 };
function dropOrReroute(dead) {
  const hit = vehicles.filter(v => v.keys && [...dead].some(k => v.keys.has(k)));
  const gone = hit.filter(v => {
    const now = performance.now();
    if (now - REROUTE.t0 > 200) { REROUTE.t0 = now; REROUTE.used = 0; }
    if (REROUTE.used >= REROUTE.ms) return true;
    const ok = rerouteAround(v, dead);
    REROUTE.used += performance.now() - now;
    return !ok;
  });
  vehicles = vehicles.filter(v => !gone.includes(v));
  for (const v of gone) v.cancel && v.cancel();
}
function rerouteAround(v, dead) {
  if (v.kind === 'bus' || v.kind === 'garbage' || v.kind === 'ship' || v.parkHome != null || v.lotTile || v.lotTile2 || v.bm || v.bay || v.hold > 0 || !v.tiles || !v.tiles.length) return false;
  const nx = vehicleNextNode(v);
  if (!nx || dead.has(nodeKey(nx[0], nx[1], nx[2] || 0))) return false;
  const p = vehiclePos(v);
  if (dead.has(nodeKey(Math.floor(p.mx), Math.floor(p.my), p.layer ? 1 : 0))) return false;
  const last = v.tiles[v.tiles.length - 1], lp = v.pts[v.pts.length - 1], N = game.size;
  if (dead.has(nodeKey(last[0], last[1], last[2] || 0))) return false;
  const out = !!lp && (lp[0] < 0 || lp[1] < 0 || lp[0] >= N || lp[1] >= N);
  return redirectVehicle(v, [last], out);
}

// ---------- Disegno ----------
// ---------- Incidenti stradali ----------
function accidentTick(dt) {
  game.accidentTimer = (game.accidentTimer ?? ACCIDENT.every) - dt;
  if (game.accidentTimer > 0) return;
  game.accidentTimer = ACCIDENT.every;
  // solo veicoli che si muovono: chi è fermo in coda o all'incrocio non fa incidenti (segnalazione dell'utente)
  const road = vehicles.filter(v => (v.kind === 'car' || v.kind === 'van' || v.kind === 'bus') && !(v.crash > 0) && v.seg > 0 && !((v.waited || 0) > 0) && !((v.jWait || 0) > 0) && !vehiclePos(v).layer);
  if (!road.length || Math.random() > Math.min(ACCIDENT.maxChance, road.length * ACCIDENT.perVehicle) * lawFx('accidents')) return;   // limite di 30 (laws.js)
  causeAccident(road[Math.floor(Math.random() * road.length)]);
}
function causeAccident(v) {
  const p = vehiclePos(v);
  // se c'è un altro veicolo vicino, il tamponamento coinvolge anche lui
  let other = null, bd = 1.2;
  for (const o of vehicles) {
    if (o === v || o.kind === 'ship' || o.crash > 0) continue;
    const q = vehiclePos(o), d = Math.hypot(q.mx - p.mx, q.my - p.my);
    if (d < bd && !q.layer) { bd = d; other = o; }
  }
  for (const o of [v, other]) if (o) o.crash = ACCIDENT.stop;
  const cost = Math.round((ACCIDENT.costMin + Math.random() * (ACCIDENT.costMax - ACCIDENT.costMin)) / 10) * 10;
  game.money -= cost;
  if (typeof noteMoney === 'function') noteMoney('accidents', -cost);
  game.accidents = (game.accidents || 0) + 1;
  game.lastAccident = { x: Math.floor(p.mx), y: Math.floor(p.my) };
  if (typeof toast === 'function') toast(TR('💥 Incidente stradale! Danni e soccorsi: {m}', { m: money(cost) }));
  if (typeof updateHud === 'function') updateHud();
  return cost;
}
// sopra i veicoli dell'incidente: fumo e triangolo di pericolo che lampeggia
function drawCrash(c, v) {
  const { mx, my, h } = v.pos, tx = Math.floor(mx), ty = Math.floor(my);
  const [x, y] = iso(tx, ty, mx - tx, my - ty, h);
  animSeen = true;
  for (let i = 0; i < 3; i++) {
    const t = (animT * 0.6 + i / 3) % 1;
    c.fillStyle = 'rgba(70,70,75,' + (0.5 * (1 - t)).toFixed(2) + ')';
    c.beginPath(); c.arc(x + Math.sin(i * 2 + animT) * 2, y - 6 - t * 14, 2 + t * 4, 0, Math.PI * 2); c.fill();
  }
  if (Math.sin(animT * 8) > -0.3) {
    c.fillStyle = '#ffd34d'; c.strokeStyle = '#1a1c2c'; c.lineWidth = 0.8;
    c.lineWidth = 1.2;
    c.beginPath(); c.moveTo(x, y - 30); c.lineTo(x + 8, y - 16); c.lineTo(x - 8, y - 16); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#1a1c2c'; c.fillRect(x - 1, y - 27, 2, 6.5); c.fillRect(x - 1, y - 19.5, 2, 2);
  }
}

function vehiclePos(v) {
  if (v.kind === 'railcar') return v.rpos;
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const f = Math.min(1, v.s / len);
  return { mx: a[0] + (b[0] - a[0]) * f, my: a[1] + (b[1] - a[1]) * f, h: a[2] + (b[2] - a[2]) * f,
    alongU: Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]), layer: Math.max(a[4] || 0, b[4] || 0) };
}

// quota della strada lungo il percorso del veicolo, ds tile avanti (o indietro se negativo)
const VEH_AXLE = { bus: 0.27, van: 0.17, fire: 0.17, ambulance: 0.17, garbage: 0.2, car: 0.13, police: 0.13, taxi: 0.13, roadwork: 0.14, hearse: 0.14 };
function vehPathH(v, ds) {
  let seg = v.seg, s = v.s, P = v.pts;
  if (!P || P.length < 2) return null;
  if (ds >= 0) {
    while (true) {
      const a = P[seg], b = P[Math.min(seg + 1, P.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (seg >= P.length - 1 || s + ds <= L) { const f = L ? Math.min(1, (s + ds) / L) : 0; return a[2] + (b[2] - a[2]) * f; }
      ds -= L - s; seg++; s = 0;
    }
  }
  ds = -ds;
  while (true) {
    const a = P[seg], b = P[Math.min(seg + 1, P.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (s - ds >= 0 || seg === 0) { const f = L ? Math.max(0, (s - ds) / L) : 0; return a[2] + (b[2] - a[2]) * f; }
    ds -= s; seg--; const a2 = P[seg], b2 = P[seg + 1]; s = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
  }
}
// Veicoli raggruppati per tile: ognuno si disegna dopo il tile più avanti che occupa,
// così i tile sotto sono già disegnati e i blocchi davanti lo coprono
function vehiclesByTile() {
  const m = new Map(), foot = new Map(), deck = new Map();
  m.foot = foot; m.deck = deck;
  let all = typeof peds !== 'undefined' && peds.length ? vehicles.concat(peds) : vehicles;   // anche i passanti
  if (typeof trainDrawList === 'function' && game.trains && game.trains.length) all = all.concat(trainDrawList());   // e i vagoni dei treni
  const parkedOn = typeof parkedDrawList === 'function' && zoomLevel() >= 1 && pk().list.length > 0;
  if (parkedOn) all = all.concat(parkedDrawList());   // auto parcheggiate in strada (parking.js)
  if (typeof MARCH !== 'undefined' && MARCH.g) all = all.concat(marchDrawList());   // corteo e presidio delle manifestazioni (protest.js)
  if (typeof AP_WALK !== 'undefined' && AP_WALK.list.length) all = all.concat(apDrawList());   // visitatori del parco divertimenti (amuse.js)
  if (typeof LOT_PEDS !== 'undefined') LOT_PEDS.clear();
  for (const v of all) {
    let p = vehiclePos(v);
    if (parkedOn && v.kind === 'ped' && !v.march && !v.apw) p = pedAroundCars(p);   // accanto a un'auto parcheggiata si passa rasente al bordo
    v._f = null; v._slope = 0; v._fade = 1; v._tun = null;
    if (v.kind === 'ped' && (v.lotOut || v.lotIn)) {   // sta uscendo o entrando in una casa: lo disegna la casa, in ordine con i suoi muri (anim.js)
      v._strip = null;
      const lb = pedLotOf(v, p);
      if (lb) { v.pos = p; const l = LOT_PEDS.get(lb.id); if (l) l.push(v); else LOT_PEDS.set(lb.id, [v]); continue; }
    }
    if (v.bm && zoomLevel() >= 1) {   // bus che entra, aspetta o esce dal golfo della fermata (transport-bld.js)
      const s = game.buildings.get(v.bm.s), q = s ? busBayPose(v) : null;
      if (q && q.l >= 0.08 && busBayRoadBehind(s)) { v.pos = p; continue; }   // lo disegna la fermata
      if (q) { p = { ...p, mx: q.mx, my: q.my }; v._f = q.f; }   // veicolo vero spostato verso il golfo, col muso girato
    } else if (v.kind !== 'ship' && v.kind !== 'ped' && v.kind !== 'railcar' && v.pts && !v.parked) {
      // in salita e in discesa (09/12, l'utente: il bus sulle rampe era storto): quota del centro = media tra le ruote
      // davanti e dietro, il veicolo si inclina lungo la marcia (vehKit con VEH_POSE.slope)
      const A = VEH_AXLE[v.kind] || 0.2, fr = vehPathH(v, A), bk = vehPathH(v, -A);
      if (fr != null && bk != null && Math.abs(fr - bk) > 1e-3) { v._slope = Math.max(-1.2, Math.min(1.2, (fr - bk) / (2 * A))); p = { ...p, h: (fr + bk) / 2 }; }
    }
    if (v.pts && v.pts[v.seg] && v.pts[v.seg][5]) {   // sulla rampa dello svincolo o in manovra nel parcheggio: muso lungo la curva
      const rev = v.pts[v.seg][5] === 2;   // 2 = retromarcia (anim.js): il muso guarda al contrario di dove va
      const a = v.pts[rev ? v.seg : Math.max(0, v.seg - 1)], b = v.pts[Math.min(v.seg + (rev ? 1 : 2), v.pts.length - 1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (L > 1e-3) v._f = rev ? [(a[0] - b[0]) / L, (a[1] - b[1]) / L] : [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
    }
    v.pos = p;
    // ingombro del veicolo (con la scia per le navi): si disegna dopo l'ultimo tile che tocca
    // (quello più avanti in +x e +y), così nessun tile disegnato dopo (strada, terreno, acqua) lo copre;
    // i tile che stanno davanti a una parte del veicolo aspettano lui (m.foot, usato da drawFrame)
    const dd = v.pts ? vehicleDir(v) : 1, F = v.kind === 'ship' && v.pts ? shipHeading(v) : DIRS[dd];   // la nave anche in diagonale
    const [front, back, side] = v.kind === 'railcar' ? [0.46, 0.46, 0.14] : v.kind === 'ship' ? (v.shipType === 'fishing' ? [FISH_HL + 0.08, FISH_HL + 0.4, FISH_HW + 0.06] : v.shipType === 'ferry' ? [FERRY_HL + 0.1, FERRY_HL + (v.hold > 0 ? 0.1 : 0.5), FERRY_HW + 0.04] : [SHIP_HL + 0.1, SHIP_HL + (v.hold > 0 ? 0.1 : 0.55), SHIP_HW + 0.04]) : v.kind === 'bus' ? [0.4, 0.4, 0.14] : v.kind === 'ped' ? (v.banner ? [0.08, 0.08, 0.22] : [0.06, 0.06, 0.06]) : v.kind === 'van' ? [0.27, 0.27, 0.13] : [0.22, 0.22, 0.12];
    const xs = [p.mx + F.dx * front, p.mx - F.dx * back], ys = [p.my + F.dy * front, p.my - F.dy * back];
    const sx = Math.abs(F.dy) * side, sy = Math.abs(F.dx) * side;
    const cl = n => Math.min(game.size - 1, Math.max(0, n));
    // 17/12: di lato si conta un tile solo se il veicolo ci entra davvero (più di 0,04): le auto parcheggiate sul
    // cordolo sporgevano di 0,005 nel tile della casa, si disegnavano con la casa e le finivano sopra
    const tx0 = Math.abs(F.dx) > 0.5 || v.kind === 'ship' ? 0.001 : 0.04, ty0 = Math.abs(F.dy) > 0.5 || v.kind === 'ship' ? 0.001 : 0.04;
    const x0 = cl(Math.floor(Math.min(...xs) - sx + tx0 - 0.001)), x1 = cl(Math.floor(Math.max(...xs) + sx - tx0));
    const y0 = cl(Math.floor(Math.min(...ys) - sy + ty0 - 0.001)), y1 = cl(Math.floor(Math.max(...ys) + sy - ty0));
    let tx = x1, ty = y1, own = false;
    // manovra dentro il parcheggio del supermercato (anim.js): si disegna con il tile di strada davanti, dopo l'edificio
    if ((v.lotTile || v.lotTile2) && game.map[ty][tx].building && game.map[ty][tx].building._lot) {
      const dq = q => q ? Math.abs(q[0] + 0.5 - p.mx) + Math.abs(q[1] + 0.5 - p.my) : 1e9, lt = dq(v.lotTile2) < dq(v.lotTile) ? v.lotTile2 : v.lotTile;   // partenza (supermercato) o arrivo (posto di casa)
      tx = lt[0]; ty = lt[1]; own = true;
    }
    if (v.kind === 'ped' && v._strip && (v.lotOut || v.lotIn)) { tx = v._strip[0]; ty = v._strip[1]; own = true; }   // ultimi passi del lotto di casa (anim.js)
    // dentro un tunnel non si vedono
    const inT = p.layer && !(v.pts && v.pts[v.seg] && v.pts[v.seg][5]) && bridgeAt(Math.floor(p.mx), Math.floor(p.my));   // (non chi passa su una strada alzata sopra il tunnel)
    if (inT && isTunnel(inT) && game.map[Math.floor(p.my)][Math.floor(p.mx)].bridge.id === inT.id) { v._fade = 0; continue; }
    // 17/12 (l'utente: "sistema il tunnel"): sulla bocca del tunnel (centro ancora fuori, muso già dentro) il veicolo
    // era "sul ponte" (livello 1) e si disegnava dopo la bocca e dopo la collina: ci passava sopra e poi spariva di
    // colpo. Ora si disegna a terra con l'ultimo tile fuori dal tunnel: la collina davanti (bocca sul retro) e la bocca
    // che si vede (disegnata dopo di lui, m.deck) lo coprono a poco a poco
    let layer = p.layer;
    if (layer && !own) {
      let bx = -1, by = -1, tun = false;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
        const tb = game.map[yy][xx].bridge, br = tb && game.bridges.get(tb.id);
        if (br && isTunnel(br)) tun = true;
        else if (xx + yy > bx + by) { bx = xx; by = yy; }
      }
      if (tun && bx >= 0) { tx = bx; ty = by; layer = 0; }
    }
    // 17/12 (l'utente: "dissolvenza sommata alla macchina che entra poco a poco nel tunnel, come se sparisse
    // nell'oscurità"): vicino alla bocca di un tunnel (alla quota del tunnel: non chi passa sulla collina sopra)
    // v._tun = tile del tunnel, verso e distanza del centro dalla bocca. drawVehicleFading scurisce il veicolo verso
    // la bocca (sfumatura lungo la marcia) e dopo di lui ridisegna la bocca solo sopra di lui (TUN_COVER), così il
    // muso sparisce dentro l'arco; il veicolo si dissolve solo quando il centro arriva alla bocca (v._fade)
    if (!own && v.kind !== 'ship' && v.kind !== 'railcar' && game.bridges.size) {
      const cy = Math.floor(p.my), cx = Math.floor(p.mx), ct = cy >= 0 && cx >= 0 && cy < game.size && cx < game.size ? game.map[cy][cx] : null;
      if (ct && !(ct.bridge && isTunnel(game.bridges.get(ct.bridge.id)))) {
        let hit = null;
        for (let f = 0.02; f <= TUN_FADE && !hit; f += 0.03) for (const sg of [1, -1]) {
          const qx = Math.floor(p.mx + F.dx * f * sg), qy = Math.floor(p.my + F.dy * f * sg);
          if (qx < 0 || qy < 0 || qx >= game.size || qy >= game.size) continue;
          const tb = game.map[qy][qx].bridge, br = tb && game.bridges.get(tb.id);
          if (br && isTunnel(br) && Math.min(Math.abs(p.h - br.e[0]), Math.abs(p.h - br.e[br.e.length - 1])) < 0.75) { hit = { x: qx, y: qy, sg, br, i: tb.i }; break; }
        }
        if (hit) {
          const ax = F.dx * hit.sg, ay = F.dy * hit.sg;   // verso la bocca
          const dc = ax ? (ax > 0 ? hit.x - p.mx : p.mx - (hit.x + 1)) : (ay > 0 ? hit.y - p.my : p.my - (hit.y + 1));
          hit.d = Math.max(0, dc); hit.ax = ax; hit.ay = ay; v._tun = hit;
          const a = Math.max(0, Math.min(1, hit.d / TUN_GONE)); v._fade = a * a * (3 - 2 * a);
        }
      }
    }
    const k = nodeKey(tx, ty, layer);   // quelli sul ponte si disegnano dopo l'impalcato
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(v);
    if (!layer && !own) for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const fk = yy * game.size + xx;
      if (fk !== k && (!foot.has(fk) || foot.get(fk) < k)) foot.set(fk, k);   // se più veicoli: aspetta l'ultimo
      // 17/12 (l'utente: "la macchina sul ponte"): chi passa SOTTO un ponte o una strada alzata con il muso già nel
      // tile dopo si disegna con quel tile, cioè dopo l'impalcato del tile dove ha ancora la coda: l'auto finiva
      // sopra il ponte. Allora l'impalcato di quel tile (e chi ci passa sopra) aspetta il veicolo (drawFrame)
      if (fk !== k && xx <= tx && yy <= ty && ((game.map[yy][xx].bridge && !isTunnel(game.bridges.get(game.map[yy][xx].bridge.id))) || (RAMP.air.size && RAMP.air.has(fk))) && (!deck.has(fk) || deck.get(fk) < k)) deck.set(fk, k);
    }
  }
  // nello stesso tile prima quelli dietro (somma delle coordinate più piccola)
  for (const list of m.values()) if (list.length > 1) list.sort((a, b) => (a.pos.mx + a.pos.my) - (b.pos.mx + b.pos.my));
  return m;
}

// Veicoli in pixel art: sprite "vehicles" ricolorato con il colore dell'auto (o la striscia del furgone),
// girato nella direzione in cui sta andando. Finché l'immagine non c'è, le scatoline di prima.
function vehicleDir(v) {
  if (v.kind === 'railcar') return v.rdir;
  const a = v.pts[v.seg], b = v.pts[Math.min(v.seg + 1, v.pts.length - 1)], sg = a[5] === 2 ? -1 : 1;   // in retromarcia il muso è dall'altra parte
  const dx = (b[0] - a[0]) * sg, dy = (b[1] - a[1]) * sg;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? 1 : 3;
  return dy >= 0 ? 2 : 0;
}
// Auto e furgoni disegnati come gli edifici (scatole con contorno): carrozzeria, abitacolo con i
// vetri, ruote, fari davanti e luci rosse dietro (sul lato che si vede), ombra a terra.
// Il furgone ha il cassone bianco con la striscia del colore dell'attività.
function drawVehicle(c, v) {
  if (v.kind === 'railcar') { drawRailcar(c, v.pos.mx, v.pos.my, v.pos.h, v.rdir, v.type, v.opt); return; }   // vagoni dei treni (trains.js)
  if (v.kind === 'ship') { if (v.shipType === 'fishing') drawFishBoat(c, v); else drawShip(c, v); return; }
  if (v.kind === 'ped') { if (v.march) drawMarcher(c, v); else if (v.apw) drawApWalker(c, v); else if (c !== ctx || !drawPedSprite(c, v)) drawPed(c, v); return; }   // manifestanti (protest.js), visitatori del parco (amuse.js)
  if (v._tun || v._fade < 1) { drawVehicleFading(c, v); return; }   // sulla bocca di un tunnel (vehiclesByTile)
  drawVehicle1(c, v);
  if (v.work && v.hold > 0 && v.kind === 'roadwork') drawRoadWorks(c, v);   // fermo a riparare: i coni intorno (roadcare.js)
}
// Veicolo che entra o esce da un tunnel: si scurisce come se entrasse nel buio e intanto si dissolve. Si disegna su
// una tela piccola, lì si scurisce (solo i suoi pixel) e poi si copia con la trasparenza
const VFADE = { cv: null, g: null };
function drawVehicleFading(c, v) {
  const f = v._fade, tn = v._tun;
  if (f <= 0.01) return;
  const T = c.getTransform(), s = T.a, B = VSPR_BOX;
  if (T.b || T.c || s !== T.d || !v.pos) { const ga = c.globalAlpha; c.globalAlpha = ga * f; try { drawVehicle1(c, v); } finally { c.globalAlpha = ga; } return; }
  const W = Math.ceil(B.w * s), H = Math.ceil(B.h * s);
  if (!VFADE.cv) { VFADE.cv = document.createElement('canvas'); VFADE.g = VFADE.cv.getContext('2d'); }
  const cv = VFADE.cv, g = VFADE.g;
  if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
  const p = v.pos, q = iso(p.mx, p.my, 0, 0, p.h), sx = q[0] * s + T.e, sy = q[1] * s + T.f;   // centro a terra sullo schermo
  const ox = Math.round(sx) - Math.round(B.ox * s), oy = Math.round(sy) - Math.round(B.oy * s);
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, W, H);
  g.setTransform(s, 0, 0, s, T.e - ox, T.f - oy);   // stesso disegno, spostato sulla tela piccola
  drawVehicle1(g, v);
  g.globalCompositeOperation = 'source-atop';
  if (tn) {   // nel buio: più scuro verso la bocca e oltre, lungo la marcia
    const ex = p.mx + tn.ax * tn.d, ey = p.my + tn.ay * tn.d;
    const A = iso(ex - tn.ax * TUN_FADE, ey - tn.ay * TUN_FADE, 0, 0, p.h), E = iso(ex + tn.ax * 0.05, ey + tn.ay * 0.05, 0, 0, p.h);
    const gr = g.createLinearGradient(A[0], A[1], E[0], E[1]);
    gr.addColorStop(0, 'rgba(8,8,12,0)'); gr.addColorStop(0.55, 'rgba(8,8,12,0.35)'); gr.addColorStop(1, 'rgba(8,8,12,0.94)');
    g.fillStyle = gr; g.fillRect(q[0] - B.w, q[1] - B.h, B.w * 2, B.h * 2);
    tunnelMask(g, tn, ex, ey, p.h, q, B);
  } else { g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = 'rgba(8,8,12,' + (0.92 * (1 - f)).toFixed(3) + ')'; g.fillRect(0, 0, W, H); }
  g.globalCompositeOperation = 'source-over'; g.setTransform(1, 0, 0, 1, 0, 0);
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha *= f;
  c.drawImage(cv, 0, 0, W, H, ox, oy, W, H);
  c.restore();
}
// Bocca che si vede (lati 1 e 2): si cancella dal veicolo (sulla sua tela) la parte già oltre il muro di testa, tranne
// quella che si vede dentro l'arco. "Oltre il muro" = dall'altra parte della linea verticale dello schermo che passa
// dove la corsia del veicolo incontra la bocca (in isometria l'orizzontale dello schermo dice quanto è avanti un punto,
// a meno della larghezza dell'auto) e sopra la linea della bocca a terra. Così il muso entra a poco a poco nell'arco
function tunnelMask(g, tn, ex, ey, h, q, B) {
  const br = tn.br, face = [0, 1, 2, 3].find(d => DIRS[d].dx === -tn.ax && DIRS[d].dy === -tn.ay);
  if (face !== 1 && face !== 2) return;   // bocca sul lato che non si vede: la copre già la collina
  const floor = face === (br.d + 2) % 4 ? br.e[0] : br.e[br.n - 1];
  const [k1, k2] = EDGES[face], [u1, v1] = CORNERS[k1], [u2, v2] = CORNERS[k2];
  const at = (f, z) => iso(tn.x, tn.y, u1 + (u2 - u1) * f, v1 + (v2 - v1) * f, floor + z);
  const hill = Math.max(0.6, game.map[tn.y][tn.x].elev - floor), sc = Math.max(0.75, Math.min(1, hill / 1.5));
  const hole = [at(0.15, 0)]; for (let k = 0; k <= 10; k++) hole.push(at(0.15 + 0.7 * k / 10, 0.52 * sc + 0.7 * sc * Math.sin(Math.PI * k / 10)));
  hole.push(at(0.85, 0));
  const X = iso(ex, ey, 0, 0, h)[0], sg = Math.sign((tn.ax - tn.ay) || 1);   // da che parte dello schermo va avanti
  const L0 = at(-1, 0), L1 = at(2, 0), Y = 1e4;
  g.save();
  g.beginPath(); g.rect(sg > 0 ? X : X - Y, q[1] - Y, Y, 2 * Y); g.clip();                         // oltre la bocca
  g.beginPath(); g.moveTo(L0[0], L0[1]); g.lineTo(L1[0], L1[1]); g.lineTo(L1[0], L1[1] - Y); g.lineTo(L0[0], L0[1] - Y); g.closePath(); g.clip();   // sopra la soglia
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  g.beginPath(); g.rect(q[0] - Y, q[1] - Y, 2 * Y, 2 * Y);
  g.moveTo(hole[0][0], hole[0][1]); for (const pt of hole) g.lineTo(pt[0], pt[1]); g.closePath();   // il buco dell'arco resta
  g.fill('evenodd');
  g.restore();
}
function drawVehicle1(c, v) {
  if (v.parked && drawParkedSprite(c, v)) return;   // auto ferma in strada: una tela già pronta (parking.js)
  if (!v._f && !v._slope && drawVehicleSprite(c, v)) return;   // in piano e dritto: un'immagine già pronta
  VEH_POSE = (v._f || v._slope) ? { f: v._f, slope: v._slope || 0 } : null;   // muso girato (golfo) e inclinazione (rampe)
  try { drawVehicle0(c, v); } finally { VEH_POSE = null; }
}
let VEH_POSE = null;
const TUN_FADE = 0.9;   // tile prima della bocca del tunnel dove il veicolo comincia a scurirsi
const TUN_GONE = 0.12;   // distanza del centro dalla bocca sotto la quale si dissolve (con metà del veicolo già dentro l'arco)
// Veicoli come immagini già pronte (12/12, l'utente: avvicinando lo zoom il gioco andava a scatti). Un veicolo è
// fatto di 100-200 poligoni con il bordo: con 30 veicoli sullo schermo erano il 40% del tempo di un fotogramma.
// In piano e con il muso lungo una delle 4 direzioni il disegno è sempre lo stesso, spostato: si fa una volta per
// tipo, modello, colore, direzione, luci e zoom (tagliato sul disegno) e poi si copia, sui pixel interi dello
// schermo. Sulle rampe e con il muso girato (golfo del bus, svincoli, parcheggi) si disegna dal vivo come prima.
const VSPR = new Map(), VSPR_MAX = (typeof CACHE_SMALL !== 'undefined' && CACHE_SMALL) ? 2.5e6 : 7e6, VSPR_SHEET = { cv: null, g: null };
const VSPR_BOX = { w: 76, h: 64, ox: 38, oy: 46 };   // riquadro in pixel del mondo e dove sta il centro a terra del veicolo
let vsprPx = 0;
const VSPR_STAT = { hit: 0, made: 0 };
function vehSpriteKey(v, d) {
  const k = v.kind;
  if (k === 'car') return 'c' + carModel(v) + (v.color || '') + d;
  if (k === 'van') return v.farm ? 'f' + (v.load > 0 ? v.good || '' : '-') + d : 'v' + (v.stripe || '') + d;
  if (k === 'police' || k === 'fire' || k === 'ambulance' || k === 'garbage') return k + lightPhase(v) + d;   // le luci che lampeggiano
  if (k === 'hearse' || k === 'bus') return k + (v.livery || '') + d;
  if (k === 'taxi') return 'tx' + (v.fare ? 1 : 0) + d;   // insegna accesa = libero (taxi.js)
  if (k === 'roadwork') return 'rw' + (v.plow ? 1 : 0) + lightPhase(v) + d;   // camion della manutenzione, con o senza lama (roadcare.js)
  return null;
}
function drawVehicleSprite(c, v) {
  if (window.BCACHE_OFF || window.VSPR_OFF) return false;
  const T = c.getTransform(), s = T.a;
  if (T.b || T.c || s !== T.d || s !== Math.round(s) || s < 1 || s > 8) return false;
  const d = vehicleDir(v), k0 = vehSpriteKey(v, d);
  if (k0 === null) return false;
  const key = k0 + '|' + (s | (DETAIL ? 16 : 0) | (FINE ? 32 : 0));
  let e = VSPR.get(key);
  if (!e) {
    const B = VSPR_BOX, W = B.w * s, H = B.h * s, F = DIRS[d], o = iso(0, 0, 0, 0, 0);
    const g = cacheScratchCtx(W, H, VSPR_SHEET);
    g.setTransform(s, 0, 0, s, (B.ox - o[0]) * s, (B.oy - o[1]) * s);
    const as = animSeen, pose = VEH_POSE;
    let cut;
    VEH_POSE = null;
    try {
      drawVehicle0(g, { kind: v.kind, color: v.color, model: v.model, stripe: v.stripe, livery: v.livery, farm: v.farm, good: v.good, load: v.load, calm: v.calm, fare: v.fare, plow: v.plow,
        pos: { mx: 0, my: 0, h: 0 }, pts: [[0, 0], [F.dx, F.dy]], seg: 0 });
    } finally { cut = cacheCut(W, H, s, VSPR_SHEET); VEH_POSE = pose; animSeen = as; }
    e = cut ? { cv: cut.cv, dx: cut.L - B.ox * s, dy: cut.T - B.oy * s, w: cut.w, h: cut.h, px: cut.w * cut.h } : { cv: null, px: 1 };
    if (vsprPx + e.px > VSPR_MAX) {   // memoria piena: via le più vecchie (metà)
      for (const [k, o2] of VSPR) { VSPR.delete(k); vsprPx -= o2.px; if (vsprPx < VSPR_MAX / 2) break; }
    }
    VSPR.set(key, e); vsprPx += e.px;
    VSPR_STAT.made++;
  } else VSPR_STAT.hit++;
  if (!e.cv) return true;
  const p = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h);
  // sui pixel interi dello schermo: l'immagine resta nitida anche mentre il veicolo si muove
  const X = Math.round(p[0] * s + T.e) + e.dx, Y = Math.round(p[1] * s + T.f) + e.dy;
  c.drawImage(e.cv, (X - T.e) / s, (Y - T.f) / s, e.w / s, e.h / s);
  return true;
}
// Inclinazione rigida (veicoli e vagoni sulle rampe): slope = livelli a tile; SLOPE_LZ = pixel in verticale che
// valgono un tile (proiezione con la camera a 30 gradi: 16 x radice di 2 x cos 30 = 19,6), così l'angolo vero è
// atan(slope x STEP / SLOPE_LZ) e il fondo del veicolo segue la strada come prima.
const SLOPE_LZ = (TW / 2) * Math.SQRT2 * Math.cos(Math.PI / 6);
function slopeRot(slope) {
  if (!slope) return null;
  const t = Math.atan(slope * STEP / SLOPE_LZ);
  return { c: Math.cos(t), s: Math.sin(t) };
}
function drawVehicle0(c, v) {
  const { mx, my, h } = v.pos;
  const d = vehicleDir(v), f = DIRS[d], sd = [-f.dy, f.dx];   // avanti e di lato
  // tutti i veicoli di strada disegnati a mano (07/12): auto, polizia, carro funebre, furgoni, bus
  if (v.kind === 'car' || v.kind === 'police' || v.kind === 'taxi') {
    const taxi = v.kind === 'taxi';
    const P = CAR_PRO[carModel(v)], K = drawCarPro(c, v, mx, my, h, d, P, taxi ? TAXI_YEL : v.color || '#d94141');
    if (taxi) {   // taxi (taxi.js): berlina gialla con la fascia a scacchi sul fianco e l'insegna sul tetto (chiara = libero, spenta = con i passeggeri)
      const n = 9, a0 = -P.L + 0.02, da = (2 * P.L - 0.04) / n;
      for (let k = 0; k < n; k++) K.sq(a0 + k * da, a0 + (k + 1) * da, K.nearSide * P.W * 1.004, 1.5, 2.15, k % 2 ? '#f4f4f4' : '#1d1f24');
      const ac = (P.cab.t0 + P.cab.t1) / 2 * P.L, hw = P.cab.wt * P.W * 0.5, z = P.cab.z1;
      K.part(ac - 0.02, ac + 0.02, ac - 0.016, ac + 0.016, hw, hw * 0.9, z, z + 0.85, n2 => v.fare ? (K.lit(n2) ? '#8a7420' : '#6f5d18') : (K.lit(n2) ? '#fff6c0' : '#f0dc86'), v.fare ? '#9a8326' : '#fffbe0');
    }
    if (v.kind === 'police') {   // fascia blu sul fianco e sul cofano, sirena sul tetto (city.js)
      K.sq(-P.L + 0.012, P.L - 0.012, K.nearSide * P.W * 1.004, 1.55, 2.1, '#2f55b0');
      drawLightBar(K, (P.cab.t0 + P.cab.t1) / 2 * P.L, P.cab.z1, P.cab.wt * P.W * 0.92, ['red', 'blue'], lightPhase(v));
    }
    return;
  }
  if (v.kind === 'roadwork') { drawRoadTruck(c, v, mx, my, h, d); return; }   // camion della manutenzione (sotto)
  if (v.kind === 'hearse') { drawCarPro(c, v, mx, my, h, d, HEARSE_PRO, '#232328'); return; }
  if (v.kind === 'garbage') { drawGarbagePro(c, v, mx, my, h, d); return; }
  if (v.kind === 'van' && v.farm) { drawFarmTruck(c, v, mx, my, h, d); return; }
  if (v.kind === 'van' || v.kind === 'fire' || v.kind === 'ambulance') { drawVanPro(c, v, mx, my, h, d); return; }
  if (v.kind === 'bus') { drawBusPro(c, v, mx, my, h, d); return; }
  drawVanPro(c, v, mx, my, h, d);   // altri tipi: come un furgone
}

// ---- Veicoli disegnati a mano (07/12, richiesta dell'utente: la prova della berlina approvata, "fallo anche
// per gli altri veicoli"). Solo le facce che si vedono (testata verso lo schermo, fianco vicino, sopra), pezzi a
// tronco di prisma (parabrezza e lunotto inclinati), ruote piccole nel piano del fianco con cerchione a raggi,
// passaruota scuri, paraurti che sporgono appena (larghi come la scocca: più sporgenti sembravano staccati),
// luci sugli spigoli (bianche davanti, rosse dietro) così si capisce il verso anche dal fianco.
function vehKit(c, mx, my, h, d, sc = 1) {   // sc = scala (il trattore della fattoria è un po' più grande)
  // VEH_POSE (drawVehicle): f = muso girato di poco rispetto a d (le facce che si vedono restano quelle di d),
  // slope = livelli a tile lungo la marcia (salite e discese: ogni punto sale con la sua distanza dal centro)
  const PO = VEH_POSE, f = PO && PO.f ? { dx: PO.f[0], dy: PO.f[1] } : DIRS[d], sd = [-f.dy, f.dx], slope = PO ? PO.slope || 0 : 0;
  const front = d === 1 || d === 2, nearSide = (DIRS[d].dx - DIRS[d].dy) > 0 ? 1 : -1;   // come prima: (sd0 + sd1) > 0 con sd di d
  const K = { c, f, sd, front, nearSide, sideN: [sd[0] * nearSide, sd[1] * nearSide], endN: front ? [f.dx, f.dy] : [-f.dx, -f.dy] };
  // in salita il veicolo GIRA tutto insieme (rotazione rigida intorno al centro a terra), non si "taglia":
  // prima ogni punto saliva solo con a e gli spigoli restavano verticali, il bus sembrava deformato (09/12, l'utente)
  const rot = slopeRot(slope);
  const LP = K.LP = rot ? (a, w, z) => {
    const A = a * sc, Z = z * sc, a2 = A * rot.c - Z / SLOPE_LZ * rot.s, z2 = A * SLOPE_LZ * rot.s + Z * rot.c;
    return iso(0, 0, mx + f.dx * a2 + sd[0] * w * sc, my + f.dy * a2 + sd[1] * w * sc, h + z2 / STEP);
  } : (a, w, z) => iso(0, 0, mx + (f.dx * a + sd[0] * w) * sc, my + (f.dy * a + sd[1] * w) * sc, h + z * sc / STEP);
  K.lit = n => n[1] > 0.5;   // (con il muso girato la normale non è più esatta)
  const fill = K.fill = (pts, col, edge) => {
    c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    if (edge !== false && DETAIL) { c.strokeStyle = 'rgba(0,0,0,0.16)'; c.lineWidth = 0.28; c.stroke(); }   // contorno leggero come gli edifici (09/12)
  };
  K.ln = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
  K.sq = (a0, a1, w, z0, z1, col) => fill([LP(a0, w, z0), LP(a1, w, z0), LP(a1, w, z1), LP(a0, w, z1)], col, false);   // sul fianco
  K.eq = (a, w0, w1, z0, z1, col) => fill([LP(a, w0, z0), LP(a, w1, z0), LP(a, w1, z1), LP(a, w0, z1)], col, false);    // sulla testata
  // tronco di prisma: sotto da a0 ad a1 (mezza larghezza wb), sopra da t0 a t1 (wt), da z0 a z1
  K.part = (a0, a1, t0, t1, wb, wt, z0, z1, side, top) => {
    const S = typeof side === 'function' ? side : () => side;
    const ae = front ? a1 : a0, te = front ? t1 : t0, wn = nearSide;
    fill([LP(ae, -wb, z0), LP(ae, wb, z0), LP(te, wt, z1), LP(te, -wt, z1)], S(K.endN));
    fill([LP(a0, wn * wb, z0), LP(a1, wn * wb, z0), LP(t1, wn * wt, z1), LP(t0, wn * wt, z1)], S(K.sideN));
    fill([LP(t0, -wt, z1), LP(t1, -wt, z1), LP(t1, wt, z1), LP(t0, wt, z1)], top);
    if (DETAIL && z1 - z0 >= 0.8) {   // spigoli chiari come in box(): spigolo davanti e bordi in cima
      aline(c, LP(ae, wn * wb, z0), LP(te, wn * wt, z1), '#ffffff', 0.28, 0.22);
      aline(c, LP(te, -wt, z1), LP(te, wt, z1), '#ffffff', 0.26, 0.22);
      aline(c, LP(t0, wn * wt, z1), LP(t1, wn * wt, z1), '#ffffff', 0.18, 0.22);
    }
  };
  K.box = (a0, a1, w, z0, z1, side, top) => K.part(a0, a1, a0, a1, w, w, z0, z1, side, top);
  // prisma non simmetrico (da w0 a w1 di lato): testata verso lo schermo, fianco vicino, sopra
  K.prism = (a0, a1, w0, w1, z0, z1, col, top) => {
    const ae = front ? a1 : a0, wf = nearSide > 0 ? w1 : w0, lc = n => K.lit(n) ? col : shade(col, -0.14);
    fill([LP(ae, w0, z0), LP(ae, w1, z0), LP(ae, w1, z1), LP(ae, w0, z1)], lc(K.endN));
    fill([LP(a0, wf, z0), LP(a1, wf, z0), LP(a1, wf, z1), LP(a0, wf, z1)], lc(K.sideN));
    fill([LP(a0, w0, z1), LP(a1, w0, z1), LP(a1, w1, z1), LP(a0, w1, z1)], top || shade(col, 0.12));
  };
  // veicolo dentro un edificio: posizione e direzione girate con il riquadro (a lungo +u del riquadro se !alongV)

  K.shadow = (L, W) => { if (!DETAIL) return; const sp = []; for (let k = 0; k < 20; k++) { const t = k / 20 * Math.PI * 2; sp.push(LP(Math.cos(t) * (L + 0.03), Math.sin(t) * (W + 0.03), 0)); } fill(sp, 'rgba(0,0,0,0.15)', false); };
  // ruote: gomma, cerchione con 5 raggi, mozzo (le lontane solo la gomma)
  K.wheels = (axles, w, WR, WA, near) => {
    const disc = (a, ww, r, col) => { const pts = []; for (let k = 0; k < 16; k++) { const t = k / 16 * Math.PI * 2; pts.push(LP(a + Math.cos(t) * WA * r, ww, WR + Math.sin(t) * WR * r)); } fill(pts, col, false); };
    const s = Math.sign(w);
    for (const a of axles) {
      disc(a, w, 1, '#2e3036');
      if (!near || !DETAIL) continue;
      disc(a, w + 0.002 * s, 0.62, '#b8bec6');
      const cnt = LP(a, w + 0.003 * s, WR);
      for (let k = 0; k < 5; k++) { const t = k / 5 * Math.PI * 2; K.ln(cnt, LP(a + Math.cos(t) * WA * 0.55, w + 0.003 * s, WR + Math.sin(t) * WR * 0.55), '#7c838b', 0.18); }
      disc(a, w + 0.004 * s, 0.2, '#5b6068');
    }
  };
  K.arches = (axles, w, WR, WA, zb) => {   // passaruota scuri sul fianco vicino
    for (const a of axles) { const pts = []; for (let k = 0; k <= 10; k++) { const t = Math.PI * k / 10; pts.push(LP(a + Math.cos(t) * WA * 1.35, w, WR + Math.sin(t) * WR * 1.25)); } pts.push(LP(a - WA * 1.35, w, zb)); pts.push(LP(a + WA * 1.35, w, zb)); fill(pts, '#454850', false); }
  };
  K.BP = 0.01;
  K.bumper = (isFront, L, W, z0, z1) => { const BP = K.BP, a0 = isFront ? L - 0.02 : -L - BP, a1 = isFront ? L + BP : -L + 0.02;
    K.part(a0, a1, a0, a1, W * 1.005, W * 1.005, z0, z1, n => K.bumpCol ? (K.lit(n) ? K.bumpCol : shade(K.bumpCol, -0.11)) : K.lit(n) ? '#8a9098' : '#737981', K.bumpCol ? shade(K.bumpCol, 0.12) : '#a2a8af'); };   // paraurti: del colore della scocca nelle auto, grigio chiaro negli altri (09/12: quello scuro faceva un contorno nero)
  // punti sulla testata verso lo schermo (E) e sulla faccia del paraurti (EB)
  K.E = (L, w, z) => LP(front ? L + 0.001 : -L - 0.001, w, z);
  K.EB = (L, w, z) => LP(front ? L + K.BP + 0.001 : -L - K.BP - 0.001, w, z);
  return K;
}

// Barra delle luci sul tetto (07/12, prova approvata con tools/dev/siren-proposal.js): di traverso, base scura,
// due calotte di plastica divise da un pezzo cromato; la calotta accesa è chiara con la lampadina e fa un alone.
// cols = [sinistra, destra] tra LB_COLS; phase: 0 sinistra accesa, 1 destra, -1 spente. ac = centro lungo la marcia.
const LB_COLS = {
  red: { on: ['#ff5a4a', '#e03a2e', '#ff8a7a'], off: ['#7a1f1c', '#5e1715', '#922825'], glow: '255,70,60' },
  blue: { on: ['#5a8cff', '#3a66e0', '#8ab0ff'], off: ['#1f2e7a', '#17235e', '#283a92'], glow: '70,120,255' },
  amber: { on: ['#ffb43a', '#f09a1e', '#ffd27a'], off: ['#8a5a14', '#6e470f', '#a06a1c'], glow: '255,170,50' },
};
function lightPhase(v) {   // due lampi rapidi a sinistra, poi due a destra (come le sirene vere); spente quando non c'è fretta
  if (v.calm) return -1;
  animSeen = true;
  if (v.kind === 'garbage' || v.kind === 'roadwork') return Math.floor(animT * 2.5) % 2;   // lampeggiante arancione: alterna piano
  const t = (animT % 0.8) / 0.8;
  if (t < 0.1 || (t > 0.16 && t < 0.26)) return 0;
  if ((t > 0.5 && t < 0.6) || (t > 0.66 && t < 0.76)) return 1;
  return -1;
}
function drawLightBar(K, ac, z, hw, cols, phase) {
  const { c, LP, fill, ln, part, lit } = K, da = 0.022;
  part(ac - da, ac + da, ac - da, ac + da, hw, hw, z, z + 0.2, n => lit(n) ? '#2b2f36' : '#1e2126', '#3a3f47');
  const a0 = ac - da, a1 = ac + da, t0 = ac - da * 0.6, t1 = ac + da * 0.6, zb = z + 0.2, zt = z + 0.75;
  const ae = K.front ? a1 : a0, te = K.front ? t1 : t0;
  const lens = (w0, w1, on, C) => {
    const col = on ? C.on : C.off, side = n => lit(n) ? col[0] : col[1];
    fill([LP(ae, w0, zb), LP(ae, w1, zb), LP(te, w1, zt), LP(te, w0, zt)], side(K.endN));
    const wN = K.nearSide > 0 ? Math.max(w0, w1) : Math.min(w0, w1);
    if (Math.abs(wN) > hw * 0.9) fill([LP(a0, wN, zb), LP(a1, wN, zb), LP(t1, wN * 0.97, zt), LP(t0, wN * 0.97, zt)], side(K.sideN));
    fill([LP(t0, w0, zt), LP(t1, w0, zt), LP(t1, w1, zt), LP(t0, w1, zt)], col[2]);
    if (!DETAIL) return;
    if (on) {
      const q = LP(ae, (w0 + w1) / 2, z + 0.45); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(q[0] - 0.3, q[1] - 0.2, 0.6, 0.4);
      ln(LP(te, w0 + (w1 - w0) * 0.15, zt - 0.08), LP(te, w0 + (w1 - w0) * 0.7, zt - 0.08), 'rgba(255,255,255,0.7)', 0.25);
    } else ln(LP(te, w0 + (w1 - w0) * 0.2, zt - 0.1), LP(te, w0 + (w1 - w0) * 0.6, zt - 0.1), 'rgba(255,255,255,0.35)', 0.2);
  };
  const halves = [[-hw, -0.012, LB_COLS[cols[0]], phase === 0], [0.012, hw, LB_COLS[cols[1]], phase === 1]];
  const order = K.nearSide > 0 ? halves : halves.slice().reverse();
  order.forEach(([w0, w1, C, on], i) => {
    lens(w0, w1, on, C);
    if (i === 0) part(ac - da * 0.8, ac + da * 0.8, ac - da * 0.5, ac + da * 0.5, 0.012, 0.012, z + 0.2, z + 0.7, n => lit(n) ? '#c9ced6' : '#9aa1aa', '#e8eaec');
  });
  if (phase < 0 || !DETAIL) return;
  const g = LP(ac, (phase === 0 ? -1 : 1) * hw * 0.55, z + 0.5), rgb = LB_COLS[cols[phase]].glow;
  const gr = c.createRadialGradient(g[0], g[1], 0, g[0], g[1], 4);
  gr.addColorStop(0, `rgba(${rgb},0.5)`); gr.addColorStop(0.35, `rgba(${rgb},0.16)`); gr.addColorStop(1, `rgba(${rgb},0)`);
  c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.beginPath(); c.arc(g[0], g[1], 4, 0, Math.PI * 2); c.fill(); c.restore();
}

// kit di un veicolo dentro un edificio (agSet già fatto): centro (u, v) del riquadro, muso verso +u (o +v con alongV)
function vehKitAt(u, v, alongV, sc = 1, z = 0) {
  const p = rotUV(u, v, SB_R), n = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
  return vehKit(R_C, SB_X + p[0], SB_Y + p[1], SB_B + z / STEP, DIRS.findIndex(q => q.dx === n[0] && q.dy === n[1]), sc);
}

// Auto: berlina, utilitaria, SUV, pick-up (+ polizia = berlina, carro funebre). Misure in frazioni di L e W.
// ups = parte alta della scocca dal fondo al muso [a0, a1, quota in cima, cofano]; cab = abitacolo di vetro.
const CAR_PRO = [
  { L: 0.2, W: 0.095, WR: 1.0, WA: 0.036, ax: [0.06, 0.058], z0: 1.2, z1: 2.4,
    ups: [[-1, -0.55, 3.0], [-0.55, 0.25, 3.15], [0.25, 1, 2.85, 1]],
    cab: { a0: -0.55, a1: 0.25, t0: -0.42, t1: -0.06, wb: 0.9, wt: 0.76, z0: 3.15, z1: 5.0 },
    doors: [-0.55, -0.15, 0.25], handles: [-0.375, 0.05] },
  { L: 0.165, W: 0.092, WR: 0.95, WA: 0.033, ax: [0.05, 0.05], z0: 1.15, z1: 2.35,              // utilitaria: muso corto, coda dritta, tetto bianco
    ups: [[-1, 0.4, 3.05], [0.4, 1, 2.8, 1]],
    cab: { a0: -0.97, a1: 0.4, t0: -0.9, t1: -0.02, wb: 0.9, wt: 0.78, z0: 3.05, z1: 5.25 }, roof: '#f4f4f2',
    doors: [-0.35, 0.4], handles: [-0.22] },
  { L: 0.205, W: 0.104, WR: 1.3, WA: 0.046, ax: [0.065, 0.065], z0: 1.5, z1: 3.3, clad: 0.5,      // SUV: alto, fascia scura in basso, barre sul tetto
    ups: [[-1, 0.42, 3.95], [0.42, 1, 3.75, 1]],
    cab: { a0: -0.96, a1: 0.42, t0: -0.92, t1: 0.14, wb: 0.92, wt: 0.84, z0: 3.95, z1: 6.2 }, rails: true,
    doors: [-0.55, -0.06, 0.42], handles: [-0.45, 0.04] },
  { L: 0.22, W: 0.1, WR: 1.1, WA: 0.04, ax: [0.065, 0.07], z0: 1.3, z1: 2.6,                    // pick-up: cabina e cassone aperto
    ups: [[-0.12, 0.5, 3.3], [0.5, 1, 3.15, 1]],
    cab: { a0: -0.12, a1: 0.5, t0: -0.1, t1: 0.26, wb: 0.9, wt: 0.8, z0: 3.3, z1: 5.3 }, bed: [-1, -0.12, 3.85],
    doors: [-0.12, 0.5], handles: [0.02] },
];
const HEARSE_PRO = { L: 0.23, W: 0.1, WR: 1.0, WA: 0.036, ax: [0.065, 0.06], z0: 1.2, z1: 2.45,
  ups: [[-1, 0.3, 3.1], [0.3, 1, 2.9, 1]],
  cab: { a0: -0.97, a1: 0.3, t0: -0.95, t1: -0.02, wb: 0.92, wt: 0.86, z0: 3.1, z1: 5.5 }, glass: ['#4a4f58', '#3a3e46'], roof: '#2e2e34',
  doors: [-0.1, 0.3], handles: [0.15] };

function drawCarPro(c, v, mx, my, h, d, P, body) {
  const K = vehKit(c, mx, my, h, d), { LP, fill, ln, part, front, nearSide, lit } = K;
  const L = P.L, W = P.W, z0 = P.z0, z1 = P.z1, axles = [-L + P.ax[0], L - P.ax[1]];
  const paint = n => lit(n) ? body : shade(body, -0.11), roofC = P.roof || shade(body, 0.2);
  K.bumpCol = shade(body, -0.04);
  const glass = n => P.glass ? (lit(n) ? P.glass[0] : P.glass[1]) : lit(n) ? '#a9d8ec' : '#86b6cc';
  K.shadow(L, W);
  K.wheels(axles, -nearSide * (W - 0.012), P.WR, P.WA, false);
  K.bumper(!front, L, W, z0 - 0.05, z0 + 0.55);
  part(-L + 0.01, L - 0.01, -L + 0.01, L - 0.01, W * 0.86, W * 0.86, z0 - 0.6, z0, n => lit(n) ? '#5f646b' : '#53575e', '#53575e');   // sottoscocca
  part(-L, L, -L, L, W, W, z0, z1, paint, roofC);
  if (P.clad) { const wn = nearSide * W * 1.002; K.sq(-L, L, wn, z0, z0 + P.clad, '#33373e'); K.eq(front ? L + 0.001 : -L - 0.001, -W, W, z0, z0 + P.clad, '#2b2f36'); }   // fascia scura del SUV
  K.arches(axles, nearSide * W * 1.003, P.WR, P.WA, z0 - 0.6);
  K.wheels(axles, nearSide * (W + 0.004), P.WR, P.WA, true);
  // parte alta: dal pezzo più lontano; il cassone del pick-up e l'abitacolo in ordine
  const steps = P.ups.map(([f0, f1, zt, hood], i) => () => {
    const a0 = f0 * L, a1 = f1 * L, first = i === 0 && !P.bed, last = i === P.ups.length - 1;
    part(a0, a1, a0 + (first ? 0.008 : 0), a1 - (last ? 0.02 : 0), W, W * (hood ? 0.96 : 0.97), z1, zt, paint, hood ? shade(body, 0.08) : roofC);
  });
  if (!front) steps.reverse();
  const bed = () => {   // cassone: fondo scuro, sponde (lontane prima), sponda dietro
    const a0 = P.bed[0] * L, a1 = P.bed[1] * L, zt = P.bed[2], wf = -nearSide * W, inC = shade(body, -0.35);
    fill([LP(a0, -W, z1), LP(a1, -W, z1), LP(a1, W, z1), LP(a0, W, z1)], '#2f343b');
    K.sq(a0, a1, wf, z1, zt, inC);
    const af = front ? a0 : a1, an = front ? a1 : a0;
    K.eq(af, -W, W, z1, zt, inC);
    if (P.cargo) P.cargo(K, a0, a1, z1, W);   // carico nel cassone (pick-up della fattoria): prima delle sponde vicine
    fill([LP(an, -W, z1), LP(an, W, z1), LP(an, W, zt), LP(an, -W, zt)], paint(K.endN));
    fill([LP(a0, nearSide * W, z1), LP(a1, nearSide * W, z1), LP(a1, nearSide * W, zt), LP(a0, nearSide * W, zt)], paint(K.sideN));
    if (DETAIL) { ln(LP(a0, nearSide * W, zt), LP(a1, nearSide * W, zt), shade(body, 0.25), 0.3); ln(LP(an, -W, zt), LP(an, W, zt), shade(body, 0.25), 0.3); }
  };
  if (P.bed && front) bed();
  steps.forEach(s => s());
  if (DETAIL) {   // linee del cofano
    const hd = P.ups[P.ups.length - 1], tz = hd[2];
    for (const s of [-1, 1]) ln(LP(hd[0] * L + 0.01, s * W * 0.5, tz), LP(L - 0.03, s * W * 0.5, tz), shade(body, -0.15), 0.25);
  }
  if (DETAIL) {   // fianco: filo cromato, porte, maniglie, luci sugli spigoli, freccia
    const wn = nearSide * W * 1.003;
    ln(LP(-L + 0.02, wn, z1 - 0.2), LP(L - 0.02, wn, z1 - 0.2), shade(body, 0.35), 0.3);
    P.doors.forEach((f0, i) => ln(LP(f0 * L, wn, z0 + 0.1), LP(f0 * L, wn, z1 + (i === 1 && P.doors.length > 2 ? 0.7 : 0.55)), shade(body, -0.35), 0.25));
    for (const f0 of P.handles) { const p = LP(f0 * L, wn, z1 + 0.3); c.fillStyle = shade(body, -0.4); c.fillRect(p[0] - 0.5, p[1] - 0.15, 1, 0.3); }
    fill([LP(L - 0.028, wn, z1 - 0.4), LP(L, wn, z1 - 0.4), LP(L, wn, z1 + 0.2), LP(L - 0.028, wn, z1 + 0.15)], '#fff6c8', false);
    fill([LP(-L, wn, z1 - 0.25), LP(-L + 0.03, wn, z1 - 0.25), LP(-L + 0.03, wn, z1 + 0.4), LP(-L, wn, z1 + 0.4)], '#e0322e', false);
    const fm = LP(L - 0.045, wn, z0 + 0.55); c.fillStyle = '#f2a030'; c.fillRect(fm[0] - 0.3, fm[1] - 0.2, 0.6, 0.4);
  }
  K.bumper(front, L, W, z0 - 0.05, z0 + 0.55);
  if (DETAIL) {   // muso o coda verso lo schermo
    const we = W * 0.97, E = (w, z) => K.E(L, w, z), EB = (w, z) => K.EB(L, w, z);
    if (front) {
      fill([E(-we * 0.42, z1 - 0.55), E(we * 0.42, z1 - 0.55), E(we * 0.42, z1 + 0.15), E(-we * 0.42, z1 + 0.15)], '#2b2f36', false);   // mascherina
      for (let k = 1; k < 3; k++) ln(E(-we * 0.4, z1 - 0.55 + k * 0.23), E(we * 0.4, z1 - 0.55 + k * 0.23), '#9aa1a9', 0.2);
      for (const s of [-1, 1]) fill([E(s * we * 0.5, z1 - 0.4), E(s * we * 0.95, z1 - 0.4), E(s * we * 0.95, z1 + 0.25), E(s * we * 0.5, z1 + 0.15)], '#fff6c8', false);   // fari
      fill([EB(-we * 0.22, z0 + 0.02), EB(we * 0.22, z0 + 0.02), EB(we * 0.22, z0 + 0.48), EB(-we * 0.22, z0 + 0.48)], '#f4f4f2', false);   // targa sul paraurti
    } else {
      for (const s of [-1, 1]) fill([E(s * we * 0.5, z1 - 0.3), E(s * we * 0.93, z1 - 0.3), E(s * we * 0.93, z1 + 0.35), E(s * we * 0.5, z1 + 0.35)], '#e0322e', false);   // fanali
      fill([E(-we * 0.25, z1 - 0.55), E(we * 0.25, z1 - 0.55), E(we * 0.25, z1 - 0.05), E(-we * 0.25, z1 - 0.05)], '#f4f4f2', false);   // targa
    }
  }
  // abitacolo: parabrezza e lunotto inclinati, montante, cornice, tetto
  const C = P.cab, ca0 = C.a0 * L, ca1 = C.a1 * L, ct0 = C.t0 * L, ct1 = C.t1 * L, cwb = C.wb * W, cwt = C.wt * W;
  part(ca0, ca1, ct0, ct1, cwb, cwt, C.z0, C.z1, glass, roofC);
  if (DETAIL) {
    const wn = nearSide, S = k => LP(ca0 + (ct0 - ca0) * k, wn * (cwb + (cwt - cwb) * k), C.z0 + (C.z1 - C.z0) * k), S1 = k => LP(ca1 + (ct1 - ca1) * k, wn * (cwb + (cwt - cwb) * k), C.z0 + (C.z1 - C.z0) * k);
    const pil = P.roof && !P.glass ? '#e2e2de' : shade(body, -0.3);
    if (C.a1 - C.a0 > 0.5) { const m0 = (ca0 + ca1) / 2 - 0.01, m1 = (ct0 + ct1) / 2 - 0.01; ln(LP(m0, wn * cwb, C.z0), LP(m1, wn * cwt, C.z1), pil, 0.5); }   // montante centrale
    { const fr = 'rgba(246,248,250,0.85)';   // cornice chiara dei vetri come le finestre degli edifici (09/12)
      ln(LP(ca0, wn * cwb, C.z0 + 0.05), LP(ca1, wn * cwb, C.z0 + 0.05), fr, 0.4);
      ln(LP(ca0, wn * cwb, C.z0), LP(ct0, wn * cwt, C.z1), fr, 0.35); ln(LP(ca1, wn * cwb, C.z0), LP(ct1, wn * cwt, C.z1), fr, 0.35);
      const ae = front ? ca1 : ca0, te = front ? ct1 : ct0;
      ln(LP(ae, -cwb, C.z0 + 0.05), LP(ae, cwb, C.z0 + 0.05), fr, 0.4); ln(LP(ae, -cwb, C.z0), LP(te, -cwt, C.z1), fr, 0.35); }
    ln(S(1), S1(1), P.roof || shade(body, 0.05), 0.45);
    ln(LP(ca0 + 0.03, wn * cwb, C.z0 + 0.5), LP(ct0 + 0.02, wn * cwt, C.z1 - 0.4), 'rgba(255,255,255,0.38)', 0.35);   // riflesso
    const m = LP(ca1 - 0.005, wn * (W + 0.018), C.z0 + 0.25); c.fillStyle = shade(body, -0.2); c.fillRect(m[0] - 0.3, m[1] - 0.25, 0.6, 0.5);   // specchietto
    fill([LP(ct0 + 0.01, -cwt * 0.6, C.z1), LP(ct1 - 0.01, -cwt * 0.6, C.z1), LP(ct1 - 0.01, -cwt * 0.2, C.z1), LP(ct0 + 0.01, -cwt * 0.2, C.z1)], 'rgba(255,255,255,0.22)', false);
    if (P.rails) for (const s of [-1, 1]) { const w = s * cwt * 0.75; ln(LP(ct0 + 0.01, w, C.z1 + 0.45), LP(ct1 - 0.01, w, C.z1 + 0.45), '#2b2f36', 0.5);
      for (const a of [ct0 + 0.012, ct1 - 0.012]) ln(LP(a, w, C.z1), LP(a, w, C.z1 + 0.45), '#2b2f36', 0.4); }
    if (P.glass) {   // carro funebre: tendine e filo dorato
      for (let k = 1; k < 4; k++) { const a = ca0 + (ca1 - ca0) * k / 5; ln(LP(a, wn * cwb, C.z0 + 0.2), LP(a + (ct0 - ca0) * 0.9 * (1 - k / 5), wn * cwt, C.z1 - 0.2), '#8a8f98', 0.3); }
      ln(LP(-L + 0.01, wn * W * 1.003, z1 + 0.25), LP(L * 0.3, wn * W * 1.003, z1 + 0.25), '#c9b26a', 0.45);
    }
  }
  if (P.bed && !front) bed();
  return K;
}

// Pick-up della fattoria (09/12, l'utente: "invece del SUV metti car 3", il SUV resta un'auto normale): verde
// scuro, con il carico nel cassone due casse di legno piene di verdura (colore della coltura), vuoto al ritorno
const FARM_TRUCK = '#3d6b3f';
const FARM_CROP_COL = { wheat: '#e2b93b', carrot: '#e8772e', potato: '#b98a52', corn: '#f2d04a', tomato: '#d9402f', cabbage: '#7cc35a', cotton: '#f4f2ea' };
function drawFarmTruck(c, v, mx, my, h, d) {
  const crop = FARM_CROP_COL[v.good] || '#5aa83c';
  const P = Object.assign({}, CAR_PRO[3], { cargo: v.load > 0 ? (K, a0, a1, z1, W) => {
    const { part, LP, ln, lit } = K, wood = n => lit(n) ? '#b98a52' : '#8f6638', cw = W * 0.78, m0 = (a0 + a1) / 2;
    const crates = [[a0 + 0.006, m0 - 0.003], [m0 + 0.003, a1 - 0.006]];
    if (!K.front) crates.reverse();
    for (const [c0, c1] of crates) {
      part(c0, c1, c0, c1, cw, cw, z1, z1 + 2.2, wood, '#c99a60');
      if (DETAIL) {
        const m = LP((c0 + c1) / 2, 0, z1 + 2.2);
        c.fillStyle = crop; c.beginPath(); c.ellipse(m[0], m[1], 1.5, 0.75, 0, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.ellipse(m[0] - 0.4, m[1] - 0.2, 0.5, 0.25, 0, 0, Math.PI * 2); c.fill();
        ln(LP(c0, K.nearSide * cw, z1 + 1.1), LP(c1, K.nearSide * cw, z1 + 1.1), '#6d4c28', 0.25);
      }
    }
  } : null });
  drawCarPro(c, v, mx, my, h, d, P, FARM_TRUCK);
}

// Camion della manutenzione delle strade (roadcare.js): pick-up arancione con la fascia bianca e rossa, il lampeggiante
// arancione sulla cabina, nel cassone i coni (o il sale quando esce con la lama); v.plow = la lama gialla davanti
function drawRoadTruck(c, v, mx, my, h, d) {
  const K0 = vehKit(c, mx, my, h, d), B = CAR_PRO[3];
  const blade = K => {   // lama dello spazzaneve: più larga del camion, inclinata in avanti in alto
    const L = B.L, W = B.W;
    K.part(L + 0.012, L + 0.03, L + 0.03, L + 0.05, W * 1.28, W * 1.28, 0.25, 3.3, n => K.lit(n) ? '#f2c21f' : '#c99a12', '#ffe066');
    if (DETAIL) { const e = L + (K.front ? 0.052 : 0.01); K.eq(e, -W * 1.28, W * 1.28, 0.25, 0.75, '#3a3f47'); }
  };
  if (v.plow && !K0.front) blade(K0);
  const P = Object.assign({}, B, { cargo: (K, a0, a1, z1, W) => {
    if (v.plow) {   // sale nel cassone
      K.part(a0 + 0.008, a1 - 0.008, a0 + 0.03, a1 - 0.03, W * 0.8, W * 0.45, z1, z1 + 2.0, n => K.lit(n) ? '#f4f6f8' : '#d5dade', '#ffffff');
    } else if (DETAIL) {   // coni impilati e una transenna
      const m = (a0 + a1) / 2;
      for (const [a, s] of K.front ? [[a0 + 0.02, -0.4], [m, 0.35], [a1 - 0.02, -0.3]] : [[a1 - 0.02, -0.3], [m, 0.35], [a0 + 0.02, -0.4]]) {
        const p = K.LP(a, s * W, z1), t = K.LP(a, s * W, z1 + 2.8);
        c.fillStyle = '#f26a1b'; c.beginPath(); c.moveTo(p[0] - 0.75, p[1]); c.lineTo(p[0] + 0.75, p[1]); c.lineTo(t[0] + 0.15, t[1]); c.lineTo(t[0] - 0.15, t[1]); c.closePath(); c.fill();
        c.fillStyle = '#f4f4f0'; c.fillRect(p[0] - 0.42, (p[1] + t[1]) / 2 - 0.25, 0.84, 0.5);
      }
    }
  } });
  const K = drawCarPro(c, v, mx, my, h, d, P, ROADWORK_COL);
  // fascia bianca e rossa sul fianco, lampeggiante arancione sulla cabina
  const n = 8, a0 = -B.L + 0.015, da = (2 * B.L - 0.03) / n;
  for (let k = 0; k < n; k++) K.sq(a0 + k * da, a0 + (k + 1) * da, K.nearSide * B.W * 1.004, 1.45, 2.0, k % 2 ? '#f4f4f0' : '#d8402f');
  drawLightBar(K, (B.cab.t0 + B.cab.t1) / 2 * B.L, B.cab.z1, B.cab.wt * B.W * 0.8, ['amber', 'amber'], lightPhase(v));
  if (v.plow && K.front) blade(K);
}

// furgoni, pompieri, ambulanza, camion della spazzatura: cassone dietro, cabina con il parabrezza inclinato davanti
function drawVanPro(c, v, mx, my, h, d) {
  const K = vehKit(c, mx, my, h, d), { LP, fill, ln, part, front, nearSide, lit } = K;
  const fire = v.kind === 'fire', amb = v.kind === 'ambulance', trash = v.kind === 'garbage';
  const L = 0.24, W = 0.112, WR = 1.15, WA = 0.042, z0 = 1.2, axles = [-L + 0.07, L - 0.07];
  const cabC = fire ? '#d63a2f' : amb ? '#f4f4f4' : trash ? '#f2f2f2' : v.stripe || '#3fa34d';
  const boxC = fire ? '#d63a2f' : trash ? '#4a9a55' : '#f2f2f2';
  const band = fire ? '#f2f2f2' : amb ? '#d94141' : trash ? '#f2c230' : cabC;
  const sideC = col => n => lit(n) ? col : shade(col, -0.11);
  const ztop = trash ? 9.4 : 8.8, ca = 0.28 * L, cargo0 = trash ? -L + 0.06 : -L;
  K.shadow(L, W);
  K.wheels(axles, -nearSide * (W - 0.012), WR, WA, false);
  K.bumper(!front, L, W, z0 - 0.05, z0 + 0.6);
  part(-L + 0.01, L - 0.01, -L + 0.01, L - 0.01, W * 0.86, W * 0.86, z0 - 0.6, z0, n => lit(n) ? '#5f646b' : '#53575e', '#53575e');
  const hopper = () => {   // bocca di carico grigia dietro, più bassa, con l'apertura scura
    part(-L, cargo0, -L + 0.012, cargo0, W * 0.94, W * 0.9, z0, 7.4, n => lit(n) ? '#7a8088' : '#5f646b', '#4a4f56');
    if (DETAIL && !front) K.eq(-L - 0.001, -W * 0.6, W * 0.6, 3.6, 6.4, '#26292e');
  };
  const cargo = () => {
    part(cargo0, ca, cargo0, ca, W, W, z0, ztop, sideC(boxC), shade(boxC, fire || trash ? 0.12 : 0.04));
    const wn = nearSide * W * 1.003;
    K.sq(cargo0 + 0.01, ca - 0.01, wn, 4.5, 6.2, band);   // striscia
    if (!front && !trash) K.eq(-L - 0.001, -W, W, 4.5, 6.2, shade(band, -0.15));
    if (!DETAIL) return;
    if (fire) {   // serrande sul fianco e scala sul tetto
      for (let k = 1; k < 4; k++) { const a = cargo0 + (ca - cargo0) * k / 4; ln(LP(a, wn, z0 + 0.4), LP(a, wn, ztop - 0.4), shade(boxC, -0.35), 0.3); }
    }
    if (amb) {   // croce rossa dipinta sul fianco (e dietro), nel piano della parete
      const ac = (cargo0 + ca) / 2;
      K.sq(ac - 0.024, ac + 0.024, wn, 6.45, 8.55, '#d94141'); K.sq(ac - 0.075, ac + 0.075, wn, 7.08, 7.92, '#d94141');
      if (!front) { const e = -L - 0.002; K.eq(e, -W * 0.16, W * 0.16, 6.6, 8.5, '#d94141'); K.eq(e, -W * 0.5, W * 0.5, 7.2, 7.9, '#d94141'); }
    }
    if (!fire && !amb && !trash) for (let k = 1; k < 3; k++) { const a = cargo0 + (ca - cargo0) * k / 3; ln(LP(a, wn, 6.4), LP(a, wn, ztop - 0.3), 'rgba(0,0,0,0.12)', 0.3); }   // pannelli
    if (trash) ln(LP(cargo0 + 0.01, wn, ztop - 0.6), LP(ca - 0.01, wn, ztop - 0.6), shade(boxC, -0.3), 0.3);
    if (!front && !trash && !amb) {   // porte posteriori: fessura in mezzo, maniglie, fanali in basso
      ln(K.E(L, 0, z0 + 0.3), K.E(L, 0, ztop - 0.3), shade(boxC, -0.4), 0.3);
      for (const s of [-1, 1]) { const p = K.E(L, s * W * 0.12, 4.0); c.fillStyle = '#5b6068'; c.fillRect(p[0] - 0.2, p[1] - 0.4, 0.4, 0.8); }
    }
    if (!front) for (const s of [-1, 1]) K.eq(-L - 0.002, s * W * 0.62, s * W * 0.95, z0 + 0.9, z0 + 2.0, '#e0322e');
    fill([LP(-L, wn, z0 + 0.9), LP(-L + 0.03, wn, z0 + 0.9), LP(-L + 0.03, wn, z0 + 2.0), LP(-L, wn, z0 + 2.0)], '#e0322e', false);
  };
  const cab = () => {
    part(ca, L, ca, L - 0.01, W, W * 0.98, z0, 4.4, sideC(cabC), shade(cabC, 0.08));
    part(ca, 0.8 * L, ca, 0.5 * L, W * 0.97, W * 0.9, 4.4, 7.6, n => lit(n) ? '#a9d8ec' : '#86b6cc', shade(cabC, 0.1));
    if (!DETAIL) return;
    const wn = nearSide * W * 1.003;
    ln(LP(ca + 0.015, wn, z0 + 0.2), LP(ca + 0.015, wn, 4.3), shade(cabC, -0.35), 0.25);   // porta
    ln(LP(L - 0.03, wn, z0 + 0.2), LP(0.8 * L, wn, 4.3), shade(cabC, -0.35), 0.25);
    const hp = LP(ca + 0.03, wn, 3.6); c.fillStyle = shade(cabC, -0.4); c.fillRect(hp[0] - 0.5, hp[1] - 0.15, 1, 0.3);
    const m = LP(0.78 * L, nearSide * (W + 0.02), 4.8); c.fillStyle = '#2b2f36'; c.fillRect(m[0] - 0.35, m[1] - 0.5, 0.7, 1);   // specchio
    ln(LP(ca + 0.02, nearSide * W * 0.97, 4.9), LP(ca + 0.01, nearSide * W * 0.9, 7.2), 'rgba(255,255,255,0.5)', 0.35);
    fill([LP(L - 0.028, wn, 2.4), LP(L, wn, 2.4), LP(L, wn, 3.1), LP(L - 0.028, wn, 3.1)], '#fff6c8', false);
    if (front) {
      const we = W * 0.97, E = (w, z) => K.E(L, w, z), EB = (w, z) => K.EB(L, w, z);
      fill([E(-we * 0.45, 2.2), E(we * 0.45, 2.2), E(we * 0.45, 3.4), E(-we * 0.45, 3.4)], '#2b2f36', false);
      for (let k = 1; k < 4; k++) ln(E(-we * 0.43, 2.2 + k * 0.3), E(we * 0.43, 2.2 + k * 0.3), '#9aa1a9', 0.2);
      for (const s of [-1, 1]) fill([E(s * we * 0.55, 2.4), E(s * we * 0.95, 2.4), E(s * we * 0.95, 3.2), E(s * we * 0.55, 3.2)], '#fff6c8', false);
      fill([EB(-we * 0.22, z0 + 0.04), EB(we * 0.22, z0 + 0.04), EB(we * 0.22, z0 + 0.52), EB(-we * 0.22, z0 + 0.52)], '#f4f4f2', false);
    }
    if (trash) { const q = LP(L * 0.62, 0, 8.3); animSeen = true; c.fillStyle = Math.sin(animT * 8) > 0 ? '#ffa020' : '#b86a10'; c.fillRect(q[0] - 0.7, q[1] - 0.9, 1.4, 1.2); }
  };
  // la barra delle luci sta sulla cabina e si disegna con lei: guardando da dietro il cassone la copre
  const cabBar = () => { cab(); if (fire || amb) drawLightBar(K, 0.4 * L, 7.6, W * 0.9 * 0.9, amb ? ['blue', 'blue'] : ['red', 'red'], lightPhase(v)); };
  const steps = trash ? [hopper, cargo, cabBar] : [cargo, cabBar];
  if (!front) steps.reverse();
  // le ruote vicine dopo la scocca bassa: qui il cassone e la cabina partono da terra, quindi prima i passaruota
  // dentro i loro pezzi sarebbero coperti: si disegnano dopo i pezzi, come i parafanghi
  steps.forEach(s => s());
  K.arches(axles, nearSide * W * 1.004, WR, WA, z0 - 0.6);
  K.wheels(axles, nearSide * (W + 0.005), WR, WA, true);
  K.bumper(front, L, W, z0 - 0.05, z0 + 0.6);
  if (fire && DETAIL) {   // scala sul tetto: lunga fino sopra la cabina, passa sopra la barra delle luci
    const A = (a, w) => LP(a, w, ztop + 0.6);
    for (const a of [-L * 0.8, ca - 0.02]) for (const w of [-W * 0.45, W * 0.45]) ln(LP(a, w, ztop), A(a, w), '#8a9098', 0.5);   // supporti
    for (const w of [-W * 0.45, W * 0.45]) ln(A(-L, w), A(L * 0.9, w), '#c9ced6', 0.9);
    for (let k = 0; k <= 8; k++) { const a = -L + k / 8 * L * 1.9; ln(A(a, -W * 0.45), A(a, W * 0.45), '#aab0b8', 0.5); }
  }
}

// camion della spazzatura come quelli veri (07/12, richiesta dell'utente): cabina avanzata bianca col parabrezza
// grande, cassone compattatore verde con le nervature, sportellone di carico dietro inclinato con la bocca
// scura, i bracci per i cassonetti, la pedana e le luci arancioni; tre assi (due dietro)
function drawGarbagePro(c, v, mx, my, h, d) {
  const K = vehKit(c, mx, my, h, d), { LP, fill, ln, part, front, nearSide, lit } = K;
  const L = 0.27, W = 0.118, WR = 1.25, WA = 0.046, z0 = 1.4, axles = [-L + 0.09, -L + 0.165, L - 0.075];
  const G = '#3f8f4a', CW = '#f2f2f2', wn = nearSide * W * 1.003;
  const sideC = col => n => lit(n) ? col : shade(col, -0.11);
  const cab0 = 0.6 * L, body0 = -L + 0.1, body1 = 0.56 * L;
  K.shadow(L, W);
  K.wheels(axles, -nearSide * (W - 0.012), WR, WA, false);
  K.bumper(!front, L, W, z0 - 0.05, z0 + 0.6);
  part(-L + 0.01, L - 0.01, -L + 0.01, L - 0.01, W * 0.8, W * 0.8, z0 - 0.7, z0 + 0.4, n => lit(n) ? '#3a3f47' : '#2b2f36', '#2b2f36');   // telaio
  const loader = () => {   // sportellone dietro, con il fondo inclinato
    part(-L - 0.02, body0, -L + 0.04, body0, W * 0.98, W * 0.95, 2.0, 9.4, sideC(shade(G, -0.08)), shade(G, 0.05));
    if (!DETAIL) return;
    ln(LP(-L - 0.015, wn, 2.4), LP(-L + 0.035, wn, 9.0), shade(G, -0.35), 0.3);   // cerniera sul fianco
    if (!front) {
      const E = (w, z, k = 0) => LP(-L - 0.021 + 0.06 * k, w, z);
      fill([E(-W * 0.78, 2.5), E(W * 0.78, 2.5), E(W * 0.78, 5.4, 0.1), E(-W * 0.78, 5.4, 0.1)], '#1f2226', false);   // bocca di carico
      fill([E(-W * 0.78, 2.5), E(W * 0.78, 2.5), E(W * 0.78, 3.0), E(-W * 0.78, 3.0)], '#8a9098', false);              // bordo
      for (const s of [-1, 1]) ln(E(s * W * 0.88, 1.8), E(s * W * 0.88, 6.2, 0.13), '#9aa1aa', 0.6);                    // bracci
      for (const s of [-1, 1]) { const p = E(s * W * 0.75, 9.0, 0.97); c.fillStyle = '#ffa020'; c.fillRect(p[0] - 0.5, p[1] - 0.4, 1, 0.8); }   // luci in alto
      for (const s of [-1, 1]) K.eq(-L - 0.022, s * W * 0.82, s * W * 0.97, 2.0, 2.9, '#e0322e');
      ln(E(-W * 0.9, 6.6, 0.18), E(W * 0.9, 6.6, 0.18), '#f2c230', 0.6);   // striscia gialla
    }
  };
  const step = () => part(-L - 0.055, -L - 0.02, -L - 0.055, -L - 0.02, W * 0.85, W * 0.85, 1.4, 1.8, n => lit(n) ? '#8a9098' : '#6b7078', '#a4aab2');   // pedana
  const body = () => {   // cassone compattatore: spigoli in alto smussati
    part(body0, body1, body0 + 0.01, body1 - 0.01, W, W * 0.9, z0 + 0.4, 9.9, sideC(G), shade(G, 0.14));
    if (!DETAIL) return;
    for (let k = 1; k < 6; k++) { const a = body0 + (body1 - body0) * k / 6; ln(LP(a, wn, z0 + 0.6), LP(a, nearSide * W * 0.91, 9.7), shade(G, -0.25), 0.3); }   // nervature
    K.sq(body0 + 0.005, body1 - 0.005, wn, 2.2, 2.7, '#f2c230');   // striscia rifrangente
    K.sq(body0 + 0.005, body1 - 0.005, wn, 2.7, 3.1, '#f4f4f2');
  };
  const cab = () => {   // cabina avanzata: muso piatto, parabrezza grande, porta col finestrino
    part(cab0, L, cab0, L, W, W, z0, 4.6, sideC(CW), CW);
    part(cab0, L, cab0, L - 0.014, W * 0.99, W * 0.95, 4.6, 7.8, sideC(CW), '#e6e6e2');
    if (!DETAIL) return;
    const S = (a, k) => LP(a - 0.014 * k * (a > L - 0.02 ? 1 : 0), nearSide * W * (0.995 - 0.04 * k), 4.6 + 3.2 * k);
    fill([S(cab0 + 0.035, 0.08), S(L - 0.012, 0.08), S(L - 0.012, 0.85), S(cab0 + 0.035, 0.85)], lit(K.sideN) ? '#a9d8ec' : '#86b6cc', false);   // finestrino
    ln(LP(cab0 + 0.03, wn, z0 + 0.2), LP(cab0 + 0.03, wn, 7.6), '#9aa1aa', 0.3);   // porta
    ln(LP(cab0 + 0.012, nearSide * (W + 0.002), 2.4), LP(cab0 + 0.012, nearSide * (W + 0.002), 4.4), '#5b6068', 0.4);   // maniglione
    K.sq(cab0 + 0.004, L - 0.004, wn, 2.0, 2.6, '#3f8f4a');   // fascia verde
    if (front) { const m = LP(L - 0.008, nearSide * (W + 0.02), 6.0); c.fillStyle = '#2b2f36'; c.fillRect(m[0] - 0.25, m[1] - 0.7, 0.5, 1.4); }   // specchio
    fill([LP(L - 0.028, wn, 2.4), LP(L, wn, 2.4), LP(L, wn, 3.1), LP(L - 0.028, wn, 3.1)], '#f2a030', false);
    if (front) {
      const we = W * 0.97, F = (w, k) => LP(L + 0.001 - 0.014 * k, w * (1 - 0.04 * k), 4.6 + 3.2 * k), E = (w, z) => K.E(L, w, z);
      fill([F(-we * 0.9, 0.1), F(we * 0.9, 0.1), F(we * 0.9, 0.9), F(-we * 0.9, 0.9)], '#86b6cc', false);   // parabrezza
      ln(F(-we * 0.6, 0.2), F(-we * 0.2, 0.8), 'rgba(255,255,255,0.5)', 0.4);
      fill([E(-we * 0.5, 2.1), E(we * 0.5, 2.1), E(we * 0.5, 4.1), E(-we * 0.5, 4.1)], '#2b2f36', false);   // griglia
      for (let k = 1; k < 5; k++) ln(E(-we * 0.48, 2.1 + k * 0.4), E(we * 0.48, 2.1 + k * 0.4), '#9aa1a9', 0.2);
      for (const s of [-1, 1]) fill([E(s * we * 0.6, 2.2), E(s * we * 0.95, 2.2), E(s * we * 0.95, 3.0), E(s * we * 0.6, 3.0)], '#fff6c8', false);
      fill([K.EB(L, -we * 0.22, z0 + 0.04), K.EB(L, we * 0.22, z0 + 0.04), K.EB(L, we * 0.22, z0 + 0.52), K.EB(L, -we * 0.22, z0 + 0.52)], '#f4f4f2', false);
    }
  };
  const cabBar = () => { cab(); drawLightBar(K, 0.8 * L, 7.8, W * 0.95 * 0.85, ['amber', 'amber'], lightPhase(v)); };   // lampeggiante con la cabina
  const steps = [step, loader, body, cabBar];
  if (!front) steps.reverse();
  steps.forEach(s => s());
  K.arches(axles, wn, WR, WA, z0 - 0.7);
  K.wheels(axles, nearSide * (W + 0.005), WR, WA, true);
  K.bumper(front, L, W, z0 - 0.05, z0 + 0.6);
}

// bus giallo: lungo, finestrini sul fianco con i montanti, parabrezza grande davanti, condizionatore sul tetto
function drawBusPro(c, v, mx, my, h, d) {
  const K = vehKit(c, mx, my, h, d), { LP, fill, ln, part, front, nearSide, lit } = K;
  const L = 0.37, W = 0.125, WR = 1.2, WA = 0.044, z0 = 1.2, zt = 9.1, axles = [-L + 0.1, L - 0.09];
  const Y = v.livery || '#ffcc33', Y2 = v.livery ? shade(v.livery, -0.14) : '#e0a820';   // livery: pullman della squadra (arena.js)
  K.shadow(L, W);
  K.wheels(axles, -nearSide * (W - 0.012), WR, WA, false);
  K.bumper(!front, L, W, z0 - 0.05, z0 + 0.6);
  part(-L + 0.01, L - 0.01, -L + 0.01, L - 0.01, W * 0.86, W * 0.86, z0 - 0.6, z0, n => lit(n) ? '#5f646b' : '#53575e', '#53575e');
  part(-L, L, -L + 0.004, L - 0.004, W, W * 0.985, z0, zt, n => lit(n) ? Y : Y2, '#f2f2f2');
  const wn = nearSide * W * 1.003;
  K.sq(-L + 0.03, L - 0.15, wn, 5.0, 7.7, '#2b3f55');   // fascia dei finestrini
  if (DETAIL) {
    for (let k = 0; k <= 6; k++) { const a = -L + 0.03 + (L * 2 - 0.18) * k / 6; ln(LP(a, wn, 5.0), LP(a, wn, 7.7), shade(Y, -0.1), 0.45); }
    for (let k = 0; k < 6; k++) { const a = -L + 0.05 + (L * 2 - 0.18) * k / 6; ln(LP(a, wn, 5.4), LP(a + 0.03, wn, 7.3), 'rgba(255,255,255,0.35)', 0.3); }
    // porta davanti larga, a due ante di vetro con il bordo grigio e il gradino
    K.sq(L - 0.135, L - 0.03, wn, z0 + 0.2, 7.9, '#8a9098');
    K.sq(L - 0.128, L - 0.037, wn, z0 + 0.5, 7.6, '#3a5470');
    for (const a of [L - 0.0825]) ln(LP(a, wn, z0 + 0.5), LP(a, wn, 7.6), '#8a9098', 0.45);
    for (const a of [L - 0.11, L - 0.06]) ln(LP(a, wn, 3.0), LP(a + 0.01, wn, 6.8), 'rgba(255,255,255,0.35)', 0.3);
    K.sq(L - 0.135, L - 0.03, wn, z0 - 0.2, z0 + 0.2, '#2b2f36');
    ln(LP(-L + 0.02, wn, 4.3), LP(L - 0.13, wn, 4.3), '#d99a1a', 0.4);   // filetto
    fill([LP(L - 0.028, wn, 2.2), LP(L, wn, 2.2), LP(L, wn, 3.0), LP(L - 0.028, wn, 3.0)], '#fff6c8', false);
    fill([LP(-L, wn, 2.2), LP(-L + 0.03, wn, 2.2), LP(-L + 0.03, wn, 3.2), LP(-L, wn, 3.2)], '#e0322e', false);
  }
  K.arches(axles, nearSide * W * 1.004, WR, WA, z0 - 0.6);
  K.wheels(axles, nearSide * (W + 0.005), WR, WA, true);
  K.bumper(front, L, W, z0 - 0.05, z0 + 0.6);
  const we = W * 0.97, E = (w, z) => K.E(L, w, z);
  if (front) {
    fill([E(-we * 0.9, 4.2), E(we * 0.9, 4.2), E(we * 0.88, 7.9), E(-we * 0.88, 7.9)], '#7fb0c8', false);   // parabrezza
    if (DETAIL) {
      fill([E(-we * 0.8, 8.05), E(we * 0.8, 8.05), E(we * 0.8, 8.8), E(-we * 0.8, 8.8)], '#2b2f36', false);   // indicatore della linea
      ln(E(-we * 0.55, 8.42), E(we * 0.3, 8.42), '#ffb020', 0.4);
      ln(E(0, 4.2), E(0, 7.9), '#2b2f36', 0.3);
      ln(E(-we * 0.7, 4.7), E(-we * 0.3, 7.5), 'rgba(255,255,255,0.45)', 0.35);
      for (const s of [-1, 1]) fill([E(s * we * 0.6, 2.2), E(s * we * 0.95, 2.2), E(s * we * 0.95, 3.0), E(s * we * 0.6, 3.0)], '#fff6c8', false);
      fill([K.EB(L, -we * 0.22, z0 + 0.04), K.EB(L, we * 0.22, z0 + 0.04), K.EB(L, we * 0.22, z0 + 0.52), K.EB(L, -we * 0.22, z0 + 0.52)], '#f4f4f2', false);
    }
  } else {
    fill([E(-we * 0.8, 5.2), E(we * 0.8, 5.2), E(we * 0.8, 7.7), E(-we * 0.8, 7.7)], '#2b3f55', false);   // lunotto
    if (DETAIL) {
      for (const s of [-1, 1]) fill([E(s * we * 0.62, 2.2), E(s * we * 0.95, 2.2), E(s * we * 0.95, 3.4), E(s * we * 0.62, 3.4)], '#e0322e', false);
      fill([E(-we * 0.25, 2.3), E(we * 0.25, 2.3), E(we * 0.25, 3.0), E(-we * 0.25, 3.0)], '#f4f4f2', false);
      for (let k = 0; k < 3; k++) ln(E(-we * 0.5, 4.2 + k * 0.4), E(we * 0.5, 4.2 + k * 0.4), '#b88a18', 0.3);   // griglia del motore
    }
  }
  part(-L * 0.35, L * 0.15, -L * 0.33, L * 0.13, W * 0.55, W * 0.5, zt, zt + 0.9, n => lit(n) ? '#d9dbde' : '#b8bbc0', '#e8eaec');   // condizionatore
}


// ---------- Navi (petrolio dalla piattaforma al porto) ----------
// Viaggiano sui tile d'acqua (4 direzioni) dalla piattaforma alle caselle d'acqua dietro al porto
// (dockTiles); scaricano nel porto (che fa da magazzino marittimo) e tornano indietro.
// Grandezza delle navi (16/12, l'utente: "le navi sono un po' piccole"; prima 1.3, più piccole del porto):
// lunga circa 2,2 tile, poco più del porto. SHIP_HL = mezza lunghezza, SHIP_HW = mezza larghezza (tile).
const SHIP_K = 2.4, SHIP_HL = 0.46 * SHIP_K, SHIP_HW = 0.115 * SHIP_K;
const SHIP_SPEED = 1.1, SHIP_CAPACITY = 70, SHIP_DOCK = 6;   // una nave porta quasi 3 furgoni (richiesta dell'utente: almeno 70)
function isWaterFree(x, y) { return inMap(x, y) && game.map[y][x].type === T.WATER; }
// Rotta delle navi (richiesta dell'utente: la più corta ma lontano dalla costa e senza angoli retti):
// A* su 8 direzioni (in diagonale solo se i due lati sono acqua), con un costo in più vicino alla
// terra; poi shipPoints la raddrizza e la arrotonda in curve.
const SHIP_COAST = [0, 4, 1.5, 0.5];   // costo in più se la terra è a 1, 2, 3 tile
function waterRoute(starts, goals) {
  const N = game.size, goal = new Set(goals.map(([x, y]) => y * N + x));
  const startSet = new Set(starts.map(([x, y]) => y * N + x));
  if (!goal.size || !startSet.size) return null;
  const ok = (x, y) => {
    if (!isWaterFree(x, y)) return false;
    const k = y * N + x, tb = game.map[y][x].building;
    return !tb || goal.has(k) || startSet.has(k);   // altre piattaforme in mezzo: no
  };
  const coastMemo = new Map();
  const coast = k => {   // quanto costa passare qui per la terra vicina
    let c = coastMemo.get(k);
    if (c !== undefined) return c;
    const x = k % N, y = (k - x) / N;
    c = 0;
    for (let r = 1; r <= 3 && !c; r++)
      for (let dy = -r; dy <= r && !c; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = x + dx, ny = y + dy;
        if (inMap(nx, ny) && game.map[ny][nx].type !== T.WATER) { c = SHIP_COAST[r]; break; }
      }
    coastMemo.set(k, c);
    return c;
  };
  const gl = goals.map(([x, y]) => [x, y]);
  const hOf = k => { const x = k % N, y = (k - x) / N; let m = Infinity; for (const [gx, gy] of gl) { const dx = Math.abs(gx - x), dy = Math.abs(gy - y); m = Math.min(m, Math.max(dx, dy) + 0.414 * Math.min(dx, dy)); } return m; };
  const g = new Map(), prev = new Map(), heap = [];
  const push = (k, f) => { heap.push([f, k]); let i = heap.length - 1; while (i > 0) { const pi = (i - 1) >> 1; if (heap[pi][0] <= heap[i][0]) break; [heap[pi], heap[i]] = [heap[i], heap[pi]]; i = pi; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return top; };
  for (const k of startSet) { g.set(k, 0); prev.set(k, -1); push(k, hOf(k)); }
  const STEPS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  while (heap.length) {
    const [f, k] = pop(), gk = g.get(k);
    if (f - hOf(k) > gk + 1e-9) continue;   // voce vecchia
    if (goal.has(k)) {
      const path = [];
      for (let c = k; c !== -1; c = prev.get(c)) path.push([c % N, Math.floor(c / N), 0]);
      return path.reverse();
    }
    const x = k % N, y = (k - x) / N;
    for (const [dx, dy, len] of STEPS) {
      const nx = x + dx, ny = y + dy;
      if (!ok(nx, ny) || (dx && dy && (!ok(x + dx, y) || !ok(x, y + dy)))) continue;
      const nk = ny * N + nx, ng = gk + len * (1 + coast(nk));
      if (g.has(nk) && g.get(nk) <= ng) continue;
      g.set(nk, ng); prev.set(nk, k); push(nk, ng + hOf(nk));
    }
  }
  return null;
}
// Le navi tengono la destra (come le auto): così quella che va e quella che torna non si
// sovrappongono. La rotta a caselle diventa una linea con pochi tratti dritti (dove si vede
// l'acqua libera da un punto all'altro), poi gli angoli si arrotondano in curve (Chaikin) e la
// curva si divide in punti vicini: la nave gira piano, niente angoli retti.
const SHIP_LANE = 0.2;
// margine dalla costa per i tratti dritti: circa un tile e mezzo intorno (dove l'acqua è stretta
// si resta sulla rotta a caselle, che sta già in mezzo)
const SEA_MARGIN = [[0, 0]];
for (let i = 0; i < 12; i++) SEA_MARGIN.push([Math.cos(i * Math.PI / 6) * 1.4, Math.sin(i * Math.PI / 6) * 1.4], [Math.cos(i * Math.PI / 6) * 0.7, Math.sin(i * Math.PI / 6) * 0.7]);
function seaClear(ax, ay, bx, by) {   // il tratto dritto passa solo sull'acqua, con un po' di margine
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) * 4) + 1;
  for (let i = 0; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t;
    for (const [ox, oy] of SEA_MARGIN) {
      const tx = Math.floor(x + ox), ty = Math.floor(y + oy);
      if (!isWaterFree(tx, ty)) return false;
      const b = game.map[ty][tx].building;
      if (b && !(t < 0.15 || t > 0.85)) return false;
    }
  }
  return true;
}
function shipPoints(tiles) {
  if (tiles.length < 2) return tiles.map(([x, y]) => [x + 0.5, y + 0.5, 0, 1, 0]);
  const c = tiles.map(([x, y]) => [x + 0.5, y + 0.5]);
  // 1) tratti dritti più lunghi possibile
  const keep = [c[0]];
  let i = 0;
  while (i < c.length - 1) {
    let j = Math.min(c.length - 1, i + 1);
    for (let k = c.length - 1; k > i + 1; k--) if (seaClear(c[i][0], c[i][1], c[k][0], c[k][1])) { j = k; break; }
    keep.push(c[j]); i = j;
  }
  // 2) angoli arrotondati (se un punto della curva finisse sulla terra si tiene la linea di prima)
  let line = keep;
  for (let it = 0; it < 3 && line.length > 2; it++) {
    const nl = [line[0]];
    for (let k = 0; k < line.length - 1; k++) {
      const [ax, ay] = line[k], [bx, by] = line[k + 1];
      if (k > 0) nl.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25]);
      if (k < line.length - 2) nl.push([ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    nl.push(line[line.length - 1]);
    if (!nl.every(([x, y]) => isWaterFree(Math.floor(x), Math.floor(y)))) break;
    line = nl;
  }
  // 3) punti ogni ~0.4 tile, spostati sulla destra del senso di marcia
  const pts = [];
  for (let k = 0; k < line.length - 1; k++) {
    const [ax, ay] = line[k], [bx, by] = line[k + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 0.4));
    for (let q = 0; q < n; q++) pts.push([ax + (bx - ax) * q / n, ay + (by - ay) * q / n]);
  }
  pts.push(line[line.length - 1]);
  return pts.map(([x, y], q) => {
    const a = pts[Math.max(0, q - 1)], b = pts[Math.min(pts.length - 1, q + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    // vicino alla banchina (primo e ultimo tratto) la corsia si stringe, così la nave attracca al molo
    const lane = SHIP_LANE * Math.min(1, q / 3, (pts.length - 1 - q) / 3);
    return [x - dy * lane, y + dx * lane, 0, 1, 0];
  });
}
// Attracco (16/12, navi più grandi): la nave si ferma di fianco, parallela alla banchina del porto (lato
// dell'acqua) o a un lato della piattaforma (quello verso la rotta), con lo scafo tutto sull'acqua.
// Restituisce { c: centro, along: direzione lungo la banchina } o null se lo scafo non ci sta.
function shipHullClear(cx, cy, ax, ay, hl = SHIP_HL, hw = SHIP_HW) {
  for (let a = -hl; a <= hl + 1e-6; a += 0.2) for (const w of [-hw, 0, hw]) {
    const x = cx + ax * a - ay * w, y = cy + ay * a + ax * w, tx = Math.floor(x), ty = Math.floor(y);
    if (!isWaterFree(tx, ty) || game.map[ty][tx].building) return false;
  }
  return true;
}
function shipBerth(b, toward) {
  const gap = (b.kind === 'ferryTerminal' ? FERRY_HW : SHIP_HW) + 0.12;   // l'ingombro per l'ordine di disegno (SHIP_HW + 0.04) non deve toccare i tile del porto, se no la nave passa sopra l'edificio
  const cands = [];
  if (b.kind === 'ferryTerminal') {   // terminal dei traghetti 3x2 (ferry.js): di fianco alla banchina, al centro
    const o = withRotRect(3, 2, () => rotUV(1.5, -gap, b.rot || 0)), along = rotVec(1, 0, b.rot || 0);
    cands.push({ c: [b.ax + o[0], b.ay + o[1]], along });
    return cands.find(k => shipHullClear(k.c[0], k.c[1], k.along[0], k.along[1], FERRY_HL, FERRY_HW)) || null;
  }
  if (b.kind === 'port') {
    const o = rotUV(1, -gap, b.rot || 0), along = rotVec(1, 0, b.rot || 0);
    cands.push({ c: [b.ax + o[0], b.ay + o[1]], along });
  } else if (BUILDINGS[b.kind].water) {
    const { w, h } = dimsOf(b), mx = b.ax + w / 2, my = b.ay + h / 2;
    for (const [ox, oy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
      const c = [mx + ox * ((ox ? w : h) / 2 + gap), my + oy * ((ox ? w : h) / 2 + gap)];
      const score = toward ? (toward[0] - mx) * ox + (toward[1] - my) * oy : 0;
      cands.push({ c, along: [-oy, ox], score });
    }
    cands.sort((p, q) => q.score - p.score);
  }
  return cands.find(k => shipHullClear(k.c[0], k.c[1], k.along[0], k.along[1])) || null;
}
// tratto morbido (Hermite) da P0 con la direzione T0 a P1 con la direzione T1, punti ogni ~0,35 tile;
// null se passa sulla terra
function shipCurve(P0, T0, P1, T1) {
  const d = Math.hypot(P1[0] - P0[0], P1[1] - P0[1]), k = d * 1.1, n = Math.max(3, Math.ceil(d / 0.35)), out = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, t2 = t * t, t3 = t2 * t, h00 = 2 * t3 - 3 * t2 + 1, h10 = t3 - 2 * t2 + t, h01 = -2 * t3 + 3 * t2, h11 = t3 - t2;
    const x = h00 * P0[0] + h10 * k * T0[0] + h01 * P1[0] + h11 * k * T1[0], y = h00 * P0[1] + h10 * k * T0[1] + h01 * P1[1] + h11 * k * T1[1];
    if (!isWaterFree(Math.floor(x), Math.floor(y))) return null;
    out.push([x, y, 0, 1, 0]);
  }
  return out;
}
// Punti di una nave da A a B (A, B = edificio di partenza/arrivo, o null; start = punto da cui parte se A è null):
// la rotta di sempre in mezzo, e alle due teste la manovra per staccarsi e accostarsi di fianco.
function shipPath(A, B, tiles, start) {
  let pts = shipPoints(tiles);
  if (start) pts = [[start[0], start[1], 0, 1, 0], ...pts.slice(1)];
  const far = 2.6, dir = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  const bA = A && shipBerth(A, pts[Math.min(pts.length - 1, 8)]), bB = B && shipBerth(B, pts[Math.max(0, pts.length - 9)]);
  if (bA) {
    let i = 0; while (i < pts.length - 3 && Math.hypot(pts[i][0] - bA.c[0], pts[i][1] - bA.c[1]) < far) i++;
    const P = pts[i], T1 = dir(P, pts[i + 1] || P);
    let al = bA.along; if (al[0] * (P[0] - bA.c[0]) + al[1] * (P[1] - bA.c[1]) < 0) al = [-al[0], -al[1]];
    const S0 = [bA.c[0] + al[0] * 0.35, bA.c[1] + al[1] * 0.35], cv = shipCurve(S0, al, P, T1);   // un pezzetto dritto lungo la banchina, poi la curva
    if (cv) pts = [[bA.c[0], bA.c[1], 0, 1, 0]].concat(cv, pts.slice(i + 1));
  }
  if (bB) {
    let j = pts.length - 1; while (j > 3 && Math.hypot(pts[j][0] - bB.c[0], pts[j][1] - bB.c[1]) < far) j--;
    const P = pts[j], T0 = dir(pts[j - 1] || P, P);
    let al = bB.along; if (al[0] * (bB.c[0] - P[0]) + al[1] * (bB.c[1] - P[1]) < 0) al = [-al[0], -al[1]];
    const E0 = [bB.c[0] - al[0] * 0.35, bB.c[1] - al[1] * 0.35], cv = shipCurve(P, T0, E0, al);
    if (cv) pts = pts.slice(0, j).concat(cv, [[bB.c[0], bB.c[1], 0, 1, 0]]);
  }
  return pts;
}
function platformTiles(b) { return footprint(b.kind, b.ax, b.ay, b.rot).map(p => [p.x, p.y]); }
// Da dove parte una nave: la piattaforma (è nell'acqua) o le caselle d'acqua dietro al porto
function shipStarts(b) { return BUILDINGS[b.kind].water ? platformTiles(b) : b.kind === 'port' || b.kind === 'ferryTerminal' ? dockTiles(b) : []; }
// La merce va in nave: dalla piattaforma al porto, oppure da un porto a un altro porto
function bySea(from, to) { return BUILDINGS[from.kind].water || (from.kind === 'port' && to.kind === 'port'); }
// Petroliera per petrolio, carbone e carburanti; nave portacontainer per tutto il resto
function shipTypeFor(g) { return ['energy', 'fuel'].includes(GOODS[g].cat) ? 'tanker' : 'cargo'; }

function sendByShip(from, to, g, q) {
  const goals = to.kind === 'port' ? dockTiles(to) : [];
  const route = goals.length && waterRoute(shipStarts(from), goals);
  if (!route) { from.status = TR("Nessuna via d'acqua verso {b}", { b: buildingLabel(to) }); from.retry = 3; return false; }
  // una nave alla volta dallo stesso molo: la prossima parte quando la prima si è allontanata
  // (prima ne partivano due insieme, una sopra l'altra)
  if (vehicles.some(v => v.kind === 'ship' && v.load > 0 && v.from === from.id && v.seg < 4)) { from.retry = 1; return false; }
  q = Math.min(from.store[g] || 0, SHIP_CAPACITY, Math.max(0, roomFor(to, g)));   // la nave porta più di un furgone
  if (q <= 0) return false;
  addTo(from.store, g, -q);
  to.expect = to.expect || {};
  addTo(to.expect, g, q);
  from.status = TR('Nave in viaggio verso {b}', { b: buildingLabel(to) });
  const fid = from.id, tid = to.id, shipType = shipTypeFor(g);
  vanOut(from);
  const back = path => spawnVehicle({ kind: 'ship', shipType, from: fid, load: 0, tiles: path, pts: shipPath(game.buildings.get(tid), game.buildings.get(fid), path), speed: SHIP_SPEED, hold: SHIP_DOCK,   // resta un po' attraccata (scarica) prima di ripartire
    arrive() { const f = game.buildings.get(fid); if (f) { vanHome(f); f.status = ''; } },
    cancel() { const f = game.buildings.get(fid); if (f) vanHome(f); } });
  spawnVehicle({ kind: 'ship', shipType, from: fid, to: tid, good: g, load: q, tiles: route, pts: shipPath(from, to, route), speed: SHIP_SPEED,
    arrive() {
      const t = game.buildings.get(tid), f = game.buildings.get(fid);
      if (t) { addTo(t.expect, g, -q); receive(t, g, Math.min(q, Math.max(0, freeFor(t, g)))); }
      if (!f) return;
      f.status = TR('Nave di ritorno');
      back(route.slice().reverse());
    },
    cancel() {
      const t = game.buildings.get(tid), f = game.buildings.get(fid);
      if (t) addTo(t.expect, g, -q);
      if (f) { vanHome(f); addTo(f.store, g, q); }
    },
  });
  return true;
}

// Una nave il cui porto (o piattaforma) è stato demolito: torna indietro dal punto dove si trova
function redirectShip(v) {
  const p = vehiclePos(v), here = [[Math.floor(p.mx), Math.floor(p.my)]];
  const home = game.buildings.get(v.from);
  const g = v.good, q = v.load, fid = v.from;
  const path = home && waterRoute(here, shipStarts(home));
  vehicles = vehicles.filter(o => o !== v);
  if (!path) { if (home) { vanHome(home); if (q) addTo(home.store, g, q); } return; }
  const pts = shipPath(null, home, path, [p.mx, p.my]);
  spawnVehicle({ kind: 'ship', shipType: v.shipType, from: fid, load: q, good: g, tiles: path, pts, speed: SHIP_SPEED,
    arrive() { const f = game.buildings.get(fid); if (f) { vanHome(f); if (q) addTo(f.store, g, q); f.status = ''; } },
    cancel() { const f = game.buildings.get(fid); if (f) vanHome(f); } });
}

// Nave disegnata come gli edifici: scafo con la fascia rossa sotto la linea di galleggiamento e la
// prua a punta, albero a prua, castello a poppa alto due piani (bianco, azzurro, bianco) e il fumaiolo.
// Petroliera (petrolio, carbone, carburanti): ponte verde con il tubo e i boccaporti.
// Portacontainer (tutte le altre merci): fiancata verde scura e container colorati su due piani.
// Dondola un po' sull'acqua; scia e onde alla prua.
// Direzione di marcia della nave: quella del tratto in corso, mescolata con il prossimo verso la
// fine del tratto (così in curva gira piano)
function shipHeading(v) {
  const P = v.pts, i = Math.min(v.seg, P.length - 2);
  if (i < 0) return { dx: 1, dy: 0 };
  const d1 = [P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]], j = Math.min(i + 1, P.length - 2);
  const d2 = [P[j + 1][0] - P[j][0], P[j + 1][1] - P[j][1]];
  const l1 = Math.hypot(...d1) || 1, l2 = Math.hypot(...d2) || 1, t = Math.min(1, (v.s || 0) / l1) * 0.5;
  let dx = d1[0] / l1 * (1 - t) + d2[0] / l2 * t, dy = d1[1] / l1 * (1 - t) + d2[1] / l2 * t;
  const l = Math.hypot(dx, dy) || 1;
  return { dx: dx / l, dy: dy / l };
}
// Navi rifatte (09/12, l'utente: "ci sono angolazioni dove si vede male"). Ogni pezzo è un solido vero
// (prisma con le facce, normali nel mondo): si disegnano solo le facce girate verso la camera (SHIP_VIEW),
// con la luce secondo la normale, e i pezzi vanno in ordine dal più lontano; così la nave sta bene in
// qualsiasi direzione, anche in diagonale. Scafo con la prua slanciata e il cassero che sale, la fascia
// rossa solo sopra l'acqua (prima la parte sotto l'acqua spuntava come una punta), castello con le file di
// finestre, plancia larga con le alette e i vetri scuri, fumaiolo affusolato con la fascia, scialuppe
// arancioni, albero col radar; portacontainer con le baie di container su tre piani, petroliera con i tubi,
// la passerella e il collettore con la gru.
const SHIP_VIEW = [1 / Math.hypot(1, 1, 0.816), 1 / Math.hypot(1, 1, 0.816), 0.816 / Math.hypot(1, 1, 0.816)];
function drawShip(c, v) {
  const { mx, my } = v.pos;
  const f = shipHeading(v), sd = [-f.dy, f.dx];   // direzione di marcia qualsiasi (anche in curva)
  const bob = DETAIL ? Math.sin(animT * 2.2 + (v.from || 0)) * 0.025 : 0;
  const h = v.pos.h + bob;
  const L = 0.46, W = 0.115, DECK = 3.2, K = v.shipType === 'ferry' ? FERRY_K : SHIP_K;   // K = grandezza della nave (tutto in proporzione); il traghetto è più piccolo (ferry.js)
  const LP = (a, w, z) => iso(0, 0, mx + (f.dx * a + sd[0] * w) * K, my + (f.dy * a + sd[1] * w) * K, h + z * K / STEP);
  const P3 = (a, w, z) => [(f.dx * a + sd[0] * w) * K, (f.dy * a + sd[1] * w) * K, z * K / SLOPE_LZ];   // nel mondo (tile)
  const cargo = v.shipType === 'cargo', ferry = v.shipType === 'ferry';
  const seed = (v.from || 0) * 7 + (v.id || 0);
  if (DETAIL && !(v.hold > 0)) {   // scia dietro e onde ai lati della prua (non con la nave ferma all'attracco)
    const wake = 0.35 + 0.15 * Math.sin(animT * 3);
    c.fillStyle = 'rgba(255,255,255,' + wake.toFixed(2) + ')';
    c.beginPath(); c.moveTo(...LP(-L + 0.02, -W * 0.9, 0)); c.lineTo(...LP(-L - 0.38, -W * 0.25, 0)); c.lineTo(...LP(-L - 0.38, W * 0.25, 0)); c.lineTo(...LP(-L + 0.02, W * 0.9, 0)); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.7)'; c.lineWidth = 0.6;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(...LP(L * 0.95, 0, 0)); c.lineTo(...LP(L * 0.5, s * W * 1.5, 0)); c.stroke(); }
    const ph = animT + (v.from || 0) * 0.37;
    for (let i = 0; i < 3; i++) {   // anelli che si allargano dietro la poppa
      const t = (ph * 0.7 + i / 3) % 1, a0 = -L - 0.12 - t * 0.55, r = 0.05 + t * 0.16;
      c.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - t)).toFixed(2) + ')'; c.lineWidth = 0.7;
      c.beginPath();
      for (let k = 0; k <= 28; k++) { const q = k / 28 * Math.PI * 2, P = LP(a0 + Math.cos(q) * r * 0.7, Math.sin(q) * r * 1.4, 0); k ? c.lineTo(...P) : c.moveTo(...P); }
      c.stroke();
    }
    c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 0.6;   // schiuma che scorre lungo i fianchi
    for (const s2 of [-1, 1]) for (let i = 0; i < 4; i++) {
      const t = (ph * 1.1 + i / 4) % 1, a1 = L * 0.55 - t * (L * 1.5);
      c.beginPath(); c.moveTo(...LP(a1, s2 * W * 1.2, 0)); c.lineTo(...LP(a1 - 0.07, s2 * W * (1.3 + t * 0.4), 0)); c.stroke();
    }
    animSeen = true;
  }
  // ---- facce: normale (Newell) girata verso fuori dal centro del pezzo, visibile se guarda la camera
  const fill = (pts, col, edge) => {
    c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    if (edge && DETAIL) { c.strokeStyle = 'rgba(0,0,0,0.28)'; c.lineWidth = 0.3; c.stroke(); }
  };
  const normal = (pts, cen) => {
    const p = pts.map(q => P3(...q)); let nx = 0, ny = 0, nz = 0, gx = 0, gy = 0, gz = 0;
    for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); gx += a[0]; gy += a[1]; gz += a[2]; }
    const l = Math.hypot(nx, ny, nz) || 1; let n = [nx / l, ny / l, nz / l];
    if (cen) { const C = P3(...cen), o = [gx / p.length - C[0], gy / p.length - C[1], gz / p.length - C[2]]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) n = n.map(x => -x); }
    return n;
  };
  const seen = n => n[0] * SHIP_VIEW[0] + n[1] * SHIP_VIEW[1] + n[2] * SHIP_VIEW[2] > 0.01;
  const lit = (col, n) => shadeC(col, -0.12 + 0.12 * n[1] - 0.16 * n[0] + 0.16 * n[2]);
  const lerp3 = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  const quadAt = q => (s, t) => lerp3(lerp3(q[0], q[1], s), lerp3(q[3], q[2], s), t);   // q = [b0, b1, t1, t0]
  const onFace = (Q, s0, s1, t0, t1, col) => fill([LP(...Q(s0, t0)), LP(...Q(s1, t0)), LP(...Q(s1, t1)), LP(...Q(s0, t1))], col, false);
  // prisma: pianta (a, w) in basso a z0, in alto la stessa scalata (sc) e spostata (da); o.win, o.bands, o.top, o.ribs
  const prism = (base, z0, z1, col, o = {}) => {
    const sc = o.sc || 1, da = o.da || 0, ca = base.reduce((s, p) => s + p[0], 0) / base.length, cw = base.reduce((s, p) => s + p[1], 0) / base.length;
    const top = base.map(([a, w]) => [ca + da + (a - ca) * sc, cw + (w - cw) * sc]);
    const cen = [ca + da / 2, cw, (z0 + z1) / 2];
    return { cen, z0, draw() {
      for (let i = 0; i < base.length; i++) {
        const j = (i + 1) % base.length, q = [[...base[i], z0], [...base[j], z0], [...top[j], z1], [...top[i], z1]];
        const n = normal(q, cen); if (!seen(n)) continue;
        fill(q.map(p => LP(...p)), lit(col, n), true);
        const Q = quadAt(q), len = Math.hypot(base[j][0] - base[i][0], base[j][1] - base[i][1]) * K;
        if (o.bands) for (const [t0, t1, bc] of o.bands) onFace(Q, 0, 1, t0, t1, lit(bc, n));
        if (o.win && DETAIL && len > 0.03) {
          const cnt = Math.max(1, Math.round(len * (o.win.per || 40)));
          for (const [t0, t1] of o.win.rows) for (let k = 0; k < cnt; k++) {
            const s0 = (k + 0.22) / cnt, s1 = (k + 0.78) / cnt;
            onFace(Q, s0, s1, t0, t1, o.win.col || '#2c3b4c');
            if (FINE) onFace(Q, s0, s0 + (s1 - s0) * 0.35, t1 - (t1 - t0) * 0.35, t1, 'rgba(255,255,255,0.35)');
          }
        }
        if (o.band && DETAIL) { const [t0, t1, bc] = o.band; onFace(Q, 0, 1, t0, t1, bc);
          if (FINE) for (let k = 1; k < Math.round(len * 40); k++) { const s = k / Math.round(len * 40); c.strokeStyle = 'rgba(200,220,235,0.5)'; c.lineWidth = 0.25; c.beginPath(); c.moveTo(...LP(...Q(s, t0))); c.lineTo(...LP(...Q(s, t1))); c.stroke(); } }
        if (o.ribs && DETAIL && FINE) { const cnt = Math.max(2, Math.round(len * 60)); c.strokeStyle = shadeC(col, -0.35); c.lineWidth = 0.22;
          for (let k = 1; k < cnt; k++) { c.beginPath(); c.moveTo(...LP(...Q(k / cnt, 0.08))); c.lineTo(...LP(...Q(k / cnt, 0.92))); c.stroke(); } }
      }
      const tq = top.map(([a, w]) => [a, w, z1]), n = normal(tq, cen);
      if (seen(n)) fill(tq.map(p => LP(...p)), o.top || lit(shadeC(col, 0.1), n), true);
      if (o.after) o.after();
    } };
  };
  const rect = (a0, a1, w0, w1) => [[a0, w0], [a1, w0], [a1, w1], [a0, w1]];
  const box = (a0, a1, w0, w1, z0, z1, col, o) => prism(rect(a0, a1, w0, w1), z0, z1, col, o);
  const ring = (a, w, ra, rw, n = 10) => { const r = []; for (let k = 0; k < n; k++) { const t = k / n * Math.PI * 2; r.push([a + Math.cos(t) * ra, w + Math.sin(t) * rw]); } return r; };
  // ---- scafo: sezioni dalla poppa alla prua, larghezza in coperta e al galleggiamento, coperta che sale a prua
  const ST = [-1, -0.9, -0.6, -0.2, 0.2, 0.45, 0.62, 0.76, 0.87, 0.95, 1];
  const wDeck = t => t <= 0.45 ? W * (t < -0.92 ? 0.93 : 1) : W * Math.pow(Math.max(0, 1 - Math.pow((t - 0.45) / 0.55, 2)), 0.62);
  const zDeck = t => DECK + (t > 0.3 ? Math.pow((t - 0.3) / 0.7, 2) * 1.5 : 0);
  const aWl = t => t >= 1 ? L * 0.9 : t <= -1 ? -L + 0.015 : t * L * (t > 0.6 ? 0.94 : 1);   // prua slanciata: al pelo dell'acqua sta indietro
  const sideRing = (fn) => { const R = []; for (const t of ST) R.push(fn(t, 1)); for (const t of ST.slice().reverse()) if (t < 1) R.push(fn(t, -1)); return R; };
  const deckR = sideRing((t, s) => [t * L, s * wDeck(t), zDeck(t)]);
  const wlR = sideRing((t, s) => [aWl(t), s * wDeck(t) * (t < -0.95 ? 0.9 : 0.86), 0]);
  const midR = deckR.map((p, i) => lerp3(wlR[i], p, 0.3));   // fine della fascia rossa
  const hullCol = ferry ? '#f3f5f7' : cargo ? '#2c5a47' : '#22314a', HC = [0, 0, DECK / 2];
  // ombra scura nell'acqua intorno allo scafo
  if (DETAIL) fill(sideRing((t, s) => LP(aWl(t) + (t >= 1 ? 0.03 : 0), s * (wDeck(t) * 0.86 + 0.025), 0)), 'rgba(10,30,50,0.25)', false);
  const hullQuads = [];
  for (let i = 0; i < deckR.length; i++) {
    const j = (i + 1) % deckR.length;
    for (const [lo, hi, col] of [[wlR, midR, ferry ? '#2f5fa8' : '#b8483a'], [midR, deckR, hullCol]]) {
      const q = [lo[i], lo[j], hi[j], hi[i]];
      if (Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) < 1e-4 && Math.hypot(q[2][0] - q[3][0], q[2][1] - q[3][1]) < 1e-4) continue;
      const tri = q.filter((p, k) => k === 0 || Math.hypot(p[0] - q[k - 1][0], p[1] - q[k - 1][1], p[2] - q[k - 1][2]) > 1e-4);
      const n = normal(tri, HC); if (seen(n)) hullQuads.push([tri, lit(col, n)]);
    }
  }
  for (const [q, col] of hullQuads) fill(q.map(p => LP(...p)), col, true);
  // coperta, bordo bianco e linea di galleggiamento
  fill(deckR.map(p => LP(...p)), ferry ? '#c9ccd0' : cargo ? '#7c838b' : '#5c7d55', true);
  if (DETAIL) {
    c.strokeStyle = '#eef0f0'; c.lineWidth = 0.55; c.beginPath(); deckR.forEach((p, i) => i ? c.lineTo(...LP(...p)) : c.moveTo(...LP(...p))); c.closePath(); c.stroke();
    // nome/numero a prua e ancora sui due fianchi (solo il fianco che si vede)
    for (const s of [-1, 1]) {
      const q = [[0.78 * L, s * wDeck(0.78), zDeck(0.78) - 0.5], [0.86 * L, s * wDeck(0.86), zDeck(0.86) - 0.5]], n = normal([[...q[0]], [...q[1]], [q[1][0], q[1][1], 0.5], [q[0][0], q[0][1], 0.5]], HC);
      if (!seen(n)) continue;
      const A = LP(0.84 * L, s * (wDeck(0.84) + 0.002), zDeck(0.84) - 0.9); c.fillStyle = '#d8dadc'; c.beginPath(); c.arc(A[0], A[1], 0.55, 0, Math.PI * 2); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(...A); c.lineTo(...LP(0.84 * L, s * wDeck(0.84), 1.2)); c.stroke();
    }
    // segni di pescaggio a poppa
  }
  const parts = [];
  // ---- coperta: carico
  if (ferry) {
    // traghetto: due ponti passeggeri con le finestre, la plancia davanti, il fumaiolo blu, le scialuppe arancioni
    const FW = W * 0.92, D1 = DECK + 2.5, D2 = D1 + 2.2, D3 = D2 + 1.7;
    const deck1 = box(-0.4, 0.24, -FW, FW, DECK, D1, '#f6f7f8', { win: { rows: [[0.35, 0.78]], per: 52, col: '#2a4a68' }, bands: [[0, 0.18, '#2f78d8']] });
    const deck2 = box(-0.34, 0.15, -FW * 0.88, FW * 0.88, D1, D2, '#f6f7f8', { win: { rows: [[0.3, 0.75]], per: 48, col: '#2a4a68' } });
    const brg = box(0.05, 0.15, -FW * 0.96, FW * 0.96, D2, D3, '#f7f7f4', { band: [0.35, 0.85, '#26333f'] });
    const fun = prism(ring(-0.25, 0, 0.032, 0.028, 10), D2, D2 + 4.2, '#f2f2ef', { sc: 0.9, da: -0.01, bands: [[0.45, 0.75, '#2f78d8'], [0.85, 1, '#26262b']], top: '#141417',
      after() { if (DETAIL) smokePuff(c, ...LP(-0.26, 0, D2 + 4.4), 0.4 + (v.from || 0) * 0.1); } });
    const lbs = [-1, 1].map(s => ({ s, p: box(-0.2, -0.07, s > 0 ? FW * 0.88 + 0.002 : -FW * 0.88 - 0.024, s > 0 ? FW * 0.88 + 0.024 : -FW * 0.88 - 0.002, D1 + 0.4, D1 + 1.3, '#ef8424', { top: '#f6f1e8' }) }));
    const far = sg => !seen(normal([[0, sg, 0], [1, sg, 0], [1, sg, 1], [0, sg, 1]], [0.5, 0, 0.5]));
    parts.push({ cen: [-0.08, 0, DECK], z0: DECK, draw() {
      deck1.draw();
      for (const b of lbs) if (far(b.s)) b.p.draw();
      deck2.draw();
      for (const b of lbs) if (!far(b.s)) b.p.draw();
      for (const p of depthOf(fun) < depthOf(brg) ? [fun, brg] : [brg, fun]) p.draw();
    } });
  } else if (cargo) {
    const CONT = ['#c9453a', '#3c67c8', '#e3b93a', '#3f9a4a', '#dc7535', '#8a5ac9', '#2f9fa8', '#d9d3c4'];
    const bays = 6, b0 = -0.235, b1 = 0.24, bl = (b1 - b0) / bays;
    for (let b = 0; b < bays; b++) {
      const a = b0 + b * bl, tiers = b === 0 || b === bays - 1 ? 2 : 3 - ((b + seed) % 4 === 0 ? 1 : 0);
      const half = Math.min(W * 0.84, wDeck((a + bl / 2) / L) * 0.86);
      parts.push(box(a + 0.004, a + bl - 0.004, -half - 0.004, half + 0.004, DECK, DECK + 0.6, '#5b6168'));   // boccaporto
      for (let col = 0; col < 3; col++) for (let k = 0; k < tiers; k++) {
        const w0 = -half + col * (2 * half / 3), w1 = w0 + 2 * half / 3 - 0.004, cc = CONT[(b * 5 + col * 3 + k * 2 + seed) % CONT.length];
        parts.push(box(a + 0.007, a + bl - 0.007, w0 + 0.002, w1, DECK + 0.6 + k * 2.1, DECK + 0.6 + (k + 1) * 2.1 - 0.1, cc, { ribs: true }));
      }
    }
  } else {
    // petroliera: tubi lungo la coperta e passerella (disegnati subito, sono bassi), boccaporti, collettore con la gru
    if (DETAIL) {
      for (const w of [-0.035, -0.012, 0.012]) { c.strokeStyle = '#b9bec4'; c.lineWidth = 0.75; c.beginPath(); c.moveTo(...LP(-0.25, w, DECK + 0.4)); c.lineTo(...LP(0.3, w, DECK + 0.4)); c.stroke(); }
      c.strokeStyle = '#d6b23a'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(...LP(-0.25, 0.04, DECK + 1.3)); c.lineTo(...LP(0.32, 0.04, DECK + 1.3)); c.stroke();   // passerella
      for (let a = -0.24; a < 0.32; a += 0.07) { c.strokeStyle = '#8a8f96'; c.lineWidth = 0.35; c.beginPath(); c.moveTo(...LP(a, 0.04, DECK)); c.lineTo(...LP(a, 0.04, DECK + 1.3)); c.stroke(); }
    }
    for (const a of [-0.19, -0.1, 0.1, 0.19, 0.27]) parts.push(prism(ring(a, -0.06, 0.018, 0.018, 8), DECK, DECK + 0.9, '#7f9b7c'));   // boccaporti tondi
    parts.push(box(-0.02, 0.03, -W * 0.85, W * 0.85, DECK, DECK + 0.7, '#c6cbd0'));   // collettore di traverso
    parts.push(prism(ring(0.005, 0.07, 0.01, 0.01, 6), DECK, DECK + 4.2, '#e3c24a', { after() { if (!DETAIL) return;   // gru del collettore
      const P = LP(0.005, 0.07, DECK + 4), Q = LP(0.09, 0.02, DECK + 2.4); c.strokeStyle = '#e3c24a'; c.lineWidth = 0.9; c.beginPath(); c.moveTo(...P); c.lineTo(...Q); c.stroke();
      c.strokeStyle = '#333'; c.lineWidth = 0.25; c.beginPath(); c.moveTo(...Q); c.lineTo(...LP(0.09, 0.02, DECK + 1)); c.stroke(); } }));
  }
  // ---- prua: argano e albero di prua con la luce
  parts.push(box(0.33, 0.37, -0.03, 0.03, zDeck(0.75), zDeck(0.75) + 0.7, '#4a4f55'));
  parts.push(prism(ring(0.395, 0, 0.007, 0.007, 6), zDeck(0.86), zDeck(0.86) + 6, '#f0f0ee', { after() { if (!DETAIL) return;
    c.strokeStyle = '#f0f0ee'; c.lineWidth = 0.5; c.beginPath(); c.moveTo(...LP(0.395, -0.025, zDeck(0.86) + 4.6)); c.lineTo(...LP(0.395, 0.025, zDeck(0.86) + 4.6)); c.stroke();
    const p = LP(0.395, 0, zDeck(0.86) + 6.2); c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(p[0], p[1], 0.5, 0, Math.PI * 2); c.fill(); } }));
  // ---- castello di poppa (un gruppo: prima il corpo, poi quello che ci sta sopra; scialuppe dalla parte lontana prima)
  const SA0 = -L + 0.03, SA1 = -L + 0.2, SW = W * 0.8, Z1 = DECK + 4.6, stripe = v.stripe || (cargo ? '#3f6fd9' : '#d94141');
  const body = box(SA0, SA1, -SW, SW, DECK, Z1, '#f2f2ef', { win: { rows: [[0.12, 0.24], [0.44, 0.56], [0.76, 0.88]], per: 46 } });
  const bridge = box(SA1 - 0.08, SA1 + 0.006, -W * 1.12, W * 1.12, Z1, Z1 + 1.9, '#f7f7f4', { band: [0.38, 0.84, '#26333f'] });
  const roof = box(SA1 - 0.085, SA1 + 0.01, -W * 1.14, W * 1.14, Z1 + 1.9, Z1 + 2.2, '#c9ccd0');
  const funnel = prism(ring(SA0 + 0.055, 0, 0.036, 0.03, 10), Z1, Z1 + 5.2, '#f2f2ef', { sc: 0.88, da: -0.012, bands: [[0.42, 0.72, stripe], [0.84, 1, '#26262b']], top: '#141417',
    after() { if (DETAIL) smokePuff(c, ...LP(SA0 + 0.043, 0, Z1 + 5.4), 0.5 + (v.from || 0) * 0.1); } });
  const mast = prism(ring(SA1 - 0.04, 0, 0.006, 0.006, 6), Z1 + 2.2, Z1 + 6, '#e9e9e6', { after() { if (!DETAIL) return;
    const ang = animT * 2.5 + seed, ra = Math.cos(ang) * 0.04, rw = Math.sin(ang) * 0.04;   // radar che gira
    c.strokeStyle = '#2a2d33'; c.lineWidth = 0.7; c.beginPath(); c.moveTo(...LP(SA1 - 0.04 - ra, -rw, Z1 + 5.4)); c.lineTo(...LP(SA1 - 0.04 + ra, rw, Z1 + 5.4)); c.stroke();
    const p = LP(SA1 - 0.04, 0, Z1 + 6.2); c.fillStyle = '#ff5050'; c.beginPath(); c.arc(p[0], p[1], 0.45, 0, Math.PI * 2); c.fill(); } });
  const boats = [-1, 1].map(s => ({ s, p: box(SA0 + 0.045, SA0 + 0.125, s > 0 ? SW + 0.004 : -SW - 0.03, s > 0 ? SW + 0.03 : -SW - 0.004, DECK + 2.6, DECK + 3.5, '#ef8424', { top: '#f6f1e8' }) }));
  const farSide = s => !seen(normal([[0, s, 0], [1, s, 0], [1, s, 1], [0, s, 1]], [0.5, 0, 0.5]));
  const castle = { cen: [(SA0 + SA1) / 2, 0, DECK], z0: DECK, draw() {
    for (const b of boats) if (farSide(b.s)) b.p.draw();
    body.draw();
    for (const b of boats) if (!farSide(b.s)) b.p.draw();
    // sul tetto: fumaiolo dietro la plancia o davanti, secondo da dove si guarda
    const top = [bridge, roof, mast, funnel].map(p => ({ p, d: depthOf(p) }));
    const brd = depthOf(bridge), fnd = depthOf(funnel);
    const order = fnd < brd ? [funnel, bridge, roof, mast] : [bridge, roof, mast, funnel];
    for (const p of order) p.draw();
  } };
  if (!ferry) parts.push(castle);
  // ordine: dal più lontano (u + v del centro), a parità dal basso
  function depthOf(p) { const C = P3(...p.cen); return C[0] + C[1]; }
  parts.sort((p, q) => (depthOf(p) - depthOf(q)) || (p.z0 - q.z0));
  for (const p of parts) p.draw();
}

// Schiarisce (f > 0) o scurisce (f < 0) un colore #rrggbb
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const ch = s => {
    const v = (n >> s) & 255;
    return Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f));
  };
  return '#' + [16, 8, 0].map(s => ch(s).toString(16).padStart(2, '0')).join('');
}

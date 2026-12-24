// ---------- Manutenzione delle strade (0.62.0, 24/12, dalla lista dell'utente dopo il confronto con Cities: Skylines II:
// "deposito della manutenzione, strade che si rovinano, spazzaneve") ----------
// USURA: ogni tile di strada asfaltata (non la principale, non le strade di terra) ha un'usura da 0 a 1 (game.wear.a,
// salvata come `wear`). Cresce piano da sola e di più con il traffico (game.traffic.lvl), solo da ROADCARE.minPop
// abitanti. Da ROADCARE.crack si vedono le crepe, da ROADCARE.hole le buche: lì le auto vanno fino al ROADCARE.slow più
// piano (wearSpeed in routePoints) e le case accanto perdono un po' di felicità (roadsBad). Effetti leggeri apposta.
// DEPOSITO (`roadDepot`, 2x2): nella sua zona (ROADCARE.radius) le strade si consumano la metà e i suoi camion arancioni
// (veicoli veri kind 'roadwork', al massimo ROADCARE.trucks fuori insieme) vanno dal tile più rovinato, si fermano
// ROADCARE.fix secondi (coni e lampeggiante) e rimettono a nuovo le strade entro ROADCARE.fixR tile; poi tornano.
// NEVE: quando nevica (weather.js) le strade fuori dalla zona di un deposito si coprono di neve (solo disegno, la
// principale no) e le auto vanno piano come sempre (WX_DRIVE); nella zona i camion escono con la lama (v.plow), le strade
// restano pulite e non si rallenta (roadPlowed in moveVehicle).
// Si spegne nelle Opzioni ("Strade che si rovinano") e nelle prove con window.__noRoadWear.
const ROADCARE = { minPop: 150, every: 5, base: 1 / 5600, traffic: 1 / 1100, zone: 0.5, crack: 0.4, hole: 0.75, slow: 0.25,
  radius: 22, trucks: 2, send: 6, fix: 5, fixR: 3, fixFrom: 0.3, upkeep: 12, bill: 20, happy: -3, snowOn: 0.45, snowOff: 0.25, plowMin: 7 };
const ROADWORK_COL = '#f28c1e';
function roadWearOn() { return !window.__noRoadWear && (typeof settings === 'undefined' || settings.roadWear !== false); }
function wearState() {
  let W = game.wear;
  if (!W || W.map !== game.map) {
    const n = game.size * game.size;
    W = game.wear = { map: game.map, a: new Float32Array(n), cover: new Uint8Array(n), ckey: null, t: 0, acc: 0, send: 0, snow: false, ver: 0, claims: new Map(), fixed: 0 };
  }
  return W;
}
function wearLv(v) { return v >= ROADCARE.hole ? 2 : v >= ROADCARE.crack ? 1 : 0; }
function wearable(t) { return !!t.path && !t.main && t.path !== 'dirt' && netOf(t.path) === 'road'; }
function wearLevel(x, y) { const W = game.wear; return W && W.map === game.map ? wearLv(W.a[y * game.size + x]) : 0; }
// quanto vanno piano le auto su questo tile (1 = normale): dalle crepe in su, fino a ROADCARE.slow in meno con le buche
function wearSpeed(x, y) {
  const W = game.wear;
  if (!W || W.map !== game.map) return 1;
  const v = W.a[y * game.size + x];
  return v <= ROADCARE.crack ? 1 : 1 - ROADCARE.slow * Math.min(1, (v - ROADCARE.crack) / (1 - ROADCARE.crack));
}
function roadPlowed(mx, my) { const W = game.wear; return !!W && W.map === game.map && W.cover[Math.floor(my) * game.size + Math.floor(mx)] === 1; }
function roadSnowAt(x, y, t) { const W = game.wear; return !!W && W.snow && W.map === game.map && !t.main && !W.cover[y * game.size + x]; }
function roadDepotWorks(d) { return d.kind === 'roadDepot' && !d.build && !d.fire && !d.dmg && staffOf(d) > 0; }
function roadDepots() { const L = []; for (const b of game.buildings.values()) if (roadDepotWorks(b)) L.push(b); return L; }
function roadTrucksOut(d) { let n = 0; for (const v of vehicles) if (v.kind === 'roadwork' && v.from === d.id) n++; return n; }
function roadZoneBox(d) { const R = ROADCARE.radius, D = dimsOf(d), N = game.size; return [Math.max(0, d.ax - R), Math.max(0, d.ay - R), Math.min(N - 1, d.ax + D.w - 1 + R), Math.min(N - 1, d.ay + D.h - 1 + R)]; }
// i tile nella zona di un deposito che lavora (rifatto solo quando cambiano i depositi)
function roadCoverBuild(W) {
  const deps = roadDepots(); let key = '';
  for (const d of deps) key += d.id + ':' + d.ax + ':' + d.ay + ':' + (d.rot || 0) + ';';
  if (key === W.ckey) return;
  W.ckey = key; W.cover.fill(0); W.ver++;
  const N = game.size;
  for (const d of deps) { const [x0, y0, x1, y1] = roadZoneBox(d); for (let y = y0; y <= y1; y++) W.cover.fill(1, y * N + x0, y * N + x1 + 1); }
}
function roadCareTick(dt) {
  if (!roadWearOn()) { const W0 = game.wear; if (W0 && W0.map === game.map && (W0.snow || W0.ckey)) { W0.snow = false; W0.cover.fill(0); W0.ckey = null; W0.ver++; } return; }
  const W = wearState();
  W.acc += dt;
  if (W.acc >= ROADCARE.bill) {   // manutenzione dei depositi che lavorano
    const cost = Math.round(roadDepots().length * ROADCARE.upkeep * W.acc / 60);
    W.acc = 0;
    if (cost > 0) { game.money -= cost; noteMoney('roadcare', -cost); }
  }
  if ((W.send += dt) >= ROADCARE.send) { W.send = 0; roadCareDispatch(W); }
  if ((W.t += dt) < ROADCARE.every || !heavyTurn()) return;
  const step = W.t; W.t = 0;
  roadCoverBuild(W);
  const sk = typeof snowK === 'function' ? snowK() : 0, sn = W.snow ? sk > ROADCARE.snowOff : sk > ROADCARE.snowOn;
  if (sn !== W.snow) { W.snow = sn; W.ver++; requestDraw(); }
  if (game.population < ROADCARE.minPop) return;
  const N = game.size, lvl = game.traffic && game.traffic.lvl, a = W.a;
  let holes = false;
  for (const k of game.pathKeys) {
    const v0 = a[k];
    if (v0 >= 1) continue;
    const x = k % N;
    if (!wearable(game.map[(k - x) / N][x])) continue;
    const v1 = Math.min(1, v0 + (ROADCARE.base + ROADCARE.traffic * Math.min(1.5, (lvl && lvl[k]) || 0)) * (W.cover[k] ? ROADCARE.zone : 1) * step);
    a[k] = v1;
    if (wearLv(v1) !== wearLv(v0)) { W.ver++; if (wearLv(v1) === 2) holes = true; }
  }
  if (holes && !W.tip && !roadDepots().length) {
    W.tip = true;
    toast(TR('Le strade più vecchie hanno le buche: le auto ci vanno piano. Un Deposito della manutenzione (Strade) le ripara.'), 7000);
  }
}
// strada tolta: quel tile torna nuovo
function roadWearReset(x, y) { const W = game.wear; if (W && W.map === game.map) { const k = y * game.size + x; if (W.a[k]) { W.a[k] = 0; W.ver++; } } }
// le strade entro ROADCARE.fixR tile tornano nuove
function roadRepair(x, y, depotId) {
  const W = wearState(), N = game.size, R = ROADCARE.fixR; let n = 0;
  for (let j = Math.max(0, y - R); j <= Math.min(N - 1, y + R); j++) for (let i = Math.max(0, x - R); i <= Math.min(N - 1, x + R); i++) {
    const k = j * N + i;
    if (W.a[k] > 0) { if (wearLv(W.a[k])) n++; W.a[k] = 0; }
  }
  W.ver++; W.fixed += n; W.claims.delete(y * N + x);
  const d = game.buildings.get(depotId);
  if (d) { d.fixed = (d.fixed || 0) + n; d.jobsDone = (d.jobsDone || 0) + 1; }
  requestDraw();
}
function roadTruck(depotId, tiles, extra) {
  spawnVehicle(Object.assign({ kind: 'roadwork', from: depotId, tiles, pts: routePoints(tiles, false), speed: CAR_SPEED * 0.9, arrive() {}, cancel() {} }, extra));
}
function roadTruckHome(depotId, from, extra) {
  const d = game.buildings.get(depotId), back = d ? findRoute(from, accessTiles(d)) : null;
  if (back) roadTruck(depotId, back, extra);
  return !!back;
}
function roadCareDispatch(W) {
  const deps = roadDepots();
  if (!deps.length) return;
  const N = game.size, now = game.simT || 0;
  for (const [k, t] of W.claims) if (t < now) W.claims.delete(k);
  for (const d of deps) {
    if (roadTrucksOut(d) >= ROADCARE.trucks) continue;
    const acc = accessTiles(d);
    if (!acc.length) continue;
    const [x0, y0, x1, y1] = roadZoneBox(d), did = d.id;
    if (W.snow) {   // spazzaneve: fino a una strada lontana della zona e ritorno, con la lama
      if (!d._zr || d._zr.v !== (game.pathVer || 0) || d._zr.m !== game.map) {   // le strade della zona abbastanza lontane (rifatte quando cambiano le strade)
        const list = [];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const t = game.map[y][x]; if (t.path && netOf(t.path) === 'road' && !t.bridge && Math.abs(x - d.ax) + Math.abs(y - d.ay) >= ROADCARE.plowMin) list.push(y * N + x); }
        d._zr = { v: game.pathVer || 0, m: game.map, list };
      }
      const list = d._zr.list;
      let go = null;
      for (let tr = 0; tr < 4 && !go && list.length; tr++) { const k = list[Math.floor(Math.random() * list.length)], x = k % N; go = findRoute(acc, [[x, (k - x) / N, 0]]); }
      if (go) { d.plows = (d.plows || 0) + 1; roadTruck(did, go, { plow: true, speed: CAR_SPEED * 0.8, arrive() { roadTruckHome(did, go.slice(-1), { plow: true, speed: CAR_SPEED * 0.8 }); } }); }
      continue;
    }
    // il tile più rovinato della zona che nessun camion sta già sistemando
    const cand = [];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const k = y * N + x, v = W.a[k];
      if (v >= ROADCARE.fixFrom && wearable(game.map[y][x])) cand.push([v, x, y, k]);
    }
    cand.sort((p, q) => q[0] - p[0]);
    let tries = 0;
    for (const [, x, y, k] of cand) {
      let taken = false;
      for (const ck of W.claims.keys()) { const cx = ck % N, cy = (ck - cx) / N; if (Math.abs(cx - x) <= ROADCARE.fixR * 2 && Math.abs(cy - y) <= ROADCARE.fixR * 2) { taken = true; break; } }
      if (taken) continue;
      if (++tries > 3) break;
      const go = findRoute(acc, [[x, y, 0]]);
      W.claims.set(k, now + (go ? 240 : 90));   // senza strada fin lì: per un po' non ci si riprova
      if (!go) continue;
      roadTruck(did, go, { arrive() {
        if (!roadTruckHome(did, go.slice(-1), { hold: ROADCARE.fix, work: true, onHold() { roadRepair(x, y, did); } })) roadRepair(x, y, did);
      }, cancel() { W.claims.delete(k); } });
      break;
    }
  }
}
// le strade accanto alla casa hanno le buche? (ricordato finché l'usura non cambia livello)
function roadsBad(h) {
  const W = game.wear;
  if (!W || W.map !== game.map || !roadWearOn()) return false;
  if (h._rwv === W.ver && h._rwm === game.map) return h._rwb;
  const D = dimsOf(h), N = game.size; let bad = false;
  for (let y = Math.max(0, h.ay - 1); y <= Math.min(N - 1, h.ay + D.h) && !bad; y++)
    for (let x = Math.max(0, h.ax - 1); x <= Math.min(N - 1, h.ax + D.w); x++) if (W.a[y * N + x] >= ROADCARE.hole && wearable(game.map[y][x])) { bad = true; break; }
  h._rwv = W.ver; h._rwm = game.map; h._rwb = bad;
  return bad;
}
function wearSave() {
  const W = game.wear;
  if (!W || W.map !== game.map) return undefined;
  const out = [];
  for (const k of game.pathKeys) { const v = Math.round(W.a[k] * 100); if (v >= 3) out.push(k, v); }
  return out.length || W.tip ? { a: out, tip: W.tip ? 1 : undefined } : undefined;
}
function wearLoad(d) {
  game.wear = null;
  if (!d || !d.a) return;
  const W = wearState(), n = W.a.length;
  W.tip = !!d.tip;
  for (let i = 0; i + 1 < d.a.length; i += 2) if (d.a[i] >= 0 && d.a[i] < n) W.a[d.a[i]] = d.a[i + 1] / 100;
}
// quante strade ha nella zona e quante sono rovinate (per il pannello, ricordato qualche secondo)
function roadZoneStats(d) {
  const now = performance.now();
  if (d._rz && now - d._rz.t < 3000) return d._rz;
  const W = wearState(), N = game.size, [x0, y0, x1, y1] = roadZoneBox(d); let n = 0, cr = 0, ho = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (wearable(game.map[y][x])) { n++; const l = wearLv(W.a[y * N + x]); if (l === 2) ho++; else if (l === 1) cr++; }
  return d._rz = { t: now, n, cr, ho };
}
function roadCareSection(box, b) {
  if (b.kind !== 'roadDepot') return;
  box.appendChild(el('div', 'plabel', TR('Manutenzione delle strade')));
  if (!roadWearOn()) { box.appendChild(el('div', 'pnote', TR('Le strade che si rovinano sono spente nelle Opzioni: il deposito non ha niente da fare.'))); return; }
  box.appendChild(liveText('div', 'prow', () => { const s = roadZoneStats(b); return TR('Strade nella zona: {n} · con le crepe {c} · con le buche {h}', { n: s.n, c: s.cr, h: s.ho }); }));
  box.appendChild(liveText('div', 'prow', () => TR('Camion in giro: {a}/{b}', { a: roadTrucksOut(b), b: ROADCARE.trucks })));
  box.appendChild(liveText('div', 'prow', () => TR('Interventi fatti: {n} · tratti rimessi a nuovo {t} · uscite con la lama {p}', { n: b.jobsDone || 0, t: b.fixed || 0, p: b.plows || 0 })));
  box.appendChild(el('div', 'pnote', TR('Nella zona le strade si consumano la metà, i camion riparano le più rovinate e quando nevica gli spazzaneve le tengono pulite (le auto non rallentano). Manutenzione {m} al minuto.', { m: money(ROADCARE.upkeep) })));
}

// ---- disegno sul tile di strada: crepe, buche, toppe, neve (da drawTile, dopo la strada; solo da vicino) ----
function roadTileSig(x, y, t) {
  const W = game.wear;
  if (!W || W.map !== game.map) return '';
  const k = y * game.size + x, l = wearLv(W.a[k]);
  return (l && wearable(t) ? 'W' + l : '') + (W.snow && !t.main && !W.cover[k] ? 'N' : '');
}
function roadTileFx(c, P, x, y, t) {
  const W = game.wear;
  if (!W || W.map !== game.map) return;
  const k = y * game.size + x, l = wearLv(W.a[k]);
  if (l && wearable(t)) drawRoadWear(c, P, x, y, l);
  if (W.snow && !t.main && !W.cover[k]) drawRoadSnow(c, P, x, y);
}
function drawRoadWear(c, P, x, y, lv) {
  const H = k => hash(x, y, 300 + k), cl = v => Math.max(0.22, Math.min(0.78, v));
  // toppa d'asfalto più scura (un vecchio rattoppo)
  { const u = 0.3 + H(40) * 0.3, v = 0.3 + H(41) * 0.3, w = 0.1 + H(42) * 0.06;
    c.fillStyle = 'rgba(40,40,46,0.24)'; c.beginPath(); [[u, v], [u + w, v], [u + w, v + w * 0.8], [u, v + w * 0.8]].forEach((q, i) => { const p = P(q[0], q[1]); if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.closePath(); c.fill(); }
  // crepe: spezzate scure che si diramano
  c.lineWidth = lv === 2 ? 0.26 : 0.2; c.lineJoin = 'round'; c.strokeStyle = lv === 2 ? 'rgba(26,26,32,0.62)' : 'rgba(30,30,36,0.5)';
  const n = lv === 2 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    let u = 0.26 + H(i * 9) * 0.48, v = 0.26 + H(i * 9 + 1) * 0.48, ang = H(i * 9 + 2) * Math.PI * 2;
    c.beginPath(); let p = P(u, v); c.moveTo(p[0], p[1]);
    for (let s = 0; s < 4; s++) {
      ang += (H(i * 9 + 3 + s) - 0.5) * 1.3; u = cl(u + Math.cos(ang) * 0.085); v = cl(v + Math.sin(ang) * 0.085); p = P(u, v); c.lineTo(p[0], p[1]);
      if (s === 1 && H(i * 9 + 8) < 0.4) { const q = P(cl(u + Math.cos(ang + 1.2) * 0.07), cl(v + Math.sin(ang + 1.2) * 0.07)); c.lineTo(q[0], q[1]); c.moveTo(p[0], p[1]); }
    }
    c.stroke();
  }
  c.lineJoin = 'miter';
  if (lv < 2) return;
  // buche: fondo scuro, bordo sbriciolato chiaro dalla parte lontana, sassolini
  for (let i = 0; i < 2; i++) {
    const u = 0.27 + H(60 + i * 5) * 0.46, v = 0.27 + H(61 + i * 5) * 0.46, r = 0.034 + H(62 + i * 5) * 0.03, pts = [];
    for (let q = 0; q < 10; q++) { const a = q / 10 * Math.PI * 2, rr = r * (0.8 + H(63 + i * 5 + q) * 0.4); pts.push(P(u + Math.cos(a) * rr, v + Math.sin(a) * rr)); }
    c.fillStyle = '#34343b'; c.beginPath(); pts.forEach((p, q) => q ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(150,150,158,0.7)'; c.lineWidth = 0.25; c.beginPath();
    const cyp = P(u, v)[1]; let on = false;
    pts.concat([pts[0]]).forEach(p => { if (p[1] <= cyp + 0.05) { if (on) c.lineTo(p[0], p[1]); else { c.moveTo(p[0], p[1]); on = true; } } else on = false; });
    c.stroke();
    const g = P(u + r * 1.5, v + r * 0.4); c.fillStyle = '#8d8d94'; c.fillRect(g[0], g[1], 0.5, 0.4);
  }
}
function drawRoadSnow(c, P, x, y) {
  const H = k => hash(x, y, 500 + k);
  c.fillStyle = 'rgba(244,247,250,0.82)';
  for (let i = 0; i < 11; i++) {
    const u = 0.14 + H(i * 3) * 0.72, v = 0.14 + H(i * 3 + 1) * 0.72, r = 0.035 + H(i * 3 + 2) * 0.06, p = P(u, v), q = P(u + r, v), s = P(u, v + r);
    c.beginPath(); c.ellipse(p[0], p[1], Math.abs(q[0] - p[0]) + Math.abs(s[0] - p[0]), (Math.abs(q[1] - p[1]) + Math.abs(s[1] - p[1])) * 0.8, 0, 0, Math.PI * 2); c.fill();
  }
}
// coni e cartello intorno al camion fermo che ripara (da drawVehicle, dopo il camion)
function drawRoadWorks(c, v) {
  if (!DETAIL || !v.pos) return;
  const d = vehicleDir(v), F = DIRS[d], S = [-F.dy, F.dx], { mx, my, h } = v.pos;
  const cone = (a, s) => {
    const p = iso(0, 0, mx + F.dx * a + S[0] * s, my + F.dy * a + S[1] * s, h);
    c.fillStyle = '#2b2b30'; c.fillRect(p[0] - 1, p[1] - 0.3, 2, 0.6);
    c.fillStyle = '#f26a1b'; c.beginPath(); c.moveTo(p[0] - 0.8, p[1] - 0.2); c.lineTo(p[0] + 0.8, p[1] - 0.2); c.lineTo(p[0] + 0.15, p[1] - 3); c.lineTo(p[0] - 0.15, p[1] - 3); c.closePath(); c.fill();
    c.fillStyle = '#f4f4f0'; c.fillRect(p[0] - 0.45, p[1] - 1.7, 0.9, 0.5);
  };
  // dal più lontano al più vicino sullo schermo
  const spots = [[-0.34, -0.1], [-0.34, 0.1], [-0.26, -0.14], [0.3, -0.14], [0.34, 0.08]].map(q => [q, (mx + F.dx * q[0] + S[0] * q[1]) + (my + F.dy * q[0] + S[1] * q[1])]).sort((p, q) => p[1] - q[1]);
  for (const [q] of spots) cone(q[0], q[1]);
}

// ---------- Disegno: deposito 2x2 ----------
// Dietro la rimessa grigia con la fascia arancione a strisce, due portoni (uno aperto con il muso di un camion) e
// l'ufficio; sul tetto il lampeggiante arancione e il cartello dei lavori. Di lato tre box di cemento con i mucchi di
// sale, ghiaia e asfalto; davanti il piazzale con il camion con la lama, il rullo compressore giallo, la cisterna del
// catrame, coni e transenne, e il cartello triangolare dei lavori accanto all'uscita.
function rcHazard(a, b, z0, z1, face) {
  return { face, a, b, z0, z1, color: ROADWORK_COL, paint(c2, P, q) {
    sbFill(c2, q, ROADWORK_COL);
    if (!DETAIL) return;
    const n = Math.max(4, Math.round((b - a) * 11));
    for (let k = 0; k < n; k++) { const f0 = k / n, f1 = (k + 0.5) / n; sbFill(c2, [P(f0, 0), P(f1, 0), P(Math.min(1, f1 + 0.5 / n), 1), P(Math.min(1, f0 + 0.5 / n), 1)], '#f6f4ee'); }
  } };
}
function rcTruckPart(u, v, alongV, plow) {
  const w = 0.09, len = 0.2;
  return { box: alongV ? [u - w, v - len, u + w, v + len] : [u - len, v - w, u + len, v + w], h: 8, draw(b) {
    const mx = SB_X + (b[0] + b[2]) / 2, my = SB_Y + (b[1] + b[3]) / 2, d = rotVec(alongV ? 0 : 1, alongV ? 1 : 0, SB_R);
    drawVehicle(R_C, { kind: 'roadwork', plow, calm: true, pos: { mx, my, h: SB_B }, pts: [[mx, my], [mx + d[0], my + d[1]]], seg: 0 });
  } };
}
// rullo compressore: due rulli d'acciaio, cofano giallo, tettuccio
function rcRoller(u, v) {
  const Y = hflat('#f2c21f', '#c99a12', '#ffe066');
  const ST = hflat('#aeb4bb', '#7d848c', '#c6cbd0');
  return { group: [
    { box: [u - 0.16, v - 0.062, u - 0.05, v + 0.062], h: 4.4, col: ST },   // rullo dietro
    { box: [u + 0.05, v - 0.062, u + 0.16, v + 0.062], h: 4.4, col: ST },   // rullo davanti
    { box: [u - 0.07, v - 0.045, u + 0.07, v + 0.045], z: 2.6, h: 3.0, col: Y },   // cofano e sedile
    { box: [u - 0.065, v - 0.04, u - 0.055, v - 0.03], z: 5.6, h: 3.4, col: hflat('#3a3f47', '#2b2f36', '#4a5058') },
    { box: [u + 0.055, v + 0.03, u + 0.065, v + 0.04], z: 5.6, h: 3.4, col: hflat('#3a3f47', '#2b2f36', '#4a5058') },
    { box: [u - 0.075, v - 0.05, u + 0.075, v + 0.05], z: 9, h: 0.6, col: Y },   // tettuccio
  ] };
}
// tre box di cemento per i mucchi (sale, ghiaia, asfalto): muro basso di fondo lungo il bordo (+u) e tramezzi, aperti
// verso il piazzale (-u); i mucchi sono più alti dei muri, così si vedono da tutti i lati
function rcBays(u0, v0, u1, v1, cols) {
  const CW = hflat('#b9b6ae', '#96938b', '#cfccc4'), t = 0.03, h = 3.4, n = cols.length, dv = (v1 - v0 - t) / n, out = [];
  out.push({ box: [u1 - t, v0, u1, v1], h, col: CW });
  for (let k = 0; k <= n; k++) out.push({ box: [u0, v0 + k * dv, u1 - t, v0 + k * dv + t], h, col: CW });
  for (let k = 0; k < n; k++) {
    const a = v0 + k * dv + t, b = v0 + (k + 1) * dv, cu = (u0 + u1 - t) / 2 + 0.02, cv = (a + b) / 2;
    out.push({ box: [u0 + 0.02, a, u1 - t, b], h: 6.5, draw() { enHeap(cu, cv, (u1 - t - u0) / 2 - 0.03, (b - a) / 2 - 0.012, 6.2, cols[k], [[1, 0], [0.74, 0.4], [0.42, 0.78], [0.12, 1]], 0, 12, 0.07); } });
  }
  return out;
}
// cartello triangolare dei lavori su un palo (pannello piatto lungo u: si legge dai due lati)
function rcSign(u, v, zc) {
  return { box: [u - 0.07, v - 0.012, u + 0.07, v + 0.012], h: zc + 4, draw() {
    const c2 = R_C, a = agP(u - 0.07, v, zc - 2.2), b = agP(u + 0.07, v, zc - 2.2), t = agP(u, v, zc + 3.4), f = agP(u, v, 0), m = agP(u, v, zc - 2.2);
    aline(c2, f, m, '#5a6068', 1, 0.9);
    sbFill(c2, [a, b, t], '#d8402f');
    const k = 0.72, cx = (a[0] + b[0] + t[0]) / 3, cy = (a[1] + b[1] + t[1]) / 3, sh = p => [cx + (p[0] - cx) * k, cy + (p[1] - cy) * k];
    sbFill(c2, [sh(a), sh(b), sh(t)], '#ffd94a');
    if (DETAIL) { c2.fillStyle = '#1d1f24'; c2.fillRect(cx - 0.35, cy - 1.1, 0.7, 1.6); c2.fillRect(cx - 0.9, cy + 0.5, 1.8, 0.5); }   // l'omino che scava, in piccolo
  } };
}
function drawRoadDepot(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);
  const WALL = hflat('#d9d7d0', '#b7b4ac', '#98958d'), ORG = ROADWORK_COL;
  groundRect(c, ax, ay, base, [0.03, 0.03, 1.97, 1.97], r, '#6d7178');   // piazzale d'asfalto
  groundRect(c, ax, ay, base, [1.32, 0.06, 1.96, 0.94], r, '#8a8d92');   // platea di cemento dei box
  if (DETAIL) {
    for (const u of [0.22, 0.78]) groundLine(c, ax, ay, base, r, [[u, 0.9], [u, 1.96]], 'rgba(255,255,255,0.5)', 0.5);   // corsia d'uscita
    groundLine(c, ax, ay, base, r, [[0.5, 1.3], [0.5, 1.76]], 'rgba(255,255,255,0.7)', 0.7);
    groundLine(c, ax, ay, base, r, [[0.4, 1.62], [0.5, 1.78]], 'rgba(255,255,255,0.7)', 0.7); groundLine(c, ax, ay, base, r, [[0.6, 1.62], [0.5, 1.78]], 'rgba(255,255,255,0.7)', 0.7);
    groundLine(c, ax, ay, base, r, [[0.92, 1.04], [0.92, 1.7], [1.9, 1.7], [1.9, 1.04]], 'rgba(242,194,31,0.9)', 0.6);       // zona dei mezzi
    groundLine(c, ax, ay, base, r, [[1.4, 1.04], [1.4, 1.7]], 'rgba(242,194,31,0.9)', 0.6);
  }
  const B = [0.1, 0.12, 1.26, 0.82], H = 14;
  const roller = (a, b, open) => ({ face: '+v', a, b, z1: 9.6, color: '#8a9098', paint(c2, P, q) {
    sbFill(c2, q, open ? '#262a31' : '#9aa0a8');
    if (!DETAIL) return;
    if (open) { sbFill(c2, [P(0, 0.84), P(1, 0.84), P(1, 1), P(0, 1)], '#9aa0a8'); sbFill(c2, [P(0.18, 0), P(0.82, 0), P(0.82, 0.36), P(0.18, 0.36)], '#c9741a'); sbFill(c2, [P(0.24, 0.36), P(0.76, 0.36), P(0.72, 0.56), P(0.28, 0.56)], '#5f7f92'); sbFill(c2, [P(0.08, 0), P(0.92, 0), P(0.92, 0.1), P(0.08, 0.1)], '#d9b21a'); }   // dentro, il muso di un camion con la lama
    else for (let k = 1; k < 8; k++) aline(c2, P(0, k / 8), P(1, k / 8), '#70767d', 1, 0.5);
  } });
  drawParts2(c, ax, ay, base, r, [
    { group: [
      { box: B, h: H, col: WALL, doors: [
        roller(0.16, 0.52, true), roller(0.58, 0.94, false),
        { face: '+v', a: 1.02, b: 1.18, z1: 7.8, color: '#8fb7cf', paint(c2, P, q) { sbFill(c2, q, '#39424f'); const g = [P(0.12, 0), P(0.88, 0), P(0.88, 0.9), P(0.12, 0.9)]; sbFill(c2, g, '#9fc4e0'); winGlow(c2, g, false); } },
        ...agWins('-v', [0.24, 0.5, 0.76, 1.02], 3, 7.6, 0.13, '#9fc4e0'),
        ...['+u', '-u'].flatMap(face => agWins(face, [0.26, 0.54], 3, 7.6, 0.13, '#9fc4e0')),
        rcHazard(B[0], B[2], 10.6, 12.8, '+v'), rcHazard(B[0], B[2], 10.6, 12.8, '-v'), rcHazard(B[1], B[3], 10.6, 12.8, '+u'), rcHazard(B[1], B[3], 10.6, 12.8, '-u')],
        after(bx, top) { agFlatRoof(B, top, '#9aa1a9', '#efeae0'); } },
      { box: [0.3, 0.3, 0.52, 0.5], z: H, h: 2.8, col: hflat('#dcdfe2', '#b8bcc2', '#eef0f2') },   // condizionatore
      { box: [0.74, 0.46, 0.8, 0.52], z: H, h: 2.2, col: hflat('#3a3f47', '#2b2f36', '#4a5058'), after() {   // lampeggiante arancione sul tetto
        const p = agP(0.77, 0.49, H + 3.2), on = Math.floor(animT * 2) % 2 === 0;
        R_C.fillStyle = on ? '#ffc04a' : '#c9741a'; R_C.fillRect(p[0] - 1, p[1] - 0.6, 2, 1.4); R_C.fillRect(p[0] - 0.6, p[1] - 1, 1.2, 0.5);
        if (on) { R_C.fillStyle = '#fff3c4'; R_C.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.5); }
        animSeen = true;
      } },
    ] },
    ...rcBays(1.38, 0.1, 1.94, 0.9, ['#f1f3f5', '#9a8f80', '#2f2e34']),   // sale, ghiaia, asfalto
    rcTruckPart(1.14, 1.36, true, true), rcRoller(1.62, 1.3),
    agPallet(1.56, 1.6, 'sacks', '#c9c2b0', 2.6), agPallet(1.76, 1.6, 'sacks', '#3a3a40', 2.2),   // sacchi di sale e di asfalto a freddo
    svCone(0.3, 1.1), svCone(0.72, 1.12), svCone(1.3, 1.9),
    { group: [   // transenna bianca e rossa
      { box: [0.86, 1.84, 0.88, 1.86], h: 4, col: hflat('#5a6068', '#454a51', '#6a7078') }, { box: [1.12, 1.84, 1.14, 1.86], h: 4, col: hflat('#5a6068', '#454a51', '#6a7078') },
      { box: [0.84, 1.845, 1.16, 1.855], z: 2.4, h: 1.8, col: hflat('#f4f4ef', '#d8d8d2', '#ffffff'), doors: ['+v', '-v'].map(face => ({ face, a: 0.84, b: 1.16, z0: 0, z1: 1.8, color: '#f4f4ef', paint(c2, P, q) { sbFill(c2, q, '#f4f4ef'); for (let k = 0; k < 6; k += 2) sbFill(c2, [P(k / 6, 0), P((k + 1) / 6, 0), P((k + 1) / 6, 1), P(k / 6, 1)], '#d8402f'); } })) },
    ] },
    rcSign(0.12, 1.88, 8),
    agLamp(1.95, 1.95, 12),
  ]);
}

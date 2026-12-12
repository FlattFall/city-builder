// SOLO PROVA VISIVA (10/12, l'utente: lo stack a curve libere gli piace ma forse non è "nelle corde del gioco";
// questa è la via di mezzo "a tile", come SimCity 4). Non cambia il gioco: due autostrade vere del gioco che si
// incrociano (il cavalcavia lo fa il gioco) e sopra un QUADRIFOGLIO fatto solo di pezzi a filo dei tile: 4 anelli
// 5x5 a terra, 4 curve esterne con le diagonali a 45 gradi, corsie di scambio (quella lungo B passa sopra A a +2).
// Stesso disegno di tools/dev/stack-proposal.js (rampe, pile, muri, guardrail, auto vere).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/clover-proposal.js cartella
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/clover';
const VW = 1400, VH = 900;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; game.money = 1e9; game.speed = 0;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;

    // ---------- prato piatto, le due autostrade vere del gioco (il cavalcavia lo fa il gioco da solo) ----------
    for (let y = 4; y < 92; y++) for (let x = 4; x < 92; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 1; t.bridge = null; t.main = false;
    }
    for (const b of [...game.buildings.values()]) if (b.ax > 0 && b.ax < 96 && b.ay > 0 && b.ay < 96) game.buildings.delete(b.id);
    for (const b of [...game.bridges.values()]) if (b.x0 > 2 && b.x0 < 94 && b.y0 > 2 && b.y0 < 94) game.bridges.delete(b.id);
    vehicles.length = 0; peds.length = 0; game.trains = [];
    game.terrVer = (game.terrVer || 0) + 1;
    game.tool = 'motorway';
    buildRoadLine(planRoadLine('motorway', { x: 6, y: 45 }, { x: 89, y: 45 }));   // A: righe 44 (verso -u) e 45 (verso +u)
    buildRoadLine(planRoadLine('motorway', { x: 45, y: 6 }, { x: 45, y: 89 }));   // B: colonne 45 (verso +v) e 46 (verso -v), ponte sopra A
    game.tool = 'hand';
    const CU = 46, CV = 45;   // centro: spartitraffico di B e di A
    const bridgeB = [...game.bridges.values()].find(b => b.x0 === 45 && b.y0 < 45);
    const zB = v => {   // quota del cavalcavia di B (livelli sopra il prato)
      const e = bridgeB.e, t = v - bridgeB.y0;
      if (t <= 0 || t >= e.length - 1) return 0;
      const i = Math.floor(t), f = t - i; return (e[i] + (e[i + 1] - e[i]) * f) - 1;
    };

    // ---------- percorsi: rettilinei, archi e spostamenti di corsia (coordinate relative al centro) ----------
    const SH = { th: 20 * Math.PI / 180 };   // spostamento di 1 tile: due archi da 20 gradi
    SH.r = 1 / (2 * (1 - Math.cos(SH.th))); SH.len = 2 * SH.r * Math.sin(SH.th);
    const PATHB = (x, y, a) => {
      const pts = [], marks = {};
      const add = (px, py, ang) => pts.push({ x: px, y: py, a: ang });
      add(x, y, a);
      const api = {
        straight(L) { const n = Math.max(1, Math.ceil(L * 8)); for (let k = 1; k <= n; k++) add(x + Math.cos(a) * L * k / n, y + Math.sin(a) * L * k / n, a); x += Math.cos(a) * L; y += Math.sin(a) * L; return api; },
        turn(deg, R) {   // deg > 0 = a destra (verso +v per chi va verso +u)
          const s = Math.sign(deg), cx = x - Math.sin(a) * R * s, cy = y + Math.cos(a) * R * s, th0 = a - s * Math.PI / 2, d = deg * Math.PI / 180;
          const n = Math.ceil(Math.abs(d) * R * 8);
          for (let k = 1; k <= n; k++) { const th = th0 + d * k / n; add(cx + Math.cos(th) * R, cy + Math.sin(th) * R, a + d * k / n); }
          a += d; x = cx + Math.cos(th0 + d) * R; y = cy + Math.sin(th0 + d) * R; return api;
        },
        shift(o) { const s = Math.sign(o); return api.turn(s * 20, SH.r).turn(-s * 20, SH.r); },   // +1 = un tile a destra
        to(L) { return api.straight(L); },
        mark(k) { marks[k] = pts.length - 1; return api; },
        get x() { return x; }, get y() { return y; },
        pts, marks,
      };
      return api;
    };
    const withS = pts => { let s = 0; pts[0].s = 0; for (let i = 1; i < pts.length; i++) { s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); pts[i].s = s; } return pts; };
    const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

    // QUADRIFOGLIO A TILE: tutti i pezzi partono e arrivano a filo dei tile (corsie al centro dei tile, curve di
    // raggio fisso: anello 5x5 = raggio 2,5; curva esterna raggio 4,5; diagonali a 45 gradi con curvette di raggio 3).
    // Per chi arriva da ovest verso +u; le altre 3 direzioni sono lo stesso pezzo girato di 90 gradi.
    const R_LOOP = 2.5, C_LOOP = 1.5 + R_LOOP, R_OUT = 4.5, R_DIAG = 3, OUT_D = 8.5;
    const loop0 = () => ({ pts: withS(PATHB(C_LOOP, 1.5, 0).turn(270, R_LOOP).pts), kind: 'loop' });
    const outer0 = () => {   // svolta a destra esterna: diagonale a 45 gradi, rettilineo, curva, immissione
      const lat = OUT_D - 0.5 - 2 * R_DIAG * (1 - Math.SQRT1_2), L = lat * Math.SQRT2;
      const p = PATHB(-24, 0.5, 0).straight(2).turn(45, R_DIAG).straight(L).turn(-45, R_DIAG);
      p.straight(-1.5 - R_OUT - p.x).turn(90, R_OUT).straight(0.5).shift(-1).straight(5);
      return { pts: withS(p.pts), kind: 'outer' };
    };
    const weaveA0 = () => ({ pts: withS(PATHB(-C_LOOP, 1.5, 0).straight(2 * C_LOOP).pts), kind: 'weave', aux: true });   // corsia di scambio lungo A, a terra
    const weaveB0 = () => {   // corsia di scambio lungo B: sale con il cavalcavia di B e passa sopra A a +2
      const p = PATHB(1.5, C_LOOP, -Math.PI / 2).straight(2 * C_LOOP);
      const pts = withS(p.pts), L = pts[pts.length - 1].s;
      for (const q of pts) q.z = 2 * (q.s < 2 ? smooth(q.s / 2) : q.s > L - 2 ? smooth((L - q.s) / 2) : 1);
      return { pts, kind: 'weave', aux: true, elevated: true };
    };
    const rot = (r, k) => {   // gira di k x 90 gradi intorno al centro e porta in coordinate del mondo
      const pts = r.pts.map(q => {
        let x = q.x, y = q.y; for (let i = 0; i < k; i++) [x, y] = [-y, x];
        return { x: x + CU, y: y + CV, a: q.a + k * Math.PI / 2, s: q.s, z: q.z || 0 };
      });
      return { ...r, pts, k };
    };
    const RAMPS = [];
    for (let k = 0; k < 4; k++) { RAMPS.push(rot(loop0(), k)); RAMPS.push(rot(outer0(), k)); }
    for (const k of [0, 2]) { RAMPS.push(rot(weaveA0(), k)); RAMPS.push(rot(weaveB0(), k)); }
    window.__ramps = RAMPS;

    // bosco intorno, lasciando la radura dello svincolo (come nel video)
    const near = (x, y, d) => RAMPS.some(r => r.pts.some(q => Math.abs(q.x - x) < d && Math.abs(q.y - y) < d && Math.hypot(q.x - x, q.y - y) < d));
    for (let y = 6; y < 90; y++) for (let x = 6; x < 90; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      if (Math.abs(cx - CU) < 4 || Math.abs(cy - CV) < 4) continue;
      const wob = Math.sin(x * 0.7) * 1.2 + Math.cos(y * 0.6) * 1.2;
      if (near(cx, cy, 3.2 + wob * 0.5)) continue;
      if (Math.hypot(cx - CU, cy - CV) < 16 + wob * 2) continue;
      game.map[y][x].type = T.FOREST;
    }
    game.terrVer++;

    // ---------- disegno ----------
    const BASE = 1;   // quota del prato
    const W = (u, v, z = 0) => iso(0, 0, u, v, BASE + z);
    const fillPts = (c, ps, col) => { c.fillStyle = col; c.beginPath(); ps.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
    const off = (p, o) => [p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o];
    const HALF = 0.42, PAR = 0.06, DT = 0.55, WALL_Z = 1.6;   // mezza larghezza, parapetto, spessore dell'impalcato (livelli); sotto WALL_Z la rampa sta su un muro pieno (terrapieno), sopra sulle pile
    const ASPH = HW_COLORS[0];
    const DEPTH = (u, v, z) => u + v + 0.816 * z * STEP / SLOPE_LZ;
    const lit = (col, nx, ny) => shadeC(col, (nx + ny) > 0 ? (nx > ny ? -0.1 : 0.06) : -0.2);

    // dove c'è già asfalto: l'autostrada A o B (a terra) o un'altra rampa a terra
    const GRID = new Map(), gk = (x, y) => Math.floor(x * 2) + ',' + Math.floor(y * 2);
    for (const r of RAMPS) for (const q of r.pts) if (q.z <= 0.02) { const k = gk(q.x, q.y); if (!GRID.has(k)) GRID.set(k, []); GRID.get(k).push([q.x, q.y, r]); }
    const freeAt = ([x, y], self) => {
      if (Math.abs(y - CV) < 0.98 || (Math.abs(x - CU) < 0.98 && zB(y) === 0)) return false;
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
        const l = GRID.get((Math.floor(x * 2) + i) + ',' + (Math.floor(y * 2) + j)); if (!l) continue;
        for (const [qx, qy, r] of l) if (r !== self && Math.hypot(qx - x, qy - y) < HALF - 0.03) return false;
      }
      return true;
    };
    // il guardrail del bordo dell'autostrada sparisce dove una rampa ci corre accanto (uscita e immissione)
    const drawEdgeMask = c => {
      for (const r of RAMPS) for (const q of r.pts) {
        if (q.z > 0.02) continue;
        const du = q.x - CU, dv = q.y - CV;
        if (Math.abs(du) < 1.5 && Math.abs(dv) < 4) continue;
        const segs = [];
        if (Math.abs(du) > 1.5 && Math.abs(Math.abs(dv) - 1) < 0.75) segs.push([q.x - 0.08, CV + Math.sign(dv) - 0.1, q.x + 0.08, CV + Math.sign(dv) + 0.1]);
        if (Math.abs(dv) > 1.5 && Math.abs(Math.abs(du) - 1) < 0.75 && zB(q.y) === 0) segs.push([CU + Math.sign(du) - 0.1, q.y - 0.08, CU + Math.sign(du) + 0.1, q.y + 0.08]);
        for (const [u0, v0, u1, v1] of segs) for (const z of [0, 0.2, 0.4])
          fillPts(c, [W(u0, v0, z), W(u1, v0, z), W(u1, v1, z), W(u0, v1, z)], ASPH);
      }
    };
    // pezzi: un tratto di rampa tra due punti (impalcato, fianchi che si vedono, parapetti, righe)
    const segItem = (r, i) => {
      const p = r.pts[i], q = r.pts[i + 1], z0 = p.z, z1 = q.z;
      const zm = (z0 + z1) / 2;
      return {
        key: DEPTH((p.x + q.x) / 2, (p.y + q.y) / 2, zm), elev: zm > 0.02, ramp: r,
        draw(c) {
          const L = o => [off(p, o), off(q, o)];
          const top = o => { const [a, b] = L(o); return [W(...a, z0), W(...b, z1)]; };
          if (zm > 0.02) {
            // fianchi dell'impalcato (in basso, prima delle pile, un muro fino a terra: la rampa parte dal terrapieno) che guardano lo schermo (normale verso +u+v)
            for (const sgn of [-1, 1]) {
              const nx = -Math.sin(p.a) * sgn, ny = Math.cos(p.a) * sgn;
              if (nx + ny <= 0) continue;
              const [a, b] = L(sgn * HALF);
              const wall = zm < WALL_Z, b0 = wall ? 0 : z0 - DT, b1 = wall ? 0 : z1 - DT;
              fillPts(c, [W(...a, z0 + 0.32), W(...b, z1 + 0.32), W(...b, b1), W(...a, b0)], lit(wall ? '#cbc6bb' : '#c4c1b9', nx, ny));
              if (!wall) fillPts(c, [W(...a, z0 - DT + 0.1), W(...b, z1 - DT + 0.1), W(...b, z1 - DT), W(...a, z0 - DT)], '#6f6c66');
              else { aline(c, W(...a, 0.12), W(...b, 0.12), '#000000', 0.12, 1); if (i % 6 === 0) aline(c, W(...a, z0 + 0.3), W(...a, 0), '#000000', 0.12, 0.6); }
            }
          }
          // piano
          const [a0, b0] = L(-HALF), [a1, b1] = L(HALF);
          fillPts(c, [W(...a0, z0), W(...b0, z1), W(...b1, z1), W(...a1, z0)], ASPH);
          // righe bianche di bordo (a terra non dove la rampa sta ancora sull'autostrada o su un'altra rampa)
          for (const o of [-HALF + 0.11, HALF - 0.11]) {
            if (zm <= 0.02) { const [a, b] = L(o); if (!freeAt(a, r) || !freeAt(b, r)) continue; if (r.aux && (Math.abs(a[1] - CV) < 1.2 || Math.abs(a[0] - CU) < 1.2)) continue; }
            const [A, B] = top(o); aline(c, A, B, '#e9e9e2', 0.85, 0.7);
          }
          if (zm > 0.02) {
            // parapetti di cemento (new jersey): faccia interna e cima chiara
            for (const sgn of [-1, 1]) {
              const [A, B] = L(sgn * HALF), [Ai, Bi] = L(sgn * (HALF - PAR));
              fillPts(c, [W(...Ai, z0), W(...Bi, z1), W(...Bi, z1 + 0.32), W(...Ai, z0 + 0.32)], sgn * (Math.cos(p.a) - Math.sin(p.a)) > 0 ? '#bdb9b1' : '#d9d6cf');
              fillPts(c, [W(...Ai, z0 + 0.32), W(...Bi, z1 + 0.32), W(...B, z1 + 0.32), W(...A, z0 + 0.32)], '#ecebe6');
            }
          } else {
            // a terra: banchina d'erba scura e guardrail come l'autostrada del gioco
            for (const sgn of [-1, 1]) {
              const [a, b] = L(sgn * (HALF + 0.02));
              if (r.aux && (Math.abs(a[1] - CV) < 1.2 || Math.abs(a[0] - CU) < 1.2)) {   // corsia di scambio: verso l'autostrada riga tratteggiata, niente guardrail
                const [A, B] = top(sgn * (HALF + 0.08)); if ((i >> 1) % 3 === 0) aline(c, A, B, '#e9e9e2', 0.9, 0.8); continue;
              }
              if (!freeAt(a, r) || !freeAt(b, r)) continue;
              const [A, B] = top(sgn * (HALF + 0.02));
              aline(c, A, B, '#3d3d44', 0.6, 0.6);
              aline(c, [A[0], A[1] - 2.2], [B[0], B[1] - 2.2], '#c9ced4', 1, 0.9);
            }
          }
        },
      };
    };
    // pila sotto la rampa: plinto, colonna e pulvino largo come l'impalcato
    const pillarItem = (p) => ({
      key: DEPTH(p.x, p.y, p.z * 0.5), elev: true, ramp: p.ramp,
      draw(c) {
        const w = 0.11, top = p.z - DT, capH = 2.5;
        box(c, 0, 0, BASE, p.x - w - 0.03, p.y - w - 0.03, p.x + w + 0.03, p.y + w + 0.03, 1.5, BRG.foot);
        box(c, 0, 0, BASE + 1.5 / STEP, p.x - w, p.y - w, p.x + w, p.y + w, top * STEP - capH - 1.5, BRG.col);
        const cw = 0.2, ca = Math.abs(Math.cos(p.a)) > Math.abs(Math.sin(p.a));
        const [du, dv] = ca ? [cw, HALF * 0.9] : [HALF * 0.9, cw];
        box(c, 0, 0, BASE + top - capH / STEP, p.x - du, p.y - dv, p.x + du, p.y + dv, capH, BRG.cap);
      },
    });
    const groundRoad = (x, y) => Math.abs(y - CV) < 1.3 || Math.abs(x - CU) < 1.3;
    const pillars = [];
    for (const r of RAMPS) {
      if (!r.elevated) continue;
      let last = -9;
      for (const p of r.pts) {
        if (p.z < WALL_Z + 0.2 || p.s - last < 2.2) continue;
        if (groundRoad(p.x, p.y)) continue;
        // non sotto un'altra rampa più bassa (la colonna la passerebbe)
        const clash = RAMPS.some(o => o !== r && o.pts.some(q => Math.hypot(q.x - p.x, q.y - p.y) < 0.95 && q.z < p.z - 0.5));
        if (clash) continue;
        p.ramp = r; pillars.push(p); last = p.s;
      }
    }
    window.__pillars = pillars.length;
    // ombra dell'impalcato a terra (spostata verso destra-giù come i ponti del gioco)
    const drawShadows = c => {
      for (const r of RAMPS) for (let i = 0; i < r.pts.length - 1; i++) {
        const p = r.pts[i], q = r.pts[i + 1]; if (p.z < 0.4 || r === drawShadows.skip) continue;
        const sh = 0.15 + p.z * 0.06;
        const [a0, b0, a1, b1] = [off(p, -HALF), off(q, -HALF), off(q, HALF), off(p, HALF)];
        fillPts(c, [a0, b0, a1, b1].map(([x, y]) => W(x + sh, y + sh, 0)), 'rgba(10,20,10,0.16)');
      }
    };
    // auto vere del gioco: muso girato (VEH_POSE.f) e inclinazione sulle rampe
    const carAt = (x, y, a, z, slope, i) => ({
      kind: 'car', pos: { mx: x, my: y, h: BASE + z }, pts: [[x, y], [x + Math.cos(a), y + Math.sin(a)]], seg: 0,
      _f: [Math.cos(a), Math.sin(a)], _slope: slope, color: CAR_COLORS[(i * 7 + 3) % CAR_COLORS.length], model: i % 3,
    });
    const at = (pts, s) => {
      let i = 1; while (i < pts.length - 1 && pts[i].s < s) i++;
      const p = pts[i - 1], q = pts[i], t = (s - p.s) / Math.max(1e-6, q.s - p.s);
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, a: Math.atan2(q.y - p.y, q.x - p.x), z: p.z + (q.z - p.z) * t, sl: (q.z - p.z) / Math.max(1e-6, q.s - p.s) };
    };
    window.makeCars = (seed) => {
      const cars = []; let n = seed;
      const rnd = () => (n = (n * 9301 + 49297) % 233280) / 233280;
      for (const r of RAMPS) {
        const L = r.pts[r.pts.length - 1].s;
        for (let s = 3 + rnd() * 4; s < L - 2; s += 5 + rnd() * 6) { const p = at(r.pts, s); cars.push(carAt(p.x, p.y, p.a, p.z, p.sl, cars.length)); }
      }
      const lanes = [[0, 0.5, 0], [0, -0.5, Math.PI], [-0.5, 0, Math.PI / 2], [0.5, 0, -Math.PI / 2]];
      for (const [du, dv, a] of lanes) for (let s = -40; s < 40; s += 4 + rnd() * 6) {
        const x = CU + (du || s), y = CV + (dv || s);
        if (dv && Math.abs(x - CU) < 1.8) continue;   // sotto il cavalcavia di B: niente auto (le coprirebbe il ponte del gioco)
        const z = du ? zB(y) : 0, sl = du ? (zB(y + 0.3) - zB(y - 0.3)) / 0.6 * Math.sign(Math.sin(a)) : 0;
        cars.push(carAt(x, y, a, z, sl, cars.length));
      }
      return cars;
    };
    const carItem = v => {
      const a = Math.atan2(v._f[1], v._f[0]), h = 0.45, z = v.pos.h - BASE;
      const ends = [[Math.cos(a) * h, Math.sin(a) * h], [-Math.cos(a) * h, -Math.sin(a) * h]];
      const k = Math.max(...ends.map(([dx, dy]) => DEPTH(v.pos.mx + dx, v.pos.my + dy, z)));
      return { key: k + 0.02, elev: true, draw(c) { drawVehicle(c, v); } };
    };
    window.drawStack = (c, cars, opt = {}) => {
      // 1) tratti a terra, 2) ombre, 3) tutto il resto in ordine di profondità
      const items = [];
      for (const r of RAMPS) for (let i = 0; i < r.pts.length - 1; i++) {
        const q = r.pts[i];   // sotto il cavalcavia di B (disegnato prima dal gioco) le corsie a terra non si ridisegnano sopra
        if (q.z <= 0.02 && Math.abs(q.x - CU) < 1.35 && Math.abs(q.y - CV) < 4) continue;
        items.push(segItem(r, i));
      }
      drawEdgeMask(c);
      for (const it of items) if (!it.elev) it.draw(c);
      drawShadows.skip = opt.ghost; drawShadows(c);
      const el = items.filter(it => it.elev);
      for (const p of pillars) el.push(pillarItem(p));
      for (const v of cars || []) el.push(carItem(v));
      el.sort((A, B) => A.key - B.key);
      const DTL = DETAIL; DETAIL = true;
      for (const it of el) {
        const g = opt.ghost && it.ramp === opt.ghost;
        if (g) { c.save(); c.globalAlpha = 0.5; }
        it.draw(c);
        if (g) c.restore();
      }
      DETAIL = DTL;
      if (opt.ghost) {   // contorno verde dell'anteprima, come le strade del gioco
        const r = opt.ghost;
        for (const o of [-HALF - 0.05, HALF + 0.05]) {
          c.save(); c.strokeStyle = '#59e36a'; c.lineWidth = 1.2; c.beginPath();
          r.pts.forEach((p, k) => { const q = W(...off(p, o), p.z); k ? c.lineTo(...q) : c.moveTo(...q); }); c.stroke(); c.restore();
        }
      }
      if (opt.label) {   // etichetta accanto al mouse (grandezza fissa sullo schermo)
        const z = zoomLevel(), [lx, ly] = W(...opt.label.at), f = 1 / z;
        c.save(); c.translate(lx, ly); c.scale(f, f);
        c.font = 'bold 15px sans-serif';
        const lines = opt.label.lines, wd = Math.max(...lines.map(t => c.measureText(t).width)) + 22, ht = 14 + lines.length * 20;
        c.fillStyle = 'rgba(20,24,30,0.88)'; c.beginPath(); c.roundRect(14, -ht - 10, wd, ht, 7); c.fill();
        c.strokeStyle = '#59e36a'; c.lineWidth = 1.5; c.stroke();
        lines.forEach((t, i) => { c.fillStyle = i ? '#cfd6de' : '#ffffff'; c.font = (i ? '' : 'bold ') + '15px sans-serif'; c.fillText(t, 25, -ht - 10 + 25 + i * 20); });
        // freccia del mouse
        c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 1.2; c.beginPath();
        c.moveTo(0, 0); c.lineTo(0, 17); c.lineTo(4.5, 13); c.lineTo(8, 20); c.lineTo(10.5, 19); c.lineTo(7, 12); c.lineTo(12.5, 12); c.closePath(); c.fill(); c.stroke();
        c.restore();
      }
      if (opt.after) opt.after(c);
    };
    window.aimCam = (cx, cy, zi) => {
      cam.zi = zi; const z = zoomLevel();
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
      cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
    };
    const DF = drawFrame; window.__ov = null;
    window.drawFrame = function () {
      DF.apply(this, arguments); if (!window.__ov) return;
      const z = zoomLevel(); ctx.save(); ctx.setTransform(z, 0, 0, z, Math.round(cam.x), Math.round(cam.y));
      window.__ov(ctx); ctx.restore();
    };
    window.overlay = fn => { window.__ov = fn; requestDraw(); drawFrame(); };
    window.W = W; window.CU = CU; window.CV = CV;
  });

  const shots = [];
  const shot = async (name, label) => { await page.waitForTimeout(400); await page.evaluate(() => drawFrame()); await page.waitForTimeout(100); await page.evaluate(() => drawFrame()); const b = await page.screenshot(); fs.writeFileSync(path.join(OUT, name), b); shots.push({ name, label }); };

  // 1) tutto lo svincolo da lontano (zoom 1)
  await page.evaluate(() => { const cars = makeCars(7); aimCam(CU, CV, 1); overlay(c => drawStack(c, cars)); });
  await shot('1-svincolo.png', 'Quadrifoglio: tutto');
  // 2) il centro (zoom 2)
  await page.evaluate(() => { const cars = makeCars(7); aimCam(CU, CV, 2); overlay(c => drawStack(c, cars)); });
  await shot('2-centro.png', 'Il centro');
  // 3) da vicino (zoom 4) sul cavalcavia con le corsie di scambio
  await page.evaluate(() => { const cars = makeCars(11); aimCam(CU + 1.5, CV + 1.5, 4); overlay(c => drawStack(c, cars)); });
  await shot('3-da-vicino.png', 'Da vicino');
  // 4) un anello e la curva esterna (zoom 3)
  await page.evaluate(() => { const cars = makeCars(5); aimCam(CU + 6, CV + 6, 3); overlay(c => drawStack(c, cars)); });
  await shot('4-anello.png', 'Anello e curva esterna');
  // 5) mentre si mette un anello: tile occupati evidenziati, etichetta con la grandezza (R per cambiarla)
  await page.evaluate(() => {
    const ghost = __ramps.find(r => r.kind === 'loop' && r.k === 0);
    const L = ghost.pts[ghost.pts.length - 1].s, mid = ghost.pts[Math.floor(ghost.pts.length * 0.3)];
    const cars = makeCars(7).filter(v => !ghost.pts.some(q => Math.hypot(q.x - v.pos.mx, q.y - v.pos.my) < 0.6));
    const tiles = new Set();
    for (const q of ghost.pts) for (const o of [-0.4, 0, 0.4]) tiles.add(Math.floor(q.x - Math.sin(q.a) * o) + ',' + Math.floor(q.y + Math.cos(q.a) * o));
    aimCam(CU + 4, CV + 4, 3);
    overlay(c => {
      for (const k of tiles) {   // tile del pezzo: rombi verdi a terra
        const [x, y] = k.split(',').map(Number), P = [W(x, y), W(x + 1, y), W(x + 1, y + 1), W(x, y + 1)];
        c.save(); c.fillStyle = 'rgba(89,227,106,0.16)'; c.strokeStyle = 'rgba(89,227,106,0.75)'; c.lineWidth = 0.6;
        c.beginPath(); P.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); c.fill(); c.stroke(); c.restore();
      }
      drawStack(c, cars, { ghost, label: { at: [mid.x, mid.y, 0.6], lines: ['Anello 5x5 · a terra', Math.round(L) + ' tile · ' + money(Math.round(L) * 40), 'R: 3x3 · 5x5 · 7x7'] } });
    });
  });
  await shot('5-mentre-si-mette.png', 'Mentre si mette un anello');
  console.log(JSON.stringify(await page.evaluate(() => ({ pillars: window.__pillars }))));
  if (errs.length) console.log('ERRORI:', errs);
  console.log(shots.map(s => path.join(OUT, s.name)).join('\n'));
  await browser.close();
})();

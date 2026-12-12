// SOLO PROVA VISIVA (09/12, richiesta dell'utente): binari in diagonale con curve da 45 gradi invece della curva
// di 90 gradi in un tile. Non cambia il gioco: disegna sopra un prato vero i binari e un treno lungo percorsi
// fatti di rettilinei e archi (stessi colori dei binari del gioco).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/diagonal-rail-proposal.js cartella
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/diagonale';
const VW = 1100, VH = 720;
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: VW, height: VH } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;

    // ---------- percorsi: rettilinei e archi in coordinate del mondo (u, v) ----------
    window.PATHB = (x, y, hd) => {   // hd in gradi: 0 = +u, 90 = +v
      const pts = []; let a = hd * Math.PI / 180;
      const add = (px, py, ang) => pts.push({ x: px, y: py, a: ang });
      add(x, y, a);
      const api = {
        straight(L) { const n = Math.ceil(L * 20); for (let k = 1; k <= n; k++) add(x + Math.cos(a) * L * k / n, y + Math.sin(a) * L * k / n, a); x += Math.cos(a) * L; y += Math.sin(a) * L; return api; },
        turn(deg, R) {   // deg > 0 = verso +v (destra di chi va verso +u)
          const s = Math.sign(deg), cx = x - Math.sin(a) * R * s, cy = y + Math.cos(a) * R * s, th0 = a - s * Math.PI / 2, d = deg * Math.PI / 180;
          const n = Math.ceil(Math.abs(d) * R * 20);
          for (let k = 1; k <= n; k++) { const th = th0 + d * k / n; add(cx + Math.cos(th) * R, cy + Math.sin(th) * R, a + d * k / n); }
          a += d; x = cx + Math.cos(th0 + d) * R; y = cy + Math.sin(th0 + d) * R; return api;
        },
        pts,
      };
      return api;
    };
    // lunghezze lungo il percorso
    const withS = pts => { let s = 0; pts[0].s = 0; for (let i = 1; i < pts.length; i++) { s += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); pts[i].s = s; } return pts; };
    const at = (pts, s) => {
      s = Math.max(0, Math.min(s, pts[pts.length - 1].s));
      let i = 1; while (i < pts.length - 1 && pts[i].s < s) i++;
      const p = pts[i - 1], q = pts[i], t = (s - p.s) / Math.max(1e-6, q.s - p.s);
      return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, a: Math.atan2(q.y - p.y, q.x - p.x) };
    };
    window.RAIL_H = 1;   // quota del prato
    const W = (u, v, z = 0) => iso(0, 0, u, v, RAIL_H + z / STEP);
    const fillPts = (c, ps, col) => { c.fillStyle = col; c.beginPath(); ps.forEach((p, k) => k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
    const off = (p, o) => [p.x - Math.sin(p.a) * o, p.y + Math.cos(p.a) * o];

    // ---------- binari (come drawRail: scarpata, massicciata, ghiaia, traversine, rotaie) ----------
    window.drawTrack = (c, pts) => {
      pts = withS(pts);
      const band = (o0, o1, col) => { const ps = []; for (const p of pts) ps.push(W(...off(p, o0))); for (let k = pts.length - 1; k >= 0; k--) ps.push(W(...off(pts[k], o1))); fillPts(c, ps, col); };
      band(-0.33, 0.33, '#7a7062'); band(-0.27, 0.27, BALLAST);
      const L = pts[pts.length - 1].s;
      for (let k = 0; k < L * 14; k++) {   // ghiaia
        const p = at(pts, (k * 0.37) % L), q = W(...off(p, (((k * 53) % 9) / 9) * 0.5 - 0.25));
        c.fillStyle = k % 3 ? '#a59a8a' : '#625a4e'; c.fillRect(q[0], q[1], 0.6, 0.5);
      }
      const n = Math.round(L * 7);
      for (let k = 0; k < n; k++) {   // traversine
        const s = (k + 0.5) * L / n, p = at(pts, s - 0.035), q = at(pts, s + 0.035);
        const quad = [W(...off(p, -0.22)), W(...off(q, -0.22)), W(...off(q, 0.22)), W(...off(p, 0.22))];
        fillPts(c, quad, SLEEPER); aline(c, quad[0], quad[3], '#8a6440', 0.8, 0.5);
      }
      const rail = (o, col, al, w) => { c.save(); c.globalAlpha = al; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach((p, k) => { const q = W(...off(p, o)); k ? c.lineTo(...q) : c.moveTo(...q); }); c.stroke(); c.restore(); };
      for (const o of [-0.12, 0.12]) { rail(o + 0.025, '#3a3e44', 0.7, 0.9); rail(o, '#8c939b', 1, 1); rail(o - 0.012, STEEL, 0.5, 1); }
    };

    // ---------- vagoni girati come si vuole: prismi con le facce che si vedono ----------
    const shadeOf = (col, nx, ny) => shadeC(col, -0.2 * (Math.max(0, nx) + (1 - Math.max(0, ny))) / 2 - (ny < 0 || nx < 0 ? 0.08 : 0));
    // pezzo del vagone: da a0 ad a1 lungo la marcia, larghezza w, da z0 a z1 (px); deco(face, Pf) disegna sulla faccia
    const prism = (c, car, a0, a1, w, z0, z1, col, top, deco) => {
      const ca = Math.cos(car.a), sa = Math.sin(car.a);
      const Pw = (a, o, z) => W(car.x + ca * a - sa * o, car.y + sa * a + ca * o, z);
      const faces = [
        { n: [ca, sa], q: [[a1, -w], [a1, w]], id: 'front' },
        { n: [-ca, -sa], q: [[a0, w], [a0, -w]], id: 'back' },
        { n: [-sa, ca], q: [[a1, w], [a0, w]], id: 'right' },
        { n: [sa, -ca], q: [[a0, -w], [a1, -w]], id: 'left' },
      ];
      for (const f of faces) {
        if (f.n[0] + f.n[1] <= 0.001) continue;   // guarda via dallo schermo
        const [[a, o], [b, p]] = f.q;
        fillPts(c, [Pw(a, o, z0), Pw(b, p, z0), Pw(b, p, z1), Pw(a, o, z1)], shadeOf(col, f.n[0], f.n[1]));
        if (deco) deco(f.id, (t, z) => Pw(a + (b - a) * t, o + (p - o) * t, z), f);
      }
      fillPts(c, [Pw(a0, -w, z1), Pw(a1, -w, z1), Pw(a1, w, z1), Pw(a0, w, z1)], top || shadeC(col, 0.15));
      return Pw;
    };
    const band = (P, t0, t1, z0, z1, col) => fillPts(R0, [P(t0, z0), P(t1, z0), P(t1, z1), P(t0, z1)], col);
    let R0 = null;
    const CAR_LEN = 0.92;
    window.drawCar = (c, car, kind, reversed) => {
      R0 = c;
      const h = CAR_LEN / 2, ca = Math.cos(car.a), sa = Math.sin(car.a);
      // ombra
      c.fillStyle = 'rgba(0,0,0,0.18)';
      fillPts(c, [[-h, -0.2], [h, -0.2], [h, 0.2], [-h, 0.2]].map(([a, o]) => W(car.x + ca * a - sa * o + 0.03, car.y + sa * a + ca * o + 0.03, 0)), 'rgba(0,0,0,0.18)');
      // carrelli
      for (const b of [-h + 0.2, h - 0.2]) prism(c, car, b - 0.1, b + 0.1, 0.15, 0, 3, '#2f3136');
      prism(c, car, -h + 0.02, h - 0.02, 0.17, 2.5, 4, '#3b3e44');   // telaio
      if (kind === 'loco') {
        const body = '#b3232d', nose = reversed ? 'back' : 'front';
        prism(c, car, -h + 0.05, h - 0.05, 0.17, 4, 14, body, '#8c949c', (id, P) => {
          if (id === 'left' || id === 'right') {
            band(P, 0.06, 0.94, 4, 5.2, '#f2c230');
            for (let k = 0; k < 6; k++) band(P, 0.22 + k * 0.1, 0.27 + k * 0.1, 7, 12, shadeC(body, -0.25));   // griglie
            const ct = id === 'right' ? (reversed ? 0.1 : 0.84) : (reversed ? 0.84 : 0.1);
            band(P, ct, ct + 0.06, 8.5, 12.5, '#cfe4f2'); band(P, ct + 0.01, ct + 0.05, 9, 12, '#5a7d98');
          }
          if (id === nose) { band(P, 0, 1, 4, 8, '#f2c230'); band(P, 0.1, 0.9, 9, 12.5, '#4d6f8c'); band(P, 0.12, 0.45, 9.5, 12, '#a9c8de'); band(P, 0.06, 0.16, 5.5, 6.8, '#fff6c4'); band(P, 0.84, 0.94, 5.5, 6.8, '#fff6c4'); }
          if (id === (reversed ? 'front' : 'back')) { band(P, 0, 1, 4, 5.5, '#f2c230'); band(P, 0.06, 0.16, 5.5, 6.8, '#d33'); band(P, 0.84, 0.94, 5.5, 6.8, '#d33'); }
        });
        prism(c, car, -0.12, 0.12, 0.1, 14, 16, '#5a6068');   // scarico sul tetto
      } else {
        const body = '#c4c9cf';
        prism(c, car, -h + 0.03, h - 0.03, 0.17, 4, 13, body, '#9aa1a9', (id, P) => {
          if (id === 'left' || id === 'right') {
            band(P, 0.02, 0.98, 4.6, 6.2, '#2d5fa8');
            for (let k = 0; k < 5; k++) { band(P, 0.1 + k * 0.17, 0.22 + k * 0.17, 7.5, 11, '#4c6d8a'); band(P, 0.11 + k * 0.17, 0.16 + k * 0.17, 8, 10.5, '#8fb2cc'); }
          } else { band(P, 0.3, 0.7, 5, 11.5, '#8d949b'); }
        });
        prism(c, car, -h + 0.1, h - 0.1, 0.12, 13, 14.2, '#aab0b7');
      }
    };
    // treno lungo un percorso: la testa a sHead, i vagoni dietro; ogni vagone girato sulla corda tra i carrelli
    window.trainOn = (pts, sHead, kinds) => {
      pts = withS(pts); const cars = []; let s = sHead;
      kinds.forEach((k, i) => {
        const sc = s - CAR_LEN / 2, p = at(pts, sc - 0.3), q = at(pts, sc + 0.3);
        cars.push({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, a: Math.atan2(q.y - p.y, q.x - p.x), kind: k, rev: i > 0 && k === 'loco' });
        s -= CAR_LEN + 0.06;
      });
      return cars;
    };
    window.drawCars = (c, cars) => {
      cars.slice().sort((A, B) => (A.x + A.y) - (B.x + B.y)).forEach(car => drawCar(c, car, car.kind, car.rev));
    };
    // griglia leggera dei tile (per far vedere come la diagonale passa sui tile)
    window.drawGrid = (c, x0, y0, x1, y1) => {
      c.save(); c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 0.6;
      for (let x = x0; x <= x1; x++) { c.beginPath(); c.moveTo(...W(x, y0)); c.lineTo(...W(x, y1)); c.stroke(); }
      for (let y = y0; y <= y1; y++) { c.beginPath(); c.moveTo(...W(x0, y)); c.lineTo(...W(x1, y)); c.stroke(); }
      c.restore();
    };
    // prepara un prato piatto e libero intorno a (40, 40)
    window.clearField = () => {
      for (let y = 22; y < 62; y++) for (let x = 22; x < 62; x++) {
        const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
        t.building = null; if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 1; t.bridge = null; t.main = false;
      }
      vehicles.length = 0; peds.length = 0; game.trains = [];
    };
    window.aimCam = (cx, cy, zi) => {
      cam.zi = zi; const z = zoomLevel();
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
      cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 1 * STEP) * z;
    };
    // il ciclo del gioco ridisegna: il disegno in più va fatto dopo ogni drawFrame
    const DF = drawFrame; window.__ov = null;
    window.drawFrame = function () {
      DF.apply(this, arguments); if (!window.__ov) return;
      const z = zoomLevel(); ctx.save(); ctx.setTransform(z, 0, 0, z, Math.round(cam.x), Math.round(cam.y));
      const DT = DETAIL; DETAIL = true; window.__ov(ctx); DETAIL = DT; ctx.restore();
    };
    window.aimPts = (lists, zi) => {   // centra la camera sul centro dei percorsi
      let a = 1e9, b = -1e9, c2 = 1e9, d = -1e9;
      for (const l of lists) for (const p of l) { const sx = p.x - p.y, sy = p.x + p.y; a = Math.min(a, sx); b = Math.max(b, sx); c2 = Math.min(c2, sy); d = Math.max(d, sy); }
      const sx = (a + b) / 2, sy = (c2 + d) / 2; aimCam((sx + sy) / 2, (sy - sx) / 2, zi);
    };
    window.overlay = fn => { window.__ov = fn; requestDraw(); drawFrame(); };
  });

  const shots = [];
  const shot = async (name, label) => { await page.waitForTimeout(250); await page.evaluate(() => drawFrame()); const b = await page.screenshot(); fs.writeFileSync(path.join(OUT, name), b); shots.push({ b: b.toString('base64'), label }); };

  // 1) ADESSO: il binario del gioco con la curva di 90 gradi in un tile
  await page.evaluate(() => {
    clearField(); game.rotation = 0; game.tool = 'hand'; game.hover = null; game.selected = null;
    for (let x = 34; x <= 41; x++) setPath(x, 37, 'rail');
    for (let y = 38; y <= 45; y++) setPath(41, y, 'rail');
    game.elecVer = (game.elecVer || 0) + 1; aimCam(39, 39.5, 4);
    overlay(c => {});
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => overlay(c => {}));
  await shot('1-adesso.png', 'ADESSO: curva di 90° dentro un solo tile');

  // 2) PROPOSTA: la stessa svolta fatta con due curve da 45° e un tratto in diagonale (+ treno sulla curva)
  await page.evaluate(() => {
    clearField();
    const pth = PATHB(33, 37.5, 0).straight(3).turn(45, 2.4).straight(2.8).turn(45, 2.4).straight(3).pts;
    aimPts([pth], 4);
    overlay(c => {
      drawGrid(c, 30, 32, 50, 50);
      drawTrack(c, pth.slice());
      drawCars(c, trainOn(pth.slice(), 6.6, ['loco', 'coach', 'coach', 'loco']));
    });
  });
  await shot('2-proposta-45.png', 'PROPOSTA: due curve da 45° con un tratto in diagonale');

  // 3) PROPOSTA: le due diagonali (una sembra verticale sullo schermo, l'altra orizzontale) e uno spostamento a S
  await page.evaluate(() => {
    clearField();
    // diagonale "verticale" sullo schermo: da +u gira a 45° verso +v e torna dritto (spostamento a S)
    const a = PATHB(32, 34.5, 0).straight(2).turn(45, 2.4).straight(4).turn(-45, 2.4).straight(2).pts;
    // diagonale "orizzontale" sullo schermo: da +u gira a 45° verso -v e torna dritto
    const b = PATHB(33, 46.5, 0).straight(2).turn(-45, 2.4).straight(4).turn(45, 2.4).straight(2).pts;
    aimPts([a, b], 3);
    overlay(c => {
      drawGrid(c, 26, 26, 56, 56);
      drawTrack(c, a.slice()); drawTrack(c, b.slice());
      drawCars(c, [...trainOn(a.slice(), 7.2, ['loco', 'coach', 'coach', 'loco']), ...trainOn(b.slice(), 7.6, ['loco', 'coach', 'coach', 'loco'])]);
    });
  });
  await shot('3-diagonali.png', 'PROPOSTA: le due diagonali e gli spostamenti a S');

  // 4) da vicino: il treno sulla curva da 45°
  await page.evaluate(() => {
    clearField();
    const pth = PATHB(33, 37.5, 0).straight(3).turn(-45, 2.4).straight(4).turn(45, 2.4).straight(3).pts;
    aimPts([pth], 4);
    overlay(c => {
      drawGrid(c, 30, 30, 50, 50);
      drawTrack(c, pth.slice());
      drawCars(c, trainOn(pth.slice(), 7.4, ['loco', 'coach', 'coach', 'loco']));
    });
  });
  await shot('4-da-vicino.png', 'PROPOSTA da vicino: il treno sulla curva e sulla diagonale');

  const html = '<body style="margin:0;background:#222;display:grid;grid-template-columns:1100px 1100px;gap:4px">' +
    shots.map(s => `<div style="position:relative"><img src="data:image/png;base64,${s.b}"><span style="position:absolute;left:10px;top:8px;color:#fff;font:bold 22px sans-serif;background:#000a;padding:4px 10px">${s.label}</span></div>`).join('') + '</body>';
  const p2 = await browser.newPage({ viewport: { width: 2204, height: 1444 } });
  await p2.setContent(html);
  await p2.screenshot({ path: path.join(OUT, 'diagonale.png') });
  if (errs.length) console.log('ERRORI:', errs);
  console.log(path.join(OUT, 'diagonale.png'));
  await browser.close();
})();

// PROPOSTA (solo da vedere, non è nel gioco): fermata del bus integrata nella strada.
// A = pensilina stretta sul marciapiede, segnaletica gialla e scritta BUS sulla corsia, il bus si ferma in corsia.
// B = golfo per il bus: il marciapiede rientra, il bus si ferma fuori dalla corsia, banchina con la pensilina grande.
// Ognuna con la strada lungo x e lungo y. Uso: NODE_PATH=... node tools/dev/busstop-road-proposal.js foto.png [zoom]
const path = require('path');
const { chromium } = require('playwright');
const [OUT = '/home/claude/shots/fermata-strada.png', ZI = '4'] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 700, height: 460 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    window.TCACHE_OFF = true; window.BCACHE_OFF = true;
  });
  const shots = [];
  for (const [variant, along] of [['A', 'x'], ['B', 'x'], ['A', 'y'], ['B', 'y']]) {
    await page.evaluate(([variant, along, zi]) => {
      const X0 = 40, Y0 = 40, H = 3;
      for (let y = Y0 - 6; y < Y0 + 8; y++) for (let x = X0 - 6; x < X0 + 8; x++) {
        const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
        t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = H;
      }
      // strada di 7 tile; la fermata sta sui tile 2 e 3, sul lato davanti (verso chi guarda)
      const W = (a, s) => along === 'x' ? [X0 - 2 + a, Y0 + 1 - s] : [X0 + 1 - s, Y0 - 2 + a];
      for (let a = 0; a < 7; a++) { const [x, y] = W(a, 0); useTool('road', Math.floor(x), Math.floor(y)); }
      // case dietro la strada per l'ambiente
      for (const a of (variant === 'B' ? [4, 6] : [0, 4, 6])) { const [x, y] = W(a, 2); game.lookNext = game.lookNext || {}; game.lookNext.house = 1 + (a % 4); useTool('house', Math.floor(x), Math.floor(y)); }
      for (const a of [0.5, 5.5]) { const [x, y] = W(a, -0.5); game.map[Math.floor(y)][Math.floor(x)].tree = true; }
      vehicles.length = 0; peds.length = 0;
      game.rotation = 0; cam.zi = zi; const z = zoomLevel();
      const [cx, cy] = W(2, 0.6);
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
      cam.y = view.h / 2 - ((cx + cy) * TH / 2 - H * STEP - 6) * z;
      game.hover = null; game.tool = 'hand'; game.selected = null;
      // ---- disegno della proposta sopra ogni fotogramma, con la stessa camera ----
      // nella B il marciapiede della proposta passerebbe sopra i lampioni del gioco: li spengo
      if (!window.__lamps) window.__lamps = drawStreetLamps;
      drawStreetLamps = variant === 'B' ? () => {} : window.__lamps;
      if (!window.__wrapped) { const orig = drawFrame; drawFrame = function () { orig.apply(this, arguments); if (window.__ov) window.__ov(); }; window.__wrapped = true; }
      window.__ov = () => {
      const z = zoomLevel();
      const c = ctx; c.save(); c.setTransform(z, 0, 0, z, Math.round(cam.x), Math.round(cam.y));
      const P = (a, s, hz = 0) => { const [x, y] = W(a, s); return iso(0, 0, x, y, H + hz / STEP); };
      const fill = (pts, col) => { c.fillStyle = col; c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill(); };
      const ln = (p, q, col, w) => { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); c.lineTo(q[0], q[1]); c.stroke(); };
      const quad = (a0, s0, a1, s1, hz, col) => fill([P(a0, s0, hz), P(a1, s0, hz), P(a1, s1, hz), P(a0, s1, hz)], col);
      // prisma in coordinate locali (a lungo la strada, s di traverso) con le sole facce che si vedono
      // prisma in coordinate locali con le sole facce che si vedono: quella a s0 (verso la strada) e la testa a1
      const prism = (a0, s0, a1, s1, z0, z1, col) => {
        fill([P(a0, s0, z0), P(a1, s0, z0), P(a1, s0, z1), P(a0, s0, z1)], col.f);
        fill([P(a1, s0, z0), P(a1, s1, z0), P(a1, s1, z1), P(a1, s0, z1)], col.s);
        fill([P(a0, s0, z1), P(a1, s0, z1), P(a1, s1, z1), P(a0, s1, z1)], col.t);
      };
      const SWU = SW_UP;
      // lettere B U S dipinte a terra (blocchi), leggibili lungo la strada
      const letters = (a0, s0, s1, col) => {
        const h = s1 - s0, w = h * 0.55, g = w * 0.35, t = h * 0.16;
        const L = 3 * w + 2 * g, fx = x => along === 'x' ? a0 + x : a0 + L - x, fy = y => s1 - y;   // girate: si leggono da chi guarda
        const R = (x0, y0, x1, y1) => quad(fx(x0), fy(y0), fx(x1), fy(y1), 0.02, col);
        // B
        R(0, 0, t, h); R(0, 0, w * 0.85, t); R(0, h / 2 - t / 2, w * 0.85, h / 2 + t / 2); R(0, h - t, w * 0.85, h); R(w * 0.85 - t, 0, w * 0.85, h);
        let o = w + g;   // U
        R(o, 0, o + t, h); R(o + w - t, 0, o + w, h); R(o, h - t, o + w, h);
        o += w + g;      // S
        R(o, 0, o + w, t); R(o, 0, o + t, h / 2); R(o, h / 2 - t / 2, o + w, h / 2 + t / 2); R(o + w - t, h / 2, o + w, h); R(o, h - t, o + w, h);
      };
      const glass = { f: 'rgba(170,215,235,0.5)', s: 'rgba(140,190,215,0.5)', t: 'rgba(200,230,245,0.6)' };
      const steel = { f: '#6a7078', s: '#555a62', t: '#8a9098' };
      const roofC = { f: '#2f55b0', s: '#24448e', t: '#dfe4ea' };
      const benchC = { f: '#8a5a32', s: '#6b4424', t: '#b07a48' };
      const ped = (a, s, hz, k) => { const [x, y] = W(a, s); const p = newPed([[x, y], [x + (along === 'x' ? 0 : -1) * 0.01, y + (along === 'x' ? -0.01 : 0)]]);
        Object.assign(p, { shirt: ['#d8443a', '#3f6fd9', '#f2c230', '#3f8a4a'][k % 4], hairStyle: k % 6, bag: k % 2 === 0, step: 0, dog: null });
        p.pos = { mx: x, my: y, h: H + hz / STEP }; drawPed(c, p); };
      // il bus va nella corsia dalla parte della fermata (si guida a destra: con la strada lungo x va verso -x)
      const bus = (a, s) => { const [x, y] = W(a, s), d = along === 'x' ? [-1, 0] : [0, 1];
        drawVehicle(c, { kind: 'bus', calm: true, pos: { mx: x, my: y, h: H }, pts: [[x, y], [x + d[0], y + d[1]]], seg: 0 }); };
      const sign = (a, s, hz) => { const p = P(a, s, hz), q = P(a, s, hz + 14);
        ln(p, q, '#6a7078', 0.9); c.fillStyle = '#ffd34d'; c.fillRect(q[0] - 1.5, q[1] + 3, 3, 4);
        c.fillStyle = '#fff'; c.beginPath(); c.arc(q[0], q[1] - 1, 2.6, 0, 7); c.fill(); c.fillStyle = '#2f55b0'; c.beginPath(); c.arc(q[0], q[1] - 1, 2.2, 0, 7); c.fill();
        c.fillStyle = '#fff'; c.fillRect(q[0] - 1.3, q[1] - 2.2, 2.6, 1.8); c.fillStyle = '#2f55b0'; c.fillRect(q[0] - 1, q[1] - 1.9, 2, 0.6); };

      // Coordinate: a lungo la strada, s di traverso. Il tile della strada va da s = -1 (davanti) a s = 0 (dietro);
      // marciapiede dietro da s = -SW a 0; corsia dalla parte della fermata centrata a s = -0.3. La fermata sta dietro (s > 0).
      const pave = '#cfcbc0', paveSide = { f: '#a9a397', s: '#968f83', t: pave };
      if (variant === 'A') {
        // A: il bus si ferma nella sua corsia; zigzag giallo e BUS sulla corsia, cordolo giallo;
        // la pensilina sta su una piazzola lastricata attaccata al marciapiede
        quad(1.15, -0.01, 2.85, 0.34, SWU, pave);
        fill([P(2.85, -0.01, 0), P(2.85, 0.34, 0), P(2.85, 0.34, SWU), P(2.85, -0.01, SWU)], paveSide.s);
        for (let k = 1; k < 6; k++) ln(P(1.15 + k * 0.283, -0.01, SWU), P(1.15 + k * 0.283, 0.34, SWU), '#b9b5aa', 0.4);
        const zz = []; for (let k = 0; k <= 16; k++) zz.push(P(1.1 + k * 0.1125, k % 2 ? -0.2 : -0.16, 0.05));
        c.strokeStyle = '#f2c230'; c.lineWidth = 0.9; c.beginPath(); zz.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.stroke();
        ln(P(1.1, -0.42, 0.05), P(2.9, -0.42, 0.05), '#f2c230', 0.7);
        letters(3.05, -0.43, -0.2, '#f2c230');
        fill([P(1.1, -SW, 0), P(2.9, -SW, 0), P(2.9, -SW, SWU), P(1.1, -SW, SWU)], '#f2c230');   // cordolo giallo
        // pensilina: vetro dietro, pali, pannello, panchina, gente, tetto
        prism(1.5, 0.27, 2.5, 0.29, SWU, SWU + 10, glass);
        for (const a of [1.47, 2.5]) prism(a, 0.27, a + 0.03, 0.3, SWU, SWU + 11.5, steel);
        prism(1.47, 0.08, 1.5, 0.27, SWU, SWU + 10, { f: '#f4f6f8', s: '#5ab0e8', t: '#f4f6f8' });
        prism(1.75, 0.2, 2.3, 0.25, SWU + 2.5, SWU + 3.3, benchC);
        ped(1.85, 0.16, SWU, 1); ped(2.2, 0.12, SWU, 3);
        for (const a of [1.47, 2.5]) prism(a, 0.06, a + 0.03, 0.09, SWU, SWU + 11.5, steel);
        prism(1.42, 0.03, 2.58, 0.33, SWU + 11.5, SWU + 12.8, roofC);
        sign(2.72, 0.04, SWU); ped(2.65, 0.03, SWU, 2);
        bus(2.0, -0.3);
      } else {
        // B: golfo — il marciapiede rientra nel tile dietro: il bus si ferma fuori dalla corsia;
        // dietro il golfo una banchina rialzata con la pensilina grande
        const B0 = 0.9, B1 = 3.1, IN = 0.24, PL = 2.4;
        // marciapiede lastricato tutto intorno al golfo (si unisce a quello della strada e arriva dietro la banchina)
        const A0 = 0.2, A1 = 3.8, SB = 1.0;
        quad(A0, -SW, A1, SB, SWU, pave);
        for (let k = 1; k < 13; k++) ln(P(A0 + k * 0.277, 0, SWU), P(A0 + k * 0.277, SB, SWU), '#b9b5aa', 0.4);
        for (const v of [0.33, 0.66]) ln(P(A0, v, SWU), P(A1, v, SWU), '#b9b5aa', 0.4);
        fill([P(A1, -SW, 0), P(A1, SB, 0), P(A1, SB, SWU), P(A1, -SW, SWU)], paveSide.s);
        // asfalto del golfo e cordoli che rientrano (fianco del marciapiede verso il bus)
        fill([P(0.5, -SW, 0.01), P(B0, IN, 0.01), P(B1, IN, 0.01), P(3.5, -SW, 0.01)], '#5f6268');
        fill([P(0.5, -SW, 0), P(B0, IN, 0), P(B0, IN, SWU), P(0.5, -SW, SWU)], '#a9a397');
        fill([P(B1, IN, 0), P(3.5, -SW, 0), P(3.5, -SW, SWU), P(B1, IN, SWU)], '#968f83');
        ln(P(0.5, -SW, SWU), P(B0, IN, SWU), '#f4f2ec', 0.7); ln(P(B1, IN, SWU), P(3.5, -SW, SWU), '#f4f2ec', 0.7);
        const dash = (a0, s0, a1, s1) => { for (let k = 0; k < 10; k += 2) ln(P(a0 + (a1 - a0) * k / 10, s0 + (s1 - s0) * k / 10, 0.05), P(a0 + (a1 - a0) * (k + 1) / 10, s0 + (s1 - s0) * (k + 1) / 10, 0.05), '#ffffff', 0.7); };
        dash(0.5, -SW, B0, -SW); dash(B0, -SW, B1, -SW); dash(B1, -SW, 3.5, -SW);
        letters(2.62, -0.1, 0.18, '#f2c230');
        // banchina rialzata dietro il golfo
        quad(B0, IN, B1, 0.95, PL, '#d6d1c5');
        for (let k = 1; k < 8; k++) ln(P(B0 + k * 0.275, IN, PL), P(B0 + k * 0.275, 0.95, PL), '#bfbaae', 0.4);
        fill([P(B0, IN, 0), P(B1, IN, 0), P(B1, IN, PL), P(B0, IN, PL)], '#9a9488');     // cordolo verso il bus
        fill([P(B1, IN, SWU), P(B1, 0.95, SWU), P(B1, 0.95, PL), P(B1, IN, PL)], '#8a8478');
        ln(P(B0, IN, PL), P(B1, IN, PL), '#f4f2ec', 0.9);
        quad(B0, IN + 0.05, B1, IN + 0.1, PL + 0.02, '#f2c230');                     // fascia tattile
        const Z = PL;
        { const tp = P(B0 + 0.18, 0.75, Z); c.fillStyle = '#5a3d2b'; c.fillRect(tp[0] - 0.5, tp[1] - 6, 1, 6); c.fillStyle = '#4f9a3e'; c.beginPath(); c.arc(tp[0], tp[1] - 8, 4, 0, 7); c.fill(); c.fillStyle = '#62ad4c'; c.beginPath(); c.arc(tp[0] - 1.2, tp[1] - 9.2, 2.2, 0, 7); c.fill(); }
        prism(1.35, 0.8, 2.85, 0.82, Z, Z + 10, glass);                               // vetro dietro
        for (const a of [1.32, 2.85]) prism(a, 0.8, a + 0.03, 0.83, Z, Z + 11.5, steel);
        prism(1.32, 0.5, 1.35, 0.8, Z, Z + 10, { f: '#f4f6f8', s: '#5ab0e8', t: '#f4f6f8' });   // pannello col manifesto
        prism(1.7, 0.7, 2.5, 0.76, Z + 2.5, Z + 3.3, benchC);
        ped(1.85, 0.66, Z, 1); ped(2.3, 0.6, Z, 2);
        for (const a of [1.32, 2.85]) prism(a, 0.48, a + 0.03, 0.51, Z, Z + 11.5, steel);
        prism(2.4, 0.47, 2.7, 0.5, Z + 7.5, Z + 9.5, { f: '#2a2d33', s: '#1e2126', t: '#3a3e45' });   // tabellone
        { for (let k = 0; k < 4; k++) { const p = P(2.44 + k * 0.06, 0.47, Z + 8.6); c.fillStyle = k === 3 ? '#7aff8a' : '#ffb020'; c.fillRect(p[0] - 0.4, p[1] - 0.4, 0.8, 0.8); } }
        prism(1.25, 0.45, 2.95, 0.86, Z + 11.5, Z + 12.8, roofC);
        ped(2.95, 0.36, Z, 3); ped(1.1, 0.4, Z, 4);
        sign(3.0, 0.3, Z);
        bus(2.0, 0.04);
      }
      c.restore();
      c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(6, 6, 330, 24); c.fillStyle = '#fff'; c.font = 'bold 15px sans-serif';
      c.fillText(variant === 'A' ? 'A - Fermata sul marciapiede' : 'B - Golfo con la banchina', 12, 23);
      };
      requestDraw(); drawFrame();
    }, [variant, along, +ZI]);
    await page.waitForTimeout(100);
    shots.push((await page.screenshot()).toString('base64'));
  }
  const data = await page.evaluate(async (shots) => {
    const imgs = await Promise.all(shots.map(s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; })));
    const W = imgs[0].width, H = imgs[0].height, cv = document.createElement('canvas'); cv.width = W * 2 + 4; cv.height = H * 2 + 4;
    const g = cv.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, cv.width, cv.height);
    imgs.forEach((im, k) => g.drawImage(im, (k % 2) * (W + 4), Math.floor(k / 2) * (H + 4)));
    return cv.toDataURL();
  }, shots);
  require('fs').writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64'));
  if (errs.length) console.log(errs.join('\n'));
  console.log(OUT);
  await browser.close();
})();

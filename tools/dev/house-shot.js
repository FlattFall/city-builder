// Foto di un quartiere con tutte le case (casetta, case del centro, case medie, condomini) tra le strade.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/house-shot.js foto.png [zoomIndex] [W] [H] [rotazione]
// HOUR=21 = alle 21 (giorno e notte, daynight.js; le case hanno abitanti così le finestre si accendono)
const path = require('path');
const { chromium } = require('playwright');
const [out = '/home/claude/shots/case.png', zi = '3', W = '1400', H = '900', rot = '0'] = process.argv.slice(2);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +W, height: +H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(([zi, rot, PEDS_ON, HOUR]) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    const x0 = 30, y0 = 30, N = 24;
    for (let y = y0; y < y0 + N; y++) for (let x = x0; x < x0 + N; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    const line = (ax, ay, bx, by) => { const p = planRoadLine('road', { x: ax, y: ay }, { x: bx, y: by }); if (p) buildRoadLine(p); };
    for (const y of [4, 9, 15, 21]) line(x0 + 1, y0 + y, x0 + 22, y0 + y);
    for (const x of [1, 8, 15, 22]) line(x0 + x, y0 + 1, x0 + x, y0 + 22);
    game.rotation = rot;
    const put = (kind, look, x, y) => { game.lookNext = game.lookNext || {}; game.lookNext[kind] = look; useTool(kind, x0 + x, y0 + y); };
    // casette e case del centro lungo le vie
    [[2, 3], [3, 3], [4, 3], [5, 3], [6, 3], [7, 3], [9, 3], [10, 3], [11, 3], [12, 3], [13, 3], [14, 3]].forEach(([x, y], i) => put('house', i % 5, x, y));
    [[2, 8], [3, 8], [4, 8], [5, 8], [6, 8], [7, 8]].forEach(([x, y], i) => put('house', (i + 2) % 5, x, y));
    put('houseMid', 0, 9, 7); put('houseMid', 1, 11, 7); put('houseMid', 2, 13, 7);
    put('houseMid', 3, 16, 7); [[18, 8], [19, 8], [20, 8], [21, 8]].forEach(([x, y], i) => put('house', i, x, y));
    put('condoPop', 0, 2, 12); put('condoPop', 1, 5, 12); put('condoLux', 0, 9, 12); put('condoLux', 1, 12, 12);
    put('shopHouse', 0, 16, 14); put('shopHouse', 1, 17, 14); put('shopCorner', 2, 18, 13); put('houseMid', 1, 20, 13);
    vehicles.length = 0; peds.length = 0;
    if (PEDS_ON) {   // PEDS=1: passanti finti sui marciapiedi delle vie (per vedere come sono in città)
      let seed = 3; Math.random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      for (const y of [4, 9, 15]) for (let x = 2; x < 22; x += 2) { const e = game.map[y0 + y][x0 + x].elev, side = (x % 4 ? 0.12 : 0.88), dir = x % 4 ? 1 : -1;
        const p = newPed([[x0 + x + 0.5, y0 + y + side, e, 1, 0], [x0 + x + 0.5 + dir, y0 + y + side, e, 1, 0]]); p.step = x; peds.push(p); }
      for (const x of [8, 15]) for (let y = 2; y < 22; y += 3) { const e = game.map[y0 + y][x0 + x].elev, side = (y % 2 ? 0.12 : 0.88);
        const p = newPed([[x0 + x + side, y0 + y + 0.5, e, 1, 0], [x0 + x + side, y0 + y + 1.5, e, 1, 0]]); p.step = y; peds.push(p); }
    }
    cam.zi = zi; const z = zoomLevel(), cx = x0 + 11, cy = y0 + 9;
    cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
    cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
    game.hover = null; game.tool = 'hand'; game.selected = null;
    if (HOUR != null) { game.dayT = HOUR / 24 * DAY.len; game.speed = 0; for (const b of game.buildings.values()) if (isHome(b)) b.residents = 3; }
    requestDraw(); drawFrame();
  }, [+zi, +rot, !!process.env.PEDS, process.env.HOUR != null ? +process.env.HOUR : null]);
  await page.waitForTimeout(process.env.HOUR ? 1500 : 300);   // di notte le finestre si accendono in pochi fotogrammi
  await page.screenshot({ path: out });
  if (errs.length) console.log('ERRORI:', errs.slice(0, 5));
  console.log(out);
  await browser.close();
})();

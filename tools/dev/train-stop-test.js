// Il treno alla fermata: dove si ferma la locomotiva rispetto alla banchina (deve arrivare in fondo),
// e con le locomotive moderne (diesel, alta velocità) la seconda locomotiva in coda.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/train-stop-test.js [cartella-foto] [locomotiva]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const dir = process.argv[2] || '/home/claude/shots/treno';
const LOCO = process.argv[3] || 'diesel';
(async () => {
  fs.mkdirSync(dir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 640 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  let ok = true;
  const check = (c, m) => { console.log((c ? 'OK   ' : 'FALLITO ') + m); if (!c) ok = false; };
  const setup = await page.evaluate((LOCO) => {
    MAIN_GRADE.on = false; newGame(4242, 128); MAIN_GRADE.on = true;   // la mappa di sempre (principale di prima): qui si spiana e si costruisce in posti fissi
    unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    if (typeof WASTE !== 'undefined') WASTE.minPop = 1e9;
    const x0 = 20, y0 = 20;
    for (let y = y0 - 4; y < y0 + 16; y++) for (let x = x0 - 4; x < x0 + 40; x++) {
      const t = game.map[y][x]; if (t.building) removeBuilding(t.building);
      if (t.path) setPath(x, y, null); t.field = false; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null; t.main = false;
    }
    resetBridges();
    const wire = LOCO === 'highspeed' ? 'railEl' : 'rail';
    const p = planRoadLine(wire, { x: x0, y: y0 + 10 }, { x: x0 + 34, y: y0 + 10 }); buildRoadLine(p);
    game.rotation = 0;
    useTool('trainStation', x0 + 2, y0 + 8); useTool('trainStation', x0 + 28, y0 + 8);
    game.rotation = 2; useTool('trainDepot', x0 + 14, y0 + 11);
    const sa = game.map[y0 + 8][x0 + 2].building, sb = game.map[y0 + 8][x0 + 28].building, dp = game.map[y0 + 11][x0 + 14].building;
    for (const b of [sa, sb, dp]) b.workers = jobsOf(b);
    closeDepot && closeDepot();
    const wag = LOCO === 'highspeed' ? ['coachHs', 'coachHs'] : ['coach', 'boxcar'];
    game.trains.push({ id: 1, num: 1, depot: dp.id, loco: LOCO, wagons: wag, stops: [sa.id, sb.id], target: 0 });
    return { a: stopTilesOf(sa, 'rail', LOCO === 'highspeed').map(([x, y]) => x), b: stopTilesOf(sb, 'rail', LOCO === 'highspeed').map(([x, y]) => x), y: y0 + 10 };
  }, LOCO);
  // gira finché il treno si è fermato a tutte e due le stazioni (e poi di nuovo alla prima)
  const res = await page.evaluate(() => {
    const out = [];
    let last = null;
    for (let k = 0; k < 4000 && out.length < 3; k++) {
      simUpdate(0.1);
      const t = game.trains[0], r = TRAIN_RUN.get(t.id);
      if (!r) continue;
      if (r.state === 'dwell' && last !== 'dwell') {
        const head = trainAt(r, r.S), tail = trainAt(r, r.S - trainLen(t));
        out.push({ stop: r.stopId, head: [head.mx, head.my], tail: [tail.mx, tail.my], order: r.order.map(o => o.type) });
      }
      last = r.state;
    }
    return out;
  });
  for (const d of res) {
    const tiles = d.stop === res[0].stop ? setup.a : setup.b, lo = Math.min(...tiles), hi = Math.max(...tiles) + 1;
    const hx = d.head[0], tx = d.tail[0], toEnd = hx > tx ? hi - hx : hx - lo;
    check(toEnd <= 0.6 && Math.min(hx, tx) >= lo - 0.05 && Math.max(hx, tx) <= hi + 0.05, `fermo alla stazione (banchina x ${lo}..${hi}): testa ${hx.toFixed(2)}, coda ${tx.toFixed(2)}, dalla testa alla fine della banchina ${toEnd.toFixed(2)} tile; ${d.order.join(', ')}`);
  }
  check(res.length >= 3, 'il treno ha fatto andata e ritorno (' + res.length + ' fermate)');
  // foto del treno fermo alla prima stazione
  for (const zi of [4]) {
    await page.evaluate(zi => {
      const t = game.trains[0], r = TRAIN_RUN.get(t.id);
      for (let k = 0; k < 4000; k++) { simUpdate(0.1); if (r.state === 'dwell') break; }
      const h = trainAt(r, r.S);
      cam.zi = zi; const z = zoomLevel(), cx = h.mx - 1.2, cy = h.my - 1.5;
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
      game.speed = 0; game.tool = 'hand'; game.hover = null; requestDraw(); drawFrame();
    }, zi);
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(dir, `treno-${LOCO}.png`) });
  }
  if (errs.length) { console.log('ERRORI:', errs.slice(0, 3)); ok = false; }
  console.log(ok ? 'TUTTO OK' : 'QUALCOSA NON VA');
  await browser.close();
})();

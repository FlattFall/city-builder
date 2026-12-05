// Foto di un treno sulla salita di un ponte dei binari (controllo del treno inclinato).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/train-ramp-shot.js [cartella] [zoom]
const path = require('path');
const { chromium } = require('playwright');
const dir = process.argv[2] || '/home/claude/shots/rampa', ZI = +(process.argv[3] || 5);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  require('fs').mkdirSync(dir, { recursive: true });
  for (const [name, horiz] of [['u', true], ['v', false]]) {
    await page.evaluate((horiz) => {
      newGame(4242, 128); unlockAll(); game.started = true; closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e9;
      ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;
      const x0 = 20, y0 = 20, A = (i, j) => horiz ? { x: x0 + i, y: y0 + j } : { x: x0 + j, y: y0 + i };
      for (let y = y0 - 2; y < y0 + 34; y++) for (let x = x0 - 2; x < x0 + 34; x++) {
        const t = game.map[y][x]; if (t.building) removeBuilding(t.building);
        if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.bridge = null;
      }
      resetBridges();
      for (let j = 0; j <= 14; j++) { const p = A(14, j); useTool('road', p.x, p.y); }
      const PL = planRoadLine('railEl', A(0, 8), A(28, 8)); buildRoadLine(PL); window.__pl = [PL.ok, PL.msg, PL.bridges.length, game.bridges.size];
      game.rotation = horiz ? 0 : 1;
      const sa = A(1, 6), sb = A(24, 6);
      let ok1 = useTool('trainStation', horiz ? sa.x : x0 + 9, horiz ? sa.y : y0 + 1);
      let ok2 = useTool('trainStation', horiz ? sb.x : x0 + 9, horiz ? sb.y : y0 + 24);
      game.rotation = 2;
      const dp = horiz ? useTool('trainDepot', x0 + 6, y0 + 9) : (game.rotation = 3, useTool('trainDepot', x0 + 5, y0 + 4));
      const st = [...game.buildings.values()].filter(b => b.kind === 'trainStation'), d = [...game.buildings.values()].find(b => b.kind === 'trainDepot');
      closeDepot();
      game.trains.push({ id: 1, num: 1, depot: d.id, loco: 'highspeed', wagons: ['coachHs', 'coachHs'], stops: st.map(b => b.id), target: 0 });
      const B0 = st[1], ex = depotExit(d); window.__dbg = { ex: [ex.rx, ex.ry], bt: [...game.bridges.values()].map(b => [b.x0, b.y0, b.d, b.n, b.path]), r1: !!trainRoute([ex.rx, ex.ry, 0], null, stopTilesOf(B0, 'rail', true), 'rail', true), r2: !!trainRoute([ex.rx, ex.ry, 0], null, stopTilesOf(B0, 'rail'), 'rail', false), col: [...Array(29).keys()].map(i => (game.map[y0 + i][x0 + 8].path || '-')[4] || 'r').join('') };
      window.__info = { dbg: window.__dbg, pl: window.__pl, st: st.length, d: !!d, net: d && depotNet(d) };
    }, horiz);
    const info = await page.evaluate(() => window.__info);
    // aspetta che un vagone sia a metà della salita
    const found = await page.evaluate(() => {
      for (let i = 0; i < 4000; i++) {
        simUpdate(0.1);
        const L = trainDrawList();
        const c = L.find(c => c.rpos.layer && Math.abs(c.rpos.h - Math.round(c.rpos.h)) > 0.3 && c.rpos.h > 3.5 && c.rpos.h < 4.6);
        if (c) { window.__car = c.rpos; return { i, h: c.rpos.h }; }
      }
      const r = TRAIN_RUN.get(1); return { none: true, st: r && r.state, msg: r && r.msg, stops: game.trains[0].stops.map(id => stopTilesOf(game.buildings.get(id), 'rail').length) };
    });
    console.log(name, JSON.stringify(info), JSON.stringify(found));
    await page.evaluate((ZI) => {
      const p = window.__car || { mx: 30, my: 30, h: 3 };
      cam.zi = ZI; const z = zoomLevel(); cam.x = view.w / 2 - (p.mx - p.my) * TW / 2 * z; cam.y = view.h / 2 - ((p.mx + p.my) * TH / 2 - p.h * STEP) * z;
      closeDepot(); game.tool = 'hand'; game.speed = 0; window.__noIcons = true; requestDraw(); drawFrame();
    }, ZI);
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(dir, 'rampa-' + name + '.png') });
  }
  if (errs.length) console.log('ERRORI', errs.slice(0, 3));
  await browser.close();
})();

// Foto delle navi nel gioco vero (16/12, l'utente: "le navi sono un po' piccole"): mare con porto, porto di pesca
// e piattaforma, una petroliera dalla piattaforma al porto e una portacontainer tra i due porti; foto a più momenti.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/ship-scene.js cartella [zoom] [secondi,secondi,...]
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const out = process.argv[2] || '/tmp/ships', Z = +(process.argv[3] || 3), TIMES = (process.argv[4] || '6,14,24,40').split(',').map(Number);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 760) } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noDayNight = true; window.__noGoals = true; window.__noIcons = true; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n')[1]));
  await page.addInitScript(([cx, cy]) => { window.__CX = cx; window.__CY = cy; }, [process.env.CX || 48, process.env.CY || 72]);
  await page.goto('file://' + path.resolve(__dirname, '../../index.html')); await page.waitForTimeout(300);
  console.log(await page.evaluate(() => {
    newGame(5, 128); unlockAll(); game.started = true; closeMenu(); game.money = 1e9; game.speed = 0;
    oilAt = () => 1; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; WATER.required = false;
    const SY = 70;
    for (let y = 30; y < 128; y++) for (let x = 0; x < 128; x++) { const t = game.map[y][x]; if (t.building || t.bridge) continue; if (t.path) setPath(x, y, null); Object.assign(t, { field: null, tree: false }); if (y >= SY) { t.type = T.WATER; t.elev = 0; } else { t.type = T.GRASS; t.elev = 1; } }
    game.terrVer = (game.terrVer || 0) + 1; recount();
    for (let x = 20; x <= 100; x++) useTool('road', x, SY - 4);
    game.rotation = 2;
    const p1 = useTool('port', 30, SY - 2), p2 = useTool('port', 62, SY - 2), fy = useTool('fishery', 46, SY - 2);
    game.rotation = 0; const op = useTool('oilPlatform', 44, SY + 9);
    const B = k => [...game.buildings.values()].filter(b => b.kind === k);
    const [P1, P2] = B('port'), O = B('oilPlatform')[0], F = B('fishery')[0];
    for (const b of game.buildings.values()) b.workers = jobsOf(b) || 0;
    window.staffOf = () => 1;
    initEconomy(O); O.store.crude = 200; initEconomy(P1); P1.store.wheat = 200;
    sendByShip(O, P1, 'crude', 60); sendByShip(P1, P2, 'wheat', 60);
    window.__S = { P1, P2, O, F }; return [p1.msg, p2.msg, fy.msg, op.msg];
  }));
  let t = 0;
  for (const T of TIMES) {
    await page.evaluate(([dt, Z]) => { for (let i = 0; i < dt * 10; i++) { for (const b of game.buildings.values()) b.workers = jobsOf(b) || 0; simUpdate(0.1); } cam.zi = Z; const z = zoomLevel(), cx = +(window.__CX || 48), cy = +(window.__CY || 72); cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2) * z); drawFrame(); }, [T - t, Z]);
    t = T;
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(out, 'navi-' + String(T).padStart(3, '0') + '.png') });
  }
  console.log('errori', errs.slice(0, 4));
  await browser.close();
})();

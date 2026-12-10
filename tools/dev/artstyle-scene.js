// Prova "3 stili grafici" (10/12 notte, richiesta dell'utente: non l'architettura ma proprio come è disegnato il gioco).
// Fa la foto di una scena vera del gioco (case, fattoria con i campi, supermercato, strade, auto, alberi, acqua);
// poi tools/dev/artstyle-proposal.py la ridisegna nei tre stili. Solo prova: il gioco non cambia.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/artstyle-scene.js cartella [zoom]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/artstyle', ZI = +(process.argv[3] || 3);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate((ZI) => {
    newGame(777, 128); unlockAll(); game.started = true; closeMenu(); game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; window.__noIcons = true;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    const X0 = 40, Y0 = 40;
    for (let y = Y0 - 4; y < Y0 + 22; y++) for (let x = X0 - 4; x < X0 + 22; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null);
      t.field = false; t.tree = false; t.main = false; t.bridge = null;
      const water = x >= X0 + 15;   // mare a destra con la spiaggia
      t.type = water ? T.WATER : (x >= X0 + 13 ? T.SAND : T.GRASS); t.elev = water ? 0 : 3; if (!water && x >= X0 + 14) t.elev = 1;
      if (!water && x < X0 + 13 && (y < Y0 - 1 || x < X0 - 1) && hash(x, y, 3) > 0.45) { t.type = T.FOREST; t.tree = true; }
    }
    recount();
    for (let x = X0 - 1; x < X0 + 13; x++) useTool('road', x, Y0 + 6);
    for (let y = Y0 - 1; y < Y0 + 18; y++) useTool('road', X0 + 6, y);
    game.rotation = 0;
    useTool('supermarket', X0 + 7, Y0 + 4);
    useTool('houseTown', X0 + 2, Y0 + 5); useTool('houseTown', X0 + 3, Y0 + 5); useTool('house', X0 + 4, Y0 + 5);
    useTool('houseTown', X0 + 2, Y0 + 7); useTool('houseTown', X0 + 4, Y0 + 7); useTool('houseMid', X0 + 7, Y0 + 7);
    game.rotation = 0; useTool('farm', X0 + 2, Y0 + 9);
    const farm = game.map[Y0 + 9][X0 + 2].building;
    for (let y = Y0 + 11; y < Y0 + 15; y++) for (let x = X0; x < X0 + 6; x++) { const t = game.map[y][x]; if (!t.path && !t.building) { t.field = true; t.farm = farm && farm.id; t.tree = false; t.type = T.GRASS; } }
    if (farm) { farm.crop = 'wheat'; farm.growth = 0.8; }
    useTool('garden', X0 + 5, Y0 + 7);
    // qualche auto in strada
    for (const [x, y, d] of [[X0 + 3, Y0 + 6, 1], [X0 + 9, Y0 + 6, 3], [X0 + 6, Y0 + 2, 0], [X0 + 6, Y0 + 12, 2]]) {
      const v = DIRS[d]; vehicles.push({ kind: 'car', color: CAR_COLORS[(x + y) % CAR_COLORS.length], model: (x + y) % 3, pos: { mx: x + 0.5, my: y + 0.5, h: 3 }, pts: [[x + 0.5, y + 0.5, 3], [x + 0.5 + v.dx, y + 0.5 + v.dy, 3]], seg: 0, t: 0, tiles: [[x, y, 0]], speed: 0 });
    }
    game.fieldMode = null; game.selected = null; game.tool = 'hand'; game.hover = null;
    game.speed = 0; animT = 2.1;
    cam.zi = ZI; const z = zoomLevel(), cx = X0 + 5.5, cy = Y0 + 8.5;
    cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
    requestDraw(); drawFrame();
  }, ZI);
  await page.waitForTimeout(500);
  await page.evaluate(() => { requestDraw(); drawFrame(); });
  await page.screenshot({ path: path.join(OUT, 'scena.png') });
  if (errs.length) console.log('ERRORI', errs.slice(0, 3));
  await browser.close();
})();

// Tutti gli edifici del gioco nella stessa scena, alla stessa scala, per confrontare lo stile.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/style-town.js cartella [zoomIndex]
//   -> cartella/citta-1.png ... (una foto per fila di edifici)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/stile';
const ZI = +(process.argv[3] || 3);
const ROWS = [
  ['farm', 'livestock', 'warehouse', 'factory', 'dairy', 'slaughterhouse', 'bakery', 'supermarket'],
  ['forestry', 'sawmill', 'furnitureFactory', 'furnitureStore', 'textileMill', 'clothingFactory', 'clothingStore', 'goodsWarehouse'],
  ['coalPlant', 'solarPlant', 'windPlant', 'charcoalKiln', 'substation', 'waterWell', 'incinerator', 'recycling'],
  ['oilWell', 'gasStation', 'refinery', 'landfill', 'busDepot', 'busStop', 'trainDepot', 'pitch'],
  ['townHall', 'policeSmall', 'police', 'fireSmall', 'fireStation', 'clinic', 'hospital', 'cemetery'],
  ['school', 'highSchool', 'university', 'garden', 'park', 'bigPark', 'shopHouse', 'shopCorner'],
  ['house', 'house', 'house', 'house', 'houseMid', 'houseMid', 'condoPop', 'condoLux', 'condoLux'],
];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1700, height: 760 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const info = await page.evaluate(([rows]) => {
    newGame(12345, 256); unlockAll(); game.started = true; closeMenu && closeMenu(); document.getElementById('menu').hidden = true; game.money = 1e12;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    groundwaterAt = () => 1; if (typeof oilAt === 'function') oilAt = () => 1;
    const X0 = 60, Y0 = 60, W = 70, H = 80;
    for (let y = Y0 - 6; y < Y0 + H; y++) for (let x = X0 - 6; x < X0 + W; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null;
    }
    const out = [], miss = [];
    let yRoad = Y0 + 6;
    rows.forEach((row, ri) => {
      let x = X0 + 1, looks = 0;
      const placed = [];
      for (const kind of row) {
        game.rotation = 0;
        const D = dimsOf(kind, 0);
        if (game.lookNext) game.lookNext[kind] = (looks++) % ((typeof HOME_LOOKS !== 'undefined' && HOME_LOOKS[kind]) || 1);
        const res = useTool(kind, x, yRoad - D.h);
        if (!res || !res.ok) miss.push(kind + ': ' + JSON.stringify(res));
        else { const b = game.map[yRoad - D.h][x].building; if (b) { b.workers = (typeof jobsOf === 'function' ? jobsOf(b) : 0) || 0; if (kind === 'livestock') b.level = 3; if (kind === 'pitch') b.players = 8; if (kind === 'landfill') b.fill = 0.5; } }
        placed.push([x, D.w]);
        x += D.w + 1;
      }
      for (let i = X0; i < x; i++) useTool('road', i, yRoad);
      out.push({ y: yRoad, x0: X0, x1: x });
      yRoad += 9;
    });
    if (typeof updatePitches === 'function') updatePitches = () => {};
    vehicles.length = 0; peds.length = 0;
    return { out, miss };
  }, [ROWS]);
  if (info.miss.length) console.log('NON PIAZZATI:', info.miss);
  fs.mkdirSync(OUT, { recursive: true });
  for (let i = 0; i < info.out.length; i++) {
    const r = info.out[i];
    await page.evaluate(([r, zi]) => {
      cam.zi = zi; const z = zoomLevel();
      const cx = (r.x0 + r.x1) / 2, cy = r.y - 1.5;
      cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
      cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP - 18) * z;
      game.hover = null; game.tool = 'hand'; game.selected = null; vehicles.length = 0; peds.length = 0;
      requestDraw(); drawFrame();
    }, [r, ZI]);
    await page.waitForTimeout(250);
    await page.evaluate(() => { requestDraw(); drawFrame(); });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT, `citta-${i + 1}.png`) });
  }
  if (errs.length) console.log('ERRORI:', errs.slice(0, 5));
  await browser.close();
})();

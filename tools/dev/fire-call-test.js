// Pompieri chiamati a mano (10/12): un edificio che brucia fuori dalla zona della caserma riceve i pompieri solo
// premendo "Chiama i vigili del fuoco" nel suo pannello; il camion fa tutta la strada e arriva più o meno quando dice il
// pannello. Dentro la zona invece partono da soli. Foto del pannello.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/fire-call-test.js [cartella]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/firecall';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => {
    newGame(777, 128); unlockAll(); game.started = true; closeMenu(); game.money = 1e7;
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    for (let y = 30; y < 50; y++) for (let x = 20; x < 90; x++) { const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id); t.building = null; if (t.path) setPath(x, y, null); t.tree = false; t.field = false; t.type = T.GRASS; t.elev = 3; t.main = false; t.bridge = null; }
    recount();
    for (let x = 22; x < 88; x++) useTool('road', x, 40);
    useTool('fireSmall', 24, 41);
    useTool('house', 30, 39); useTool('house', 70, 39); useTool('house', 71, 39);
    const st = game.map[41][24].building, near = game.map[39][30].building, far = game.map[39][70].building, far2 = game.map[39][71].building;
    const keep = () => { st.workers = 2; near.residents = 3; far.residents = 3; far2.residents = 3; };
    keep();
    const out = { placed: !!st && !!near && !!far };
    // dentro la zona: parte da solo
    igniteBuilding(near); out.nearAuto = !!near._truck;
    // fuori dalla zona: non parte da solo
    igniteBuilding(far);
    for (let i = 0; i < 40; i++) { keep(); simUpdate(0.1); }
    out.farNoAuto = !far._truck;
    window.__far = far; window.__st = st; window.__keep = keep;
    game.selected = far.id; renderPanel(); const pb = document.getElementById('panel'); pb.hidden = false;
    out.button = [...pb.querySelectorAll('button')].some(b => b.textContent.includes('Chiama i vigili del fuoco') && !b.hidden);
    out.text = pb.textContent.includes('Nessuna caserma copre questa zona');
    return out;
  });
  // aspetta che il primo camion sia tornato
  await page.evaluate(() => { for (let i = 0; i < 1200 && __st && svcOut('fire', __st) > 0; i++) { __keep(); simUpdate(0.1); } });
  await page.evaluate(() => { const z = 3; cam.zi = z; const zz = zoomLevel(), cx = 70, cy = 39; cam.x = view.w / 2 - (cx - cy) * TW / 2 * zz; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * zz; renderPanel(); requestDraw(); drawFrame(); });
  await page.screenshot({ path: path.join(OUT, 'pannello-prima.png') });
  // clic sul pulsante
  await page.click('#panel button.pupgrade:not([hidden])');
  const after = await page.evaluate(() => {
    const o = { truck: !!__far._truck, eta: __far.fire && __far.fire.eta != null ? __far.fire.eta - game.simT : null }, t0 = game.simT;
    for (let i = 0; i < 3000 && !(__far._fighting > 0) && __far.fire; i++) { __keep(); simUpdate(0.1); }
    o.realArrival = game.simT - t0;
    return o;
  });
  await page.evaluate(() => { renderPanel(); requestDraw(); drawFrame(); });
  await page.screenshot({ path: path.join(OUT, 'pannello-in-arrivo.png') });
  const done = await page.evaluate(() => {
    const t0 = game.simT; let arrived = null;
    for (let i = 0; i < 3000 && __far.fire; i++) { __keep(); simUpdate(0.1); if (arrived == null && __far._fighting > 0) arrived = game.simT; }
    return { out: !__far.fire, arrivedAfter: arrived != null ? arrived - t0 : null };
  });
  console.log(JSON.stringify(Object.assign(r, after, done)));
  if (errs.length) console.log('ERRORI', errs.slice(0, 5));
  await browser.close();
})();

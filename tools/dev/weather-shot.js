// Foto delle stagioni e del meteo (weather.js): un pezzo di città con case, fattoria con i campi, parco, bosco e passanti.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/weather-shot.js cartella [zoomIndex] [W] [H]
// CASES="0:clear,1:clear,2:clear,3:snow,0:rain,2:storm" = stagione:tempo (una foto per voce); FLASH=1 col lampo;
// HOUR=n ora del giorno; ROT=r rotazione degli edifici
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const [dir = '/tmp/wx', zi = '3', W = '1280', H = '760'] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const CASES = (process.env.CASES || '0:clear,1:clear,2:clear,3:clear,3:snow,0:cloudy,0:rain,1:storm').split(',');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +W, height: +H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  await page.evaluate(([zi, rot]) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; game.money = 1e9;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(#topbar){display:none!important} #topbar > *:not(#clock){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
    const x0 = 30, y0 = 30, N = 26;
    for (let y = y0; y < y0 + N; y++) for (let x = x0; x < x0 + N; x++) {
      const t = game.map[y][x]; if (t.building) game.buildings.delete(t.building.id);
      t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.tree = false; t.type = T.GRASS; t.elev = 3;
    }
    for (let y = y0 + 16; y < y0 + 22; y++) for (let x = x0 + 16; x < x0 + 24; x++) game.map[y][x].type = T.FOREST;   // bosco
    for (let y = y0 + 1; y < y0 + 4; y++) for (let x = x0 + 18; x < x0 + 23; x++) game.map[y][x].elev = 4;   // una collinetta (pareti)
    const line = (ax, ay, bx, by) => { const p = planRoadLine('road', { x: ax, y: ay }, { x: bx, y: by }); if (p) buildRoadLine(p); };
    for (const y of [5, 11]) line(x0 + 1, y0 + y, x0 + 22, y0 + y);
    for (const x of [1, 9]) line(x0 + x, y0 + 1, x0 + x, y0 + 22);
    game.rotation = rot;
    const put = (kind, look, x, y) => { game.lookNext = game.lookNext || {}; game.lookNext[kind] = look; return useTool(kind, x0 + x, y0 + y); };
    [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4]].forEach(([x, y], i) => put('house', i % 5, x, y));
    put('houseMid', 0, 2, 9); put('houseMid', 2, 5, 9); put('condoPop', 1, 10, 6); put('park', 0, 2, 12); put('garden', 0, 5, 12); put('school', 0, 13, 6);
    put('farm', 0, 11, 12);
    const f = game.buildings.get(game.map[y0 + 12][x0 + 11].building.id); f.crop = 'wheat'; f.growth = 0.8;
    for (let y = 14; y < 20; y++) for (let x = 10; x < 15; x++) { const t = game.map[y0 + y][x0 + x]; if (!t.building && !t.path) { t.field = true; t.farm = f.id; } }
    for (let y = 14; y < 18; y++) for (let x = 2; x < 8; x++) if (!game.map[y0 + y][x0 + x].building && (x + y) % 2) game.map[y0 + y][x0 + x].type = T.FOREST;
    vehicles.length = 0; peds.length = 0;
    let seed = 3; Math.random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (const y of [5, 11]) for (let x = 2; x < 22; x += 2) { const e = game.map[y0 + y][x0 + x].elev, side = (x % 4 ? 0.12 : 0.88), dir = x % 4 ? 1 : -1;
      const p = newPed([[x0 + x + 0.5, y0 + y + side, e, 1, 0], [x0 + x + 0.5 + dir, y0 + y + side, e, 1, 0]]); p.step = x; peds.push(p); }
    cam.zi = zi; const z = zoomLevel(), cx = x0 + 10, cy = y0 + 10;
    cam.x = view.w / 2 - (cx - cy) * TW / 2 * z;
    cam.y = view.h / 2 - ((cx + cy) * TH / 2 - 3 * STEP) * z;
    game.hover = null; game.tool = 'hand'; game.selected = null; game.speed = 0; game.fieldMode = null;
    for (const b of game.buildings.values()) if (isHome(b)) b.residents = 3;
  }, [+zi, +(process.env.ROT || 0)]);
  for (const cs of CASES) {
    const [s, k] = cs.split(':');
    await page.evaluate(([s, k, hour, flash]) => {
      game.dayN = s * SEASON.days; game.wx = { kind: k, t: WX.fade * 2, dur: 1e6, strike: -1 };
      game.dayT = (hour ?? 11) / 24 * DAY.len; WXS.seen = +s;
      if (flash) { WXS.flash = performance.now() - 30; WXS.flashX = 0.4; WXS.bolt = { seed: 7, target: null }; }
      updateClock(); requestDraw(); drawFrame();
    }, [+s, k, process.env.HOUR != null ? +process.env.HOUR : null, !!process.env.FLASH]);
    await page.waitForTimeout(process.env.FLASH ? 20 : 600);
    const out = path.join(dir, 'wx-' + s + '-' + k + '.png');
    await page.screenshot({ path: out });
    console.log(out);
  }
  if (errs.length) console.log('ERRORI:', errs.slice(0, 5));
  await browser.close();
})();

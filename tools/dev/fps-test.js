// Fotogrammi al secondo VERI (con il ciclo del gioco e la tela accelerata come in Chrome): città di un
// giocatore, la camera che scorre, per ogni zoom con e senza le memorie dei disegni (BCACHE/TCACHE).
// Uso: SAVE=file.json [CAM=x,y] [GPU=0] NODE_PATH=/opt/npm-tools/node_modules node tools/dev/fps-test.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const args = process.env.GPU === '0' ? [] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-gpu-rasterization'];
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(500);
  const txt = require('fs').readFileSync(process.env.SAVE || '/tmp/usersave/c.json', 'utf8');
  const cam0 = (process.env.CAM || '138,171').split(',').map(Number);
  console.log(await page.evaluate(([txt, c]) => {
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9;
    localStorage.removeItem(SAVE_KEY); importSave(txt); loadGame(readSaves()[0].id); game.started = true; game.speed = 1; closeMenu();
    window.__c = c;
    const g = document.createElement('canvas').getContext('2d');
    return 'abitanti ' + game.population + ', edifici ' + game.buildings.size;
  }, [txt, cam0]));
  // scaldo la simulazione: auto in strada
  await page.evaluate(() => { for (let i = 0; i < 1200; i++) simUpdate(0.1); });
  const run = async (zi, off, pan) => page.evaluate(([zi, off, pan]) => new Promise(res => {
    window.BCACHE_OFF = window.TCACHE_OFF = off;
    const [cx, cy] = window.__c; cam.zi = zi;
    const cx0 = view.w / 2 - (cx - cy) * TW / 2 * zoomLevel(), cy0 = view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy][cx].elev * STEP) * zoomLevel();
    cam.x = cx0; cam.y = cy0; requestDraw();
    const ts = []; let last = 0, n = 0, t0 = performance.now();
    function f(now) {
      if (last) ts.push(now - last); last = now; n++;
      if (pan) { cam.x = cx0 + Math.sin(n / 40) * 400; cam.y = cy0 + Math.cos(n / 55) * 250; }
      requestDraw();
      if (now - t0 < 3000) requestAnimationFrame(f);
      else { ts.sort((a, b) => a - b); res({ fps: +(1000 / ts[ts.length >> 1]).toFixed(1), p90: +ts[Math.floor(ts.length * 0.9)].toFixed(0), max: +ts[ts.length - 1].toFixed(0), frames: ts.length }); }
    }
    requestAnimationFrame(f);
  }), [zi, off, pan]);
  for (const zi of (process.env.ZOOMS || '1,2,3,4,5').split(',').map(Number)) for (const pan of [false, true]) {
    const on = await run(zi, false, pan), off = await run(zi, true, pan);
    console.log(`zoom ${zi} ${pan ? 'scorrendo' : 'fermo    '}: con memoria ${on.fps} fps (p90 ${on.p90} ms, max ${on.max})  |  senza ${off.fps} fps (p90 ${off.p90} ms, max ${off.max})`);
  }
  if (errors.length) console.log('ERRORI', errors.slice(0, 3));
  await browser.close();
})();

// Quello che sente il giocatore quando cambia zoom, con il ciclo VERO del gioco (requestAnimationFrame) e la tela
// accelerata come in Chrome. Per ogni zoom: fotogrammi lenti e tempo perso subito dopo il cambio (zoom mai visto
// e zoom già visto), poi fotogrammi al secondo a regime, fermo e scorrendo.
// Uso: SAVE=file.json [CAM=x,y] [W=1280 H=720] [GPU=0] [ZS=1,2,3,4,5] [OUT=file.json] NODE_PATH=/opt/npm-tools/node_modules node tools/dev/zoom-bench.js
// (il salvataggio di una città densa: SAVEOUT=file.json node tools/dev/dense-test.js 200)
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const args = process.env.GPU === '0' ? [] : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--enable-gpu-rasterization'];
  const browser = await chromium.launch({ args });
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(process.env.ROOT || path.resolve(__dirname, '..', '..'), 'index.html'));
  await page.waitForTimeout(500);
  const txt = require('fs').readFileSync(process.env.SAVE, 'utf8');
  const cam0 = process.env.CAM ? process.env.CAM.split(',').map(Number) : JSON.parse(txt).cam;
  console.log(await page.evaluate(([txt, c]) => {
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    localStorage.removeItem(SAVE_KEY); importSave(txt); loadGame(readSaves()[0].id); game.started = true; game.speed = 1; closeMenu();
    window.__c = c;
    if (c[2]) for (const b of game.buildings.values()) if (b.planes) for (const p of b.planes) p.active = false;   // NOPLANES=1: aerei fermi (misure più stabili)
    return 'abitanti ' + game.population + ', edifici ' + game.buildings.size + ', schermo ' + view.w + 'x' + view.h;
  }, [txt, cam0.slice(0, 2).concat([process.env.NOPLANES ? 1 : 0])]));
  await page.evaluate(() => { for (let i = 0; i < 900; i++) simUpdate(0.1); });   // auto e passanti in strada
  // un tratto: zoom zi, ms di durata, pan = la camera scorre; restituisce gli intervalli tra i fotogrammi
  const run = (zi, ms, pan) => page.evaluate(([zi, ms, pan]) => new Promise(res => {
    const [cx, cy] = window.__c; cam.zi = zi;
    const z = zoomLevel(), cx0 = view.w / 2 - (cx - cy) * TW / 2 * z, cy0 = view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy][cx].elev * STEP) * z;
    cam.x = cx0; cam.y = cy0; requestDraw();
    const ts = []; let last = 0, n = 0; const t0 = performance.now();
    function f(now) {
      if (last) ts.push(now - last); last = now; n++;
      if (pan) { cam.x = cx0 + Math.sin(n / 40) * 400; cam.y = cy0 + Math.cos(n / 55) * 250; }
      requestDraw();
      if (now - t0 < ms) requestAnimationFrame(f); else res(ts);
    }
    requestAnimationFrame(f);
  }), [zi, ms, pan]);
  const med = a => { const b = a.slice().sort((p, q) => p - q); return b[b.length >> 1]; };
  const sum = (ts, st) => ({ primo: Math.round(ts[0]), peggiore: Math.round(Math.max(...ts)), lenti: ts.filter(t => t > Math.max(34, st * 1.5)).length, persi: Math.round(ts.reduce((m, t) => m + Math.max(0, t - Math.max(34, st * 1.3)), 0)) });
  const zs = (process.env.ZS || '1,2,3,4,5').split(',').map(Number), out = {};
  await run(0, 400, false);
  for (const zi of zs) {
    const first = await run(zi, 3500, false);          // zoom mai visto
    const steady = await run(zi, 2000, false);
    const pan = await run(zi, 3000, true);
    await run(zs.find(o => o !== zi), 800, false);     // si va a un altro zoom...
    const back = await run(zi, 2500, false);           // ...e si torna
    const st = med(steady), sp = med(pan);
    const mean = a => a.reduce((m, t) => m + t, 0) / a.length;
    out['z' + zi] = { nuovo: sum(first, st), ritorno: sum(back, st), fps: +(1000 / mean(steady)).toFixed(1), fpsScorrendo: +(1000 / mean(pan)).toFixed(1), scorrendoPeggiore: Math.round(Math.max(...pan)) };
    const o = out['z' + zi];
    console.log(`zoom ${zi}: a regime ${o.fps} fps (scorrendo ${o.fpsScorrendo}, peggiore ${o.scorrendoPeggiore} ms) | zoom nuovo: ${o.nuovo.lenti} fotogrammi lenti, ${o.nuovo.persi} ms persi (peggiore ${o.nuovo.peggiore}) | ritorno: ${o.ritorno.lenti} lenti, ${o.ritorno.persi} ms persi (peggiore ${o.ritorno.peggiore})`);
  }
  if (process.env.OUT) require('fs').writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
  if (errors.length) console.log('ERRORI', errors.slice(0, 3));
  await browser.close();
})();

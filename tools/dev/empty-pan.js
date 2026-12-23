// mappa vuota, mouse sopra: scorre in linea retta (destra, giù, diagonale) a due velocità. Per zoom: mediana, p95, max,
// fotogrammi oltre 33 ms. ROOT=cartella ZS=1,2,3 SEED SIZE W H REP=2
// Uso: NODE_PATH=/opt/npm-tools/node_modules [ROOT=altra copia del gioco] [ZS=2,3,1] [REP=1] node tools/dev/empty-pan.js   (per zoom e direzione: mediana/p95/max in ms, fotogrammi oltre 33 ms)
const path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(700);
  await page.evaluate(([seed, size]) => { newGame(seed, size); game.started = true; if (typeof closeMenu === 'function') closeMenu(); game.speed = 1; }, [+(process.env.SEED || 4242), +(process.env.SIZE || 256)]);
  await page.waitForTimeout(1200);
  const zs = (process.env.ZS || '2,3,1').split(',').map(Number), rep = +(process.env.REP || 1);
  for (const z of zs) for (let r = 0; r < rep; r++) {
    const o = await page.evaluate(async ([z]) => {
      cam.zi = ZOOMS.indexOf(z); const N = game.size, zz = zoomLevel();
      const wait = ms => new Promise(r => setTimeout(r, ms));
      const fr = () => { game.hover = pickTile(700, 380); const t0 = performance.now(); requestDraw(); drawFrame(); ctx.getImageData(3, 3, 1, 1); return performance.now() - t0; };
      const stat = a => { const n = a.length; a = a.slice().sort((p, q) => p - q); return { med: +a[n >> 1].toFixed(1), p95: +a[Math.floor(n * 0.95)].toFixed(1), max: +a[n - 1].toFixed(0), slow: a.filter(v => v > 33).length + '/' + n }; };
      const out = {};
      const x0 = Math.round(view.w / 2), y0 = Math.round(view.h / 2 - N * TH / 2 * zz);   // centro della mappa al centro dello schermo
      for (const v of [10, 24]) for (const [name, dx, dy] of [['destra', 1, 0], ['giù', 0, 1], ['diag', 0.75, 0.66]]) {
        // parte spostato indietro, scalda, poi scorre per 1500 px
        const sx = x0 + dx * 750, sy = y0 + dy * 750;
        cam.x = sx; cam.y = sy; for (let i = 0; i < 12; i++) { fr(); await wait(8); }
        const a = [], n = Math.round(1500 / v);
        for (let i = 1; i <= n; i++) { cam.x = Math.round(sx - dx * v * i); cam.y = Math.round(sy - dy * v * i); simUpdate(0.033); a.push(fr()); if (i % 10 === 0) await wait(3); }
        out[name + v] = stat(a);
      }
      return out;
    }, [z]);
    console.log(path.basename(ROOT), 'zoom', z, Object.entries(o).map(([k, v]) => k + ' ' + v.med + '/' + v.p95 + '/' + v.max + ' (' + v.slow + ')').join('  '));
  }
  if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 4).join(' | '));
  await browser.close();
})();

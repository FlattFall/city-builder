// Tempo di un fotogramma intero e con i comandi del canvas spenti (= solo il JavaScript del gioco: quello che resta a chi
// ha una scheda video). Città di prova (perf-town.js). PLACES=case,servizi,aeroporto,mare ZS=1,2,3 TOOL=road ROOT=altra-copia W H
const path = require('path'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..');
(async () => {
  const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noAutosave = true; window.__noEvents = true; });
  page.on('pageerror', e => console.log('ERR', e.message));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  await page.evaluate(require(path.resolve(ROOT, 'tools/dev/perf-town.js')));
  const T = await page.evaluate(() => __town);
  const spots = { servizi: [T.X0 + 20, T.rows[2] - 3], case: [T.HX + 30, T.Y0 + 30], aeroporto: T.AP, mare: [T.X0 + 20, T.SY + 2] };
  await page.evaluate(() => { window.__keep = window.__keep || (() => {}); for (let i = 0; i < 600; i++) { simUpdate(0.1); if (i % 100 === 0) __keep(); } __keep(); });
  const out = [];
  for (const pl of (process.env.PLACES || 'case,servizi,aeroporto,mare').split(',')) for (const zi of (process.env.ZS || '1,2,3').split(',').map(Number)) {
    const r = await page.evaluate(async ([cx, cy, zi, tool]) => {
      setTool(tool || 'hand'); game.hover = null; game.selected = null;
      cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy | 0][cx | 0].elev * STEP) * z);
      for (let i = 0; i < 150; i++) { animT += 1 / 30; drawFrame(); await new Promise(r => setTimeout(r, 0)); }
      const med = a => { a.sort((p, q) => p - q); return a[a.length >> 1]; };
      const run = (n, read) => { const t = []; for (let i = 0; i < n; i++) { animT += 1 / 30; const a = performance.now(); drawFrame(); if (read) ctx.getImageData(0, 0, 1, 1); t.push(performance.now() - a); } return med(t); };
      const full = run(30, true);
      const P = CanvasRenderingContext2D.prototype, O = {};
      const names = ['drawImage', 'fill', 'stroke', 'fillRect', 'strokeRect', 'clearRect', 'fillText', 'strokeText', 'clip', 'putImageData'];
      for (const k of names) { O[k] = P[k]; P[k] = function () {}; }
      const js = run(40, false);
      for (const k of names) P[k] = O[k];
      for (let i = 0; i < 5; i++) drawFrame();
      return [full, js];
    }, [...spots[pl], zi, process.env.TOOL]);
    out.push(pl.padEnd(10) + ' zoom ' + [0.5, 1, 2, 3, 4, 6][zi] + ': intero ' + r[0].toFixed(1).padStart(5) + ' ms, solo JavaScript ' + r[1].toFixed(1).padStart(5) + ' ms');
  }
  console.log(out.join('\n'));
  await browser.close();
})();

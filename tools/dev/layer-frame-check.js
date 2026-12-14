// Controllo degli edifici a strati dentro il gioco vero: lo stesso fotogramma (tempo fermo) disegnato con gli strati e
// senza (window.LAYER_OFF) deve essere uguale. Città di prova con tutti gli edifici, più posti e zoom, con la gente in
// strada e nei lotti. Trova gli errori d'insieme (ritagli o stati del canvas rimasti aperti, ordine con i tile e i veicoli).
// Uso: NODE_PATH=/opt/npm-tools/node_modules [ZS=1,2,3,4] [SHOT=cartella] node tools/dev/layer-frame-check.js
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(500);
  await page.evaluate(require('./perf-town.js'));
  await page.evaluate(() => { for (let i = 0; i < 900; i++) { simUpdate(0.1); if (i % 100 === 0) __keep(); } __keep(); game.speed = 0; window.__noIcons = true; });
  const T = await page.evaluate(() => __town);
  const spots = { servizi1: [T.X0 + 20, T.rows[0] - 3], servizi2: [T.X0 + 58, T.rows[1] - 3], servizi3: [T.X0 + 20, T.rows[2] - 3], servizi4: [T.X0 + 58, T.rows[3] - 3], case: [T.HX + 30, T.Y0 + 30], case2: [T.HX + 14, T.Y0 + 52], aeroporto: T.AP, mare: [T.X0 + 14, T.SY - 1] };
  const zs = (process.env.ZS || '1,2,3').split(',').map(Number), shotDir = process.env.SHOT; if (shotDir) fs.mkdirSync(shotDir, { recursive: true });
  let bad = 0;
  for (const [name, [cx, cy]] of Object.entries(spots)) for (const zi of zs) {
    const r = await page.evaluate(([cx, cy, zi, wantShot]) => {
      __center(cx, cy, zi);
      const realNow = performance.now.bind(performance); let fake = null;
      performance.now = () => fake != null ? fake : realNow();
      const frame = (off, t) => { window.LAYER_OFF = off; fake = t; cacheNewMs = 0; requestDraw(); drawFrame(); fake = null; return ctx.getImageData(0, 0, canvas.width, canvas.height).data; };
      // tele e rilievi pronti (tempo vero, più fotogrammi)
      for (let i = 0; i < 400; i++) { window.LAYER_OFF = false; cacheNewMs = 0; drawFrame(); if (i > 20 && CACHE_STAT.made === (window.__m || 0) && !LAYER.cur && LAYER.stat.live === (window.__l || 0)) break; window.__m = CACHE_STAT.made; window.__l = LAYER.stat.live; }
      let worstN = 0, worst = 0, shot = null; const lay0 = LAYER.stat.layered;
      for (const t of [50123.4, 61877.9, 75310.2]) {
        const a = frame(true, t).slice(), b = frame(false, t);
        let n = 0, w = 0;
        for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 24) n++; if (d > w) w = d; }
        if (n > worstN) { worstN = n; worst = w; if (wantShot) { const cv = document.createElement('canvas'); cv.width = canvas.width; cv.height = canvas.height; const g = cv.getContext('2d'); const im = g.createImageData(cv.width, cv.height); for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); im.data[i] = d > 24 ? 255 : b[i] * 0.6; im.data[i + 1] = d > 24 ? 0 : b[i + 1] * 0.6; im.data[i + 2] = d > 24 ? 0 : b[i + 2] * 0.6; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); shot = cv.toDataURL('image/jpeg', 0.9); } }
      }
      window.LAYER_OFF = false; performance.now = realNow;
      return { n: worstN, worst, layered: (LAYER.stat.layered - lay0) / 3, shot };
    }, [cx, cy, zi, !!shotDir]);
    const ok = r.n <= 60;   // qualche pixel sui bordi sfumati (come le tele normali)
    if (!ok) bad++;
    console.log((ok ? 'ok   ' : 'DIVERSO ') + (name + ' zoom ' + zi).padEnd(20) + ' edifici a strati ' + String(Math.round(r.layered)).padStart(3) + ' | pixel diversi ' + r.n + (r.n ? ' (max ' + r.worst + ')' : ''));
    if (shotDir && r.shot && !ok) fs.writeFileSync(path.join(shotDir, name + '-z' + zi + '.jpg'), Buffer.from(r.shot.split(',')[1], 'base64'));
  }
  console.log(bad ? `fotogrammi diversi: ${bad}` : 'fotogrammi uguali: tutto a posto');
  if (errs.length) console.log('ERRORI', [...new Set(errs)].slice(0, 6).join('\n'));
  await browser.close();
})();

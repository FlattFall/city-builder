// Controllo dei treni nelle 4 direzioni (js/trains.js), ingranditi: righe = tipo, colonne = direzione 0..3.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/train-dirs.js [file.png] [tipi separati da virgola]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/treni-direzioni.png';
const TYPES = (process.argv[3] || 'steam,tram,tramMid,diesel,highspeed,coachHs').split(',');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  if (!(await page.evaluate(() => typeof drawRailcar === 'function'))) await page.addScriptTag({ path: path.resolve(__dirname, '..', '..', 'js', 'trains.js') });
  const d = await page.evaluate((TYPES) => {
    DETAIL = true; FINE = true; animT = 1.3;
    const S = 300, cv = document.createElement('canvas'); cv.width = S * 4; cv.height = S * TYPES.length;
    const c = cv.getContext('2d'); c.fillStyle = '#2b3242'; c.fillRect(0, 0, cv.width, cv.height);
    TYPES.forEach((t, ri) => [0, 1, 2, 3].forEach(dd => {
      c.save(); c.translate(dd * S + S / 2, ri * S + S * 0.62); c.scale(5, 5);
      const a = iso(0, 0, 1, 1, 0); c.translate(-a[0], -a[1]);
      const tram = t.startsWith('tram'), al = dd % 2 ? 'u' : 'v';
      (tram ? drawTramStrip : drawRailStrip)(c, al === 'u' ? 0 : 0.5, al === 'u' ? 0.5 : 0, 2, al);
      drawRailcar(c, 1, 1, 0, dd, t);
      c.restore();
      c.fillStyle = '#fff'; c.font = '14px monospace'; c.fillText(t + ' d' + dd, dd * S + 8, ri * S + 18);
    }));
    return cv.toDataURL();
  }, TYPES);
  fs.writeFileSync(OUT, Buffer.from(d.split(',')[1], 'base64'));
  await browser.close();
})();

// Foglio dei passanti: tante persone diverse nelle 4 direzioni, in due momenti del passo, ingranditi.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/ped-sheet.js foto.png [scala]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/peds.png', K = +(process.argv[3] || 9);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const url = await page.evaluate((k) => {
    DETAIL = true; FINE = true;
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]], N = 12, cw = 16, ch = 16;
    const cv = document.createElement('canvas'); cv.width = N * cw * k; cv.height = 2 * dirs.length * ch * k;
    const c = cv.getContext('2d'); c.fillStyle = '#8fbf5f'; c.fillRect(0, 0, cv.width, cv.height);
    let seed = 7; Math.random = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    const people = []; for (let i = 0; i < N; i++) { const p = newPed([[0, 0, 0], [1, 0, 0]]); p.hairStyle = i % 6; if (i === 3) p.pack = '#e0453a'; if (i === 4) p.dog = '#c8955a'; if (i === 7) p.dress = '#d94f6b'; if (i === 8) p.jacket = '#3a4a6a'; if (i === 10) p.bag = true; if (i === 11) p.thief = true, Object.assign(p, { shirt: '#2b2b33', pants: '#1b1b20' }); people.push(p); }
    dirs.forEach(([dx, dy], di) => [0.3, 1.9].forEach((st, si) => people.forEach((p, i) => {
      c.save(); c.translate((i + 0.5) * cw * k, ((di * 2 + si) + 0.78) * ch * k); c.scale(k, k);
      const [ox, oy] = iso(0, 0, 0, 0, 0); c.translate(-ox, -oy);
      drawPed(c, Object.assign({}, p, { pos: { mx: 0, my: 0, h: 0 }, pts: [[0, 0, 0], [dx, dy, 0]], seg: 0, step: st })); c.restore();
    })));
    return cv.toDataURL();
  }, K);
  fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
  if (errs.length) console.log('ERRORI:', errs);
  console.log(OUT);
  await browser.close();
})();

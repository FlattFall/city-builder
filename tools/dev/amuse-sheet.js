// Foglio delle strutture del parco divertimenti (amuse-bld.js, amuse-rides.js) nelle 4 rotazioni.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/amuse-sheet.js foto.png [chiavi] [scala]
// chiavi: amusePark, apCoaster, ... (con :run = in funzione, es. apWheel:run); T=secondi del tempo (animT)
const path = require('path');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/ap/sheet.png';
const KEYS = (process.argv[3] || 'amusePark,apIce:run,apCandy:run,apGifts:run,apWC,apGarden,apFood:run,apFountain:run,apStage:run').split(',');
const K = +(process.argv[4] || 3);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 400, height: 300 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + e.stack)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const url = await page.evaluate(([keys, k, T]) => {
    DETAIL = true; FINE = true; animT = T;
    const cells = keys.map(s => { const [kind, run] = s.split(':'); const B = BUILDINGS[kind]; return { kind, run: run === 'run', w: B.w, h: B.h, H: B.height }; });
    const cw = c => (c.w + c.h) * TW / 2 + 20, ch = c => (c.w + c.h) * TH / 2 + c.H + 30;
    const W = Math.round(Math.max(...cells.map(cw)) * 4 * k), rows = cells.map(c => Math.round(ch(c) * k));
    const cv = document.createElement('canvas'); cv.width = W; cv.height = rows.reduce((a, b) => a + b, 0);
    const g = cv.getContext('2d'); g.fillStyle = '#5ead49'; g.fillRect(0, 0, cv.width, cv.height);
    let y = 0;
    for (const c of cells) {
      const colw = W / 4;
      for (let r = 0; r < 4; r++) {
        g.save(); g.setTransform(k, 0, 0, k, colw * r + colw / 2 - ((c.w - c.h) / 2 * TW / 2) * k * 0 , y + (c.H + 20) * k);
        const D = dimsOf(c.kind, r);
        g.translate(-((D.w - D.h) * TW / 4), 0);
        for (let u = 0; u < D.w; u++) for (let v = 0; v < D.h; v++) { const P = (a, b) => iso(0, 0, u + a, v + b, 0); poly(g, [P(0, 0), P(1, 0), P(1, 1), P(0, 1)], '#5ead49'); }
        const b = { kind: c.kind, ax: 0, ay: 0, rot: r, apRun: c.run };
        if (c.kind === 'amusePark') drawAmusePark(g, 0, 0, 0, r); else drawApBuilding(g, b, 0);
        g.restore();
      }
      g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.fillText(c.kind + (c.run ? ' (in funzione)' : ''), 6, y + 15);
      y += Math.round(ch(c) * k);
    }
    return cv.toDataURL('image/png');
  }, [KEYS, K, +(process.env.T || 3.3)]);
  require('fs').writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
  if (errs.length) console.log('ERRORI:', errs.slice(0, 4).join('\n'));
  console.log(OUT);
  await browser.close();
})();

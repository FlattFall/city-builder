// Animali da vicino (agri.js): ogni animale nelle 4 direzioni, sul prato. Uso: node tools/dev/animal-sheet.js [file.png] [scala]
const path = require('path'), fs = require('fs'); const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/animali.png', K = +(process.argv[3] || 14);
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await page.waitForTimeout(300);
  const data = await page.evaluate(k => {
    DETAIL = true; FINE = true; animT = 1.3;
    const kinds = window.__kinds || ['cowFarm', 'chickenFarm', 'pigFarm', 'sheepFarm'], dirs = [[false, false], [true, false], [false, true], [true, true]];
    const cw = 300, ch = 200, cv = document.createElement('canvas'); cv.width = cw * 4 + 10; cv.height = ch * kinds.length + 10;
    const c = cv.getContext('2d'); c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
    kinds.forEach((kind, ri) => dirs.forEach(([along, back], di) => {
      const x0 = 5 + di * cw, y0 = 5 + ri * ch, kk = kind === 'chickenFarm' ? k * 2 : k;
      c.save(); c.fillStyle = '#2b3242'; c.fillRect(x0 + 2, y0 + 2, cw - 4, ch - 4); c.beginPath(); c.rect(x0 + 2, y0 + 2, cw - 4, ch - 4); c.clip();
      c.translate(x0 + cw / 2, y0 + ch * 0.62); c.scale(kk, kk); const m = iso(0, 0, 0.5, 0.5, 0); c.translate(-m[0], -m[1]);
      poly(c, [iso(0, 0, 0, 0, 0), iso(0, 0, 1, 0, 0), iso(0, 0, 1, 1, 0), iso(0, 0, 0, 1, 0)], '#5fae4c');
      agSet(c, 0, 0, 0, 0);
      try { drawParts2(c, 0, 0, 0, 0, [agAnimal(kind, 0.5, 0.5, along, back)]); } catch (e) { console.error(kind, e.message, e.stack); }
      c.restore(); c.fillStyle = '#fff'; c.font = '14px monospace'; c.fillText(kind + ' ' + (along ? 'v' : 'u') + (back ? '-' : '+'), x0 + 8, y0 + 18);
    }));
    return cv.toDataURL();
  }, K);
  fs.writeFileSync(OUT, Buffer.from(data.split(',')[1], 'base64')); if (errs.length) console.log(errs.join('\n')); await b.close();
})();

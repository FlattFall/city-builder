// Veicoli come immagini (drawVehicleSprite, vehicles.js): per ogni tipo, modello, direzione e zoom l'immagine
// copiata deve essere uguale al disegno dal vivo. Uso: NODE_PATH=... node tools/dev/vsprite-check.js [foto.png]
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '../../index.html')); await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const list = [];
    for (let m = 0; m < CAR_PRO.length; m++) for (const col of [CAR_COLORS[0], CAR_COLORS[4], CAR_COLORS[5]]) list.push({ kind: 'car', model: m, color: col });
    list.push({ kind: 'police' }, { kind: 'police', calm: true }, { kind: 'hearse' }, { kind: 'garbage' }, { kind: 'van', stripe: '#3f6fd9' }, { kind: 'van', farm: true, good: 'wheat', load: 10 },
      { kind: 'van', farm: true, load: 0 }, { kind: 'fire' }, { kind: 'ambulance', calm: true }, { kind: 'bus' });
    const sheet = document.createElement('canvas'); sheet.width = 8 * 150; sheet.height = Math.ceil(list.length / 2) * 110 * 2 / 2; const sg = sheet.getContext('2d');
    sg.fillStyle = '#6aa84f'; sg.fillRect(0, 0, sheet.width, sheet.height);
    let bad = 0, n = 0, worst = 0; const badList = [];
    for (const s of [1, 2, 3, 4, 6]) {
      DETAIL = s >= 1; FINE = s >= 2;
      for (const t of [0.05, 0.45]) {   // due momenti delle luci
        animT = t;
        list.forEach((spec, i) => {
          for (let d = 0; d < 4; d++) {
            const F = DIRS[d], v = Object.assign({ pos: { mx: 2.25, my: 3.5, h: 1 }, pts: [[0, 0], [F.dx, F.dy]], seg: 0 }, spec);
            const mk = () => { const cv = document.createElement('canvas'); cv.width = 90 * s; cv.height = 80 * s; const g = cv.getContext('2d', { willReadFrequently: true }); const o = iso(0, 0, v.pos.mx, v.pos.my, v.pos.h); g.setTransform(s, 0, 0, s, Math.round((45 - o[0]) * s), Math.round((54 - o[1]) * s)); return [cv, g]; };
            const [ca, ga] = mk(), [cb, gb] = mk();
            window.VSPR_OFF = true; drawVehicle(ga, v); window.VSPR_OFF = false; drawVehicle(gb, v);
            const A = ga.getImageData(0, 0, ca.width, ca.height).data, B = gb.getImageData(0, 0, cb.width, cb.height).data;
            let diff = 0, mx = 0;
            for (let k = 0; k < A.length; k += 4) { const aa = A[k + 3] / 255, ab = B[k + 3] / 255; const m = Math.max(Math.abs(A[k] * aa - B[k] * ab), Math.abs(A[k + 1] * aa - B[k + 1] * ab), Math.abs(A[k + 2] * aa - B[k + 2] * ab), Math.abs(A[k + 3] - B[k + 3])); if (m > 24) diff++; if (m > mx) mx = m; }
            n++; if (mx > worst) worst = mx;
            if (diff) { bad++; if (badList.length < 8) badList.push(JSON.stringify(spec) + ' d' + d + ' z' + s + ': ' + diff + ' pixel'); }
            if (s === 3 && t === 0.05) { const X = (d * 2) * 150 % 1200, col = i % 2; sg.drawImage(ca, (d + col * 4) * 150 - 60, Math.floor(i / 2) * 110 - 60); }
          }
        });
      }
    }
    return { n, bad, worst: Math.round(worst), badList, made: VSPR_STAT.made, hit: VSPR_STAT.hit, mem: vsprPx, url: sheet.toDataURL('image/png') };
  });
  if (process.argv[2]) require('fs').writeFileSync(process.argv[2], Buffer.from(r.url.split(',')[1], 'base64'));
  delete r.url;
  console.log(JSON.stringify(r, null, 1));
  if (errors.length) console.log('ERRORI', errors.slice(0, 3));
  console.log(r.bad || errors.length ? 'DIVERSI' : 'immagini uguali al disegno: tutto a posto');
  await browser.close();
  process.exit(r.bad || errors.length ? 1 : 0);
})();

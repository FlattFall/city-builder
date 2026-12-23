// Mentre si scorre (orologio vero: piastrelle a metà, in attesa, pezzi dal vivo): ogni fotogramma con le piastrelle di
// natura contro il giro del pittore puro. Zona di sola terra (niente acqua: non dipende dal tempo). SLOW=1 = tempi stretti
// Uso: NODE_PATH=/opt/npm-tools/node_modules [SLOW=1] [V=pixel a fotogramma] [ZS=1,2,3] [STEPS=70] [NOHOV=1] node tools/dev/nat-pan-check.js
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = process.env.OUT || '/tmp/nat-check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noEvents = true; window.__noAutosave = true; window.__noWeather = true; window.__noDayNight = true; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  await page.evaluate(([seed]) => { newGame(seed, 256); game.started = true; closeMenu(); game.speed = 0; document.querySelectorAll('#help,#toolbar,#topbar,#tutorial').forEach(e => e && (e.style.display = 'none')); }, [+(process.env.SEED || 4242)]);
  let bad = 0, tot = 0, pendF = 0, quietF = 0;
  for (const z of (process.env.ZS || '1,2,3').split(',').map(Number)) {
    const res = await page.evaluate(async ([z, slow, hov, steps, v]) => {
      if (slow) { NAT.cold = 4; NAT.ms = 1; NAT.msMove = 2; }
      cam.zi = ZOOMS.indexOf(z); const zz = zoomLevel(), N = game.size;
      // solo terra: si cerca un rettangolo di tile senza acqua intorno al centro
      const wet = (x, y) => { for (let b = -40 / z | 0; b <= 40 / z; b += 3) for (let a = -40 / z | 0; a <= 40 / z; a += 3) { const t = game.map[Math.max(0, Math.min(N - 1, y + b))][Math.max(0, Math.min(N - 1, x + a))]; if (t.type === T.WATER) return true; } return false; };
      let cx = N / 2 | 0, cy = N / 2 | 0, found = false;
      for (let r = 0; r < 90 && !found; r += 4) for (let k = 0; k < 16 && !found; k++) { const x = (N / 2 + Math.cos(k / 16 * 6.28) * r) | 0, y = (N / 2 + Math.sin(k / 16 * 6.28) * r) | 0; if (x > 50 / z && y > 50 / z && x < N - 50 / z && y < N - 50 / z && !wet(x, y)) { cx = x; cy = y; found = true; } }
      const X0 = Math.round(view.w / 2 - (cx - cy) * TW / 2 * zz), Y0 = Math.round(view.h / 2 - (cx + cy) * TH / 2 * zz);
      const out = { found, cx, cy, frames: [] };
      const diff = (A, B) => { const a = A.data, b = B.data, W = A.width, H = A.height, cw = Math.ceil(W / 8), cells = new Uint8Array(cw * Math.ceil(H / 8)); let big = 0, blobs = 0; const bl = [];
        for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 24) { big++; const p = i >> 2, ci = ((p / W) >> 3) * cw + ((p % W) >> 3); if (cells[ci] < 255) cells[ci]++; } }
        for (let i = 0; i < cells.length; i++) if (cells[i] >= 26) { blobs++; if (bl.length < 4) bl.push([(i % cw) * 8, ((i / cw) | 0) * 8, cells[i]]); }
        return { big, blobs, bl }; };
      const R = 260 / zz * zz;   // giro di 260 pixel di raggio intorno al punto
      cam.x = X0 + R; cam.y = Y0; window.NAT_OFF = false; window.GROUND_OFF = false; window.GRD_NOBLOCKS = true;
      for (let i = 0; i < 40; i++) { requestDraw(); drawFrame(); await new Promise(r => setTimeout(r, 4)); }   // dopo il cambio di zoom: aspetta le piastrelle giuste
      for (let i = 0; i < steps; i++) {
        const a = i * v / R; cam.x = Math.round(X0 + Math.cos(a) * R); cam.y = Math.round(Y0 + Math.sin(a * 0.7) * R * 0.6);
        game.hover = hov ? pickTile(700, 380) : null;
        window.NAT_OFF = false; window.GROUND_OFF = false; window.GRD_NOBLOCKS = true;
        requestDraw(); drawFrame(); const A = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        let q = 0, p = 0; for (let j = 0; j < NAT.gw * NAT.gh; j++) { if (NAT.grid[j] === 1) q++; else if (NAT.grid[j] === 2) p++; }
        window.NAT_OFF = true; window.GROUND_OFF = true;
        for (let k = 0; k < 120; k++) { const a0 = CACHE_STAT.alt, l0 = CACHE_STAT.live; requestDraw(); drawFrame(); if (k >= 2 && CACHE_STAT.alt === a0 && CACHE_STAT.live === l0) break; } const B = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);
        const d = diff(A, B); d.i = i; d.q = q; d.p = p; d.part = NAT.part.size;
        if (d.blobs && out.frames.filter(f => f.png).length < 6) { const cv = document.createElement('canvas'); cv.width = A.width; cv.height = A.height * 2; const g = cv.getContext('2d'); g.putImageData(A, 0, 0); g.putImageData(B, 0, A.height); d.png = cv.toDataURL('image/jpeg', 0.9); }
        out.frames.push(d);
        if (i % 6 === 0) await new Promise(r => setTimeout(r, 2));
      }
      return out;
    }, [z, !!process.env.SLOW, !process.env.NOHOV, +(process.env.STEPS || 70), +(process.env.V || 18)]);
    for (const f of res.frames) { tot++; if (f.p) pendF++; if (f.q) quietF++; if (f.blobs) { bad++; if (f.png) fs.writeFileSync(`${OUT}/pan-z${z}-${f.i}.jpg`, Buffer.from(f.png.split(',')[1], 'base64')); delete f.png; if (bad < 12) console.log('DIVERSO zoom ' + z, JSON.stringify(f)); } }
    console.log('zoom', z, 'posto', res.cx, res.cy, res.found ? '' : '(con acqua!)');
  }
  console.log(`${tot} fotogrammi (${pendF} con piastrelle in attesa, ${quietF} con piastrelle copiate), ${bad} diversi`);
  if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 5).join(' | '));
  await browser.close();
})();

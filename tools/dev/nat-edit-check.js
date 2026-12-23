// Modifiche alla mappa con le piastrelle di natura già fatte: dopo ogni modifica il fotogramma con le piastrelle dev'essere
// uguale al giro del pittore puro (tempo fermo).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/nat-edit-check.js
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = process.env.OUT || '/tmp/nat-check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noEvents = true; window.__noAutosave = true; window.__noWeather = true; window.__noDayNight = true;
    window.__VT = 5000; performance.now = () => window.__VT; });
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  await page.evaluate(() => { newGame(4242, 256); unlockAll(); game.money = 1e9; game.started = true; closeMenu(); game.speed = 0; document.querySelectorAll('#help,#toolbar,#topbar,#tutorial').forEach(e => e && (e.style.display = 'none')); });
  let bad = 0, tot = 0;
  for (const z of [1, 2, 3]) {
    const res = await page.evaluate(async ([z]) => {
      cam.zi = ZOOMS.indexOf(z); const zz = zoomLevel(), N = game.size;
      // un posto di terra con prato e bosco
      let cx = 0, cy = 0, best = -1;
      for (let y = 30; y < N - 30; y += 5) for (let x = 30; x < N - 30; x += 5) { let g = 0, f = 0, bad = 0; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const t = game.map[y + b][x + a]; if (t.type === T.WATER || t.path || t.building) bad++; else if (t.type === T.FOREST) f++; else if (t.type === T.GRASS) g++; } const sc = bad ? -1 : Math.min(g, f); if (sc > best) { best = sc; cx = x; cy = y; } }
      cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * zz); cam.y = Math.round(view.h / 2 - (cx + cy) * TH / 2 * zz);
      const find = (ok) => { for (let r = 0; r < 6; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) { const t = game.map[cy + b][cx + a]; if (ok(t, cx + a, cy + b)) return [cx + a, cy + b]; } return null; };
      const grab = (off) => { window.NAT_OFF = off; window.GROUND_OFF = off; window.GRD_NOBLOCKS = !off; game.tool = 'hand'; game.hover = null; for (let i = 0; i < 14; i++) { requestDraw(); drawFrame(); } return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height); };
      const diff = (A, B) => { const a = A.data, b = B.data, W = A.width, H = A.height, cw = Math.ceil(W / 8), cells = new Uint8Array(cw * Math.ceil(H / 8)); let big = 0, blobs = 0; const bl = [];
        for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 24) { big++; const p = i >> 2, ci = ((p / W) >> 3) * cw + ((p % W) >> 3); if (cells[ci] < 255) cells[ci]++; } }
        for (let i = 0; i < cells.length; i++) if (cells[i] >= 26) { blobs++; if (bl.length < 4) bl.push([(i % cw) * 8, ((i / cw) | 0) * 8, cells[i]]); }
        return { big, blobs, bl }; };
      const out = [];
      const step = (name, fn) => {
        grab(false);   // piastrelle fatte prima della modifica
        let r; try { r = fn(); } catch (e) { r = 'ERR ' + e.message; }
        const B = grab(false), q = Array.from(NAT.grid.slice(0, NAT.gw * NAT.gh)).filter(v => v === 1).length, built = NAT.built, A = grab(true);
        const d = diff(A, B); d.name = name; d.r = r && r.msg ? r.msg : r && r.ok === false ? 'no' : typeof r === 'string' ? r : 'ok'; d.q = q + '/' + NAT.gw * NAT.gh; d.built = built;
        if (d.blobs) { const cv = document.createElement('canvas'); cv.width = A.width; cv.height = A.height * 2; const g = cv.getContext('2d'); g.putImageData(B, 0, 0); g.putImageData(A, 0, A.height); d.png = cv.toDataURL('image/jpeg', 0.9); }
        out.push(d);
      };
      const grass = () => find(t => t.type === T.GRASS && !t.path && !t.building && !t.field), tree = () => find(t => t.type === T.FOREST && !t.path && !t.building);
      step('niente', () => 'ok');
      step('pianta alberi', () => { const p = grass(); useTool('plantTree', p[0], p[1]); const q = grass(); return useTool('plantTree', q[0], q[1]); });
      step('toglie un albero', () => { const p = tree(); return useTool('demolish', p[0], p[1]); });
      step('alza', () => { const p = grass(); return useTool('raise', p[0], p[1]); });
      step('alza ancora', () => { const p = find(t => t.type === T.GRASS && !t.path && !t.building && t.elev < 6); useTool('raise', p[0], p[1]); return useTool('raise', p[0] + 1, p[1]); });
      step('abbassa fino all acqua', () => { const p = grass(); let r; for (let i = 0; i < 8; i++) r = useTool('lower', p[0], p[1]); return r; });
      step('annulla (Ctrl+Z)', () => { noteTerrainUndo; return undoTerrain() ? 'ok' : 'no'; });
      step('strada', () => { const p = grass(); let r; for (let i = 0; i < 5; i++) r = useTool('road', p[0] + i, p[1]); return r; });
      step('casa', () => { const p = find(t => t.type === T.GRASS && !t.path && !t.building && !t.field); return useTool('house', p[0], p[1]); });
      step('traliccio', () => { const p = grass(); return useTool('pylon', p[0], p[1]); });
      step('demolisce la strada', () => { const p = find(t => t.path === 'road'); return useTool('demolish', p[0], p[1]); });
      return out;
    }, [z]);
    for (const d of res) { tot++; if (d.blobs) { bad++; fs.writeFileSync(`${OUT}/edit-z${z}-${d.name.replace(/\W+/g, '_')}.jpg`, Buffer.from(d.png.split(',')[1], 'base64')); } delete d.png; console.log((d.blobs ? 'DIVERSO ' : '') + 'zoom ' + z, JSON.stringify(d)); }
  }
  console.log(`${tot} prove, ${bad} diverse`);
  if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 5).join(' | '));
  await browser.close();
})();

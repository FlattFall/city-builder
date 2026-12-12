// Le tele in memoria (tile ed edifici, per ogni zoom) devono essere uguali al disegno fatto da capo su una tela nuova:
// per ogni tela del fotogramma si ridisegna il tile/l'edificio su una tela nuova e si confrontano i pixel.
// Controlla anche che cambiando zoom avanti e indietro non si disegni niente dal vivo (CACHE_STAT).
// Uso: SAVE=file.json [CAM=x,y] NODE_PATH=/opt/npm-tools/node_modules node tools/dev/cache-check.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(400);
  const txt = require('fs').readFileSync(process.env.SAVE, 'utf8');
  const cam0 = process.env.CAM ? process.env.CAM.split(',').map(Number) : JSON.parse(txt).cam;
  const res = await page.evaluate(([txt, c]) => {
    ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; WATER.required = false;
    localStorage.removeItem(SAVE_KEY); importSave(txt); loadGame(readSaves()[0].id); game.started = true; game.speed = 0; closeMenu();
    for (let i = 0; i < 300; i++) simUpdate(0.1);
    const pn = performance.now.bind(performance); let fake = 5000; performance.now = () => fake;   // tempo fermo: niente animazioni diverse
    const N = game.size, out = { zooms: {}, bad: [] };
    const setCam = zi => { const [cx, cy] = c; cam.zi = zi; const z = zoomLevel(); cam.x = view.w / 2 - (cx - cy) * TW / 2 * z; cam.y = view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy][cx].elev * STEP) * z; };
    const same = (cv, ref, ox, oy) => {   // la tela cv contro il riquadro di ref che parte da (ox, oy): pixel diversi
      const a = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data, b = ref.getContext('2d').getImageData(ox, oy, cv.width, cv.height).data;
      // (ai bordi sfumati la copia dal foglio di lavoro arrotonda di 1-2 su 255, e una linea tagliata dal bordo di una
      // tela più piccola cambia di poco la sfumatura di qualche pixel: si contano solo le differenze vere, oltre 24
      // su 255, sul colore già moltiplicato per la trasparenza, come arriva sullo schermo)
      let n = 0; for (let i = 0; i < a.length; i += 4) {
        const pa = a[i + 3] / 255, pb = b[i + 3] / 255;
        if (Math.abs(a[i + 3] - b[i + 3]) > 24 || Math.abs(a[i] * pa - b[i] * pb) > 24 || Math.abs(a[i + 1] * pa - b[i + 1] * pb) > 24 || Math.abs(a[i + 2] * pa - b[i + 2] * pb) > 24) n++;
      }
      return n;
    };
    const outside = (ref, ox, oy, w, h) => {   // pixel disegnati fuori dal riquadro della tela
      const d = ref.getContext('2d').getImageData(0, 0, ref.width, ref.height).data; let n = 0;
      for (let y = 0; y < ref.height; y++) for (let x = 0; x < ref.width; x++) if (d[(y * ref.width + x) * 4 + 3] && (x < ox || y < oy || x >= ox + w || y >= oy + h)) n++;
      return n;
    };
    for (const zi of [1, 2, 3, 4, 5]) {
      setCam(zi); const s = zoomLevel();
      for (let i = 0; i < 80; i++) drawFrame();   // finché le tele ci sono tutte
      DETAIL = true; FINE = s >= 2; animT = fake / 1000;
      const zk = s | (FINE ? 8 : 0);
      let tiles = 0, tbad = 0, blds = 0, bbad = 0;
      for (const [k, e] of TCACHE) {
        if (k % 16 !== zk || e.f !== CACHE_FRAME) continue;
        const idx = (k - zk) / 16, x = idx % N, y = (idx - x) / N, M = 70;
        const X0 = Math.floor(e.x0) - M, Y0 = Math.floor(e.y0) - M, W = Math.ceil(e.w / s) + 2 * M, H = Math.ceil(e.h / s) + 2 * M;
        const ref = document.createElement('canvas'); ref.width = W * s; ref.height = H * s;
        const g = ref.getContext('2d', { willReadFrequently: true }); g.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s);
        TILE_NOPROPS = true; try { drawTile(g, x, y, true); } finally { TILE_NOPROPS = false; }
        const ox = Math.round((e.x0 - X0) * s), oy = Math.round((e.y0 - Y0) * s);
        let d = same(e.cv, ref, ox, oy); const o = outside(ref, ox, oy, e.w, e.h);
        if (d) {   // il disegno stesso cambia da una volta all'altra? (allora non è la memoria)
          const r2 = document.createElement('canvas'); r2.width = W * s; r2.height = H * s; const g2 = r2.getContext('2d', { willReadFrequently: true }); g2.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s);
          TILE_NOPROPS = true; try { drawTile(g2, x, y, true); } finally { TILE_NOPROPS = false; }
          if (same(r2, ref, 0, 0)) { out.unstable = (out.unstable || 0) + 1; d = 0; }
        }
        tiles++; if (d || o) { tbad++; if (out.bad.length < 8) out.bad.push({ zi, tile: [x, y], diff: d, fuori: o, path: game.map[y][x].path, type: game.map[y][x].type, bld: game.map[y][x].building && game.map[y][x].building.kind }); }
      }
      for (const [k, e] of BCACHE) {
        if (k % 16 !== zk || e.f !== CACHE_FRAME || !e.w) continue;
        const b = game.buildings.get((k - zk) / 16); if (!b) continue;
        const D = dimsOf(b), M = 40;
        const X0 = Math.floor(e.x0) - M, Y0 = Math.floor(e.y0) - M, W = Math.ceil(e.w / s) + 2 * M, H = Math.ceil(e.h / s) + 2 * M;
        const ref = document.createElement('canvas'); ref.width = W * s; ref.height = H * s;
        const g = ref.getContext('2d', { willReadFrequently: true }); g.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s);
        drawBuildingOn0(g, b.ax + D.w - 1, b.ay + D.h - 1, b);
        const ox = Math.round((e.x0 - X0) * s), oy = Math.round((e.y0 - Y0) * s);
        let d = same(e.cv, ref, ox, oy); const o = outside(ref, ox, oy, e.w, e.h);
        if (d) {
          const r2 = document.createElement('canvas'); r2.width = W * s; r2.height = H * s; const g2 = r2.getContext('2d', { willReadFrequently: true }); g2.setTransform(s, 0, 0, s, -X0 * s, -Y0 * s);
          drawBuildingOn0(g2, b.ax + D.w - 1, b.ay + D.h - 1, b);
          if (same(r2, ref, 0, 0)) { out.unstable = (out.unstable || 0) + 1; d = 0; }
        }
        blds++; if (d || o) { bbad++; if (out.bad.length < 8) out.bad.push({ zi, bld: b.kind, look: b.look, rot: b.rot, diff: d, fuori: o }); }
      }
      out.zooms['z' + s] = { tiles, tbad, blds, bbad };
    }
    // avanti e indietro tra gli zoom già visti: niente dal vivo, niente tele nuove
    const st = () => Object.assign({}, CACHE_STAT);
    const a = st();
    for (const zi of [4, 3, 2, 1, 2, 3, 4, 5]) { setCam(zi); drawFrame(); drawFrame(); }
    const b = st();
    out.ritorno = { vivo: b.live - a.live, nuove: b.made - a.made, altroZoom: b.alt - a.alt, copie: b.hit - a.hit };
    out.mem = { tileMpx: +(tcachePx / 1e6).toFixed(1), tileN: TCACHE.size, bldMpx: +(bcachePx / 1e6).toFixed(1), bldN: BCACHE.size };
    performance.now = pn;
    return out;
  }, [txt, cam0]);
  console.log(JSON.stringify(res.zooms)); console.log('ritorno', JSON.stringify(res.ritorno), 'memoria', JSON.stringify(res.mem), 'disegni che cambiano da soli', res.unstable || 0);
  if (res.bad.length) console.log('DIVERSI', JSON.stringify(res.bad, null, 0));
  const bad = Object.values(res.zooms).reduce((m, o) => m + o.tbad + o.bbad, 0);
  console.log(errors.length ? errors : (bad ? 'ERRORE: ' + bad + ' tele diverse' : 'tele uguali al disegno: tutto a posto'));
  await browser.close();
  process.exit(bad || errors.length ? 1 : 0);
})();

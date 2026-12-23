// Le piastrelle di natura contro il disegno di prima (window.NAT_OFF), stesso fotogramma a tempo fermo: pixel diversi.
// Scene: mappa vuota (più posti, zoom, mouse), città salvata (SAVE=file.json), città di prova (TOWN=1). OUT=cartella
// Uso: NODE_PATH=/opt/npm-tools/node_modules [REF=1] [SAVE=file.json | TOWN=1] [SIM=passi] [HOUR=22] [SEASON=3] [WX=snow] [TOOL=strumento] [ZS=1,2,3] [HOV=0,1] [VERB=1] node tools/dev/nat-check.js
//   REF=1: contro il giro del pittore puro (senza i blocchi del suolo); senza: contro il gioco con NAT_OFF. "macchie" = celle 8x8 con tanti pixel molto diversi
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = process.env.OUT || '/tmp/nat-check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await page.addInitScript(([wx]) => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noEvents = true; window.__noAutosave = true;
    if (!wx) { window.__noWeather = true; window.__noDayNight = true; }
    window.__VT = 5000; performance.now = () => window.__VT; }, [!!(process.env.HOUR || process.env.SEASON || process.env.WX)]);
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  let spots = [];
  if (process.env.SAVE) {
    const txt = fs.readFileSync(process.env.SAVE, 'utf8');
    await page.evaluate(([txt]) => { ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0; localStorage.removeItem(SAVE_KEY); importSave(txt); loadGame(readSaves()[0].id); game.started = true; game.speed = 1; closeMenu(); }, [txt]);
    const N = await page.evaluate(() => game.size);
    spots = [[0.5, 0.5], [0.12, 0.5], [0.9, 0.52], [0.5, 0.2], [0.3, 0.75], [0.7, 0.3]].map(p => [p[0] * N, p[1] * N]);
  } else if (process.env.TOWN) {
    await page.evaluate(require(path.resolve(ROOT, 'tools/dev/perf-town.js')));
    const T = await page.evaluate(() => __town);
    spots = [[T.X0 + 20, T.SY + 2], [T.X0 + 20, T.SY + 14], [T.X0 - 14, T.Y0 + 20], T.AP, [T.X0 + 60, T.SY + 6], [T.X0 + 20, T.rows[2] - 3]];
  } else {
    await page.evaluate(([seed, size]) => { newGame(seed, size); game.started = true; closeMenu(); }, [+(process.env.SEED || 4242), +(process.env.SIZE || 256)]);
    const N = await page.evaluate(() => game.size);
    spots = [[0.62, 0.4], [0.3, 0.3], [0.5, 0.5], [0.8, 0.6], [0.2, 0.7], [0.5, 0.08], [0.45, 0.55]].map(p => [p[0] * N, p[1] * N]);
  }
  await page.evaluate(([sim, hour, season, wx]) => {
    document.querySelectorAll('#help,#toolbar,#topbar,#tutorial').forEach(e => e && (e.style.display = 'none'));
    window.__keep = window.__keep || (() => {});
    for (let i = 0; i < sim; i++) { window.__VT += 100; simUpdate(0.1); if (i % 100 === 0) __keep(); } __keep();
    if (hour != null && typeof DAY !== 'undefined') { game.dayT = hour / 24 * DAY.len; }
    if (season != null) game.dayN = season * SEASON.days;
    if (wx) game.wx = { kind: wx, t: 30, dur: 9999, strike: 0 };
    game.speed = 0;
  }, [+(process.env.SIM || 0), process.env.HOUR != null ? +process.env.HOUR : null, process.env.SEASON != null ? +process.env.SEASON : null, process.env.WX || null]);
  const zs = (process.env.ZS || '1,2,3').split(',').map(Number), hovers = (process.env.HOV || '0,1').split(',').map(Number);
  let bad = 0, tot = 0;
  for (let si = 0; si < spots.length; si++) for (const z of zs) for (const hov of hovers) {
    const d = await page.evaluate(([z, x, y, hov, tool, ref]) => {
      cam.zi = ZOOMS.indexOf(z); const zz = zoomLevel(); x = Math.max(1, Math.min(game.size - 2, x)); y = Math.max(1, Math.min(game.size - 2, y));
      cam.x = Math.round(view.w / 2 - (x - y) * TW / 2 * zz); cam.y = Math.round(view.h / 2 - (x + y) * TH / 2 * zz);
      if (tool) game.tool = tool;
      game.hover = hov ? pickTile(hov === 2 ? 300 : 700, hov === 2 ? 520 : 380) : null;
      const grab = (off) => { window.NAT_OFF = off; if (ref) { window.GROUND_OFF = off; window.GRD_NOBLOCKS = !off; } for (let i = 0; i < 14; i++) { requestDraw(); drawFrame(); } return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height); };
      const A = grab(true), q = NAT.chunks.size, B = grab(false), a = A.data, b = B.data; let n = 0, big = 0, mx = 0;
      const W = A.width, H = A.height, D = new ImageData(W, H), dd = D.data; let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
      for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 2) n++; if (d > 16) { big++; const p = i >> 2, px = p % W, py = (p / W) | 0; if (px < bx0) bx0 = px; if (px > bx1) bx1 = px; if (py < by0) by0 = py; if (py > by1) by1 = py; } if (d > mx) mx = d;
        dd[i] = d > 16 ? 255 : b[i] >> 2; dd[i + 1] = d > 16 ? 0 : d > 2 ? 200 : b[i + 1] >> 2; dd[i + 2] = d > 16 ? 0 : b[i + 2] >> 2; dd[i + 3] = 255; }
      // macchie: celle 8x8 con tanti pixel molto diversi (una riga sottile ne ha al massimo 8-16)
      const cw = Math.ceil(W / 8), chh = Math.ceil(H / 8), cells = new Uint8Array(cw * chh); let blobs = 0; const bl = [];
      for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 24) { const p = i >> 2; const ci = ((p / W) >> 3) * cw + ((p % W) >> 3); if (cells[ci] < 255) cells[ci]++; } }
      for (let i = 0; i < cells.length; i++) if (cells[i] >= 26) { blobs++; if (bl.length < 6) bl.push([(i % cw) * 8, ((i / cw) | 0) * 8, cells[i]]); }
      let quiet = 0, pend = 0; for (let j = 0; j < NAT.gw * NAT.gh; j++) { if (NAT.grid[j] === 1) quiet++; else if (NAT.grid[j] === 2) pend++; }
      let png = null; if (blobs) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H * 3; const g = cv.getContext('2d'); g.putImageData(A, 0, 0); g.putImageData(B, 0, H); g.putImageData(D, 0, H * 2); png = cv.toDataURL('image/jpeg', 0.9); }
      return { macchie: blobs, dove: bl, diversi: n, forti: big, max: mx, tranquille: quiet + '/' + NAT.gw * NAT.gh, attesa: pend, rett: NAT.nr, veicoli: vehicles.length, box: big ? [bx0, by0, bx1, by1] : null, png };
    }, [z, spots[si][0], spots[si][1], hov, process.env.TOOL || null, !!process.env.REF]);
    tot++; const isBad = d.macchie > 0;
    if (isBad) { bad++; fs.writeFileSync(`${OUT}/${process.env.TAG || 'x'}-p${si}-z${z}-h${hov}.jpg`, Buffer.from(d.png.split(',')[1], 'base64')); }
    delete d.png; if (isBad || process.env.VERB) console.log((isBad ? 'DIVERSO ' : '') + `posto ${si} zoom ${z} mouse ${hov}`, JSON.stringify(d));
  }
  console.log(`${process.env.TAG || ''} ${tot} fotogrammi, ${bad} diversi`);
  if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 5).join(' | '));
  await browser.close();
})();

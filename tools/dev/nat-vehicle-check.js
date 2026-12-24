// Veicoli sulla natura (auto e furgoni sull'autostrada principale, navi in mare aperto): le piastrelle di natura con i
// rettangoli dal vivo contro il giro del pittore puro, a tempo fermo. OUT=cartella SEED= HOUR=
// Uso: NODE_PATH=/opt/npm-tools/node_modules [HOUR=22] [SEED=4242] [VERB=1] node tools/dev/nat-vehicle-check.js
const path = require('path'); const fs = require('fs'); const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '../..'), OUT = process.env.OUT || '/tmp/nat-check';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.addInitScript(([wx]) => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; window.__noEvents = true; window.__noAutosave = true;
    if (!wx) { window.__noWeather = true; window.__noDayNight = true; }
    window.__VT = 5000; performance.now = () => window.__VT; }, [!!process.env.HOUR]);
  const errs = []; page.on('pageerror', e => errs.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(ROOT, 'index.html')); await page.waitForTimeout(600);
  const info = await page.evaluate(([seed, hour]) => {
    newGame(seed, 256); game.started = true; closeMenu(); ACCIDENT.maxChance = 0;
    document.querySelectorAll('#help,#toolbar,#topbar,#tutorial').forEach(e => e && (e.style.display = 'none'));
    const E = entryTiles(), out = { entries: E.length };
    // auto, furgoni, bus, pompieri lungo l'autostrada principale, nei due sensi
    const kinds = ['car', 'van', 'car', 'bus', 'car', 'fire', 'car', 'garbage', 'car', 'ambulance'];
    let n = 0;
    const routes = [];
    for (let a = 0; a < E.length; a++) for (let b = 0; b < E.length; b++) { if (a === b) continue; const r = findRoute([E[a]], [E[b]]); if (r && r.length > 20) routes.push(r); }
    out.routes = routes.length;
    // navi: due punti di mare aperto lontani
    const N = game.size, sea = [];
    for (let y = 4; y < N - 4; y += 3) for (let x = 4; x < N - 4; x += 3) if (game.map[y][x].type === T.WATER && waterDepth(x, y) >= 4) sea.push([x, y]);
    out.sea = sea.length; const ships = [];
    for (let k = 0; k < 40 && ships.length < 4 && sea.length > 2; k++) {
      const A = sea[(k * 7919) % sea.length], B = sea[(k * 104729 + 13) % sea.length];
      if (Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) < 40) continue;
      const r = waterRoute([A], [B]); if (r && r.length > 30) ships.push(r);
    }
    out.ships = ships.length;
    for (let s = 0; s < 500; s++) {
      window.__VT += 100;
      if (s % 20 === 0 && routes.length) { const r = routes[n % routes.length], k = kinds[n % kinds.length]; n++; spawnVehicle({ kind: k, tiles: r, pts: routePoints(r, true, true), speed: CAR_SPEED, arrive() {} }); }
      if (s === 0) ships.forEach((r, i) => spawnVehicle({ kind: 'ship', shipType: ['cargo', 'tanker', 'ferry', 'fishing'][i % 4], tiles: r, pts: shipPoints(r), speed: SHIP_SPEED, load: 10, arrive() {} }));
      simUpdate(0.1);
    }
    if (hour != null) game.dayT = hour / 24 * DAY.len;
    game.speed = 0;
    out.vehicles = vehicles.length; out.kinds = vehicles.map(v => v.kind).join(',');
    return out;
  }, [+(process.env.SEED || 4242), process.env.HOUR != null ? +process.env.HOUR : null]);
  console.log(JSON.stringify(info).slice(0, 400));
  const nv = await page.evaluate(() => vehicles.length);
  let bad = 0, tot = 0, withRect = 0;
  for (let vi = 0; vi < nv; vi++) for (const z of [1, 2, 3]) {
    const d = await page.evaluate(([z, vi]) => {
      const v = vehicles[vi], p = vehiclePos(v); cam.zi = ZOOMS.indexOf(z); const zz = zoomLevel();
      cam.x = Math.round(view.w / 2 - (p.mx - p.my) * TW / 2 * zz + 37); cam.y = Math.round(view.h / 2 - (p.mx + p.my) * TH / 2 * zz - 21);
      game.hover = null;
      const grab = (off) => { window.NAT_OFF = off; window.GROUND_OFF = off; window.GRD_NOBLOCKS = !off; for (let i = 0; i < 14; i++) { requestDraw(); drawFrame(); } return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height); };
      const A = grab(true), B = grab(false), a = A.data, b = B.data; const W = A.width, H = A.height, D = new ImageData(W, H), dd = D.data;
      const cw = Math.ceil(W / 8), chh = Math.ceil(H / 8), cells = new Uint8Array(cw * chh); let blobs = 0, big = 0; const bl = [];
      for (let i = 0; i < a.length; i += 4) { const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])); if (d > 24) { big++; const p = i >> 2; const ci = ((p / W) >> 3) * cw + ((p % W) >> 3); if (cells[ci] < 255) cells[ci]++; }
        dd[i] = d > 24 ? 255 : b[i] >> 2; dd[i + 1] = d > 24 ? 0 : d > 2 ? 200 : b[i + 1] >> 2; dd[i + 2] = d > 24 ? 0 : b[i + 2] >> 2; dd[i + 3] = 255; }
      for (let i = 0; i < cells.length; i++) if (cells[i] >= 26) { blobs++; if (bl.length < 5) bl.push([(i % cw) * 8, ((i / cw) | 0) * 8, cells[i]]); }
      let quiet = 0; for (let j = 0; j < NAT.gw * NAT.gh; j++) if (NAT.grid[j] === 1) quiet++;
      let png = null; if (blobs) { const cv = document.createElement('canvas'); cv.width = W; cv.height = H * 3; const g = cv.getContext('2d'); g.putImageData(A, 0, 0); g.putImageData(B, 0, H); g.putImageData(D, 0, H * 2); png = cv.toDataURL('image/jpeg', 0.9); }
      return { kind: v.kind, macchie: blobs, dove: bl, forti: big, tranquille: quiet + '/' + NAT.gw * NAT.gh, rett: NAT.nr, png };
    }, [z, vi]);
    tot++; if (d.rett) withRect++;
    if (d.macchie) { bad++; fs.writeFileSync(`${OUT}/veh-${vi}-z${z}.jpg`, Buffer.from(d.png.split(',')[1], 'base64')); }
    delete d.png; if (d.macchie || process.env.VERB) console.log((d.macchie ? 'DIVERSO ' : '') + `veicolo ${vi} zoom ${z}`, JSON.stringify(d));
  }
  console.log(`${tot} fotogrammi, ${withRect} con rettangoli dal vivo, ${bad} diversi`);
  if (errs.length) console.log('ERR', [...new Set(errs)].slice(0, 5).join(' | '));
  await browser.close();
})();

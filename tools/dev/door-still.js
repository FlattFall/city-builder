// foto ferme delle porte aperte a 0 / 0.3 / 0.6 / 1 per tutte le case e le rotazioni
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/tmp/ds/out', ZM = +(process.env.ZM || 14);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 260, height: 240 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const list = await page.evaluate((ZM) => {
    newGame(12345, 128); unlockAll(); game.started = true; document.getElementById('menu').hidden = true; menuOpen = false; game.money = 1e9; game.speed = 0;
    const st = document.createElement('style'); st.textContent = 'body > *:not(canvas){display:none!important}'; document.head.appendChild(st);
    drawWorkerIcons = () => {}; WATER.required = false; CONSTRUCT.on = false;
    for (let y = 20; y < 110; y++) for (let x = 20; x < 110; x++) { const t = game.map[y][x]; t.building = null; if (t.path) setPath(x, y, null); t.field = null; t.type = T.GRASS; t.elev = 3; t.bridge = null; t.main = false; }
    for (const b of [...game.buildings.values()]) game.buildings.delete(b.id);
    vehicles.length = 0; peds.length = 0; game.terrVer++;
    const kinds = [['house', 0], ['houseTown', 0], ['houseTown', 1], ['houseTown', 2], ['houseTown', 3], ['houseMid', 0], ['houseMid', 1], ['houseMid', 2], ['houseMid', 3], ['condoPop', 0], ['condoPop', 1], ['condoLux', 1], ['shopHouse', 0]];
    const out = [];
    kinds.forEach(([k, l], i) => { for (let r = 0; r < 4; r++) {
      const x = 24 + i * 6, y = 24 + r * 8;
      game.rotation = r; game.lookNext = game.lookNext || {}; game.lookNext[k] = l;
      useTool(k, x, y); const b = game.map[y][x].building; if (!b) continue; b.residents = 3;
      const hd = homeDoors(b); if (!hd) continue;
      hd.doors.forEach((d, j) => { if (d.vis) out.push({ id: b.id, j, k, l, r, cx: d.cx, cy: d.cy, zb: d.zb, z1: d.z1 }); });
    } });
    ZOOMS.push(ZM); cam.zi = ZOOMS.length - 1;
    return out;
  }, ZM);
  const fr = [0, 0.3, 0.6, 1];
  for (const d of list) {
    for (const f of fr) {
      await page.evaluate(([d, f]) => {
        const b = game.buildings.get(d.id); b._doorsOpen = f > 0 ? { [d.j]: { open: f, hold: 99 } } : null;
        if (f > 0) DOOR_BLDS.add(b);
        const z = zoomLevel(), p = iso(d.cx, d.cy, 0, 0, d.zb + 3 / STEP);
        cam.x = view.w / 2 - p[0] * z; cam.y = view.h / 2 - p[1] * z; requestDraw(); drawFrame();
      }, [d, f]);
      await page.screenshot({ path: `${OUT}/${d.k}${d.l}-r${d.r}-d${d.j}-${f}.png` });
    }
  }
  console.log(list.length, 'porte', errs.length ? errs.slice(0, 3) : 'nessun errore');
  await browser.close();
})();

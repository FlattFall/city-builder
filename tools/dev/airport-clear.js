// Aeroporto: controlla che gli aerei in movimento non passino sopra (o sotto) le cose dell'aeroporto né sopra gli
// aerei fermi alle altre piazzole, e che le ali restino dentro i 10x7 tile. Prova tutti i percorsi (spinta, rullaggio,
// decollo, atterraggio, rullaggio fino a ogni piazzola) con tutti e due i tipi di aereo.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/airport-clear.js
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(300);
  const res = await page.evaluate(() => {
    // pianta di un aereo (poligoni convessi a terra) nella posa data
    const shapes = (type, pose) => {
      const T = PLANES[type], k = T.L / 1.9, S = T.span / 2, cy = Math.cos(pose.yaw), sy = Math.sin(pose.yaw);
      const P = ([x, y]) => [pose.u + x * cy - y * sy, pose.v + x * sy + y * cy];
      return [
        [[T.L / 2, T.r], [-T.L / 2, T.r], [-T.L / 2, -T.r], [T.L / 2, -T.r]],
        [[0.24 * k, 0], [-0.2 * k, 0], [-0.36 * k, S], [-0.2 * k, S]],
        [[0.24 * k, 0], [-0.2 * k, 0], [-0.36 * k, -S], [-0.2 * k, -S]],
        [[-0.66 * k, -0.34 * k], [-0.93 * k, -0.34 * k], [-0.93 * k, 0.34 * k], [-0.66 * k, 0.34 * k]],
      ].map(poly => poly.map(P));
    };
    const rect = (u0, v0, u1, v1) => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    const sat = (A, B) => {
      for (const poly of [A, B]) for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length], n = [b[1] - a[1], a[0] - b[0]];
        const pa = A.map(p => p[0] * n[0] + p[1] * n[1]), pb = B.map(p => p[0] * n[0] + p[1] * n[1]);
        if (Math.max(...pa) < Math.min(...pb) - 1e-6 || Math.max(...pb) < Math.min(...pa) - 1e-6) return false;
      }
      return true;
    };
    const M = 0.05;   // margine
    const grow = poly => { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
      return poly.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; return [x + (x - cx) / d * M, y + (y - cy) / d * M]; }); };
    const scenery = {
      terminal: rect(0.4, 0.42, 5.4, 1.64), tower: rect(5.88, 0.45, 6.72, 1.29), hangar: rect(6.95, 0.36, 9.75, 1.6),
      uld: rect(9.45, 1.95, 9.72, 2.47), lamp1: rect(0.22, 1.87, 0.28, 1.93), lamp2: rect(6.97, 1.87, 7.03, 1.93), windsock: rect(5.6, 0.53, 5.7, 0.9),
    };
    for (let g = 0; g < AIR.gates; g++) { const us = AIR.stands[g], uR = us - 0.55; scenery['ponte' + g] = rect(uR - 0.07, 1.58, uR + 0.35, airDoorV('pax') + 0.07); }
    const parkedShapes = (type, st) => shapes(type, { u: AIR.stands[st], v: airStandV(type), yaw: -Math.PI / 2 });
    const out = [];
    const check = (type, label, pose, standSelf) => {
      const sh = shapes(type, pose);
      for (const poly of sh) for (const [x, y] of poly) if (x < 0.02 || x > AIR.W - 0.02 || y < 0.02 || y > AIR.H - 0.02) { out.push(`${type} ${label}: fuori dall'aeroporto (${x.toFixed(2)}, ${y.toFixed(2)})`); return; }
      for (const [name, R] of Object.entries(scenery)) if (sh.some(p => sat(p, grow(R)))) { out.push(`${type} ${label}: tocca ${name} a (${pose.u.toFixed(2)}, ${pose.v.toFixed(2)})`); return; }
      for (let st = 0; st < 4; st++) if (st !== standSelf) for (const ot of ['pax', 'cargo']) {
        if (ot === 'pax' && st >= AIR.gates) continue;
        if (parkedShapes(ot, st).some(q => sh.some(p => sat(p, grow(q))))) { out.push(`${type} ${label}: tocca l'aereo ${ot} fermo alla piazzola ${st + 1} a (${pose.u.toFixed(2)}, ${pose.v.toFixed(2)})`); return; }
      }
    };
    // percorri i tratti con la simulazione vera
    for (const type of ['pax', 'cargo']) for (let st = 0; st < 4; st++) {
      if (type === 'pax' && st >= AIR.gates) continue;
      const r = { spd: 0, stand: st };
      const runLeg = (pts, rad, vmax, rev, label) => { airLeg(r, pts, rad, vmax, rev); for (let i = 0; i < 4000; i++) { const done = airFollow(r, 0.02); if (i % 3 === 0) check(type, label, { u: r.u, v: r.v, yaw: r.yaw }, st); if (done) break; } };
      const us = AIR.stands[st];
      runLeg([[us, airStandV(type)], [us, AIR.taxiV], [us + 0.7, AIR.taxiV]], 0.7, AIR.push, true, 'spinta ' + (st + 1));
      runLeg([[r.u, AIR.taxiV], [AIR.conn, AIR.taxiV], [AIR.conn, AIR.rwV], [AIR.lineU, AIR.rwV]], 0.6, AIR.taxi, false, 'rullaggio ' + (st + 1));
      for (let u = AIR.lineU; u < AIR.liftU + 1; u += 0.05) check(type, 'pista', { u, v: AIR.rwV, yaw: 0 }, st);
      runLeg([[AIR.exitU - 1.1, AIR.rwV], [AIR.exitU, AIR.rwV], [AIR.exitU, AIR.taxiV], [us, AIR.taxiV], [us, airStandV(type)]], 0.7, AIR.taxi, false, 'rientro ' + (st + 1));
    }
    return out;
  });
  const uniq = [...new Set(res)];
  console.log(uniq.length ? uniq.join('\n') : 'nessun contatto: tutto libero');
  await browser.close();
})();

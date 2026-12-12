// Controllo di porte e finestre delle case: ognuna deve stare dentro il muro (larghezza e altezza del blocco)
// e non deve sovrapporsi a un'altra sulla stessa faccia (sembravano finestre doppie, segnalazione dell'utente del 01/12).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/window-check.js
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await p.waitForTimeout(300);
  const res = await p.evaluate(() => {
    const errs = [];
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const c = cv.getContext('2d');
    const jobs = [];
    for (let v = 1; v <= 4; v++) jobs.push(['townHouse' + v, cc => TOWN_LOOKS[v](cc, 0, 0, 0, 0)]);
    for (let v = 0; v < 4; v++) jobs.push(['midHouse' + (v + 1), cc => MID_LOOKS[v](cc, 0, 0, 0, 0)]);
    for (const k of ['condoPop', 'condoLux']) for (let v = 0; v < 2; v++) jobs.push([k + (v + 1), cc => CONDO_LOOKS[k][v](cc, 0, 0, 0, 0)]);
    const old = drawParts2;
    for (const [name, fn] of jobs) {
      let parts = [];
      drawParts2 = function (cc, ax, ay, base, r, ps) { parts = parts.concat(ps.flatMap(q => q.group ? q.group : [q])); return old.apply(this, arguments); };
      fn(c);
      drawParts2 = old;
      for (const q of parts) {
        if (!q.box || !q.doors) continue;
        const [u0, v0, u1, v1] = q.box, H = q.h;
        for (const d of q.doors) {
          if (d.over) continue;   // ringhiere ed edera: stanno davanti alle finestre o sopra il muro apposta
          const along = d.face.endsWith('v') ? [u0, u1] : [v0, v1];
          const z0 = d.z0 || 0, z1 = d.z1 ?? H;
          if (d.a < along[0] - 1e-6 || d.b > along[1] + 1e-6 || z0 < -1e-6 || z1 > H + 1e-6)
            errs.push(name + ': ' + d.face + ' ' + d.a + '-' + d.b + ' z ' + z0 + '-' + z1 + ' fuori dal blocco ' + JSON.stringify(q.box) + ' h ' + H);
        }
        // sovrapposizioni tra aperture "vere" (vetri e porte, non fasce e cornici lunghe)
        const op = q.doors.filter(d => !d.over && (d.b - d.a) < 0.6 * ((d.face.endsWith('v') ? u1 - u0 : v1 - v0)) && ((d.z1 ?? H) - (d.z0 || 0)) > 2);
        for (let i = 0; i < op.length; i++) for (let j = i + 1; j < op.length; j++) {
          const A = op[i], B = op[j];
          if (A.face !== B.face) continue;
          const ov = Math.min(A.b, B.b) - Math.max(A.a, B.a), oz = Math.min(A.z1 ?? H, B.z1 ?? H) - Math.max(A.z0 || 0, B.z0 || 0);
          if (ov > 0.005 && oz > 0.5) errs.push(name + ': ' + A.face + ' aperture sovrapposte ' + A.a + '-' + A.b + ' e ' + B.a + '-' + B.b + ' z ' + (A.z0 || 0) + '/' + (B.z0 || 0));
        }
      }
    }
    return errs;
  });
  console.log(res.length ? res.join('\n') : 'porte e finestre a posto');
  await b.close();
})();

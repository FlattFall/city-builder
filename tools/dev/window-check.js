// Controllo di porte e finestre delle case: ognuna deve stare dentro il muro (larghezza e altezza del blocco)
// e non deve sovrapporsi a un'altra sulla stessa faccia (sembravano finestre doppie, segnalazione dell'utente del 01/12).
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/window-check.js
const path = require('path'); const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html')); await p.waitForTimeout(300);
  if (process.env.ONLY) await p.evaluate(o => { window.__ONLY = o.split(','); }, process.env.ONLY);
  const res = await p.evaluate(() => {
    const errs = [];
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const c = cv.getContext('2d');
    const jobs = [];
    for (let v = 1; v <= 4; v++) jobs.push(['townHouse' + v, cc => TOWN_LOOKS[v](cc, 0, 0, 0, 0)]);
    for (let v = 0; v < 4; v++) jobs.push(['midHouse' + (v + 1), cc => MID_LOOKS[v](cc, 0, 0, 0, 0)]);
    for (const k of ['condoPop', 'condoLux']) for (let v = 0; v < 2; v++) jobs.push([k + (v + 1), cc => CONDO_LOOKS[k][v](cc, 0, 0, 0, 0)]);
    // edifici nuovi (0.40-0.41)
    for (const [k, fn] of [['cinema', cc => drawCinema(cc, 0, 0, 0, 0)], ['theatre', cc => drawTheatre(cc, 0, 0, 0, 0)], ['library', cc => drawLibrary(cc, 0, 0, 0, 0)], ['pool', cc => drawPool(cc, 0, 0, 0, 0, 6, 1)],
      ['prison', cc => drawPrison(cc, 0, 0, 0, 0, 6)], ['court', cc => drawCourt(cc, 0, 0, 0, 0)], ['postOffice', cc => drawPostOffice(cc, 0, 0, 0, 0)], ['pharmacy', cc => drawPharmacy(cc, 0, 0, 0, 0)],
      ['bank', cc => drawBank(cc, 0, 0, 0, 0)], ['mall', cc => drawMall(cc, 0, 0, 0, 0)], ['hypermarket', cc => drawHypermarket(cc, 0, 0, 0, 0)], ['taxiDepot', cc => drawTaxiDepot(cc, 0, 0, 0, 0)], ['radioTelescope', cc => drawRadioTelescope(cc, 0, 0, 0, 0, 1)], ['radioMast', cc => drawRadioMast(cc, 0, 0, 0, 0, 1)], ['telecomTower', cc => drawTelecomTower(cc, 0, 0, 0, 0, 1)], ['serverFarm', cc => drawServerFarm(cc, 0, 0, 0, 0, 1)], ['officeSmallSoft', cc => drawOfficeSmall(cc, 0, 0, 0, 0, 'software')], ['officeTowerFin', cc => drawOfficeTower(cc, 0, 0, 0, 0, 'finance')], ['geoCenter', cc => drawGeoCenter(cc, 0, 0, 0, 0, 1)], ['collider', cc => drawCollider(cc, 0, 0, 0, 0, 1)], ['geoPlant', cc => drawGeoPlant(cc, 0, 0, 0, 0)], ['gasPlant', cc => drawGasPlant(cc, 0, 0, 0, 0)], ['batteryBank', cc => drawBatteryBank(cc, 0, 0, 0, 0, 4)], ['roadDepot', cc => drawRoadDepot(cc, 0, 0, 0, 0)], ['crematorium', cc => drawCrematorium(cc, 0, 0, 0, 0, true)], ['healthLab', cc => drawHealthLab(cc, 0, 0, 0, 0)], ['techUni', cc => drawTechUni(cc, 0, 0, 0, 0)], ['medUni', cc => drawMedUni(cc, 0, 0, 0, 0)], ['stadium', cc => drawStadium(cc, 0, 0, 0, 0, true, 1500, [2, 1])], ['stadiumPro', cc => drawStadiumPro(cc, 0, 0, 0, 0, true, 9000, [2, 1], { match: 60 })],
      ['officeSmall', cc => drawOfficeSmall(cc, 0, 0, 0, 0)], ['officeMid', cc => drawOfficeMid(cc, 0, 0, 0, 0)], ['officeTower', cc => drawOfficeTower(cc, 0, 0, 0, 0)],
      ['amusePark', cc => drawAmusePark(cc, 0, 0, 0, 0)], ...AP_KINDS.map(k => [k, cc => drawApBuilding(cc, { kind: k, ax: 0, ay: 0, rot: 0, apRun: true }, 0)])])
      if (!window.__ONLY || window.__ONLY.includes(k)) jobs.push([k, fn]);
    if (window.__ONLY) jobs.splice(0, jobs.length, ...jobs.filter(j => window.__ONLY.includes(j[0])));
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

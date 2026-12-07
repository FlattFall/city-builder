// Fogli della proposta dei treni (js/trains.js): locomotive, vagoni, treni composti, stazione e deposito.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/train-proposal.js [cartella] [rotazione]
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots';
const ROT = +(process.argv[3] || 0);
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  if (!(await page.evaluate(() => typeof drawRailcar === 'function'))) await page.addScriptTag({ path: path.resolve(__dirname, '..', '..', 'js', 'trains.js') });
  await page.waitForTimeout(300);
  const sheets = await page.evaluate((ROT) => {
    DETAIL = true; FINE = true; animT = 1.3;
    const grass = (c, n, m) => { for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) poly(c, [iso(x, y, 0, 0, 0), iso(x, y, 1, 0, 0), iso(x, y, 1, 1, 0), iso(x, y, 0, 1, 0)], (x + y) & 1 ? '#5fae4c' : '#64b350'); };
    // cella: disegno con la sua scala, centrata sul centro del gruppo di tile (n x m)
    const sheet = (title, rows, cellW, cellH, cols) => {
      const cv = document.createElement('canvas');
      cv.width = cellW * cols + 20; cv.height = rows.length * (cellH + 40) + 50;
      const c = cv.getContext('2d');
      c.fillStyle = '#1e2430'; c.fillRect(0, 0, cv.width, cv.height);
      c.fillStyle = '#ffd966'; c.font = 'bold 24px monospace'; c.fillText(title, 16, 32);
      rows.forEach(([rt, items], ri) => {
        const y0 = 46 + ri * (cellH + 40);
        c.fillStyle = '#ffd966'; c.font = 'bold 18px monospace'; c.fillText(rt, 16, y0 + 22);
        let col = 0;
        items.forEach(([name, sub, draw, n, m, k, span = 1]) => {
          const x0 = 10 + col * cellW, w = cellW * span; col += span;
          c.save();
          c.fillStyle = '#2b3242'; c.fillRect(x0 + 4, y0 + 30, w - 8, cellH);
          c.beginPath(); c.rect(x0 + 4, y0 + 30, w - 8, cellH); c.clip();
          c.translate(x0 + w / 2, y0 + 30 + cellH * 0.6); c.scale(k, k);
          const a = iso(0, 0, 0, 0, 0), b = iso(0, 0, n, m, 0);
          c.translate(-(a[0] + b[0]) / 2, -(a[1] + b[1]) / 2);
          grass(c, n, m);
          try { draw(c); } catch (e) { console.error(name, e.message, e.stack); }
          c.restore();
          c.fillStyle = '#ffffff'; c.font = 'bold 15px monospace'; c.fillText(name, x0 + 12, y0 + 30 + cellH - 26);
          c.fillStyle = '#b8c2d6'; c.font = '13px monospace'; c.fillText(sub, x0 + 12, y0 + 30 + cellH - 9);
        });
      });
      return cv.toDataURL();
    };
    const L = LOCOS;
    const kmh = t => L[t].kmh + ' km/h';
    const strip = (t, c, x, y, n, al) => (t === 'tram' || t === 'tramMid' ? drawTramStrip : drawRailStrip)(c, x, y, n, al);
    const wired = t => t === 'tram' || t === 'tramMid' || t === 'highspeed' || t === 'coachHs';
    const loco = t => (c) => { strip(t, c, 0, 0, 2, 'u'); if (wired(t)) drawCatenary(c, 0, 0, 2, 'u', 0, 'back'); drawRailcar(c, 1, 0.5, 0, 1, t); if (wired(t)) drawCatenary(c, 0, 0, 2, 'u', 0, 'front'); };
    const loco2 = t => (c) => { strip(t, c, 0, 0, 2, 'v'); if (wired(t)) drawCatenary(c, 0, 0, 2, 'v', 0, 'back'); drawRailcar(c, 0.5, 1, 0, 0, t); if (wired(t)) drawCatenary(c, 0, 0, 2, 'v', 0, 'front'); };
    const wag = (t, opt) => loco(t);
    const s1 = sheet('Treni: 4 locomotive (dalla più lenta alla più veloce)', [
      ['Locomotive (verso destra)', Object.keys(L).map((t, i) => [`${i + 1}. ${L[t].name}`, `${kmh(t)}, fino a ${L[t].wagons} vagoni, ${L[t].cost} €`, loco(t), 2, 1, 6.2])],
      ['Le stesse dall\'altra parte', Object.keys(L).map((t) => [L[t].name, '', loco2(t), 1, 2, 6.2])],
      ['Vagoni merci', ['boxcar', 'hopper', 'tank', 'logs'].map(t => [WAGONS[t].name, `${WAGONS[t].cap} pezzi: ${WAGONS[t].cargo}`, wag(t), 2, 1, 6.2])],
      ['Vagoni merci e passeggeri', [['container', WAGONS.container.cap + ' pezzi: ' + WAGONS.container.cargo], ['coachOld', WAGONS.coachOld.cap + ' posti'], ['coach', WAGONS.coach.cap + ' posti'], ['coachHs', WAGONS.coachHs.cap + ' posti, solo con l\'alta velocità']]
        .map(([t, s]) => [WAGONS[t].name, s, wag(t), 2, 1, 6.2])],
    ], 390, 300, 4);
    const train = (cars, opt, tram) => (c) => { strip(tram ? 'tram' : '', c, 0, 1, 7, 'u'); if (wired(cars[0])) drawCatenary(c, 0, 1, 7, 'u', 0, 'back'); drawTrainLine(c, 6.2, 1.5, 0, 1, cars, opt); if (wired(cars[0])) drawCatenary(c, 0, 1, 7, 'u', 0, 'front'); };
    const trainV = (cars, opt, tram) => (c) => { strip(tram ? 'tram' : '', c, 1, 0, 7, 'v'); if (wired(cars[0])) drawCatenary(c, 1, 0, 7, 'v', 0, 'back'); drawTrainLine(c, 1.5, 0.8, 0, 0, cars, opt); if (wired(cars[0])) drawCatenary(c, 1, 0, 7, 'v', 0, 'front'); };
    const s2 = sheet('Treni composti: si attaccano i vagoni che si vogliono', [
      ['Treno merci (diesel + 5 vagoni diversi)', [['Merci', 'diesel, carro coperto, tramoggia, cisterna, tronchi, container', train(['diesel', 'boxcar', 'hopper', 'tank', 'logs', 'container']), 7, 3, 3.9, 2],
        ['Tram sulla sua via con i fili', 'muso + 2 moduli + muso girato (90 posti)', train(['tram', 'tramMid', 'tramMid', 'tram'], { 3: { rev: true } }, true), 7, 3, 3.9, 2]]],
      ['Vecchio e nuovo', [['Vapore', 'vapore + 2 carrozze classiche + carro coperto', trainV(['steam', 'coachOld', 'coachOld', 'boxcar']), 3, 7, 3.9, 2],
        ['Alta velocità', 'motrice + 3 carrozze + motrice girata (150 posti)', trainV(['highspeed', 'coachHs', 'coachHs', 'coachHs', 'highspeed'], { 4: { rev: true } }), 3, 7, 3.9, 2]]],
      ['Diesel con le carrozze', [['Regionale', 'diesel + 3 carrozze moderne (180 posti)', train(['diesel', 'coach', 'coach', 'coach']), 7, 3, 3.9, 2],
        ['Alta velocità sull\'altro lato', '', train(['highspeed', 'coachHs', 'coachHs', 'highspeed'], { 3: { rev: true } }), 7, 3, 3.9, 2]]],
    ], 390, 360, 4);
    const s3 = sheet('Stazione (4x2) e deposito dei treni (3x3)', [
      ['', [['Stazione 4x2', 'il binario passa davanti al marciapiede', (c) => { drawTrainStation(c, 0, 0, 0, ROT); }, 4, 2, 3.6, 2],
        ['Stazione con il treno fermo', 'i passeggeri salgono e scendono', (c) => { drawTrainStation(c, 0, 0, 0, ROT); drawTrainLine(c, 3.3, 1.53, 0, 1, ['diesel', 'coach', 'coach', 'coach', 'coach'], {}); }, 4, 2, 3.6, 2]]],
      ['', [['Deposito 3x3', 'i treni nuovi escono da qui; qui si cambiano', (c) => { drawTrainDepot(c, 0, 0, 0, ROT, ['steam']); }, 3, 3, 4.3, 2],
        ['Deposito girato, con la diesel', 'si gira con R come gli altri edifici', (c) => { drawTrainDepot(c, 0, 0, 0, (ROT + 3) & 3, ['diesel']); }, 3, 3, 4.3, 2]]],
    ], 390, 420, 4);
    // ponti e tunnel dei binari (come le strade: si fanno da soli trascinando il binario)
    const tileFill = (c, n, m, f) => { for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) { const col = f(x, y); if (col) poly(c, [iso(x, y, 0, 0, 0), iso(x, y, 1, 0, 0), iso(x, y, 1, 1, 0), iso(x, y, 0, 1, 0)], col); } };
    const water = (x) => x >= 2 && x <= 6;
    const s4 = sheet('Ponti e tunnel anche con i binari (si fanno da soli, come le strade)', [
      ['', [['Ponte sull\'acqua', 'il binario sale di un livello per tile, pilastri in acqua', (c) => {
          tileFill(c, 9, 3, (x, y) => water(x) ? ((x + y) & 1 ? '#3f86c6' : '#4a90d0') : null);
          drawRailBridge(c, 0, 1, 6, 2, 'water');
          drawTrainLine(c, 5.4, 1.5, 2, 1, ['diesel', 'boxcar', 'tank'], {});
          drawRailBridgeFront(c, 0, 1, 6, 2);
        }, 9, 3, 3.1, 2],
        ['Sopra una strada', 'il binario passa sopra da solo (cavalcavia)', (c) => {
          tileFill(c, 9, 3, (x, y) => x === 4 ? '#55575e' : null);
          for (let y = 0; y < 3; y++) aline(c, iso(4, y, 0.5, 0, 0), iso(4, y, 0.5, 1, 0), '#e8c23a', 0.8, 1);
          drawVehicle(c, { kind: 'car', color: '#2f6fb3', pos: { mx: 4.3, my: 2.3, h: 0 }, pts: [[4.3, 2.3], [4.3, 1.3]], seg: 0 });
          drawRailBridge(c, 0, 1, 6, 2, 'road');
          drawTrainLine(c, 6.1, 1.5, 2, 1, ['steam', 'coachOld', 'coachOld'], {});
          drawRailBridgeFront(c, 0, 1, 6, 2);
        }, 9, 3, 3.1, 2]]],
      ['', [['Tunnel sotto la collina', 'si fa da solo quando il binario incontra una collina', (c) => {
          drawRailStrip(c, 0, 1, 9, 'u');
          drawHill(c, 2, 0, 3, 3, 2, 1);
          c.save(); const cx = iso(5, 1, 0, 0.36, 0)[0]; c.beginPath(); c.rect(cx, -1000, 2000, 3000); c.clip();   // dentro la collina il treno non si vede
          drawTrainLine(c, 7.2, 1.5, 0, 1, ['diesel', 'coach', 'coach', 'coach'], {});
          c.restore();
        }, 9, 3, 3.1, 2],
        ['Alta velocità sul ponte con i fili', '', (c) => {
          tileFill(c, 9, 3, (x, y) => water(x) ? ((x + y) & 1 ? '#3f86c6' : '#4a90d0') : null);
          drawRailBridge(c, 0, 1, 6, 2, 'water');
          drawCatenary(c, 2, 1, 4, 'u', 2, 'back');
          drawTrainLine(c, 5.6, 1.5, 2, 1, ['highspeed', 'coachHs', 'coachHs'], {});
          drawCatenary(c, 2, 1, 4, 'u', 2, 'front');
          drawRailBridgeFront(c, 0, 1, 6, 2);
        }, 9, 3, 3.1, 2]]],
    ], 390, 420, 4);
    return [s1, s2, s3, s4];
  }, ROT);
  fs.mkdirSync(OUT, { recursive: true });
  sheets.forEach((d, i) => fs.writeFileSync(path.join(OUT, `treni-proposta-${i + 1}${ROT ? '-r' + ROT : ''}.png`), Buffer.from(d.split(',')[1], 'base64')));
  if (errs.length) console.log(errs.join('\n'));
  await browser.close();
})();

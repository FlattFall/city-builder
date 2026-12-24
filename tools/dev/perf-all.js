// Giro completo delle prestazioni: fotogrammi al secondo VERI (ciclo del gioco con requestAnimationFrame) in ogni
// situazione: zoom, viste (sottosuolo, traffico, tubi), strumenti in mano, edificio selezionato, finestre aperte,
// mouse che si muove, velocità 5x, e il tempo di un passo di simulazione.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [SAVE=file.json | TOWN=file.js] [ROOT=cartella] [ZS=1,2,3,4] [ONLY=testo]
//      [PROF=nome-scena:zoom] [OUT=file.json] [HOUR=22] node tools/dev/perf-all.js
//   HOUR = ora del giorno fissa (giorno e notte, daynight.js; di base mezzogiorno)
//   SAVE = una città salvata (esportata dal gioco); TOWN = modulo che costruisce la città nella pagina (module.exports = function)
//   PROF = profilo della CPU di quella scena (le funzioni che pesano di più)
//   WX = stagione:tempo (meteo), SYNC=1 = ms veri di un fotogramma invece degli fps (più stabile)
//   AB = confronto alternato nella stessa pagina (il modo più affidabile di vedere se una modifica aiuta, 0.37.4)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = process.env.ROOT || path.resolve(__dirname, '..', '..');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: +(process.env.W || 1280), height: +(process.env.H || 720) } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); window.__noConstruct = true; });
  const errors = []; page.on('pageerror', e => errors.push(e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + path.resolve(ROOT, 'index.html'));
  await page.waitForTimeout(600);
  let spots;
  if (process.env.SAVE) {
    const txt = fs.readFileSync(process.env.SAVE, 'utf8');
    const cam0 = process.env.CAM ? process.env.CAM.split(',').map(Number) : JSON.parse(txt).cam;
    console.log(await page.evaluate(([txt]) => {
      ACCIDENT.maxChance = 0; CRIME.minPop = 1e9; FIRE.minPop = 1e9; HEALTH.minPop = 1e9; HEALTH.oldAge = 0;
      localStorage.removeItem(SAVE_KEY); importSave(txt); loadGame(readSaves()[0].id); game.started = true; game.speed = 1; closeMenu();
      return 'abitanti ' + game.population + ', edifici ' + game.buildings.size;
    }, [txt]));
    spots = { citta: cam0.slice(0, 2) };
    const ap = await page.evaluate(() => { const a = [...game.buildings.values()].find(b => b.kind === 'airport'); return a ? [a.ax + 5, a.ay + 3] : null; });
    if (ap) spots.aeroporto = ap;
  } else {
    const info = await page.evaluate(require(path.resolve(process.env.TOWN || path.resolve(__dirname, 'perf-town.js'))));
    if (info.miss && info.miss.length) console.log('non piazzati:', info.miss.join('; '));
    const T = await page.evaluate(() => __town);
    spots = { servizi: [T.X0 + 20, T.rows[2] - 3], case: [T.HX + 30, T.Y0 + 30], aeroporto: T.AP, mare: [T.X0 + 20, T.SY + 2] };
  }
  await page.evaluate(([h, wx, sy]) => { window.__HOUR = h; window.__WX = wx; window.__SYNC = sy; }, [process.env.HOUR != null ? +process.env.HOUR : null, process.env.WX ? process.env.WX.split(':') : ['0', 'clear'], +(process.env.SYNC || 0)]);   // WX=stagione:tempo (weather.js), di base primavera serena
  await page.evaluate(() => {
    window.__keep = window.__keep || (() => {});
    for (let i = 0; i < 900; i++) { simUpdate(0.1); if (i % 100 === 0) __keep(); } __keep();
    window.__go = (cx, cy, zi) => { cam.zi = zi; const z = zoomLevel(); cam.x = Math.round(view.w / 2 - (cx - cy) * TW / 2 * z); cam.y = Math.round(view.h / 2 - ((cx + cy) * TH / 2 - game.map[cy | 0][cx | 0].elev * STEP) * z); requestDraw(); };
    // fps veri per ms millisecondi; mouse = il mouse gira sullo schermo (un mousemove a fotogramma); pan = la camera scorre
    window.__run = (ms, mouse, pan) => new Promise(res => {
      let n = 0, t0 = 0, worst = 0, last = 0; const x0 = cam.x, y0 = cam.y;
      const f = t => {
        if (!t0) { t0 = last = t; } else { n++; worst = Math.max(worst, t - last); last = t; }
        if (mouse) { const a = n / 9, ev = new MouseEvent('mousemove', { clientX: view.w / 2 + Math.cos(a) * view.w * 0.3, clientY: view.h / 2 + Math.sin(a * 1.3) * view.h * 0.25, bubbles: true }); canvas.dispatchEvent(ev); }
        if (pan) { cam.x = x0 + Math.sin(n / 40) * 300; cam.y = y0 + Math.cos(n / 55) * 200; requestDraw(); }
        if (t - t0 >= ms) { cam.x = x0; cam.y = y0; res([+(n * 1000 / (t - t0)).toFixed(1), Math.round(worst)]); } else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    });
    // SYNC=1: millisecondi veri di un fotogramma (disegno + raster, con una lettura di 1 pixel che obbliga il browser a
    // finire): più stabile degli fps, che ballano molto su questa macchina; risultato in fps equivalenti (1000/mediana)
    if (window.__SYNC) window.__run = (ms, mouse, pan) => new Promise(res => {
      const x0 = cam.x, y0 = cam.y, T = []; let n = 0; const t0 = performance.now();
      const step = () => {
        for (let k = 0; k < 4; k++) {
          if (pan) { cam.x = x0 + Math.sin(n / 40) * 300; cam.y = y0 + Math.cos(n / 55) * 200; }
          animT += 1 / 30; const a = performance.now(); drawFrame(); ctx.getImageData(0, 0, 1, 1); T.push(performance.now() - a); n++;
        }
        if (performance.now() - t0 < ms) setTimeout(step, 0);
        else { cam.x = x0; cam.y = y0; T.sort((p, q) => p - q); const med = T[T.length >> 1]; res([+(1000 / med).toFixed(1), Math.round(T[Math.floor(T.length * 0.95)])]); }
      };
      step();
    });
    window.__simMs = () => { const t0 = performance.now(); for (let i = 0; i < 50; i++) simUpdate(0.1); return +((performance.now() - t0) / 50).toFixed(2); };
    window.__first = kind => [...game.buildings.values()].find(b => b.kind === kind);
    window.__reset = () => {
      game.dayT = (window.__HOUR ?? 12) / 24 * DAY.len;
      if (typeof SEASON !== 'undefined') { game.dayN = +window.__WX[0] * SEASON.days; game.wx = { kind: window.__WX[1], t: 100, dur: 1e9, strike: -1 }; }
      if (game.underground) toggleUnderground(); if (typeof setMapView === 'function') setMapView(null); else if (game.trafficView) toggleTrafficView();
      if (typeof closeStats === 'function') closeStats(); if (typeof closePanel === 'function') closePanel();
      game.selected = null; game.roadDrag = null; game.roadEnd = null; game.fieldMode = null; setTool('hand'); game.speed = 1; game.hover = null;
    };
  });
  // scene: [nome, preparazione, { mouse, pan }]
  const SC = [
    ['fermo (Mano)', () => {}, {}],
    ['mouse che si muove (Mano)', () => {}, { mouse: 1 }],
    ['scorrendo la mappa', () => {}, { pan: 1 }],
    ['velocità 5x', () => { game.speed = 5; }, {}],
    ['strada in mano + mouse', () => { setTool('road'); }, { mouse: 1 }],
    ['casa in mano + mouse', () => { setTool('house'); }, { mouse: 1 }],
    ['fattoria in mano + mouse', () => { setTool('farm'); }, { mouse: 1 }],
    ['parco in mano + mouse', () => { setTool('park'); }, { mouse: 1 }],
    ['traliccio in mano + mouse', () => { setTool('pylon'); }, { mouse: 1 }],
    ['tubo in mano + mouse', () => { setTool('pipe'); }, { mouse: 1 }],
    ['demolisci + mouse', () => { setTool('demolish'); }, { mouse: 1 }],
    ['sottosuolo', () => { toggleUnderground(); }, {}],
    ['vista traffico', () => { toggleTrafficView(); }, {}],
    ['edificio selezionato (pannello)', () => { const b = __first('supermarket') || __first('farm') || __first('factory'); if (b) { game.selected = b.id; if (typeof openPanel === 'function') openPanel(b); else if (typeof showPanel === 'function') showPanel(b); } }, {}],
    ['finestra Produzione', () => { openStats(); }, {}],
    ['mappa Corrente', () => { setMapView('power'); }, {}],
    ['mappa Segnale', () => { setMapView('net'); }, {}],
    ['mappa Inquinamento', () => { setMapView('pollution'); }, {}],
    ['mappa Felicità', () => { setMapView('happy'); }, {}],
    ['mappa Servizi', () => { setMapView('services'); }, {}],
    ['fabbrica in mano + mouse', () => { setTool('factory'); }, { mouse: 1 }],
    ['antenna in mano + mouse', () => { setTool('radioMast'); }, { mouse: 1 }],
    ['radiotelescopio in mano + mouse', () => { setTool('radioTelescope'); }, { mouse: 1 }],
    ['geotermica in mano + mouse', () => { setTool('geoPlant'); }, { mouse: 1 }],
    ['pozzo in mano + mouse', () => { setTool('waterWell'); }, { mouse: 1 }],
    ['via pedonale in mano + mouse', () => { setTool('footpath'); }, { mouse: 1 }],
    ['autostrada in mano + mouse', () => { setTool('motorway'); }, { mouse: 1 }],
    ['palo della luce in mano + mouse', () => { setTool('pole'); }, { mouse: 1 }],
  ];
  const zs = (process.env.ZS || '1,2,3,4').split(',').map(Number), out = {};
  const only = process.env.ONLY, prof = process.env.PROF;
  if (process.env.WARM) for (const [cx, cy] of Object.values(spots)) for (const zi of zs) { await page.evaluate(([cx, cy, zi]) => { __reset(); __go(cx, cy, zi); }, [cx, cy, zi]); await page.evaluate(ms => __run(ms), +process.env.WARM); }   // tele e rilievi pronti prima di misurare
  console.log('passo di simulazione: ' + await page.evaluate(() => __simMs()) + ' ms, veicoli ' + await page.evaluate(() => vehicles.length + ', passanti ' + peds.length));
  // AB="nome=ora/stagione:tempo,..." (es. AB="giorno=/0:clear,notte=22/0:clear,neve=/3:snow"; con PLACE, ZS, PAN=1): confronto alternato nella stessa pagina, ROUNDS giri;
  // ms veri di un fotogramma (mediana), molto più stabile che lanciare il programma più volte
  if (process.env.AB) {
    const cfg = process.env.AB.split(',').map(x => { const [n, v] = x.split('='); const [hr, wx] = v.split('/'); return { n, hr: hr === '' ? null : +hr, wx: wx ? wx.split(':') : ['0', 'clear'] }; });
    const [cx, cy] = spots[process.env.PLACE || 'case'], res = {};
    await page.evaluate(p => { window.__PAN = p; }, +(process.env.PAN || 0));
    for (const zi of zs) {
      for (let r = 0; r < +(process.env.ROUNDS || 5); r++) for (const C of cfg) {
        const ms = await page.evaluate(([C, cx, cy, zi]) => { window.__HOUR = C.hr; window.__WX = C.wx; __reset(); __go(cx, cy, zi);
          const T = [], x0 = cam.x, y0 = cam.y; for (let i = 0; i < 70; i++) { animT += 1 / 30; if (window.__PAN) { cam.x = x0 + Math.sin(i / 10) * 200; cam.y = y0 + Math.cos(i / 14) * 120; } const a = performance.now(); drawFrame(); ctx.getImageData(0, 0, 1, 1); if (i >= 10) T.push(performance.now() - a); }
          cam.x = x0; cam.y = y0; T.sort((p, q) => p - q); return T[T.length >> 1]; }, [C, cx, cy, zi]);
        ((res[zi] = res[zi] || {})[C.n] = res[zi][C.n] || []).push(ms);
      }
      console.log('zoom ' + zi + ': ' + cfg.map(C => { const v = res[zi][C.n].slice().sort((a, b) => a - b); return C.n + ' ' + v[v.length >> 1].toFixed(1) + ' ms'; }).join(' | '));
    }
    if (errors.length) console.log('ERRORI', [...new Set(errors)].slice(0, 8).join('\n'));
    await browser.close(); return;
  }
  for (const [place, [cx, cy]] of Object.entries(spots)) {
    for (const [name, setup, opt] of SC) {
      if (only && !(place + ' ' + name).includes(only)) continue;
      const row = [];
      for (const zi of zs) {
        await page.evaluate(([cx, cy, zi]) => { __reset(); __go(cx, cy, zi); }, [cx, cy, zi]);
        await page.evaluate(setup);
        await page.evaluate(() => __keep());
        await page.evaluate(([m, p]) => __run(900, m, p), [opt.mouse, opt.pan]);   // le tele si preparano
        let cdp = null;
        if (prof === name + ':' + zi || prof === place + ' ' + name + ':' + zi) { cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 200 }); await cdp.send('Profiler.start'); }
        const r = await page.evaluate(([m, p]) => __run(1800, m, p), [opt.mouse, opt.pan]);
        if (cdp) {
          const { profile } = await cdp.send('Profiler.stop');
          const self = new Map(), byId = new Map(profile.nodes.map(n => [n.id, n]));
          const dt = profile.timeDeltas, tot = dt.reduce((a, b) => a + b, 0);
          profile.samples.forEach((id, i) => { const n = byId.get(id), k = (n.callFrame.functionName || '(anonima)') + ' ' + path.basename(n.callFrame.url || '') + ':' + n.callFrame.lineNumber; self.set(k, (self.get(k) || 0) + dt[i]); });
          console.log('   PROFILO ' + place + ' / ' + name + ' zoom ' + zi + ':\n' + [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 28).map(([k, v]) => '     ' + (v * 100 / tot).toFixed(1).padStart(5) + '%  ' + k).join('\n'));
        }
        row.push(r[0] + '/' + r[1]);
        out[place + ' | ' + name + ' | z' + zi] = r;
      }
      console.log((place + ' | ' + name).padEnd(52) + row.map(s => s.padStart(10)).join(''));
    }
  }
  await page.evaluate(() => __reset());
  if (process.env.OUT) fs.writeFileSync(process.env.OUT, JSON.stringify(out, null, 1));
  if (errors.length) console.log('ERRORI', [...new Set(errors)].slice(0, 8).join('\n'));
  await browser.close();
})();

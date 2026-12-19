// "Scimmia": gioca a caso con mouse e tastiera veri (strumenti, clic, trascinamenti, tasti, zoom, pannelli, finestre,
// salva e carica) e raccoglie gli errori della pagina. Serve a trovare gli errori che le prove scritte a mano non vedono.
// Uso: NODE_PATH=/opt/npm-tools/node_modules [SEED=1] [STEPS=1500] [TOWN=1 | SAVE=file.json] [W=1280 H=720] [PHONE=1] [PROTEST=1] node tools/dev/monkey-test.js
//   TOWN=1: nella città di prova con tutti gli edifici (perf-town.js); altrimenti una mappa nuova a caso
//   PHONE=1: schermo da telefono in orizzontale
// Con un errore: stampa l'errore e le ultime azioni fatte (con lo stesso SEED rifà le stesse azioni).
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
(async () => {
  let seed = +(process.env.SEED || 1);
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const W = process.env.PHONE ? 844 : +(process.env.W || 1280), H = process.env.PHONE ? 390 : +(process.env.H || 720);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  const errs = [], log = [];
  page.on('pageerror', e => errs.push(e.message + '\n    ' + (e.stack || '').split('\n').slice(1, 5).join('\n    ')));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  await page.waitForTimeout(500);
  if (process.env.TOWN) await page.evaluate(require('./perf-town.js'));
  else if (process.env.SAVE) await page.evaluate(([txt]) => { localStorage.removeItem(SAVE_KEY); importSave(txt); loadGame(readSaves()[0].id); game.started = true; closeMenu(); }, [fs.readFileSync(process.env.SAVE, 'utf8')]);
  else await page.evaluate(s => { newGame(s, 128); game.started = true; closeMenu(); centerCamera(); }, 1000 + seed % 1000);
  await page.evaluate(() => { unlockAll(); game.money = 1e9; game.speed = 2; if (window.__town) __center(__town.HX + 20, __town.Y0 + 30, 2); });
  if (process.env.PROTEST) await page.evaluate(() => { const P = protestState(); P.eval = protestEval(); const k = Object.keys(PROTEST_CAUSES).sort((a, b) => (P.eval.avg[a] || 0) - (P.eval.avg[b] || 0))[0]; protestStart(k); P.march.next = 0; });   // PROTEST=1: manifestazione subito (protest.js)
  const KEYS = ['1', '2', '3', '4', '5', '6', '0', 'r', 'v', 't', 'u', 'c', 'm', 'p', 'o', 'g', ' ', 'Escape', 'Escape', 'q', 'e', 'Enter', 'w', 'a', 's', 'd', 'ArrowLeft', 'ArrowUp'];
  const steps = +(process.env.STEPS || 1500);
  const pt = () => [Math.round(60 + rnd() * (W - 120)), Math.round(70 + rnd() * (H - 190))];
  let done = 0;
  for (; done < steps && !errs.length; done++) {
    const r = rnd();
    let a;
    try {
      if (r < 0.2) { const k = pick(KEYS); a = 'tasto ' + JSON.stringify(k); await page.keyboard.press(k); }
      else if (r < 0.4) { const [x, y] = pt(); a = `clic ${x},${y}`; await page.mouse.click(x, y); }
      else if (r < 0.55) { const [x, y] = pt(), d = pick([[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1]]), n = 20 + Math.round(rnd() * 160); a = `trascina ${x},${y} -> ${x + d[0] * n},${y + d[1] * n}`;
        await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + d[0] * n / 2, y + d[1] * n / 2, { steps: 3 }); await page.mouse.move(x + d[0] * n, y + d[1] * n, { steps: 3 }); await page.mouse.up(); }
      else if (r < 0.62) { const [x, y] = pt(); a = `muovi ${x},${y}`; await page.mouse.move(x, y, { steps: 4 }); }
      else if (r < 0.67) { const [x, y] = pt(), dy = pick([-240, -120, 120, 240]); a = `rotella ${dy} a ${x},${y}`; await page.mouse.move(x, y); await page.mouse.wheel(0, dy); }
      else if (r < 0.7) { const [x, y] = pt(); a = `clic destro ${x},${y}`; await page.mouse.click(x, y, { button: 'right' }); }
      else if (r < 0.9) {   // un pulsante visibile a caso (barra, sottomenu, pannello, finestre): mai Esci, Segnala, Nuova mappa
        const res = await page.evaluate(k => {
          const els = [...document.querySelectorAll('button, .tool, .subtool, .subtab, .ptabbtn, .pchoice, .vw-item, .vw-tab, .vw-plus, .vw-row button, [data-tool], [data-section]')]
            .filter(e => { const b = e.getBoundingClientRect(); if (b.width < 4 || b.height < 4 || e.disabled) return false; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none') return false;
              const t = (e.id || '') + ' ' + (e.textContent || ''); return !/Esci|Segnala|bug|Nuova mappa|Elimina|Importa|Esporta|schermo|fs-btn|Invia/i.test(t) && e.id !== 'fs-btn'; });
          if (!els.length) return null;
          const e = els[Math.floor(k * els.length)], b = e.getBoundingClientRect();
          return { x: b.left + b.width / 2, y: b.top + b.height / 2, t: (e.id || e.className || e.tagName) + ' "' + (e.textContent || '').trim().slice(0, 24) + '"' };
        }, rnd());
        if (res) { a = 'pulsante ' + res.t; await page.mouse.click(res.x, res.y); } else a = 'nessun pulsante';
      }
      else if (r < 0.94) { a = 'velocità'; await page.evaluate(v => { if (game.started && !menuIsOpen()) setSpeed(v); }, pick([1, 2, 5, 5])); }
      else if (r < 0.97) { a = 'salva e carica'; await page.evaluate(() => { if (!game.started) return; if (menuIsOpen()) closeMenu(); const n = readSaves().length; saveGame('scimmia', true); const s = readSaves(); if (s.length > n || s.length) loadGame(s[0].id); game.started = true; if (menuIsOpen()) closeMenu(); game.money = 1e9; }); }
      else { a = 'aspetta'; await page.waitForTimeout(300); }
    } catch (e) { errs.push('azione "' + a + '": ' + e.message.split('\n')[0]); }
    log.push(done + ' ' + a); if (log.length > 30) log.shift();
    if (done % 12 === 0) { await page.waitForTimeout(60); await page.evaluate(() => { if (!game.started) { game.started = true; } if (menuIsOpen() && Math.random() < 0.7) closeMenu(); game.money = Math.max(game.money, 1e8); }).catch(e => errs.push('pagina: ' + e.message.split('\n')[0])); }
  }
  await page.waitForTimeout(400);
  const st = await page.evaluate(() => ({ ed: game.buildings.size, ab: game.population, veicoli: vehicles.length, strade: game.roads, ponti: game.bridges.size, svincoli: (game.interchanges || []).length, treni: (game.trains || []).length })).catch(() => ({}));
  console.log(`seme ${process.env.SEED || 1}: ${done} azioni`, JSON.stringify(st));
  if (errs.length) { console.log('ERRORI:\n' + [...new Set(errs)].slice(0, 5).join('\n')); console.log('ultime azioni:\n  ' + log.join('\n  ')); if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT }); }
  else console.log('nessun errore');
  await browser.close();
  process.exit(errs.length ? 1 : 0);
})();

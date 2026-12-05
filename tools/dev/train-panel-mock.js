// Prova della finestra del deposito dei treni (comporre il treno): locomotiva, vagoni, ordine, riepilogo.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/train-panel-mock.js [file.png]
const path = require('path');
const { chromium } = require('playwright');
const OUT = process.argv[2] || '/home/claude/shots/treni-officina.png';
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  await page.addInitScript(() => { localStorage.setItem('citybuilder.lang', 'it'); localStorage.setItem('citybuilder.tutorial', 'off'); });
  await page.goto('file://' + path.resolve(__dirname, '..', '..', 'index.html'));
  if (!(await page.evaluate(() => typeof drawRailcar === 'function'))) await page.addScriptTag({ path: path.resolve(__dirname, '..', '..', 'js', 'trains.js') });
  await page.waitForTimeout(300);
  await page.evaluate(() => {
    newGame(4242, 128); game.started = true; closeMenu(); document.getElementById('menu').hidden = true;
    DETAIL = true; FINE = true; animT = 1.3;
    // icone: il vagone visto di lato (verso destra), su un pezzetto di binario
    const icon = (t, w = 120, hgt = 70, k = 2.6) => {
      const cv = document.createElement('canvas'); cv.width = w * 2; cv.height = hgt * 2;
      const c = cv.getContext('2d'); c.scale(2, 2); c.translate(w / 2, hgt * 0.68); c.scale(k, k);
      const a = iso(0, 0, 1, 0.5, 0); c.translate(-a[0], -a[1]);
      drawRailStrip(c, 0.45, 0, 1.1 > 1 ? 1 : 1, 'u');
      drawRailcar(c, 1, 0.5, 0, 1, t);
      return cv.toDataURL();
    };
    const kmh = s => s;
    const sel = 'diesel', train = ['diesel', 'boxcar', 'hopper', 'hopper', 'tank'];
    const st = document.createElement('style');
    st.textContent = `
      #tmock { position: fixed; left: 50%; top: 52%; transform: translate(-50%, -50%); width: 900px; z-index: 50;
        background: #262b44; border: 2px solid #5d6aa8; border-radius: 6px; padding: 12px 16px; box-shadow: 4px 4px 0 rgba(0,0,0,.4);
        font: 13px monospace; color: #e8ecf4; }
      #tmock h2 { margin: 0 0 4px; color: #ffd966; font-size: 17px; display: flex; align-items: center; gap: 10px; }
      #tmock h2 .x { margin-left: auto; color: #94b0c2; }
      #tmock .lbl { margin: 12px 0 6px; color: #94b0c2; font-size: 11px; text-transform: uppercase; letter-spacing: 1px; }
      #tmock .locos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
      #tmock .card { background: #1e2236; border: 2px solid #3a4270; border-radius: 5px; padding: 6px; text-align: left; }
      #tmock .card.on { border-color: #ffd966; background: #2e3456; }
      #tmock .card img { width: 100%; height: 66px; object-fit: contain; display: block; }
      #tmock .card b { display: block; color: #fff; margin-top: 2px; }
      #tmock .bar { height: 6px; background: #14172a; border-radius: 3px; margin: 4px 0 3px; }
      #tmock .bar i { display: block; height: 100%; background: linear-gradient(90deg,#5fae4c,#ffd966,#ee5a26); border-radius: 3px; }
      #tmock .small { color: #94b0c2; font-size: 11px; }
      #tmock .tabs { display: flex; gap: 6px; margin-bottom: 6px; }
      #tmock .tab { padding: 3px 10px; border: 2px solid #3a4270; border-radius: 4px; color: #94b0c2; }
      #tmock .tab.on { border-color: #ffd966; color: #ffd966; }
      #tmock .wagons { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; }
      #tmock .wag { position: relative; }
      #tmock .wag .plus { position: absolute; right: 6px; top: 6px; background: #3f9a52; color: #fff; border-radius: 50%; width: 20px; height: 20px; text-align: center; line-height: 20px; font-weight: bold; }
      #tmock .strip { display: flex; align-items: flex-end; gap: 2px; background: #14172a; border: 2px solid #3a4270; border-radius: 5px; padding: 6px; overflow: hidden; }
      #tmock .car { position: relative; width: 118px; text-align: center; }
      #tmock .car img { width: 118px; height: 64px; object-fit: contain; display: block; }
      #tmock .car .rm { position: absolute; right: 2px; top: 0; background: #e04848; color: #fff; border-radius: 50%; width: 18px; height: 18px; line-height: 18px; font-size: 12px; }
      #tmock .car .mv { color: #94b0c2; font-size: 12px; }
      #tmock .car.loco { outline: 2px solid #ffd966; border-radius: 4px; }
      #tmock .empty { width: 118px; height: 64px; border: 2px dashed #3a4270; border-radius: 4px; color: #3a4270; display: flex; align-items: center; justify-content: center; font-size: 22px; }
      #tmock .sum { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-top: 10px; }
      #tmock .chip { background: #1e2236; border-radius: 4px; padding: 6px 8px; }
      #tmock .chip b { display: block; color: #ffd966; font-size: 16px; }
      #tmock .route { margin-top: 10px; background: #1e2236; border-radius: 4px; padding: 6px 8px; color: #c9d2dc; }
      #tmock .route span { color: #ffd966; }
      #tmock .btns { display: flex; gap: 10px; justify-content: flex-end; margin-top: 12px; }
      #tmock .btn { padding: 7px 16px; border-radius: 4px; border: 2px solid #5d6aa8; background: #1e2236; color: #e8ecf4; }
      #tmock .btn.go { background: #3f9a52; border-color: #6fd27e; color: #fff; font-weight: bold; }
    `;
    document.head.appendChild(st);
    const L = LOCOS, W = WAGONS;
    const box = document.createElement('div'); box.id = 'tmock';
    const cap = train.slice(1).filter(t => W[t].kind === 'freight').reduce((s, t) => s + W[t].cap, 0);
    const seats = train.slice(1).filter(t => W[t].kind === 'pass').reduce((s, t) => s + W[t].cap, 0);
    const cost = L[sel].cost + train.slice(1).reduce((s, t) => s + W[t].cost, 0);
    box.innerHTML = `
      <h2>🚂 Deposito dei treni — nuovo treno <span class="x">✕</span></h2>
      <div class="small">Il primo treno lo componi qui appena costruisci il deposito. Poi lo apri quando vuoi per cambiarlo o comprarne un altro: il treno torna qui e riparte cambiato.</div>
      <div class="lbl">1. Scegli la locomotiva</div>
      <div class="locos">${Object.keys(L).map(t => `<div class="card ${t === sel ? 'on' : ''}"><img src="${icon(t, 160, 70, 2.3)}"><b>${L[t].name}</b>
        <div class="bar"><i style="width:${Math.round(L[t].kmh / 300 * 100)}%"></i></div>
        <div class="small">${L[t].kmh} km/h · fino a ${L[t].wagons} vagoni · ${L[t].cost.toLocaleString('it')} €</div></div>`).join('')}</div>
      <div class="lbl">2. Aggiungi i vagoni</div>
      <div class="tabs"><div class="tab on">Merci</div><div class="tab">Passeggeri</div></div>
      <div class="wagons">${['boxcar', 'hopper', 'tank', 'logs', 'container'].map(t => `<div class="card wag"><span class="plus">+</span><img src="${icon(t, 160, 60, 2.2)}"><b>${W[t].name}</b>
        <div class="small">${W[t].cap} pezzi · ${W[t].cost} €</div><div class="small">${W[t].cargo}</div></div>`).join('')}</div>
      <div class="lbl">3. Il tuo treno (trascina per cambiare l'ordine) — ${train.length - 1}/${L[sel].wagons} vagoni</div>
      <div class="strip">${train.slice().reverse().map((t, i) => {
        const loco = i === train.length - 1;
        return `<div class="car ${loco ? 'loco' : ''}">${loco ? '' : '<span class="rm">✕</span>'}<img src="${icon(t, 130, 64, 2.4)}"><div class="mv">${loco ? 'locomotiva' : '◀ ▶'}</div></div>`;
      }).join('')}<div class="empty">+</div></div>
      <div class="sum">
        <div class="chip">Velocità<b>${L[sel].kmh} km/h</b></div>
        <div class="chip">Merci<b>${cap} pezzi</b></div>
        <div class="chip">Posti<b>${seats}</b></div>
        <div class="chip">Lunghezza<b>${train.length} vagoni</b></div>
        <div class="chip">Costo<b>${cost.toLocaleString('it')} €</b></div>
      </div>
      <div class="route">4. Fermate: <span>Deposito → Stazione A (carica il grano della fattoria vicina) → Stazione B (scarica al magazzino) → di nuovo A</span> &nbsp;<i class="small">(clic sulle stazioni sulla mappa)</i></div>
      <div class="btns"><div class="btn">Annulla</div><div class="btn go">Compra e fai partire</div></div>`;
    document.body.appendChild(box);
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: OUT });
  await browser.close();
})();

// Prova delle entrate grandi: città già avviata (tutto sbloccato, soldi a volontà). Si misura quanto rende ogni cosa.
// min 0: città (condomini, servizi, supermercato, catena alimentare) - min 15: aeroporto con 2 aerei passeggeri in giro
// - min 30: riciclaggio - min 45: tasse al massimo - min 60: centrale solare ed eolica
(() => {
  const E = window.ECO; const S = {};
  unlockAll(); game.money = 5e6;
  const gw = (x, y) => groundwaterAt(x, y) > 0.3;
  E.think = () => {
    const t = (game.simT || 0) / 60;
    if (!S.a) {
      S.a = 1;
      for (const x of [20, 28, 36, 44, 52, 60, 68]) E.road(x, 30, x, 63); for (const y of [30, 40, 50, 57]) E.road(20, y, 68, y);
      E.place('substation', 34, 65, [30, 65, 38, 65], (x, y) => y === 65);
      E.road(40, 65, 40, 108); E.road(41, 84, 80, 84); E.road(80, 65, 80, 84);
      for (const x0 of [41, 47]) { const s = E.place('sewage', x0, 108, [36, 104, 60, 109]); }
      for (let i = 0; i < 12; i++) E.place('waterWell', 44, 45, [16, 26, 72, 63], gw);
      for (let i = 0; i < 8; i++) E.place('condoPop', 44, 60, [14, 46, 72, 63]);
      for (const k of ['supermarket', 'policeSmall', 'clinic', 'fireSmall', 'school', 'park', 'townHall', 'police', 'fireStation', 'hospital', 'cemetery', 'highSchool']) E.place(k, 44, 45);
      E.road(20, 66, 20, 80); E.road(20, 70, 39, 70); E.place('landfill', 26, 72, [14, 66, 39, 84]);
      // lavoro: fattorie, magazzino, fabbrica, panificio
      E.road(20, 20, 68, 20); for (const x of [28, 44, 60]) E.road(x, 20, x, 30);
      const wh = E.place('warehouse', 44, 33); const fa = E.place('factory', 52, 33); const bk = E.place('bakery', 36, 33);
      const mk = E.all('supermarket')[0];
      E.dest(wh, fa); E.dest(fa, bk); E.dest(bk, mk); E.dest(fa, mk); E.dest(wh, mk);
      for (let i = 0; i < 6; i++) { const f = E.place('farm', 44, 18, [18, 6, 70, 28]); if (f) { E.fields(f, 16); E.dest(f, wh); } }
      for (let i = 0; i < 2; i++) { const l = E.place('livestock', 30, 12, [18, 4, 70, 28]); if (l) { setAnimal(l, 'chickenFarm'); E.dest(l, mk); } }
      S.money0 = game.money;
    }
    if (t >= 15 && !S.b) {
      S.b = 1;
      const A = E.place('airport', 46, 66, [41, 65, 78, 80]);
      S.air = A;
      if (A) for (let i = 0; i < 2; i++) { airportBuy(A, 'pax'); }
      if (A) for (const p of A.planes) { p.active = true; p.dest = 'giro'; }
      E.acts.push([game.simT, 'aerei ' + (A ? A.planes.length : 'NO')]);
    }
    if (t >= 30 && !S.c) { S.c = 1; const r = E.place('recycling', 30, 68, [14, 65, 39, 84]); E.acts.push([game.simT, 'ricicl ' + !!r]); }
    if (t >= 45 && !S.d) { S.d = 1; game.taxRate = TAX.max; E.acts.push([game.simT, 'tasse ' + taxRate()]); }
    if (t >= 60 && !S.e) { S.e = 1; for (let i = 0; i < 2; i++) E.place('solarPlant', 64, 50, [14, 26, 72, 63]); for (let i = 0; i < 2; i++) E.place('windPlant', 24, 50, [14, 26, 72, 63]); }
    // case nuove se piene (fino a 14 condomini)
    if (E.all('condoPop').length < 14) { const h = E.all('condoPop'); if (h.every(b => b.residents >= houseCap(b) - 2)) E.place('condoPop', 30, 60, [14, 46, 72, 63]); }
    for (const w of E.all('waterWell')) {} 
    if (game.waterSum && game.waterSum.cover < 0.95 && E.all('waterWell').length < 30) E.place('waterWell', 44, 45, [10, 10, 76, 63], gw);
  };
})();
window.ECO.debug = () => {
  const homes = [...game.buildings.values()].filter(isHome);
  return ['airport', 'recycling', 'landfill', 'windPlant'].map(k => { const b = window.ECO.all(k)[0]; if (!b) return k + ' -'; const near = homes.filter(h => distToBuilding(b, h.ax, h.ay) <= jobRadiusOf(k)); return k + ' @' + b.ax + ',' + b.ay + ' w' + b.workers + '/' + jobsOf(b) + ' near ' + near.length + ' free ' + near.reduce((a, h) => a + h.residents - h.employed, 0) + ' minD ' + Math.min(...homes.map(h => distToBuilding(b, h.ax, h.ay))); }).join(' | ') + ' || condos ' + homes.map(h => h.ax + ',' + h.ay + ':' + h.residents + '/' + h.employed).join(' ');
};

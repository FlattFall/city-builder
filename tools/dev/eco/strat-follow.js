// Giocatore che segue il gioco (20/12, prima versione ufficiale): guarda le tre barre di cosa chiede la gente
// (demand.js), riscuote gli obiettivi, compra gli sblocchi quando servono, usa i cantieri e le destinazioni automatiche
// come chi gioca col mouse. Serve a misurare la progressione: quando arrivano i livelli della città, gli obiettivi,
// quanti soldi ci sono, se la città si blocca.
//   OPT='{"rush":1}'  = all'inizio 30 case subito (come fa l'utente: "faccio subito un botto di case")
//   OPT='{"slow":1}'  = gioca piano: una cosa ogni 30 s, riserva alta
//   OPT='{"tour":1}'  = punta sul turismo e sullo svago (hotel, museo, parchi, cinema)
(() => {
  const E = window.ECO; const R = window.ECO_OPT || {};
  const S = { tick: 0, ring: 0, chain: 0, tl: [], lastLevel: -1, dm: [], claimed: [] };
  E.timeline = S.tl;
  const now = () => Math.round((game.simT || 0) / 60 * 10) / 10;
  const note = s => S.tl.push(now() + "' " + s);
  const has = k => E.all(k).length;
  const gw = (x, y) => groundwaterAt(x, y) > 0.3;
  const reserve = () => R.slow ? 4000 : 1000;
  const can = c => game.money - c >= reserve();
  // come col mouse: cantiere e destinazioni automatiche
  const put = (kind, cx, cy, box, test) => {
    const b = E.place(kind, cx, cy, box, test);
    if (b) { if (typeof startConstruction === 'function') startConstruction(b); if (typeof autoDests === 'function') autoDests(b); }
    return b;
  };
  const RES = [14, 36, 78, 63], IND = [14, 4, 78, 35];
  // strade a reticolo che si allarga ad anelli intorno al centro (46, 52)
  const grid = k => {
    const x0 = Math.max(14, 46 - 8 * k), x1 = Math.min(78, 46 + 8 * k), y0 = Math.max(6, 60 - 8 * k);
    for (let x = x0; x <= x1; x += 8) E.road(x, y0, x, 63);
    for (let y = 60; y >= y0; y -= 8) E.road(x0, y, x1, y);
    S.ring = k; note('strade anello ' + k);
  };
  const tryHouse = () => {
    if (S.dry > 0) return null;   // prima l'acqua (come dice la barra delle case)
    const cond = (game.population || 0) > 150 && can(2500 + 1500);
    const k = cond ? 'condoPop' : 'houseTown';
    for (let pass = 0; pass < 2; pass++) {
      const b = put(k, 46, 56, [14, 36, 78, 63]);
      if (b) return b;
      if (S.ring < 5 && can(1500)) grid(S.ring + 1); else break;
    }
    return null;
  };
  const wh = () => E.all('warehouse')[0];
  // dove abita chi cerca lavoro (come la zona dei lavoratori che si vede con l'attività in mano)
  const idleHomes = () => [...game.buildings.values()].filter(h => isHome(h) && (h.residents || 0) > (h.employed || 0));
  const ind = (kind, unlock, setup) => {
    const H = idleHomes(), R0 = kind === 'farm' ? 26 : 18;
    if (!H.length && kind !== 'warehouse' && kind !== 'goodsWarehouse') return null;
    let sx = 0, sy = 0; for (const h of H) { sx += h.ax; sy += h.ay; }
    const jx = H.length ? Math.round(sx / H.length) : 46;
    const near = (x, y) => !H.length || H.some(h => Math.abs(h.ax - x) + Math.abs(h.ay - y) <= R0);
    if (unlock && !E.unlock(unlock)) return null;
    let b = put(kind, jx, 34, [14, 4, 78, 63], near);
    if (!b && S.ring < 5 && can(1500)) { grid(S.ring + 1); b = put(kind, jx, 34, [14, 4, 78, 63], near); }
    if (!b) S.indFail = (S.indFail || 0) + 1;
    if (b) { note(kind); if (setup) setup(b); }
    return b;
  };
  const farm = () => ind('farm', null, f => E.fields(f, 14));
  // catena delle attività, nell'ordine in cui le prende un giocatore che segue i Progressi
  const CHAIN = [
    () => farm(), () => has('warehouse') ? true : ind('warehouse'),
    () => ind('factory', 'factory'), () => ind('bakery', 'bakery'),
    () => ind('livestock', 'livestock', l => setAnimal(l, 'cowFarm')), () => ind('dairy', 'dairy'),
    () => farm(), () => ind('slaughterhouse', 'slaughterhouse'),
    () => has('school') ? ind('officeSmall') : farm(),
    () => ind('livestock', null, l => setAnimal(l, 'chickenFarm')),
    () => ind('forestry', 'forestry'), () => ind('sawmill', 'sawmill'), () => ind('goodsWarehouse'),
    () => ind('furnitureFactory', 'furnitureFactory'), () => ind('furnitureStore', 'furnitureStore'),
    () => farm(), () => ind('officeSmall'),
    () => ind('textileMill', 'textileMill'), () => ind('clothingFactory', 'clothingFactory'), () => ind('clothingStore', 'clothingStore'),
    () => ind('livestock', null, l => setAnimal(l, 'sheepFarm')), () => farm(), () => ind('officeSmall'),
  ];
  const forestBox = [76, 18, 92, 62];
  E.think = () => {
    S.tick++;
    const pop = game.population || 0;
    if (game.goals && game.goals.level !== S.lastLevel) { if (S.lastLevel >= 0) note('LIVELLO ' + CITY_LEVELS[game.goals.level].name + ' (' + pop + ' ab, ' + Math.round(game.money) + ' €)'); S.lastLevel = game.goals.level; }
    for (const g of goalsShown()) if (goalDone(g)) { claimGoal(g.id); S.claimed.push(g.id); note('obiettivo ' + g.id); }
    if (!S.start) {
      S.start = 1; grid(1);
      E.place('substation', 34, 65, [30, 65, 38, 65], (x, y) => y === 65);
      E.road(40, 65, 40, 108);
      const sw = E.place('sewage', 41, 108, [36, 104, 46, 109]); if (sw) E.pipeTo(sw);
      put('waterWell', 46, 58, RES, gw);
      const n = R.rush ? 30 : 6;
      for (let i = 0; i < n; i++) if (!tryHouse()) break;
      S.mk = put('supermarket', 46, 50, RES);
      note('inizio: ' + has('houseTown') + ' case');
      return;
    }
    if (R.slow && S.tick % 6) return;
    const D = demandCompute().v;
    if (S.tick % 12 === 0) S.dm.push([now(), +D.res.toFixed(2), +D.job.toFixed(2), +D.com.toFixed(2)]);
    const homes = [...game.buildings.values()].filter(isHome);
    // acqua e scarico
    const ws = game.waterSum || {};
    const dry = homes.filter(h => !h.build && h.residents > 0 && (h.watered || 0) < 0.5).length;
    S.dry = dry;
    if (dry > 0 && game.money >= 900) {
      if (has('sewage') * WATER.sewage < (ws.demand || 0) * 1.02) { const sw = E.place('sewage', 50, 108, [36, 104, 70, 109]); if (sw) { E.pipeTo(sw); note('scarico'); return; } }
      if (put('waterWell', 46, 50, [14, 6, 78, 63], gw)) { note('pozzo'); return; }
    }
    // servizi quando la città cresce (come chi legge i consigli)
    const svc = [['clinic', 20], ['policeSmall', 25], ['fireSmall', 30], ['school', 40], ['garden', 30], ['landfill', 60], ['park', 90], ['townHall', 120], ['library', 150], ['pharmacy', 160], ['policeSmall', 200, 2], ['cemetery', 220], ['roadDepot', 260], ['radioMast', 280], ['fireSmall', 260, 2], ['clinic', 300, 2], ['school', 320, 2], ['highSchool', 360], ['park', 400, 2]];
    for (const [k, p, n] of svc) if (pop >= p && has(k) < (n || 1) && can(BUILDINGS[k].cost + 1000)) {
      if (k === 'cemetery' && !E.unlock('cemetery')) continue;
      if (k === 'highSchool' && !E.unlock('highSchool')) continue;
      if (k === 'landfill') { E.road(56, 65, 56, 90); if (put('landfill', 60, 72, [44, 65, 76, 92])) { note('discarica'); return; } continue; }
      if (put(k, 46, 48, RES)) { note(k); return; }
    }
    // case vuote perché lì la gente non sta bene: come chi apre il pannello della casa, si mette il servizio che manca
    if (S.tick % 4 === 0) {
      const FIX = { food: 'supermarket', school: 'school', health: 'clinic', fireSafety: 'fireSmall', safety: 'policeSmall', crime: 'policeSmall', parks: 'garden', cemetery: 'cemetery', hall: 'townHall', trash: 'landfill', culture: 'library', net: 'radioMast', roads: 'roadDepot' };
      const UNL = { cemetery: 'cemetery' };
      for (const h of homes.filter(happyBlocksArrival).slice(0, 3)) {
        const w = h.happyWhy || {}; const ks = Object.keys(w).filter(k => w[k] < 0 && FIX[k]).sort((p, q) => w[p] - w[q]);
        for (const k of ks) {
          const kind = FIX[k]; if ((kind === 'townHall' || kind === 'cemetery') && has(kind)) continue;
          if (!can(BUILDINGS[kind].cost + 500)) continue;
          if (UNL[kind] && !E.unlock(UNL[kind])) continue;
          if (kind === 'landfill') { E.road(56, 65, 56, 90); if (put('landfill', 60, 72, [44, 65, 76, 92])) { note('discarica (case vuote)'); return; } continue; }
          if (put(kind, h.ax, h.ay, [Math.max(14, h.ax - 9), Math.max(4, h.ay - 9), Math.min(78, h.ax + 9), Math.min(63, h.ay + 9)])) { note(kind + ' per le case vuote (' + k + ')'); return; }
        }
      }
    }
    // le tre barre: la più alta comanda
    const top = Object.entries(D).sort((a, b) => b[1] - a[1])[0];
    if (top[1] >= 0.3) {
      if (top[0] === 'res') { if (can(R.tour ? 400 : 300)) { const h = tryHouse(); if (h) { if (S.tick % 4 === 0) tryHouse(); return; } } }
      else if (top[0] === 'job') {
        if (S.chain < CHAIN.length) { const r = CHAIN[S.chain](); if (r) { S.chain++; return; } }
        else if (can(1500)) { if (S.tick % 2 ? farm() : ind('officeSmall')) return; }
        // il passo della catena costa troppo: lavoro che costa poco (fattoria, o uffici se la gente ha studiato)
        if (S.tick % 3 === 0 && can(800)) { if (has('school') && S.tick % 2 && can(4000) ? ind('officeSmall') : farm()) return; }
      } else {
        const w = cityHappyWhy() || {};
        const food = w.food != null && w.food < 2;
        if (food && !has('warehouse') && can(800)) { if (ind('warehouse')) return; }
        if (food && has('supermarket') < 1 + Math.floor(pop / 250) && can(1500)) { if (put('supermarket', 30, 50, RES)) { note('supermercato'); return; } }
        if (food && can(1200) && has('farm') < 2 + Math.floor(pop / 40) && S.tick % 6 === 0) { if (farm()) return; }
        if (!food && (w.parks || 0) < 0 && can(2500) && S.tick % 3 === 0) { if (put(pop > 200 ? 'park' : 'garden', 40, 46, RES)) { note('parco'); return; } }
        const fun = [['library', null], ['pitch', null], ['cinema', 'cinema'], ['pool', 'pool'], ['theatre', 'theatre']];
        if (!food && !((w.parks || 0) < 0) && pop >= 200) for (const [k, u] of fun) if (has(k) < 1 + Math.floor(pop / 600) && can((u ? UNLOCK_BY_ID[u].cost : 0) + BUILDINGS[k].cost + 2000)) { if (u && !E.unlock(u)) continue; if (put(k, 52, 46, RES)) { note(k); return; } }
      }
    }
    // turismo
    if (R.tour && pop > 120 && can(8000 + 6000) && has('hotel') < 1 + Math.floor(pop / 400)) { if (E.unlock('hotel') && put('hotel', 46, 46, RES)) { note('hotel'); return; } }
    if (R.tour && has('hotel') && !has('museum') && can(10000 + 7000)) { if (E.unlock('museum') && put('museum', 46, 44, RES)) { note('museo'); return; } }
    // soldi in avanzo: miglioramenti
    if (game.money > 25000) for (const k of ['farm', 'livestock', 'factory', 'bakery', 'dairy']) for (const b of E.all(k)) if ((b.level || 0) < 2 && can(upgradeCost(b) + 8000)) { E.upgrade(b); return; }
  };
  E.diag = () => {
    const H = [...game.buildings.values()].filter(isHome);
    const d = { homes: H.length, blocked: H.filter(happyBlocksArrival).length, unreach: H.filter(h => h.unreachable).length, dry: H.filter(h => (h.watered || 0) < 0.5).length, dark: H.filter(h => (h.powered || 0) < 0.5).length, build: H.filter(h => h.build).length,
      happy: H.map(h => Math.round(h.happy || 0)).sort((a, b) => a - b).filter((v, i, A) => i % Math.max(1, Math.floor(A.length / 8)) === 0) };
    const f = E.all('farm'); d.farmDests = f.slice(0, 4).map(b => b.dests.map(id => (game.buildings.get(id) || {}).kind).join('+') + ' store ' + JSON.stringify(b.store));
    d.mk = E.all('supermarket').map(b => JSON.stringify(b.store) + ' w' + b.workers);
    d.arriving = vehicles.filter(v => v.arrival).length; d.veh = {}; for (const v of vehicles) { const k = v.kind + (v.arrival ? ':arr' : v.commute ? ':com' : ''); d.veh[k] = (d.veh[k] || 0) + 1; }
    d.rooms = H.filter(h => houseCap(h) > h.residents).slice(0, 12).map(h => h.kind + '@' + h.ax + ',' + h.ay + ' ' + h.residents + '/' + houseCap(h) + ' inc' + h.incoming + ' hap' + Math.round(h.happy || 0) + (h.unreachable ? ' UNR' : ''));
    d.stuckArr = vehicles.filter(v => v.arrival).slice(0, 5).map(v => { const p = vehiclePos ? vehiclePos(v) : null; return (p ? Math.round(p.mx) + ',' + Math.round(p.my) : '?') + ' w' + Math.round(v.waited || 0) + ' jw' + Math.round(v.jWait || 0); });
    d.water = game.waterSum;
    d.nets = game.water && game.water.nets ? [...game.water.nets.entries()].map(([k, n]) => { const bs = [...game.buildings.values()].filter(b => b.wnet === k); return k + ': sup ' + n.supply + ' dem ' + Math.round(n.demand) + ' sew ' + n.sewer + ' cov ' + n.cover.toFixed(2) + ' case ' + bs.filter(isHome).length + ' pozzi ' + bs.filter(b => b.kind === 'waterWell').length + ' scarichi ' + bs.filter(b => b.kind === 'sewage').length; }) : null;
    d.noNet = H.filter(h => h.wnet == null).length; d.sew = has('sewage'); d.wells = has('waterWell');
    const ex = H.filter(h => happyBlocksArrival(h)); d.exWhy = ex.slice(0, 3).map(h => h.ax + ',' + h.ay + ' ' + JSON.stringify(h.happyWhy));
    return d;
  };
  E.debug = () => ({ diag: E.diag(), timeline: S.tl, claimed: S.claimed, level: game.goals ? game.goals.level : null, demand: S.dm.filter((r, i) => i % 5 === 0), chain: S.chain, ring: S.ring, orders: game.orders ? { done: game.orders.done, failed: game.orders.failed } : null });
})();

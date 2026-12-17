// Giocatore "normale": una cosa alla volta, tiene una riserva. Acqua, corrente, case, supermercato, fattorie, poi la
// catena alimentare (fabbrica, panificio, allevamento, caseificio, macello) e i servizi quando la gente arriva.
(() => {
  const E = window.ECO; const S = { tick: 0 };
  const R = window.ECO_OPT || {};
  const near65 = (x, y) => y === 65;
  const gw = (x, y) => groundwaterAt(x, y) > 0.3;
  const has = k => E.all(k).length;
  const want = (k, n) => has(k) < n;
  E.think = () => {
    S.tick++;
    const m = game.money, pop = game.population || 0;
    const homes = [...game.buildings.values()].filter(isHome);
    const res = homes.reduce((a, h) => a + (h.residents || 0), 0), cap = homes.reduce((a, h) => a + houseCap(h), 0);
    const emp = homes.reduce((a, h) => a + (h.employed || 0), 0);
    let jobs = 0; for (const b of game.buildings.values()) if (!isHome(b)) jobs += jobsOf(b) || 0;
    if (!S.start) {
      S.start = 1;
      for (const x of [36, 44]) E.road(x, 44, x, 63); E.road(36, 54, 44, 54); E.road(36, 44, 44, 44);
      E.place('substation', 34, 65, [30, 65, 38, 65], near65);
      E.road(40, 65, 40, 108);
      S.sew = E.place('sewage', 41, 108, [36, 104, 46, 109]); if (S.sew) E.pipeTo(S.sew);
      E.place('waterWell', 40, 58, [30, 44, 50, 63], gw);
      for (let i = 0; i < 6; i++) E.place('houseTown', 40, 58, [33, 45, 47, 63]);
      S.mk = E.place('supermarket', 40, 50, [33, 45, 47, 63]);
      return;
    }
    const reserve = 1200;
    const can = c => game.money - c >= reserve;
    const wh = () => E.all('warehouse')[0];
    const grow = () => { if (!S.grid2 && can(4000)) { S.grid2 = 1; for (const x of [20, 28, 36, 44, 52, 60, 68]) E.road(x, 34, x, 63); for (const y of [34, 44, 54]) E.road(20, y, 68, y); } };
    const dry = homes.filter(h => (h.watered || 0) < 0.5).length;
    // 1. acqua
    if (dry > 0 && homes.length && can(700) && S.tick % 6 === 0) { E.place('waterWell', 44, 50, [16, 30, 72, 63], gw); return; }
    // 2. prima fattoria e magazzino (lavoro per i primi abitanti)
    if (!has('farm') && can(500)) { E.road(30, 40, 50, 40); E.road(40, 40, 40, 44); const f = E.place('farm', 40, 37, [28, 30, 54, 42]); if (f) { E.fields(f, 14); S.f1 = f; } return; }
    if (!has('warehouse') && can(400)) { const w = E.place('warehouse', 46, 42, [36, 38, 56, 50]); for (const f of E.all('farm')) E.dest(f, w); for (const s of E.all('supermarket')) E.dest(w, s); return; }
    // 3. case quando sono quasi piene e c'è lavoro
    if (res >= cap - 3 && (R.free || jobs - emp >= 4 || cap < 24 || (R.houses !== false && res - emp < 12)) && can(250)) {
      grow();
      const big = pop > 120 && can(2500) && R.condo !== false;
      if (E.place(big ? 'condoPop' : 'houseTown', 44, 50)) return;
    }
    // 4. servizi
    const svc = [['clinic', 20], ['policeSmall', 25], ['fireSmall', 30], ['school', 40], ['garden', 30], ['landfill', 60], ['park', 70], ['townHall', 90], ['cemetery', 120]];
    for (const [k, p] of svc) if (pop >= p && !has(k) && can(BUILDINGS[k].cost)) {
      if (k === 'cemetery' && !E.unlock('cemetery')) continue;
      if (k === 'landfill') { E.road(52, 65, 52, 88); E.place('landfill', 50, 69, [40, 65, 66, 90]); return; }
      grow(); if (E.place(k, 44, 46)) return;
    }
    // 5. catena alimentare (quando ci sono disoccupati o tanti soldi)
    const idle = res - emp;
    if (idle > 4 || m > 15000) {
      if (want('farm', 2 + Math.floor(pop / 50)) && can(800)) { const f = E.place('farm', 30, 30, [16, 16, 72, 42]); if (f) { E.fields(f, 14); E.dest(f, wh()); } return; }
      if (!has('factory') && can(4000 + 1500)) { E.unlock('factory'); const fa = E.place('factory', 50, 42, [36, 34, 64, 50]); if (fa) { E.dest(wh(), fa); E.dest(fa, S.mk); } return; }
      if (has('factory') && !has('bakery') && can(3000 + 400)) { E.unlock('bakery'); const b = E.place('bakery', 48, 50); if (b) { for (const fa of E.all('factory')) E.dest(fa, b); E.dest(b, S.mk); } return; }
      if (has('factory') && !has('livestock') && can(4000 + 600)) { E.unlock('livestock'); const l = E.place('livestock', 24, 38, [16, 28, 72, 42]); if (l) { setAnimal(l, 'cowFarm'); E.dest(l, wh()); } return; }
      if (has('livestock') && !has('dairy') && can(5000 + 1200)) { E.unlock('dairy'); const d = E.place('dairy', 56, 42, [36, 34, 66, 52]); if (d) { E.dest(wh(), d); E.dest(d, S.mk); } return; }
      if (has('dairy') && !has('slaughterhouse') && can(5500 + 1400)) { E.unlock('slaughterhouse'); const l2 = E.place('livestock', 60, 36, [16, 28, 72, 42]); if (l2) { setAnimal(l2, 'pigFarm'); E.dest(l2, wh()); } const sl = E.place('slaughterhouse', 30, 46, [18, 34, 66, 52]); if (sl) { E.dest(wh(), sl); E.dest(sl, S.mk); } return; }
      if (has('slaughterhouse') && want('livestock', 2 + Math.floor(pop / 70)) && can(600)) { const l = E.place('livestock', 40, 30, [16, 16, 72, 42]); if (l) { setAnimal(l, has('livestock') % 2 ? 'chickenFarm' : 'cowFarm'); E.dest(l, wh()); } return; }
    }
    if (m > 20000) {   // tanti soldi: si allarga (0.39.0: prima la città restava ferma a 70 abitanti)
      if (want('farm', 3 + Math.floor(pop / 40)) && can(800)) { const f = E.place('farm', 30, 30, [16, 16, 72, 42]); if (f) { E.fields(f, 16); E.dest(f, wh()); } return; }
    }
    // 6. miglioramenti e un secondo supermercato
    if (m > 12000) for (const k of ['farm', 'livestock', 'factory', 'dairy', 'bakery']) for (const b of E.all(k)) if ((b.level || 0) < 3 && can(upgradeCost(b) + 3000)) { E.upgrade(b); return; }
    if (pop > 150 && has('supermarket') < 2 && can(1200)) { const s2 = E.place('supermarket', 26, 56); if (s2) { E.dest(wh(), s2); for (const k of ['factory', 'bakery', 'dairy', 'slaughterhouse']) for (const b of E.all(k)) E.dest(b, s2); } return; }
  };
})();

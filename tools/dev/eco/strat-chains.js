// Prova delle catene di produzione con i furgoni (15/12, l'utente: "il dubbio grande è se la produzione dei prodotti
// funziona con i camion e tutto"). Case sempre piene (modalità prova `freePeople`), tutto sbloccato, soldi senza
// limiti: si costruiscono come un giocatore le catene alimentare, legno, tessile e petrolio con le destinazioni, poi
// il bot non fa più niente. E.debug() dice per ogni edificio merce dentro, stato e furgoni in giro.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/eco/play.js chains 30
(() => {
  const E = window.ECO; const S = { done: 0 };
  const box = [10, 30, 82, 63];
  E.think = () => {
    if (S.done) return;
    S.done = 1;
    unlockAll(); game.freePeople = true; game.money = 1e8;
    WATER.required = false;
    for (const y of [32, 42, 52]) E.road(8, y, 82, y);
    for (let x = 8; x <= 82; x += 10) E.road(x, 32, x, 63);
    E.place('substation', 34, 65, [30, 65, 38, 65], (x, y) => y === 65);
    // case: tanti clienti per i negozi
    for (let i = 0; i < 8; i++) E.place('condoPop', 45, 58, [30, 53, 62, 62]);
    const at = (k, x, y, test) => E.place(k, x, y, box, test);
    // --- alimentare ---
    const f1 = at('farm', 14, 36), f2 = at('farm', 24, 36);
    for (const f of [f1, f2]) if (f) E.fields(f, 14);
    const whA = at('warehouse', 20, 46), fac = at('factory', 30, 46), bak = at('bakery', 34, 46), mk = at('supermarket', 40, 56);
    const cow = at('livestock', 14, 56), pig = at('livestock', 20, 56);
    if (cow) setAnimal(cow, 'cowFarm'); if (pig) setAnimal(pig, 'pigFarm');
    const dairy = at('dairy', 26, 56), sl = at('slaughterhouse', 30, 56);
    for (const f of [f1, f2]) E.dest(f, whA);
    for (const d of [fac, bak, mk]) E.dest(whA, d);
    E.dest(fac, whA); E.dest(bak, mk); E.dest(cow, dairy); E.dest(pig, sl); E.dest(dairy, mk); E.dest(sl, mk);
    // --- legno (bosco a x 84..120) ---
    const fo = E.place('forestry', 80, 40, [74, 30, 83, 50]);
    const saw = at('sawmill', 68, 36), ff = at('furnitureFactory', 68, 46), fs = at('furnitureStore', 60, 56);
    E.dest(fo, saw); E.dest(fo, mk); E.dest(saw, ff); E.dest(saw, fs); E.dest(ff, fs);
    // --- tessile ---
    const fc = at('farm', 44, 36); if (fc) { fc.crop = 'cotton'; E.fields(fc, 14); }
    const sheep = at('livestock', 54, 36); if (sheep) setAnimal(sheep, 'sheepFarm');
    const tm = at('textileMill', 50, 46), cf = at('clothingFactory', 58, 46), cs = at('clothingStore', 50, 56);
    E.dest(fc, tm); E.dest(sheep, tm); E.dest(tm, cf); E.dest(cf, cs);
    // --- petrolio (pozzo solo dove c'è il giacimento) ---
    const ow = E.place('oilWell', 40, 40, box, (x, y) => oilAt(x, y) > 0);
    const rf = at('refinery', 62, 40), gs = at('gasStation', 46, 56);
    E.dest(ow, rf); E.dest(rf, gs);
    // case vicino a ogni gruppo di attività (i lavoratori vengono da case entro 12 tile, la fattoria 22)
    for (const [x, y] of [[14, 48], [28, 38], [64, 52], [74, 34], [56, 42], [24, 60]]) E.place('condoPop', x, y, [x - 8, y - 8, x + 8, y + 8]);
    E.chain = { f1, f2, whA, fac, bak, mk, cow, pig, dairy, sl, fo, saw, ff, fs, fc, sheep, tm, cf, cs, ow, rf, gs };
    for (const k in E.chain) if (!E.chain[k]) E.missing = (E.missing || []).concat(k);
  };
  E.debug = () => {
    const out = { missing: E.missing || [] };
    for (const [k, b] of Object.entries(E.chain || {})) {
      if (!b) continue;
      const sum = o => Object.entries(o || {}).filter(([, q]) => q > 0.5).map(([g, q]) => g + ':' + Math.round(q)).join(' ');
      out[k] = { st: buildingStatus(b), w: b.workers, store: sum(b.store), input: sum(b.input), vans: b.van || 0, dests: (b.dests || []).length };
    }
    out.homes = [...game.buildings.values()].filter(isHome).map(h => [h.kind, h.ax, h.ay, h.residents, h.employed].join(','));
    out.where = Object.fromEntries(Object.entries(E.chain || {}).filter(([, b]) => b).map(([k, b]) => [k, [b.ax, b.ay, jobsOf(b), jobRadiusOf(b.kind)]]));
    out.vansOnRoad = vehicles.filter(v => v.kind === 'van' || v.farm).length;
    return out;
  };
})();

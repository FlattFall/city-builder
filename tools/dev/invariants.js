// Controlli dello stato del gioco (21/12, "fai ancora prove di gioco di tutte le cose, trova i bug"): si usa dentro la
// pagina con page.evaluate(require('./invariants.js')) e poi window.checkInvariants() -> elenco di problemi (vuoto = tutto
// a posto). Non cambia niente nel gioco. Controlla: contatori (strade, case, abitanti, campi...) rifatti da capo, soldi,
// case e lavoratori, merce, destinazioni e percentuali verso edifici che non ci sono più, mappa (tile che puntano a
// edifici spariti, impronte), ponti, treni, aerei, linee dei bus, ordini, prestito, veicoli fermi da troppo.
module.exports = function installInvariants() {
  const num = v => typeof v === 'number' && isFinite(v);
  const BORN = new Map();   // veicolo -> quando l'abbiamo visto la prima volta (secondi di gioco)
  window.checkInvariants = (opt = {}) => {
    const out = [], seen = new Set();
    const bad = (k, msg) => { if (seen.has(k)) return; seen.add(k); out.push(msg); };
    const now = game.simT || 0;
    // ---- contatori rifatti da capo ----
    let roads = 0, rails = 0, fields = 0, houses = 0, ind = 0, pop = 0;
    const N = game.size, onMap = new Map();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const t = game.map[y][x];
      if (t.path) { if (netOf(t.path) !== 'road') rails++; else roads++; }
      if (t.field) fields++;
      if (t.building) {
        const b = t.building;
        if (!game.buildings.has(b.id) || game.buildings.get(b.id) !== b) bad('dang' + b.id, `tile ${x},${y} punta all'edificio ${b.kind}#${b.id} che non c'è più`);
        if (!onMap.has(b)) onMap.set(b, 0);
        onMap.set(b, onMap.get(b) + 1);
      }
      if (t.field && t.farm != null) { const f = game.buildings.get(t.farm); if (!f || f.kind !== 'farm') bad('farm' + t.farm, `campo ${x},${y} di una fattoria #${t.farm} che non c'è`); }
      if (t.bridge && !game.bridges.has(t.bridge.id)) bad('br' + t.bridge.id, `tile ${x},${y} punta al ponte #${t.bridge.id} che non c'è`);
      if (!num(t.elev) || t.elev < 0) bad('elev' + x + ',' + y, `quota strana in ${x},${y}: ${t.elev}`);
    }
    for (const b of game.buildings.values()) {
      if (isHome(b)) { houses++; pop += b.residents || 0; } else if (!BUILDINGS[b.kind] ) bad('kind' + b.id, `tipo sconosciuto ${b.kind}`); else if (!BUILDINGS[b.kind].infra) ind++;
      const D = dimsOf(b); const want = D.w * D.h;
      const have = onMap.get(b) || 0;
      if (have !== want) bad('fp' + b.id, `${b.kind}#${b.id} in ${b.ax},${b.ay}: ${have} tile sulla mappa invece di ${want}`);
    }
    for (const [k, v, w] of [['strade', game.roads, roads], ['binari', game.rails, rails], ['campi', game.fields, fields], ['case', game.houses, houses], ['industrie', game.industries, ind], ['abitanti', game.population, pop]])
      if (v !== w) bad('cnt' + k, `contatore ${k}: ${v} ma rifatto da capo è ${w}`);
    // ---- soldi e numeri ----
    if (!num(game.money)) bad('money', `fondi non validi: ${game.money}`);
    if (game.happy != null && !num(game.happy)) bad('happy', `felicità non valida: ${game.happy}`);
    let emp = 0, wk = 0;
    for (const b of game.buildings.values()) {
      const tag = `${b.kind}#${b.id}`;
      if (isHome(b)) {
        const full = typeof houseLevelCap === 'function' ? houseLevelCap(b) : HOUSE_CAPACITY;
        if (!num(b.residents) || b.residents < 0) bad('res' + b.id, `${tag}: abitanti ${b.residents}`);
        if (b.residents > full) bad('resmax' + b.id, `${tag}: ${b.residents} abitanti in una casa da ${full}`);
        if ((b.incoming || 0) < 0) bad('inc' + b.id, `${tag}: in arrivo ${b.incoming}`);
        if ((b.employed || 0) > (b.residents || 0) + 0 && opt.strict) bad('emp' + b.id, `${tag}: ${b.employed} al lavoro su ${b.residents} abitanti`);   // tra un updateJobs e l'altro (1 s) può succedere
        if (b.happy != null && (!num(b.happy) || b.happy < -1 || b.happy > 101)) bad('hap' + b.id, `${tag}: felicità ${b.happy}`);
        emp += b.employed || 0; wk += b.workers || 0;   // palazzi con bottega: casa con lavoratori
      } else {
        if ((b.workers || 0) > (jobsOf(b) || 0) && !b.build) bad('wk' + b.id, `${tag}: ${b.workers} lavoratori su ${jobsOf(b)} posti`);
        if (b.workers != null && (!num(b.workers) || b.workers < 0)) bad('wkn' + b.id, `${tag}: lavoratori ${b.workers}`);
        wk += b.workers || 0;
      }
      for (const [what, o] of [['deposito', b.store], ['ingresso', b.input], ['outbox', b.outbox], ['pantry', b.pantry]]) if (o)
        for (const g in o) { const q = o[g]; if (!num(q) || q < -1e-6 || q > 1e7) bad('st' + b.id + g, `${tag}: ${what} ${g} = ${q}`); }
      for (const id of b.dests || []) { const w = game.buildings.get(id); if (!w) bad('dest' + b.id + ':' + id, `${tag}: destinazione #${id} che non c'è più`); else if (w === b) bad('self' + b.id, `${tag}: destinazione verso sé stesso`); }
      if (b.dests && new Set(b.dests).size !== b.dests.length) bad('dup' + b.id, `${tag}: destinazioni doppie ${b.dests}`);
      if (b.split) for (const g in b.split) { const s = b.split[g]; let tot = 0; for (const id in s) { tot += s[id]; if (!game.buildings.has(+id)) bad('spl' + b.id + id, `${tag}: percentuale verso #${id} che non c'è più (${g})`); } if (Object.keys(s).length && Math.abs(tot - 100) > 0.5) bad('splt' + b.id + g, `${tag}: percentuali di ${g} che fanno ${tot}`); }
      if (b.kind === 'farm' && typeof farmFieldCount === 'function' && b.fields !== farmFieldCount(b)) bad('ff' + b.id, `${tag}: ${b.fields} campi ma sulla mappa ${farmFieldCount(b)}`);
      if (b.fire && (!num(b.fire.t) || b.fire.t > 3600)) bad('fire' + b.id, `${tag}: incendio da ${b.fire.t} s`);
      if (b.build && (!num(b.build.t) || b.build.t > b.build.d + 60)) bad('bld' + b.id, `${tag}: cantiere fermo (${b.build.t}/${b.build.d})`);
      // aerei
      if (b.planes) { const st = new Map(); for (const p of b.planes) { if (st.has(p.stand)) bad('stand' + b.id, `${tag}: due aerei sulla piazzola ${p.stand}`); st.set(p.stand, p); for (const id of p.route || []) if (id !== 'giro' && !game.buildings.has(id)) bad('aroute' + p.id, `aereo ${p.id}: destinazione #${id} che non c'è`); } }
      // linee dei bus
      if (b.lines) for (const l of b.lines) for (const id of l.stops || []) { const s = game.buildings.get(id); if (!s || s.kind !== (b.kind === 'metroDepot' ? 'metroStation' : 'busStop')) bad('line' + b.id + id, `${tag}: linea ${l.num} con la fermata #${id} che non c'è`); }
      if (b.inmates != null && (!num(b.inmates) && !Array.isArray(b.inmates))) bad('inm' + b.id, `${tag}: detenuti ${b.inmates}`);
    }
    if (Math.abs(emp - wk) > 0) bad('empwk', `al lavoro nelle case ${emp}, lavoratori nelle attività ${wk}`);
    if (game.employed != null && game.employed !== emp) bad('gemp', `game.employed ${game.employed}, nelle case ${emp}`);
    // ---- ponti ----
    for (const [id, br] of game.bridges) {
      if (!num(br.n) || br.n < 1) bad('brn' + id, `ponte #${id}: n = ${br.n}`);
      if (br.e && br.e.some(v => !num(v))) bad('bre' + id, `ponte #${id}: quote non valide`);
      if (br.from != null && !game.bridges.has(br.from)) bad('brf' + id, `ponte #${id} parte dal ponte #${br.from} che non c'è`);
    }
    // ---- treni ----
    for (const t of game.trains || []) {
      const d = game.buildings.get(t.depot);
      if (!d || d.kind !== 'trainDepot') bad('trd' + t.id, `treno ${t.id}: deposito #${t.depot} che non c'è`);
      for (const id of t.stops || []) if (!game.buildings.has(id)) bad('trs' + t.id + id, `treno ${t.id}: fermata #${id} che non c'è`);
    }
    // ---- ordini, banca ----
    if (game.orders) for (const o of game.orders.list || []) { if (!num(o.qty) || (o.got || 0) < 0 || (o.got || 0) > o.qty + 40) bad('ord' + o.id, `ordine ${o.id}: ${o.got}/${o.qty}`); }
    if (game.bank && game.bank.loan && (!num(game.bank.loan.left) || game.bank.loan.left < -1)) bad('loan', `prestito: resta ${game.bank.loan.left}`);
    // ---- veicoli ----
    const vs = typeof vehicles !== 'undefined' ? vehicles : [];
    for (const v of vs) {
      if (!BORN.has(v)) BORN.set(v, now);
      if (v.pts && v.pts.some(p => !p || !num(p[0]) || !num(p[1]))) bad('vpts', `veicolo ${v.kind} con punti non validi`);
      const age = now - BORN.get(v);
      const parked = v.moored || v.parked || v.kind === 'ship' && v.hold > 1e8;
      if (!parked && age > (opt.stuck || 1500)) bad('vold' + v.kind + (v.from ?? ''), `${v.kind} in giro da ${Math.round(age)} s (da #${v.from ?? '?'} a #${v.target ?? '?'}, ${v.commute ? 'viaggio' : v.arrival ? 'arrivo' : ''})`);
    }
    for (const v of [...BORN.keys()]) if (!vs.includes(v)) BORN.delete(v);
    if (typeof peds !== 'undefined' && typeof PEDS !== 'undefined' && peds.length > PEDS.max * 1.5 + 50) bad('peds', `passanti: ${peds.length}`);
    if (vs.length > (typeof MAX_CARS !== 'undefined' ? MAX_CARS * 3 : 500)) bad('vmany', `veicoli: ${vs.length}`);
    // ---- numeri rotti (NaN, Infinity) in tutto lo stato: edifici, ponti, treni e i campi di game (22/12) ----
    const SKIP = new Set(['map', 'buildings', 'bridges', 'base', 'pathKeys', 'pipes', 'undoStack', 'undoStroke', 'hover', 'elec', 'water']);
    const seenObj = new WeakSet(); let nanHits = 0;
    const walk = (o, path, d) => {
      if (nanHits > 12 || d > 5 || !o || typeof o !== 'object' || seenObj.has(o)) return;
      if (o instanceof HTMLElement || (typeof HTMLCanvasElement !== 'undefined' && o instanceof HTMLCanvasElement) || (typeof CanvasRenderingContext2D !== 'undefined' && o instanceof CanvasRenderingContext2D) || ArrayBuffer.isView(o) && o.length > 5000) return;
      seenObj.add(o);
      if (o.kind && o.id != null && game.buildings.get(o.id) === o && d > 0) return;   // un altro edificio: lo guarda il suo giro
      const keys = Array.isArray(o) || ArrayBuffer.isView(o) ? [...Array(Math.min(o.length, 400)).keys()] : Object.keys(o);
      for (const k of keys) {
        let v; try { v = o[k]; } catch (e) { continue; }
        if (typeof v === 'number' && !isFinite(v)) { nanHits++; bad('nan' + path + '.' + k, `numero rotto ${path}.${k} = ${v}`); }
        else if (v && typeof v === 'object') walk(v, path + '.' + k, d + 1);
      }
    };
    for (const b of game.buildings.values()) walk(b, b.kind + '#' + b.id, 0);
    for (const k of Object.keys(game)) if (!SKIP.has(k)) { const v = game[k]; if (typeof v === 'number' && !isFinite(v)) bad('nang' + k, `numero rotto game.${k} = ${v}`); else walk(v, 'game.' + k, 1); }
    if (typeof money === 'undefined' && !num(game.money)) bad('money', `soldi: ${game.money}`);
    return out;
  };
};

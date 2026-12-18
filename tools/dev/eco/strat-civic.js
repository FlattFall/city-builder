// Prova degli edifici nuovi del 0.41 (18/12, l'utente: "analisi completa + prova di gioco con tutte le nuove strutture"):
// sopra la città delle catene (strat-chains.js: case piene, tutto sbloccato) si costruisce a sud della strada principale
// un quartiere con polizia, carcere, tribunale, posta, farmacia, banca (con un prestito), centro commerciale (riceve dal
// magazzino alimenti, dal tessile e dal legno), stadio, cinema, teatro, biblioteca e piscina, e tante case.
// Furti, incendi e malati sono quelli veri. E.debug() dice come vanno.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/eco/play.js civic 40
(() => {
  const E = window.ECO; const S = { done: 0 }, think0 = E.think;
  const box = [10, 70, 82, 108];
  E.think = () => {
    think0();
    if (S.done) return;
    S.done = 1;
    for (const y of [72, 84, 96, 107]) E.road(8, y, 82, y);
    for (let x = 8; x <= 82; x += 10) E.road(x, 65, x, 107);
    const at = (k, x, y, test) => E.place(k, x, y, box, test);
    const C = E.chain;
    const pol = at('police', 30, 86), pri = at('prison', 16, 98), crt = at('court', 30, 98);
    const po = at('postOffice', 44, 74), ph = at('pharmacy', 50, 74), bk = at('bank', 56, 76);
    const mall = at('mall', 64, 98), st = at('stadium', 44, 100);
    const cin = at('cinema', 22, 76), th = at('theatre', 70, 78), lib = at('library', 36, 76), pool = at('pool', 76, 90);
    for (const w of [C.whA]) E.dest(w, mall);
    E.dest(C.cf, mall); E.dest(C.ff, mall); E.dest(C.bak, mall); E.dest(C.dairy, mall); E.dest(C.sl, mall);
    for (const [x, y] of [[14, 76], [28, 90], [40, 88], [52, 88], [62, 86], [74, 104], [56, 104], [24, 104], [76, 74], [14, 88]]) E.place('condoPop', x, y, [x - 8, y - 8, x + 8, y + 8]);
    for (let i = 0; i < 12; i++) E.place('houseMid', 40, 92, [10, 70, 82, 108]);
    if (bk) { bk.workers = JOBS.bank; E.loan = takeLoan(BANK.loans[1]); }
    Object.assign(E.chain, { pol, pri, crt, po, ph, bk, mall, st, cin, th, lib, pool });
    for (const k of ['pol', 'pri', 'crt', 'po', 'ph', 'bk', 'mall', 'st', 'cin', 'th', 'lib', 'pool']) if (!E.chain[k]) E.missing = (E.missing || []).concat(k);
  };
  const dbg0 = E.debug;
  E.debug = () => {
    const out = dbg0(); const C = E.chain || {};
    const homes = [...game.buildings.values()].filter(isHome);
    out.civic = {
      crime: game.crime ? { thefts: game.crime.thefts, caught: game.crime.caught, stolen: game.crime.stolen } : null, free: justiceState().free, jailed: justiceState().jailed, released: justiceState().released, inmates: C.pri ? (C.pri.inmates || []).length : null,
      post: C.po ? { del: C.po.delivered || 0, mailHomes: homes.filter(h => h.mail > 0).length + '/' + homes.length } : null,
      bank: game.bank ? JSON.stringify(game.bank.loan) : null, loanTaken: E.loan,
      mall: C.mall ? { sold: C.mall.sold, taxes: C.mall.taxes, store: Object.values(C.mall.store || {}).reduce((a, b) => a + b, 0), cust: C.mall.customers, w: C.mall.workers } : null,
      stadium: C.st ? { matches: C.st.matches || 0, earned: Math.round(C.st.earned || 0), fans: C.st.fans || 0, w: C.st.workers, st: buildingStatus(C.st) } : null,
      leisure: ['cin', 'th', 'lib', 'pool'].map(k => C[k] ? k + ':' + (C[k].visitors || 0) + '/' + Math.round(C[k].earned || 0) : k + ':-').join(' '),
      sick: homes.filter(h => h.sick).length, fires: [...game.buildings.values()].filter(b => b.fire).length,
      statusNew: ['pol', 'pri', 'crt', 'po', 'ph', 'bk', 'mall', 'st'].map(k => C[k] ? k + ':' + (buildingStatus(C[k]) || 'ok') + ':' + C[k].workers + '/' + jobsOf(C[k]) : k + ':-').join(' '),
    };
    return out;
  };
})();

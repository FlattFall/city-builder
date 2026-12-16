// Prova delle catene nuove (16/12, giro completo di prove): sopra la città delle catene (strat-chains.js) si
// costruiscono a sud della strada principale vino, pesca, miniera -> acciaio -> auto, hotel e museo, con le
// destinazioni come un giocatore. Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/eco/play.js new 30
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
    // vino: fattoria d'uva -> cantina -> supermercato
    const vf = at('farm', 14, 76); if (vf) { vf.crop = 'grapes'; E.fields(vf, 14); }
    const win = at('winery', 26, 78);
    E.dest(vf, win); E.dest(win, C.mk);
    // pesca: porto di pesca in riva al mare -> conservificio -> supermercato
    const fy = E.place('fishery', 30, 108, [10, 100, 82, 109]);
    const can = at('cannery', 34, 98);
    E.dest(fy, can); E.dest(can, C.mk);
    // miniera (solo sul minerale) -> acciaieria -> fabbrica di auto (+ tessuto) -> concessionario
    const mi = E.place('mine', 50, 80, box, (x, y) => oreAt(x, y) > 0 && oreAt(x + 1, y + 1) > 0);
    const sm = at('steelMill', 56, 88), cf = at('carFactory', 66, 88), cd = at('carDealer', 66, 100);
    E.dest(mi, sm); E.dest(sm, cf); E.dest(C.tm, cf); E.dest(cf, cd);
    if (C.tm) C.tm.split = { fabric: { [C.cf.id]: 50, [cf && cf.id]: 50 } };
    // turismo: hotel con museo e parco vicini
    const ho = at('hotel', 44, 100), mu = at('museum', 48, 92), pk = at('park', 40, 92);
    // case per i lavoratori vicino a ogni gruppo
    for (const [x, y] of [[20, 88], [40, 78], [60, 76], [74, 96], [52, 102]]) E.place('condoPop', x, y, [x - 8, y - 8, x + 8, y + 8]);
    Object.assign(E.chain, { vf, win, fy, can, mi, sm, cf2: cf, cd, ho, mu, pk });
    for (const k of ['vf', 'win', 'fy', 'can', 'mi', 'sm', 'cf2', 'cd', 'ho', 'mu', 'pk']) if (!E.chain[k]) E.missing = (E.missing || []).concat(k);
  };
})();

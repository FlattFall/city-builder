// Prova degli ordini dalle altre città (0.30.0): le catene di strat-chains più un Centro spedizioni vicino alla
// strada principale, che è destinazione di fabbriche e magazzini. Il bot accetta ogni richiesta che arriva.
// E.debug() dice gli ordini fatti, falliti, i soldi e cosa c'è nel centro.
// Uso: NODE_PATH=/opt/npm-tools/node_modules node tools/dev/eco/play.js orders 40
(() => {
  const E = window.ECO;
  // la città della prova delle catene (play.js carica prima strat-chains.js)
  const think0 = E.think;
  let hub = null;
  E.think = () => {
    think0();
    if (!hub && E.chain) {
      hub = E.place('exportHub', 40, 62, [30, 58, 70, 63]);
      if (hub) for (const k of ['fac', 'bak', 'dairy', 'sl', 'ff', 'cf', 'saw', 'tm', 'whA', 'rf']) if (E.chain[k]) E.dest(E.chain[k], hub);
      E.chain.hub = hub;
    }
    for (const o of ordersOffered()) orderAccept(o.id);
  };
  const dbg0 = E.debug;
  E.debug = () => {
    const out = dbg0(), O = orders();
    out.orders = { done: O.done, failed: O.failed, earned: O.earned, hist: O.hist, list: O.list.map(o => [o.state, o.good, o.got, o.qty, Math.round((o.deadline || 0) - game.simT)]) };
    out.hubStore = hub ? hub.store : null; out.hubSt = hub ? buildingStatus(hub) : null; out.hubStatus = hub ? hub.status : null;
    return out;
  };
})();

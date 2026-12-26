// ---------- Livelli della città e obiettivi con i premi (0.32.0, 15/12, richiesta dell'utente: "aggiungi tutto") ----------
// Livelli: la città cresce da Villaggio a Metropoli secondo gli abitanti; a ogni livello nuovo arriva un premio in soldi.
// Obiettivi: una fila di cose da fare in ordine (prima vendita, acqua e corrente per tutti, prima fabbrica, primo ordine
// di un'altra città...), se ne vedono 3 alla volta; quando uno è fatto si riscuote il premio nella finestra Obiettivi
// (tasto G, pulsante in alto con il pallino verde). game.goals = { level, claimed: [id...] } (salvato).
const CITY_LEVELS = [
  { name: 'Villaggio', pop: 0, reward: 0 },
  { name: 'Paese', pop: 100, reward: 5000 },
  { name: 'Cittadina', pop: 300, reward: 15000 },
  { name: 'Città', pop: 800, reward: 40000 },
  { name: 'Grande città', pop: 2000, reward: 100000 },
  { name: 'Metropoli', pop: 5000, reward: 250000 },
];
// avanzamento: [quanto c'è, quanto serve]
const goalCount = (pred) => { let n = 0; for (const b of game.buildings.values()) if (!b.build && pred(b)) n++; return n; };
const goalSold = (gs) => { const S = stats().total.sold; return gs ? gs.reduce((t, g) => t + (S[g] || 0), 0) : Object.values(S).reduce((t, q) => t + q, 0); };
const goalMade = (gs) => { const S = stats().total.made; return gs.reduce((t, g) => t + (S[g] || 0), 0); };
const goalCat = (cats) => Object.keys(GOODS).filter(g => cats.includes(GOODS[g].cat));
function goalUtil() {   // case con acqua e corrente
  const hs = [...game.buildings.values()].filter(b => isHome(b) && !b.build && b.residents > 0);
  if (hs.length < 6) return [hs.length, 6];
  const ok = hs.filter(h => !waterStatus(h) && !powerStatus(h)).length;
  return [Math.round(ok / hs.length * 100), 95, '%'];
}
const GOALS = [
  { id: 'pop20', name: 'Arrivano i primi abitanti', desc: 'Costruisci case vicino alla strada principale: arrivano le famiglie in auto.', reward: 1000, prog: () => [game.population, 20] },
  { id: 'sell', name: 'La prima vendita', desc: 'Una fattoria con i campi e un supermercato: la verdura si vende e incassi le tasse.', reward: 1500, prog: () => [goalSold(), 20] },
  { id: 'util', name: 'Acqua e corrente per tutti', desc: 'Pozzo e scarico collegati alle strade, sottostazione vicino ai tralicci: quasi tutte le case con acqua e corrente.', reward: 2000, prog: goalUtil },
  { id: 'happy60', name: 'Gente contenta', desc: 'Felicità media almeno 60 con almeno 60 abitanti: lavoro, negozi, parchi, scuola.', reward: 2500, prog: () => [game.population >= 60 ? Math.round(game.happy || 0) : 0, 60] },
  { id: 'factory', name: 'La prima fabbrica', desc: 'Sblocca e costruisci una fabbrica alimentare (Progressi, tasto P).', reward: 2000, prog: () => [goalCount(b => b.kind === 'factory'), 1] },
  { id: 'bread', name: 'Pane in tavola', desc: 'Fai 40 tra pane, biscotti e torte: farina dalla fabbrica al panificio.', reward: 3000, prog: () => [goalMade(['bread', 'biscuits', 'cakes']), 40] },
  { id: 'school', name: 'Scuola e parco', desc: 'Una scuola elementare e un giardino o un parco.', reward: 2500, prog: () => [Math.min(1, goalCount(b => b.kind === 'school')) + Math.min(1, goalCount(b => !!PARKS[b.kind])), 2] },
  { id: 'order1', name: 'Il primo ordine', desc: 'Accetta un ordine di un\'altra città (tasto O) e consegnalo con il Centro spedizioni.', reward: 4000, prog: () => [orders().done, 1] },
  { id: 'safe', name: 'Città sicura', desc: 'Due posti di polizia (o una stazione) e i pompieri.', reward: 3000, prog: () => [Math.min(2, goalCount(isPoliceSt) + goalCount(b => b.kind === 'police')) + Math.min(1, goalCount(b => SVC[b.kind] && SVC[b.kind].type === 'fire')), 3] },
  { id: 'planks', name: 'Legname', desc: 'Azienda forestale e segheria: fai 50 assi.', reward: 4000, prog: () => [goalMade(['planks']), 50] },
  { id: 'furniture', name: 'Arredare la città', desc: 'Vendi 30 mobili al mercato dell\'arredamento.', reward: 6000, prog: () => [goalSold(goalCat(['furniture'])), 30] },
  { id: 'clothes', name: 'Moda', desc: 'Vendi 30 vestiti al negozio di abbigliamento.', reward: 6000, prog: () => [goalSold(goalCat(['clothing'])), 30] },
  { id: 'transit', name: 'Trasporto pubblico', desc: 'Un deposito dei bus con almeno una fermata, o una stazione dei treni.', reward: 5000, prog: () => [Math.min(1, goalCount(b => b.kind === 'busStop' && b.depot) + goalCount(b => b.kind === 'trainStation')), 1] },
  { id: 'green', name: 'Energia pulita', desc: 'Due centrali solari o eoliche.', reward: 5000, prog: () => [goalCount(b => b.kind === 'solarPlant' || b.kind === 'windPlant'), 2] },
  { id: 'income', name: 'I conti tornano', desc: 'Guadagna almeno 600 € al minuto (finestra Produzione).', reward: 8000, prog: () => [Math.max(0, Math.round(statsIncomeMin())), 600] },
  { id: 'order5', name: 'Grande commercio', desc: 'Completa 5 ordini delle altre città.', reward: 10000, prog: () => [orders().done, 5] },
  { id: 'fuel', name: 'Il petrolio', desc: 'Fai 50 tra benzina e gasolio nella raffineria.', reward: 10000, prog: () => [goalMade(['gasoline', 'diesel']), 50] },
  { id: 'happy70', name: 'Città felice', desc: 'Felicità media almeno 70 con almeno 500 abitanti.', reward: 10000, prog: () => [game.population >= 500 ? Math.round(game.happy || 0) : 0, 70] },
  { id: 'airport', name: 'Si vola', desc: 'Costruisci un aeroporto e fai partire un aereo.', reward: 15000, prog: () => [Math.min(1, [...game.buildings.values()].some(b => b.kind === 'airport' && (b.planes || []).some(p => p.flights > 0)) ? 1 : 0), 1] },
];
const GOAL_SHOW = 3;
function goals() {
  if (!game.goals) game.goals = { level: -1, claimed: [] };
  return game.goals;
}
function statsIncomeMin() { const S = stats(), m = (S.last || S.cur).money || {}; return Object.entries(m).filter(([k]) => k !== 'goals').reduce((t, [, v]) => t + v, 0) * (S.last ? 1 : 60 / Math.max(5, S.t)); }   // i premi non contano (prima riscuotere un obiettivo bastava per questo)
function goalDone(g) { const [a, b] = g.prog(); return a >= b; }
function goalsShown() { const C = new Set(goals().claimed); return GOALS.filter(g => !C.has(g.id)).slice(0, GOAL_SHOW); }
function goalsReady() { return goalsShown().filter(goalDone).length; }
function claimGoal(id) {
  const g = GOALS.find(x => x.id === id), G = goals();
  if (!g || G.claimed.includes(id) || !goalDone(g)) return false;
  G.claimed.push(id); game.money += g.reward; noteMoney('goals', g.reward);
  toast(TR('Obiettivo "{g}": +{m}', { g: TR(g.name), m: money(g.reward) }), 3500, 'ok');
  game.dirty = true; updateHud(); goalsBadge();
  return true;
}
let goalsTimer = 0;
const levelFor = (pop) => { let l = 0; while (l + 1 < CITY_LEVELS.length && pop >= CITY_LEVELS[l + 1].pop) l++; return l; };
function goalsTick(dt) {
  if (window.__noGoals || (goalsTimer -= dt) > 0) return;   // __noGoals: nelle prove i premi non cambiano i soldi
  goalsTimer = 1;
  const G = goals();
  if (G.level < 0) { G.level = levelFor(game.population); G._ready = goalsReady(); }   // partita salvata prima dei livelli: niente premi arretrati
  // livello della città: solo in su, con il premio
  while (G.level + 1 < CITY_LEVELS.length && game.population >= CITY_LEVELS[G.level + 1].pop) {
    G.level++;
    const L = CITY_LEVELS[G.level];
    game.money += L.reward; noteMoney('goals', L.reward);
    toast(TR('La tua città ora è: {l}! Premio {m}', { l: TR(L.name), m: money(L.reward) }), 5000, 'ok');
    updateHud(); game.dirty = true;
  }
  const n = goalsReady();
  if (n > (G._ready || 0)) toast(TR('Obiettivo raggiunto: riscuoti il premio negli Obiettivi ({k})', { k: keyName(keyOf('goals')).toUpperCase() }), 4000, 'ok');
  G._ready = n;
  goalsBadge();
}
function goalsBadge() {
  const btn = document.getElementById('goals-btn');
  if (!btn) return;
  let s = btn.querySelector('.obadge');
  if (!s) { s = document.createElement('span'); s.className = 'obadge ok'; btn.appendChild(s); }
  const n = game.started ? goalsReady() : 0;
  s.textContent = n ? String(n) : ''; s.hidden = !n;
  btn.title = game.started ? TR(CITY_LEVELS[Math.max(0, goals().level)].name) : '';
}
// ---- finestra ----
let goalsOpen = false, goalsWinT = 0;
function goalsIsOpen() { return goalsOpen; }
function openGoals() {
  if (!game.started) return;
  closeBigWindows('goals');
  goalsOpen = true; document.getElementById('goals').hidden = false; game.hover = null;
  renderGoals();
}
function closeGoals() { goalsOpen = false; const w = document.getElementById('goals'); if (w) w.hidden = true; }
function toggleGoals() { if (goalsOpen) closeGoals(); else openGoals(); }
function goalsUpdate(dt) { if (goalsOpen && (goalsWinT -= dt) <= 0) { goalsWinT = 1; renderGoals(); } }
function renderGoals() {
  const body = document.getElementById('goals-body'), G = goals(), lv0 = G.level < 0 ? levelFor(game.population) : G.level, L = CITY_LEVELS[lv0], N = CITY_LEVELS[lv0 + 1];
  document.getElementById('goals-sub').textContent = TR('Fatti: {a} di {b}', { a: G.claimed.length, b: GOALS.length });
  body.textContent = '';
  // livello
  const lv = el('div', 'gl-level');
  lv.appendChild(el('div', 'gl-name', TR(L.name)));
  if (N) {
    const bar = el('div', 'or-bar'), f = el('div', 'or-fill');
    f.style.width = Math.min(100, (game.population - L.pop) / (N.pop - L.pop) * 100) + '%'; bar.appendChild(f);
    lv.append(el('div', 'or-line', TR('Prossimo livello: {l} a {n} abitanti (ne hai {p}) · premio {m}', { l: TR(N.name), n: N.pop, p: game.population, m: money(N.reward) })), bar);
  } else lv.appendChild(el('div', 'or-line', TR('Hai raggiunto il livello più alto!')));
  const steps = el('div', 'gl-steps');
  CITY_LEVELS.forEach((x, i) => steps.appendChild(el('span', 'gl-step' + (i <= lv0 ? ' on' : ''), TR(x.name))));
  lv.appendChild(steps);
  body.appendChild(lv);
  // obiettivi
  body.appendChild(el('h3', 'pg-sector', TR('Obiettivi')));
  const list = goalsShown();
  if (!list.length) body.appendChild(el('div', 'or-tip', TR('Hai fatto tutti gli obiettivi: complimenti!')));
  for (const g of list) {
    const [a, b, u = ''] = g.prog(), done = a >= b, d = el('div', 'or-card' + (done ? ' active' : ''));
    const head = el('div', 'or-head');
    head.append(el('div', 'or-title', (done ? '✓ ' : '') + TR(g.name)), el('div', 'or-pay', money(g.reward)));
    d.appendChild(head);
    d.appendChild(el('div', 'or-line', TR(g.desc)));
    const bar = el('div', 'or-bar'), f = el('div', 'or-fill'); f.style.width = Math.min(100, a / b * 100) + '%'; bar.appendChild(f); d.appendChild(bar);
    d.appendChild(el('div', 'or-line', Math.min(a, b) + u + ' / ' + b + u));
    if (done) { const btn = el('button', 'or-yes gl-claim', TR('Riscuoti il premio')); btn.addEventListener('click', () => { claimGoal(g.id); renderGoals(); }); d.appendChild(btn); }
    body.appendChild(d);
  }
  const left = GOALS.length - G.claimed.length - list.length;
  if (left > 0) body.appendChild(el('div', 'or-tip', TR('Dopo questi ce ne sono altri {n}.', { n: left })));
}
addEventListener('load', () => {
  const c = document.getElementById('goals-close'); if (c) c.addEventListener('click', closeGoals);
  const b = document.getElementById('goals-btn'); if (b) b.addEventListener('click', e => { e.currentTarget.blur(); toggleGoals(); });
});

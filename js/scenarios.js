// ---------- Scenari (scenarios.js, 0.51.0, 20/12) ----------
// Richiesta dell'utente: partite a parte, scelte dal menu, con un obiettivo e un tempo. Scelte con lui: Partenza
// povera, Città in crisi, Città verde e Isola piccola, tutti aperti da subito; se il tempo finisce si continua a
// giocare ma si prende 1 stella.
// Stelle: obiettivo entro il tempo + bonus = 3, entro il tempo = 2, dopo il tempo = 1. Il tempo è quello del gioco
// (game.scenario.t = secondi di simulazione: a 2x e 5x passa più in fretta), nelle schede in minuti.
// Mappe fisse (seme e grandezza scelti guardando le mappe dall'alto). La Città in crisi è una partita già costruita
// (js/scen-crisis.js, caricato solo quando serve: window.SCEN_CRISIS) a cui scenSetupCrisis aggiunge i guai.
// game.scenario = { id, t, done (stelle), doneT, late, red, loan, pop0, hold, best } salvato come `scn` (save.js).
// Strumenti vietati (`ban`): toolLocked (progress.js) li dà per bloccati, checkTool dice "Vietato in questo scenario".
const SCEN_KEY = 'citybuilder.scenarios';
const SCEN_BAN_GREEN = ['coalPlant', 'charcoalKiln', 'incinerator', 'mine', 'steelMill', 'carFactory', 'refinery', 'oilWell', 'oilPlatform'];
const SCENARIOS = [
  { id: 'poor', icon: 'house', level: 1, size: 256, seed: 13, money: 10000, time: 75,
    name: 'Partenza povera', desc: 'Si parte con soli 10.000 €: ogni euro conta. Fai crescere il paese senza finire in rosso.',
    goals: [{ k: 'pop', need: 500 }], bonus: { k: 'thrift' } },
  { id: 'crisis', icon: 'townHall', level: 3, crisis: true, time: 90, hold: 300,
    name: 'Città in crisi', desc: 'Una città già costruita, scontenta e piena di debiti: tasse alte, la spesa non arriva, poco lavoro. Rimettila in sesto.',
    goals: [{ k: 'happy', need: 60 }, { k: 'gain', need: 0 }], bonus: { k: 'keep' } },
  { id: 'green', icon: 'windPlant', level: 2, size: 256, seed: 9, money: 50000, time: 150, ban: SCEN_BAN_GREEN,
    name: 'Città verde', desc: 'Niente carbone, petrolio né industria pesante: una città grande con l\'aria pulita.',
    goals: [{ k: 'pop', need: 1500 }, { k: 'air', need: 5 }], bonus: { k: 'happy', need: 70 } },
  { id: 'island', icon: 'condoPop', level: 2, size: 128, seed: 10, money: 30000, time: 150,
    name: 'Isola piccola', desc: 'Un\'isola di 128 x 128 con poco spazio: sfrutta ogni tile per farci stare tanta gente.',
    goals: [{ k: 'pop', need: 2000 }], bonus: { k: 'happy', need: 65 } },
];
const SCEN_BY_ID = Object.fromEntries(SCENARIOS.map(s => [s.id, s]));
const SCEN_LEVELS = ['', 'Facile', 'Normale', 'Difficile'];

function scenDef() { return game.scenario ? SCEN_BY_ID[game.scenario.id] || null : null; }
function scenBanned(tool) { const d = scenDef(); return !!(d && d.ban && d.ban.includes(tool)); }
function scenUnlockBanned(u) { return !!(u && u.tools && u.tools.length && u.tools.every(scenBanned)); }
function scenBest(id) { try { return (JSON.parse(localStorage.getItem(SCEN_KEY) || '{}') || {})[id] || 0; } catch (e) { return 0; } }
function scenSetBest(id, stars) {
  try { const all = JSON.parse(localStorage.getItem(SCEN_KEY) || '{}') || {}; if ((all[id] || 0) >= stars) return false; all[id] = stars; localStorage.setItem(SCEN_KEY, JSON.stringify(all)); return true; }
  catch (e) { return false; }
}
function scenStars(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
function scenMin(s) { return Math.floor((s || 0) / 60); }

// guadagno dell'ultimo minuto di gioco (come "Guadagno al minuto" della finestra Produzione, senza i premi)
function scenGain() {
  const S = stats(); if (!S.last) return null;
  let run = 0; for (const [k, v] of Object.entries(S.last.money || {})) if (k !== 'goals') run += v;
  return Math.round(run);
}
// case con l'aria sporca: % degli abitanti (pollution.js)
function scenDirtyAir() { if (typeof pollCity !== 'function') return 0; const p = pollCity(); return p.n ? Math.round(p.bad / p.n * 100) : 0; }

// stato di un obiettivo: testo, quanto manca (0..1) e se è fatto
function scenGoal(g) {
  if (g.k === 'pop') { const a = game.population || 0; return { ok: a >= g.need, frac: a / g.need, text: TR('Abitanti: {a} / {b}', { a, b: g.need }) }; }
  if (g.k === 'happy') { const a = Math.round(game.happy || 0); return { ok: a >= g.need, frac: a / g.need, text: TR('Felicità: {a}% (almeno {b}%)', { a, b: g.need }) }; }
  if (g.k === 'gain') {
    const a = scenGain();
    if (a == null) return { ok: false, frac: 0, text: TR('Guadagno al minuto: si vede dopo il primo minuto') };
    return { ok: a > g.need, frac: a > 0 ? 1 : Math.max(0, 1 + a / 2000), text: TR('Guadagno al minuto: {m} (deve essere sopra 0)', { m: (a > 0 ? '+' : '') + money(a) }), bad: a <= 0 };
  }
  if (g.k === 'air') { const a = scenDirtyAir(); return { ok: a <= g.need, frac: a <= g.need ? 1 : Math.max(0, 1 - (a - g.need) / 40), text: TR('Abitanti con l\'aria sporca: {a}% (al massimo {b}%)', { a, b: g.need }) }; }
  return { ok: false, frac: 0, text: '' };
}
function scenBonusText(b) {
  if (b.k === 'thrift') return TR('Mai sotto zero e nessun prestito della banca');
  if (b.k === 'keep') return TR('Nessun abitante perso (almeno {n})', { n: (game.scenario && game.scenario.pop0) || 0 });
  if (b.k === 'happy') return TR('Felicità almeno {n}% quando finisci', { n: b.need });
  return '';
}
function scenBonusOk(b) {
  const S = game.scenario;
  if (b.k === 'thrift') return !S.red && !S.loan;
  if (b.k === 'keep') return (game.population || 0) >= (S.pop0 || 0);
  if (b.k === 'happy') return (game.happy || 0) >= b.need;
  return false;
}

// ---------- tempo e controllo (economyUpdate, tempo di gioco) ----------
let scenAcc = 0;
function scenarioTick(dt) {
  const S = game.scenario, d = scenDef();
  if (!S || !d) return;
  S.t += dt;
  if (game.money < 0) S.red = true;
  if (game.bank && game.bank.loan && d.bonus.k === 'thrift') S.loan = true;
  if ((scenAcc += dt) < 1) return;
  const step = scenAcc; scenAcc = 0;
  if (S.done) return;
  if (!S.late && S.t >= d.time * 60) { S.late = true; toast(TR('Tempo finito: puoi ancora completare lo scenario, ma prendi 1 stella'), 6000); }
  const all = d.goals.every(g => scenGoal(g).ok);
  if (!all) { S.hold = 0; return; }
  if (d.hold && (S.hold = (S.hold || 0) + step) < d.hold) return;
  scenWin();
}
function scenWin() {
  const S = game.scenario, d = scenDef();
  const bonus = scenBonusOk(d.bonus);
  S.done = S.late ? 1 : bonus ? 3 : 2; S.doneT = S.t; S.bonus = bonus;
  S.record = scenSetBest(d.id, S.done);
  game.dirty = true;
  scenShowWin();
}

// ---------- avvio dal menu ----------
function startScenario(id) {
  const d = SCEN_BY_ID[id];
  if (!d || !confirmLoseChanges()) return;
  menuMessage(TR('Preparazione dello scenario...'));
  const go = () => {
    if (d.crisis) {
      if (!window.SCEN_CRISIS) { menuMessage(TR('Impossibile caricare lo scenario.')); return; }
      loadGameEntry({ id: null, data: JSON.parse(JSON.stringify(window.SCEN_CRISIS)) });
      game.saveId = null; game.autoId = null; game.camSaved = window.SCEN_CRISIS.cam || null;
    } else {
      newGame(d.seed, d.size);
      game.money = d.money;
    }
    game.scenario = { id, t: 0, done: 0, late: false, red: false, loan: false, pop0: 0, hold: 0 };
    if (d.crisis) scenSetupCrisis();
    game.scenario.pop0 = game.population || 0;
    if (game.goals && d.crisis) {   // città già fatta: niente premi per i livelli e gli obiettivi che ha già
      game.goals.level = levelFor(game.population);
      game.goals.claimed = GOALS.filter(goalDone).map(g => g.id); game.goals._ready = 0;
    }
    game.started = true; game.dirty = false;
    if (panelIsOpen()) closePanel();
    enterGame();
    SCARD.shape = ''; SCARD.mini = window.matchMedia && matchMedia('(max-width: 820px), (max-height: 520px)').matches;
    toast(TR('Scenario: {n}. Obiettivo nella scheda in alto a sinistra', { n: TR(d.name) }), 5000, 'ok');
  };
  setTimeout(() => {
    if (d.crisis && !window.SCEN_CRISIS) {   // la città in crisi si carica solo adesso (è grande)
      const s = document.createElement('script'); s.src = 'js/scen-crisis.js';
      s.onload = go; s.onerror = () => menuMessage(TR('Impossibile caricare lo scenario.'));
      document.head.appendChild(s);
    } else go();
  }, 30);
}
// i guai della città in crisi (oltre a quelli già costruiti: fattorie senza destinazioni, supermercato vuoto,
// poco lavoro per 1100 abitanti, fabbrica e macello senza materie prime): pochi soldi, un prestito da restituire,
// tasse al 60% e il sussidio di disoccupazione acceso. La città è fatta da /tmp/sc/crisis-build.js (fuori dal
// repository) e salvata con serializeGame: felicità iniziale ~30%, la gente se ne va piano, -500 € al minuto.
function scenSetupCrisis() {
  game.money = 8000;
  game.taxRate = 0.6;
  const amount = 20000, total = Math.round(amount * (1 + BANK.rate));
  game.bank = { loan: { amount, left: total, per: Math.ceil(total / BANK.minutes) }, t: BANK.every };
  game.freePeople = false;
  const L = lawsState(); L.on = ['benefit']; L.seen = levelFor(game.population || 0); L.tip = true; lawsRecalc();   // sussidio di disoccupazione acceso: costa tanto
}

// ---------- scheda in alto a sinistra ----------
const SCARD = { shape: '', mini: false };
function scenCardTick() {
  const box = document.getElementById('scen');
  if (!box) return;
  const S = game.scenario, d = scenDef();
  const show = game.started && S && d && !(typeof menuIsOpen === 'function' && menuIsOpen());
  if (!show) { if (!box.hidden) { box.hidden = true; document.body.classList.remove('scen-open'); } SCARD.shape = ''; return; }
  const shape = [d.id, SCARD.mini, S.done, S.late, LANG].join('|');
  if (shape !== SCARD.shape) { SCARD.shape = shape; scenRenderCard(box, d, S); }
  scenFillCard(box, d, S);
  box.hidden = false;
  document.body.classList.add('scen-open');
  document.documentElement.style.setProperty('--scen-h', box.offsetHeight + 'px');
}
function scenRenderCard(box, d, S) {
  box.className = SCARD.mini ? 'mini' : '';
  box.classList.toggle('done', !!S.done);
  if (SCARD.mini) {
    box.innerHTML = '<img class="sc-ico" alt=""><span class="sc-mini"></span>';
    box.querySelector('img').src = ICONS[d.icon] || '';
    box.onclick = () => { SCARD.mini = false; SCARD.shape = ''; scenCardTick(); };
    return;
  }
  box.onclick = null;
  let h = '<div class="sc-head"><img class="sc-ico" alt=""><div><small>' + TR('Scenario') + '</small><b>' + TR(d.name) + '</b></div><button class="sc-min" title="' + TR('Riduci') + '">−</button></div>';
  if (S.done) h += '<div class="sc-stars">' + scenStars(S.done) + '</div><div class="sc-line">' + TR('Completato in {n} minuti di gioco', { n: scenMin(S.doneT) }) + '</div>';
  h += '<div class="sc-goals">' + d.goals.map((g, i) => '<div class="sc-goal" data-i="' + i + '"><div class="sc-gt"></div><div class="sc-bar"><i></i></div></div>').join('') + '</div>';
  h += '<div class="sc-hold"></div><div class="sc-time"></div><div class="sc-bonus"></div>';
  box.innerHTML = h;
  box.querySelector('.sc-ico').src = ICONS[d.icon] || '';
  box.querySelector('.sc-min').addEventListener('click', e => { e.stopPropagation(); SCARD.mini = true; SCARD.shape = ''; scenCardTick(); });
}
function scenFillCard(box, d, S) {
  const lim = d.time;
  if (SCARD.mini) {
    const g = scenGoal(d.goals[0]);
    box.querySelector('.sc-mini').textContent = S.done ? scenStars(S.done) + ' ' + TR(d.name)
      : g.text + ' · ' + TR('{a} / {b} min', { a: scenMin(S.t), b: lim });
    return;
  }
  d.goals.forEach((g, i) => {
    const st = scenGoal(g), row = box.querySelector('.sc-goal[data-i="' + i + '"]'); if (!row) return;
    row.querySelector('.sc-gt').textContent = (st.ok ? '✓ ' : '') + st.text;
    row.classList.toggle('ok', st.ok);
    const bar = row.querySelector('.sc-bar i'); bar.style.width = Math.round(Math.max(0, Math.min(1, st.frac)) * 100) + '%';
    bar.style.background = st.ok ? '#5fd35a' : st.bad ? '#e0453a' : '#ffc93c';
  });
  const hold = box.querySelector('.sc-hold');
  const holdOn = d.hold && !S.done && S.hold > 0;
  hold.hidden = !holdOn;
  if (holdOn) { const left = Math.max(0, Math.ceil(d.hold - S.hold)); hold.textContent = TR('Ci sei! Tieni così ancora {m}:{s}', { m: Math.floor(left / 60), s: String(left % 60).padStart(2, '0') }); }
  const time = box.querySelector('.sc-time');
  time.className = 'sc-time' + (S.late ? ' late' : '');
  time.textContent = S.done ? '' : S.late ? TR('Tempo finito ({a} min): completalo lo stesso per 1 stella', { a: lim })
    : TR('Tempo: {a} di {b} minuti di gioco', { a: scenMin(S.t), b: lim });
  time.hidden = !!S.done;
  const ok = S.done ? S.bonus : scenBonusOk(d.bonus), bon = box.querySelector('.sc-bonus');
  bon.textContent = (ok ? '✓ ' : '○ ') + TR('Bonus (3ª stella):') + ' ' + scenBonusText(d.bonus);
  bon.classList.toggle('ok', !!ok);
}
setInterval(() => { try { scenCardTick(); } catch (e) { /* riprova tra mezzo secondo */ } }, 500);
if (typeof ResizeObserver === 'function') window.addEventListener('load', () => { const b = document.getElementById('scen'); if (b) new ResizeObserver(() => document.documentElement.style.setProperty('--scen-h', b.offsetHeight + 'px')).observe(b); });

// ---------- finestra della vittoria ----------
function scenShowWin() {
  const box = document.getElementById('scen-win'), S = game.scenario, d = scenDef();
  if (!box || !S || !d) return;
  const lines = [
    (S.late ? '✗ ' : '✓ ') + (S.late ? TR('Finito dopo il tempo ({a} di {b} minuti)', { a: scenMin(S.doneT), b: d.time }) : TR('Finito in tempo: {a} di {b} minuti', { a: scenMin(S.doneT), b: d.time })),
    (S.bonus ? '✓ ' : '✗ ') + TR('Bonus:') + ' ' + scenBonusText(d.bonus),
  ];
  box.innerHTML = '<div class="sw-box"><small>' + TR('Scenario completato!') + '</small><h2>' + TR(d.name) + '</h2>'
    + '<div class="sw-stars">' + scenStars(S.done) + '</div>' + (S.record ? '<div class="sw-rec">' + TR('Nuovo record!') + '</div>' : '')
    + lines.map(l => '<div class="sw-line">' + l + '</div>').join('')
    + '<div class="sw-btns"><button class="sw-go">' + TR('Continua a giocare') + '</button><button class="sw-more">' + TR('Altri scenari') + '</button></div></div>';
  box.hidden = false;
  box.querySelector('.sw-go').addEventListener('click', () => { box.hidden = true; });
  box.querySelector('.sw-more').addEventListener('click', () => { box.hidden = true; openMenu('scen'); });
}
function scenWinOpen() { const b = document.getElementById('scen-win'); return !!(b && !b.hidden); }

// ---------- pagina del menu ----------
function renderScenList() {
  const box = document.getElementById('scen-list');
  if (!box) return;
  box.textContent = '';
  for (const d of SCENARIOS) {
    const b = document.createElement('button');
    b.className = 'scen-card'; b.id = 'm-scen-' + d.id;
    const best = scenBest(d.id);
    const goal = d.goals.map(g => g.k === 'pop' ? TR('{n} abitanti', { n: g.need }) : g.k === 'happy' ? TR('felicità {n}%', { n: g.need })
      : g.k === 'gain' ? TR('conti in attivo') : g.k === 'air' ? TR('aria pulita') : '').join(', ');
    b.innerHTML = '<img alt=""><div class="sc-txt"><div class="sc-top"><b>' + TR(d.name) + '</b><span class="sc-lv lv' + d.level + '">' + TR(SCEN_LEVELS[d.level]) + '</span></div>'
      + '<small>' + TR(d.desc) + '</small>'
      + '<div class="sc-meta">' + TR('Obiettivo: {g} in {n} minuti', { g: goal + (d.hold ? ' ' + TR('per 5 minuti di fila') : ''), n: d.time }) + '</div>'
      + '<div class="sc-meta">' + TR('Bonus: {b}', { b: d.bonus.k === 'keep' ? TR('nessun abitante perso') : d.bonus.k === 'thrift' ? TR('mai sotto zero, niente prestiti') : TR('felicità {n}%', { n: d.bonus.need }) }) + '</div></div>'
      + '<div class="sc-best' + (best ? ' got' : '') + '">' + scenStars(best) + '</div>';
    b.querySelector('img').src = ICONS[d.icon] || '';
    b.addEventListener('click', () => startScenario(d.id));
    box.appendChild(b);
  }
}

// ---------- salvataggio ----------
function scenSave() { const S = game.scenario; return S ? { id: S.id, t: Math.round(S.t), d: S.done || 0, dt: Math.round(S.doneT || 0), l: S.late ? 1 : 0, r: S.red ? 1 : 0, o: S.loan ? 1 : 0, p: S.pop0 || 0, b: S.bonus ? 1 : 0 } : undefined; }
function scenLoad(d) {
  game.scenario = d && SCEN_BY_ID[d.id] ? { id: d.id, t: d.t || 0, done: d.d || 0, doneT: d.dt || 0, late: !!d.l, red: !!d.r, loan: !!d.o, pop0: d.p || 0, bonus: !!d.b, hold: 0 } : null;
  SCARD.shape = '';
}

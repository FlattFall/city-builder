// ---------- Cosa chiede la gente: tre barre nella barra in alto (0.50.0, 20/12) ----------
// Richiesta dell'utente: via il numero dei disoccupati (brutto) e "tre barre che si riempiono, come negli altri giochi":
// verde = case, giallo = industrie (posti di lavoro), viola = negozi e svago. Clic (o tocco) sulle barre = finestrella
// con il perché di ogni barra e cosa costruire.
// Conti (ogni secondo, dai dati della simulazione; le barre si muovono piano, media mobile):
// - CASE: posti di lavoro liberi (quelli di base contano tutti, quelli in più JOB_EXTRA il 15%) meno i posti liberi
//   nelle case dove la gente può arrivare e meno un quarto di chi cerca già lavoro; senza case = piena; case tutte
//   piene e quasi tutti al lavoro = almeno un terzo (altra gente vuole venire).
// - INDUSTRIE: chi abita qui e non lavora, rispetto agli abitanti (oltre il 4%); consigli: uffici se molti hanno
//   studiato, posti liberi lontani da chi cerca lavoro, uffici che cercano chi ha studiato.
// - NEGOZI E SVAGO: dalla felicità delle case (happyWhy, city.js): spesa che manca o scarsa, altri negozi, parchi,
//   svago (cinema, teatro, biblioteca, piscina, stadio, museo, campetto, luna park). Conta il bisogno più grande.
const DEMAND = { every: 1, ease: 0.35, keys: ['res', 'job', 'com'],
  color: { res: '#5fd35a', job: '#ffc93c', com: '#b57cff' },
  name: { res: 'Case', job: 'Industrie', com: 'Negozi e svago' } };
const DM = { v: { res: 0, job: 0, com: 0 }, t: { res: 0, job: 0, com: 0 }, why: { res: '', job: '', com: '' }, map: null, built: false, open: false };
const DM_LEISURE = ['cinema', 'theatre', 'library', 'pool', 'stadium', 'funpark', 'sport'];

function dmClamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }

// calcolo dei tre bisogni (0..1) e del perché
function demandCompute() {
  const pop = game.population || 0, emp = game.employed || 0, u = Math.max(0, pop - emp);
  const out = { res: 0, job: 0, com: 0 }, why = {};
  let homes = 0, free = 0, blocked = 0, vb = 0, ve = 0, vbOff = 0, eduU = 0, dry = 0, lost = 0, unr = 0;
  const bwhy = {};   // perché la gente non arriva nelle case bloccate (la voce peggiore della felicità)
  let fBad = 0, fOk = 0, sBad = 0, pBad = 0, lNone = 0, people = 0, foodShops = 0, stuck = 0, stuckB = null;
  for (const b of game.buildings.values()) {
    if (b.build) continue;
    if (isHome(b)) {
      homes++;
      const cap = houseCap(b), r = b.residents || 0, room = Math.max(0, cap - r);
      if (b.unreachable) unr++;
      else {
        if (happyBlocksArrival(b)) {
          blocked += room;
          const w = b.happyWhy || {}; let wk = null; for (const k in w) if (w[k] < 0 && (!wk || w[k] < w[wk])) wk = k;
          if (wk) bwhy[wk] = (bwhy[wk] || 0) + room + 1;
        } else free += room;
      }
      // 20/12: senza acqua una casa tiene meno gente (houseCap): i posti persi non si recuperano con altre case
      if (WATER.required && !game.freePeople && (b.watered || 0) < 0.5) { dry++; const full = typeof houseLevelCap === 'function' ? houseLevelCap(b) : HOUSE_CAPACITY; lost += Math.max(0, full - cap); }
      if (r > 0) {
        people += r;
        if (typeof homeEduLevel === 'function' && homeEduLevel(b) >= 1) eduU += Math.max(0, r - (b.employed || 0));
        const w = b.happyWhy || {};
        if (w.food != null && w.food <= FOOD.happyLow) fBad += r; else if (w.food === FOOD.happyOk) fOk += r;
        if (w.shops < 0) sBad += r;
        if (w.parks < 0) pBad += r;
        if (!DM_LEISURE.some(k => w[k] > 0) && !(w.culture > 0)) lNone += r;
      }
    }
    if (FOOD_SHOPS[b.kind]) foodShops++;
    // merce ferma: chi produce ha il deposito pieno e nessuna destinazione che la prende (20/12: il bot metteva
    // fattorie di grano accanto al supermercato e non vendeva niente)
    if (!isHome(b) && !b.build && b.store && hasShipping(b) && sumOf(b.store) >= 20) {
      const gs = goodsOut(b).filter(g => (b.store[g] || 0) > 0);
      if (gs.length && !gs.some(g => (b.dests || []).some(id => { const w = game.buildings.get(id); return w && takesGood(w, g); }))) { stuck++; if (!stuckB) stuckB = b; }
    }
    const base = jobsBase(b);
    if (!base) continue;
    const w = b.workers || 0, all = jobsOf(b);
    const miss = Math.max(0, base - w);
    vb += miss; ve += Math.max(0, all - Math.max(w, base));
    if (typeof officeEdu === 'function' && officeEdu(b.kind)) vbOff += miss;
  }
  // ---- case ----
  if (!homes) { out.res = 0.9; why.res = TR('Costruisci le prime case vicino alla strada principale: arrivano le famiglie.'); }
  else {
    // 20/12 (partite del bot): le case bloccate (gente scontenta) e i posti persi senz'acqua contano come case che ci
    // sono già: altre case non servono, serve sistemare il motivo (prima la barra chiedeva case all'infinito)
    const deficit = vb + 0.15 * ve - free - blocked - lost - 0.25 * u;
    out.res = dmClamp(deficit / (0.2 * Math.max(pop, 30) + 8));
    const fullHouses = free <= 0.03 * pop + 2 && u <= 0.12 * pop;
    const worst = Object.keys(bwhy).sort((p, q) => bwhy[q] - bwhy[p])[0];
    const worstTxt = worst && HAPPY_LABELS[worst] ? TR(HAPPY_LABELS[worst]).toLowerCase() : '';
    const liked = game.happy == null || game.happy >= HAPPY.noArrive + 15;   // la città piace: altra gente vuole venire
    // 21/12 (prova del tutorial): case non collegate alla strada principale = nessuno ci arriva, ma la barra diceva "per ora bastano"
    if (unr && unr >= Math.max(1, 0.25 * homes)) { out.res = Math.max(out.res, 0.3); why.res = unr === 1 ? TR('Una casa non è collegata: le famiglie arrivano in auto dalla strada principale e lì non ci arrivano. Collega la sua strada (sopra la casa c\'è il simbolo della strada che manca).') : TR('{n} case non sono collegate: le famiglie arrivano in auto dalla strada principale e lì non ci arrivano. Collega la loro strada (sopra le case c\'è il simbolo della strada che manca).', { n: unr }); }
    else if (dry >= Math.max(2, 0.15 * homes) && lost >= 4) why.res = TR('{n} case sono senz\'acqua e tengono meno gente: prima porta l\'acqua (pozzo e scarico collegati alle strade).', { n: dry });
    else if (blocked >= Math.max(6, free) && blocked >= 0.3 * (vb + 1) && !(fullHouses && liked)) why.res = TR('Ci sono case libere, ma la gente non arriva: la città è poco felice (guarda il pannello delle case).') + (worstTxt ? ' ' + TR('Pesa di più: {k}.', { k: worstTxt }) : '');
    else if (out.res >= 0.15 && vb >= 3) why.res = TR('Ci sono {n} posti di lavoro liberi: servono case vicino alle attività (entro {r} tile).', { n: Math.round(vb + ve), r: JOB_RADIUS });
    else if (fullHouses && pop > 0 && liked) {
      out.res = Math.max(out.res, 0.35);
      why.res = ve >= 3 ? TR('Le case sono piene e le attività prenderebbero altri {n} lavoratori (producono di più): servono case vicino alle attività.', { n: Math.round(ve) })
        : TR('Le case sono piene e quasi tutti lavorano: altra gente vuole venire a vivere qui.');
      if (blocked >= 6 && worstTxt) why.res += ' ' + TR('Alcune case restano vuote perché lì la gente non sta bene (pesa di più: {k}): costruisci vicino ai servizi.', { k: worstTxt });
    }
    else if (fullHouses && pop > 0 && game.happy >= HAPPY.noArrive + 5) {
      // 26/12 (partita del "tirchio": 48.000 € in cassa, felicità 42%, tutte e tre le barre vuote per mezz'ora e nessun
      // consiglio): le case sono piene e qualcuno verrebbe ancora; si dice cosa sistemare per primo
      out.res = Math.max(out.res, 0.25);
      const bad = demandSad().slice(0, 2).map(([k]) => TR(HAPPY_LABELS[k]).toLowerCase()).join(', ');
      why.res = bad ? TR('Le case sono piene, ma la città piace poco: qualcuno verrebbe ancora, molti di più se sistemi quello che pesa sulla felicità ({list}).', { list: bad }) : TR('Le case sono piene e quasi tutti lavorano: altra gente vuole venire a vivere qui.');
    }
    else if (out.res >= 0.15) why.res = TR('Le attività prenderebbero altri {n} lavoratori (producono di più): servono case vicino alle attività.', { n: Math.round(ve) });
    else if (blocked > Math.max(4, free)) why.res = TR('Ci sono case libere, ma la gente non arriva: la città è poco felice (guarda il pannello delle case).') + (worst && HAPPY_LABELS[worst] ? ' ' + TR('Pesa di più: {k}.', { k: TR(HAPPY_LABELS[worst]).toLowerCase() }) : '');
    else if (free > 0) why.res = TR('Nelle case ci sono ancora {n} posti liberi: per ora bastano.', { n: Math.round(free) });
    else why.res = TR('Per ora le case bastano.');
  }
  // ---- industrie (lavoro) ----
  if (!pop) why.job = TR('Per ora non serve: prima arrivano gli abitanti.');
  else {
    out.job = dmClamp((u - 0.04 * pop - 2) / (0.18 * pop + 6));
    if (out.job >= 0.15) {
      why.job = TR('{n} persone cercano lavoro: fattorie, fabbriche, negozi o uffici vicino alle case.', { n: u });
      if (eduU >= 10 && eduU > 0.5 * u) why.job += ' ' + TR('Molti hanno studiato: gli uffici pagano di più.');
      if (vbOff >= 8 && vbOff > 0.5 * vb) why.job += ' ' + TR('Gli uffici cercano chi ha studiato: servono le scuole vicino alle case.');
      else if (vb >= 8) why.job += ' ' + TR('Ci sono anche posti liberi, ma lontani da chi cerca lavoro: avvicina le case o metti il bus.');
    } else why.job = TR('Quasi tutti lavorano.');
  }
  // ---- negozi e svago ----
  if (pop < FOOD.minPop || !people) why.com = TR('Per ora non serve: la città è ancora piccola.');
  else {
    const P = people, ramp = dmClamp((pop - 200) / 800);
    const parts = [
      { v: (fBad + 0.35 * fOk) / P, t: stuck === 1 ? TR('{b} ha la merce ferma: nessuna destinazione la prende. Aprila con la Mano e scegli dove mandarla nella scheda Spedizioni; il grano va al magazzino o alla fabbrica, non al supermercato.', { b: buildingName(stuckB) }) : stuck ? TR('{n} attività hanno la merce ferma: nessuna destinazione la prende (es. {b}). Aprile con la Mano e scegli dove mandarla nella scheda Spedizioni; il grano va al magazzino o alla fabbrica, non al supermercato.', { n: stuck, b: buildingName(stuckB) })
        : foodShops ? TR('Nei negozi di alimentari non c\'è abbastanza roba per tutti: più supermercati vicino alle case, o più merce (fattorie e magazzini).')
        : TR('La gente non sa dove fare la spesa: costruisci un supermercato e mandaci la merce.') },
      { v: pop >= EXPECT.shops ? 0.7 * sBad / P : 0, t: TR('La gente vuole altri negozi: vestiti, mobili, benzina.') },
      { v: pop >= EXPECT.park ? 0.75 * pBad / P : 0, t: TR('Mancano i parchi vicino alle case: giardini e parchi.') },
      { v: 0.8 * ramp * lNone / P, t: TR('La gente si annoia: biblioteca, cinema, piscina, teatro o un campetto.') },
    ].sort((a, c) => c.v - a.v);
    out.com = dmClamp(parts[0].v + 0.25 * (parts[1].v + parts[2].v + parts[3].v));
    why.com = out.com >= 0.15 ? parts[0].t : TR('La gente trova da fare la spesa e da divertirsi.');
  }
  return { v: out, why };
}

// quello che pesa di più sulla felicità (media della città): [[chiave, valore negativo], ...] dal peggiore
function demandSad() {
  const w = cityHappyWhy() || {};
  return Object.entries(w).filter(([k, v]) => v <= -1 && HAPPY_LABELS[k]).sort((a, b) => a[1] - b[1]);
}

function demandLevel(v) { return v < 0.2 ? TR('Non serve ora') : v < 0.5 ? TR("Serve un po'") : v < 0.8 ? TR('Serve') : TR('Serve subito!'); }

// icone (disegnate come quelle dei pulsanti in alto, topicons.js)
function demandIcons() {
  const lin = (c, x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach((s, i) => g.addColorStop(i / (st.length - 1), s)); return g; };
  const sh = (c, on) => { c.shadowColor = on ? 'rgba(0,0,0,0.45)' : 'transparent'; c.shadowBlur = on ? 4 : 0; c.shadowOffsetY = on ? 2 : 0; };
  return {
    // casa: muri bianchi, tetto verde, porta e finestra
    res: topIcon(c => {
      sh(c, true); c.fillStyle = lin(c, 0, 26, 0, 58, ['#ffffff', '#d8dde6']); c.fillRect(13, 28, 38, 28); sh(c, false);
      c.fillStyle = lin(c, 0, 6, 0, 32, ['#8ff07a', '#3f9e32']);
      c.beginPath(); c.moveTo(6, 32); c.lineTo(32, 8); c.lineTo(58, 32); c.lineTo(52, 34); c.lineTo(32, 16); c.lineTo(12, 34); c.closePath(); c.fill();
      c.beginPath(); c.moveTo(13, 30); c.lineTo(32, 13); c.lineTo(51, 30); c.closePath(); c.fill();
      c.fillStyle = '#7a4a26'; c.beginPath(); c.roundRect(20, 38, 11, 18, 2); c.fill();
      c.fillStyle = lin(c, 0, 37, 0, 48, ['#bfe6ff', '#4a9ae0']); c.fillRect(37, 37, 10, 10);
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(42, 37); c.lineTo(42, 47); c.moveTo(37, 42); c.lineTo(47, 42); c.stroke();
    }),
    // industria: capannone con il tetto a denti di sega giallo e la ciminiera che fuma
    job: topIcon(c => {
      c.fillStyle = 'rgba(220,225,235,0.85)'; for (const [x, y, r] of [[46, 12, 6], [52, 6, 5], [58, 2, 4]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      sh(c, true); c.fillStyle = lin(c, 40, 0, 50, 0, ['#c9cdd6', '#8a8f9c']); c.fillRect(40, 16, 9, 24); sh(c, false);
      c.fillStyle = '#e0473a'; c.fillRect(40, 20, 9, 4);
      sh(c, true); c.fillStyle = lin(c, 0, 30, 0, 58, ['#ffe27a', '#e8a81e']);
      c.beginPath(); c.moveTo(6, 58); c.lineTo(6, 34); c.lineTo(20, 24); c.lineTo(20, 34); c.lineTo(34, 24); c.lineTo(34, 34); c.lineTo(58, 34); c.lineTo(58, 58); c.closePath(); c.fill(); sh(c, false);
      c.fillStyle = 'rgba(255,255,255,0.35)'; c.beginPath(); c.moveTo(6, 34); c.lineTo(20, 24); c.lineTo(20, 28); c.lineTo(6, 38); c.closePath(); c.fill();
      c.fillStyle = '#5a4a2a'; for (const x of [12, 26, 40]) c.fillRect(x, 42, 8, 8);
      c.fillStyle = '#8a5a20'; c.fillRect(50, 44, 6, 14);
    }),
    // negozi e svago: borsa della spesa viola con la stella
    com: topIcon(c => {
      c.strokeStyle = '#6a3aa8'; c.lineWidth = 4; c.beginPath(); c.arc(32, 22, 10, Math.PI, 0); c.stroke();
      sh(c, true); c.fillStyle = lin(c, 0, 20, 0, 58, ['#d5a8ff', '#8a4ae0']);
      c.beginPath(); c.moveTo(12, 22); c.lineTo(52, 22); c.lineTo(56, 58); c.lineTo(8, 58); c.closePath(); c.fill(); sh(c, false);
      c.fillStyle = 'rgba(255,255,255,0.3)'; c.beginPath(); c.moveTo(12, 22); c.lineTo(52, 22); c.lineTo(52.6, 28); c.lineTo(11.4, 28); c.closePath(); c.fill();
      c.fillStyle = '#ffe07a'; c.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.5 : 10; c.lineTo(32 + r * Math.cos(a), 42 + r * Math.sin(a)); }
      c.closePath(); c.fill();
    }),
  };
}

// barre nella barra in alto e finestrella
function demandBuild() {
  const box = document.getElementById('demand-hud');
  if (!box) return false;
  DM.icons = demandIcons();
  box.innerHTML = '';
  const btn = document.createElement('button');
  btn.id = 'demand-btn'; btn.type = 'button';
  for (const k of DEMAND.keys) {
    const s = document.createElement('span'); s.className = 'dm dm-' + k;
    s.innerHTML = '<img class="dmi" alt=""><i class="dmb"><i class="dmf"></i></i>';
    s.querySelector('img').src = DM.icons[k];
    s.querySelector('.dmf').style.background = DEMAND.color[k];
    btn.appendChild(s);
  }
  btn.addEventListener('click', e => { e.stopPropagation(); demandToggle(); });
  box.appendChild(btn);
  const pop = document.createElement('div'); pop.id = 'demand-pop'; pop.hidden = true;
  pop.addEventListener('click', e => e.stopPropagation());
  pop.addEventListener('mousedown', e => e.stopPropagation());
  document.body.appendChild(pop);
  // tocco o clic fuori (anche sulla mappa, dove touch.js non lascia arrivare il click) = si chiude
  document.addEventListener('pointerdown', e => { if (DM.open && !pop.contains(e.target) && !btn.contains(e.target)) demandToggle(false); }, true);
  DM.built = true;
  return true;
}
function demandToggle(on) {
  DM.open = on == null ? !DM.open : on;
  const pop = document.getElementById('demand-pop');
  if (!pop) return;
  pop.hidden = !DM.open;
  if (DM.open) { demandRenderPop(); demandPlace(); }
}
function demandPlace() {
  const pop = document.getElementById('demand-pop'), btn = document.getElementById('demand-btn');
  if (!pop || !btn) return;
  const r = btn.getBoundingClientRect();
  pop.style.top = Math.round(r.bottom + 6) + 'px';
  pop.style.maxHeight = Math.max(120, Math.round(window.innerHeight - r.bottom - 14)) + 'px';   // 21/12: sul telefono in orizzontale usciva sotto lo schermo
  const w = pop.offsetWidth || 320;
  pop.style.left = Math.round(Math.max(6, Math.min(window.innerWidth - w - 6, r.left + r.width / 2 - w / 2))) + 'px';
}
function demandRenderPop() {
  const pop = document.getElementById('demand-pop');
  if (!pop || !DM.open) return;
  let h = '<div class="dmp-head"><b>' + TR('Cosa chiede la gente') + '</b><button class="dmp-x" type="button">✕</button></div>';
  for (const k of DEMAND.keys) {
    const v = DM.v[k];
    h += '<div class="dmp-row"><img src="' + DM.icons[k] + '" alt=""><div class="dmp-main"><div class="dmp-top"><b>' + TR(DEMAND.name[k]) + '</b><span style="color:' + DEMAND.color[k] + '">' + demandLevel(v) + '</span></div>'
      + '<div class="dmp-bar"><i style="width:' + Math.round(v * 100) + '%;background:' + DEMAND.color[k] + '"></i></div>'
      + '<div class="dmp-why">' + DM.why[k] + '</div></div></div>';
  }
  const sad = demandSad().slice(0, 4);   // i servizi che mancano non stanno in nessuna delle tre barre: qui si vedono
  if (sad.length) h += '<div class="dmp-sad"><b>' + TR('Cosa non va in città') + '</b> ' + sad.map(([k, v]) => '<span>' + TR(HAPPY_LABELS[k]) + ' <i>' + v + '</i></span>').join('') + '</div>';
  h += '<div class="dmp-foot">' + TR('Più la barra è piena, più la gente ne ha bisogno.') + '</div>';
  pop.innerHTML = h;
  pop.querySelector('.dmp-x').addEventListener('click', () => demandToggle(false));
}
function demandDraw() {
  const btn = document.getElementById('demand-btn');
  if (!btn) return;
  for (const k of DEMAND.keys) {
    const s = btn.querySelector('.dm-' + k), v = DM.v[k];
    s.querySelector('.dmf').style.height = Math.round(v * 100) + '%';
    s.classList.toggle('hot', v >= 0.75);
  }
  btn.title = DEMAND.keys.map(k => TR(DEMAND.name[k]) + ': ' + demandLevel(DM.v[k])).join(' · ') + ' — ' + TR('clic per i dettagli');
}
function demandTick() {
  if (!DM.built && !demandBuild()) return;
  if (!game.started || !game.map) return;
  const r = demandCompute();
  if (DM.map !== game.map) { DM.map = game.map; for (const k of DEMAND.keys) DM.v[k] = r.v[k]; }   // mappa nuova o caricata: subito al valore giusto
  for (const k of DEMAND.keys) { DM.t[k] = r.v[k]; DM.v[k] += (r.v[k] - DM.v[k]) * DEMAND.ease; if (Math.abs(DM.v[k] - r.v[k]) < 0.005) DM.v[k] = r.v[k]; }
  DM.why = r.why;
  demandDraw();
  if (DM.open) { demandRenderPop(); demandPlace(); }
}
setInterval(demandTick, DEMAND.every * 1000);
window.addEventListener('keydown', e => { if (e.key === 'Escape' && DM.open) { demandToggle(false); e.stopImmediatePropagation(); e.preventDefault(); } }, true);

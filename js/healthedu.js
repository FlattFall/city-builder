// ---------- Salute e istruzione (healthedu.js, 0.65.0, 24/12, quarto gruppo della lista dell'utente dopo il confronto
// con Cities: Skylines II: "istituto di ricerca sanitaria, crematorio, università tecnica e università di medicina") ----------
// CREMATORIO (`crematorium`, 2x2, 3 addetti): come il cimitero ma senza posti che finiscono. Chi muore va al più vicino
// tra i cimiteri con posto e i crematori (cemeteryFree in services.js); in più, ogni HEDU.cremEvery s, se un cimitero è
// pieno oltre HEDU.cremFrom, il carro funebre del crematorio va a prenderne HEDU.cremBatch (il cimitero si svuota).
// Dopo un arrivo il camino fuma per un po' (b._burn, non salvato). Conta come cimitero per la felicità.
// ISTITUTO DI RICERCA SANITARIA (`healthLab`, 3x2, uno solo per città): ci lavora solo chi ha fatto l'università
// (EDU_WORK, letto da officeEdu in offices.js: stesse regole degli uffici in updateJobs). Mentre lavora (almeno metà dei
// ricercatori di base e la corrente) in tutta la città ci si ammala meno (HEDU.labSick) e un'epidemia aggiunge la metà
// dei malati in più (HEDU.labEpidemic); costa HEDU.labUpkeep € al minuto (voce 'research' della finestra Produzione).
// UNIVERSITÀ TECNICA (`techUni`, 4x3) e DI MEDICINA (`medUni`, 3x3): per l'istruzione sono università (SCHOOLS[k].as in
// city.js: stessi posti contati, h.edu.university, felicità, lavoro negli uffici). In più, quando hanno professori e
// studenti: tecnica = fabbriche (updateProducer) e uffici (officeRate) rendono HEDU.techBoost; medicina = ogni ospedale
// e clinica ha HEDU.medAmb ambulanze in più (svcDispatch) e in ospedale muore HEDU.medDie dei malati di prima.
// Gli effetti valgono per tutta la città e NON si sommano (due università tecniche = più posti, stesso 10%).
// Stato in game.hedu (non salvato: si rifà da solo ogni secondo di gioco). Disegni in healthedu-bld.js.
const HEDU = {
  labSick: 0.7, labEpidemic: 0.5, labUpkeep: 45, labStaff: 0.5,
  medDie: 0.5, medAmb: 1,
  techBoost: 1.1,
  cremEvery: 25, cremBatch: 8, cremFrom: 0.6, cremSmoke: 40,
  bill: 20,
};
const EDU_WORK = { healthLab: 3, radioTelescope: 3, geoCenter: 3, collider: 3, serverFarm: 2 };   // lavori (non uffici) per chi ha studiato: 3 = università (centri di ricerca: research.js)
const HEDU_KINDS = { crematorium: 1, healthLab: 1, techUni: 1, medUni: 1 };

function heState() {
  if (!game.hedu || game.hedu.map !== game.map) game.hedu = { map: game.map, lab: 0, tech: 0, med: 0, t: 0, bill: HEDU.bill, cremT: HEDU.cremEvery };
  return game.hedu;
}
function heOk(b) { return !!b && !b.build && !b.fire && !b.dmg; }
// perché l'istituto non lavora (null = lavora)
function labWhy(b) {
  if (!heOk(b)) return 'off';
  if ((b.workers || 0) < jobsBase(b) * HEDU.labStaff) return 'staff';
  if (!game.freePeople && (b.powered || 0) < 0.5) return 'power';
  return null;
}
function uniWorks(b) { return heOk(b) && b.workers > 0 && (b.pupils || 0) > 0; }
function heRefresh() {
  const S = heState();
  let lab = 0, tech = 0, med = 0;
  for (const b of game.buildings.values()) {
    if (b.kind === 'healthLab') { if (!labWhy(b)) lab = b.id; }
    else if (b.kind === 'techUni') { if (uniWorks(b)) tech = b.id; }
    else if (b.kind === 'medUni') { if (uniWorks(b)) med = b.id; }
  }
  S.lab = lab; S.tech = tech; S.med = med;
}
// ep = quanto di più ci si ammala adesso per un'epidemia (1 = niente epidemia)
function heSickMul(ep) { return heState().lab ? HEDU.labSick * (1 + (ep - 1) * HEDU.labEpidemic) : ep; }
function medDieMul() { return heState().med ? HEDU.medDie : 1; }
function medAmbulances() { return heState().med ? HEDU.medAmb : 0; }
function techBoost() { return heState().tech ? HEDU.techBoost : 1; }

function heTick(dt) {
  const S = heState();
  if ((S.t -= dt) <= 0) { S.t = 1; heRefresh(); }
  if ((S.bill -= dt) <= 0) {   // fondi della ricerca
    S.bill += HEDU.bill;
    if (S.lab) { const cost = Math.round(HEDU.labUpkeep * HEDU.bill / 60); game.money -= cost; noteMoney('research', -cost); updateHud(); }
  }
  if ((S.cremT -= dt) <= 0) { S.cremT += HEDU.cremEvery; cremTick(); }
}
// il crematorio svuota i cimiteri quasi pieni: un carro alla volta, dal cimitero più pieno
function cremTick() {
  for (const cr of game.buildings.values()) {
    if (cr.kind !== 'crematorium' || !heOk(cr) || !(cr.workers > 0) || svcOut('hearse', cr) > 0) continue;
    let best = null;
    for (const cm of game.buildings.values()) if (cm.kind === 'cemetery' && !cm.build && !cm._crem && (cm.buried || 0) >= CEMETERY.cap * HEDU.cremFrom && (!best || cm.buried > best.buried)) best = cm;
    if (!best) continue;
    const cid = cr.id, mid = best.id;
    best._crem = true;
    const ok = svcTrip('hearse', cr, best, CEMETERY.hearseSpeed, CEMETERY.pickup, null, () => {
      const cm = game.buildings.get(mid), c = game.buildings.get(cid);
      if (!cm) return;
      cm._crem = false;
      if (!c) return;
      const k = Math.min(HEDU.cremBatch, cm.buried || 0);
      cm.buried -= k; c.cremated = (c.cremated || 0) + k; c.emptied = (c.emptied || 0) + k; c._burn = (game.simT || 0) + HEDU.cremSmoke;
    }, {}, () => { const cm = game.buildings.get(mid); if (cm) cm._crem = false; });
    if (!ok) best._crem = false;
  }
}
function cremBurning(b) { return !!b && (b._burn || 0) > (game.simT || 0); }

// ---- pannello ----
function heSection(box, b) {
  const S = heState();
  if (b.kind === 'crematorium') {
    box.appendChild(liveText('div', 'prow', () => TR('Cremati: {n}', { n: b.cremated || 0 })));
    box.appendChild(el('div', 'pnote', TR('Non si riempie mai: il carro funebre porta qui chi muore più vicino a lui che a un cimitero.')));
    box.appendChild(liveText('div', 'pnote', () => TR('Svuota i cimiteri pieni oltre il {p}% ({n} posti a viaggio). Tolti finora dai cimiteri: {m}', { p: Math.round(HEDU.cremFrom * 100), n: HEDU.cremBatch, m: b.emptied || 0 })));
  } else if (b.kind === 'healthLab') {
    box.appendChild(liveText('div', 'prow', () => {
      const w = labWhy(b);
      return w === 'staff' ? '⚠ ' + TR('Ricerca ferma: servono almeno {n} ricercatori (ci lavora solo chi ha fatto l\'università).', { n: Math.ceil(jobsBase(b) * HEDU.labStaff) })
        : w === 'power' ? '⚠ ' + TR('Ricerca ferma: i laboratori vogliono la corrente.') : w ? '' : '✓ ' + TR('Ricerca in corso');
    }));
    box.appendChild(el('div', 'pnote', TR('Mentre lavora, in tutta la città ci si ammala il {a}% in meno e un\'epidemia fa la metà dei malati in più.', { a: Math.round((1 - HEDU.labSick) * 100) })));
    box.appendChild(el('div', 'pnote', TR('Fondi della ricerca: {m} al minuto mentre lavora. Ne basta uno per tutta la città.', { m: money(HEDU.labUpkeep) })));
  } else if (b.kind === 'techUni' || b.kind === 'medUni') {
    box.appendChild(liveText('div', 'prow', () => uniWorks(b) ? '✓ ' + TR('Professori e studenti ci sono: l\'aiuto alla città è attivo.') : '⚠ ' + TR('Servono professori e studenti perché aiuti la città.')));
    box.appendChild(el('div', 'pnote', b.kind === 'techUni'
      ? TR('Con professori e studenti, le fabbriche e gli uffici di tutta la città rendono il {n}% in più. Per l\'istruzione vale come un\'università.', { n: Math.round((HEDU.techBoost - 1) * 100) })
      : TR('Con professori e studenti, ogni ospedale e clinica ha un\'ambulanza in più e in ospedale muore la metà dei malati. Per l\'istruzione vale come un\'università.')));
    box.appendChild(el('div', 'pnote', TR('Averne due non raddoppia l\'aiuto: dà solo più posti agli studenti.')));
  } else if (typeof isHealthSt === 'function' && isHealthSt(b)) {
    box.appendChild(liveText('div', 'pnote', () => S.med ? '✓ ' + TR('Università di medicina: un\'ambulanza in più e cure migliori.') : ''));
    box.appendChild(liveText('div', 'pnote', () => S.lab ? '✓ ' + TR('Istituto di ricerca sanitaria: in città ci si ammala meno.') : ''));
  }
}

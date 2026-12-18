// ---------- Edifici a strati (13/12, richiesta dell'utente: "verifica che l'ottimizzazione c'è dappertutto") ----------
// Prima un edificio con una sola cosa che si muove (una bandiera, il fumo, una fontana) o con qualcuno che cammina nel
// giardino si ridisegnava TUTTO a ogni fotogramma: centinaia o migliaia di poligoni, ed era la parte più lenta del gioco.
// Adesso a ogni fotogramma si eseguono solo i pezzi che si muovono davvero:
//  - la parte ferma è una tela in memoria (la stessa di drawBuildingCached), copiata fuori dalle ZONE VIVE;
//  - le zone vive sono pochi rettangoli: dove l'edificio cambia nel tempo (trovati da soli: lo si disegna a tempi
//    diversi e si confrontano i pixel, pezzo per pezzo) e intorno a chi cammina nel lotto e alle porte aperte;
//  - in una zona ANIMATA i pezzi fermi stanno in piccole tele (gli "strati": quello che c'è prima del pezzo animato,
//    tra un pezzo animato e l'altro, e dopo); a ogni fotogramma si copiano gli strati e si disegnano dal vivo, in
//    ordine in mezzo a loro, solo i pezzi animati;
//  - nella zona di un passante o di una porta aperta (si sposta: niente strati) si ridisegnano dal vivo, nell'ordine di
//    sempre, solo i pezzi che ci disegnano dentro, e di quelli solo le finestre e le porte che la toccano (drawDoor).
// Come: il disegno riceve al posto del canvas un "cancello" (LGATE, GateCtx), un oggetto con gli stessi comandi del
// canvas che li passa al canvas vero solo quando è aperto. Un disegno è una fila di SEGMENTI: il codice prima, tra e
// dopo le chiamate a drawParts2 (segmenti "diretti") e ogni pezzo di drawParts2. Nel RILIEVO (una volta per edificio)
// ogni segmento si disegna da solo su una tela di prova: se ne misura il riquadro dei pixel e, per gli edifici animati,
// se e dove cambia tra LAYER.K tempi diversi. Lo stato del canvas all'inizio di ogni segmento (colori, spessori...) è
// ricordato dal rilievo e rimesso, così saltare i segmenti prima non cambia niente.
// layerCut(c) in un disegno = taglia il segmento diretto in due (per separare un pezzo animato dal resto fermo: senza,
// tutto il codice diretto intorno a un'animazione si ridisegna a ogni fotogramma).
// Prove: tools/dev/layer-check.js (ogni edificio, rotazione e aspetto: a strati = dal vivo, pixel per pixel; e le
// case con la gente nel lotto in una città che gira). window.LAYER_OFF = true: come prima.
const LAYER = {
  // tempi del rilievo (edifici animati): i primi vicini (luci che lampeggiano, bandiere, fumo), gli ultimi lontani (cose
  // lente che girano: le anatre e la barca nello stagno fanno un giro in uno o due minuti)
  K: 12,
  times: [1.3, 2.071, 3.39, 6.27, 9.441, 14.2, 21.73, 33.11, 47.3, 68.9, 97.5, 131.7],
  plans: new Map(), max: 1500, cur: null, cv: null, g: null,
  known: new Map(),   // per tipo di edificio (aspetto, rotazione...): quali segmenti si muovono, imparato dai primi rilievi completi
  stat: { layered: 0, live: 0, surveys: 0, bad: 0, bakes: 0 },
};
let LAYER_SPRITE = null;   // piano dell'edificio di cui si sta facendo la tela ferma senza i pezzi che si spostano (bcacheRender)
let LAYER_CULL = null;   // zone in cui si sta disegnando adesso (drawDoor salta finestre e porte che non le toccano)
const LAYER_PROPS = ['lineWidth', 'lineCap', 'lineJoin', 'miterLimit', 'globalAlpha', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'lineDashOffset', 'shadowBlur', 'shadowColor', 'fillStyle', 'strokeStyle'];
const LAYER_NODASH = [];
function layerSnap(g) {
  const s = LAYER_PROPS.map(p => { const v = g[p]; return typeof v === 'object' ? undefined : v; });   // sfumature: non si ricordano
  const d = g.getLineDash(); s.dash = d.length ? d : LAYER_NODASH;
  return s;
}
function layerApply(g, s) {
  for (let i = 0; i < LAYER_PROPS.length; i++) if (s[i] !== undefined) g[LAYER_PROPS[i]] = s[i];
  g.setLineDash(s.dash);
}
function layerHit(box, rects) {
  if (!box) return false;
  for (let i = 0; i < rects.length; i++) { const r = rects[i]; if (box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1]) return true; }
  return false;
}

// il segmento rec disegna dentro una delle zone? Prima il riquadro, poi la griglia di celle da 8 pixel dove ha davvero
// dei pixel (una siepe lunga in diagonale ha un riquadro enorme ma tocca poche celle)
function layerHitRec(rec, rects) {
  const box = rec.box;
  if (!box) return false;
  const g = rec.grid;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!(box[0] < r[2] && box[2] > r[0] && box[1] < r[3] && box[3] > r[1])) continue;
    if (!g) return true;
    const cx0 = Math.max(0, ((r[0] - 2 - g.x) >> 3)), cx1 = Math.min(g.w - 1, ((r[2] + 2 - g.x) >> 3)), cy0 = Math.max(0, ((r[1] - 2 - g.y) >> 3)), cy1 = Math.min(g.h - 1, ((r[3] + 2 - g.y) >> 3));
    for (let cy = cy0; cy <= cy1; cy++) for (let cx = cx0, k = cy * g.w + cx0; cx <= cx1; cx++, k++) if (g.d[k]) return true;
  }
  return false;
}
// riquadro sullo schermo (coordinate del mondo) del volume di un pezzo: il suo riquadro a terra b, da z a z + h
function layerNominal(ax, ay, base, b, q) {
  const z0 = base + ((q && q.z) || 0) / STEP, z1 = z0 + ((q && q.h) || 0) / STEP;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let k = 0; k < 4; k++) {
    const u = k & 1 ? b[2] : b[0], v = k & 2 ? b[3] : b[1], lo = iso(ax, ay, u, v, z0), hi = iso(ax, ay, u, v, z1);
    if (lo[0] < x0) x0 = lo[0]; if (lo[0] > x1) x1 = lo[0]; if (hi[1] < y0) y0 = hi[1]; if (lo[1] > y1) y1 = lo[1];
  }
  return [x0, y0, x1, y1];
}
// ---------- il cancello ----------
function GateCtx() { this.t = null; this.o = true; this.mode = 0; this.lvl = 0; this.sd = 0; this.plan = null; this.rects = null; this.k = 0; this.call = 0; this.failed = false; this.rec = null; this.j = 0; }
const LGATE = new GateCtx();
const LGATE_GRAD = { addColorStop() {} };
(() => {
  const P = GateCtx.prototype;
  // (nel rilievo, this.tr: si tiene il riquadro delle coordinate usate dal segmento, così dopo si leggono solo quei pixel)
  P.pt = function (x, y) { if (x < this.bx0) this.bx0 = x; if (x > this.bx1) this.bx1 = x; if (y < this.by0) this.by0 = y; if (y > this.by1) this.by1 = y; };
  P.beginPath = function () { if (this.o) this.t.beginPath(); };
  P.closePath = function () { if (this.o) this.t.closePath(); };
  P.moveTo = function (x, y) { if (this.o) { this.t.moveTo(x, y); if (this.tr) this.pt(x, y); } };
  P.lineTo = function (x, y) { if (this.o) { this.t.lineTo(x, y); if (this.tr) this.pt(x, y); } };
  P.rect = function (x, y, w, h) { if (this.o) { this.t.rect(x, y, w, h); if (this.tr) { this.pt(x, y); this.pt(x + w, y + h); } } };
  P.fillRect = function (x, y, w, h) { if (this.o) { this.t.fillRect(x, y, w, h); if (this.tr) { this.pt(x, y); this.pt(x + w, y + h); this.np++; } } };
  P.strokeRect = function (x, y, w, h) { if (this.o) { this.t.strokeRect(x, y, w, h); if (this.tr) { this.pt(x, y); this.pt(x + w, y + h); this.np++; } } };
  P.clearRect = function (x, y, w, h) { if (this.o) { this.t.clearRect(x, y, w, h); if (this.tr) this.unk = true; } };
  P.quadraticCurveTo = function (a, b, c, d) { if (this.o) { this.t.quadraticCurveTo(a, b, c, d); if (this.tr) { this.pt(a, b); this.pt(c, d); } } };
  P.bezierCurveTo = function (a, b, c, d, e, f) { if (this.o) { this.t.bezierCurveTo(a, b, c, d, e, f); if (this.tr) { this.pt(a, b); this.pt(c, d); this.pt(e, f); } } };
  P.arcTo = function (a, b, c, d, e) { if (this.o) { this.t.arcTo(a, b, c, d, e); if (this.tr) { this.pt(a, b); this.pt(c, d); } } };
  P.arc = function (x, y, r, a0, a1, ccw) { if (this.o) { this.t.arc(x, y, r, a0, a1, !!ccw); if (this.tr) { this.pt(x - r, y - r); this.pt(x + r, y + r); } } };
  P.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) { if (this.o) { this.t.ellipse(x, y, rx, ry, rot, a0, a1, !!ccw); if (this.tr) { const R = rx > ry ? rx : ry; this.pt(x - R, y - R); this.pt(x + R, y + R); } } };
  P.translate = function (x, y) { if (this.o) { this.t.translate(x, y); this.unk = true; } };
  P.scale = function (x, y) { if (this.o) { this.t.scale(x, y); this.unk = true; } };
  P.rotate = function (a) { if (this.o) { this.t.rotate(a); this.unk = true; } };
  P.save = function () { this.sd++; if (this.o) this.t.save(); };
  P.restore = function () { this.sd--; if (this.o) this.t.restore(); };
  P.fill = function () { if (this.o) { this.np++; return this.t.fill.apply(this.t, arguments); } };
  P.stroke = function () { if (this.o) { this.np++; return this.t.stroke.apply(this.t, arguments); } };
  P.drawImage = function (img, x, y, w, h) {
    if (!this.o) return;
    if (this.tr) { this.np++; if (arguments.length === 3) { this.pt(x, y); this.pt(x + img.width, y + img.height); } else if (arguments.length === 5) { this.pt(x, y); this.pt(x + w, y + h); } else this.unk = true; }
    return this.t.drawImage.apply(this.t, arguments);
  };
  for (const name of ['shadowBlur', 'filter']) Object.defineProperty(P, name, { get() { return this.t[name]; }, set(v) { if (this.o) { this.t[name] = v; this.unk = true; } }, configurable: true });   // aloni e filtri escono dal riquadro delle coordinate
  Object.defineProperty(P, 'lineWidth', { get() { return this.t.lineWidth; }, set(v) { if (this.o) { this.t.lineWidth = v; if (v > this.lw) this.lw = v; } }, configurable: true });
  // quelli con più forme (il numero degli argomenti conta): si passano così come sono (nel rilievo: riquadro non noto)
  for (const m of ['clip', 'fillText', 'strokeText', 'putImageData', 'setTransform', 'transform', 'resetTransform', 'roundRect'])
    P[m] = function () { if (this.o) { if (m !== 'clip') this.unk = true; return this.t[m].apply(this.t, arguments); } };
  P.setLineDash = function (d) { if (this.o) this.t.setLineDash(d); };
  // domande: sempre al canvas vero (le sfumature, a cancello chiuso, sono finte)
  for (const m of ['getTransform', 'getLineDash', 'measureText', 'isPointInPath', 'isPointInStroke', 'getImageData', 'createPattern', 'createImageData'])
    P[m] = function () { return this.t[m].apply(this.t, arguments); };
  for (const m of ['createLinearGradient', 'createRadialGradient', 'createConicGradient'])
    P[m] = function () { return this.o ? this.t[m].apply(this.t, arguments) : LGATE_GRAD; };
  // tutto il resto che ha un canvas: comandi e proprietà passati al canvas vero (le proprietà si scrivono solo a cancello aperto)
  const C = typeof CanvasRenderingContext2D !== 'undefined' ? CanvasRenderingContext2D.prototype : {};
  for (const name of Object.getOwnPropertyNames(C)) {
    if (name === 'constructor' || Object.prototype.hasOwnProperty.call(P, name)) continue;
    const d = Object.getOwnPropertyDescriptor(C, name);
    if (d.get || d.set) Object.defineProperty(P, name, { get() { return this.t[name]; }, set(v) { if (this.o) this.t[name] = v; }, configurable: true });
    else if (typeof d.value === 'function') {
      const ask = /^(get|is|create|measure)/.test(name);
      P[name] = ask ? function () { return this.t[name].apply(this.t, arguments); } : function () { if (this.o) { this.unk = true; return this.t[name].apply(this.t, arguments); } };
    }
  }

  // ---- segmenti ----
  // modi: 1 rilievo (tutto aperto, un segmento alla volta sulla tela di prova), 2 disegno vero (solo i pezzi vivi),
  //       3 strati di una zona animata (i pezzi fermi che la toccano, ognuno nella tela del suo intervallo)
  P.recOpen = function (rec) {   // apre o chiude il cancello per il segmento rec (disegno vero e strati)
    if (this.mode === 3) {
      const r = this.zone;
      if (rec.anim || rec.mobile) { const q = r.segs.indexOf(rec.idx); if (q >= 0) this.gap = q + 1; this.o = false; return; }
      if (!layerHitRec(rec, this.zoneList)) { this.o = false; return; }
      let L = this.gaps[this.gap];
      if (!L) { const cv = document.createElement('canvas'); cv.width = this.gw; cv.height = this.gh; const g = cv.getContext('2d'); g.setTransform(this.gs, 0, 0, this.gs, -r[0] * this.gs, -r[1] * this.gs); g.imageSmoothingEnabled = false; L = this.gaps[this.gap] = { cv, g }; }
      this.t = L.g; this.o = true;
      if (rec.snap) layerApply(L.g, rec.snap);
      return;
    }
    if (this.failed) { this.o = true; return; }
    if (this.mode === 5) { this.o = !rec.mobile; if (this.o && rec.snap) layerApply(this.t, rec.snap); return; }   // tela ferma: tutto tranne i pezzi che si spostano
    if (this.mode === 4) { this.o = false; return; }
    if (rec.mobile) { this.setClip(this.fr.length ? 2 : 1); this.o = true; if (rec.snap) layerApply(this.t, rec.snap); return; }
    let inAnim = false;
    if (rec.anim) for (const L of this.lr) { const q = L.r.segs.indexOf(rec.idx); if (q >= 0) { this.setClip(1); this.flush(L, q); inAnim = true; } }
    const full = this.fr.length > 0 && layerHitRec(rec, this.fr);
    if (inAnim || (rec.anim && full)) this.setClip(1);
    else if (full) this.setClip(2);
    else { this.o = false; return; }
    this.o = true;
    if (rec.snap) layerApply(this.t, rec.snap);
  };
  P.wantRec = function (rec) {
    if (!rec) return false;
    if (this.mode === 1) return !this.fast || this.fast.has(rec.key);
    if (this.mode === 3) return !rec.mobile && layerHitRec(rec, this.zoneList);   // anche quelli animati: lì si passa all'intervallo dopo
    if (this.mode === 5) return !rec.mobile;
    if (this.mode === 4) return false;
    if (rec.mobile) return true;
    if (this.failed) return true;
    if (rec.anim) for (const L of this.lr) if (L.r.segs.indexOf(rec.idx) >= 0) return true;
    return this.fr.length > 0 && layerHitRec(rec, this.fr);
  };
  // ritaglio del disegno vero: 1 = tutte le zone vive, 2 = solo quelle dei passanti e delle porte, 0 = nessuno
  P.setClip = function (kind) {
    if (this.clipK === kind) return;
    const t = this.t;
    if (this.clipK) t.restore();
    this.clipK = kind; LAYER_CULL = null;
    if (!kind) return;
    const rs = kind === 1 ? this.all : this.fr;
    t.save(); t.beginPath();
    for (const r of rs) t.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    t.clip();
    LAYER_CULL = rs;
  };
  P.flush = function (L, q) {   // gli strati fermi della zona L fino all'intervallo q
    const t = this.t;
    while (L.pos <= q) {
      const cv = L.cvs[L.pos++];
      if (cv) { t.globalAlpha = 1; t.globalCompositeOperation = 'source-over'; t.drawImage(cv, L.r[0], L.r[1], L.r[2] - L.r[0], L.r[3] - L.r[1]); }
    }
  };
  // Chiavi dei segmenti: 'I<k>' codice diretto; '<chiamata>:<pezzo>' un pezzo di drawParts2, con ':<n>' per i pezzi di
  // un gruppo, 'a' per il suo "after" (le decorazioni disegnate a mano: bandiere, fumo...), '#<n>' dopo un layerCut
  P.recOf = function (key) { let r = this.plan.recs.get(key); if (!r && this.mode === 1) this.plan.recs.set(key, r = { key, box: null, snap: null }); return r; };
  P.seg = function (key) {   // finisce il segmento di prima e comincia questo
    if (this.mode === 1) {
      this.sEnd();
      if (this.fast) {   // rilievo veloce: dal secondo tempo in poi solo i segmenti che in questo tipo di edificio si muovono
        const rec = this.plan.recs.get(key);
        if (!rec || !this.fast.has(key)) { this.o = false; return; }
        this.o = true; if (rec.snap) layerApply(this.t, rec.snap);
        this.sBegin(rec); return;
      }
      this.sBegin(this.recOf(key)); return;
    }
    const rec = this.plan.recs.get(key);
    if (!rec) { this.fail(); return; }
    this.recOpen(rec);
  };
  P.segEnd = function () { if (this.mode === 1) { this.sEnd(); if (this.fast) this.o = false; } else if (!this.failed) this.o = false; };
  P.immBegin = function () { this.base = 'I' + this.k; this.cuts = 0; this.seg(this.base); };
  P.partsBegin = function (n, ax, ay, base) {
    this.segEnd();
    const call = this.call++; this.lvl++;
    this.gx = ax; this.gy = ay; this.gb = base;
    if (this.mode === 1) { if (this.j === 0) this.plan.calls[call] = n; else if (this.plan.calls[call] !== n) this.plan.bad = 'pezzi'; }
    else if (this.plan.calls[call] !== n) this.fail();
    return call;
  };
  P.partsEnd = function () { this.segEnd(); this.lvl--; this.k++; this.immBegin(); };
  // un pezzo (b = il suo riquadro a terra, girato): nel rilievo si guarda anche se si sposta nel tempo
  P.itemBegin = function (call, i, b, q) {   // q = il pezzo (quota e altezza)
    if (i < 0) { if (this.mode === 2) { this.setClip(this.fr.length ? 2 : 1); this.o = true; } this.base = null; return; }   // passante o anta di una porta: sempre
    this.base = call + ':' + i; this.cuts = 0; this.subRecs = null;
    if (this.mode === 1) {
      const it = this.plan.items.get(this.base) || this.plan.items.set(this.base, { recs: [] }).get(this.base);   // (nel rilievo veloce c'è già)
      const bk = b[0] + ',' + b[1] + ',' + b[2] + ',' + b[3];
      if (this.j === 0) it.b0 = bk; else if (it.b0 !== bk) it.mobile = true;   // i ragazzi del campetto: il posto nell'ordine cambia
      this.item = it; this.nom = layerNominal(this.gx, this.gy, this.gb, b, q);
    }
    this.seg(this.base);
  };
  P.sub = function (n) {   // pezzo n di un gruppo: false = non serve disegnarlo (nessuno dei suoi segmenti tocca una zona viva)
    if (this.base == null) return true;
    const key = this.base.split(':', 2).join(':') + ':' + n;
    this.base = key; this.cuts = 0;
    if (this.mode === 1 && !this.fast) { this.subRecs = this.plan.subs.get(key) || this.plan.subs.set(key, []).get(key); }
    else if (!this.failed) {
      let any = false;
      for (const rec of this.plan.subs.get(key) || []) if (this.wantRec(rec)) { any = true; break; }
      if (!any) { this.o = false; return false; }
    }
    this.seg(key); return true;
  };
  P.after = function () { if (this.base != null) { this.cuts = 0; this.seg(this.base = this.base + 'a'); } };
  P.cut = function () { if (this.base != null) this.seg(this.base + '#' + (++this.cuts)); };
  P.itemEnd = function () { this.segEnd(); this.item = null; this.subRecs = null; this.base = null; };
  // prima passata (modo 4, niente disegno): dove sono adesso i pezzi che si spostano -> le loro zone di questo fotogramma
  P.collect = function (call, items, n) {
    for (const it of items) {
      if (it.i >= n) continue;
      const m = this.plan.items.get(call + ':' + it.i);
      if (!m || !m.mobile) continue;
      const N = layerNominal(this.gx, this.gy, this.gb, it.b, it.p), pd = m.pad || [3, 3, 3, 3];
      this.dyn.push([Math.floor(N[0] - pd[0] - 2), Math.floor(N[1] - pd[1] - 2), Math.ceil(N[2] + pd[2] + 2), Math.ceil(N[3] + pd[3] + 2)]);
    }
  };
  P.want = function (call, i) {
    if (this.failed) return true;
    const it = this.plan.items.get(call + ':' + i);
    if (!it) return false;
    for (const rec of it.recs) if (this.wantRec(rec)) return true;
    return false;
  };
  P.order = function (call, i) { const it = this.plan.items.get(call + ':' + i); return it ? (it.mobile ? -1 : it.idx) : 1e9; };   // -1 = si sposta: l'ordine si decide ogni volta
  P.fail = function () { this.failed = true; this.o = this.mode === 2 || this.mode === 5; this.plan.stale = true; if (this.mode === 2) this.setClip(1); };   // il disegno non è più quello del rilievo: tutto aperto, rilievo da rifare
  P.start = function (c, mode, plan) { this.t = c; this.mode = mode; this.plan = plan; this.k = 0; this.call = 0; this.lvl = 0; this.sd = 0; this.failed = false; this.rec = null; this.o = true; this.clipK = 0; this.item = null; this.subRecs = null; this.tr = false; this.np = 0; this.unk = false; this.immBegin(); };
  P.finish = function () {
    if (this.mode) this.segEnd();
    this.fast = null;
    if (this.mode === 2) { if (!this.failed && this.lr.length) { this.setClip(1); for (const L of this.lr) this.flush(L, L.cvs.length - 1); } this.setClip(0); }
    this.mode = 0; this.t = null; this.o = true; this.plan = null; this.lr = this.fr = this.all = null; LAYER_CULL = null;
  };

  // ---- rilievo: un segmento alla volta sulla tela di prova ----
  P.sBegin = function (rec) {
    const g = this.t, p = this.plan;
    if (this.sd !== 0) p.bad = 'save';
    const T = g.getTransform();
    if (T.a !== 1 || T.b || T.c || T.d !== 1 || T.e !== -p.box.x0 || T.f !== -p.box.y0) p.bad = 'trasformazione';
    if (this.j === 0) { rec.snap = layerSnap(g); rec.idx = p.seq.length; p.seq.push(rec); if (this.subRecs) this.subRecs.push(rec); if (this.item) { this.item.recs.push(rec); if (this.item.idx === undefined) this.item.idx = rec.idx; } }
    else if (rec.idx === undefined) p.bad = 'struttura';
    this.rec = rec;
    this.tr = true; this.unk = false; this.np = 0; this.lw = g.lineWidth; this.bx0 = this.by0 = Infinity; this.bx1 = this.by1 = -Infinity;
  };
  P.sEnd = function () {
    const rec = this.rec; if (!rec) return; this.rec = null; this.tr = false;
    const g = this.t, p = this.plan, W = p.W, H = p.H, j = this.j, px = rec.px;
    // finestra da leggere: il riquadro delle coordinate usate (più lo spessore delle linee), o tutta la tela se non si sa
    let ox = 0, oy = 0, ww = W, wh = H;
    if (!this.unk) {
      if (this.bx1 < this.bx0) { if (this.np) this.unk = true; else ww = 0; }
      else {
        const m = 4 + Math.min(30, this.lw * 5);
        ox = Math.max(0, Math.floor(this.bx0 - m) - p.box.x0); oy = Math.max(0, Math.floor(this.by0 - m) - p.box.y0);
        ww = Math.min(W, Math.ceil(this.bx1 + m) - p.box.x0) - ox; wh = Math.min(H, Math.ceil(this.by1 + m) - p.box.y0) - oy;
        if (ww <= 0 || wh <= 0) ww = 0;
      }
      if (this.unk) { ox = 0; oy = 0; ww = W; wh = H; }
    }
    let x0 = W, y0 = H, x1 = -1, y1 = -1, d = null;
    if (ww > 0) {
      d = new Uint32Array(g.getImageData(ox, oy, ww, wh).data.buffer);
      const cw = p.cw;
      let cg = rec.cell;
      for (let y = 0, i = 0; y < wh; y++) {
        let any = false;
        for (let x = 0; x < ww; x++, i++) if (d[i]) {
          const X = x + ox;
          if (X < x0) x0 = X; if (X > x1) x1 = X; any = true;
          if (!cg) cg = rec.cell = new Uint8Array(cw * p.ch);
          cg[((y + oy) >> 3) * cw + (X >> 3)] = 1;
        }
        if (any) { if (y + oy < y0) y0 = y + oy; y1 = y + oy; }
      }
    }
    const has = x1 >= 0, it = this.item, mob = !!(it && it.mobile);
    if (has && it && this.nom) {   // quanto il disegno esce dal riquadro a terra del pezzo (serve per i pezzi che si spostano)
      const N = this.nom, pd = it.pad || (it.pad = [0, 0, 0, 0]), bx = p.box.x0, by = p.box.y0;
      pd[0] = Math.max(pd[0], N[0] - (bx + x0)); pd[1] = Math.max(pd[1], N[1] - (by + y0)); pd[2] = Math.max(pd[2], bx + x1 + 1 - N[2]); pd[3] = Math.max(pd[3], by + y1 + 1 - N[3]);
    }
    if (p.K > 1) {   // dove cambia rispetto al primo tempo
      if (j === 0) { if (has) { const w = x1 - x0 + 1, h = y1 - y0 + 1, cp = new Uint32Array(w * h); for (let y = 0; y < h; y++) cp.set(d.subarray((y0 + y - oy) * ww + x0 - ox, (y0 + y - oy) * ww + x0 - ox + w), y * w); rec.px = { x0, y0, w, h, d: cp }; } }
      else if (has || px) {
        const ax0 = Math.min(has ? x0 : W, px ? px.x0 : W), ay0 = Math.min(has ? y0 : H, px ? px.y0 : H), ax1 = Math.max(has ? x1 : -1, px ? px.x0 + px.w - 1 : -1), ay1 = Math.max(has ? y1 : -1, px ? px.y0 + px.h - 1 : -1);
        const M = p.mark, gw = p.gw;
        for (let y = ay0; y <= ay1; y++) for (let x = ax0; x <= ax1; x++) {
          const a = has && x >= ox && x < ox + ww && y >= oy && y < oy + wh ? d[(y - oy) * ww + x - ox] : 0, b = px && x >= px.x0 && x < px.x0 + px.w && y >= px.y0 && y < px.y0 + px.h ? px.d[(y - px.y0) * px.w + x - px.x0] : 0;
          if (a !== b) { if (!mob) M[(y >> 2) * gw + (x >> 2)] = 1; rec.anim = true; }
        }
      }
    }
    if (has) {
      const b = [p.box.x0 + x0 - 2, p.box.y0 + y0 - 2, p.box.x0 + x1 + 3, p.box.y0 + y1 + 3];
      rec.box = rec.box ? [Math.min(rec.box[0], b[0]), Math.min(rec.box[1], b[1]), Math.max(rec.box[2], b[2]), Math.max(rec.box[3], b[3])] : b;
    }
    if (ww > 0) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(ox, oy, ww, wh); g.restore(); }
  };
})();
// taglio a mano di un segmento diretto (nei disegni con tanto codice fuori da drawParts2: prato, vialetti, stagno...)
function layerCut(c) { if (c === LGATE && LGATE.mode) LGATE.cut(); }
function layerQuadHit(q, m) {   // il quadrilatero q (più m pixel intorno) tocca una delle zone in cui si disegna?
  const R = LAYER_CULL;
  let x0 = q[0][0], x1 = x0, y0 = q[0][1], y1 = y0;
  for (let i = 1; i < 4; i++) { const p = q[i]; if (p[0] < x0) x0 = p[0]; else if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; else if (p[1] > y1) y1 = p[1]; }
  // verso del quadrilatero (le fasce lunghe e storte, ringhiere e marcapiani, hanno un riquadro enorme: si guardano i lati veri)
  const area = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]), sg = area >= 0 ? 1 : -1, thin = Math.abs(area) > 0.5;
  for (let i = 0; i < R.length; i++) {
    const r = R[i];
    if (!(x0 - m < r[2] && x1 + m > r[0] && y0 - m < r[3] && y1 + m > r[1])) continue;
    if (!thin) return true;
    let out = false;
    for (let k = 0; k < 4 && !out; k++) {
      const a = q[k], b = q[(k + 1) & 3], ex = b[0] - a[0], ey = b[1] - a[1], L = Math.hypot(ex, ey);
      if (L < 1e-6) continue;
      const nx = ey / L * sg, ny = -ex / L * sg;   // normale verso fuori
      // la zona è tutta fuori da questo lato? (il suo angolo più vicino al quadrilatero è oltre il margine)
      const cx = nx > 0 ? r[0] : r[2], cy = ny > 0 ? r[1] : r[3];
      if ((cx - a[0]) * nx + (cy - a[1]) * ny > m) out = true;
    }
    if (!out) return true;
  }
  return false;
}

// ---------- rilievo ----------
function layerScratch(W, H) {
  let cv = LAYER.cv;
  if (!cv) { cv = LAYER.cv = document.createElement('canvas'); cv.width = 256; cv.height = 256; LAYER.g = cv.getContext('2d', { willReadFrequently: true }); }
  if (cv.width < W || cv.height < H) { cv.width = Math.max(cv.width, W); cv.height = Math.max(cv.height, H); }
  else if (LAYER.g.reset) LAYER.g.reset(); else cv.width = cv.width;   // stato del canvas da capo e tela vuota
  return LAYER.g;
}
function layerSample(p, b, x, y) {
  const g = layerScratch(p.W, p.H);
  g.setTransform(1, 0, 0, 1, -p.box.x0, -p.box.y0);
  const t = animT, ws = waterSeen, as = animSeen, lc = LOT_CUR;
  animT = LAYER.times[p.j % LAYER.times.length]; LOT_CUR = null;
  LGATE.j = p.j; LGATE.fast = p.j > 0 && p.fast ? p.fast : null;
  try { LGATE.start(g, 1, p); drawBuildingOn0(LGATE, x, y, b); if (LGATE.lvl) p.bad = 'annidato'; }
  catch (e) { p.bad = 'errore: ' + e.message; }
  finally { try { LGATE.finish(); } catch (e) { p.bad = p.bad || 'errore'; } animT = t; waterSeen = ws; animSeen = as; LOT_CUR = lc; }
}
// dalle celle cambiate ai rettangoli delle zone vive (coordinate del mondo, numeri interi)
function layerRects(p) {
  const M = p.mark, gw = p.gw, gh = p.gh, seen = new Uint8Array(M.length), rects = [];
  for (let s0 = 0; s0 < M.length; s0++) {
    if (!M[s0] || seen[s0]) continue;
    let x0 = gw, y0 = gh, x1 = -1, y1 = -1; const st = [s0]; seen[s0] = 1;
    while (st.length) {
      const k = st.pop(), kx = k % gw, ky = (k / gw) | 0;
      if (kx < x0) x0 = kx; if (kx > x1) x1 = kx; if (ky < y0) y0 = ky; if (ky > y1) y1 = ky;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const nx = kx + dx, ny = ky + dy; if (nx < 0 || ny < 0 || nx >= gw || ny >= gh) continue;
        const nk = ny * gw + nx; if (M[nk] && !seen[nk]) { seen[nk] = 1; st.push(nk); }
      }
    }
    rects.push([p.box.x0 + x0 * 4 - 3, p.box.y0 + y0 * 4 - 3, p.box.x0 + (x1 + 1) * 4 + 3, p.box.y0 + (y1 + 1) * 4 + 3]);
  }
  // un pezzo animato piccolo (bandiera, fumo, luce) sta tutto dentro la zona: così non si taglia mai sul bordo, anche se
  // in un momento che il rilievo non ha visto arriva un po' più in là
  for (const it of p.items.values()) if (it.mobile) { p.mobile = true; for (const rec of it.recs) rec.mobile = true; }
  for (const rec of p.seq) if (rec.anim && !rec.mobile && rec.box && (rec.box[2] - rec.box[0]) * (rec.box[3] - rec.box[1]) <= 0.3 * p.W * p.H) rects.push(rec.box.slice());
  const out = layerMerge(rects, 8);
  for (const r of out) r.segs = p.seq.filter(rec => rec.anim && !rec.mobile && layerHitRec(rec, [r])).map(rec => rec.idx);   // (i pezzi che si spostano hanno la loro zona a ogni fotogramma: layerMobileRects)
  return out;
}
// unisce i rettangoli che si toccano (e, se sono più di max, i più vicini)
function layerMerge(rects, max) {
  const R = rects.map(r => r.slice());
  const join = (i, j) => { const a = R[i], b = R[j]; R[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; R.splice(j, 1); };
  for (let ch = true; ch;) {
    ch = false;
    outer: for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const a = R[i], b = R[j];
      if (a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]) { join(i, j); ch = true; break outer; }
    }
    if (!ch && max && R.length > max) {
      let bi = 0, bj = 1, bd = Infinity;
      for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
        const a = R[i], b = R[j], d = Math.max(0, Math.max(a[0], b[0]) - Math.min(a[2], b[2])) + Math.max(0, Math.max(a[1], b[1]) - Math.min(a[3], b[3]));
        if (d < bd) { bd = d; bi = i; bj = j; }
      }
      join(bi, bj); ch = true;
    }
  }
  return R;
}
function layerKindKey(b) { return [b.kind, b.rot | 0, b.variant | 0, b.look | 0, b.level | 0, b.hlevel | 0, b.animal || '', b.small ? 1 : 0, b.closed ? 1 : 0, b.fillStep | 0, b.kind === 'pitch' ? b.players | 0 : 0, FINE ? 1 : 0, bcacheAnimState(b)].join('|'); }
// il piano dell'edificio b (rilievo fatto), o null se non c'è ancora (si fa un po' per fotogramma) o non si può
function layerPlan(b, x, y, base, sig, anim) {
  const key = b.id * 2 + (FINE ? 1 : 0);
  let p = LAYER.plans.get(key);
  if (p && (p.sig !== sig || p.stale)) { if (LAYER.cur === p) LAYER.cur = null; LAYER.plans.delete(key); p = null; }
  if (p && p.ready) { p.f = CACHE_FRAME; return p.bad ? null : p; }
  if (!p) {
    if (LAYER.cur && LAYER.cur.f < CACHE_FRAME - 1) { LAYER.plans.delete(LAYER.cur.key); LAYER.cur = null; }   // quello in corso non si vede più: lascia il posto
    if (LAYER.cur || cacheOver(true)) return null;
    const box = bcacheBox(b, base), W = box.x1 - box.x0, H = box.y1 - box.y0;
    if (W * H > 400000) return null;
    p = { key, sig, box, W, H, K: anim ? LAYER.K : 1, j: 0, seq: [], recs: new Map(), items: new Map(), subs: new Map(), calls: [], rects: [], layers: new Map(), ready: false, bad: null, stale: false, f: CACHE_FRAME, gw: (W >> 2) + 1, gh: (H >> 2) + 1, cw: (W >> 3) + 1, ch: (H >> 3) + 1, mark: null };
    if (anim) {
      p.mark = new Uint8Array(p.gw * p.gh);
      p.kk = layerKindKey(b);
      const kn = LAYER.known.get(p.kk);
      if (kn && kn.n >= 1) p.fast = kn.keys;   // i segmenti animati di questo tipo si sanno già (da un rilievo completo)
    }
    if (LAYER.plans.size >= LAYER.max) for (const [k, o] of LAYER.plans) { if (o.f < CACHE_FRAME - 600) LAYER.plans.delete(k); if (LAYER.plans.size < LAYER.max * 0.8) break; }
    LAYER.plans.set(key, p); LAYER.cur = p;
  }
  p.f = CACHE_FRAME;
  const t0 = performance.now();
  while (!p.bad && p.j < p.K) {
    layerSample(p, b, x, y); p.j++;
    if (performance.now() - t0 + cacheNewMs > CACHE_MS) break;
  }
  cacheNewMs += performance.now() - t0;
  if (!p.bad && p.j < p.K) { cacheBehind = true; return null; }   // il resto ai prossimi fotogrammi
  for (const rec of p.seq) {   // la griglia di ogni segmento, ritagliata sul suo riquadro
    const cg = rec.cell; delete rec.cell;
    if (!cg || !rec.box) continue;
    let x0 = p.cw, y0 = p.ch, x1 = -1, y1 = -1;
    for (let y = 0, i = 0; y < p.ch; y++) for (let x = 0; x < p.cw; x++, i++) if (cg[i]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) continue;
    const w = x1 - x0 + 1, h = y1 - y0 + 1, d = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) d.set(cg.subarray((y0 + y) * p.cw + x0, (y0 + y) * p.cw + x0 + w), y * w);
    rec.grid = { x: p.box.x0 + x0 * 8, y: p.box.y0 + y0 * 8, w, h, d };
  }
  if (!p.bad && p.mark) {
    p.rects = layerRects(p);
    const kn = LAYER.known.get(p.kk) || LAYER.known.set(p.kk, { n: 0, keys: new Set() }).get(p.kk);
    if (!p.fast) { kn.n++; for (const rec of p.seq) if (rec.anim) kn.keys.add(rec.key); }
  }
  for (const r of p.seq) delete r.px;
  p.mark = null; p.ready = true; LAYER.cur = null; LAYER.stat.surveys++;
  if (p.bad) { LAYER.stat.bad++; return null; }
  return p;
}

// ---------- zone vive di chi cammina nel lotto e delle porte aperte (anim.js) ----------
// riquadro di un passante intorno ai suoi piedi (misurato sul disegno: senza cane -3..3 x -9..0,5; col cane -6..5,5 x -9..1,5), più un margine
const LAYER_PED = [-5, -14, 5, 3], LAYER_PED_DOG = [-8, -14, 8, 4];   // (in alto anche l'ombrello, weather.js)
function layerLotRects(lot) {
  const out = [];
  const ped = p => { const q = iso(0, 0, p.pos.mx, p.pos.my, p.pos.h), B = p.dog ? LAYER_PED_DOG : LAYER_PED; out.push([Math.floor(q[0] + B[0]), Math.floor(q[1] + B[1]), Math.ceil(q[0] + B[2]), Math.ceil(q[1] + B[3])]); };
  for (const p of lot.out) ped(p);
  for (const k in lot.inside) for (const p of lot.inside[k]) ped(p);
  const m = lot.b._doorsOpen;
  if (m) for (const k in m) {
    const d = lot.hd && lot.hd.doors[k];
    if (!d) return null;
    const t = [-d.n[1], d.n[0]], w = d.hw * (d.slide ? 2.3 : 1.2), z0 = d.zb, z1 = d.zb + ((d.z1 || 10) + 3) / STEP;
    const pts = [[d.cx - t[0] * w, d.cy - t[1] * w], [d.cx + t[0] * w, d.cy + t[1] * w]];
    if (!d.slide) { const g = doorLeafGeom(d, m[k].open), g1 = doorLeafGeom(d, 1); pts.push(g.E, g1.E, [g.E[0] - g.nrm[0] * DOOR.thick, g.E[1] - g.nrm[1] * DOOR.thick]); }
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pts) for (const z of [z0, z1]) { const s = iso(0, 0, q[0], q[1], z); if (s[0] < x0) x0 = s[0]; if (s[0] > x1) x1 = s[0]; if (s[1] < y0) y0 = s[1]; if (s[1] > y1) y1 = s[1]; }
    out.push([Math.floor(x0 - 4), Math.floor(y0 - 4), Math.ceil(x1 + 5), Math.ceil(y1 + 4)]);
  }
  return out;
}

// ---------- il disegno a strati ----------
// Chiamata da drawBuildingOn1 quando l'edificio non si può copiare e basta (è animato, o c'è qualcuno nel lotto).
// true = disegnato; false = si disegna tutto dal vivo come prima.
function drawBuildingLayered(c, x, y, b, live) {
  if (window.LAYER_OFF || window.BCACHE_OFF || !DETAIL || !b.id || game.buildings.get(b.id) !== b || c === LGATE) return false;
  const D = dimsOf(b);
  if (x !== b.ax + D.w - 1 || y !== b.ay + D.h - 1) return false;
  const T = c.getTransform(), s = T.a;
  if (s < 1 || s > 6.01 || T.b || T.c || s !== Math.round(s)) return false;
  if (b.kind === 'airport' && airportMoving(b)) return false;   // per ora dal vivo: aerei che si muovono dentro l'aeroporto,
  if (b._lot && lotLive(b)) return false;                       // auto e gente nei parcheggi,
  if (b.kind === 'busStop' || b._puff != null) return false;    // il bus nel golfo, la polvere di fine cantiere
  const lot = live ? LOT_CUR : null;
  if (live && (!lot || lot.b !== b)) return false;
  const base = game.map[b.ay][b.ax].elev, sig = bcacheSig(b) + '|' + base;
  const anim = bcacheAnimated(b, x, y, base);
  if (!anim && !live) return false;
  const p = layerPlan(b, x, y, base, sig, anim);
  if (!p) { LAYER.stat.live++; return false; }
  // zone: quelle animate con gli strati (lr) e quelle dei passanti e delle porte (fr). Una zona animata toccata da
  // un passante passa tra le seconde per quel fotogramma (lì l'ordine con chi cammina si fa pezzo per pezzo).
  let fr = lot ? layerLotRects(lot) : [];
  if (!fr) return false;
  if (p.mobile) {   // pezzi che si spostano (i ragazzi del campetto): la loro zona di adesso
    LGATE.dyn = [];
    try { LGATE.start(c, 4, p); drawBuildingOn0(LGATE, x, y, b); } finally { const failed = LGATE.failed; LGATE.finish(); if (failed) return false; }
    for (const r of LGATE.dyn) fr.push(r);
  }
  const anim0 = p.rects, keep = anim0.map(() => true);
  if (fr.length) for (let i = 0; i < anim0.length; i++) if (keep[i] && layerHit(anim0[i], fr)) keep[i] = false;
  for (let i = 0; i < anim0.length; i++) if (!keep[i]) fr.push(anim0[i]);
  let lr = [];
  if (anim0.some((r, i) => keep[i])) {
    const zk = cacheZk(s);
    let Ls = p.layers.get(zk);
    if (!Ls) {
      if (cacheOver(true)) { LAYER.stat.live++; return false; }
      const t0 = performance.now();
      try { Ls = layerBake(p, b, x, y, s); } finally { cacheNewMs += performance.now() - t0; }
      if (!Ls) { LAYER.stat.live++; return false; }
      p.layers.set(zk, Ls);
    }
    lr = anim0.map((r, i) => keep[i] ? { r, cvs: Ls[i], pos: 0 } : null).filter(Boolean);
  }
  LAYER_SPRITE = p.mobile ? p : null;   // la tela ferma di un edificio con pezzi che si spostano si fa senza di loro
  let e; try { e = bcacheEntry(b, x, y, s, base, sig, true); } finally { LAYER_SPRITE = null; }
  if (!e) { LAYER.stat.live++; return false; }
  LAYER.stat.layered++;
  const frd = fr.length > 1 ? layerDisjoint(fr) : fr;   // per ritagliare la tela: senza sovrapposizioni
  const all = lr.map(L => L.r).concat(fr);
  if (!all.length) { if (e.w) c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s); return true; }   // in questa rotazione non si muove niente
  const B = p.box;
  if (e.w) {
    c.save(); c.beginPath(); c.rect(B.x0 - 2, B.y0 - 2, p.W + 4, p.H + 4);
    for (const L of lr) c.rect(L.r[0], L.r[1], L.r[2] - L.r[0], L.r[3] - L.r[1]);
    for (const r of frd) c.rect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    c.clip('evenodd');
    c.drawImage(e.cv, e.x0, e.y0, e.w / e.s, e.h / e.s);
    c.restore();
  }
  LGATE.lr = lr; LGATE.fr = fr; LGATE.all = all;
  try { LGATE.start(c, 2, p); drawBuildingOn0(LGATE, x, y, b); }
  finally { LGATE.finish(); }
  return true;
}
// rettangoli che coprono la stessa area senza sovrapporsi (per il ritaglio "pari e dispari" della tela)
function layerDisjoint(rects) {
  let over = false;
  for (let i = 0; i < rects.length && !over; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) { over = true; break; } }
  if (!over) return rects;
  const xs = [...new Set(rects.flatMap(r => [r[0], r[2]]))].sort((a, b) => a - b), ys = [...new Set(rects.flatMap(r => [r[1], r[3]]))].sort((a, b) => a - b), out = [];
  for (let j = 0; j + 1 < ys.length; j++) {
    let run = null;
    for (let i = 0; i + 1 < xs.length; i++) {
      const cx = (xs[i] + xs[i + 1]) / 2, cy = (ys[j] + ys[j + 1]) / 2;
      let inside = false;
      for (const r of rects) if (cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3]) { inside = true; break; }
      if (inside) { if (run) run[2] = xs[i + 1]; else out.push(run = [xs[i], ys[j], xs[i + 1], ys[j + 1]]); } else run = null;
    }
  }
  return out;
}
// Gli strati fermi delle zone animate allo zoom s: per ogni zona una tela per intervallo (prima del primo pezzo
// animato, tra uno e l'altro, dopo l'ultimo), con dentro i pezzi fermi che toccano la zona, nell'ordine di sempre
function layerBake(p, b, x, y, s) {
  const out = [], lc = LOT_CUR, ws = waterSeen, as = animSeen;
  LOT_CUR = null;
  try {
    for (const r of p.rects) {
      LGATE.zone = r; LGATE.zoneList = [r]; LGATE.gap = 0; LGATE.gaps = []; LGATE.gs = s; LGATE.gw = (r[2] - r[0]) * s; LGATE.gh = (r[3] - r[1]) * s;
      const base = LAYER.g || layerScratch(8, 8);   // per le domande a cancello chiuso (getTransform...)
      base.setTransform(1, 0, 0, 1, 0, 0);
      try { LGATE.start(base, 3, p); drawBuildingOn0(LGATE, x, y, b); }
      finally { const failed = LGATE.failed; LGATE.finish(); if (failed) return null; }
      const cvs = [];
      for (let k = 0; k <= r.segs.length; k++) cvs.push(LGATE.gaps[k] ? LGATE.gaps[k].cv : null);
      out.push(cvs);
    }
  } finally { LOT_CUR = lc; waterSeen = ws; animSeen = as; LGATE.zone = LGATE.zoneList = LGATE.gaps = null; }
  LAYER.stat.bakes++;
  return out;
}
// I pezzi da disegnare davvero, nell'ordine del rilievo (lo stesso di sortParts su tutti i pezzi); chi cammina nel lotto
// e le ante delle porte (pezzi in più, da n in poi) si infilano dopo l'ultimo pezzo che sta loro dietro
function layerOrder(G, call, items, n) {
  let loose = items.length > n;
  const list = [];
  for (const it of items) {
    if (it.i >= n) continue;
    it._w = G.want(call, it.i);
    if (!it._w) continue;
    it._o = G.order(call, it.i);
    if (it._o < 0) loose = true;
    list.push(it);
  }
  // c'è chi cammina o un pezzo che si sposta: l'ordine vero, quello di sortParts su TUTTI i pezzi
  if (loose) return sortParts(items).filter(it => it.i >= n || it._w);
  return list.sort((a, b) => a._o - b._o);
}

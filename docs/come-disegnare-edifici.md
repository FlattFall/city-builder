# Come si disegna un edificio di Supplyville (e un veicolo: sezione 10)

Questa è la ricetta usata per gli edifici agroalimentari (`js/agri.js`, dicembre 2026). Seguirla dall'inizio alla fine:
così un edificio nuovo esce già bello, si legge in tutte e 4 le rotazioni e non ha pezzi che si coprono male.

## 1. Prima di scrivere codice: la pianta

1. **Coordinate locali.** L'edificio si descrive SENZA rotazione. `u` va da 0 a W (larghezza), `v` da 0 a H (profondità).
   Le misure sono in tile: un tile è largo `TW` = 32 px e lungo `TH` = 16 px. Le altezze sono in pixel: `STEP` = 8 px per
   livello di quota. La rotazione la fanno da soli `drawParts2`, `groundRect` e `sbP`.
2. **Il davanti è +v.** L'entrata sta sul lato `v = H`:
   - 2x2: entrata a `u` 0.5, sul primo tile davanti (`wide: true` = tutti e due i tile davanti);
   - 3x3 e 3x4: entrata al centro (`u` 1.5).
   Davanti all'entrata va lasciato libero un passaggio (es. `u` 0.24..0.76 fino al bordo).
3. **Tre fasce, da dietro in avanti.** Dividere la pianta così:
   - **dietro** (`v` piccolo): le cose ALTE (silos, cisterne, ciminiere, torri) e il retro (banchina di carico);
   - **in mezzo**: il corpo principale;
   - **davanti** (dalla facciata a `v = H`): le cose BASSE (piazzale, parcheggio, marciapiede, aiuole, bancali, veicoli).
   In questo modo le cose alte non coprono mai la facciata.
4. **Un'idea di "che cos'è".** Ogni edificio deve dire subito cosa fa:
   - un elemento grande che lo distingue (silo con la cupola, ciminiera, cisterne, carrello sull'insegna);
   - un colore del marchio (fascia sul corpo, insegna, tende);
   - due o tre oggetti del mestiere (balle di fieno, bidoni del latte, bancali di sacchi, carrelli della spesa).

## 2. Ordine del codice

```js
function drawCosa(c, ax, ay, base, r) {
  agSet(c, ax, ay, base, r);                 // obbligatorio: prepara sbP/agP/sbSeen per la rotazione r
  // 1) TERRENO: tutto quello che sta a terra, prima dei pezzi
  groundRect(c, ax, ay, base, [u0, v0, u1, v1], r, colore);   // piazzali, marciapiedi, aia, orto
  groundPoly / groundLine                                     // sentieri, strisce, bordi gialli
  // 2) PEZZI: un solo drawParts2 con tutto
  drawParts2(c, ax, ay, base, r, [ ...pezzi ]);
  // 3) dopo: solo le cose che devono stare sopra a tutto (staccionate davanti, vedi §5)
}
```

- Per un 1x1 si avvolge tutto in `withRotSize(1, () => { ... })`; per i 3x3 `withRotSize(3, ...)`; per i rettangolari `withRotRect(W, H, ...)`.
- `base` è la quota del terreno: le altezze dei pezzi sono in pixel sopra `base`.

## 3. I pezzi (`drawParts2`)

Ogni pezzo è un oggetto:

| campo | cosa fa |
|---|---|
| `box: [u0, v0, u1, v1]` | impronta a terra (non girata) |
| `h`, `z` | altezza e quota di partenza in pixel |
| `col: { l, r, t }` | faccia sinistra (alla luce), destra (in ombra), tetto. `hflat(l, r, t)` = senza mattoni né doghe |
| `cyl: true` | cilindro (silos, cisterne, ciminiere); `col.band` = fasce colorate |
| `roof: { rh, back, roof, gable, cross }` | tetto a due falde; `chimney: { box, over, col }` = camino vero sul tetto |
| `doors: [...]` | porte, finestre, fasce e insegne sulle facce `+v`, `-v`, `+u`, `-u` (`{ face, a, b, z0, z1, color }`) |
| `after(bx, top)` | disegno in più dopo il pezzo: righe, tetti piani, lucernari, icone. **Usare le coordinate NON girate con `sbP`/`agP`**, non `bx` (che è già girato) |
| `draw(bx, z0)` | pezzo disegnato tutto a mano (veicoli, animali, staccionate) ma ordinato come gli altri |
| `group: [...]` | pezzi che si toccano o stanno uno sopra l'altro: si ordinano insieme, dentro dal basso verso l'alto |

### Regole d'ordine (importantissime)

1. **Due pezzi non devono sovrapporsi a terra**, a meno che stiano nello stesso `group`. Se si sovrappongono, il più
   piccolo viene disegnato prima e il grande lo copre.
2. **Le cose sul tetto** (condizionatori, sfiati, insegne in cima, ciminiera dentro il corpo) vanno nel `group` del corpo.
3. **Insegne e vetrine sulla facciata** vanno appena FUORI dal riquadro del corpo: `box: [a, FV, b, FV + 0.05]`.
4. **Le staccionate** sono un pezzo per lato, sottile e con `draw()`. Oppure si fanno a linee: i lati dietro prima di
   `drawParts2` e quelli davanti dopo (si decide con `rotUV`, come in `drawLivestock`).
5. **Gli alberi** si fanno con `partTree(c, ax, ay, base, u, v, seme)`, mai `drawTree`. Vanno solo ai bordi, mai in mezzo:
   girando, un albero in mezzo copre tutto.
6. **I veicoli** si fanno con `agVehicle(kind, u, v, lungoV, colore)` (veri `drawVehicle`), parcheggiati dritti.

## 4. Tutte le facce, tutte le rotazioni

- Ogni faccia (`+v`, `-v`, `+u`, `-u`) deve avere qualcosa: finestre, una porta, un portone, una fascia, un cartellone.
  Girando l'edificio si vedono tutte, e una faccia vuota sembra un errore.
- `drawDoor` disegna solo le facce che guardano lo schermo. Nei disegni a mano si controlla con `sbSeen('+u')`.
- Gli oggetti davanti non devono coprire le cose importanti in NESSUNA rotazione. Si controlla così: con la rotazione `r`,
  un oggetto sta davanti a un altro se la somma `u + v` girata (`rotUV`) è più grande. Due oggetti che hanno quasi la
  stessa x sullo schermo (`u - v` girato) e sono vicini si coprono.
  Esempio dal magazzino: il muletto davanti al camion in una rotazione "non si capiva cos'era". Muletto e bancali sono
  stati spostati accanto agli uffici, lontani dal camion.

## 5. Gli aiuti di `agri.js`

| aiuto | a cosa serve |
|---|---|
| `agWins(face, [a...], z0, z1, w, colore)` | fila di finestre (anche persiane: larghezza 0.02 e colore verde) |
| `agRibs(B, z0, z1, passo, colore)` | lamiera ondulata o tavole di legno sulle facce visibili |
| `agRollerLines(face, B, a, b, z0, z1)` | doghe di un portone |
| `agFlatRoof(B, top)`, `agSkylight(...)` | tetto piano con il parapetto chiaro, lucernari |
| `agSign(face, B, a, b, z0, z1, sfondo, [merci])` + `agSignPaint(B, this.doors)` nell'`after` | insegna con le icone vere delle merci (`drawGoodIcon`) |
| `agShopWindow(a, b, FV)` | vetrina con gli scaffali e la merce dentro |
| `agDome`, `agCone`, `agTankLines` | cupola, tetto a cono, fasce e scaletta dei silos |
| `agSmoke(x, y, seme, chiaro)` | fumo animato (mette `animSeen`) |
| `agPallet`, `agForklift`, `agLamp`, `agPlanter`, `agCan`, `agBale` | oggetti del piazzale |
| `agAnimal(tipo, u, v, lungoV, indietro)` | animale disegnato a mano (vedi §6) |

E da `shops.js`: `sbAwning` (tenda a righe), `sbShopFront` (facciata di bottega), `sbOutside` (cose sul marciapiede),
`sbOnFace` (disegnare un simbolo appoggiato a una faccia), `SB_EMBLEM`.

## 6. Cose piccole e animali: a mano, non a scatole

- I `box` hanno il contorno e gli spigoli chiari. Su cose piccolissime (animali, carrelli, persone) diventano "scatole strane".
- Gli animali (`agAnimal`) si disegnano così:
  1. ombra;
  2. zampe del lato lontano;
  3. testa o coda (quella che sta dietro);
  4. zampe del lato vicino;
  5. corpo: involucro tra tre ellissi, sfumato dal chiaro (sopra) allo scuro (sotto), con il dorso più chiaro e un riflesso;
  6. macchie, lana, ali;
  7. testa o coda (quella che sta davanti).
- La testa ha muso, orecchie, occhi sul lato verso lo schermo, corna e cresta.
- Proporzioni: il corpo è basso e lungo (una mucca è lunga 0.32 tile e alta circa 4.5 px, zampe comprese). Se è troppo
  alto sembra un barile.
- Le misure fisse in pixel (orecchie, becco, occhi) si moltiplicano per `A.k`, così una gallina non ha la cresta di una mucca.
- Controllo da vicino: `node tools/dev/animal-sheet.js` (ogni animale nelle 4 direzioni).

## 7. Misure di riferimento

- Auto: 0.16 x 0.28 tile, 8 px. Furgone: 11 px.
- Un piano: 5-6 px. Porta: 7-10 px. Portone di carico: 9-11 px.
- Fascia del marchio: 3-4 px sotto il bordo del tetto.
- Corpo basso di un capannone: 14-20 px; supermercato 24 px; silos 26-32 px; ciminiera 30-44 px.
- Dopo aver disegnato, alzare `height` in `BUILDINGS` (config.js) fino alla cima del pezzo più alto: serve per la scelta col mouse.

## 8. Velocità

- Righe, texture, riflessi e icone solo con `DETAIL` (zoom >= 1); i dettagli finissimi solo con `FINE`.
- Un edificio fermo finisce nella memoria (`drawBuildingCached`). Se il disegno dipende da qualcosa che cambia
  (merce, lavoratori, livello), aggiungerlo a `bcacheSig`.
- Se c'è un'animazione (`animT`), mettere `animSeen = true`: l'edificio non va in memoria e si ridisegna. Usarle con
  misura: una o due per edificio (ventole, mulino, fumo).

## 9. Controlli prima di consegnare

1. `NODE_PATH=/opt/npm-tools/node_modules node tools/dev/agri-sheet.js foto.png <chiavi> 5`: le 4 rotazioni da vicino.
   Guardare cosa sta davanti e dietro su tutti i lati.
2. `node tools/dev/bld-shot.js <strumento> <nome> 4`: nel gioco vero, con le strade intorno.
3. L'icona della barra (`ICONS`, `bigIcon`): la cima non deve essere tagliata troppo.
4. `node tools/smoke-test.js`: tutti OK, nessun errore in console.
5. Per un edificio nuovo o rifatto da zero: prima UNA immagine di prova (vecchio e nuovo, o nuovo nelle 4 rotazioni) e
   aspettare il sì dell'utente.

## 10. Veicoli (auto, furgoni, camion, mezzi dentro gli edifici)

Tutti i veicoli di strada sono in `js/vehicles.js` e si disegnano a mano con lo stesso metodo (approvato dall'utente il
07/12 dopo tre prove della berlina). Un veicolo nuovo si fa così:

1. **Il sistema del veicolo.** `const K = vehKit(c, mx, my, h, d)`: `a` = lungo la marcia (+a = muso), `w` = di lato,
   `z` = altezza in pixel. `K.LP(a, w, z)` = punto sullo schermo. `K.front` = il muso guarda lo schermo (d 1 o 2),
   `K.nearSide` = segno del fianco che si vede, `K.lit(n)` = faccia alla luce. Per un mezzo dentro un edificio
   (trattore della fattoria) si passa la posizione girata: `p = rotUV(u, v, SB_R)`, `n = rotVec(1, 0, SB_R)`,
   `d = DIRS.findIndex(q => q.dx === n[0] && q.dy === n[1])`, `vehKit(R_C, SB_X + p[0], SB_Y + p[1], SB_B, d)`
   (vedi `agTractor` in agri.js).
2. **Solo le facce che si vedono.** `K.part(a0, a1, t0, t1, wb, wt, z0, z1, lati, sopra)` = tronco di prisma: sotto
   da a0 ad a1 largo wb, sopra da t0 a t1 largo wt (così parabrezza e lunotto sono inclinati). Disegna testata verso lo
   schermo, fianco vicino e sopra. `K.sq` = riquadro dipinto sul fianco, `K.eq` = sulla testata, `K.E`/`K.EB` = punti
   sulla testata e sulla faccia del paraurti. Niente `box` con il bordo chiaro: fanno sembrare i veicoli giocattoli.
3. **Ordine** (dal più lontano):
   ombra (`K.shadow`) → ruote lontane (solo gomma) → paraurti lontano → sottoscocca → scocca → passaruota scuri sul
   fianco vicino (`K.arches`) → ruote vicine (`K.wheels(..., true)`: gomma, cerchione a 5 raggi, mozzo) → pezzi alti
   in ordine lungo la marcia (se `front` dal fondo al muso, altrimenti al contrario) → dettagli del fianco → paraurti
   vicino → dettagli della testata → abitacolo di vetro → roba sul tetto.
   Quando i pezzi partono da terra (furgoni, camion) passaruota e ruote vicine si disegnano DOPO i pezzi.
4. **Le cose sul tetto vanno con il pezzo che le porta.** La barra delle luci (`drawLightBar`) si disegna dentro il passo
   della cabina: guardando da dietro il cassone la copre (l'utente l'ha notato su ambulanza e camion della spazzatura).
   Quello che sta sopra a tutto (la scala dei pompieri) va per ultimo.
5. **Si deve capire il verso da ogni lato.** Luci sugli spigoli: bianche davanti, rosse dietro, anche sul fianco;
   paraurti che sporgono poco (`BP` 0.01) e larghi come la scocca, davanti e dietro (sporgenti di più sembravano
   staccati, "tagliati"); targa sul paraurti davanti e sulla coda dietro; muso e coda con forme diverse.
6. **Misure.** Auto: L 0.165-0.22, W 0.09-0.105 (mezze, in tile), ruote WR ~1 px con WA ~0.036 tile (1 px ≈ 0.036 tile
   lungo la marcia). Furgone L 0.24, camion 0.27, bus 0.37. Se un veicolo diventa più lungo, controllare `halfLen`.
7. **Dettagli** (porte, maniglie, griglie, riflessi, lampadine) solo con `DETAIL`. Le animazioni (luci che lampeggiano:
   `lightPhase`) mettono `animSeen = true`.
8. **Controllo:** `NODE_PATH=/opt/npm-tools/node_modules node tools/dev/car-sheet.js foto.png [scala]` = tutti i veicoli
   nelle 4 direzioni (aggiungere lì la riga del veicolo nuovo); guardare anche la grandezza vera (scala 4-5). Per un
   veicolo nuovo o rifatto: prima UNA immagine di prova e aspettare il sì dell'utente.

## 11. Animazioni: cosa si ridisegna a ogni fotogramma (edifici a strati, js/layers.js)

Un edificio con qualcosa che si muove NON si ridisegna più tutto a ogni fotogramma: la parte ferma è una tela in
memoria e dal vivo si eseguono solo i SEGMENTI animati (trovati da soli confrontando il disegno a tempi diversi).
Perché funzioni bene con un edificio nuovo:

- Un segmento è: ogni pezzo di `drawParts2` (i pezzi di un `group` uno per uno), il suo `after`, e il codice diretto
  prima / tra / dopo le chiamate a `drawParts2`. Metti la cosa animata (bandiera, fumo, luce, fontana) in un pezzo
  suo o nell'`after` di un pezzo piccolo, non dentro un pezzo `draw` enorme né in mezzo al codice diretto del suolo.
- Se una cosa animata sta per forza nel codice diretto (lo stagno, le anatre), chiama `layerCut(c)` prima e dopo:
  taglia il segmento, così prato e vialetti intorno non si rieseguono.
- All'inizio di ogni segmento il canvas deve essere "a posto": niente `save()` lasciati aperti e niente trasformazioni
  (translate/scale/rotate) a cavallo di due pezzi. Dentro un pezzo fai quello che vuoi, basta richiudere.
- L'animazione deve dipendere solo da `animT` (e mettere `animSeen = true`). Se dipende da uno stato dell'edificio
  (lavora o no, pieno o vuoto), quello stato va nella firma `bcacheSig` (render.js).
- Un pezzo il cui riquadro a terra si sposta nel tempo (i ragazzi del campetto) funziona, ma costa di più: meglio
  pezzi fermi che si animano sul posto.
- Controllo: `NODE_PATH=/opt/npm-tools/node_modules ONLY=<tipo> FAST=1 node tools/dev/layer-check.js` deve dire `ok`
  nelle 4 rotazioni, con poche operazioni "a strati" (se restano centinaia: c'è un segmento animato troppo grande).


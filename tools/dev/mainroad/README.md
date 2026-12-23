# Strada principale: misure e confronti

Strumenti usati per il "tracciato armonioso" (0.59.0, vedi CLAUDE.md). Tutti con `NODE_PATH=/opt/npm-tools/node_modules`.

- `survey.js` (+ `metrics.js`, che gira dentro la pagina): 100 mappe (40 da 128, 40 da 256, 20 da 512), per ognuna le misure
  del terreno lungo la principale (rampe, dossi, curve, zig-zag, gradini accanto alla strada, sabbia nuova, tile sotto i
  ponti...), la mappa dall'alto con i tile cambiati (rosso = alzato, blu = abbassato, giallo = sabbia nuova) e, con
  `SHOTS=1`, la foto del punto peggiore (`ZI` = zoom). `ROOT=cartella` per un'altra copia del gioco, `OUT=cartella`.
  `python3 sheet.py cartella foglio.png top 0 20 5` monta le mappe dall'alto.
- `one.js`: una mappa (`SEED`, `SIZE`): profilo naturale e della strada come righe di cifre, mappa dall'alto grande, foto
  lungo il percorso (`KS=0.25,0.5` o `AT="x,y;x,y"`).
- `compare.js` + `pair.py`: le stesse mappe prima e dopo (`PRIMA=` un'altra copia: `git worktree add /tmp/mainroad/base <commit>`).
- Le prove vere sono `../mainroad-grade-test.js` e `../mainroad-test.js`.

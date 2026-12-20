# Tempo di caricamento (20/12, prima versione ufficiale)

Come la pagina pubblicata: server HTTP/2 con gzip (`server.js`), rete e CPU lente come un telefono (`measure.js`).

```
cd tools/dev/load
openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem -out cert.pem -days 2 -subj "/CN=localhost"
mkdir -p /tmp/A && cp -r ../../../{index.html,style.css,js,manifest.json,icons,assets} /tmp/A/
# copia compressa come sul sito (stesso comando del workflow pages.yml)
cp -r /tmp/A /tmp/B && for f in /tmp/B/js/*.js; do npx esbuild "$f" --minify --log-level=error --outfile="$f.min" && mv "$f.min" "$f"; done
node server.js /tmp/A 8441 & node server.js /tmp/B 8442 &
NODE_PATH=/opt/npm-tools/node_modules node measure.js https://localhost:8441/ 60 9000 4 2    # 4G, CPU x4 (telefono)
NODE_PATH=/opt/npm-tools/node_modules node measure.js https://localhost:8441/ 150 1600 4 2   # 4G lento
NODE_PATH=/opt/npm-tools/node_modules node initprof.js https://localhost:8441/ 1              # ms di ogni passo dell'avvio (app.js)
```

Risultati del 20/12 con la macchina ferma (4G, CPU x4): 0.51.1 6,4-7,3 s, 0.52.0 compresso 3,5-4,4 s; 4G lento: 11,2-11,6 s -> 7,2-8,7 s.
Misurare con la macchina ferma: con altre prove che girano insieme i tempi raddoppiano.
NON unire tutti i file in uno solo: le funzioni dichiarate più avanti esisterebbero già prima e il gioco si rompe
("Cannot access 'settings' before initialization").

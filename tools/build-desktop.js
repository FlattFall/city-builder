// Prepara la cartella desktop-app/ con quello che va nel programma per Windows (electron-builder la legge come
// "directories.app"): il gioco con il codice compresso come sul sito (ogni file da solo: NON unirli), main.js,
// preload.js, l'icona e un package.json piccolo. Uso: node tools/build-desktop.js  (lo fa da solo "npm run dist")
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'desktop-app');
const esbuild = require('esbuild');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'js'), { recursive: true });
fs.mkdirSync(path.join(out, 'build'));
const min = (txt, loader) => esbuild.transformSync(txt, { minify: true, loader, charset: 'utf8' }).code;
for (const f of fs.readdirSync(path.join(root, 'js'))) if (f.endsWith('.js')) fs.writeFileSync(path.join(out, 'js', f), min(fs.readFileSync(path.join(root, 'js', f), 'utf8'), 'js'));
fs.writeFileSync(path.join(out, 'style.css'), min(fs.readFileSync(path.join(root, 'style.css'), 'utf8'), 'css'));
for (const f of ['index.html', 'manifest.json', 'main.js', 'preload.js', 'LICENSE', 'build/icon.png']) fs.copyFileSync(path.join(root, f), path.join(out, f));
fs.cpSync(path.join(root, 'icons'), path.join(out, 'icons'), { recursive: true });
const p = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
fs.writeFileSync(path.join(out, 'package.json'), JSON.stringify({ name: p.name, productName: 'Supplyville', version: p.version, description: p.description, author: p.author, main: 'main.js' }, null, 2));
// niente file dimenticati: tutto quello che index.html chiede deve esserci
const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
for (const m of html.matchAll(/(?:src|href)="([^"#:?]+)"/g)) if (!fs.existsSync(path.join(out, m[1]))) { console.error('Manca ' + m[1]); process.exit(1); }
const du = d => fs.readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? du(path.join(d, e.name)) : fs.statSync(path.join(d, e.name)).size), 0);
console.log('desktop-app pronta: ' + Math.round(du(out) / 1024) + ' KB, versione ' + p.version);

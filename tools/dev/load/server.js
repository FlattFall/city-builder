// server HTTP/2 con gzip (come GitHub Pages): node server.js <cartella> <porta>
const http2 = require('http2'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const root = path.resolve(process.argv[2]), port = +process.argv[3];
const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.wav': 'audio/wav', '.svg': 'image/svg+xml' };
const cache = new Map();
const srv = http2.createSecureServer({ key: fs.readFileSync(__dirname + '/key.pem'), cert: fs.readFileSync(__dirname + '/cert.pem'), allowHTTP1: true });
srv.on('stream', (stream, h) => {
  let p = decodeURIComponent(h[':path'].split('?')[0]); if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { stream.respond({ ':status': 404 }); return stream.end(); }
  const ext = path.extname(f), t = types[ext] || 'application/octet-stream';
  const gz = /text|javascript|json|svg/.test(t);
  if (!cache.has(f)) { const b = fs.readFileSync(f); cache.set(f, gz ? zlib.gzipSync(b, { level: 6 }) : b); }
  const hd = { ':status': 200, 'content-type': t, 'cache-control': 'no-store' }; if (gz) hd['content-encoding'] = 'gzip';
  stream.respond(hd); stream.end(cache.get(f));
});
srv.listen(port, () => console.log('ok', port));

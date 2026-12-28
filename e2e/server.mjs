/** Serves the exported web preview. SQLite in the browser needs these two headers. */
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

const root = path.resolve('dist-web');
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.wasm': 'application/wasm', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon',
};

http.createServer((request, response) => {
  const wanted = path.join(root, decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname));
  const exists = wanted.startsWith(root + path.sep) && fs.statSync(wanted, { throwIfNoEntry: false })?.isFile();
  const file = exists ? wanted : path.join(root, 'index.html');
  response.writeHead(200, {
    'Content-Type': types[path.extname(file)] ?? 'application/octet-stream',
    'Cross-Origin-Embedder-Policy': 'credentialless',
    'Cross-Origin-Opener-Policy': 'same-origin',
  });
  fs.createReadStream(file).pipe(response);
}).listen(4173, '127.0.0.1');

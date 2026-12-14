import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { GET } from '../api/leaderboard.js';
import { fileURLToPath } from 'node:url';
import { extname, resolve, sep } from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.woff2': 'font/woff2' };
const port = Number(process.env.PORT || 4173);

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://' + (request.headers.host || 'localhost'));
    if (url.pathname === '/api/leaderboard') {
      const body = ['GET', 'HEAD'].includes(request.method) ? null : Readable.toWeb(request);
      const result = await GET(new Request(url, {
        method: request.method, headers: request.headers, body, duplex: 'half',
      }));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      if (result.body) Readable.fromWeb(result.body).pipe(response);
      else response.end();
      return;
    }
    const name = decodeURIComponent(url.pathname);
    if (name !== '/' && name !== '/index.html' && !name.startsWith('/assets/') && !name.startsWith('/src/')) {
      response.writeHead(404).end('Not found');
      return;
    }
    const file = resolve(root, '.' + (name === '/' ? '/index.html' : name));
    const type = types[extname(file)];
    if (!file.startsWith(root + sep) || !type || !(await stat(file)).isFile()) {
      response.writeHead(404).end('Not found');
      return;
    }
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    if (request.method === 'HEAD') response.end();
    else createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404).end('Not found');
  }
}).listen(port, process.env.HOST || 'localhost', () => console.log(`Alien Hillride → http://localhost:${port}`));

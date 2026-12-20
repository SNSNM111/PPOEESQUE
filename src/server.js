import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig, missingSettings } from './config.js';
import { openDb } from './db.js';
import { createServices } from './setup.js';
import { createHandler } from './app.js';

// Runs the app on Node: the API from app.js, plus the widget's files from public/.
// On Cloudflare, worker.js does the same job.

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', 'public');
const TYPES = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.html': 'text/html; charset=utf-8', '.ttf': 'font/ttf', '.ico': 'image/x-icon', '.json': 'application/json' };

export { mix, cleanDeal } from './app.js';

/** The handler with a Node listen(), as Express had. */
export function createApp(options) {
  const app = createHandler(options);
  return { fetch: app.fetch, scheduled: app.scheduled, listen: (port, cb) => listen(app, port, cb) };
}

// Like Cloudflare's static assets: /app/about serves app/about.html, /app/ serves app/index.html.
async function staticFile(pathname) {
  try { pathname = decodeURIComponent(pathname); } catch { return null; }
  if (!/^\/[\w.@+()/-]*$/.test(pathname) || pathname.includes('..') || pathname.includes('//')) return null;
  const tries = pathname.endsWith('/') ? [pathname + 'index.html'] : [pathname, pathname + '.html', pathname + '/index.html'];
  for (const p of tries) {
    const file = path.join(publicDir, p);
    if (!file.startsWith(publicDir + path.sep)) continue;
    try {
      const data = await fs.readFile(file);
      return new Response(data, { headers: { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=3600' } });
    } catch { /* try the next */ }
  }
  return null;
}

function listen(app, port, cb) {
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      let out = req.method === 'GET' || req.method === 'HEAD' ? await staticFile(url.pathname) : null;
      if (!out) {
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
        const request = new Request(url, { method: req.method, headers: req.headers, body: hasBody ? Readable.toWeb(req) : undefined, duplex: 'half' });
        out = await app.fetch(request, { waitUntil: p => Promise.resolve(p).catch(() => {}) });
      }
      res.writeHead(out.status, Object.fromEntries(out.headers));
      res.end(req.method === 'HEAD' ? undefined : Buffer.from(await out.arrayBuffer()));
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end('{"error":"server"}');
    }
  });
  return server.listen(port, cb);
}

async function main() {
  const config = loadConfig();
  const missing = missingSettings(config);
  if (missing.length) console.warn(`[setup] Missing settings: ${missing.join(', ')}. Searches won't work until they are set.`);
  const db = openDb(config.dbPath);
  const services = createServices({ config, db, fixture: path.join(here, '..', 'test', 'fixtures', 'products.json') });
  const app = createApp({ config, db, ...services });
  app.listen(config.port, () => console.log(`Find the look is running on port ${config.port}${config.mock ? ' (mock mode)' : ''}`));
  // As the Worker's hourly schedule: a round of price-alert checks.
  setInterval(() => app.scheduled(), 3_600_000).unref();
  services.catalog.refresh();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

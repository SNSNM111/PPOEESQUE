import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig, missingSettings } from './config.js';
import { verifyToken, makeToken } from './token.js';
import { openDb } from './db.js';
import { createVision } from './vision.js';
import { createEbay } from './ebay.js';
import { createCatalog } from './catalog.js';
import { createMockVision, createMockEbay, mockListingSvg } from './mock.js';
import { cleanAttrs, matchOwn } from './match.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.join(here, '..', 'public');

const JPEG_B64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const MAX_IMAGE_CHARS = 7_000_000; // about 5 MB of JPEG

export function createApp({ config, db, vision, ebay, catalog, now = () => new Date() }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Only the shop's own pages may call the API from a browser.
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && config.allowedOrigins.includes(origin)) {
      res.set({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' });
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', express.json({ limit: '8mb' }));
  app.use(express.static(publicDir, { maxAge: '1h' }));

  app.get('/health', (req, res) => res.json({ ok: true, mock: config.mock, shopProducts: catalog.size(), missingSettings: missingSettings(config) }));

  const month = () => { const d = now(); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  const who = req => verifyToken(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''), config.tokenSecret, config.tokenTtl, now().getTime() / 1000);
  function plan(user) {
    const used = user.customerId ? db.usage(user.customerId, month()) : 0;
    const limit = user.member ? config.memberSearches : config.freeSearches;
    return { loggedIn: !!user.customerId, member: user.member, used, limit, left: Math.max(0, limit - used) };
  }
  // Every route below needs a signed-in shop customer.
  function customer(req, res) {
    const user = who(req);
    if (!user) { res.status(401).json({ error: 'session' }); return null; }
    if (!user.customerId) { res.status(401).json({ error: 'login' }); return null; }
    return user;
  }
  const badImage = b => typeof b?.image !== 'string' || b.image.length > MAX_IMAGE_CHARS || !JPEG_B64.test(b.image);

  app.post('/api/session', (req, res) => {
    const user = who(req);
    if (!user) return res.status(401).json({ error: 'session' });
    res.json({ ...plan(user), saved: user.customerId ? db.saved(user.customerId) : [], affiliate: !!ebay.affiliate });
  });

  app.post('/api/detect', async (req, res) => {
    const user = customer(req, res); if (!user) return;
    const p = plan(user);
    if (p.left <= 0) return res.status(402).json({ error: user.member ? 'member_limit' : 'free_limit', ...p });
    const width = Math.round(Number(req.body?.width)), height = Math.round(Number(req.body?.height));
    if (badImage(req.body) || !(width >= 32 && width <= 2600 && height >= 32 && height <= 2600)) return res.status(400).json({ error: 'image' });
    try {
      const out = await vision.detect(req.body.image, width, height);
      if (out.items.length) db.addUsage(user.customerId, month());
      res.json({ items: out.items, note: out.note, ...plan(user) });
    } catch (err) {
      console.error(`[detect] ${err.code || 'error'}: ${err.message}`);
      res.status(err.code === 'busy' ? 503 : 502).json({ error: err.code === 'refused' ? 'refused' : err.code === 'busy' ? 'busy' : 'vision' });
    }
  });

  // Per-customer cap on item searches, and a short cache so repeat clicks don't call eBay again.
  const recent = new Map();
  const cache = new Map();
  function allowSearch(id) {
    const cutoff = Date.now() - 3_600_000;
    const times = (recent.get(id) || []).filter(t => t > cutoff);
    if (times.length >= config.searchesPerHour) { recent.set(id, times); return false; }
    times.push(Date.now()); recent.set(id, times);
    return true;
  }
  async function listings(image, maxPrice) {
    const key = crypto.createHash('sha1').update(image).digest('hex') + ':' + (maxPrice || 0);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 30 * 60_000) return hit.data;
    const data = await ebay.searchByImage(image, { maxPrice });
    cache.set(key, { at: Date.now(), data });
    if (cache.size > 300) cache.delete(cache.keys().next().value);
    return data;
  }

  app.post('/api/search', async (req, res) => {
    const user = customer(req, res); if (!user) return;
    if (badImage(req.body)) return res.status(400).json({ error: 'image' });
    const item = cleanAttrs(req.body.item);
    if (!item.category) return res.status(400).json({ error: 'item' });
    if (!allowSearch(user.customerId)) return res.status(429).json({ error: 'slow_down' });
    const maxPrice = Math.max(0, Number(req.body.maxPrice) || 0);
    const [own, deals] = await Promise.all([
      catalog.list().then(ps => matchOwn(item, ps)).catch(err => { console.error(`[search] shop products: ${err.message}`); return []; }),
      listings(req.body.image, maxPrice).catch(err => { console.error(`[search] eBay: ${err.message} ${err.detail || ''}`); return null; })
    ]);
    const show = user.member ? config.memberDeals : config.freeDeals;
    const all = deals || [];
    res.json({ own, deals: all.slice(0, show), more: Math.max(0, Math.min(all.length, config.memberDeals) - show), dealsError: deals === null, member: user.member });
  });

  app.post('/api/saved', (req, res) => {
    const user = customer(req, res); if (!user) return;
    const { action, deal, id } = req.body || {};
    if (action === 'add') {
      const d = cleanDeal(deal);
      if (!d) return res.status(400).json({ error: 'deal' });
      if (db.savedCount(user.customerId) >= 200) return res.status(400).json({ error: 'too_many' });
      db.save(user.customerId, d);
    } else if (action === 'remove' && typeof id === 'string') {
      db.unsave(user.customerId, id.slice(0, 120));
    } else return res.status(400).json({ error: 'action' });
    res.json({ saved: db.saved(user.customerId) });
  });

  if (config.mock) app.get('/mock/listing-:n.svg', (req, res) => res.type('image/svg+xml').send(mockListingSvg(Number(req.params.n) || 0)));

  // A test page that behaves like the shop page, for trying the widget locally.
  if (config.devPage) {
    app.get('/dev', (req, res) => {
      const token = makeToken(req.query.anon === '1' ? 0 : 1001, req.query.member === '1', config.tokenSecret, Math.floor(now().getTime() / 1000));
      res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Find the look (dev)</title>
<link rel="stylesheet" href="/widget.css"><style>body{margin:0;font-family:Geist,system-ui,sans-serif;color:#202020}header{padding:18px 5vw;border-bottom:1px solid #e6e6e6;font:700 20px Chivo,sans-serif;letter-spacing:.25em}main{padding:24px 5vw}h1{font:700 34px Chivo,sans-serif;letter-spacing:.06em;text-transform:uppercase;margin:0 0 6px}</style></head>
<body><header>PPOEESQUE</header><main><h1>Find the look</h1><p>Local test page. Customer ${req.query.anon === '1' ? 'not signed in' : req.query.member === '1' ? '1001, member' : '1001, free plan'}.</p>
<div id="ppq-finder" data-api="" data-token="${token}" data-login="#login" data-membership="#membership" data-currency="EUR"></div></main>
<script src="/widget.js" defer></script></body></html>`);
    });
  }

  return app;
}

/** Keeps only known fields of a deal the shopper saves. */
export function cleanDeal(d) {
  if (!d || typeof d !== 'object') return null;
  const https = u => (typeof u === 'string' && u.startsWith('https://') && u.length < 2000 ? u : null);
  const price = Number(d.price);
  if (typeof d.id !== 'string' || !d.id || d.id.length > 120 || !Number.isFinite(price) || !https(d.url)) return null;
  const was = Number(d.was);
  return {
    id: d.id, source: String(d.source || '').slice(0, 40), title: String(d.title || '').slice(0, 160), price,
    currency: String(d.currency || '').slice(0, 3), was: Number.isFinite(was) && was > price ? was : null,
    off: Math.max(0, Math.min(99, Math.round(Number(d.off) || 0))), condition: String(d.condition || '').slice(0, 60),
    image: https(d.image), url: https(d.url)
  };
}

async function main() {
  const config = loadConfig();
  const missing = missingSettings(config);
  if (missing.length) console.warn(`[setup] Missing settings: ${missing.join(', ')}. Searches won't work until they are set.`);
  const db = openDb(config.dbPath);
  const vision = config.mock ? createMockVision() : createVision({ model: config.claudeModel });
  const ebay = config.mock ? createMockEbay('') : createEbay(config.ebay);
  const catalog = createCatalog({
    shopDomain: config.shopDomain, currency: config.shopCurrency, refreshMinutes: config.catalogRefreshMinutes,
    fixture: config.catalogFixture || (config.mock ? path.join(here, '..', 'test', 'fixtures', 'products.json') : ''),
    db, describeProducts: vision.describeProducts
  });
  const app = createApp({ config, db, vision, ebay, catalog });
  app.listen(config.port, () => console.log(`Find the look is running on port ${config.port}${config.mock ? ' (mock mode)' : ''}`));
  catalog.refresh();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();

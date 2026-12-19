import crypto from 'node:crypto';
import { cleanAttrs, matchOwn, score } from './match.js';
import { checkRatingsKey } from './token.js';

// PPOEESQUE for shops (the pilot). Another shop puts the finder on its own website: its visitors
// upload a photo and see the closest pieces that shop sells. A shop that agrees also has its pieces
// shown in PPOEESQUE's own results.
//
//   1. A shop asks to join (POST /api/shops/apply, from the For shops page). It is a Shopify shop:
//      its public /meta.json says so, and gives its currency and its myshopify.com address.
//   2. The owner approves it on the private shops page (/shops/admin?key=, the ratings key).
//   3. Its products are read (shopstore.js) and tagged by Claude, 60 at a time, while the owner's
//      page or the shop's dashboard is open, and a few at a time behind visitors' searches.
//   4. The shop pastes one line into its site. public/embed.js calls /api/embed/find, which reads
//      the photo and matches it against that shop's pieces only.
//
// What it may cost is capped three ways: photo searches per shop per month, per visitor per day
// (by a hash of their address, never the address itself), and Claude's monthly budget over all.

const JPEG_B64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const MAX_IMAGE_CHARS = 7_000_000;
const MAX_BODY = 8 * 1024 * 1024;
const UA = 'Mozilla/5.0 (compatible; PPOEESQUE-FindTheLook/1.0)';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const json = (status, data, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });

/** A shop's web address as typed ("https://www.Atelier.com/collections") to its bare host ("atelier.com"), or ''. */
export function cleanDomain(input) {
  let s = String(input || '').trim().toLowerCase();
  if (!s || s.length > 200) return '';
  try { s = new URL(/^[a-z][a-z0-9+.-]*:\/\//.test(s) ? s : 'https://' + s).hostname; } catch { return ''; }
  s = s.replace(/^www\./, '').replace(/\.$/, '');
  if (s.length > 100 || !/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(s)) return '';
  if (/(^|\.)(localhost|local|internal|lan|home|corp)$/.test(s)) return '';
  return s;
}

export function createShops({ config, db, vision, requests = null, listings = null, now = () => new Date(), fetchImpl = fetch }) {
  const opt = { enabled: true, monthly: 100, visitorDaily: 5, maxProducts: 500, refreshHours: 24, ...(config.shops || {}) };
  const site = `https://${config.shopDomain || 'ppoeesque.com'}`;
  const month = () => now().toISOString().slice(0, 7);
  const day = () => now().toISOString().slice(0, 10);
  const limitOf = shop => (shop.monthly > 0 ? shop.monthly : opt.monthly);
  // Pieces read and tagged. Before the first read, the number of products is only what the shop says it has.
  const readyOf = shop => (shop.synced ? Math.max(0, shop.products - shop.untagged) : 0);
  const dashboardLink = shop => `${site}/?view=shops#shop=${shop.id}.${shop.secret}`;
  const sameKey = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y); };
  // Who is asking, as a short hash: enough to count a visitor's searches without keeping their address.
  const visitor = req => crypto.createHmac('sha256', config.tokenSecret || 'x').update(String(req.headers.get('cf-connecting-ip') || String(req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'local')).digest('hex').slice(0, 16);

  function hourly(max) {
    const recent = new Map();
    return id => {
      const cutoff = Date.now() - 3_600_000, times = (recent.get(id) || []).filter(t => t > cutoff);
      if (times.length >= max) { recent.set(id, times); return false; }
      times.push(Date.now()); recent.set(id, times);
      if (recent.size > 5000) recent.delete(recent.keys().next().value);
      return true;
    };
  }
  const allowApply = hourly(5);
  const allowCheck = hourly(20);

  // Short memories, so a shop's page views and searches don't each ask the store.
  const rows = new Map();      // shop id -> { at, shop }
  const pieces = new Map();    // shop id -> { at, list }
  const counts = new Map();    // shop id -> { at, used }
  let listed = null;           // { at, list }: every listed shop's pieces
  const forget = id => { rows.delete(id); pieces.delete(id); counts.delete(id); listed = null; };
  async function shopRow(id) {
    if (!/^shp_[a-z0-9]{6,20}$/.test(id)) return null;
    const hit = rows.get(id);
    if (hit && Date.now() - hit.at < 60_000) return hit.shop;
    const shop = await db.shop(id);
    rows.set(id, { at: Date.now(), shop });
    if (rows.size > 500) rows.delete(rows.keys().next().value);
    return shop;
  }
  async function productsOf(id) {
    const hit = pieces.get(id);
    if (hit && hit.list.length && Date.now() - hit.at < 600_000) return hit.list;
    const list = await db.shopProducts(id);
    pieces.set(id, { at: Date.now(), list });
    if (pieces.size > 50) pieces.delete(pieces.keys().next().value);
    return list;
  }

  /** Whether the address is a Shopify shop, and what it says about itself. */
  async function readShop(domain) {
    try {
      const r = await fetchImpl(`https://${domain}/meta.json`, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(8000) });
      if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return null;
      const m = await r.json();
      const alt = cleanDomain(m?.myshopify_domain);
      if (!alt.endsWith('.myshopify.com')) return null;
      // The shop's main address: where the answer came from (Shopify sends other addresses on to
      // it). What the file says about itself isn't taken on trust, or anyone could sign up as another shop.
      let landed = '';
      try { landed = r.url ? cleanDomain(new URL(r.url).hostname) : ''; } catch { /* keep the typed one */ }
      return { name: oneLine(m.name, 60), currency: /^[A-Z]{3}$/.test(m.currency) ? m.currency : 'EUR', domain: landed || domain, alt, products: Math.max(0, Number(m.published_products_count) || 0) };
    } catch { return null; }
  }

  /** Up to three of a shop's own pieces that are in stock, from its public product list: what the
   *  sign-up form shows a seller before they join. Nothing is kept. */
  async function samplePieces(meta) {
    try {
      const r = await fetchImpl(`https://${meta.domain}/products.json?limit=8`, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(6000) });
      if (!r.ok || !/json/.test(r.headers.get('content-type') || '')) return [];
      const text = await r.text();
      if (text.length > 800_000) return [];
      const list = JSON.parse(text)?.products, out = [];
      for (const p of Array.isArray(list) ? list : []) {
        const v = (Array.isArray(p?.variants) ? p.variants : []).find(x => x?.available), price = Number(v?.price);
        let image = '';
        try { const u = new URL(String(p?.images?.[0]?.src || '')); if (u.protocol === 'https:' && (u.hostname === 'cdn.shopify.com' || cleanDomain(u.hostname) === meta.domain)) image = u.href.slice(0, 400); } catch { /* no picture */ }
        const title = oneLine(p?.title, 80), handle = String(p?.handle || '');
        if (!image || !title || !(price > 0) || !/^[a-z0-9][a-z0-9_-]{0,200}$/i.test(handle)) continue;
        out.push({ title, price: Math.round(price * 100) / 100, image, url: `https://${meta.domain}/products/${handle}` });
        if (out.length >= 3) break;
      }
      return out;
    } catch { return []; }
  }

  // Loading and tagging a shop's products, a bounded piece of work at a time: the product list at
  // most once a refresh period (and not again within 10 minutes of a try), then up to `chunks`
  // groups of 20 products for Claude to tag. A lock in the store keeps two visits from doing the
  // same work twice.
  const ticking = new Map();
  function tick(id, chunks = 3) {
    if (!ticking.has(id)) ticking.set(id, work(id, chunks).catch(err => console.error(`[shops] ${id}: ${err.message}`)).finally(() => ticking.delete(id)));
    return ticking.get(id);
  }
  const needsWork = shop => {
    const t = Date.now(), stale = !shop.synced || t - shop.synced > opt.refreshHours * 3_600_000;
    return { list: stale && t - shop.tried > 600_000, tags: shop.untagged > 0 };
  };
  async function work(id, chunks) {
    let shop = await db.shop(id);
    if (!shop || shop.status !== 'approved') return;
    const need = needsWork(shop);
    if (!need.list && !need.tags) return;
    if (!(await db.lockShop(id, 90_000))) return;
    try {
      if (need.list) {
        const r = await db.loadShop(id, opt.maxProducts);
        if (r.error) { console.error(`[shops] ${shop.domain}: ${r.error}`); return; }
        shop = await db.shop(id);
      }
      if (shop.untagged > 0) {
        const todo = await db.shopUntagged(id, chunks * 20);
        const groups = [];
        for (let i = 0; i < todo.length; i += 20) groups.push(todo.slice(i, i + 20));
        const tags = await Promise.all(groups.map(g => vision.describeProducts(g)));
        await db.putShopTags(id, tags.flatMap(m => [...m]));
      }
    } finally {
      await db.unlockShop(id);
      forget(id);
    }
  }
  // Behind PPOEESQUE's own searches: keeps one shop's products fresh, at most every 10 minutes.
  let kept = 0;
  async function housekeep() {
    if (!opt.enabled || Date.now() - kept < 600_000) return;
    kept = Date.now();
    const next = (await db.shops()).find(s => s.status === 'approved' && (needsWork(s).list || needsWork(s).tags));
    if (next) await tick(next.id, 1);
  }

  /** What a shop sees on its dashboard. */
  async function view(shop, origin) {
    const [used, shown] = await Promise.all([db.usage(`shop:${shop.id}`, month()), db.usage(`shown:${shop.id}`, month())]);
    return {
      id: shop.id, name: shop.name, domain: shop.domain, status: shop.status, kind: shop.kind, listed: !!shop.listed, currency: shop.currency,
      products: shop.products, ready: readyOf(shop),
      loading: shop.status === 'approved' && !shop.error && (!shop.synced || shop.untagged > 0),
      problem: shop.error ? 'products' : '', refreshed: shop.synced || 0, limitProducts: opt.maxProducts,
      searches: { used, limit: limitOf(shop) }, visitorDaily: opt.visitorDaily, shown,
      script: `${origin}/embed.js`
    };
  }
  const owned = async body => {
    const shop = await db.shop(String(body.id || '').slice(0, 40));
    return shop && sameKey(body.key, shop.secret) ? shop : null;
  };

  // The For shops page on PPOEESQUE's own site.
  const routes = {
    async '/api/shops/apply'(body, req) {
      // A field people never see: only scripts fill it in.
      if (body.company) return json(200, { ok: true });
      const name = oneLine(body.name, 60), email = oneLine(body.email, 120).toLowerCase(), typed = cleanDomain(body.url);
      if (name.length < 2) return json(400, { error: 'name' });
      if (!/^[^\s@]{1,64}@[^\s@]{1,100}\.[a-z]{2,24}$/.test(email)) return json(400, { error: 'email' });
      if (!typed) return json(400, { error: 'url' });
      if (!allowApply(visitor(req))) return json(429, { error: 'slow_down' });
      if (await db.shopCount('pending') >= 100) return json(429, { error: 'full' });
      const meta = await readShop(typed);
      if (!meta) return json(422, { error: 'not_shopify' });
      const shop = { id: 'shp_' + crypto.randomBytes(8).toString('hex').slice(0, 12), secret: crypto.randomBytes(18).toString('hex'), name, email, domain: meta.domain, alt: meta.alt,
        currency: meta.currency, kind: body.kind === 'preowned' ? 'preowned' : 'new', listed: body.listed !== false, products: meta.products };
      if (!(await db.addShop(shop))) return json(409, { error: 'exists' });
      console.log(`[shops] ${shop.domain} asked to join (${meta.products} products)`);
      return json(200, { id: shop.id, key: shop.secret, name, domain: shop.domain, products: meta.products });
    },
    // The sign-up form checks the address while the seller is still typing the rest: is there a
    // Shopify shop here, and what would a shopper see from it? Nothing is kept.
    async '/api/shops/check'(body, req) {
      const typed = cleanDomain(body.url);
      if (!typed) return json(400, { error: 'url' });
      if (!allowCheck(visitor(req))) return json(429, { error: 'slow_down' });
      const meta = await readShop(typed);
      if (!meta) return json(200, { found: false });
      return json(200, { found: true, name: meta.name, domain: meta.domain, products: meta.products, currency: meta.currency, pieces: await samplePieces(meta) });
    },
    async '/api/shops/me'(body, req) {
      const shop = await owned(body);
      if (!shop) return json(404, { error: 'shop' });
      if (shop.status === 'approved') await tick(shop.id);
      return json(200, await view(await db.shop(shop.id), new URL(req.url).origin));
    },
    async '/api/shops/update'(body, req) {
      const shop = await owned(body);
      if (!shop) return json(404, { error: 'shop' });
      const set = {};
      if (typeof body.listed === 'boolean') set.listed = body.listed ? 1 : 0;
      if (body.kind === 'new' || body.kind === 'preowned') set.kind = body.kind;
      // Read the product list again now (it is read again every day anyway).
      if (body.refresh === true && Date.now() - shop.tried > 600_000) set.synced = 0;
      if (Object.keys(set).length) { await db.setShop(shop.id, set); forget(shop.id); }
      if (set.synced === 0 && shop.status === 'approved') await tick(shop.id);
      return json(200, await view(await db.shop(shop.id), new URL(req.url).origin));
    }
  };

  // "Ask our shops" (requests.js): a live shop sees what shoppers ask for and offers its own pieces.
  if (requests) {
    const withShop = fn => async (body, req) => {
      const shop = await owned(body);
      return shop ? fn(shop, body, new URL(req.url).origin) : json(404, { error: 'shop' });
    };
    routes['/api/shops/requests'] = withShop((shop, _body, origin) => requests.shopList(shop, origin));
    routes['/api/shops/offer'] = withShop((shop, body, origin) => requests.shopOffer(shop, body, origin));
    routes['/api/shops/withdraw'] = withShop((shop, body, origin) => requests.shopWithdraw(shop, body, origin));
  }

  // The finder on a shop's own website (public/embed.js).
  function originOk(req, shop, body) {
    let u;
    try { u = new URL(req.headers.get('origin') || ''); } catch { return false; }
    const h = u.hostname.toLowerCase().replace(/^www\./, '');
    if (config.devPage && (h === 'localhost' || h === '127.0.0.1')) return true;
    if (u.protocol !== 'https:') return false;
    if (h === shop.domain || (shop.alt && h === shop.alt)) return true;
    // The shop's dashboard on PPOEESQUE's site may try the finder, with the shop's key.
    return config.allowedOrigins?.includes(u.origin) && sameKey(body?.key, shop.secret);
  }
  async function usedThisMonth(id) {
    const hit = counts.get(id);
    if (hit && Date.now() - hit.at < 60_000) return hit.used;
    const used = await db.usage(`shop:${id}`, month());
    counts.set(id, { at: Date.now(), used });
    if (counts.size > 500) counts.delete(counts.keys().next().value);
    return used;
  }
  async function info(id) {
    const shop = await shopRow(id);
    if (!opt.enabled || !shop || shop.status !== 'approved') return { ok: false };
    return { ok: true, name: shop.name, ready: readyOf(shop) > 0, open: (await usedThisMonth(id)) < limitOf(shop) };
  }
  async function find(req, body, ctx) {
    const shop = await shopRow(String(body.shop || ''));
    if (!opt.enabled || !shop || shop.status !== 'approved') return json(404, { error: 'shop' });
    if (!originOk(req, shop, body)) return json(403, { error: 'origin' });
    const width = Math.round(Number(body.width)), height = Math.round(Number(body.height));
    if (typeof body.image !== 'string' || body.image.length > MAX_IMAGE_CHARS || !JPEG_B64.test(body.image) || !(width >= 32 && width <= 2600 && height >= 32 && height <= 2600)) return json(400, { error: 'image' });
    const who = `v:${shop.id}:${visitor(req)}`, reads = `r:${shop.id}`, myReads = `r:${shop.id}:${visitor(req)}`;
    const [used, mine, read, myRead] = await Promise.all([db.usage(`shop:${shop.id}`, month()), db.usage(who, day()), db.usage(reads, month()), db.usage(myReads, day())]);
    // A search counts when clothes are found. Every photo read is counted too, with more room,
    // so photos without clothes can't be sent without end.
    if (used >= limitOf(shop) || read >= limitOf(shop) * 3) return json(402, { error: 'shop_limit' });
    if (mine >= opt.visitorDaily || myRead >= opt.visitorDaily * 4) return json(429, { error: 'visitor_limit' });
    const products = await productsOf(shop.id);
    // New and changed products are tagged a few at a time after the answer is sent.
    ctx?.waitUntil?.(tick(shop.id, 1));
    // Nothing to search: still being read and tagged, or the shop has no clothes or accessories for sale.
    if (!products.length) return json(503, { error: shop.untagged > 0 || !shop.synced ? 'loading' : 'empty' });
    await Promise.all([db.addUsage(reads, month()), db.addUsage(myReads, day())]);
    let out;
    try { out = await vision.detect(body.image, width, height, { lean: true }); } catch (err) {
      console.error(`[shops] ${shop.domain} photo: ${err.code || 'error'}: ${err.message}`);
      const code = ['refused', 'busy', 'paused'].includes(err.code) ? err.code : 'vision';
      return json(code === 'busy' || code === 'paused' ? 503 : 502, { error: code });
    }
    // Like PPOEESQUE's own finder: a photo without clothes doesn't count.
    if (out.items.length) { await Promise.all([db.addUsage(`shop:${shop.id}`, month()), db.addUsage(who, day())]); counts.delete(shop.id); }
    const items = out.items.map(it => {
      const attrs = cleanAttrs(it);
      let matches = matchOwn(attrs, products, { limit: 8 }), loose = false;
      // Nothing close: the nearest pieces of the same kind, said to be only that.
      if (!matches.length) { matches = matchOwn(attrs, products, { limit: 4, threshold: 0.5 }); loose = matches.length > 0; }
      return { label: it.label, category: it.category, hex: it.hex, box: it.box, matches, loose };
    });
    return json(200, { items, note: out.note, currency: shop.currency, left: Math.max(0, opt.visitorDaily - mine - (out.items.length ? 1 : 0)) });
  }

  /** Pieces from the pilot's listed shops that match a detected item, as listings for PPOEESQUE's own results. */
  async function partnerDeals(item, limit = 6) {
    if (!opt.enabled) return [];
    if (!listed || Date.now() - listed.at > 600_000) {
      listed = { at: Date.now(), list: (await db.listedProducts(3000)).filter(p => p.shop.domain !== config.shopDomain && Number.isFinite(p.price)) };
    }
    const perShop = new Map(), out = [];
    const ranked = listed.list.map(p => ({ p, s: score(item, p.attrs) })).filter(x => x.s >= 0.62).sort((a, b) => b.s - a.s);
    for (const { p } of ranked) {
      const n = perShop.get(p.shop.id) || 0;
      if (n >= 3) continue;
      perShop.set(p.shop.id, n + 1);
      const pre = p.shop.kind === 'preowned';
      const url = p.url + (p.url.includes('?') ? '&' : '?') + 'utm_source=ppoeesque&utm_medium=referral&utm_campaign=find-the-look';
      out.push({ id: `partner:${p.shop.id}:${p.id}`, source: p.shop.name, title: p.title, price: p.price, currency: p.currency, was: null, off: 0,
        condition: pre ? 'Pre-owned' : 'New', preloved: pre, ...(pre ? {} : { independent: true }), partner: true, image: p.image, url });
      if (out.length >= limit) break;
    }
    return out;
  }
  /** Counts, per shop, the pieces PPOEESQUE just showed a shopper. */
  async function noteShown(deals) {
    const n = new Map();
    for (const d of deals || []) {
      const m = d.partner && /^partner:(shp_[a-z0-9]+):/.exec(d.id);
      if (m) n.set(m[1], (n.get(m[1]) || 0) + 1);
    }
    await Promise.all([...n].map(([id, c]) => db.addUsageBy(`shown:${id}`, month(), c)));
  }

  async function readBody(req, max) {
    if (Number(req.headers.get('content-length') || 0) > max) return null;
    const text = await req.text();
    if (text.length > max) return null;
    try { const b = text ? JSON.parse(text) : {}; return b && typeof b === 'object' ? b : {}; } catch { return undefined; }
  }

  return {
    partnerDeals, noteShown, housekeep,

    /** /api/shops/...: called from PPOEESQUE's own pages; app.js adds the CORS headers. */
    async api(req, pathname, ctx) {
      const route = Object.hasOwn(routes, pathname) ? routes[pathname] : null;
      if (!route || !opt.enabled) return json(404, { error: 'not_found' });
      if (req.method !== 'POST') return json(405, { error: 'method' });
      const body = await readBody(req, 20_000);
      if (body === null) return json(413, { error: 'too_large' });
      if (body === undefined) return json(400, { error: 'json' });
      return route(body, req, ctx);
    },

    /** /api/embed/... (from shops' own websites) and the owner's /shops/admin pages. Null: not ours. */
    async handle(req, url, ctx) {
      const { pathname, searchParams } = url;
      if (pathname.startsWith('/api/embed/')) {
        const origin = req.headers.get('origin');
        // Any site may ask; whether it may search is decided per shop, in find().
        const cors = { 'Access-Control-Allow-Origin': origin || '*', Vary: 'Origin', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' };
        let res;
        try {
          if (req.method === 'OPTIONS') res = new Response(null, { status: 204 });
          else if (pathname === '/api/embed/info' && req.method === 'GET') res = json(200, await info(String(searchParams.get('shop') || '')), { 'Cache-Control': 'public, max-age=120' });
          else if (pathname === '/api/embed/find' && req.method === 'POST') {
            const body = await readBody(req, MAX_BODY);
            res = body === null ? json(413, { error: 'too_large' }) : body === undefined ? json(400, { error: 'json' }) : await find(req, body, ctx);
          } else res = json(404, { error: 'not_found' });
        } catch (err) {
          console.error(`[shops] ${pathname}: ${err.stack || err.message}`);
          res = json(500, { error: 'server' });
        }
        for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
        return res;
      }
      if (!pathname.startsWith('/shops/admin')) return null;
      const key = searchParams.get('key');
      if (!checkRatingsKey(key, config.tokenSecret)) return json(404, { error: 'not_found' });
      const back = () => new Response(null, { status: 303, headers: { Location: `/shops/admin?key=${encodeURIComponent(key)}`, 'Cache-Control': 'no-store' } });
      if (pathname === '/shops/admin' && req.method === 'GET') {
        const all = await db.shops();
        const stats = new Map(await Promise.all(all.map(async s => [s.id, s.status === 'pending' ? { used: 0, shown: 0 } : { used: await db.usage(`shop:${s.id}`, month()), shown: await db.usage(`shown:${s.id}`, month()) }])));
        const requestsHtml = requests ? await requests.adminHtml({ key, origin: url.origin, note: searchParams.get('note'), liveShops: all.filter(s => s.status === 'approved') }) : '';
        const listingsHtml = listings ? await listings.adminHtml({ key, origin: url.origin, note: searchParams.get('inote') }) : '';
        return new Response(adminPage(all, stats, { key, limitOf, dashboardLink, opt, requestsHtml, listingsHtml }), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
      }
      if (pathname === '/shops/admin/act' && req.method === 'POST') {
        const form = new URLSearchParams(await req.text().catch(() => ''));
        const id = String(form.get('shop') || '').slice(0, 40), action = form.get('action');
        const shop = await db.shop(id);
        if (shop) {
          if (action === 'approve' || action === 'resume') {
            await db.setShop(id, { status: 'approved' });
            forget(id);
            // Starts reading the shop's products; the page then keeps it going while it is open.
            ctx?.waitUntil?.(tick(id, 1));
          } else if (action === 'pause') await db.setShop(id, { status: 'paused' });
          // A shop that leaves takes its offers to shoppers with it.
          else if (action === 'remove') { await db.removeShop(id); await db.removeOffersOf(id); }
          else if (action === 'limit') await db.setShop(id, { monthly: Math.max(0, Math.min(5000, Math.round(Number(form.get('monthly')) || 0))) });
          forget(id);
        }
        return back();
      }
      // The owner answers, closes or removes a shopper's request.
      if (pathname === '/shops/admin/request' && req.method === 'POST' && requests) {
        const note = await requests.adminAct(new URLSearchParams(await req.text().catch(() => '')));
        return new Response(null, { status: 303, headers: { Location: `/shops/admin?key=${encodeURIComponent(key)}&note=${encodeURIComponent(note)}#requests`, 'Cache-Control': 'no-store' } });
      }
      // The owner approves, hides or deletes a member's item.
      if (pathname === '/shops/admin/listing' && req.method === 'POST' && listings) {
        const note = await listings.adminAct(new URLSearchParams(await req.text().catch(() => '')));
        return new Response(null, { status: 303, headers: { Location: `/shops/admin?key=${encodeURIComponent(key)}&inote=${encodeURIComponent(note)}#items`, 'Cache-Control': 'no-store' } });
      }
      // The owner's page calls this while a shop's products are being read, 60 at a time.
      if (pathname === '/shops/admin/tick' && req.method === 'POST') {
        const id = String(searchParams.get('shop') || '').slice(0, 40);
        await tick(id);
        const s = await db.shop(id);
        return json(200, s ? { products: s.products, ready: readyOf(s), loading: s.status === 'approved' && !s.error && (!s.synced || s.untagged > 0), error: s.error } : { error: 'missing' });
      }
      // The owner's check that photo reading for shops works: reads one photo the way a shop's
      // finder does and answers what it saw. Counts towards Claude's monthly budget only.
      if (pathname === '/shops/admin/read' && req.method === 'POST') {
        const body = await readBody(req, MAX_BODY);
        const width = Math.round(Number(body?.width)), height = Math.round(Number(body?.height));
        if (!body || typeof body.image !== 'string' || body.image.length > MAX_IMAGE_CHARS || !JPEG_B64.test(body.image) || !(width >= 32 && width <= 2600 && height >= 32 && height <= 2600)) return json(400, { error: 'image' });
        try {
          const out = await vision.detect(body.image, width, height, { lean: true });
          return json(200, { note: out.note, items: out.items.map(it => ({ label: it.label, ...cleanAttrs(it), box: it.box })) });
        } catch (err) { return json(502, { error: err.code || 'vision', message: String(err.message || '').slice(0, 200) }); }
      }
      return json(404, { error: 'not_found' });
    }
  };
}

/** The owner's private page: shoppers' requests, then shops waiting to join, live and paused, with this month's numbers. */
export function adminPage(shops, stats, { key, limitOf, dashboardLink, opt, requestsHtml = '', listingsHtml = '' }) {
  const k = esc(encodeURIComponent(key || ''));
  const date = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Amsterdam' });
  const act = (s, action, label, extra = '') => `<form method="post" action="/shops/admin/act?key=${k}"><input type="hidden" name="shop" value="${esc(s.id)}"><input type="hidden" name="action" value="${action}">${extra}<button type="submit">${label}</button></form>`;
  const mail = s => `mailto:${encodeURIComponent(s.email).replace(/%40/g, '@')}?subject=${encodeURIComponent('You\'re in: PPOEESQUE for sellers')}&body=${encodeURIComponent(`Hi,\n\n${s.name} is now part of the PPOEESQUE pilot.\n\nThis is your private dashboard. It has the line to paste into your shop, and shows how the finder is doing:\n${dashboardLink(s)}\n\nKeep this link to yourself.\n\nPPOEESQUE`)}`;
  const who = s => `<td><b>${esc(s.name)}</b><br><a href="https://${esc(s.domain)}" target="_blank" rel="noopener noreferrer">${esc(s.domain)}</a><br><span class="m">${esc(s.email)} · ${s.kind === 'preowned' ? 'Pre-owned' : 'New pieces'} · ${s.listed ? 'Also on PPOEESQUE' : 'Not on PPOEESQUE'}</span></td>`;
  const pending = shops.filter(s => s.status === 'pending'), live = shops.filter(s => s.status === 'approved'), paused = shops.filter(s => s.status === 'paused');
  const liveRow = s => {
    const st = stats.get(s.id) || { used: 0, shown: 0 }, loading = !s.error && (!s.synced || s.untagged > 0);
    return `<tr><td>${esc(date(s.created))}</td>${who(s)}
<td><span data-load="${loading ? esc(s.id) : ''}">${s.error ? `<b>Products can't be read</b><br><span class="m">${esc(s.error)}</span>` : loading ? `Reading products… ${s.synced ? Math.max(0, s.products - s.untagged) : 0} of ${s.products}` : `${s.products} products`}</span><br><span class="m">${st.used} of ${limitOf(s)} photo searches this month · shown ${st.shown} times on PPOEESQUE</span></td>
<td class="acts">${act(s, 'limit', 'Save', `<label class="m">Searches a month <input name="monthly" type="number" min="0" max="5000" value="${limitOf(s)}"></label>`)}<a class="b" href="${esc(mail(s))}">Email their link</a>${act(s, 'pause', 'Pause')}${act(s, 'remove', 'Remove')}<details><summary class="m">Their dashboard link</summary><input readonly value="${esc(dashboardLink(s))}" onfocus="this.select()"></details></td></tr>`;
  };
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Shops · PPOEESQUE</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#000;-webkit-font-smoothing:antialiased}main{max-width:1000px;margin:0 auto;padding:40px 20px 80px}
header{display:flex;flex-wrap:wrap;gap:8px 24px;justify-content:space-between;align-items:baseline;border-bottom:1px solid #000;padding-bottom:14px;font-size:12px;letter-spacing:.2em;text-transform:uppercase;font-weight:500}header a{color:inherit}
h2{font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:500;border-top:1px solid #000;padding-top:14px;margin-top:48px}table{width:100%;border-collapse:collapse;font-size:14px}td{border-bottom:1px solid #e4e4e4;padding:14px 12px 14px 0;vertical-align:top;line-height:1.5}
td:first-child{white-space:nowrap;color:#6f6f6f;font-size:12px}.m{color:#6f6f6f;font-size:12px}a{color:#000}.lead{max-width:62ch;line-height:1.55;margin:28px 0 0}
.acts form{display:inline}.acts button,.acts .b{display:inline-block;font:inherit;font-size:11px;letter-spacing:.14em;text-transform:uppercase;padding:10px 14px;margin:0 6px 6px 0;border:1px solid #000;background:#fff;color:#000;cursor:pointer;text-decoration:none}.acts button:hover,.acts .b:hover{background:#000;color:#fff}
.acts label{display:block;margin-bottom:6px}.acts input[type=number]{font:inherit;width:84px;padding:8px;border:1px solid #000;margin-left:6px}details input{font:inherit;font-size:12px;width:100%;padding:8px;border:1px solid #e4e4e4;margin-top:6px}details{margin-top:4px}summary{cursor:pointer}
@media(max-width:700px){table,tbody,tr,td{display:block}td{border:0;padding:4px 0}tr{border-bottom:1px solid #e4e4e4;padding:14px 0}}</style></head>
<body><main><header><span>PPOEESQUE · Shops</span><span><a href="/ratings?key=${k}">Ratings and reviews</a></span></header>
${listingsHtml}
${requestsHtml}
<h2>Shops in the pilot</h2>
<p class="lead">Shops that put the finder on their own website. Approve a shop to read its products and switch its finder on, then email them their link. Each shop gets ${opt.monthly} photo searches a month unless you set another number; one visitor gets ${opt.visitorDaily} a day.</p>
<h2>Waiting (${pending.length})</h2>${pending.length ? `<table>${pending.map(s => `<tr><td>${esc(date(s.created))}</td>${who(s)}<td>${s.products} products in the shop</td><td class="acts">${act(s, 'approve', 'Approve')}${act(s, 'remove', 'Decline')}</td></tr>`).join('')}</table>` : '<p class="m">No shop is waiting.</p>'}
<h2>Live (${live.length})</h2>${live.length ? `<table>${live.map(liveRow).join('')}</table>` : '<p class="m">No live shops yet.</p>'}
${paused.length ? `<h2>Paused (${paused.length})</h2><table>${paused.map(s => `<tr><td>${esc(date(s.created))}</td>${who(s)}<td>${s.products} products</td><td class="acts">${act(s, 'resume', 'Switch on again')}${act(s, 'remove', 'Remove')}</td></tr>`).join('')}</table>` : ''}
</main>
<script>
// Keeps reading a newly approved shop's products while this page is open.
(async () => {
  for (const el of document.querySelectorAll('[data-load]')) {
    const id = el.dataset.load;
    for (let i = 0; id && i < 40; i++) {
      let s;
      try { s = await (await fetch('/shops/admin/tick?key=${k}&shop=' + encodeURIComponent(id), { method: 'POST' })).json(); } catch { break; }
      if (s.error) { el.textContent = 'Products can\\u2019t be read: ' + s.error; break; }
      el.textContent = s.loading ? 'Reading products\\u2026 ' + s.ready + ' of ' + s.products : s.products + ' products';
      if (!s.loading) break;
    }
  }
})();
</script></body></html>`;
}

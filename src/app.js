import crypto from 'node:crypto';
import { missingSettings } from './config.js';
import { verifyToken, makeToken } from './token.js';
import { searchLinks } from './links.js';
import { approx } from './fx.js';
import { mockListingSvg } from './mock.js';
import { cleanAttrs, matchOwn } from './match.js';
import { createCurator } from './curate.js';

// The Find the look API as one fetch handler, so the same code runs on Cloudflare Workers and on Node.
// The widget's files (public/) are served next to it: by Cloudflare's static assets, or by server.js.

const JPEG_B64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const MAX_IMAGE_CHARS = 7_000_000; // about 5 MB of JPEG
const MAX_BODY = 8 * 1024 * 1024;
const FAILED = Symbol('failed');

/**
 * db: the store from store.js; its methods may return values or promises.
 * sources: outside shops to search, in the order their results are mixed. Each is
 * { name, searchByImage(image, { query, country, currency, maxPrice }), forUser?(user), affiliate? }.
 * A source that returns null was skipped (for example, over its free monthly limit).
 * fetch(request, ctx): ctx.waitUntil (Cloudflare) keeps background work going after the response.
 */
export function createHandler({ config, db, vision, sources = [], catalog, budget, now = () => new Date() }) {
  let lastContact = null;
  const month = () => { const d = now(); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  const who = req => verifyToken(String(req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), config.tokenSecret, config.tokenTtl, now().getTime() / 1000);
  async function plan(user) {
    const used = user.customerId ? await db.usage(user.customerId, month()) : 0;
    const limit = user.member ? config.memberSearches : config.freeSearches;
    return { loggedIn: !!user.customerId, member: user.member, used, limit, left: Math.max(0, limit - used), memberLimit: config.memberSearches };
  }
  const badImage = b => typeof b?.image !== 'string' || b.image.length > MAX_IMAGE_CHARS || !JPEG_B64.test(b.image);
  const curator = createCurator({ blocked: config.blockedBrands, independent: config.independentDesigners });

  // Per-customer cap on item searches, and a short cache so repeat clicks don't search again.
  // Prices are kept 10 minutes at most, as Shopify Catalog's rules ask.
  const recent = new Map();
  const cache = new Map();
  function allowSearch(id) {
    const cutoff = Date.now() - 3_600_000;
    const times = (recent.get(id) || []).filter(t => t > cutoff);
    if (times.length >= config.searchesPerHour) { recent.set(id, times); return false; }
    times.push(Date.now()); recent.set(id, times);
    if (recent.size > 5000) recent.delete(recent.keys().next().value);
    return true;
  }
  async function cached(source, image, opts) {
    const key = source.name + ':' + crypto.createHash('sha1').update(image + JSON.stringify(opts)).digest('hex');
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.data;
    const data = await source.searchByImage(image, opts);
    if (data) cache.set(key, { at: Date.now(), data });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return data;
  }

  // Every POST route needs a signed token; all but /api/session need a signed-in shop customer.
  const routes = {
    async '/api/session'(user) {
      return json(200, { ...await plan(user), saved: user.customerId ? await db.saved(user.customerId) : [], affiliate: sources.some(s => s.affiliate) });
    },

    async '/api/detect'(user, body) {
      const p = await plan(user);
      if (p.left <= 0) return json(402, { error: user.member ? 'member_limit' : 'free_limit', ...p });
      const width = Math.round(Number(body.width)), height = Math.round(Number(body.height));
      if (badImage(body) || !(width >= 32 && width <= 2600 && height >= 32 && height <= 2600)) return json(400, { error: 'image' });
      try {
        const out = await vision.detect(body.image, width, height);
        if (out.items.length) await db.addUsage(user.customerId, month());
        return json(200, { items: out.items, note: out.note, ...await plan(user) });
      } catch (err) {
        console.error(`[detect] ${err.code || 'error'}: ${err.message}`);
        const code = ['refused', 'busy', 'paused'].includes(err.code) ? err.code : 'vision';
        return json(code === 'busy' || code === 'paused' ? 503 : 502, { error: code });
      }
    },

    async '/api/search'(user, body, ctx) {
      if (badImage(body)) return json(400, { error: 'image' });
      const item = cleanAttrs(body.item);
      if (!item.category) return json(400, { error: 'item' });
      if (!allowSearch(user.customerId)) return json(429, { error: 'slow_down' });
      const country = /^[A-Za-z]{2}$/.test(String(body.country || '')) ? body.country.toUpperCase() : config.buyerCountry;
      // The likely designer, when the photo reader recognised one, helps find the original.
      const words = s => String(s || '').replace(/[^\p{L}\p{N} '&,.-]/gu, ' ').replace(/\s+/g, ' ').trim();
      const designer = words(body.designer).slice(0, 40);
      const label = words(body.label).slice(0, 80);
      const query = (designer && !label.toLowerCase().includes(designer.toLowerCase()) ? `${designer} ${label}` : label).slice(0, 100);
      const opts = { query, country, currency: config.shopCurrency, maxPrice: Math.max(0, Number(body.maxPrice) || 0) };
      const active = sources.filter(s => !s.forUser || s.forUser(user));
      const [own, ...lists] = await Promise.all([
        catalog.list(ctx?.waitUntil?.bind(ctx)).then(ps => matchOwn(item, ps)).catch(err => { console.error(`[search] shop products: ${err.message}`); return []; }),
        ...active.map(s => cached(s, body.image, opts).catch(err => { console.error(`[search] ${s.name}: ${err.message} ${err.detail || ''}`); return FAILED; }))
      ]);
      const { deals: all, blocked } = curator.curate(mix(lists.filter(l => Array.isArray(l))));
      for (const d of all) d.approx = d.currency === config.shopCurrency ? d.price : approx(d.price, d.currency, config.shopCurrency);
      const show = user.member ? config.memberDeals : config.freeDeals;
      return json(200, {
        own,
        deals: all.slice(0, show),
        more: Math.max(0, Math.min(all.length, config.memberDeals) - show),
        blocked,
        dealsError: lists.length > 0 && lists.every(l => l === FAILED),
        links: searchLinks(query || item.category, country),
        // Set when every source searched only shows listings that ship to the shopper's country.
        shipsTo: active.length && active.every(s => s.shipsTo) ? country : '',
        member: user.member
      });
    },

    async '/api/saved'(user, body) {
      const { action, deal, id } = body;
      if (action === 'add') {
        const d = cleanDeal(deal);
        if (!d) return json(400, { error: 'deal' });
        if (await db.savedCount(user.customerId) >= 200) return json(400, { error: 'too_many' });
        await db.save(user.customerId, d);
      } else if (action === 'remove' && typeof id === 'string') {
        await db.unsave(user.customerId, id.slice(0, 120));
      } else return json(400, { error: 'action' });
      return json(200, { saved: await db.saved(user.customerId) });
    }
  };

  async function api(req, path, ctx) {
    const route = Object.hasOwn(routes, path) ? routes[path] : null;
    if (!route) return json(404, { error: 'not_found' });
    if (req.method !== 'POST') return json(405, { error: 'method' });
    if (Number(req.headers.get('content-length') || 0) > MAX_BODY) return json(413, { error: 'too_large' });
    const text = await req.text();
    if (text.length > MAX_BODY) return json(413, { error: 'too_large' });
    let body = {};
    try { body = text ? JSON.parse(text) : {}; } catch { return json(400, { error: 'json' }); }
    if (!body || typeof body !== 'object') body = {};
    const user = who(req);
    if (!user) return json(401, { error: 'session' });
    if (path !== '/api/session' && !user.customerId) return json(401, { error: 'login' });
    return route(user, body, ctx);
  }

  return {
    async fetch(req, ctx) {
      const { pathname, searchParams } = new URL(req.url);
      if (pathname.startsWith('/api/')) {
        // Only the shop's own pages may call the API from a browser.
        const origin = req.headers.get('origin');
        const cors = origin && config.allowedOrigins.includes(origin)
          ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Max-Age': '600' }
          : {};
        let res;
        try {
          res = req.method === 'OPTIONS' ? new Response(null, { status: 204 }) : await api(req, pathname, ctx);
        } catch (err) {
          console.error(`[api] ${pathname}: ${err.stack || err.message}`);
          res = json(500, { error: 'server' });
        }
        for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
        return res;
      }
      if (pathname === '/health') {
        const photoSearch = budget && await budget.paused() ? 'paused for this month' : 'on';
        // Loads the shop's products in the background if they are missing or old.
        const loading = catalog.list(ctx?.waitUntil?.bind(ctx)).catch(() => {});
        ctx?.waitUntil?.(loading);
        return json(200, { ok: true, mock: config.mock, shopProducts: catalog.size(), shopProductsError: catalog.lastError?.() || undefined, photoSearch, missingSettings: missingSettings(config) });
      }
      if (config.mock && /^\/mock\/listing-\d+\.svg$/.test(pathname)) {
        return new Response(mockListingSvg(Number(pathname.match(/\d+/)[0]) || 0), { headers: { 'Content-Type': 'image/svg+xml' } });
      }
      // A test page that behaves like the shop page, for trying the widget locally.
      if (config.devPage && pathname === '/dev') return devPage(config, searchParams, now);
      // Stands in for the shop's contact form: keeps the last request so it can be checked.
      if (config.devPage && pathname === '/dev/contact') {
        if (req.method !== 'POST') return json(200, { last: lastContact });
        lastContact = Object.fromEntries(await req.formData());
        console.log(`[dev] source request:\n${lastContact['contact[body]']}`);
        const back = new URL(req.headers.get('referer') || '/dev', req.url);
        back.searchParams.set('contact_posted', 'true');
        return new Response(null, { status: 303, headers: { Location: back.pathname + back.search + '#ppq-source-form' } });
      }
      return json(404, { error: 'not_found' });
    }
  };
}

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });

function devPage(config, q, now) {
  const anon = q.get('anon') === '1', member = q.get('member') === '1';
  const token = makeToken(anon ? 0 : 1001, member, config.tokenSecret, Math.floor(now().getTime() / 1000));
  return new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Find the look (dev)</title>
<link rel="stylesheet" href="/widget.css"><style>body{margin:0;font-family:Geist,'Helvetica Neue',Arial,sans-serif;color:#000}header{display:flex;justify-content:center;align-items:center;height:64px;border-bottom:1px solid #e4e4e4;font-size:16px;font-weight:500;letter-spacing:.34em}main{padding:48px 3.4vw}h1{font-weight:400;font-size:clamp(46px,8.2vw,132px);line-height:.9;letter-spacing:-.045em;margin:0 0 18px}main>p{color:#6f6f6f;font-size:14px;margin:0 0 48px}</style></head>
<body><header>PPOEESQUE</header><main><h1>Find the look</h1><p>Local test page. Customer ${anon ? 'not signed in' : member ? '1001, member' : '1001, free plan'}.</p>
<div id="ppq-finder" data-api="" data-token="${token}" data-login="#login" data-membership="#membership" data-currency="EUR" data-source="${['members', 'off'].includes(q.get('source')) ? q.get('source') : 'all'}"></div></main>
<form id="ppq-source-form" method="post" action="/dev/contact" hidden>${q.get('contact_posted') === 'true' ? '<span data-ppq-sent></span>' : ''}<input type="hidden" name="form_type" value="contact"><input type="hidden" name="contact[email]" value="dev@example.test"><input type="hidden" name="contact[Request]" value="Source it for me"><textarea name="contact[body]"></textarea></form>
<script src="/widget.js" defer></script></body></html>`, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

/** Mixes ranked lists from several sources, best of each first, and drops repeats. */
export function mix(lists) {
  const out = [], seen = new Set();
  for (let i = 0; lists.some(l => i < l.length); i++) {
    for (const l of lists) {
      const d = l[i];
      if (!d || seen.has(d.url) || seen.has(d.id)) continue;
      seen.add(d.url); seen.add(d.id);
      out.push(d);
    }
  }
  return out;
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

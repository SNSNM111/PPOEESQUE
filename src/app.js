import crypto from 'node:crypto';
import { missingSettings } from './config.js';
import { verifyToken, verifyAppToken, makeToken, makeAppToken, checkRatingsKey, mailSig } from './token.js';
import { searchLinks } from './links.js';
import { approx, currencyFor } from './fx.js';
import { mockListingSvg } from './mock.js';
import { cleanAttrs, matchOwn } from './match.js';
import { createCurator } from './curate.js';
import { LOOKS } from './example.js';
import { createShops } from './shops.js';
import { createRequests } from './requests.js';
import { createListings } from './listings.js';
import { createEdit } from './edit.js';
import { createTaste, prefer as tasteOrder } from './taste.js';
import { createAlerts } from './alerts.js';
import { createLinkImage } from './linkimage.js';
import { createMailer } from './mailer.js';

// The Find the look API as one fetch handler, so the same code runs on Cloudflare Workers and on Node.
// The widget's files (public/) are served next to it: by Cloudflare's static assets, or by server.js.

const JPEG_B64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const MAX_IMAGE_CHARS = 7_000_000; // about 5 MB of JPEG
const MAX_BODY = 8 * 1024 * 1024;
const FAILED = Symbol('failed');

// The sections of outside listings, in the order shown: pre-owned, then new, then condition unknown.
const SECTIONS = [['original'], ['independent', 'new'], ['more']];

/**
 * db: the store from store.js; its methods may return values or promises.
 * sources: outside shops to search, in the order their results are mixed. Each is
 * { name, searchByImage(image, { query, country, currency, maxPrice }), forUser?(user), affiliate? }.
 * A source that returns null was skipped (for example, over its free monthly limit).
 * fetch(request, ctx): ctx.waitUntil (Cloudflare) keeps background work going after the response.
 */
export function createHandler({ config, db, vision, sources = [], catalog, budget, now = () => new Date(), fetchImpl }) {
  let lastContact = null;
  // PPOEESQUE for shops: other shops' own finders, and their pieces in the results here.
  // "Ask our shops": shoppers ask for a piece, shops and PPOEESQUE answer with a link.
  const requests = createRequests({ config, db, ...(fetchImpl ? { fetchImpl } : {}) });
  // Price alerts on saved pieces (alerts.js): checked hourly, a few at a time, and at once when a
  // pre-loved piece goes live or gets cheaper. This server's address, for links made outside a request.
  let apiBase = config.apiUrl || '';
  const alerts = createAlerts({ db, catalog: sources.find(s => typeof s.lookup === 'function'),
    toEur: (p, c) => approx(p, c, 'EUR') ?? NaN, site: `https://${config.shopDomain}`, api: () => apiBase, now: () => now().getTime() });
  // Price alert emails (mailer.js): only for shoppers who turn them on, once RESEND_API_KEY is set.
  const mailer = createMailer({ config, db, ...(fetchImpl ? { fetchImpl } : {}), now: () => now().getTime(), site: `https://${config.shopDomain}`, api: () => apiBase });
  const listings = createListings({ config, db, now: () => now().getTime(),
    onLive: l => alerts.onListing(l).catch(err => console.error(`[alerts] new pre-loved piece: ${err.message}`)) });
  // Paste a link: the picture behind a post or a shop page, for the photo search (linkimage.js).
  const linkImage = createLinkImage(fetchImpl ? { fetchImpl } : {});
  const shops = createShops({ config, db, vision, requests, listings, now, ...(fetchImpl ? { fetchImpl } : {}) });
  const month = () => { const d = now(); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
  // A shop token (from the theme, short-lived) or an app token (from the phone app, longer).
  const who = req => {
    const t = String(req.headers.get('authorization') || '').replace(/^Bearer\s+/i, ''), at = now().getTime() / 1000;
    return verifyToken(t, config.tokenSecret, config.tokenTtl, at) || verifyAppToken(t, config.tokenSecret, config.appTokenTtl, at);
  };
  async function plan(user) {
    const used = user.customerId ? await db.usage(user.customerId, month()) : 0;
    const limit = user.member ? config.memberSearches : config.freeSearches;
    return { loggedIn: !!user.customerId, member: user.member, used, limit, left: Math.max(0, limit - used), memberLimit: config.memberSearches };
  }
  const badImage = b => typeof b?.image !== 'string' || b.image.length > MAX_IMAGE_CHARS || !JPEG_B64.test(b.image);
  const fastFashion = config.fastFashion === 'hide' ? 'hide' : 'last';
  const curator = createCurator({ blocked: config.blockedBrands, independent: config.independentDesigners, fastFashion });
  // Where the shopper is, for listings that ship to them, local resale links and prices in their
  // currency. The page says, when the shop lets shoppers pick a country; otherwise Cloudflare's
  // guess from the shopper's connection; otherwise the shop's own country.
  function shopperOf(req, body) {
    const ok = c => /^[A-Z]{2}$/.test(c) && c !== 'XX' ? c : '';
    const country = ok(String(body?.country || '').toUpperCase()) || ok(String(req?.cf?.country || '')) || config.buyerCountry;
    const currency = currencyFor(country) || config.shopCurrency;
    return { country, currency, rate: approx(1, config.shopCurrency, currency) || 1 };
  }

  // Trending now: a catalog page of designer pieces per trend, from Shopify's catalogue (edit.js).
  const edit = createEdit({ catalog: sources.find(s => typeof s.searchByText === 'function'), db, shopperOf, count: config.trends?.pieces ?? 10, enabled: config.trends?.enabled !== false, now: () => now().getTime() });

  // Taste learning: with a shopper's yes, what they search, save and open picks pieces for them (taste.js).
  const taste = createTaste({ db, catalog: sources.find(s => typeof s.searchByText === 'function'), edit, shopperOf,
    toEur: (p, c) => (c === 'EUR' ? p : approx(p, c, 'EUR') ?? p), now: () => now().getTime() });
  // Work that may finish after the answer on Cloudflare, and before it elsewhere.
  const after = (ctx, work) => (ctx?.waitUntil ? ctx.waitUntil(work) : work);

  // Per-customer caps per hour, and a short cache so repeat clicks don't search again.
  // Prices are kept 10 minutes at most, as Shopify Catalog's rules ask.
  function hourlyLimit(max) {
    const recent = new Map();
    return id => {
      const cutoff = Date.now() - 3_600_000;
      const times = (recent.get(id) || []).filter(t => t > cutoff);
      if (times.length >= max) { recent.set(id, times); return false; }
      times.push(Date.now()); recent.set(id, times);
      if (recent.size > 5000) recent.delete(recent.keys().next().value);
      return true;
    };
  }
  const allowSearch = hourlyLimit(config.searchesPerHour);
  const allowRating = hourlyLimit(30);
  const allowForYou = hourlyLimit(40);
  const allowOpen = hourlyLimit(200);
  const allowLink = hourlyLimit(40);
  const cache = new Map();
  // The public average, kept 5 minutes so every page view doesn't ask the store.
  let summary = null;
  async function publicSummary() {
    if (!summary || Date.now() - summary.at > 300_000) {
      const s = await db.ratingSummary(0);
      const showAfter = config.ratingsShowAfter ?? 10;
      summary = { at: Date.now(), data: { count: s.count, avg: s.count >= showAfter ? Math.round(s.avg * 10) / 10 : null } };
    }
    return summary.data;
  }
  // Approved reviews for the website, kept a minute so every page view doesn't ask the store.
  let reviewList = null;
  async function publicReviews() {
    if (!reviewList || Date.now() - reviewList.at > 60_000) {
      const [list, s] = await Promise.all([db.reviews('approved', 24), db.reviewSummary()]);
      reviewList = { at: Date.now(), data: {
        count: s.count, avg: s.count >= 3 ? Math.round(s.avg * 10) / 10 : null,
        reviews: list.map(r => ({ name: r.name, stars: r.stars, text: r.text, at: r.updated }))
      } };
    }
    return reviewList.data;
  }
  const oneLine = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  async function cached(source, image, opts) {
    const key = source.name + ':' + crypto.createHash('sha1').update(image + JSON.stringify(opts)).digest('hex');
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.data;
    const data = await source.searchByImage(image, opts);
    if (data) cache.set(key, { at: Date.now(), data });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return data;
  }

  // The homepage's example: a few real photos (src/example.js), and real listings for the pieces of
  // one of them, so the example only ever shows real pieces for sale. No sign-in and no Claude: each
  // photo was read once. Free sources without a monthly limit (Shopify stores) are searched live,
  // kept 10 minutes per look and country. Sources with a monthly limit (Google Shopping) are kept
  // for EXAMPLE_KEEP_DAYS and refreshed with at most EXAMPLE_MONTHLY_SEARCHES a month; when that runs
  // out, the last listings kept are shown, however old.
  // GET /api/looks lists the photos and their pieces; GET /api/example?look=<key> searches one look.
  // Photos and tab pictures are served from /example/.
  const looks = base => LOOKS.map(L => ({
    key: L.key, label: L.label, alt: L.alt, credit: L.credit, width: L.width, height: L.height,
    photo: new URL('/' + L.photo, base).href,
    pieces: L.pieces.map(p => ({ key: p.key, label: p.label, designer: p.designer, box: p.box, thumb: new URL('/' + p.thumb, base).href }))
  }));
  const exampleCache = new Map();
  const EXAMPLE_COUNTER = '__example_searches';
  async function keptSearch(source, piece, look, opts) {
    const key = `example:${source.name}:v3:${look}:${piece.key}:${opts.country}:${opts.query}`;
    const old = await db.kept(key);
    const fresh = old && Date.now() - old.at < (config.lens?.exampleKeepDays ?? 7) * 86_400_000;
    if (fresh) return old.data;
    const monthly = config.lens?.exampleMonthly ?? 30;
    if (await db.usage(EXAMPLE_COUNTER, month()) >= monthly || (source.left && await source.left() <= 0)) return old ? old.data : null;
    await db.addUsage(EXAMPLE_COUNTER, month());
    const data = await source.searchByImage(piece.image, opts);
    if (!Array.isArray(data)) return old ? old.data : null;
    await db.keep(key, data);
    return data;
  }
  async function example(req, key, countryParam) {
    const look = LOOKS.find(L => L.key === key) || LOOKS[0];
    // The country from the page (?country=, as Shopify knows it), else Cloudflare's guess.
    const { country, currency } = shopperOf(req, { country: countryParam });
    const id = `${look.key}:${country}`;
    const hit = exampleCache.get(id);
    if (hit && Date.now() - hit.at < 10 * 60_000) return hit.data;
    const free = sources.filter(s => !s.left && !s.forUser);
    const limited = sources.filter(s => s.left && s.name === 'Google Shopping');
    const pieces = await Promise.all(look.pieces.map(async p => {
      // The same search the finder makes: the likely designer, when recognised, comes first.
      const designer = p.designer || '';
      const query = (designer && !p.query.toLowerCase().includes(designer.toLowerCase()) ? `${designer} ${p.query}` : p.query).slice(0, 100);
      const opts = { query, country, currency, designer, maxPrice: 0 };
      const lists = await Promise.all([
        ...free.map(s => cached(s, p.image, opts).catch(err => { console.error(`[example] ${s.name}: ${err.message} ${err.detail || ''}`); return FAILED; })),
        ...limited.map(s => keptSearch(s, p, look.key, opts).catch(err => { console.error(`[example] ${s.name}: ${err.message} ${err.detail || ''}`); return null; }))
      ]);
      const { deals: all } = curator.curate(mix(lists.filter(l => Array.isArray(l))), { designer });
      for (const d of all) d.approx = d.currency === currency ? d.price : approx(d.price, d.currency, currency);
      // The middle half of the prices found, new and pre-loved.
      const pre = all.filter(d => Number.isFinite(d.approx)).map(d => d.approx).sort((a, b) => a - b);
      const at = q => pre[Math.min(pre.length - 1, Math.max(0, Math.round(q * (pre.length - 1))))];
      return {
        key: p.key,
        label: p.label,
        preowned: all.filter(d => d.group === 'original').slice(0, 6),
        new: all.filter(d => d.group === 'independent' || d.group === 'new').slice(0, 6),
        range: pre.length >= 3 ? { low: at(0.25), high: at(0.75), n: pre.length } : null,
        error: lists.length > 0 && lists.every(l => l === FAILED || l === null)
      };
    }));
    const data = { country, currency, affiliate: free.some(s => s.affiliate), look: look.key, pieces };
    if (pieces.some(p => !p.error)) {
      exampleCache.set(id, { at: Date.now(), data });
      if (exampleCache.size > 60) exampleCache.delete(exampleCache.keys().next().value);
    }
    return data;
  }

  // Every POST route needs a signed token; all but /api/session need a signed-in shop customer.
  const routes = {
    async '/api/session'(user, body, ctx, req) {
      const { country, currency, rate } = shopperOf(req, body);
      return json(200, { ...await plan(user), saved: user.customerId ? await alerts.withState(user.customerId, await db.saved(user.customerId)) : [], requests: user.customerId ? await requests.news(user.customerId) : { all: 0, open: 0, fresh: 0 },
        taste: user.customerId ? await taste.brief(user.customerId) : { on: false, ready: false },
        alerts: await alerts.brief(user.customerId),
        affiliate: sources.some(s => s.affiliate), country, currency, rate });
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

    async '/api/search'(user, body, ctx, req) {
      if (badImage(body)) return json(400, { error: 'image' });
      const item = cleanAttrs(body.item);
      if (!item.category) return json(400, { error: 'item' });
      if (!allowSearch(user.customerId)) return json(429, { error: 'slow_down' });
      const { country, currency } = shopperOf(req, body);
      // The likely designer, when the photo reader recognised one, helps find the original.
      const words = s => String(s || '').replace(/[^\p{L}\p{N} '&,.-]/gu, ' ').replace(/\s+/g, ' ').trim();
      const designer = words(body.designer).slice(0, 40);
      const label = words(body.label).slice(0, 80);
      const query = (designer && !label.toLowerCase().includes(designer.toLowerCase()) ? `${designer} ${label}` : label).slice(0, 100);
      const opts = { query, country, currency, designer, maxPrice: Math.max(0, Number(body.maxPrice) || 0) };
      const active = sources.filter(s => !s.forUser || s.forUser(user));
      const errors = {};
      const [own, partner, ...lists] = await Promise.all([
        catalog.list(ctx?.waitUntil?.bind(ctx)).then(ps => matchOwn(item, ps)).catch(err => { console.error(`[search] shop products: ${err.message}`); return []; }),
        // Matching pieces from the shops in the pilot that let PPOEESQUE show them, and members' own items.
        Promise.all([
          listings.memberDeals(item, new URL(req.url).origin).catch(err => { console.error(`[search] members' items: ${err.message}`); return []; }),
          shops.partnerDeals(item).catch(err => { console.error(`[search] pilot shops: ${err.message}`); return []; })
        ]).then(([a, b]) => [...a, ...b]),
        ...active.map(s => cached(s, body.image, opts).catch(err => {
          errors[s.name] = `${err.message} ${err.detail || ''}`.trim().slice(0, 240);
          console.error(`[search] ${s.name}: ${errors[s.name]}`);
          return FAILED;
        }))
      ]);
      // The owner's check: with ?key=<ratings key>, say what each source returned.
      const check = checkRatingsKey(new URL(req.url).searchParams.get('key'), config.tokenSecret)
        ? { sources: active.map((s, i) => ({ name: s.name, ...(lists[i] === FAILED ? { error: errors[s.name] || 'failed' }
          : lists[i] === null ? { skipped: true } : { found: lists[i].length, ...(lists[i].debug ? { debug: lists[i].debug } : {}) }) })) }
        : {};
      // The shopper's taste, when their switch is on, nudges the order within each kind of listing.
      const mine = await taste.get(user.customerId).catch(() => null);
      const { deals: all, blocked } = curator.curate(mix([...lists.filter(l => Array.isArray(l)), partner]), { designer, prefer: mine ? tasteOrder(mine) : null });
      await after(ctx, taste.noteSearch(user.customerId, item, designer));
      // approx: the price in the shopper's currency, roughly, for sorting, filtering and showing "≈".
      for (const d of all) d.approx = d.currency === currency ? d.price : approx(d.price, d.currency, currency);
      // Pre-owned and new are separate sections, each with its own places, so one never crowds out
      // the other. New starts with independent designers. Listings of unknown condition come last.
      const show = user.member ? config.memberDeals : config.freeDeals;
      const deals = [];
      let more = 0;
      for (const groups of SECTIONS) {
        const part = all.filter(d => groups.includes(d.group));
        deals.push(...part.slice(0, show));
        more += Math.max(0, Math.min(part.length, config.memberDeals) - show);
      }
      // After the answer: count the pilot shops' pieces shown, and keep one shop's products fresh.
      ctx?.waitUntil?.(Promise.all([shops.noteShown(deals), shops.housekeep()]).catch(err => console.error(`[search] pilot shops: ${err.message}`)));
      return json(200, {
        own,
        deals,
        more,
        blocked,
        // How many of the listings shown are fast fashion (always last), and whether it is shown at all.
        highStreet: deals.filter(d => d.highStreet).length,
        fastFashion,
        dealsError: lists.length > 0 && lists.every(l => l === FAILED),
        links: searchLinks(query || item.category, country),
        // Set when every source searched only shows listings that ship to the shopper's country.
        shipsTo: active.length && active.every(s => s.shipsTo) ? country : '',
        member: user.member,
        country,
        currency,
        ...check
      });
    },

    // The phone app's sign-in: a fresh shop token from the app sign-in page becomes an app token.
    // Only shop tokens can be swapped, so the app asks the shop again when its token runs out.
    async '/api/app-token'(user) {
      if (user.app) return json(400, { error: 'session' });
      return json(200, { token: makeAppToken(user.customerId, user.member, config.tokenSecret, Math.floor(now().getTime() / 1000)), days: Math.round(config.appTokenTtl / 86400) });
    },

    // A shopper's 1 to 5 rating of one photo search, with an optional note.
    async '/api/rate'(user, body) {
      const stars = Number(body.stars), search = String(body.search || '');
      if (!Number.isInteger(stars) || stars < 1 || stars > 5 || !/^[a-z0-9]{8,40}$/.test(search)) return json(400, { error: 'rating' });
      if (!allowRating(user.customerId)) return json(429, { error: 'slow_down' });
      const note = String(body.note || '').replace(/[\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500);
      await db.rate(user.customerId, search, stars, note, user.member, body.found === true);
      summary = null;
      return json(200, { ok: true });
    },

    // A written review for the website. It shows once the owner approves it on the ratings page.
    async '/api/review'(user, body) {
      const stars = Number(body.stars);
      const text = String(body.text || '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, 800);
      const name = oneLine(body.name, 40);
      if (!Number.isInteger(stars) || stars < 1 || stars > 5) return json(400, { error: 'stars' });
      if (text.length < 10) return json(400, { error: 'text' });
      if (!name) return json(400, { error: 'name' });
      if (!allowRating(user.customerId)) return json(429, { error: 'slow_down' });
      await db.putReview(user.customerId, name, stars, text);
      reviewList = null;
      return json(200, { review: await db.myReview(user.customerId) });
    },
    async '/api/my-review'(user) {
      return json(200, { review: await db.myReview(user.customerId) });
    },

    // "Ask our shops": ask for a piece, see the offers, close a request.
    async '/api/listings'(user, body, ctx, req) {
      return listings.member(user, body, { origin: new URL(req.url).origin, country: shopperOf(req, body).country });
    },
    async '/api/requests'(user, body, ctx, req) {
      return requests.buyer(user, body, { origin: new URL(req.url).origin, country: shopperOf(req, body).country });
    },

    // Taste learning: the card, its switch, the pieces picked for the shopper, and what they open.
    async '/api/taste'(user, body, ctx, req) {
      if (body.action === 'open' && !allowOpen(user.customerId)) return json(200, { ok: true });
      if (body.action === 'foryou' && !allowForYou(user.customerId)) return json(429, { error: 'slow_down' });
      const r = await taste.api(user, body, req);
      return json(r.status, r.data);
    },

    async '/api/saved'(user, body, ctx, req) {
      const { action, deal, id } = body;
      if (action === 'add') {
        const d = cleanDeal(deal);
        if (!d) return json(400, { error: 'deal' });
        if (await db.savedCount(user.customerId) >= 200) return json(400, { error: 'too_many' });
        await db.save(user.customerId, d);
        // Every saved piece is watched for a lower price (alerts.js), unless alerts are off.
        await alerts.noteSave(user.customerId, d, shopperOf(req, body).country);
        await taste.noteSave(user.customerId, { ...d, group: deal?.group }, body.item);
      } else if (action === 'remove' && typeof id === 'string') {
        await db.unsave(user.customerId, id.slice(0, 120));
        await alerts.noteUnsave(user.customerId, id.slice(0, 120));
      } else return json(400, { error: 'action' });
      return json(200, { saved: await alerts.withState(user.customerId, await db.saved(user.customerId)) });
    },

    // Price alerts: the list (opening it marks them seen), the switch, removing one.
    async '/api/alerts'(user, body) {
      // action "email": turn price alert emails on (with the signed account email) or off.
      if (body.action === 'email') {
        const bad = await mailer.setPrefs(user, body);
        if (bad) return json(bad.status, bad.data);
      }
      const r = await alerts.api(user, body.action === 'email' ? { action: 'list', markSeen: false } : body);
      return json(r.status, r.status === 200 ? { ...r.data, email: await mailer.brief(user.customerId) } : r.data);
    },

    // Paste a link: the picture of an Instagram, TikTok or Pinterest post, or of a shop's page, which
    // the finder then searches like an uploaded photo. Signed-in shoppers only, so it isn't a free proxy.
    async '/api/from-link'(user, body) {
      if (!allowLink(user.customerId)) return json(429, { error: 'slow_down' });
      try {
        const got = await linkImage.resolve(String(body.url || '').trim().slice(0, 2000));
        return json(200, { image: `data:${got.type};base64,${got.data}`, title: got.title, site: got.site, from: got.from });
      } catch (err) {
        const code = ['link', 'no_image', 'blocked', 'too_big', 'not_found'].includes(err.code) ? err.code : 'fetch';
        if (code === 'fetch') console.error(`[from-link] ${err.message}`);
        return json(code === 'link' ? 400 : 422, { error: code, site: err.site || '' });
      }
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
    return route(user, body, ctx, req);
  }

  return {
    async fetch(req, ctx) {
      const url = new URL(req.url), { pathname, searchParams } = url;
      if (!apiBase) apiBase = url.origin;
      // Shops' own finders (any website may ask; shops.js decides per shop) and the owner's shops page.
      if (pathname.startsWith('/api/embed/') || pathname.startsWith('/shops/admin')) {
        const res = await shops.handle(req, url, ctx);
        if (res) return res;
      }
      if (pathname.startsWith('/api/')) {
        // Only the shop's own pages may call the API from a browser.
        const origin = req.headers.get('origin');
        const cors = origin && config.allowedOrigins.includes(origin)
          ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Max-Age': '600' }
          : {};
        let res;
        try {
          if (req.method === 'OPTIONS') res = new Response(null, { status: 204 });
          // The average rating, for showing on the site: no sign-in needed.
          else if (pathname === '/api/rating-summary' && req.method === 'GET') res = json(200, await publicSummary());
          // Approved reviews for the website: no sign-in needed. Browsers may keep them a minute.
          else if (pathname === '/api/reviews' && req.method === 'GET') { res = json(200, await publicReviews()); res.headers.set('Cache-Control', 'public, max-age=60'); }
          // The homepage's live example: no sign-in needed. Browsers may keep it 5 minutes.
          else if (pathname === '/api/example' && req.method === 'GET') { res = json(200, await example(req, searchParams.get('look'), searchParams.get('country'))); res.headers.set('Cache-Control', 'public, max-age=300'); }
          // Trending now: the trends, and one trend's pieces. No sign-in needed. Prices are at most
          // 9 minutes old here and browsers may keep them a minute: 10 at most, as Shopify asks.
          else if (pathname === '/api/trends' && req.method === 'GET') { res = json(200, edit.list()); res.headers.set('Cache-Control', 'public, max-age=600'); }
          else if (pathname.startsWith('/api/trends/') && req.method === 'GET') {
            const data = await edit.trend(req, pathname.slice('/api/trends/'.length), searchParams.get('country'));
            res = data ? json(200, data) : json(404, { error: 'not_found' });
            if (data && !data.error) res.headers.set('Cache-Control', 'public, max-age=60');
          }
          else if (pathname.startsWith('/api/shops/')) res = await shops.api(req, pathname, ctx);
          // Members' items for sale: the list, one item and its photos. No sign-in needed to look.
          else if (pathname === '/api/listings' && req.method === 'GET') { res = await listings.browse(url.origin, searchParams); res.headers.set('Cache-Control', 'public, max-age=30'); }
          else if (pathname.startsWith('/api/listings/photo/') && req.method === 'GET') res = await listings.photo(pathname, searchParams.get('k'));
          else if (pathname.startsWith('/api/sellers/') && pathname.endsWith('/photo') && req.method === 'GET') res = await listings.sellerPhoto(decodeURIComponent(pathname.slice('/api/sellers/'.length, -'/photo'.length)), searchParams.get('k'));
          else if (pathname.startsWith('/api/listings/') && req.method === 'GET') res = await listings.one(url.origin, pathname.slice('/api/listings/'.length), searchParams.get('k'));
          // The picture of a requested piece, for the shopper, the shops and the owner.
          else if (pathname.startsWith('/api/requests/photo/') && req.method === 'GET') res = await requests.photo(pathname);
          else if (pathname === '/api/looks' && req.method === 'GET') { res = json(200, { looks: looks(req.url) }); res.headers.set('Cache-Control', 'public, max-age=3600'); }
          else res = await api(req, pathname, ctx);
        } catch (err) {
          console.error(`[api] ${pathname}: ${err.stack || err.message}`);
          res = json(500, { error: 'server' });
        }
        for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
        return res;
      }
      // The owner's private ratings page. Its link holds a key made from TOKEN_SECRET.
      if (pathname === '/ratings') {
        if (!checkRatingsKey(searchParams.get('key'), config.tokenSecret)) return json(404, { error: 'not_found' });
        const month = new Date(now().getFullYear(), now().getMonth(), 1).getTime();
        const [all, thisMonth, recent, pending, approved, hidden] = await Promise.all([db.ratingSummary(0), db.ratingSummary(month), db.recentRatings(200),
          db.reviews('pending', 100), db.reviews('approved', 100), db.reviews('hidden', 50)]);
        return new Response(ratingsPage(all, thisMonth, recent, { pending, approved, hidden, key: searchParams.get('key') }), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
      }
      // Approve or hide a review, from the buttons on the ratings page.
      if (pathname === '/ratings/review' && req.method === 'POST') {
        const key = searchParams.get('key');
        if (!checkRatingsKey(key, config.tokenSecret)) return json(404, { error: 'not_found' });
        const form = new URLSearchParams(await req.text().catch(() => ''));
        const status = form.get('status'), customer = String(form.get('customer') || '').slice(0, 40);
        if (['approved', 'hidden', 'pending'].includes(status) && customer) { await db.setReview(customer, status); reviewList = null; }
        return new Response(null, { status: 303, headers: { Location: `/ratings?key=${encodeURIComponent(key)}#reviews`, 'Cache-Control': 'no-store' } });
      }
      // The owner's check of price alerts: runs one round of checks now and says what it found.
      if (pathname === '/alerts/run') {
        if (!checkRatingsKey(searchParams.get('key'), config.tokenSecret)) return json(404, { error: 'not_found' });
        const ran = await alerts.run({ batch: Math.min(25, Math.max(1, Number(searchParams.get('n')) || 12)) });
        return json(200, { ...ran, mail: await mailer.run(), ...await db.alertTotals() });
      }
      // "Stop these emails" in a price alert email (and mail apps' one-click unsubscribe).
      if (pathname === '/alerts/unsubscribe' && (req.method === 'GET' || req.method === 'POST')) {
        return mailer.unsubscribe(req.method, searchParams.get('c'), searchParams.get('k'));
      }
      if (pathname === '/health') {
        const photoSearch = budget && await budget.paused() ? 'paused for this month' : 'on';
        // Loads the shop's products in the background if they are missing or old.
        const loading = catalog.list(ctx?.waitUntil?.bind(ctx)).catch(() => {});
        ctx?.waitUntil?.(loading);
        return json(200, { ok: true, mock: config.mock, shopProducts: catalog.size(), shopProductsError: catalog.lastError?.() || undefined, photoSearch, emailAlerts: mailer.ready ? 'on' : 'off (RESEND_API_KEY not set)', missingSettings: missingSettings(config),
          // Which outside shops are switched on (their keys are set), and who gets each.
          sources: await Promise.all(sources.map(async s => ({ name: s.name, for: s.forUser ? (config.lens.forAll ? 'everyone' : 'members') : 'everyone', ...(s.affiliate ? { commission: true } : {}), ...(s.left ? { leftThisMonth: await s.left().catch(() => undefined) } : {}) }))) });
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
    },

    /** The hourly schedule (Cloudflare Cron Trigger; server.js on Node): one round of price checks, then alert emails. */
    async scheduled() {
      let ran = null, mail = null;
      try { ran = await alerts.run(); } catch (err) { console.error(`[alerts] ${err.message}`); }
      try { mail = await mailer.run(); } catch (err) { console.error(`[mail] ${err.message}`); }
      return { ...ran, mail };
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
<div id="ppq-finder" data-api="" data-token="${token}"${anon ? '' : ` data-email="shopper@example.com" data-email-sig="${mailSig(1001, 'shopper@example.com', config.tokenSecret)}"`} data-login="#login" data-membership="#membership" data-currency="EUR" data-source="${['members', 'off'].includes(q.get('source')) ? q.get('source') : 'all'}"></div>
<div data-ppq-foryou hidden style="margin-top:96px"></div></main>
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
    designer: typeof d.designer === 'string' ? d.designer.slice(0, 40) : '',
    off: Math.max(0, Math.min(99, Math.round(Number(d.off) || 0))), condition: String(d.condition || '').slice(0, 60),
    image: https(d.image), url: https(d.url)
  };
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** The owner's ratings page: averages, how many of each score, and the latest ratings with notes. */
export function ratingsPage(all, month, recent, rv = { pending: [], approved: [], hidden: [], key: '' }) {
  const avg = s => (s.count ? s.avg.toFixed(1) : '–');
  const bars = s => [5, 4, 3, 2, 1].map(n => {
    const c = s.dist[n - 1], pct = s.count ? Math.round((c / s.count) * 100) : 0;
    return `<div class="bar"><span>${n}</span><i><b style="width:${pct}%"></b></i><span>${c}</span></div>`;
  }).join('');
  const date = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
  const rows = recent.map(r => `<tr><td>${esc(date(r.created))}</td><td class="n">${esc(r.stars)}</td><td>${r.note ? esc(r.note) : '<span class="m">No note</span>'}</td><td class="m">${r.member ? 'Member' : 'Free'}${r.found ? '' : ' · no results'}</td></tr>`).join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Ratings · PPOEESQUE</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:-apple-system,'Helvetica Neue',Arial,sans-serif;color:#000;-webkit-font-smoothing:antialiased}main{max-width:1000px;margin:0 auto;padding:40px 20px 80px}
header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid #000;padding-bottom:14px;font-size:12px;letter-spacing:.2em;text-transform:uppercase;font-weight:500}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:40px;margin:40px 0 56px}.k{font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:#6f6f6f;margin:0 0 8px}
.big{font-size:72px;letter-spacing:-.04em;line-height:1;margin:0}.big small{font-size:22px;color:#6f6f6f;letter-spacing:0}.count{color:#6f6f6f;margin:8px 0 20px}
.bar{display:grid;grid-template-columns:16px 1fr 36px;gap:10px;align-items:center;font-size:13px;margin:6px 0}.bar i{height:8px;background:#eee;display:block}.bar b{display:block;height:100%;background:#000}.bar span:last-child{text-align:right;color:#6f6f6f}
h2{font-size:11px;letter-spacing:.16em;text-transform:uppercase;font-weight:500;border-top:1px solid #000;padding-top:14px}table{width:100%;border-collapse:collapse;font-size:14px}td{border-bottom:1px solid #e4e4e4;padding:12px 8px 12px 0;vertical-align:top}td.n{font-weight:600;font-size:16px}.m{color:#6f6f6f;font-size:12px}td:first-child{white-space:nowrap;color:#6f6f6f;font-size:12px}h2{margin-top:48px}.acts{white-space:nowrap}.acts form{display:inline}.acts button{font:inherit;font-size:11px;letter-spacing:.14em;text-transform:uppercase;padding:10px 14px;margin:0 6px 6px 0;border:1px solid #000;background:#fff;color:#000;cursor:pointer}.acts button:hover{background:#000;color:#fff}</style></head>
<body><main><header><span>PPOEESQUE · Ratings</span><span><a href="/shops/admin?key=${esc(encodeURIComponent(rv.key || ''))}" style="color:inherit">Shops</a></span></header>
<div class="grid"><section><p class="k">All time</p><p class="big">${avg(all)}<small> / 5</small></p><p class="count">${all.count} rating${all.count === 1 ? '' : 's'}</p>${bars(all)}</section>
<section><p class="k">This month</p><p class="big">${avg(month)}<small> / 5</small></p><p class="count">${month.count} rating${month.count === 1 ? '' : 's'}</p>${bars(month)}</section></div>
<h2 id="reviews">Reviews waiting (${rv.pending.length})</h2><p class="m">Approve to show a review on the website. Hide spam, abuse and personal details only: by EU consumer rules, bad reviews must be shown like good ones.</p>${reviewRows(rv.pending, rv.key, ['approved', 'hidden'])}
<h2>Reviews on the website (${rv.approved.length})</h2>${reviewRows(rv.approved, rv.key, ['hidden'])}
${rv.hidden.length ? `<h2>Hidden reviews (${rv.hidden.length})</h2>${reviewRows(rv.hidden, rv.key, ['approved'])}` : ''}
<h2>Latest ratings</h2>${recent.length ? `<table>${rows}</table>` : '<p class="m">No ratings yet. They appear here as soon as shoppers rate a search.</p>'}
</main></body></html>`;
  function reviewRows(list, key, actions) {
    if (!list.length) return '<p class="m">None.</p>';
    const label = { approved: 'Approve', hidden: 'Hide', pending: 'Back to waiting' };
    return `<table>${list.map(r => `<tr><td>${esc(date(r.updated))}</td><td class="n">${esc(r.stars)}</td><td><b>${esc(r.name)}</b><br>${esc(r.text).replace(/\n/g, '<br>')}</td><td class="acts">${actions.map(a => `<form method="post" action="/ratings/review?key=${esc(encodeURIComponent(key || ''))}"><input type="hidden" name="customer" value="${esc(r.customer)}"><input type="hidden" name="status" value="${a}"><button type="submit">${label[a]}</button></form>`).join('')}</td></tr>`).join('')}</table>`;
  }
}

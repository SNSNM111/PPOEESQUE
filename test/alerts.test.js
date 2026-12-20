import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken, ratingsKey } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';
import { samePiece, words } from '../src/alerts.js';
import { previewOf, safeLink } from '../src/linkimage.js';

// Price alerts on saved pieces, and pasting a link instead of uploading a photo.

const SECRET = 's3cret', KEY = ratingsKey(SECRET);
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 365 * 86400, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com'], shopDomain: 'ppoeesque.com', apiUrl: 'https://api.example',
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: [], blockedBrands: [], shops: { enabled: true, monthly: 3, visitorDaily: 2, maxProducts: 500, refreshHours: 24 }
};
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD';
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000154a24f5d0000000049454e44ae426082'.repeat(4), 'hex');

// A stand-in for Shopify's catalogue: today's prices, and listings found by words.
const shop = { prices: new Map(), found: [], lookups: 0, searches: 0 };
const catalogSource = {
  name: 'Shopify stores',
  searchByImage: async () => [],
  lookup: async ids => { shop.lookups++; return new Map(ids.filter(id => shop.prices.has(id)).map(id => [id, shop.prices.get(id)])); },
  searchByText: async (q, { condition }) => { shop.searches++; return shop.found.filter(d => (d.condition === 'Pre-owned') === (condition === 'secondhand')); }
};

// A stand-in for the web, for pasted links.
const web = new Map();
async function fakeFetch(url, opts = {}) {
  const u = String(url);
  if (!web.has(u)) {
    if (u.startsWith('http://127.0.0.1') || u.startsWith('http://localhost')) return fetch(url, opts);
    return new Response('not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  }
  const page = web.get(u);
  if (page.location) return new Response(null, { status: 302, headers: { Location: page.location } });
  return new Response(page.body, { status: page.status || 200, headers: { 'Content-Type': page.type } });
}

let server, base, clock = Date.UTC(2026, 11, 20, 9);
before(async () => {
  const db = openDb(':memory:');
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const app = createApp({ config, db, vision, sources: [catalogSource], catalog, fetchImpl: fakeFetch, now: () => new Date(clock) });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body, token) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
const form = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
const token = (id, member = false) => makeToken(id, member, SECRET, Math.floor(clock / 1000));
const run = async () => (await fetch(`${base}/alerts/run?key=${KEY}`)).json();
const session = async t => (await post('/api/session', { country: 'NL' }, t)).json();
const alertsOf = async (t, body = {}) => (await post('/api/alerts', { action: 'list', ...body }, t)).json();

const BAG = { id: 'shop:ProductVariant/111', source: 'Atelier Vintage', title: 'Prada Re-Edition 2005 Nylon Shoulder Bag Black', designer: 'Prada', price: 400, currency: 'EUR',
  image: 'https://cdn.example/bag.jpg', url: 'https://atelier.example/products/re-edition?variant=111', condition: 'Pre-owned' };

test('a piece looks the same only with enough of the same telling words', () => {
  assert.deepEqual(words('Prada Re-Edition 2005 nylon bag, women\'s, pre-owned'), ['prada', 're', 'edition', '2005', 'nylon', 'bag']);
  assert.equal(samePiece(BAG.title, 'PRADA Re-Edition 2005 nylon shoulder bag in black', 'Prada'), true);
  assert.equal(samePiece(BAG.title, 'Prada Re-Edition 2000 nylon mini bag pink', 'Prada'), false);
  assert.equal(samePiece(BAG.title, 'Re-Edition 2005 nylon shoulder bag black (dupe)', 'Prada'), false, 'the designer has to be there');
  assert.equal(samePiece('Black bag', 'Black bag', ''), false, 'too few words to tell');
});

test('saving a piece watches its price; a lower price shows in the alerts list', async () => {
  const SARA = token(7001);
  assert.deepEqual((await session(SARA)).alerts, { on: true, fresh: 0 });
  assert.equal((await post('/api/saved', { action: 'add', deal: BAG, country: 'NL' }, SARA)).status, 200);

  // Today: the same listing is 20% cheaper; another shop has it for less than before but more than
  // that; an unrelated piece is cheaper still and is left out.
  shop.prices.set(BAG.id, { price: 320, currency: 'EUR', was: 400, available: true });
  shop.found = [
    { id: 'shop:ProductVariant/222', source: 'Other Shop', title: 'Prada Re-Edition 2005 nylon shoulder bag black', price: 340, currency: 'EUR', url: 'https://other.example/p/1', condition: 'Pre-owned' },
    { id: 'shop:ProductVariant/333', source: 'Cheap Shop', title: 'Nylon shoulder bag black', price: 40, currency: 'EUR', url: 'https://cheap.example/p/1', condition: 'New' }
  ];
  const r = await run();
  assert.equal(r.checked, 1);
  assert.equal(r.told, 1);
  const s = await session(SARA);
  assert.equal(s.alerts.fresh, 1);
  assert.equal(s.saved[0].now, 320, 'the saved piece shows today\'s price');
  const list = await alertsOf(SARA);
  assert.equal(list.watching, 1);
  assert.equal(list.alerts.length, 1);
  assert.equal(list.alerts[0].kind, 'drop');
  assert.equal(list.alerts[0].price, 320);
  assert.equal(list.alerts[0].was, 400);
  assert.equal(list.alerts[0].fresh, true);
  assert.equal(list.alerts[0].url, BAG.url);
  assert.equal((await session(SARA)).alerts.fresh, 0, 'opening the list marks them seen');

  // Checked again only after 20 hours, and the same price isn't told twice.
  assert.equal((await run()).checked, 0);
  clock += 21 * 3_600_000;
  assert.deepEqual(await run(), { checked: 1, told: 0, watched: 1, shoppers: 1, alerts: 1, emailShoppers: 0, mail: { sent: 0, ready: false } });

  // Next day: another shop has it for much less.
  clock += 21 * 3_600_000;
  shop.found[0].price = 260;
  assert.equal((await run()).told, 1);
  const again = await alertsOf(SARA);
  assert.equal(again.alerts[0].kind, 'cheaper');
  assert.equal(again.alerts[0].price, 260);
  assert.equal(again.alerts[0].source, 'Other Shop');
  assert.equal(again.alerts[0].was, 320, 'compared with the last price we told them');

  // Sold out at the first shop: the saved piece says so.
  clock += 21 * 3_600_000;
  shop.prices.set(BAG.id, { price: 320, currency: 'EUR', was: null, available: false });
  await run();
  assert.equal((await session(SARA)).saved[0].sold, true);
});

test('a matching pre-loved piece on PPOEESQUE is told at once when it goes live', async () => {
  const MILA = token(7002), TOM = token(7003);
  await post('/api/saved', { action: 'add', deal: { ...BAG, id: 'shop:ProductVariant/444', url: 'https://atelier.example/products/re-edition?variant=444' }, country: 'NL' }, MILA);
  await post('/api/listings', { action: 'save_profile', handle: 'tom.archive', country: 'NL' }, TOM);
  const add = await (await post('/api/listings', { action: 'add', designer: 'Prada', title: 'Re-Edition 2005 nylon shoulder bag, black', type: 'bag', color: 'black', who: 'women', size: '',
    cond: 'very_good', price: '210', from: 'NL', note: '', confirm: true, photos: [JPEG] }, TOM)).json();
  const id = add.items?.[0]?.id;
  assert.ok(id, JSON.stringify(add));
  assert.equal((await alertsOf(MILA, { markSeen: false })).alerts.length, 0, 'nothing while it waits for the owner');
  await form(`/shops/admin/listing?key=${KEY}`, { item: id, action: 'approve' });
  const list = await alertsOf(MILA);
  assert.equal(list.alerts.length, 1);
  assert.equal(list.alerts[0].kind, 'preloved');
  assert.equal(list.alerts[0].price, 210);
  assert.equal(list.alerts[0].url, `https://ppoeesque.com/?view=preloved#item=${id}`);
  assert.equal(list.alerts[0].image, `https://api.example/api/listings/photo/${id}/0`);
  assert.equal(list.alerts[0].source, 'PPOEESQUE pre-loved');
  assert.doesNotMatch(JSON.stringify(list), /tom/i, 'the seller stays private');

  // Someone who saved the pre-loved piece itself hears when the seller lowers its price.
  const ANA = token(7004);
  const page = await (await fetch(`${base}/api/listings/${id}`)).json();
  const deal = { id: `member:${id}`, source: 'PPOEESQUE', title: 'Prada Re-Edition 2005 nylon shoulder bag, black', price: 210, currency: 'EUR', url: `https://ppoeesque.com/?view=preloved#item=${id}`, image: null };
  assert.ok(page);
  await post('/api/saved', { action: 'add', deal, country: 'NL' }, ANA);
  await post('/api/listings', { action: 'price', id, price: '180' }, TOM);
  const ana = await alertsOf(ANA);
  assert.equal(ana.alerts.length, 1);
  assert.equal(ana.alerts[0].kind, 'drop');
  assert.equal(ana.alerts[0].price, 180);
});

test('alerts can be switched off, and removing a saved piece removes its alerts', async () => {
  const SARA = token(7001);
  let list = await (await post('/api/alerts', { action: 'switch', on: false }, SARA)).json();
  assert.equal(list.on, false);
  assert.deepEqual(list.alerts, []);
  assert.deepEqual((await session(SARA)).alerts, { on: false, fresh: 0 });
  clock += 21 * 3_600_000;
  shop.lookups = 0;
  const r = await run();
  assert.ok(!(await alertsOf(SARA)).alerts.length);
  list = await (await post('/api/alerts', { action: 'switch', on: true }, SARA)).json();
  assert.equal(list.on, true);
  assert.ok(list.alerts.length >= 2);
  const n = list.alerts[0].n;
  list = await (await post('/api/alerts', { action: 'remove', n }, SARA)).json();
  assert.ok(!list.alerts.some(a => a.n === n));
  await post('/api/saved', { action: 'remove', id: BAG.id }, SARA);
  list = await alertsOf(SARA);
  assert.equal(list.watching, 0);
  assert.equal(list.alerts.length, 0);
  assert.equal((await post('/api/alerts', { action: 'nope' }, SARA)).status, 400);
  assert.equal((await post('/api/alerts', { action: 'list' })).status, 401);
  assert.equal((await fetch(`${base}/alerts/run?key=wrong`)).status, 404);
  assert.ok(r.checked >= 0);
});

test('a link\'s preview picture: meta tags in any order, relative addresses, entities', () => {
  const p = previewOf(`<html><head><title>Look &amp; feel</title><meta content="/img/look.jpg?a=1&amp;b=2" property="og:image"><meta property="og:site_name" content="Some Shop"></head>`, 'https://shop.example/p/1');
  assert.deepEqual(p, { image: 'https://shop.example/img/look.jpg?a=1&b=2', title: 'Look & feel', site: 'Some Shop' });
  assert.equal(previewOf('<meta name="twitter:image" content="https://cdn.example/t.png">', 'https://x.example').image, 'https://cdn.example/t.png');
  assert.equal(previewOf('<p>no picture</p>', 'https://x.example').image, null);
  for (const bad of ['http://localhost/x', 'http://127.0.0.1/x', 'http://[::1]/x', 'file:///etc/passwd', 'http://printer.local/', 'https://a.example:8443/', 'https://user:pw@a.example/'])
    assert.equal(safeLink(bad), null, bad);
  assert.equal(safeLink('instagram.com/p/abc')?.href, 'https://instagram.com/p/abc');
});

test('pasting a link: a shop page, TikTok, Pinterest, a picture; Instagram\'s sign-in page says so', async () => {
  const T = token(7010);
  web.set('https://shop.example/products/dress', { type: 'text/html; charset=utf-8', body: '<head><meta property="og:image" content="https://cdn.example/dress.png"><meta property="og:title" content="Silk dress"></head>' });
  web.set('https://cdn.example/dress.png', { type: 'image/png', body: PNG });
  let r = await post('/api/from-link', { url: 'https://shop.example/products/dress' }, T);
  let d = await r.json();
  assert.equal(r.status, 200, JSON.stringify(d));
  assert.match(d.image, /^data:image\/png;base64,iVBOR/);
  assert.equal(d.title, 'Silk dress');
  assert.equal(d.from, 'page');

  // TikTok: the cover from its public oEmbed.
  const tt = 'https://www.tiktok.com/@someone/video/123';
  web.set(`https://www.tiktok.com/oembed?url=${encodeURIComponent(tt)}`, { type: 'application/json', body: JSON.stringify({ thumbnail_url: 'https://p16.tiktokcdn.example/cover.png', title: 'outfit check' }) });
  web.set('https://p16.tiktokcdn.example/cover.png', { type: 'image/png', body: PNG });
  d = await (await post('/api/from-link', { url: tt }, T)).json();
  assert.equal(d.from, 'tiktok');
  assert.equal(d.site, 'TikTok');

  // A short link that redirects to a Pinterest pin.
  web.set('https://pin.it/abc', { location: 'https://www.pinterest.com/pin/99/' });
  web.set('https://www.pinterest.com/pin/99/', { type: 'text/html', body: '<meta property="og:image" content="https://i.pinimg.example/99.png">' });
  web.set('https://i.pinimg.example/99.png', { type: 'image/png', body: PNG });
  d = await (await post('/api/from-link', { url: 'https://pin.it/abc' }, T)).json();
  assert.equal(d.from, 'pinterest');

  // A link straight to a picture.
  d = await (await post('/api/from-link', { url: 'https://cdn.example/dress.png' }, T)).json();
  assert.match(d.image, /^data:image\/png;base64,/);

  // Instagram sends a sign-in page instead of the post.
  web.set('https://www.instagram.com/p/XYZ/', { location: 'https://www.instagram.com/accounts/login/?next=/p/XYZ/' });
  web.set('https://www.instagram.com/accounts/login/?next=/p/XYZ/', { type: 'text/html', body: '<meta property="og:image" content="https://static.cdninstagram.com/rsrc.php/logo.png">' });
  r = await post('/api/from-link', { url: 'https://www.instagram.com/p/XYZ/' }, T);
  assert.equal(r.status, 422);
  assert.deepEqual(await r.json(), { error: 'blocked', site: 'Instagram' });

  // A page without a picture, a redirect to a private address, nonsense, and no sign-in.
  web.set('https://blog.example/post', { type: 'text/html', body: '<p>words only</p>' });
  assert.equal((await (await post('/api/from-link', { url: 'https://blog.example/post' }, T)).json()).error, 'no_image');
  web.set('https://evil.example/go', { location: 'http://127.0.0.1:1/secret' });
  assert.equal((await (await post('/api/from-link', { url: 'https://evil.example/go' }, T)).json()).error, 'link');
  assert.equal((await post('/api/from-link', { url: 'not a link' }, T)).status, 400);
  assert.equal((await post('/api/from-link', { url: 'https://shop.example/products/dress' })).status, 401);
});

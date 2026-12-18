import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken, ratingsKey } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';
import { cleanDomain } from '../src/shops.js';

// PPOEESQUE for shops: a shop joins, the owner approves it, its products are read and tagged,
// and its own finder searches only its pieces, within its limits.

const SECRET = 's3cret', KEY = ratingsKey(SECRET);
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 3600, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com'], shopDomain: 'ppoeesque.com',
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: [], blockedBrands: [], shops: { enabled: true, monthly: 3, visitorDaily: 2, maxProducts: 500, refreshHours: 24 }
};
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD';
const product = (id, title, { available = true, price = '120.00' } = {}) => ({ id, handle: `p-${id}`, title, vendor: 'Atelier Nine', product_type: '', body_html: '<p>Made in Antwerp.</p>', updated_at: '2026-11-01',
  variants: [{ price, available }], images: [{ src: `https://cdn.shopify.com/s/files/${id}.jpg` }], options: [] });
// The mock photo reader finds a black blazer, light-blue jeans and a red bag.
const PRODUCTS = [product(1, 'Black tailored blazer'), product(2, 'Light blue flare jeans'), product(3, 'Red leather shoulder bag'), product(4, 'Ceramic vase'), product(5, 'Black wool blazer, sold', { available: false })];
const fetched = [];
const fetchImpl = async url => {
  const u = new URL(url);
  fetched.push(u.host + u.pathname);
  const ok = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json; charset=utf-8' } });
  if (u.host === 'atelier-nine.com' && u.pathname === '/meta.json') return ok({ name: 'Atelier Nine', currency: 'GBP', domain: 'atelier-nine.com', myshopify_domain: 'atelier-nine.myshopify.com', published_products_count: 5 });
  if (u.host === 'atelier-nine.com' && u.pathname === '/products.json') return ok({ products: PRODUCTS });
  // A site that says it is another shop, and an old address that Shopify sends on to the shop's main one.
  if (u.host === 'copycat.com' && u.pathname === '/meta.json') return ok({ name: 'Atelier Nine', currency: 'EUR', domain: 'atelier-nine.com', myshopify_domain: 'copycat.myshopify.com', published_products_count: 2 });
  if (u.host === 'old-name.myshopify.com' && u.pathname === '/meta.json') {
    const res = ok({ name: 'Atelier Ten', currency: 'EUR', domain: 'atelier-ten.com', myshopify_domain: 'old-name.myshopify.com', published_products_count: 2 });
    Object.defineProperty(res, 'url', { value: 'https://www.atelier-ten.com/meta.json' });
    return res;
  }
  return new Response('<html>Not found</html>', { status: 404, headers: { 'content-type': 'text/html' } });
};
let server, base, shop, noClothes = false;

before(async () => {
  const db = openDb(':memory:', { fetchImpl });
  const vision = createMockVision();
  const detect = vision.detect;
  vision.detect = async (...args) => (noClothes ? { note: 'No clothes in this photo.', items: [] } : detect(...args));
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const app = createApp({ config, db, vision, sources: [], catalog, fetchImpl });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body || {}) });
const form = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
const find = (origin, extra = {}, ip = '10.0.0.1') => post('/api/embed/find', { shop: shop.id, image: JPEG, width: 800, height: 1000, ...extra }, { ...(origin ? { Origin: origin } : {}), 'x-forwarded-for': ip });
const me = async () => (await post('/api/shops/me', { id: shop.id, key: shop.key })).json();

test('a web address as typed becomes a bare host', () => {
  assert.equal(cleanDomain('https://www.Atelier-Nine.com/collections/all?x=1'), 'atelier-nine.com');
  assert.equal(cleanDomain('atelier-nine.myshopify.com'), 'atelier-nine.myshopify.com');
  for (const bad of ['', 'localhost', 'http://127.0.0.1', 'shop', 'https://10.0.0.8/x', 'router.local', 'a b.com']) assert.equal(cleanDomain(bad), '', bad);
});

test('the form can check a shop address before anyone joins', async () => {
  const from = { 'x-forwarded-for': '10.9.9.1' };
  const bad = await post('/api/shops/check', { url: 'not a shop' }, from);
  assert.deepEqual([bad.status, (await bad.json()).error], [400, 'url']);
  assert.deepEqual(await (await post('/api/shops/check', { url: 'not-shopify.com' }, from)).json(), { found: false });
  const r = await (await post('/api/shops/check', { url: 'https://www.Atelier-Nine.com/collections/all' }, from)).json();
  assert.deepEqual([r.found, r.name, r.domain, r.products, r.currency], [true, 'Atelier Nine', 'atelier-nine.com', 5, 'GBP']);
  // Three pieces in stock, with a picture, a price and a link to the shop's own product page.
  assert.deepEqual(r.pieces.map(p => p.title), ['Black tailored blazer', 'Light blue flare jeans', 'Red leather shoulder bag']);
  assert.deepEqual(r.pieces[0], { title: 'Black tailored blazer', price: 120, image: 'https://cdn.shopify.com/s/files/1.jpg', url: 'https://atelier-nine.com/products/p-1' });
  // Checking keeps nothing: the shop can still join afterwards.
  assert.equal((await post('/api/shops/me', { id: 'shp_000000000000', key: 'x' })).status, 404);
  // A visitor who keeps trying is asked to wait.
  let last;
  for (let i = 0; i < 20; i++) last = await post('/api/shops/check', { url: 'atelier-nine.com' }, { 'x-forwarded-for': '10.9.9.2' });
  assert.equal(last.status, 200);
  assert.equal((await post('/api/shops/check', { url: 'atelier-nine.com' }, { 'x-forwarded-for': '10.9.9.2' })).status, 429);
  // The check looked at a few products for its preview. Start counting again, so the tests below
  // still show that joining itself reads no products before the owner approves.
  assert.ok(fetched.includes('atelier-nine.com/products.json'));
  fetched.length = 0;
});

test('joining: the form is checked, and only Shopify shops get in', async () => {
  const ok = { name: 'Atelier Nine', url: 'https://www.atelier-nine.com/', email: 'Hello@Atelier-Nine.com', kind: 'new', listed: true };
  for (const [change, error] of [[{ name: 'A' }, 'name'], [{ email: 'nope' }, 'email'], [{ url: 'not a shop' }, 'url']]) {
    const r = await post('/api/shops/apply', { ...ok, ...change });
    assert.deepEqual([r.status, (await r.json()).error], [400, error]);
  }
  const other = await post('/api/shops/apply', { ...ok, url: 'not-shopify.com' });
  assert.deepEqual([other.status, (await other.json()).error], [422, 'not_shopify']);
  // A script that fills in the hidden field gets a polite answer and nothing is kept.
  assert.deepEqual(await (await post('/api/shops/apply', { ...ok, company: 'Spam Ltd' })).json(), { ok: true });

  const r = await post('/api/shops/apply', ok);
  assert.equal(r.status, 200);
  shop = await r.json();
  assert.match(shop.id, /^shp_[a-z0-9]{12}$/);
  assert.match(shop.key, /^[a-f0-9]{36}$/);
  assert.deepEqual([shop.domain, shop.products], ['atelier-nine.com', 5]);
  const again = await post('/api/shops/apply', { ...ok, url: 'atelier-nine.com' });
  assert.deepEqual([again.status, (await again.json()).error], [409, 'exists']);
});

test('a shop that is waiting has a dashboard, but no finder yet', async () => {
  const d = await me();
  assert.deepEqual([d.status, d.products, d.ready, d.loading, d.currency, d.listed], ['pending', 5, 0, false, 'GBP', true]);
  assert.equal((await post('/api/shops/me', { id: shop.id, key: 'wrong' })).status, 404);
  assert.deepEqual(await (await fetch(`${base}/api/embed/info?shop=${shop.id}`)).json(), { ok: false });
  assert.equal((await find('https://atelier-nine.com')).status, 404);
  assert.ok(!fetched.includes('atelier-nine.com/products.json'), 'products are not read before approval');
});

test('the owner approves on the private page, and the products are read and tagged', async () => {
  assert.equal((await fetch(`${base}/shops/admin?key=nope`)).status, 404);
  assert.equal((await fetch(`${base}/shops/admin`)).status, 404);
  const page = await (await fetch(`${base}/shops/admin?key=${KEY}`)).text();
  assert.match(page, /Waiting \(1\)/);
  assert.match(page, /atelier-nine\.com/);
  assert.match(page, /hello@atelier-nine\.com/);
  assert.equal((await form('/shops/admin/act?key=wrong', { shop: shop.id, action: 'approve' })).status, 404);
  const r = await form(`/shops/admin/act?key=${KEY}`, { shop: shop.id, action: 'approve' });
  assert.equal(r.status, 303);
  const t = await (await fetch(`${base}/shops/admin/tick?key=${KEY}&shop=${shop.id}`, { method: 'POST' })).json();
  assert.deepEqual([t.products, t.ready, t.loading], [5, 5, false]);
  const live = await (await fetch(`${base}/shops/admin?key=${KEY}`)).text();
  assert.match(live, /Live \(1\)/);
  assert.match(live, /5 products/);
  assert.ok(live.includes(`https://ppoeesque.com/?view=shops#shop=${shop.id}.${shop.key}`), 'the owner can send the shop its dashboard link');
  const d = await me();
  assert.deepEqual([d.status, d.products, d.ready, d.loading, d.searches.limit, d.visitorDaily], ['approved', 5, 5, false, 3, 2]);
  assert.equal(d.script, `${base}/embed.js`);
});

test('the shop\'s finder answers only on the shop\'s own website', async () => {
  assert.deepEqual(await (await fetch(`${base}/api/embed/info?shop=${shop.id}`)).json(), { ok: true, name: 'Atelier Nine', ready: true, open: true });
  for (const origin of ['https://evil.example', null, 'http://atelier-nine.com', 'https://ppoeesque.com']) {
    const r = await find(origin, {}, '10.9.9.9');
    assert.deepEqual([r.status, (await r.json()).error], [403, 'origin'], String(origin));
  }
  const r = await find('https://www.atelier-nine.com');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), 'https://www.atelier-nine.com');
  const out = await r.json();
  assert.deepEqual(out.items.map(i => i.label), ['Black tailored jacket', 'Light-wash flare jeans', 'Red leather shoulder bag']);
  // Each piece is matched to this shop's pieces only: for sale, fashion, and nothing else.
  assert.deepEqual(out.items.map(i => i.matches.map(m => m.title)), [['Black tailored blazer'], ['Light blue flare jeans'], ['Red leather shoulder bag']]);
  const m = out.items[0].matches[0];
  assert.deepEqual([m.url, m.price, m.currency], ['https://atelier-nine.com/products/p-1', 120, 'GBP']);
  assert.ok(m.image.startsWith('https://cdn.shopify.com/'));
  assert.ok(out.items[0].box && !('designer' in out.items[0]), 'only what the shop\'s finder shows is sent');
  assert.deepEqual([out.currency, out.left], ['GBP', 1]);
  const pre = await fetch(`${base}/api/embed/find`, { method: 'OPTIONS', headers: { Origin: 'https://atelier-nine.com', 'Access-Control-Request-Method': 'POST' } });
  assert.deepEqual([pre.status, pre.headers.get('access-control-allow-origin')], [204, 'https://atelier-nine.com']);
  assert.equal((await find('https://atelier-nine.com', { image: 'nope' }, '10.0.0.7')).status, 400);
});

test('limits: a visitor per day, and the shop per month', async () => {
  // The same visitor's second search is the last for today.
  assert.equal((await find('https://atelier-nine.myshopify.com')).status, 200);
  const third = await find('https://atelier-nine.com');
  assert.deepEqual([third.status, (await third.json()).error], [429, 'visitor_limit']);
  // Another visitor uses the shop's third and last search of the month.
  assert.equal((await find('https://atelier-nine.com', {}, '10.0.0.2')).status, 200);
  const over = await find('https://atelier-nine.com', {}, '10.0.0.3');
  assert.deepEqual([over.status, (await over.json()).error], [402, 'shop_limit']);
  const d = await me();
  assert.deepEqual([d.searches.used, d.searches.limit], [3, 3]);
  // The owner gives this shop more.
  assert.equal((await form(`/shops/admin/act?key=${KEY}`, { shop: shop.id, action: 'limit', monthly: '10' })).status, 303);
  assert.equal((await find('https://atelier-nine.com', {}, '10.0.0.3')).status, 200);
  assert.equal((await me()).searches.limit, 10);
});

test('the shop\'s dashboard on PPOEESQUE may try the finder, with the shop\'s key', async () => {
  assert.equal((await find('https://ppoeesque.com', { key: 'wrong' }, '10.0.0.4')).status, 403);
  assert.equal((await find('https://ppoeesque.com', { key: shop.key }, '10.0.0.4')).status, 200);
});

test('a listed shop\'s pieces join PPOEESQUE\'s own results, and can be taken out again', async () => {
  const token = makeToken(4242, false, SECRET);
  const search = async () => (await (await post('/api/search', { image: JPEG, item: { category: 'jeans', color: 'light blue', hex: '#a8c6e8', pattern: 'solid', styles: ['vintage'], gender: 'women' }, label: 'Light-wash flare jeans' }, { Authorization: `Bearer ${token}` })).json());
  const out = await search();
  const d = out.deals.find(x => x.partner);
  assert.ok(d, 'the shop\'s jeans are in the results');
  assert.match(d.id, new RegExp(`^partner:${shop.id}:2$`));
  assert.deepEqual([d.source, d.title, d.group, d.condition, d.currency], ['Atelier Nine', 'Light blue flare jeans', 'independent', 'New', 'GBP']);
  assert.equal(d.partner, true, 'marked as a pilot shop, so the finder labels it New and not Independent designer');
  assert.equal(d.url, 'https://atelier-nine.com/products/p-2?utm_source=ppoeesque&utm_medium=referral&utm_campaign=find-the-look');
  // Shown once on PPOEESQUE: the shop sees it on its dashboard.
  await new Promise(r => setTimeout(r, 50));
  assert.equal((await me()).shown, 1);
  // The shop mostly sells pre-owned: its pieces go with the pre-owned listings.
  const pre = await (await post('/api/shops/update', { id: shop.id, key: shop.key, kind: 'preowned' })).json();
  assert.equal(pre.kind, 'preowned');
  const p = (await search()).deals.find(x => x.partner);
  assert.deepEqual([p.group, p.condition], ['original', 'Pre-owned']);
  // The shop takes its pieces off PPOEESQUE; its own finder keeps working.
  const off = await (await post('/api/shops/update', { id: shop.id, key: shop.key, listed: false })).json();
  assert.equal(off.listed, false);
  assert.ok(!(await search()).deals.some(x => x.partner));
  assert.equal((await post('/api/shops/update', { id: shop.id, key: 'wrong', listed: true })).status, 404);
});

test('the shop can ask for its products to be read again, at most once every 10 minutes', async () => {
  const before = fetched.filter(f => f === 'atelier-nine.com/products.json').length;
  await post('/api/shops/update', { id: shop.id, key: shop.key, refresh: true });
  const d = await (await post('/api/shops/update', { id: shop.id, key: shop.key, refresh: true })).json();
  assert.equal(fetched.filter(f => f === 'atelier-nine.com/products.json').length, before, 'the list was read minutes ago, so not again');
  assert.deepEqual([d.products, d.ready], [5, 5]);
});

test('store: a product whose words change waits for tags again; one that leaves the shop is dropped', async () => {
  const list = [product(1, 'Black tailored blazer'), product(2, 'Light blue flare jeans'), product(3, 'Red leather shoulder bag')];
  const db = openDb(':memory:', { fetchImpl: async () => new Response(JSON.stringify({ products: list }), { headers: { 'content-type': 'application/json' } }) });
  assert.equal(db.addShop({ id: 'shp_test01', secret: 'k', name: 'T', domain: 't.example.com', email: 'a@b.co', currency: 'EUR', listed: true }), true);
  assert.deepEqual(await db.loadShop('shp_test01', 500), { products: 3, untagged: 3, more: false });
  const vision = createMockVision();
  assert.equal(db.putShopTags('shp_test01', [...await vision.describeProducts(db.shopUntagged('shp_test01'))]), 0);
  assert.deepEqual(db.shopProducts('shp_test01').map(p => p.attrs.category), ['blazer', 'jeans', 'bag']);
  // Stock changes (a new date, the same words) keep the tags; new words don't; a missing product goes.
  list[0] = { ...list[0], updated_at: '2026-12-01', variants: [{ price: '99.00', available: true }] };
  list[1] = product(2, 'Light blue wide jeans');
  list.pop();
  assert.deepEqual(await db.loadShop('shp_test01', 500), { products: 2, untagged: 1, more: false });
  assert.deepEqual(db.shopUntagged('shp_test01').map(p => p.title), ['Light blue wide jeans']);
  assert.deepEqual(db.shopProducts('shp_test01').map(p => [p.title, p.price]), [['Black tailored blazer', 99]]);
  // The most products read from one shop.
  assert.deepEqual(await db.loadShop('shp_test01', 1), { products: 1, untagged: 0, more: true });
  // The work lock: one at a time, and it runs out by itself.
  assert.deepEqual([db.lockShop('shp_test01', 90_000), db.lockShop('shp_test01', 90_000), db.lockShop('shp_test01', 0)], [true, false, true]);
});

test('photos without clothes are free, but not without end', async () => {
  noClothes = true;
  try {
    const before = (await me()).searches.used;
    // visitorDaily is 2: eight photos may be read in a day, however many of them show clothes.
    for (let i = 0; i < 8; i++) {
      const r = await find('https://atelier-nine.com', {}, '10.0.0.60');
      const out = await r.json();
      assert.deepEqual([r.status, out.items.length, out.left], [200, 0, 2], `photo ${i + 1}`);
    }
    const ninth = await find('https://atelier-nine.com', {}, '10.0.0.60');
    assert.deepEqual([ninth.status, (await ninth.json()).error], [429, 'visitor_limit']);
    assert.equal((await me()).searches.used, before, 'none of them counted as a search');
  } finally { noClothes = false; }
});

test('a shop is known by the address its answer came from, not by what it says about itself', async () => {
  const from = { 'x-forwarded-for': '10.0.0.70' };
  const copy = await post('/api/shops/apply', { name: 'Copycat', url: 'copycat.com', email: 'me@copycat.com' }, from);
  assert.deepEqual([copy.status, (await copy.json()).domain], [200, 'copycat.com']);
  const moved = await post('/api/shops/apply', { name: 'Atelier Ten', url: 'old-name.myshopify.com', email: 'hello@atelier-ten.com' }, from);
  assert.deepEqual([moved.status, (await moved.json()).domain], [200, 'atelier-ten.com']);
});

test('the owner can check that photo reading for shops works', async () => {
  const read = (key, body) => post(`/shops/admin/read?key=${key}`, body);
  assert.equal((await read('wrong', { image: JPEG, width: 800, height: 1000 })).status, 404);
  assert.equal((await read(KEY, { image: 'nope', width: 800, height: 1000 })).status, 400);
  const r = await read(KEY, { image: JPEG, width: 800, height: 1000 });
  const out = await r.json();
  assert.deepEqual([r.status, out.items.map(i => i.category)], [200, ['blazer', 'jeans', 'bag']]);
});

test('pausing switches the finder off; removing a shop removes its dashboard', async () => {
  assert.equal((await form(`/shops/admin/act?key=${KEY}`, { shop: shop.id, action: 'pause' })).status, 303);
  assert.equal((await find('https://atelier-nine.com', {}, '10.0.0.5')).status, 404);
  assert.match(await (await fetch(`${base}/shops/admin?key=${KEY}`)).text(), /Paused \(1\)/);
  assert.equal((await me()).status, 'paused');
  assert.equal((await form(`/shops/admin/act?key=${KEY}`, { shop: shop.id, action: 'remove' })).status, 303);
  assert.equal((await post('/api/shops/me', { id: shop.id, key: shop.key })).status, 404);
  assert.match(await (await fetch(`${base}/shops/admin?key=${KEY}`)).text(), /No live shops yet/);
});

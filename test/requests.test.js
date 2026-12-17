import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken, ratingsKey } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';

// "Ask our shops": a shopper asks for a piece, a shop in the pilot and the owner answer with a
// link, and the shopper sees the offers. A shop never learns who asked.

const SECRET = 's3cret', KEY = ratingsKey(SECRET);
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 3600, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com', 'https://my-shop.myshopify.com'], shopDomain: 'ppoeesque.com',
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: [], blockedBrands: [], shops: { enabled: true, monthly: 3, visitorDaily: 2, maxProducts: 500, refreshHours: 24 }
};
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD';
const product = (id, title) => ({ id, handle: `p-${id}`, title, vendor: 'Atelier Nine', product_type: '', body_html: '<p>Made in Antwerp.</p>', updated_at: '2026-11-01',
  variants: [{ price: '120.00', available: true }], images: [{ src: `https://cdn.shopify.com/s/files/${id}.jpg` }], options: [] });
const PRODUCTS = [product(1, 'Black tailored blazer'), product(2, 'Light blue flare jeans'), product(3, 'Red leather shoulder bag')];
const fetchImpl = async url => {
  const u = new URL(url);
  const ok = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json; charset=utf-8' } });
  if (u.host === 'atelier-nine.com' && u.pathname === '/meta.json') return ok({ name: 'Atelier Nine', currency: 'GBP', domain: 'atelier-nine.com', myshopify_domain: 'atelier-nine.myshopify.com', published_products_count: 3 });
  if (u.host === 'atelier-nine.com' && u.pathname === '/products.json') return ok({ products: PRODUCTS });
  // A product the shop added after its list was read, and one in another Shopify shop.
  if (u.host === 'atelier-nine.com' && u.pathname === '/products/new-in.js') return ok({ title: 'Silver <mesh> top', price: 8900, featured_image: '//cdn.shopify.com/s/files/new-in.jpg' });
  if (u.host === 'www.vintage-house.com' && u.pathname === '/products/archive-coat.js') return ok({ title: 'Archive wool coat, 1998', price: 45000, featured_image: 'https://cdn.shopify.com/s/files/coat.jpg' });
  return new Response('<html>Not found</html>', { status: 404, headers: { 'content-type': 'text/html' } });
};
let server, base, shop;

before(async () => {
  const db = openDb(':memory:', { fetchImpl });
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const app = createApp({ config, db, vision, sources: [], catalog, fetchImpl });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body, token) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
const form = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
const ANNA = makeToken(4101, false, SECRET), BEN = makeToken(4102, false, SECRET);
const ask = (token, extra = {}) => post('/api/requests', { action: 'add', label: 'Red leather <bucket> bag', details: 'bag · red · leather', likely: 'Maison X · 1990s', note: 'Size  doesn\'t matter.\nGold hardware please', budget: 'up to €300', country: 'NL', ...extra }, token);
const mine = async token => (await post('/api/requests', { action: 'list' }, token)).json();
const asShop = (path, extra = {}) => post(path, { id: shop.id, key: shop.key, ...extra });
let withPhoto, plain;

test('asking: only signed-in shoppers, and what is typed is checked', async () => {
  assert.equal((await ask(makeToken(0, false, SECRET))).status, 401);
  assert.equal((await ask(null)).status, 401);
  for (const [change, error] of [[{ label: 'x' }, 'label'], [{ image: 'not a jpeg' }, 'image'], [{ image: '/9j/' + 'A'.repeat(400_001) }, 'image']]) {
    const r = await ask(ANNA, change);
    assert.deepEqual([r.status, (await r.json()).error], [400, error]);
  }
  assert.equal((await post('/api/requests', { action: 'dance' }, ANNA)).status, 400);
});

test('a request is kept with its note, and its picture only when the shopper adds one', async () => {
  const a = await (await ask(ANNA, { image: JPEG })).json();
  assert.match(a.id, /^req_[a-f0-9]{12}$/);
  withPhoto = a.requests.find(r => r.id === a.id);
  assert.equal(withPhoto.label, 'Red leather bucket bag');
  assert.equal(withPhoto.note, 'Size doesn\'t matter. Gold hardware please');
  assert.deepEqual([withPhoto.status, withPhoto.budget, withPhoto.offers.length], ['open', 'up to €300', 0]);
  assert.match(withPhoto.photo, /\/api\/requests\/photo\/req_[a-f0-9]{12}\.[a-f0-9]{24}$/);
  const b = await (await ask(ANNA, { label: 'Black cuffed boots' })).json();
  plain = b.requests.find(r => r.id === b.id);
  assert.equal(plain.photo, '');
  assert.deepEqual(b.news, { all: 2, open: 2, fresh: 0 });
  // The picture is served to whoever has its address, and nobody else.
  const pic = await fetch(withPhoto.photo);
  assert.deepEqual([pic.status, pic.headers.get('content-type')], [200, 'image/jpeg']);
  assert.equal((await fetch(withPhoto.photo.replace(/[a-f0-9]{24}$/, '0'.repeat(24)))).status, 404);
  // Another shopper sees none of this.
  assert.deepEqual((await mine(BEN)).requests, []);
  const session = await (await post('/api/session', {}, ANNA)).json();
  assert.deepEqual(session.requests, { all: 2, open: 2, fresh: 0 });
});

test('a shopper can have five requests open, not more', async () => {
  for (let i = 0; i < 5; i++) assert.equal((await ask(BEN, { label: `Piece ${i}` })).status, 200);
  const r = await ask(BEN, { label: 'One too many' });
  assert.deepEqual([r.status, (await r.json()).error], [409, 'too_many']);
  const list = (await mine(BEN)).requests;
  assert.equal((await post('/api/requests', { action: 'close', id: list[0].id }, BEN)).status, 200);
  assert.equal((await ask(BEN, { label: 'Room again' })).status, 200);
});

test('a shop sees requests only once it is live, and never who asked', async () => {
  shop = await (await post('/api/shops/apply', { name: 'Atelier Nine', url: 'atelier-nine.com', email: 'hello@atelier-nine.com', kind: 'new', listed: true })).json();
  assert.deepEqual(await (await asShop('/api/shops/requests')).json(), { live: false, requests: [] });
  assert.equal((await asShop('/api/shops/offer', { request: withPhoto.id, url: 'https://atelier-nine.com/products/p-3' })).status, 403);
  assert.equal((await post('/api/shops/requests', { id: shop.id, key: 'wrong' })).status, 404);
  await form(`/shops/admin/act?key=${KEY}`, { shop: shop.id, action: 'approve' });
  await asShop('/api/shops/me'); // reads and tags the shop's products
  const text = await (await asShop('/api/shops/requests')).text(), seen = JSON.parse(text);
  assert.equal(seen.live, true);
  assert.ok(!/4101|4102|customer/.test(text), 'no shopper id reaches a shop');
  const r = seen.requests.find(x => x.id === withPhoto.id);
  assert.deepEqual([r.label, r.details, r.likely, r.budget, r.country, r.offers, r.mine.length], ['Red leather bucket bag', 'bag · red · leather', 'Maison X · 1990s', 'up to €300', 'NL', 0, 0]);
  assert.equal(r.photo, withPhoto.photo);
});

test('a shop offers only its own products, with the listing\'s own name and price', async () => {
  const offer = (url, extra = {}) => asShop('/api/shops/offer', { request: withPhoto.id, url, ...extra });
  for (const bad of ['https://other-shop.com/products/p-3', 'http://atelier-nine.com/products/p-3', 'https://atelier-nine.com/collections/bags', 'javascript:alert(1)', '']) {
    const r = await offer(bad);
    assert.deepEqual([r.status, (await r.json()).error], [400, 'url'], bad);
  }
  const first = await (await offer('www.atelier-nine.com/collections/bags/products/p-3?variant=9', { note: 'Size <M>, in stock' })).json();
  const got = first.requests.find(x => x.id === withPhoto.id);
  assert.equal(got.offers, 1);
  assert.deepEqual(got.mine.map(o => [o.title, o.price, o.currency, o.url, o.note]), [['Red leather shoulder bag', 120, 'GBP', 'https://atelier-nine.com/products/p-3', 'Size M , in stock']]);
  // The same product twice is refused; a product added since the list was read is looked up.
  const again = await offer('https://atelier-nine.myshopify.com/products/p-3');
  assert.deepEqual([again.status, (await again.json()).error], [409, 'again']);
  const fresh = await (await offer('https://atelier-nine.com/products/new-in')).json();
  assert.deepEqual(fresh.requests.find(x => x.id === withPhoto.id).mine.map(o => o.title), ['Red leather shoulder bag', 'Silver mesh top']);
  const missing = await offer('https://atelier-nine.com/products/gone');
  assert.deepEqual([missing.status, (await missing.json()).error], [422, 'product']);
  // Three offers a request, per shop.
  assert.equal((await offer('https://atelier-nine.com/products/p-1')).status, 200);
  const fourth = await offer('https://atelier-nine.com/products/p-2');
  assert.deepEqual([fourth.status, (await fourth.json()).error], [409, 'too_many']);
});

test('the shopper sees the offers, marked new until looked at', async () => {
  let a = await mine(ANNA);
  assert.deepEqual(a.news, { all: 2, open: 2, fresh: 3 });
  const r = a.requests.find(x => x.id === withPhoto.id);
  assert.deepEqual(r.offers.map(o => [o.title, o.shop, o.by, o.fresh]), [['Red leather shoulder bag', 'Atelier Nine', 'shop', true], ['Silver mesh top', 'Atelier Nine', 'shop', true], ['Black tailored blazer', 'Atelier Nine', 'shop', true]]);
  assert.equal(r.offers[0].url, 'https://atelier-nine.com/products/p-3?utm_source=ppoeesque&utm_medium=referral&utm_campaign=request');
  assert.equal(r.offers[0].image, 'https://cdn.shopify.com/s/files/3.jpg?width=600');
  assert.equal(r.offers[1].image, 'https://cdn.shopify.com/s/files/new-in.jpg');
  a = await (await post('/api/requests', { action: 'seen' }, ANNA)).json();
  assert.deepEqual(a.news, { all: 2, open: 2, fresh: 0 });
});

test('a shop takes an offer back, and only its own', async () => {
  const list = await (await asShop('/api/shops/requests')).json();
  const o = list.requests.find(x => x.id === withPhoto.id).mine[2];
  assert.equal((await post('/api/shops/withdraw', { id: shop.id, key: 'wrong', offer: o.id })).status, 404);
  assert.equal((await asShop('/api/shops/withdraw', { offer: 'ofr_000000000000' })).status, 404);
  const after = await (await asShop('/api/shops/withdraw', { offer: o.id })).json();
  assert.equal(after.requests.find(x => x.id === withPhoto.id).mine.length, 2);
});

test('the owner sees every request and answers with any link', async () => {
  assert.equal((await fetch(`${base}/shops/admin?key=nope`)).status, 404);
  let page = await (await fetch(`${base}/shops/admin?key=${KEY}`)).text();
  assert.match(page, /Requests from shoppers \(7 open\)/);
  assert.ok(page.includes('Black cuffed boots') && page.includes('Gold hardware please'));
  assert.ok(page.includes('https://admin.shopify.com/store/my-shop/customers/4101'));
  const act = fields => form(`/shops/admin/request?key=${KEY}`, { request: plain.id, ...fields });
  const bad = await act({ action: 'offer', url: 'ftp://nowhere' });
  assert.match(bad.headers.get('location'), /note=bad_link#requests$/);
  // A link to a Shopify shop fills in the name and picture; any other https link needs a name.
  assert.match((await act({ action: 'offer', url: 'https://www.vintage-house.com/products/archive-coat', price: '450,00', currency: 'eur', shop: 'Vintage House', note: 'Size 38' })).headers.get('location'), /note=offered/);
  assert.match((await act({ action: 'offer', url: 'https://resale.example.com/item/77', title: 'Black <cuffed> boots, 39', shop: '' })).headers.get('location'), /note=offered/);
  assert.equal((await form('/shops/admin/request?key=nope', { request: plain.id, action: 'remove' })).status, 404);
  const r = (await mine(ANNA)).requests.find(x => x.id === plain.id);
  assert.deepEqual(r.offers.map(o => [o.title, o.price, o.currency, o.shop, o.by, o.url, o.image, o.note]), [
    ['Archive wool coat, 1998', 450, 'EUR', 'Vintage House', 'ppoeesque', 'https://www.vintage-house.com/products/archive-coat', 'https://cdn.shopify.com/s/files/coat.jpg', 'Size 38'],
    ['Black cuffed boots, 39', null, 'EUR', 'resale.example.com', 'ppoeesque', 'https://resale.example.com/item/77', '', '']]);
  page = await (await fetch(`${base}/shops/admin?key=${KEY}&note=offered`)).text();
  assert.ok(page.includes('Your answer is sent') && page.includes('Archive wool coat, 1998') && page.includes('Email your live shops'));
  assert.ok(!page.includes('<cuffed>'));
});

test('closing a request forgets its picture and takes it off the shops\' list', async () => {
  assert.equal((await post('/api/requests', { action: 'close', id: withPhoto.id }, BEN)).status, 404);
  const a = await (await post('/api/requests', { action: 'close', id: withPhoto.id }, ANNA)).json();
  const r = a.requests.find(x => x.id === withPhoto.id);
  assert.deepEqual([r.status, r.photo, r.offers.length], ['closed', '', 2]);
  assert.equal((await fetch(withPhoto.photo)).status, 404);
  const list = await (await asShop('/api/shops/requests')).json();
  assert.ok(!list.requests.some(x => x.id === withPhoto.id));
  assert.equal((await asShop('/api/shops/offer', { request: withPhoto.id, url: 'https://atelier-nine.com/products/p-2' })).status, 404);
  // The owner removes a request for good, with its offers.
  await form(`/shops/admin/request?key=${KEY}`, { request: plain.id, action: 'remove' });
  assert.ok(!(await mine(ANNA)).requests.some(x => x.id === plain.id));
  assert.deepEqual((await mine(ANNA)).news, { all: 1, open: 0, fresh: 0 });
});

test('a shop that is removed takes its offers with it', async () => {
  const open = (await mine(BEN)).requests.find(r => r.status === 'open');
  assert.equal((await asShop('/api/shops/offer', { request: open.id, url: 'https://atelier-nine.com/products/p-2' })).status, 200);
  assert.equal((await mine(BEN)).requests.find(r => r.id === open.id).offers.length, 1);
  await form(`/shops/admin/act?key=${KEY}`, { shop: shop.id, action: 'remove' });
  assert.equal((await mine(BEN)).requests.find(r => r.id === open.id).offers.length, 0);
  assert.equal((await asShop('/api/shops/requests')).status, 404);
});

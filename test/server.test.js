import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken, makeAppToken } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision, createMockEbay, createMockShopCatalog } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';

const SECRET = 's3cret';
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 3600, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com'],
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: ['Sample independent label'], blockedBrands: []
};
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD';
let server, base;

before(async () => {
  const db = openDb(':memory:');
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const lensCalls = [];
  const sources = [
    { name: 'Shopify stores', ...createMockShopCatalog('https://example.test') },
    { name: 'eBay', ...createMockEbay('https://example.test') },
    { name: 'Google Lens', forUser: u => u.member, async searchByImage(img, opts) { lensCalls.push(opts); return [{ id: 'lens:1', source: 'Vestiaire Collective', title: 'Lens find', price: 300, currency: 'EUR', was: null, off: 0, url: 'https://www.farfetch.com/x', image: null }]; } },
    { name: 'Broken', async searchByImage() { throw new Error('down'); } }
  ];
  globalThis.__lensCalls = lensCalls;
  const app = createApp({ config, db, vision, sources, catalog });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body, token, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, body: JSON.stringify(body || {}) });

test('session needs a valid token, and reports the plan', async () => {
  assert.equal((await post('/api/session')).status, 401);
  const anon = await (await post('/api/session', {}, makeToken(0, false, SECRET))).json();
  assert.equal(anon.loggedIn, false);
  const free = await (await post('/api/session', {}, makeToken(501, false, SECRET))).json();
  assert.deepEqual([free.loggedIn, free.member, free.left, free.limit], [true, false, 3, 3]);
});

test('signed-out visitors cannot search', async () => {
  const r = await post('/api/detect', { image: JPEG, width: 800, height: 1000 }, makeToken(0, false, SECRET));
  assert.equal(r.status, 401);
  assert.equal((await r.json()).error, 'login');
});

test('free plan: 3 photo searches a month, then 402', async () => {
  const t = makeToken(777, false, SECRET);
  for (let i = 1; i <= 3; i++) {
    const r = await post('/api/detect', { image: JPEG, width: 800, height: 1000 }, t);
    assert.equal(r.status, 200);
    const j = await r.json();
    assert.equal(j.items.length, 3);
    assert.equal(j.left, 3 - i);
  }
  const r = await post('/api/detect', { image: JPEG, width: 800, height: 1000 }, t);
  assert.equal(r.status, 402);
  assert.equal((await r.json()).error, 'free_limit');
});

test('shoppers anywhere get their own country and currency', async () => {
  const t = makeToken(611, false, SECRET);
  const nl = await (await post('/api/session', {}, t)).json();
  assert.deepEqual([nl.country, nl.currency, nl.rate], ['NL', 'EUR', 1], "the shop's country when nothing says otherwise");
  const us = await (await post('/api/session', { country: 'us' }, t)).json();
  assert.deepEqual([us.country, us.currency], ['US', 'USD']);
  assert.ok(us.rate > 1 && us.rate < 1.4, 'rough euro to dollar rate');
  const item = { category: 'bag', color: 'red', hex: '#aa0000', pattern: 'solid', styles: [], gender: 'women' };
  const jp = await (await post('/api/search', { item, label: 'Red bag', country: 'JP', image: JPEG }, t)).json();
  assert.equal(jp.currency, 'JPY');
  const eur = jp.deals.find(d => d.currency === 'EUR');
  assert.ok(eur && eur.approx > eur.price * 100, 'rough prices in yen');
  assert.ok(jp.links.some(l => l.url.startsWith('https://jp.mercari.com/')), 'Japanese resale shop');
  const br = await (await post('/api/session', { country: 'BR' }, t)).json();
  assert.equal(br.currency, 'BRL');
  const xx = await (await post('/api/session', { country: 'XX' }, t)).json();
  assert.equal(xx.country, 'NL', 'unknown countries fall back to the shop');
});

test('bad images are refused before reaching Claude', async () => {
  const t = makeToken(778, false, SECRET);
  assert.equal((await post('/api/detect', { image: 'iVBORw0KGgo=', width: 800, height: 1000 }, t)).status, 400);
  assert.equal((await post('/api/detect', { image: JPEG, width: 5, height: 1000 }, t)).status, 400);
  const s = await (await post('/api/session', {}, t)).json();
  assert.equal(s.left, 3, 'refused requests do not use a search');
});

test('search: shop matches first, then pre-owned and new as separate sections; fast fashion last', async () => {
  const item = { category: 'blazer', color: 'black', hex: '#1d1d1f', pattern: 'solid', styles: ['evening'], gender: 'women' };
  const free = await (await post('/api/search', { item, label: 'Black feather <b>blazer</b>', country: 'de', image: JPEG }, makeToken(901, false, SECRET))).json();
  assert.equal(free.own[0].vendor, 'Plein Sud');
  // Each section gets its own 6 places, so pre-owned listings never crowd out the new ones.
  assert.equal(free.deals.filter(d => d.group === 'original').length, 6, '6 pre-owned');
  assert.equal(free.deals.filter(d => d.group === 'independent' || d.group === 'new').length, 6, '6 new');
  assert.equal(free.deals.length, 12);
  assert.equal(free.more, 34);
  assert.equal(free.dealsError, false, 'one broken source does not hide the others');
  assert.equal(free.deals.find(d => d.group !== 'original').source, 'Sample independent label', 'new starts with independent designers');
  assert.equal(free.blocked, 0, 'nothing is left out by default');
  assert.equal(free.highStreet, free.deals.filter(d => d.highStreet).length, 'only fast fashion that is shown is counted');
  assert.equal(free.fastFashion, 'last');
  assert.equal(globalThis.__lensCalls.length, 0, 'Google Lens is for members only');
  assert.ok(free.links.some(l => l.name === 'Vinted' && l.url.startsWith('https://www.vinted.de/catalog?search_text=Black%20feather%20b%20blazer%20b')), 'links use the shopper country and a cleaned name');
  const member = await (await post('/api/search', { item, label: 'Black blazer', designer: 'Plein Sud', image: JPEG }, makeToken(902, true, SECRET))).json();
  assert.equal(member.deals.filter(d => d.group === 'original').length, 23, 'every pre-owned listing found, Google Lens included');
  assert.equal(member.deals.filter(d => d.group === 'independent' || d.group === 'new').length, 24, 'up to 24 new');
  assert.equal(member.more, 0);
  const order = ['original', 'independent', 'new', 'more'];
  assert.ok(member.deals.every((d, i, a) => i === 0 || order.indexOf(a[i - 1].group) <= order.indexOf(d.group)), 'groups in order');
  assert.ok(member.deals.some(d => d.id.startsWith('shop:')) && member.deals.some(d => d.id.startsWith('ebay:')), 'sources mixed');
  // Fast fashion comes after everything else in its section, so a full section leaves it out.
  assert.ok(member.deals.every((d, i, a) => !d.highStreet || a.slice(i + 1).every(x => x.group !== d.group || x.highStreet)), 'fast fashion last in its section');
  assert.equal(member.highStreet, member.deals.filter(d => d.highStreet).length);
  const fresh = member.deals.filter(d => d.group === 'new');
  assert.ok(fresh.every((d, i) => i === 0 || !(d.off > 0) || fresh[i - 1].off > 0), 'new pieces on sale come before full price');
  assert.ok(!member.deals.some(d => 'domain' in d));
  assert.equal(member.deals.find(d => d.id === 'lens:1').group, 'original', 'a resale shop counts as pre-loved');
  assert.deepEqual(globalThis.__lensCalls[0], { query: 'Plein Sud Black blazer', country: 'NL', currency: 'EUR', designer: 'Plein Sud', maxPrice: 0 }, 'the likely designer is searched too');
  assert.ok(member.links.some(l => l.url.includes('vinted.nl') && l.url.includes('Plein%20Sud')), 'falls back to the shop country');
});

test('homepage example: real photos with their pieces, served by the app', async () => {
  const res = await fetch(base + '/api/looks', { headers: { Origin: 'https://ppoeesque.com' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://ppoeesque.com');
  const { looks } = await res.json();
  assert.deepEqual(looks.map(l => l.key), ['denim', 'gown', 'wrap']);
  for (const l of looks) {
    assert.ok(l.label && l.alt && l.pieces.length > 0, l.key);
    assert.equal((await fetch(l.photo)).headers.get('content-type'), 'image/jpeg', l.photo);
    for (const p of l.pieces) {
      assert.ok(p.label && p.box && !('image' in p), p.key);
      assert.equal((await fetch(p.thumb)).status, 200, p.thumb);
    }
  }
});

test('homepage example: live listings for a real photo, no sign-in, no paid sources', async () => {
  const lens = globalThis.__lensCalls.length;
  const res = await fetch(base + '/api/example?look=denim', { headers: { Origin: 'https://ppoeesque.com' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://ppoeesque.com');
  assert.match(res.headers.get('cache-control'), /public/);
  const ex = await res.json();
  assert.equal(ex.look, 'denim');
  assert.deepEqual(ex.pieces.map(p => p.key), ['jeans', 'top', 'sneakers']);
  for (const p of ex.pieces) {
    assert.ok(p.label && p.preowned.length > 0 && p.new.length > 0, p.key);
    assert.ok(p.preowned.length <= 6 && p.new.length <= 6);
    assert.ok(p.preowned.every(d => d.group === 'original' && d.url.startsWith('https://')));
    assert.ok(!p.range || p.range.low <= p.range.high);
  }
  assert.equal(globalThis.__lensCalls.length, lens, 'no paid or limited sources');
  const again = await (await fetch(base + '/api/example?look=denim')).json();
  assert.deepEqual(again, ex, 'kept for 10 minutes');
  const gown = await (await fetch(base + '/api/example?look=gown')).json();
  assert.deepEqual(gown.pieces.map(p => p.key), ['gown']);
  assert.equal((await (await fetch(base + '/api/example?look=nope')).json()).look, 'denim', 'unknown looks fall back to the first');
});

test('homepage example: Google Shopping listings are kept between visits and capped per month', async () => {
  const db = openDb(':memory:');
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const calls = [];
  const shopping = {
    name: 'Google Shopping', forUser: () => true, left: async () => 250 - calls.length,
    async searchByImage(img, opts) {
      calls.push(opts.query);
      return [{ id: `gs:${calls.length}`, source: 'Dior.com', title: `Dior ${opts.query}`, price: 2600, currency: 'EUR', was: null, off: 0, condition: '', preloved: false, url: `https://www.google.com/search?ibp=oshop&q=${calls.length}` }];
    }
  };
  const cfg = { ...config, independentDesigners: [], lens: { exampleMonthly: 4, exampleKeepDays: 7 } };
  const sources = [{ name: 'Shopify stores', ...createMockShopCatalog('https://example.test') }, shopping];
  const get = (app, look) => app.fetch(new Request(`https://app.test/api/example?look=${look}`)).then(r => r.json());
  const first = createApp({ config: cfg, db, vision, sources, catalog });
  const denim = await get(first, 'denim');
  assert.equal(calls.length, 3, 'one Google Shopping search per piece');
  for (const p of denim.pieces) assert.ok(p.new.some(d => d.source === 'Dior.com'), p.key);
  const gown = await get(first, 'gown');
  assert.equal(calls.length, 4);
  assert.equal(gown.pieces[0].new[0].source, 'Dior.com', 'the recognised designer comes first in New');
  // Another server (another Cloudflare isolate) uses the kept listings: no new searches.
  const second = createApp({ config: cfg, db, vision, sources, catalog });
  const again = await get(second, 'denim');
  assert.equal(calls.length, 4);
  assert.ok(again.pieces.every(p => p.new.some(d => d.source === 'Dior.com')));
  // The month's example searches are used up: nothing new is searched, and pieces without kept listings still show the free sources.
  const wrap = await get(second, 'wrap');
  assert.equal(calls.length, 4);
  assert.ok(!wrap.pieces[0].new.some(d => d.source === 'Dior.com'));
  assert.ok(wrap.pieces[0].preowned.length > 0);
});

test('saved deals: add, list, remove', async () => {
  const t = makeToken(333, false, SECRET);
  const deal = { id: 'ebay:mock-1', source: 'eBay', title: 'Sample', price: 99.99, currency: 'EUR', url: 'https://www.ebay.com/', image: 'https://example.test/x.svg' };
  let j = await (await post('/api/saved', { action: 'add', deal }, t)).json();
  assert.equal(j.saved.length, 1);
  j = await (await post('/api/session', {}, t)).json();
  assert.equal(j.saved[0].id, 'ebay:mock-1');
  j = await (await post('/api/saved', { action: 'remove', id: 'ebay:mock-1' }, t)).json();
  assert.equal(j.saved.length, 0);
});

test('CORS: only the shop origin is allowed', async () => {
  const ok = await fetch(base + '/api/session', { method: 'OPTIONS', headers: { Origin: 'https://ppoeesque.com' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://ppoeesque.com');
  const other = await fetch(base + '/api/session', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('widget files are served', async () => {
  assert.equal((await fetch(base + '/widget.js')).status, 200);
  assert.equal((await fetch(base + '/widget.css')).status, 200);
});

test('ratings: signed-in shoppers rate a search 1 to 5; the average shows after enough ratings', async () => {
  const { ratingsKey } = await import('../src/token.js');
  assert.equal((await post('/api/rate', { search: 'abcdef123456', stars: 5 }, makeToken(0, false, SECRET))).status, 401, 'needs sign-in');
  const t = makeToken(4242, false, SECRET);
  assert.equal((await post('/api/rate', { search: 'abcdef123456', stars: 6 }, t)).status, 400);
  assert.equal((await post('/api/rate', { search: 'bad id!', stars: 4 }, t)).status, 400);
  assert.equal((await post('/api/rate', { search: 'abcdef123456', stars: 2, found: true }, t)).status, 200);
  // Rating the same search again replaces the score and adds the note.
  assert.equal((await post('/api/rate', { search: 'abcdef123456', stars: 4, note: 'Great <b>finds</b>' }, t)).status, 200);
  let s = await (await fetch(base + '/api/rating-summary')).json();
  assert.deepEqual(s, { count: 1, avg: null }, 'average hidden below the threshold');
  for (let i = 0; i < 9; i++) await post('/api/rate', { search: `search${i}xyz`, stars: 5 }, makeToken(5000 + i, true, SECRET));
  s = await (await fetch(base + '/api/rating-summary')).json();
  assert.equal(s.count, 10);
  assert.equal(s.avg, 4.9);
  assert.equal((await fetch(base + '/ratings?key=wrong')).status, 404);
  const page = await (await fetch(base + `/ratings?key=${ratingsKey(SECRET)}`)).text();
  assert.ok(page.includes('4.9') && page.includes('Great &lt;b&gt;finds&lt;/b&gt;'), 'owner page shows the average and escaped notes');
});

test('reviews: signed-in shoppers write one; it shows on the site only after the owner approves it', async () => {
  const { ratingsKey } = await import('../src/token.js');
  const key = ratingsKey(SECRET);
  const list = async () => (await fetch(base + '/api/reviews')).json();
  assert.equal((await post('/api/review', { stars: 5, text: 'Found the exact jacket second-hand.', name: 'Sara K.' }, makeToken(0, false, SECRET))).status, 401, 'needs sign-in');
  const t = makeToken(7171, false, SECRET);
  assert.equal((await post('/api/review', { stars: 0, text: 'Found the exact jacket second-hand.', name: 'Sara K.' }, t)).status, 400);
  assert.equal((await post('/api/review', { stars: 4, text: 'Too short', name: 'Sara K.' }, t)).status, 400);
  assert.equal((await post('/api/review', { stars: 4, text: 'Found the exact jacket second-hand.', name: '   ' }, t)).status, 400);
  const r = await post('/api/review', { stars: 4, text: 'Found the <b>exact</b> jacket second-hand.', name: 'Sara K.' }, t);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).review.status, 'pending');
  assert.deepEqual((await list()).reviews, [], 'waiting reviews are not shown');
  // The owner sees it waiting, and approves it.
  let page = await (await fetch(base + `/ratings?key=${key}`)).text();
  assert.ok(page.includes('Reviews waiting (1)') && page.includes('Found the &lt;b&gt;exact&lt;/b&gt; jacket'), 'owner page lists it, escaped');
  assert.equal((await fetch(base + '/ratings/review?key=wrong', { method: 'POST', body: 'customer=7171&status=approved', headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })).status, 404);
  const ok = await fetch(base + `/ratings/review?key=${key}`, { method: 'POST', body: 'customer=7171&status=approved', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, redirect: 'manual' });
  assert.equal(ok.status, 303);
  let shown = await list();
  assert.equal(shown.count, 1);
  assert.equal(shown.avg, null, 'no average below three reviews');
  assert.deepEqual(shown.reviews.map(x => [x.name, x.stars, x.text]), [['Sara K.', 4, 'Found the <b>exact</b> jacket second-hand.']]);
  // Writing again replaces it and it waits again; the shopper can read their own.
  await post('/api/review', { stars: 2, text: 'Changed my mind about the results.', name: 'Sara K.' }, t);
  assert.equal((await (await post('/api/my-review', {}, t)).json()).review.status, 'pending');
  assert.deepEqual((await list()).reviews, []);
});

test('the phone app swaps a shop sign-in for a longer app sign-in', async () => {
  // Only a signed-in shopper can get one, and only with a shop token.
  assert.equal((await post('/api/app-token', {}, makeToken(0, false, SECRET))).status, 401);
  const r = await post('/api/app-token', {}, makeToken(4242, false, SECRET));
  assert.equal(r.status, 200);
  const { token, days } = await r.json();
  assert.match(token, /^app\.4242\.0\.\d+\.[0-9a-f]{64}$/);
  assert.equal(days, 60);
  // The app token works for the finder, but can't be swapped again.
  const s = await (await post('/api/session', {}, token)).json();
  assert.equal(s.loggedIn, true);
  assert.equal(s.left, 3);
  assert.equal((await post('/api/app-token', {}, token)).status, 400);
  // An app token older than 60 days, a changed one, or one signed with another secret is refused.
  const old = makeAppToken(4242, false, SECRET, Math.floor(Date.now() / 1000) - 61 * 86400);
  assert.equal((await post('/api/session', {}, old)).status, 401);
  assert.equal((await post('/api/session', {}, token.replace('app.4242.0', 'app.4242.1'))).status, 401);
  assert.equal((await post('/api/session', {}, makeAppToken(4242, true, 'other'))).status, 401);
  assert.equal((await post('/api/session', {}, makeAppToken(0, false, SECRET))).status, 401);
});

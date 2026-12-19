import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision, createMockEbay, createMockShopCatalog } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';
import { createCurator } from '../src/curate.js';
import { READY, HALF_LIFE_DAYS, emptyTaste, learn, view, plan, prefer, cleanMine, designerIn, designerName, fromDeal, fromSearch } from '../src/taste.js';

const DAY = 86_400_000, T0 = Date.UTC(2027, 0, 10);
const blazer = { category: 'blazer', color: 'black', styles: ['minimal', 'classic'], gender: 'women' };

test('designer names are found as whole words, with or without accents', () => {
  assert.equal(designerIn('COMME DES GARCONS wool shirt'), 'Comme des Garçons');
  assert.equal(designerIn('Margiela tabi boots | Sample resale shop'), 'Maison Margiela');
  assert.equal(designerIn('Zarafa cotton top'), '');
  assert.equal(designerName('jil sander'), 'Jil Sander');
  assert.equal(designerName('Chopova Lowena'), 'Chopova Lowena');
});

test('taste: nothing is picked until there is enough to go on', () => {
  let t = emptyTaste(T0);
  assert.deepEqual([view(t).on, view(t).ready, view(t).points], [true, false, 0]);
  t = learn(t, 'search', fromSearch(blazer, 'Jil Sander'), T0);
  assert.equal(view(t).points, 1);
  assert.equal(view(t).ready, false);
  t = learn(t, 'save', fromDeal({ title: 'Jil Sander wool trousers', source: 'Sample resale shop', price: 320, currency: 'EUR', condition: 'Pre-owned' }), T0);
  t = learn(t, 'open', fromDeal({ title: 'Maison Margiela Tabi boots', source: 'Sample store', price: 690, currency: 'EUR', condition: 'New' }), T0);
  const v = view(t);
  assert.equal(v.ready, true);
  assert.equal(v.points, READY);
  assert.deepEqual(v.designers, ['Jil Sander', 'Maison Margiela']);
  assert.ok(v.cats.some(c => c.key === 'trousers') && v.cats.some(c => c.key === 'boots'));
  assert.equal(v.who, '', 'one search is not enough to say who the pieces are for');
  assert.equal(view(null).on, false);
});

test('taste: a save counts more than an open, and an open more than a search', () => {
  const w = kind => learn(emptyTaste(T0), kind, fromSearch(blazer, ''), T0).w.cat.blazer;
  assert.ok(w('save') > w('open') && w('open') > w('search'));
});

test('taste: what was learnt fades by half every 120 days', () => {
  let t = learn(emptyTaste(T0), 'save', fromSearch(blazer, 'Prada'), T0);
  const before = t.w.designer.Prada;
  t = learn(t, 'search', fromSearch({ category: 'bag', color: 'red' }, ''), T0 + HALF_LIFE_DAYS * DAY);
  assert.ok(Math.abs(t.w.designer.Prada - before / 2) < 0.01);
});

test('taste: what a shopper sets by hand is cleaned, and makes the picks ready at once', () => {
  const mine = cleanMine({ designers: ['Prada', 'Prada', 'Not A House <script>'], styles: ['minimal', 'nonsense'], colors: ['black', 42], cond: 'new', who: 'robots', budget: '500' });
  assert.deepEqual(mine, { designers: ['Prada'], styles: ['minimal'], colors: ['black'], cond: 'new', who: '', budget: 500 });
  const t = { ...emptyTaste(T0), mine };
  assert.equal(view(t).ready, true);
  assert.equal(view(t).price, 500);
  assert.deepEqual(cleanMine(null), { designers: [], styles: [], colors: [], cond: '', who: '', budget: 0 });
});

test('taste: the searches behind "For you" follow the designers, and new comes first', () => {
  const t = { ...emptyTaste(T0), mine: cleanMine({ designers: ['Jil Sander', 'Maison Margiela'] }) };
  const p = plan(t);
  assert.ok(p.length >= 2 && p.length <= 6);
  assert.equal(p[0].c, 'new');
  assert.ok(p.some(s => s.c === 'secondhand'));
  assert.ok(p.every(s => /^Because you like /.test(s.why)));
  // A spread: six searches, several kinds of piece, and each designer both new and pre-owned.
  assert.equal(p.length, 6);
  assert.ok(new Set(p.map(s => s.cat)).size >= 3);
  for (const d of ['Jil Sander', 'Maison Margiela']) assert.deepEqual([...new Set(p.filter(s => s.by === d).map(s => s.c))].sort(), ['new', 'secondhand']);
  assert.equal(plan({ ...emptyTaste(T0), mine: cleanMine({ designers: ['Prada'] }) }).length, 4);
  // Asked for by hand: only that kind.
  t.mine.cond = 'new';
  assert.ok(plan(t).every(s => s.c === 'new'));
  t.mine.cond = 'preloved';
  assert.ok(plan(t).every(s => s.c === 'secondhand'));
  // A style alone is enough to start from.
  const st = plan({ ...emptyTaste(T0), mine: cleanMine({ styles: ['minimal'] }) });
  assert.ok(st.length > 0 && st.every(s => /^For your minimal taste$/.test(s.why)));
  assert.deepEqual(plan(emptyTaste(T0)), []);
});

test('search results: a liked designer moves up inside its group, designers first stays', () => {
  const t = { ...emptyTaste(T0), mine: cleanMine({ designers: ['Jil Sander'], colors: ['black'] }) };
  const score = prefer(t);
  assert.equal(score({ title: 'Jil Sander black blazer', source: 'Sample' }), 3);
  assert.equal(score({ title: 'Blue cotton shirt', source: 'Sample' }), 0);
  assert.equal(prefer(emptyTaste(T0)), null);
  const deals = ['Acne Studios grey blazer', 'Jil Sander black blazer'].map((title, i) => ({ id: `d${i}`, source: 'Sample resale shop', title, price: 300, currency: 'EUR', condition: 'Pre-owned', preloved: true, url: `https://example.com/${i}` }));
  const curator = createCurator({ independentDesigners: [], blockedBrands: [] });
  assert.equal(curator.curate(deals, {}).deals[0].id, 'd0');
  const nudged = curator.curate(deals, { prefer: score }).deals;
  assert.equal(nudged[0].id, 'd1');
  assert.ok(nudged.every(d => !('_like' in d)));
});

/* ---------- the server ---------- */
const SECRET = 's3cret';
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 3600, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com'],
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: [], blockedBrands: []
};
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD';
let server, base, db, textSearches = 0;

before(async () => {
  db = openDb(':memory:');
  const shop = createMockShopCatalog('https://example.test');
  const sources = [
    { name: 'Shopify stores', ...shop, searchByText: (q, o) => { textSearches++; return shop.searchByText(q, o); } },
    { name: 'eBay', ...createMockEbay('https://example.test') }
  ];
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const app = createApp({ config, db, vision, sources, catalog });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = async (path, body, token) => {
  const r = await fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
  return { status: r.status, data: await r.json() };
};
const search = t => post('/api/search', { item: blazer, label: 'Black blazer', designer: 'Jil Sander', image: JPEG }, t);
const margiela = { id: 'x:1', source: 'Sample resale shop', title: 'Maison Margiela Tabi boots', price: 540, currency: 'EUR', condition: 'Pre-owned', image: 'https://example.test/a.jpg', url: 'https://example.com/a', group: 'original' };

test('taste learning needs a signed-in shopper', async () => {
  assert.equal((await post('/api/taste', { action: 'get' })).status, 401);
  assert.equal((await post('/api/taste', { action: 'get' }, makeToken(0, false, SECRET))).status, 401);
});

test('taste learning is off until the shopper switches it on, and nothing is kept before', async () => {
  const t = makeToken(4101, false, SECRET);
  assert.deepEqual((await post('/api/session', {}, t)).data.taste, { on: false, ready: false, points: 0, need: READY });
  assert.equal((await search(t)).status, 200);
  assert.equal((await post('/api/saved', { action: 'add', deal: margiela, item: blazer }, t)).status, 200);
  assert.equal((await post('/api/taste', { action: 'open', deal: margiela }, t)).status, 200);
  assert.equal(await db.taste('4101'), null, 'nothing about taste is stored while the switch is off');
  const card = (await post('/api/taste', { action: 'get' }, t)).data;
  assert.deepEqual(card.taste, { on: false, ready: false });
  assert.equal((await post('/api/taste', { action: 'set', mine: { styles: ['minimal'] } }, t)).status, 400);
  assert.deepEqual((await post('/api/taste', { action: 'foryou' }, t)).data.pieces, []);
});

test('switched on: searches, saves and opens are learnt, and "For you" follows', async () => {
  const t = makeToken(4102, false, SECRET);
  const on = (await post('/api/taste', { action: 'on' }, t)).data;
  assert.deepEqual([on.taste.on, on.taste.ready, on.taste.points], [true, false, 0]);
  assert.ok(on.options.designers.includes('Jil Sander') && on.options.styles.includes('minimal') && on.options.colors.includes('black'));

  await search(t);
  assert.equal((await post('/api/taste', { action: 'get' }, t)).data.taste.points, 1);
  assert.deepEqual((await post('/api/taste', { action: 'foryou' }, t)).data.pieces, [], 'not enough to pick from yet');

  await post('/api/saved', { action: 'add', deal: margiela, item: { category: 'boots', color: 'black', styles: ['edgy'], gender: 'women' } }, t);
  assert.deepEqual((await post('/api/taste', { action: 'open', deal: margiela }, t)).data, { ok: true });
  const card = (await post('/api/taste', { action: 'get' }, t)).data.taste;
  assert.equal(card.ready, true);
  assert.ok(card.designers.includes('Maison Margiela'));
  assert.ok(card.cats.some(c => c.key === 'boots'));
  assert.equal((await post('/api/session', {}, t)).data.taste.ready, true);

  const stored = JSON.stringify(await db.taste('4102'));
  assert.ok(!stored.includes(JPEG) && !/https?:/.test(stored), 'words only: no photo and no link is kept');

  const before = textSearches;
  const fy = (await post('/api/taste', { action: 'foryou', country: 'NL' }, t)).data;
  assert.ok(fy.pieces.length > 0 && fy.pieces.length <= 12);
  assert.ok(fy.pieces.every(p => p.why && p.url && p.image && p.designer));
  assert.ok(fy.pieces.some(p => p.designer === 'Maison Margiela'));
  assert.equal(fy.pieces[0].preloved, false, 'a new piece comes first');
  assert.ok(textSearches > before);
  // The same picks again within a few minutes are not searched for again.
  const again = textSearches;
  assert.deepEqual((await post('/api/taste', { action: 'foryou', country: 'NL' }, t)).data.pieces, fy.pieces);
  assert.equal(textSearches, again);
});

test('what the shopper sets by hand changes the picks; a budget is kept to', async () => {
  const t = makeToken(4103, false, SECRET);
  await post('/api/taste', { action: 'on' }, t);
  const set = (await post('/api/taste', { action: 'set', mine: { designers: ['Jil Sander', 'Hacker <b>'], cond: 'preloved', budget: 400 } }, t)).data.taste;
  assert.deepEqual(set.mine.designers, ['Jil Sander']);
  assert.equal(set.ready, true);
  const fy = (await post('/api/taste', { action: 'foryou' }, t)).data.pieces;
  assert.ok(fy.length > 0);
  assert.ok(fy.every(p => p.preloved === true), 'only pre-owned when asked for by hand');
  assert.ok(fy.every(p => p.price <= 400), 'nothing above the most they would pay');
  assert.equal((await post('/api/taste', { action: 'nonsense' }, t)).status, 400);
});

test('start again empties what was learnt; switching off deletes it for good', async () => {
  const t = makeToken(4104, false, SECRET);
  await post('/api/taste', { action: 'on' }, t);
  await post('/api/taste', { action: 'set', mine: { styles: ['minimal'] } }, t);
  await search(t);
  const reset = (await post('/api/taste', { action: 'reset' }, t)).data.taste;
  assert.deepEqual([reset.on, reset.ready, reset.points, reset.mine.styles.length], [true, false, 0, 0]);
  await search(t);
  assert.notEqual(await db.taste('4104'), null);
  const off = (await post('/api/taste', { action: 'off' }, t)).data.taste;
  assert.deepEqual(off, { on: false, ready: false });
  assert.equal(await db.taste('4104'), null);
  await search(t);
  assert.equal(await db.taste('4104'), null, 'a search after switching off is not learnt');
});

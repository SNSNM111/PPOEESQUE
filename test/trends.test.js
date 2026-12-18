import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from '../src/app.js';
import { openDb } from '../src/db.js';
import { fits, choose, tidy, trusted, shopName } from '../src/edit.js';
import { TRENDS, CATEGORIES } from '../src/trends.js';
import { createShopCatalog } from '../src/shopcat.js';

// Trending now: the catalog page's trends, and which listings may be shown for each.

const skirts = TRENDS.find(t => t.key === 'skirts');
const prada = skirts.searches.find(s => s.by === 'Prada');           // pre-owned
const dries = skirts.searches.find(s => s.by === 'Dries Van Noten'); // new
const deal = (o = {}) => ({
  id: `shop:${o.title || 'x'}:${o.site || ''}`, source: 'Into Archive', site: 'intoarchive.com', title: 'Prada SS 1999 Black Nylon Skirt', price: 900, currency: 'EUR',
  was: null, off: 0, condition: 'Pre-owned', preloved: true, image: 'https://cdn.shopify.com/s/files/1/skirt.jpg?width=600', url: 'https://intoarchive.com/products/prada-ss-1999-black-nylon-skirt?variant=1', ...o
});

test('every trend has what the page needs', () => {
  assert.ok(TRENDS.length >= 5 && TRENDS.length <= 24);
  assert.equal(new Set(TRENDS.map(t => t.key)).size, TRENDS.length);
  for (const t of TRENDS) {
    assert.match(t.key, /^[a-z-]+$/);
    assert.ok(t.title && t.text && t.sources.length >= 1 && t.must instanceof RegExp, t.key);
    assert.ok(t.searches.length >= 6, `${t.key} has enough searches to fill a row`);
    for (const s of t.searches) assert.ok(s.by && s.q && (s.c === 'new' || s.c === 'secondhand'), `${t.key}: ${s.by}`);
    assert.ok(t.searches.some(s => s.c === 'new') && t.searches.some(s => s.c === 'secondhand'), `${t.key} mixes new and pre-owned`);
    // Every trend is in a category the site shows, and men's trends say who they are for.
    assert.ok(t.cats.length >= 1 && t.cats.every(c => CATEGORIES.some(x => x.key === c)), `${t.key} has a category`);
    assert.ok(t.who === undefined || t.who === 'men' || t.who === 'women', `${t.key}: who`);
    if (t.cats.includes('women')) assert.equal(t.who, 'women', `${t.key} leaves out men's pieces`);
  }
  // Each category has enough trends to fill three rows on the homepage (10 pieces a trend).
  for (const c of CATEGORIES) assert.ok(TRENDS.filter(t => t.cats.includes(c.key)).length >= 2, `${c.key} has trends`);
});

test('men\'s trends show only men\'s pieces, and women\'s trends leave them out', () => {
  const polos = TRENDS.find(t => t.key === 'men-polos');
  const by = polos.searches.find(s => s.by === 'Gucci');
  const polo = (title, url = 'https://intoarchive.com/products/gucci-polo') => deal({ title, url, price: 300 });
  assert.equal(polos.who, 'men');
  assert.equal(fits(polo('Gucci Men\'s Navy Polo Shirt'), polos, by), true);
  assert.equal(fits(polo('Gucci Navy Polo Homme'), polos, by), true);
  // Said in the listing's own address instead of its title.
  assert.equal(fits(polo('Gucci Navy Polo Shirt', 'https://intoarchive.com/products/mens-gucci-navy-polo-shirt'), polos, by), true);
  assert.equal(fits(polo('Gucci Navy Polo Shirt'), polos, by), false, 'doesn\'t say it is a men\'s piece');
  assert.equal(fits(polo('Gucci Women\'s Navy Polo Shirt'), polos, by), false, 'women\'s is not men\'s');
  // The other way round: a women's trend.
  assert.equal(skirts.who, 'women');
  assert.equal(fits(deal(), skirts, prada), true);
  assert.equal(fits(deal({ title: 'Prada Men\'s Pleated Skirt' }), skirts, prada), false);
  assert.equal(fits(deal({ title: 'Prada Women\'s Pleated Skirt' }), skirts, prada), true);
  // A trend for everyone (shoes, accessories) takes both.
  const derbies = TRENDS.find(t => t.key === 'derbies');
  const d = derbies.searches.find(s => s.by === 'Prada');
  assert.equal(fits(deal({ title: 'Prada Men\'s Leather Derby Shoes', url: 'https://intoarchive.com/products/prada-derby' }), derbies, d), true);
  assert.equal(fits(deal({ title: 'Prada Leather Derby Shoes', url: 'https://intoarchive.com/products/prada-derby' }), derbies, d), true);
  // A wholesale site is not a shop.
  assert.equal(fits(deal({ site: 'b2b.luxuness.com' }), skirts, prada), false);
});

test('a listing is shown only as the designer\'s own piece, from a shop with its own address', () => {
  assert.equal(fits(deal(), skirts, prada), true);
  // Not the designer that was searched for, and not the trend's piece.
  assert.equal(fits(deal({ title: 'Black Nylon Skirt', url: 'https://intoarchive.com/products/black-nylon-skirt' }), skirts, prada), false);
  assert.equal(fits(deal({ title: 'Prada Black Nylon Trousers' }), skirts, prada), false);
  assert.equal(fits(deal({ title: 'Prada skirt and jacket set' }), skirts, prada), false);
  // Shops without their own address, and throwaway addresses.
  assert.equal(fits(deal({ site: 'fsygg0-5m.myshopify.com' }), skirts, prada), false);
  assert.equal(fits(deal({ site: 'wkecz.top' }), skirts, prada), false);
  // Copies, perfume, other scripts, no picture.
  assert.equal(fits(deal({ title: 'Prada inspired pleated skirt' }), skirts, prada), false);
  assert.equal(fits(deal({ title: 'Prada skirt マルニ' }), skirts, prada), false);
  assert.equal(fits(deal({ image: null }), skirts, prada), false);
  assert.equal(fits(deal({ site: 'myrunwayarchive.com' }), skirts, prada), false);
  const gold = TRENDS.find(t => t.key === 'gold');
  const rabanne = gold.searches.find(s => s.by === 'Paco Rabanne');
  assert.equal(fits(deal({ title: '1 Million Gold Elixir Intense by Paco Rabanne for Men 3.4 oz Spray' }), gold, rabanne), false);
  assert.equal(fits(deal({ title: 'Paco Rabanne gold necklace' }), gold, rabanne), false);
  assert.equal(fits(deal({ title: 'Paco Rabanne Gold Chainmail Top' }), gold, rabanne), true);
});

test('the designer may be named by the listing\'s address when the title leaves it out', () => {
  const outnet = deal({ source: 'THE OUTNET', site: 'theoutnet.com', title: 'Pleated crepe midi skirt', price: 300, preloved: false, url: 'https://www.theoutnet.com/products/dries-van-noten-pleated-crepe-midi-skirt-123' });
  assert.equal(fits(outnet, skirts, dries), true);
  assert.equal(fits({ ...outnet, url: 'https://www.theoutnet.com/products/pleated-crepe-midi-skirt-123' }, skirts, dries), false);
  // The designer's own boutique: its name is the shop.
  assert.equal(fits(deal({ source: 'Dries Van Noten', site: 'driesvannoten.com', title: 'Long printed skirt', price: 1095, preloved: false, url: 'https://www.driesvannoten.com/products/long-printed-skirt' }), skirts, dries), true);
});

test('prices: a floor per trend, doubled for new pieces from shops we don\'t know, in a currency people can read', () => {
  const floor = skirts.floor.new;
  const known = { source: 'italist', site: 'italist.com', preloved: false, title: 'Dries Van Noten Wool Skirt' };
  const unknown = { source: 'Some Boutique', site: 'someboutique.com', preloved: false, title: 'Dries Van Noten Wool Skirt' };
  assert.equal(trusted(deal(known), dries), true);
  assert.equal(trusted(deal({ site: 'driesvannoten.com' }), dries), true);
  assert.equal(trusted(deal(unknown), dries), false);
  assert.equal(fits(deal({ ...known, price: floor }), skirts, dries), true);
  assert.equal(fits(deal({ ...unknown, price: floor * 2 - 1 }), skirts, dries), false);
  assert.equal(fits(deal({ ...unknown, price: floor * 2 }), skirts, dries), true);
  assert.equal(fits(deal({ price: skirts.floor.secondhand - 1 }), skirts, prada), false);
  assert.equal(fits(deal({ currency: 'TRY', price: 20000 }), skirts, prada), false);
  assert.equal(fits(deal({ currency: 'TRY', price: 20000 }), skirts, prada, 'TRY'), true);
  assert.equal(fits(deal({ currency: 'GBP' }), skirts, prada), true);
});

test('titles lose stock codes, the shop\'s name and the designer\'s name at the start', () => {
  assert.equal(tidy('RU02F4636_RIBWSL_48 | SHEER HOODED LS T'), 'SHEER HOODED LS T');
  assert.equal(tidy('[WW59579] Valentino Garavani | Maxi Skirt'), 'Valentino Garavani Maxi Skirt');
  assert.equal(tidy('Dion Lee Black Denim Corset Size Medium | Muse Boutique', 'Muse Boutique'), 'Dion Lee Black Denim Corset Size Medium');
  assert.equal(tidy('Prada  Nylon\nSkirt'), 'Prada Nylon Skirt');
  assert.equal(tidy('Acne Studios MN-SHIR000971 Shirt Check Black White', '', ['Acne Studios']), 'Shirt Check Black White');
  assert.equal(tidy('PRADA Sequin Tote Bag Nylon Orange Black Auth 162878V', '', ['Prada']), 'Sequin Tote Bag Nylon Orange Black');
  assert.equal(tidy("Simone Rocha - Women's Ribbon Skirt - (Black)", '', ['Simone Rocha']), "Women's Ribbon Skirt - (Black)");
  assert.equal(tidy('Comme Des Garcons SHIRT Button Up Shirt', '', ['Comme des Gar\u00e7ons', 'cdg']), 'SHIRT Button Up Shirt');
  // Years and sizes stay; a title that is only the designer's name stays whole.
  assert.equal(tidy('Prada SS 1999 Black Nylon Skirt 1990-2000', '', ['Prada']), 'SS 1999 Black Nylon Skirt 1990-2000');
  assert.equal(tidy('Vintage 90s Prada skirt', '', ['Prada']), 'Vintage 90s Prada skirt');
  assert.equal(tidy('Prada', '', ['Prada']), 'Prada');
  assert.equal(shopName('Browns | Designer Fashion & Homeware for Men & Women'), 'Browns');
  assert.equal(shopName('Dover Street Market London'), 'Dover Street Market London');
});

test('a row takes one piece per search in turn, two per shop at most, new pieces first', () => {
  const trend = { ...skirts, searches: [prada, dries] };
  const lists = [
    [deal({ title: 'Prada Skirt A' }), deal({ title: 'Prada Skirt B' }), deal({ title: 'Prada Skirt C' }), deal({ title: 'Prada Skirt D', site: 'otherarchive.com' }), deal({ title: 'Prada Skirt A' })],
    [deal({ title: 'Dries Van Noten Skirt E', site: 'someboutique.com', price: 500, currency: 'USD', preloved: false }),
      deal({ title: 'Long printed skirt', source: 'Dries Van Noten', site: 'driesvannoten.com', price: 1095, preloved: false, url: 'https://www.driesvannoten.com/products/long-printed-skirt' })]
  ];
  const picked = choose(lists, trend, { count: 10 });
  // New first, the designer's own boutique before the shop we don't know; then pre-owned, two from one shop.
  assert.deepEqual(picked.map(d => d.title), ['Long printed skirt', 'Skirt E', 'Skirt A', 'Skirt B', 'Skirt D']);
  assert.deepEqual(picked.map(d => d.designer), ['Dries Van Noten', 'Dries Van Noten', 'Prada', 'Prada', 'Prada']);
  assert.equal(choose(lists, trend, { count: 2 }).length, 2);
});

function app({ fail = false } = {}) {
  const calls = [];
  const source = {
    name: 'Shopify stores',
    async searchByImage() { return []; },
    async searchByText(query, opts) {
      calls.push({ query, ...opts });
      if (fail) throw new Error('down');
      const by = query.replace(/ (pleated )?skirt$/, '');
      return [1, 2, 3].map(n => deal({ id: `shop:${query}:${n}`, title: `${by} skirt ${n}`, site: `${by.toLowerCase().replace(/[^a-z]/g, '')}-archive${n}.com`, price: 400, preloved: opts.condition === 'secondhand', url: `https://example.com/products/${n}` }));
    }
  };
  const config = { tokenSecret: 's', tokenTtl: 3600, appTokenTtl: 86400, allowedOrigins: ['https://ppoeesque.com'], shopDomain: 'ppoeesque.com', buyerCountry: 'NL', shopCurrency: 'EUR',
    freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, independentDesigners: [], blockedBrands: [], shops: { enabled: false }, trends: { enabled: true, pieces: 10 } };
  // The store stamps what it keeps with the real clock, so the test's clock starts at the real time too.
  let t = Date.now();
  const handler = createHandler({ config, db: openDb(':memory:'), vision: {}, sources: [source], now: () => new Date(t) });
  const get = (path, headers = {}) => handler.fetch(new Request(`https://finder.test${path}`, { headers }), {});
  return { get, calls, later: ms => { t += ms; } };
}

test('the page gets the list of trends, and one trend\'s pieces with fresh prices', async () => {
  const { get, calls, later } = app();
  const list = await get('/api/trends', { origin: 'https://ppoeesque.com' });
  assert.equal(list.status, 200);
  assert.equal(list.headers.get('access-control-allow-origin'), 'https://ppoeesque.com');
  const { season, trends, categories } = await list.json();
  assert.match(season, /2027/);
  assert.deepEqual(trends.map(t => t.key), TRENDS.map(t => t.key));
  assert.deepEqual(Object.keys(trends[0]).sort(), ['cats', 'key', 'sources', 'text', 'title']);
  // The categories to pick from, and which trends are in each.
  assert.deepEqual(categories, [{ key: 'women', title: 'Women' }, { key: 'men', title: 'Men' }, { key: 'shoes', title: 'Shoes' }, { key: 'bags', title: 'Bags' }, { key: 'accessories', title: 'Accessories' }]);
  assert.deepEqual(trends.find(t => t.key === 'men-sandals').cats, ['men', 'shoes']);

  const r = await get('/api/trends/skirts');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'public, max-age=60');
  const data = await r.json();
  assert.equal(data.pieces.length, 10);
  assert.equal(calls.length, skirts.searches.length);
  assert.deepEqual([calls[0].query, calls[0].condition, calls[0].country, calls[0].currency, calls[0].minPrice], ['Prada skirt', 'secondhand', 'NL', 'EUR', skirts.floor.secondhand]);
  // New pieces first; every piece carries what a card shows, and nothing else.
  const firstUsed = data.pieces.findIndex(p => p.preloved);
  assert.ok(firstUsed > 0 && data.pieces.slice(firstUsed).every(p => p.preloved));
  assert.deepEqual(Object.keys(data.pieces[0]).sort(), ['condition', 'currency', 'designer', 'id', 'image', 'off', 'preloved', 'price', 'site', 'source', 'title', 'url', 'was']);

  // Asked again within 9 minutes: no new searches. After that, prices are fetched again.
  await get('/api/trends/skirts');
  assert.equal(calls.length, skirts.searches.length);
  later(8 * 60_000);
  await get('/api/trends/skirts');
  assert.equal(calls.length, skirts.searches.length);
  later(2 * 60_000);
  await get('/api/trends/skirts');
  assert.equal(calls.length, skirts.searches.length * 2);

  assert.equal((await get('/api/trends/nope')).status, 404);
  // The shopper's country decides which shops ship to them, and the currency.
  const us = await (await get('/api/trends/skirts?country=US')).json();
  assert.deepEqual([us.country, us.currency], ['US', 'USD']);
});

test('when the catalogue can\'t be reached the page is told, and nothing is kept', async () => {
  const { get, calls } = app({ fail: true });
  const r = await get('/api/trends/skirts');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await r.json(), { key: 'skirts', country: 'NL', currency: 'EUR', pieces: [], error: 'busy' });
  await get('/api/trends/skirts');
  assert.equal(calls.length, skirts.searches.length * 2);
});

test('searching the catalogue by words: one condition, a price floor, and one more try when asked to wait', async () => {
  const sent = [], waits = [];
  let n = 0;
  const fetchImpl = async (url, init) => {
    sent.push(JSON.parse(init.body).params.arguments.catalog);
    if (n++ === 0) return new Response(JSON.stringify({ error: { message: 'Rate limit exceeded' } }), { status: 429, headers: { 'retry-after': '1' } });
    return new Response(JSON.stringify({ result: { structuredContent: { products: [{ id: 'gid://shopify/p/1', title: 'Prada Skirt', media: [{ url: 'https://cdn.shopify.com/a.jpg' }],
      variants: [{ id: 'gid://shopify/ProductVariant/9', url: 'https://www.intoarchive.com/products/prada-skirt?variant=9', price: { amount: 90195, currency: 'EUR' }, condition: ['secondhand'], seller: { name: 'Into Archive', url: 'https://intoarchive.com', domain: 'into-archive.myshopify.com' } }] }] } } }));
  };
  const cat = createShopCatalog({ fetchImpl, sleep: async ms => { waits.push(ms); } });
  const found = await cat.searchByText('Prada skirt', { country: 'DE', currency: 'EUR', condition: 'secondhand', minPrice: 60 });
  assert.deepEqual(waits, [1000]);
  assert.equal(sent.length, 2);
  assert.equal(sent[1].query, 'Prada skirt');
  assert.equal(sent[1].like, undefined);
  assert.deepEqual(sent[1].filters, { ships_to: { country: 'DE' }, available: true, condition: ['secondhand'], price: { min: 6000 } });
  assert.deepEqual([found[0].title, found[0].price, found[0].preloved, found[0].site, found[0].domain], ['Prada Skirt', 901.95, true, 'intoarchive.com', 'into-archive.myshopify.com']);
});

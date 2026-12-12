import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyToken, makeToken } from '../src/token.js';
import { matchOwn, cleanAttrs, guessProduct } from '../src/match.js';
import { mapListing, createEbay } from '../src/ebay.js';
import { normalizeItems } from '../src/vision.js';
import { createCatalog, toProduct } from '../src/catalog.js';
import { openDb } from '../src/db.js';
import { createMockVision } from '../src/mock.js';
import { cleanDeal } from '../src/server.js';

const SECRET = 'test-secret';

test('token: accepts what the theme section signs', () => {
  // Same steps as the Liquid: payload = "id.member.ts", sig = hmac_sha256(payload, secret) in hex.
  const ts = 1_765_500_000;
  const payload = `7712345.1.${ts}`;
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('hex');
  assert.deepEqual(verifyToken(`${payload}.${sig}`, SECRET, 3600, ts + 10), { customerId: '7712345', member: true });
  assert.deepEqual(verifyToken(makeToken(0, false, SECRET, ts), SECRET, 3600, ts), { customerId: null, member: false });
});

test('token: rejects tampering, expiry and junk', () => {
  const ts = 1_765_500_000;
  const good = makeToken(42, false, SECRET, ts);
  const upgraded = good.replace('42.0.', '42.1.');
  assert.equal(verifyToken(upgraded, SECRET, 3600, ts), null);
  assert.equal(verifyToken(good, 'other-secret', 3600, ts), null);
  assert.equal(verifyToken(good, SECRET, 3600, ts + 3601), null);
  assert.equal(verifyToken(good, SECRET, 3600, ts - 1000), null);
  assert.equal(verifyToken('nonsense', SECRET, 3600, ts), null);
  assert.equal(verifyToken(good, '', 3600, ts), null);
});

test('catalog keyword tags read the real PPOEESQUE products sensibly', async () => {
  const fs = await import('node:fs/promises');
  const raw = JSON.parse(await fs.readFile(new URL('./fixtures/products.json', import.meta.url))).products;
  const tags = Object.fromEntries(raw.map(r => { const p = toProduct(r, 'ppoeesque.com', 'EUR'); return [p.handle, guessProduct(p)]; }));
  assert.equal(tags['plein-sud'].category, 'blazer');
  assert.equal(tags['blue-fringe-flare-jeans'].category, 'jeans');
  assert.equal(tags['ss2007-black-bubble-hem-dress'].category, 'dress');
  assert.equal(tags['miumiu-red-python-leather-shoulder-bag'].color, 'red');
  assert.equal(tags['naomi-gilon'].isFashion, false);
});

test('matchOwn finds the shop piece that matches a detected item', () => {
  const products = [
    { id: '1', title: 'Black feather trim tailored jacket', vendor: 'Plein Sud', price: 650, currency: 'EUR', url: 'https://ppoeesque.com/products/plein-sud', image: null, attrs: cleanAttrs({ category: 'blazer', color: 'black', styles: ['evening'], gender: 'women' }) },
    { id: '2', title: 'Red python shoulder bag', vendor: 'Miu Miu', price: 857, currency: 'EUR', url: 'https://ppoeesque.com/products/x', image: null, attrs: cleanAttrs({ category: 'bag', color: 'red', gender: 'women' }) }
  ];
  const jacket = cleanAttrs({ category: 'blazer', color: 'black', styles: ['evening', 'edgy'], gender: 'women' });
  const out = matchOwn(jacket, products);
  assert.equal(out.length, 1);
  assert.equal(out[0].vendor, 'Plein Sud');
  assert.ok(out[0].match >= 90);
  assert.equal(matchOwn(cleanAttrs({ category: 'sneakers', color: 'white' }), products).length, 0);
});

test('normalizeItems clamps boxes and drops unknown categories', () => {
  const items = normalizeItems([
    { label: 'Jacket', category: 'blazer', color: 'black', hex: '#111111', pattern: 'solid', styles: [], gender: 'women', box: { x_min: -20, y_min: 10, x_max: 640, y_max: 2000 } },
    { label: 'Thing', category: 'spaceship', color: 'black', hex: '#111111', box: { x_min: 0, y_min: 0, x_max: 10, y_max: 10 } },
    { label: 'Tiny', category: 'bag', color: 'red', hex: 'nope', box: { x_min: 5, y_min: 5, x_max: 6, y_max: 6 } }
  ], 1280, 960);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0].box, { x: 0, y: 0.01, w: 0.5, h: 0.99 });
  assert.equal(items[1].box, null);
  assert.equal(items[1].hex, '#c8202f');
});

test('mapListing keeps discount data and refuses non-https links', () => {
  const d = mapListing({ itemId: 'v1|123|0', title: 'Prada dress', price: { value: '180.00', currency: 'EUR' }, marketingPrice: { originalPrice: { value: '300.00' }, discountPercentage: '40' }, condition: 'Pre-owned', image: { imageUrl: 'https://i.ebayimg.com/x.jpg' }, itemWebUrl: 'https://www.ebay.de/itm/123', itemAffiliateWebUrl: 'https://www.ebay.de/itm/123?mkcid=1' });
  assert.equal(d.price, 180); assert.equal(d.was, 300); assert.equal(d.off, 40);
  assert.equal(d.url, 'https://www.ebay.de/itm/123?mkcid=1');
  assert.equal(mapListing({ itemId: '1', price: { value: '5' }, itemWebUrl: 'javascript:alert(1)' }), null);
});

test('eBay client: token once, marketplace and affiliate headers, retry on 401', async () => {
  const calls = [];
  let searches = 0;
  const fetchImpl = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes('oauth2/token')) return new Response(JSON.stringify({ access_token: `tok${calls.length}`, expires_in: 7200 }));
    searches++;
    if (searches === 1) return new Response('expired', { status: 401 });
    return new Response(JSON.stringify({ itemSummaries: [{ itemId: '9', title: 'Jacket', price: { value: '99.00', currency: 'EUR' }, itemWebUrl: 'https://www.ebay.de/itm/9' }] }));
  };
  const ebay = createEbay({ clientId: 'id', clientSecret: 'sec', marketplace: 'EBAY_DE', currency: 'EUR', categoryId: '11450', campaignId: '5338', fetchImpl });
  const out = await ebay.searchByImage('/9j/abc', { maxPrice: 250 });
  assert.equal(out.length, 1);
  const search = calls.filter(c => c.url.includes('search_by_image')).at(-1);
  assert.match(search.url, /category_ids=11450/);
  assert.match(decodeURIComponent(search.url), /price:\[\.\.250\],priceCurrency:EUR/);
  assert.equal(search.opts.headers['X-EBAY-C-MARKETPLACE-ID'], 'EBAY_DE');
  assert.equal(search.opts.headers['X-EBAY-C-ENDUSERCTX'], 'affiliateCampaignId=5338');
  assert.equal(JSON.parse(search.opts.body).image, '/9j/abc');
  assert.equal(calls.filter(c => c.url.includes('oauth2/token')).length, 2, 'fetches a new token after a 401');
});

test('catalog tags each product once and skips non-fashion', async () => {
  const db = openDb(':memory:');
  let described = 0;
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: async ps => { described += ps.length; return vision.describeProducts(ps); } });
  const list = await catalog.list();
  assert.equal(list.length, 5);
  assert.ok(list.every(p => p.url.startsWith('https://ppoeesque.com/products/')));
  await catalog.refresh();
  assert.equal(described, 6, 'unchanged products are not tagged again');
});

test('cleanDeal keeps known fields only', () => {
  assert.equal(cleanDeal({ id: 'x', price: 'abc', url: 'https://a' }), null);
  const d = cleanDeal({ id: 'ebay:1', price: 10, url: 'https://www.ebay.de/itm/1', image: 'http://insecure', extra: 'drop me', off: 250 });
  assert.equal(d.image, null); assert.equal(d.off, 99); assert.equal('extra' in d, false);
});

test('vision: sends the photo with structured output and fallbacks, handles refusals', async () => {
  const { createVision } = await import('../src/vision.js');
  const seen = [];
  const reply = { stop_reason: 'end_turn', parsed_output: { note: '', items: [{ label: 'Black jacket', category: 'blazer', color: 'black', hex: '#101010', pattern: 'solid', styles: ['edgy'], gender: 'women', box: { x_min: 100, y_min: 50, x_max: 600, y_max: 700 } }] } };
  const client = { beta: { messages: { parse: async params => { seen.push(params); return reply; } } } };
  const vision = createVision({ model: 'claude-opus-5-5', client });
  const out = await vision.detect('/9j/abc', 1000, 1000);
  assert.equal(out.items[0].category, 'blazer');
  assert.deepEqual(out.items[0].box, { x: 0.1, y: 0.05, w: 0.5, h: 0.65 });
  const p = seen[0];
  assert.equal(p.model, 'claude-opus-5-5');
  assert.equal(p.fallbacks, 'default');
  assert.deepEqual(p.betas, ['server-side-fallback-2026-07-01']);
  assert.equal(p.output_config.effort, 'low');
  assert.equal(p.output_config.format.type, 'json_schema');
  assert.equal(p.messages[0].content[0].source.data, '/9j/abc');
  assert.match(p.messages[0].content[1].text, /1000 x 1000 pixels/);

  reply.stop_reason = 'refusal'; reply.parsed_output = null;
  await assert.rejects(vision.detect('/9j/abc', 1000, 1000), e => e.code === 'refused');
});

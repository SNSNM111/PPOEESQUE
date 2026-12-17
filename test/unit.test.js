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

test('Shopify Catalog: photo search request, pre-loved first, own shop left out', async () => {
  const { createShopCatalog } = await import('../src/shopcat.js');
  const calls = [];
  const product = (id, cond, domain, price, list) => ({ id: `gid://shopify/p/${id}`, title: `Blazer ${id}`, media: [{ url: `https://cdn.shopify.com/${id}.jpg` }],
    variants: [{ id: `gid://shopify/ProductVariant/${id}`, price: { amount: price, currency: 'EUR' }, ...(list ? { list_price: { amount: list, currency: 'EUR' } } : {}), condition: [cond],
      url: `https://${domain}/products/${id}?variant=1&_gsid=abc&utm_source=shopify`, seller: { name: `Shop ${id}`, domain } }] });
  const fetchImpl = async (url, opts) => {
    if (url.includes('access_token')) { calls.push({ token: JSON.parse(opts.body) }); return new Response(JSON.stringify({ access_token: 'h.' + Buffer.from(JSON.stringify({ exp: 4102444800 })).toString('base64url') + '.s' })); }
    const body = JSON.parse(opts.body); calls.push({ url, auth: opts.headers.Authorization, catalog: body.params.arguments.catalog, profile: body.params.arguments.meta['ucp-agent'].profile });
    const cond = body.params.arguments.catalog.filters.condition[0];
    const products = cond === 'secondhand' ? [product('a', 'secondhand', 'resale.example', 22500, 268000), product('own', 'secondhand', 'ppoeesque.com', 65000)] : [product('b', 'new', 'new.example', 7495), product('a', 'secondhand', 'resale.example', 22500)];
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { structuredContent: { products } } }));
  };
  const cat = createShopCatalog({ clientId: 'cid', clientSecret: 'sec', excludeDomains: ['ppoeesque.com'], fetchImpl });
  const out = await cat.searchByImage('/9j/abc', { query: 'Black blazer', country: 'DE', maxPrice: 300 });
  assert.deepEqual(out.map(d => d.id), ['shop:ProductVariant/a', 'shop:ProductVariant/b']);
  assert.deepEqual(out[0], { id: 'shop:ProductVariant/a', source: 'Shop a', domain: 'resale.example', title: 'Blazer a', price: 225, currency: 'EUR', was: 2680, off: 92, condition: 'Pre-owned', preloved: true, image: 'https://cdn.shopify.com/a.jpg?width=600', url: 'https://resale.example/products/a?variant=1&_gsid=abc&utm_source=shopify' });
  const search = calls.filter(c => c.catalog);
  assert.equal(calls[0].token.grant_type, 'client_credentials');
  assert.equal(search.length, 2);
  assert.match(search[0].auth, /^Bearer h\./);
  assert.equal(search[0].url, 'https://catalog.shopify.com/api/ucp/mcp');
  assert.match(search[0].profile, /^https:\/\/shopify\.dev\/ucp\/agent-profiles\//);
  assert.deepEqual(search[0].catalog.like, [{ image: { content_type: 'image/jpeg', data: '/9j/abc' } }]);
  assert.equal(search[0].catalog.query, 'Black blazer');
  assert.deepEqual(search[0].catalog.filters, { ships_to: { country: 'DE' }, available: true, price: { max: 30000 }, condition: ['secondhand'] });
  assert.equal(calls.filter(c => c.token).length, 1, 'the token is reused');

  const anon = createShopCatalog({ fetchImpl });
  await anon.searchByImage('/9j/abc', { conditions: ['new'] });
  assert.equal(calls.at(-1).auth, undefined, 'works without a key');
  assert.equal(calls.at(-1).catalog.catalog_id, undefined, 'no saved catalog: no commission');
  assert.equal(anon.affiliate, false);
});

test('Shopify Catalog: commission links stay exactly as returned, promoted ones are marked', async () => {
  const { createShopCatalog } = await import('../src/shopcat.js');
  const sent = [];
  const attr = 'shcgid=cat123&shclid=clk_1';
  const v = (id, extra) => ({ id: `gid://shopify/ProductVariant/${id}?${attr}`, price: { amount: 10000, currency: 'EUR' }, condition: ['new'],
    url: `https://shop.example/products/${id}?variant=${id}&_gsid=clk_1&utm_source=shopify&utm_medium=catalog&${attr}`, seller: { name: 'Shop', domain: 'shop.example' }, ...extra });
  const fetchImpl = async (url, opts) => {
    sent.push(JSON.parse(opts.body).params.arguments.catalog);
    const products = [{ id: 'gid://shopify/p/1', title: 'Coat', variants: [v(1, { placement: { type: 'affiliate', commission: { percentage: { value: 1.5 } } } })] }, { id: 'gid://shopify/p/2', title: 'Skirt', variants: [v(2)] }];
    return new Response(JSON.stringify({ jsonrpc: '2.0', id: 1, result: { structuredContent: { products } } }));
  };
  const cat = createShopCatalog({ catalogId: 'cat123', fetchImpl });
  assert.equal(cat.affiliate, true);
  const out = await cat.searchByImage('/9j/abc', { conditions: ['new'] });
  assert.equal(sent[0].catalog_id, 'cat123');
  assert.deepEqual(out.map(d => d.id), ['shop:ProductVariant/1', 'shop:ProductVariant/2'], 'ids without the per-search attribution');
  assert.ok(out.every(d => d.url.endsWith(attr)), 'urls keep the attribution');
  assert.equal(out[0].sponsored, true);
  assert.equal(out[1].sponsored, undefined);
});

test('Google Lens: stays inside the free monthly limit, keeps priced shop results', async () => {
  const { createLens, mapMatch } = await import('../src/lens.js');
  const { openDb } = await import('../src/db.js');
  const db = openDb(':memory:');
  const seen = [];
  const fetchImpl = async (url, opts) => {
    seen.push(url);
    if (url === 'https://serpapi.com/image') { assert.ok(opts.body instanceof FormData); assert.equal(opts.body.get('api_key'), 'k'); return new Response(JSON.stringify({ image_id: 'img1' })); }
    return new Response(JSON.stringify({ visual_matches: [
      { title: 'Feather blazer', link: 'https://www.farfetch.com/item', source: 'Farfetch', thumbnail: 'https://encrypted-tbn0.gstatic.com/x', price: { value: '€450*', extracted_value: 450, currency: '€' } },
      { title: 'A blog post', link: 'https://blog.example/post', source: 'Blog' },
      { title: 'Odd currency', link: 'https://x.example/', price: { extracted_value: 9, currency: '¤' } }
    ] }));
  };
  const lens = createLens({ apiKey: 'k', country: 'NL', monthlyLimit: 2, db, month: () => '2026-12', fetchImpl });
  const out = await lens.searchByImage('/9j/abc', { query: 'Black blazer' });
  assert.equal(out.length, 1);
  assert.deepEqual({ ...out[0], id: undefined }, { id: undefined, source: 'Farfetch', title: 'Feather blazer', price: 450, currency: 'EUR', was: null, off: 0, condition: '', preloved: null, image: 'https://encrypted-tbn0.gstatic.com/x', url: 'https://www.farfetch.com/item' });
  const params = new URL(seen[1]).searchParams;
  assert.equal(params.get('engine'), 'google_lens'); assert.equal(params.get('image_id'), 'img1'); assert.equal(params.get('q'), 'Black blazer'); assert.equal(params.get('country'), 'nl');
  await lens.searchByImage('/9j/abc');
  assert.equal(await lens.left(), 0);
  assert.equal(await lens.searchByImage('/9j/abc'), null, 'over the free limit: skipped');
  assert.equal(seen.length, 4, 'no calls once the limit is reached');
  assert.equal(createLens({ apiKey: '', db, month: () => '2026-12' }).enabled, false);
  assert.equal(mapMatch({ link: 'http://insecure.example', price: { extracted_value: 5, currency: '€' } }), null);
});

test('search links: the right resale shops for the shopper country, worldwide', async () => {
  const { searchLinks } = await import('../src/links.js');
  const nl = searchLinks('Black feather blazer', 'NL');
  assert.deepEqual(nl.map(l => l.name), ['Vinted', 'Vestiaire Collective', 'Catawiki', 'Marktplaats', 'Depop', 'Grailed', 'eBay']);
  assert.equal(nl[0].url, 'https://www.vinted.nl/catalog?search_text=Black%20feather%20blazer');
  assert.equal(nl[3].url, 'https://www.marktplaats.nl/q/Black%20feather%20blazer/');
  assert.equal(nl[6].url, 'https://www.ebay.nl/sch/i.html?_nkw=Black%20feather%20blazer&_sacat=11450');
  assert.equal(searchLinks('Bag', 'BE').find(l => l.name === '2dehands').url, 'https://www.2dehands.be/q/Bag/');
  assert.ok(!searchLinks('Bag', 'DE').some(l => l.name === 'Marktplaats'));
  const us = searchLinks('Red bag', 'us');
  assert.deepEqual(us.map(l => l.name), ['Vestiaire Collective', 'The RealReal', 'Poshmark', 'Mercari', 'Depop', 'Grailed', 'eBay'], 'US shops, no Vinted or Catawiki');
  assert.ok(us.find(l => l.name === 'eBay').url.startsWith('https://www.ebay.com/'));
  assert.equal(searchLinks('Red bag', 'JP').find(l => l.name === 'Mercari').url, 'https://jp.mercari.com/search?keyword=Red%20bag');
  assert.deepEqual(searchLinks('Red bag', 'BR').map(l => l.name), ['Vestiaire Collective', 'Depop', 'Grailed', 'eBay'], 'worldwide shops everywhere');
  assert.deepEqual(searchLinks('', 'NL'), []);
});

test('mix: sources take turns, repeats dropped', async () => {
  const { mix } = await import('../src/server.js');
  const d = (id, url) => ({ id, url: url || `https://x/${id}` });
  assert.deepEqual(mix([[d('a1'), d('a2'), d('a3')], [d('b1', 'https://x/a2'), d('b2')], []]).map(x => x.id), ['a1', 'b1', 'b2', 'a3']);
});

test('Claude budget: adds up real cost and pauses before the monthly limit', async () => {
  const { costUsd, createBudget } = await import('../src/budget.js');
  const { createVision } = await import('../src/vision.js');
  const { openDb } = await import('../src/db.js');
  assert.equal(costUsd('claude-opus-5-5', { input_tokens: 1_000_000 }), 4);
  assert.equal(costUsd('claude-opus-5-5', { output_tokens: 1_000_000 }), 20);
  assert.equal(costUsd('some-new-model', { output_tokens: 1_000_000 }), 50); // unknown: priced high
  const db = openDb(':memory:');
  const budget = createBudget({ limitUsd: 0.15, db, now: () => new Date('2026-12-12T10:00:00Z') });
  let calls = 0;
  const client = { beta: { messages: { parse: async () => { calls++; return { model: 'claude-opus-5-5', stop_reason: 'end_turn', usage: { input_tokens: 3000, output_tokens: 1000 }, parsed_output: { items: [], note: 'no clothes' } }; } } } };
  const vision = createVision({ model: 'claude-opus-5-5', client, onUsage: budget.record, canSpend: async () => !(await budget.paused()) });
  await vision.detect('/9j/AAAA', 800, 1000);           // costs $0.032
  await vision.detect('/9j/AAAA', 800, 1000);           // $0.064 spent; 0.064 + 0.10 reserve < 0.15
  assert.equal(Math.round(await budget.spent() * 1000), 64);
  await assert.rejects(vision.detect('/9j/AAAA', 800, 1000), e => e.code === 'paused');
  assert.equal(calls, 2, 'Claude is not asked once the budget is used up');
  assert.equal(await budget.paused(), true);
  // A new month starts from zero.
  const next = createBudget({ limitUsd: 0.15, db, now: () => new Date('2027-01-01T00:00:00Z') });
  assert.equal(await next.paused(), false);
  // No limit set: never paused.
  assert.equal(await createBudget({ limitUsd: 0, db }).paused(), false);
});

test('Claude budget: used-up Anthropic credit pauses photo search', async () => {
  const Anthropic = (await import('@anthropic-ai/sdk')).default;
  const { createVision } = await import('../src/vision.js');
  const err = Anthropic.APIError.generate(400, { type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, undefined, new Headers());
  const client = { beta: { messages: { parse: async () => { throw err; } } } };
  const vision = createVision({ model: 'claude-opus-5-5', client });
  await assert.rejects(vision.detect('/9j/AAAA', 800, 1000), e => e.code === 'paused');
});

test('curate (hide): fast fashion left out, independent first, then pre-loved, then new (on sale first)', async () => {
  const { createCurator } = await import('../src/curate.js');
  const { curate, isFastFashion } = createCurator({ independent: ['Atelier Nord', 'studio-ana.com'], blocked: ['copyshop.example'], fastFashion: 'hide' });
  const d = (id, o) => ({ id, source: 'Shop', title: 'Black blazer', price: 100, currency: 'EUR', was: null, off: 0, condition: '', preloved: null, url: `https://shop.example/${id}`, ...o });
  const out = curate([
    d('new-full', { preloved: false }),
    d('sale', { preloved: false, off: 30, was: 140 }),
    d('zara-title', { title: 'ZARA Woman black blazer', preloved: true }),
    d('hm', { title: 'H&M blazer', preloved: true }),
    d('shein-seller', { source: 'SHEIN', preloved: true }),
    d('mango-seller', { source: 'Mango', off: 20, preloved: false }),
    d('ff-domain', { url: 'https://www2.hm.com/x', preloved: true }),
    d('extra', { url: 'https://copyshop.example/x', preloved: true }),
    d('unknown', {}),
    d('vintage', { title: 'Vintage 90s black blazer' }),
    d('preloved', { preloved: true }),
    d('indie', { source: 'Atelier Nord', preloved: false }),
    d('indie-domain', { url: 'https://www.studio-ana.com/p/1', domain: 'studio-ana.com', preloved: false })
  ]);
  assert.deepEqual(out.deals.map(x => [x.id, x.group]), [
    ['indie', 'independent'], ['indie-domain', 'independent'],
    ['vintage', 'original'], ['preloved', 'original'],
    ['sale', 'new'], ['new-full', 'new'], ['unknown', 'more']
  ]);
  assert.equal(out.blocked, 6);
  assert.ok(!out.deals.some(x => 'domain' in x));
  // Ordinary words and design names are not mistaken for brands.
  assert.equal(isFastFashion(d('a', { title: 'Dior New Look bar jacket', source: 'Archive Paris' })), false);
  assert.equal(isFastFashion(d('b', { title: 'Mango yellow silk dress', source: 'The Vintage House' })), false);
  assert.equal(isFastFashion(d('c', { title: 'Zarafa print scarf' })), false);
  assert.equal(isFastFashion(d('d', { source: 'New Look' })), true);
});

test('curate (default): designers first, fast fashion last in its section and tagged High street', async () => {
  const { createCurator } = await import('../src/curate.js');
  const { curate, isDesigner } = createCurator({ independent: ['Atelier Nord'] });
  const d = (id, o) => ({ id, source: 'Shop', title: 'Black blazer', price: 100, currency: 'EUR', was: null, off: 0, condition: '', preloved: true, url: `https://shop.example/${id}`, ...o });
  const out = curate([
    d('zara', { title: 'ZARA Woman black blazer' }),
    d('plain'),
    d('cdg', { title: 'Comme des Garçons black blazer' }),
    d('likely', { title: 'Plein Sud feather jacket' }),
    d('new-ff-sale', { source: 'SHEIN', preloved: false, off: 50, was: 40, price: 20 }),
    d('new-plain', { preloved: false }),
    d('new-prada', { title: 'Prada blazer', preloved: false }),
    d('new-sale', { preloved: false, off: 20, was: 125 }),
    d('indie', { source: 'Atelier Nord', preloved: false })
  ], { designer: 'Plein Sud' });
  assert.deepEqual(out.deals.map(x => x.id), ['indie', 'likely', 'cdg', 'plain', 'zara', 'new-prada', 'new-sale', 'new-plain', 'new-ff-sale']);
  assert.deepEqual(out.deals.filter(x => x.highStreet).map(x => x.id), ['zara', 'new-ff-sale']);
  assert.equal(out.blocked, 0);
  assert.equal(out.highStreet, 2);
  assert.ok(!out.deals.some(x => '_tier' in x || 'domain' in x));
  assert.equal(isDesigner(d('a', { title: 'Vintage Comme des Garcons Homme Plus jacket' })), true);
  assert.equal(isDesigner(d('b', { title: 'Black wool blazer' })), false);
});

test('curate: luxury shops count as new and rank with designers; resale shops by address are pre-loved', async () => {
  const { createCurator } = await import('../src/curate.js');
  const { curate, isLuxuryShop } = createCurator();
  // Google Lens listings: no condition given.
  const d = (id, url, o) => ({ id, source: 'Shop', title: 'Yellow silk wrap dress', price: 500, currency: 'EUR', was: null, off: 0, condition: '', preloved: null, url, ...o });
  const out = curate([
    d('plain', 'https://some-boutique.example/dress'),
    d('ssense', 'https://www.ssense.com/en-nl/women/product/toteme/yellow-wrap-dress/1'),
    d('boutique', 'https://www.toteme-studio.com/products/wrap-dress'),
    d('vestiaire', 'https://www.vestiairecollective.com/women-clothing/dresses/123.shtml'),
    d('ff-pre', 'https://www.farfetch.com/nl/shopping/women/pre-owned-dress-1.aspx', { title: 'Pre-owned silk wrap dress' })
  ]);
  const by = Object.fromEntries(out.deals.map(x => [x.id, x.group]));
  assert.deepEqual(by, { plain: 'more', ssense: 'new', boutique: 'new', vestiaire: 'original', 'ff-pre': 'original' });
  assert.deepEqual(out.deals.filter(x => x.group === 'new').map(x => x.id), ['ssense', 'boutique']);
  // In New, a luxury shop comes before an ordinary shop, like a designer label.
  const mixed = curate([
    d('ordinary', 'https://some-boutique.example/dress', { preloved: false }),
    d('netaporter', 'https://www.net-a-porter.com/en-nl/shop/product/1', { preloved: false })
  ]);
  assert.deepEqual(mixed.deals.map(x => x.id), ['netaporter', 'ordinary']);
  assert.equal(isLuxuryShop(d('x', 'https://shop.doverstreetmarket.com/products/x')), true);
  assert.equal(isLuxuryShop(d('y', 'https://notssense.com/x')), false);
});

test('Google Shopping: listings mapped with price, currency, sale and condition; luxury stores by name', async () => {
  const { mapProduct, currencyOf } = await import('../src/gshopping.js');
  const { createCurator } = await import('../src/curate.js');
  const base = { product_id: '1', product_link: 'https://www.google.com/search?ibp=oshop&prds=catalogid:1', thumbnail: 'https://encrypted-tbn1.gstatic.com/x' };
  const ssense = mapProduct({ ...base, title: 'Toteme wrap dress', source: 'SSENSE', price: '€590.00', extracted_price: 590, old_price: '€840.00', extracted_old_price: 840 });
  assert.equal(ssense.currency, 'EUR');
  assert.equal(ssense.was, 840);
  assert.equal(ssense.off, 30);
  assert.equal(ssense.preloved, false);
  const used = mapProduct({ ...base, product_id: '2', title: 'Silk dress', source: 'eBay', price: '€80.00', extracted_price: 80, second_hand_condition: 'used' });
  assert.equal(used.preloved, true);
  assert.equal(used.condition, 'Pre-owned');
  const resale = mapProduct({ ...base, product_id: '3', title: 'Silk dress', source: 'Vestiaire Collective', price: '€120', extracted_price: 120 });
  assert.equal(resale.preloved, null);
  assert.equal(mapProduct({ ...base, title: 'x', source: 'y', price: '', extracted_price: 0 }), null);
  assert.equal(mapProduct({ title: 'x', source: 'y', price: '€5', extracted_price: 5, product_link: 'http://insecure.example' }), null);
  assert.equal(currencyOf('152,89 €'), 'EUR');
  assert.equal(currencyOf('US$90'), 'USD');
  assert.equal(currencyOf('$90', 'AUD'), 'AUD');
  assert.equal(currencyOf('CHF 120'), 'CHF');
  assert.equal(currencyOf('90'), null);

  const { curate, isLuxuryShop } = createCurator();
  const plainShop = mapProduct({ ...base, product_id: '4', title: 'Yellow wrap dress', source: 'Some Boutique', price: '€90', extracted_price: 90 });
  const out = curate([plainShop, ssense, used, resale]);
  assert.deepEqual(out.deals.map(d => [d.source, d.group, d.condition]), [['eBay', 'original', 'Pre-owned'], ['Vestiaire Collective', 'original', 'Pre-owned'], ['SSENSE', 'new', 'New'], ['Some Boutique', 'new', 'New']]);
  assert.equal(isLuxuryShop({ source: 'NET-A-PORTER', url: 'https://www.google.com/x' }), true);
  assert.equal(isLuxuryShop({ source: 'Browns Shoes', url: 'https://www.google.com/x' }), false);
});

test('normalizeItems keeps a likely designer and era, cleaned', () => {
  const [it] = normalizeItems([{ label: 'Feather jacket', category: 'blazer', color: 'black', hex: '#000000', pattern: 'solid', styles: ['evening'], gender: 'women', designer: ' Plein  Sud<script> ', era: 'early 2000s', box: { x_min: 0, y_min: 0, x_max: 50, y_max: 50 } }], 100, 100);
  assert.equal(it.designer, 'Plein Sud script');
  assert.equal(it.era, 'early 2000s');
  const [none] = normalizeItems([{ label: 'Jeans', category: 'jeans', color: 'blue', hex: '#0000ff', pattern: 'solid', styles: [], gender: 'women', box: { x_min: 0, y_min: 0, x_max: 50, y_max: 50 } }], 100, 100);
  assert.equal(none.designer, '');
});

test('normalizeItems keeps the piece story only when the designer is recognised', () => {
  const base = { label: 'Tartan jacket', category: 'blazer', color: 'red', hex: '#aa0000', pattern: 'plaid', styles: ['vintage'], gender: 'women', era: 'mid-2000s', box: { x_min: 0, y_min: 0, x_max: 50, y_max: 50 } };
  const [it] = normalizeItems([{ ...base, designer: 'Vivienne Westwood', collection: 'Anglomania', about: 'A  signature <b>cut</b>.', checks: ['Orb buttons', '', 'Woven label', 'Lining', 'Extra'], price_low_eur: 180.4, price_high_eur: 420 }], 100, 100);
  assert.equal(it.collection, 'Anglomania');
  assert.equal(it.about, 'A signature b cut /b .');
  assert.deepEqual(it.checks, ['Orb buttons', 'Woven label', 'Lining']);
  assert.deepEqual(it.price, { low: 180, high: 420 });
  const [bad] = normalizeItems([{ ...base, designer: 'Vivienne Westwood', collection: '', about: '', checks: [], price_low_eur: 500, price_high_eur: 100 }], 100, 100);
  assert.equal(bad.price, null, 'a range that runs backwards is dropped');
  const [unknown] = normalizeItems([{ ...base, designer: '', collection: 'Anglomania', about: 'Guess', checks: ['x'], price_low_eur: 10, price_high_eur: 20 }], 100, 100);
  assert.deepEqual([unknown.collection, unknown.about, unknown.checks, unknown.price], ['', '', [], null]);
  assert.equal(unknown.era, 'mid-2000s');
});

test('google shopping: without a designer, a second search filtered to the designer labels Google offers is merged in first', async () => {
  const { createShopping } = await import('../src/gshopping.js');
  const usage = new Map();
  const db = { usage: async k => usage.get(k) || 0, addUsage: async k => usage.set(k, (usage.get(k) || 0) + 1) };
  const asked = [];
  const item = (id, source, price) => ({ product_id: id, product_link: `https://www.google.com/shopping/product/${id}`, source, title: `${source} piece`, price: `€${price}`, extracted_price: price });
  const filters = [{ type: 'Brand', options: [{ text: 'MANGO', shoprs: 'm' }, { text: 'Céline', shoprs: 'c' }, { text: 'Proenza Schouler', shoprs: 'p' }, { text: 'Y.A.S', shoprs: 'y' }] }];
  const fetchImpl = async url => {
    const q = new URL(url).searchParams;
    asked.push(q.get('shoprs'));
    const list = q.get('shoprs') ? [item('a', 'Mytheresa', 640), item('same', 'SSENSE', 300)] : [item('b', 'Some Shop', 40), item('same', 'SSENSE', 300)];
    return new Response(JSON.stringify({ shopping_results: list, filters }));
  };
  const shop = createShopping({ apiKey: 'k', db, month: () => '2026-12', fetchImpl });
  const out = await shop.searchByImage(null, { query: 'wide jeans', country: 'NL', currency: 'EUR' });
  assert.deepEqual(asked, [null, 'c||p'], 'only the designer labels, joined');
  assert.deepEqual(out.map(d => d.source), ['Mytheresa', 'Some Shop', 'SSENSE']);
  assert.deepEqual(out.debug.labels, ['Céline', 'Proenza Schouler']);
  assert.equal(await shop.left(), 248);
  asked.length = 0;
  await shop.searchByImage(null, { query: 'Dior gown', country: 'NL', currency: 'EUR', designer: 'Dior' });
  assert.deepEqual(asked, [null], 'a recognised designer is already in the search');
  assert.equal(await shop.left(), 247);
});

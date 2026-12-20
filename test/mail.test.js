import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken, ratingsKey, mailSig, unsubKey } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';
import { createMailer } from '../src/mailer.js';

// Price alert emails: only to the shopper's own signed account email, only when turned on, at most
// once a day, only alerts not already seen, and always with a working "Stop these emails" link.

const SECRET = 's3cret', KEY = ratingsKey(SECRET);
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 365 * 86400, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com'], shopDomain: 'ppoeesque.com', apiUrl: 'https://api.example',
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: [], blockedBrands: [], shops: { enabled: true, monthly: 3, visitorDaily: 2, maxProducts: 500, refreshHours: 24 },
  email: { key: 're_test', from: 'PPOEESQUE <alerts@ppoeesque.com>', replyTo: '', dailyMax: 90, address: '' }
};

const shop = { prices: new Map() };
const catalogSource = {
  name: 'Shopify stores',
  searchByImage: async () => [],
  lookup: async ids => new Map(ids.filter(id => shop.prices.has(id)).map(id => [id, shop.prices.get(id)])),
  searchByText: async () => []
};

// A stand-in for Resend: keeps what was sent, or answers with an error.
const resend = { sent: [], fail: 0 };
async function fakeFetch(url, opts = {}) {
  const u = String(url);
  if (u === 'https://api.resend.com/emails') {
    if (resend.fail) return new Response(JSON.stringify({ message: 'The ppoeesque.com domain is not verified.' }), { status: resend.fail });
    resend.sent.push({ headers: opts.headers, body: JSON.parse(opts.body) });
    return new Response(JSON.stringify({ id: `email_${resend.sent.length}` }), { status: 200 });
  }
  if (u.startsWith('http://127.0.0.1')) return fetch(url, opts);
  return new Response('not found', { status: 404 });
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
const token = id => makeToken(id, false, SECRET, Math.floor(clock / 1000));
const run = async () => (await fetch(`${base}/alerts/run?key=${KEY}`)).json();
const emailSwitch = (t, body) => post('/api/alerts', { action: 'email', ...body }, t);
const piece = (n, title) => ({ id: `shop:ProductVariant/${n}`, source: 'Atelier Vintage', title, designer: 'Prada', price: 400, currency: 'EUR',
  image: `https://cdn.example/${n}.jpg`, url: `https://atelier.example/products/${n}`, condition: 'Pre-owned' });

test('emails go only to the signed account email, once turned on', async () => {
  const ANNA = token(8001), email = 'Anna.K@Example.com';
  let r = await post('/api/alerts', { action: 'list' }, ANNA);
  assert.deepEqual((await r.json()).email, { ready: true, on: false, address: '' });

  r = await emailSwitch(ANNA, { on: true });
  assert.equal(r.status, 400);
  assert.equal((await r.json()).error, 'email_needed', 'the first time needs the address from the shop');
  r = await emailSwitch(ANNA, { on: true, email: 'someone.else@example.com', emailSig: mailSig(8001, email, SECRET) });
  assert.equal(r.status, 403, "another address than the account's is refused");
  r = await emailSwitch(ANNA, { on: true, email, emailSig: mailSig(8002, email, SECRET) });
  assert.equal(r.status, 403, "another shopper's signature is refused");

  r = await emailSwitch(ANNA, { on: true, email, emailSig: mailSig(8001, email, SECRET) });
  assert.equal(r.status, 200);
  const d = await r.json();
  assert.deepEqual(d.email, { ready: true, on: true, address: 'anna.k@example.com' });
  assert.ok(Array.isArray(d.alerts) && d.on === true, 'answers with the alerts list too');

  r = await emailSwitch(ANNA, { on: false });
  assert.deepEqual((await r.json()).email.on, false);
  r = await emailSwitch(ANNA, { on: true });
  assert.deepEqual((await r.json()).email, { ready: true, on: true, address: 'anna.k@example.com' }, 'the kept address is used again');
  assert.equal((await post('/api/alerts', { action: 'email', on: true })).status, 401, 'signed out');
});

test('a new alert is emailed once, with a stop link; not again within a day', async () => {
  const ANNA = token(8001);
  const BAG = piece(301, 'Prada Re-Edition 2005 <Nylon> Shoulder Bag');
  assert.equal((await post('/api/saved', { action: 'add', deal: BAG, country: 'NL' }, ANNA)).status, 200);
  shop.prices.set(BAG.id, { price: 320, currency: 'EUR', was: 400, available: true });
  resend.sent = [];
  const ran = await run();
  assert.equal(ran.told, 1);
  assert.deepEqual(ran.mail, { sent: 1, failed: 0, due: 1, ready: true });
  assert.equal(ran.emailShoppers, 1);

  const [m] = resend.sent;
  assert.deepEqual(m.body.to, ['anna.k@example.com']);
  assert.equal(m.body.from, 'PPOEESQUE <alerts@ppoeesque.com>');
  assert.equal(m.headers.Authorization, 'Bearer re_test');
  assert.match(m.headers['Idempotency-Key'], /^ppq-alerts-8001-\d+$/);
  assert.equal(m.body.subject, 'Price drop: Prada Re-Edition 2005 <Nylon> Shoulder Bag');
  assert.match(m.body.html, /A saved piece got cheaper/);
  assert.match(m.body.html, /€320\.00 <s[^>]*>€400\.00<\/s>/);
  assert.match(m.body.html, /Prada Re-Edition 2005 &lt;Nylon&gt; Shoulder Bag/, 'titles are escaped');
  assert.ok(!m.body.html.includes('<Nylon>'));
  assert.match(m.body.html, /href="https:\/\/atelier\.example\/products\/301"/);
  assert.match(m.body.html, /At Atelier Vintage/);
  const unsub = `https://api.example/alerts/unsubscribe?c=8001&k=${unsubKey(8001, SECRET)}`;
  assert.ok(m.body.html.includes(unsub.replace(/&/g, '&amp;')), 'stop link in the email');
  assert.equal(m.body.headers['List-Unsubscribe'], `<${unsub}>`);
  assert.equal(m.body.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.match(m.body.text, /Price drop: Prada Re-Edition 2005 <Nylon> Shoulder Bag\n€320\.00 \(was €400\.00\) · At Atelier Vintage/);

  // A second piece gets cheaper an hour later: no second email the same day.
  const COAT = piece(302, 'Prada Wool Coat Navy');
  await post('/api/saved', { action: 'add', deal: COAT, country: 'NL' }, ANNA);
  shop.prices.set(COAT.id, { price: 300, currency: 'EUR', was: 400, available: true });
  clock += 3600_000;
  const again = await run();
  assert.equal(again.told, 1);
  assert.equal(again.mail.sent, 0, 'at most one email a day');

  // The next day: one email with what is new, not the bag again.
  clock += 20 * 3600_000;
  const next = await run();
  assert.equal(next.mail.sent, 1);
  assert.equal(resend.sent.length, 2);
  assert.equal(resend.sent[1].body.subject, 'Price drop: Prada Wool Coat Navy');
  assert.ok(!resend.sent[1].body.html.includes('Re-Edition'), 'the bag was already emailed');
});

test('alerts already seen on the site or in the app are not emailed', async () => {
  const BEN = token(8003), email = 'ben@example.com';
  const SHOES = piece(303, 'Prada Monolith Loafers Black');
  await post('/api/saved', { action: 'add', deal: SHOES, country: 'NL' }, BEN);
  shop.prices.set(SHOES.id, { price: 310, currency: 'EUR', was: 400, available: true });
  clock += 21 * 3600_000;
  resend.sent = [];
  assert.equal((await run()).told >= 1, true);
  assert.equal(resend.sent.length, 0, 'emails are off for Ben');
  await post('/api/alerts', { action: 'list' }, BEN); // Ben opens Saved: alerts seen
  await emailSwitch(BEN, { on: true, email, emailSig: mailSig(8003, email, SECRET) });
  clock += 3600_000;
  assert.equal((await run()).mail.sent, 0);
  assert.equal(resend.sent.length, 0);
});

test('when Resend refuses, nothing is marked sent and the next hour tries again; the daily cap holds', async () => {
  const CARA = token(8004), email = 'cara@example.com';
  await emailSwitch(CARA, { on: true, email, emailSig: mailSig(8004, email, SECRET) });
  const BELT = piece(304, 'Prada Saffiano Leather Belt');
  await post('/api/saved', { action: 'add', deal: BELT, country: 'NL' }, CARA);
  shop.prices.set(BELT.id, { price: 200, currency: 'EUR', was: 400, available: true });
  clock += 21 * 3600_000;
  resend.sent = []; resend.fail = 403;
  let ran = await run();
  assert.equal(ran.mail.sent, 0);
  assert.equal(ran.mail.failed, 1);
  resend.fail = 0;
  config.email.dailyMax = 0;
  clock += 3600_000;
  ran = await run();
  assert.deepEqual(ran.mail, { sent: 0, ready: true, capped: true });
  config.email.dailyMax = 90;
  ran = await run();
  assert.equal(ran.mail.sent, 1, 'sent once Resend works again');
  assert.deepEqual(resend.sent[0].body.to, ['cara@example.com']);
});

test('"Stop these emails" asks first, then stops them; a wrong link does nothing', async () => {
  const link = `${base}/alerts/unsubscribe?c=8004&k=${unsubKey(8004, SECRET)}`;
  let r = await fetch(link);
  assert.equal(r.status, 200);
  const html = await r.text();
  assert.match(html, /Stop price alert emails\?/);
  assert.match(html, /<form method="post"><button type="submit">Stop emails<\/button><\/form>/);
  assert.match(r.headers.get('content-security-policy'), /default-src 'none'/);
  const CARA = token(8004);
  assert.equal((await (await post('/api/alerts', { action: 'list' }, CARA)).json()).email.on, true, 'opening the link alone changes nothing');

  r = await fetch(link, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'List-Unsubscribe=One-Click' });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /Emails stopped/);
  assert.equal((await (await post('/api/alerts', { action: 'list' }, CARA)).json()).email.on, false);

  r = await fetch(`${base}/alerts/unsubscribe?c=8004&k=${'0'.repeat(32)}`, { method: 'POST' });
  assert.equal(r.status, 404);
  r = await fetch(`${base}/alerts/unsubscribe?c=8001&k=${unsubKey(8004, SECRET)}`, { method: 'POST' });
  assert.equal(r.status, 404, "one shopper's link can't stop another's emails");
  const ANNA = token(8001);
  assert.equal((await (await post('/api/alerts', { action: 'list' }, ANNA)).json()).email.on, true);
});

test('without a Resend key nothing is offered or sent', async () => {
  const off = createMailer({ config: { tokenSecret: SECRET, email: { key: '', from: 'x', dailyMax: 90 } }, db: {} });
  assert.equal(off.ready, false);
  assert.deepEqual(await off.brief('8001'), { ready: false, on: false, address: '' });
  assert.deepEqual(await off.setPrefs({ customerId: '8001' }, { on: true }), { status: 409, data: { error: 'email_off' } });
  assert.deepEqual(await off.run(), { sent: 0, ready: false });
});

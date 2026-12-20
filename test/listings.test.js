import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/server.js';
import { makeToken, ratingsKey } from '../src/token.js';
import { openDb } from '../src/db.js';
import { createMockVision } from '../src/mock.js';
import { createCatalog } from '../src/catalog.js';
import { cleanPrice, cleanListing } from '../src/listings.js';

// Members' own items for sale: a member uploads a piece, it waits for the owner, then shows on the
// Pre-loved page and in matching photo searches. Shoppers can only say they want it: buying isn't
// open, and nobody learns who the other person is.

const SECRET = 's3cret', KEY = ratingsKey(SECRET);
const config = {
  mock: true, devPage: false, tokenSecret: SECRET, tokenTtl: 3600, appTokenTtl: 60 * 86400, allowedOrigins: ['https://ppoeesque.com', 'https://my-shop.myshopify.com'], shopDomain: 'ppoeesque.com',
  freeSearches: 3, memberSearches: 300, freeDeals: 6, memberDeals: 24, searchesPerHour: 100, buyerCountry: 'NL', shopCurrency: 'EUR',
  independentDesigners: [], blockedBrands: [], shops: { enabled: true, monthly: 3, visitorDaily: 2, maxProducts: 500, refreshHours: 24 }
};
const JPEG = '/9j/4AAQSkZJRgABAQAAAQABAAD';
let server, base;

before(async () => {
  const db = openDb(':memory:');
  const vision = createMockVision();
  const catalog = createCatalog({ shopDomain: 'ppoeesque.com', currency: 'EUR', refreshMinutes: 60, fixture: new URL('./fixtures/products.json', import.meta.url).pathname, db, describeProducts: vision.describeProducts });
  const app = createApp({ config, db, vision, sources: [], catalog });
  await new Promise(r => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const post = (path, body, token) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body || {}) });
const form = (path, fields) => fetch(base + path, { method: 'POST', redirect: 'manual', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields) });
const SARA = makeToken(5101, false, SECRET), TOM = makeToken(5102, false, SECRET);
const ITEM = { designer: 'Prada', title: 'Black <nylon> shoulder bag', type: 'bag', color: 'black', who: 'women', size: '', cond: 'very_good', price: '450', from: 'NL',
  note: 'Bought in Milan in 2019.\nDust bag included.', name: 'Sara', confirm: true, photos: [JPEG, JPEG] };
const add = (token, extra = {}) => post('/api/listings', { action: 'add', ...ITEM, ...extra }, token);
const mine = async token => (await post('/api/listings', { action: 'mine' }, token)).json();
const browse = async (q = '') => (await fetch(`${base}/api/listings${q}`)).json();

test('prices are read the way people type them', () => {
  assert.equal(cleanPrice('450'), 450);
  assert.equal(cleanPrice('€ 1.250'), 1250);
  assert.equal(cleanPrice('1,250'), 1250);
  assert.equal(cleanPrice('249,50'), 249.5);
  assert.equal(cleanPrice('2'), null);
  assert.equal(cleanPrice('abc'), null);
  assert.equal(cleanListing({ ...ITEM, confirm: false }, 'NL').error, 'confirm');
  assert.equal(cleanListing({ ...ITEM, type: 'spaceship' }, 'NL').error, 'type');
  assert.equal(cleanListing({ ...ITEM, from: '' }, 'BE').data.from, 'BE');
});

const profile = (token, p) => post('/api/listings', { action: 'save_profile', ...p }, token);

test('selling needs an account, then a seller profile, then the piece', async () => {
  // No profile yet: the piece is refused until there is one.
  assert.equal((await (await add(SARA)).json()).error, 'profile');
  assert.equal((await mine(SARA)).profile, null);
  assert.equal((await profile(null, { handle: 'sara', country: 'NL' })).status, 401);
  // The handle: 3 to 24 letters, digits, dots or underscores; not one that looks official.
  for (const [handle, error] of [['sa', 'handle'], ['sara!', 'handle'], ['.sara', 'handle'], ['sa..ra', 'handle'], ['x'.repeat(25), 'handle'], ['admin', 'reserved'], ['ppoeesque.official', 'reserved'], ['p.p.o.e.e.s.q.u.e', 'reserved'], ['official.store', 'reserved'], ['support_team', 'reserved'], ['mila.verified', 'reserved']]) {
    assert.equal((await (await profile(SARA, { handle, country: 'NL' })).json()).error, error, handle);
  }
  assert.equal((await (await profile(SARA, { handle: 'sara.archive', country: 'Holland' })).json()).error, 'country');
  const r = await profile(SARA, { handle: '@Sara.Archive', country: 'nl', city: 'Amsterdam <b>', about: 'Vintage Prada and Miu Miu from my wardrobe.' });
  assert.equal(r.status, 200);
  const p = (await r.json()).profile;
  assert.equal(p.handle, 'sara.archive');
  assert.equal(p.country, 'NL');
  assert.equal(p.city, 'Amsterdam b');
  assert.equal(p.about, 'Vintage Prada and Miu Miu from my wardrobe.');
  assert.equal((await mine(SARA)).profile.handle, 'sara.archive');
  // One handle per seller; a seller can change their own.
  assert.equal((await profile(TOM, { handle: 'sara.archive', country: 'BE' })).status, 409);
  assert.equal((await (await profile(TOM, { handle: 'tom_v', country: 'BE' })).json()).profile.handle, 'tom_v');
  assert.equal((await (await profile(TOM, { handle: 'tom.vintage', country: 'BE', city: 'Antwerp' })).json()).profile.handle, 'tom.vintage');
  assert.equal((await profile(SARA, { handle: 'tom_v', country: 'NL' })).status, 200);
  assert.equal((await profile(SARA, { handle: 'sara.archive', country: 'NL', city: 'Amsterdam', about: 'Vintage Prada and Miu Miu from my wardrobe.' })).status, 200);
  assert.equal((await fetch(`${base}/api/sellers/nobody.here`)).status, 404);
});

test('uploading needs a sign-in, details, a promise and real photos', async () => {
  assert.equal((await add(null)).status, 401);
  assert.equal((await (await add(SARA, { designer: '' })).json()).error, 'designer');
  assert.equal((await (await add(SARA, { confirm: false })).json()).error, 'confirm');
  assert.equal((await (await add(SARA, { photos: [] })).json()).error, 'photos');
  assert.equal((await (await add(SARA, { photos: [JPEG, JPEG, JPEG, JPEG, JPEG, JPEG] })).json()).error, 'photos');
  assert.equal((await (await add(SARA, { photos: ['not a photo'] })).json()).error, 'photo');
  assert.equal((await (await add(SARA, { price: '1' })).json()).error, 'price');
});

test('an uploaded item waits for the owner, then shows, and only the owner can approve it', async () => {
  const r = await add(SARA);
  assert.equal(r.status, 200);
  const d = await r.json();
  const id = d.id;
  assert.match(id, /^itm_[a-f0-9]{12}$/);
  const it = d.items.find(x => x.id === id);
  assert.equal(it.status, 'pending');
  assert.equal(it.title, 'Black nylon shoulder bag');
  assert.equal(it.price, 450);
  assert.equal(it.note, 'Bought in Milan in 2019.\nDust bag included.');
  assert.equal(it.photos.length, 2);
  assert.match(it.photos[0], /\?k=[a-f0-9]{24}$/);

  // Not shown, not readable without the key, and the seller's own link works.
  assert.equal((await browse()).items.some(x => x.id === id), false);
  assert.equal((await fetch(`${base}/api/listings/${id}`)).status, 404);
  assert.equal((await fetch(it.photos[0].replace(/\?k=.*/, ''))).status, 404);
  const pic = await fetch(it.photos[0]);
  assert.equal(pic.status, 200);
  assert.equal(pic.headers.get('content-type'), 'image/jpeg');

  // Nobody else can change it, and only the ratings key opens the owner's page.
  assert.equal((await post('/api/listings', { action: 'remove', id }, TOM)).status, 404);
  assert.equal((await form('/shops/admin/listing?key=wrong', { item: id, action: 'approve' })).status, 404);
  const page = await (await fetch(`${base}/shops/admin?key=${KEY}`)).text();
  assert.match(page, /Items from members \(\d+ waiting\)/);
  assert.match(page, /Black nylon shoulder bag/);
  assert.doesNotMatch(page, /<nylon>/);
  const ok = await form(`/shops/admin/listing?key=${KEY}`, { item: id, action: 'approve' });
  assert.equal(ok.status, 303);
  assert.match(ok.headers.get('location'), /inote=approved#items$/);

  const list = await browse();
  const shown = list.items.find(x => x.id === id);
  assert.ok(shown);
  assert.equal(shown.name, 'sara.archive');
  assert.deepEqual(shown.seller, { handle: 'sara.archive', city: 'Amsterdam', country: 'NL' });
  assert.equal(shown.condLabel, 'Very good');
  assert.equal(shown.url, `https://ppoeesque.com/?view=preloved#item=${id}`);
  assert.equal(shown.customer, undefined);
  assert.doesNotMatch(JSON.stringify(list), /5101/);
  assert.equal((await fetch(shown.photos[0])).status, 200);
  assert.equal((await browse('?cat=bags')).items.some(x => x.id === id), true);
  assert.equal((await browse('?cat=men')).items.some(x => x.id === id), false);
  assert.equal((await (await fetch(`${base}/api/listings/${id}`)).json()).item.title, 'Black nylon shoulder bag');

  // The seller's own page: their profile and their pieces, never who they are.
  const sp = await (await fetch(`${base}/api/sellers/sara.archive`)).json();
  assert.equal(sp.seller.handle, 'sara.archive');
  assert.equal(sp.seller.about, 'Vintage Prada and Miu Miu from my wardrobe.');
  assert.equal(sp.seller.live, 1);
  assert.ok(sp.items.some(x => x.id === id));
  assert.doesNotMatch(JSON.stringify(sp), /5101|customer/);
  assert.match(await (await fetch(`${base}/shops/admin?key=${KEY}`)).text(), /Seller @sara\.archive \(Amsterdam, NL\)/);
});

test('shoppers can want an item, the seller sees how many, and can mark it sold or delete it', async () => {
  const { id } = await (await add(SARA, { title: 'Red silk scarf', type: 'accessory', color: 'red', price: '120' })).json();
  // Waiting items can't be wanted yet.
  assert.equal((await post('/api/listings', { action: 'want', id }, TOM)).status, 404);
  await form(`/shops/admin/listing?key=${KEY}`, { item: id, action: 'approve' });
  assert.equal((await (await post('/api/listings', { action: 'want', id }, SARA)).json()).error, 'own');
  const w = await (await post('/api/listings', { action: 'want', id }, TOM)).json();
  assert.equal(w.wants, 1);
  assert.equal((await (await post('/api/listings', { action: 'want', id }, TOM)).json()).wants, 1);
  assert.equal((await (await post('/api/listings', { action: 'wanted' }, TOM)).json()).items[0].id, id);
  assert.equal((await mine(SARA)).items.find(x => x.id === id).wants, 1);

  assert.equal((await (await post('/api/listings', { action: 'price', id, price: '95' }, SARA)).json()).items.find(x => x.id === id).price, 95);
  await post('/api/listings', { action: 'sold', id }, SARA);
  assert.equal((await mine(SARA)).items.find(x => x.id === id).status, 'sold');
  assert.equal((await browse()).items.some(x => x.id === id), false);
  // A sold item keeps its own page for a while.
  assert.equal((await (await fetch(`${base}/api/listings/${id}`)).json()).item.status, 'sold');

  await post('/api/listings', { action: 'remove', id }, SARA);
  assert.equal((await mine(SARA)).items.some(x => x.id === id), false);
  assert.equal((await fetch(`${base}/api/listings/${id}`)).status, 404);
});

test('the owner can hide an item, and the seller sees it is not shown', async () => {
  const { id } = await (await add(SARA, { title: 'Grey wool coat', type: 'coat', color: 'grey', price: '300' })).json();
  await form(`/shops/admin/listing?key=${KEY}`, { item: id, action: 'hide' });
  assert.equal((await mine(SARA)).items.find(x => x.id === id).status, 'hidden');
  assert.equal((await fetch(`${base}/api/listings/${id}`)).status, 404);
  await form(`/shops/admin/listing?key=${KEY}`, { item: id, action: 'remove' });
  assert.equal((await mine(SARA)).items.some(x => x.id === id), false);
});

test('live items show next to matching pieces in a photo search', async () => {
  const { id } = await (await add(SARA, { designer: 'Celine', title: 'Black leather tote', type: 'bag', color: 'black', price: '800' })).json();
  await form(`/shops/admin/listing?key=${KEY}`, { item: id, action: 'approve' });
  const r = await post('/api/search', { item: { category: 'bag', color: 'black', hex: '#1d1d1f', pattern: 'solid', styles: [], gender: 'women' }, label: 'Black leather bag', image: JPEG }, TOM);
  assert.equal(r.status, 200);
  const d = await r.json();
  const m = d.deals.find(x => x.id === `member:${id}`);
  assert.ok(m, 'the member item is in the results');
  assert.equal(m.member, true);
  assert.equal(m.preloved, true);
  assert.equal(m.source, 'PPOEESQUE member');
  assert.match(m.image, new RegExp(`/api/listings/photo/${id}/0$`));
});

test('a seller can have only so many items waiting or live', async () => {
  const BIG = makeToken(5199, false, SECRET);
  await profile(BIG, { handle: 'big.wardrobe', country: 'DE' });
  let last;
  for (let i = 0; i < 7; i++) last = await add(BIG, { title: `Piece ${i}` });
  // Six an hour.
  assert.equal(last.status, 429);
});

import crypto from 'node:crypto';
import { CATEGORY_LIST, COLOR_NAMES, cleanAttrs, score } from './match.js';

// Members' own items for sale, like a resale marketplace: a signed-in member uploads photos of a
// piece they own with its details and price. Every item waits until the owner approves it on the
// private shops page (/shops/admin?key=). Live items are shown on the website's Pre-loved page, in
// the app, and next to matching pieces in photo searches.
//
// Buying isn't open yet: PPOEESQUE doesn't take payments until it is registered and has a payment
// provider. Until then shoppers tap "I want this", the seller sees how many want an item, and no
// one learns who the other person is. Nobody's money passes through here.
//
// Before their first piece, a member makes a seller profile: a public name (a unique handle), their
// country, and optionally a shown name, a photo, their city, a line about them and how fast they
// usually ship. Shoppers see the profile on each piece and on the seller's own page
// (GET /api/sellers/<handle>), with how many pieces they have for sale and have sold, their followers,
// and when they were last active (only roughly: today, this week, this month). Never their email.
// Members can follow sellers and see new pieces from the sellers they follow.

const JPEG_B64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const MAX_PHOTO_CHARS = 450_000;   // about 330 KB: the app and the site make photos small first
const MAX_PHOTOS = 5;
const MAX_FACE_CHARS = 200_000;    // a profile photo: about 150 KB, square, made small first
// How fast a seller usually ships, as they choose it.
export const SHIPS = { '1-2': '1–2 days', '3-5': '3–5 days', '6-10': '1–2 weeks' };
const MAX_OPEN = 20;               // items one seller may have waiting or live
const PER_DAY = 10;                // items one seller may add in a day
const MAX_PENDING = 300;           // items waiting for the owner, from everyone
const PAGE = 24;
const SOLD_DAYS = 14;              // a sold item shows as sold this long, then goes
const MIN_PRICE = 5, MAX_PRICE = 100_000;

export const CONDITIONS = [['new_tags', 'New with tags'], ['new', 'Never worn'], ['very_good', 'Very good'], ['good', 'Good'], ['fair', 'Fair']];
const COND = Object.fromEntries(CONDITIONS);
const TYPE = Object.fromEntries(CATEGORY_LIST.map(([k, label]) => [k, label]));
const GROUP = Object.fromEntries(CATEGORY_LIST.map(([k, , g]) => [k, g]));
const WHO = ['women', 'men', 'unisex'];
// The website's and the app's categories (the same as Trending items).
const IN_CAT = {
  women: l => l.who !== 'men' && !['shoes', 'bag', 'accessory'].includes(GROUP[l.type]),
  men: l => l.who !== 'women' && !['shoes', 'bag', 'accessory'].includes(GROUP[l.type]),
  shoes: l => GROUP[l.type] === 'shoes',
  bags: l => GROUP[l.type] === 'bag',
  accessories: l => GROUP[l.type] === 'accessory'
};
export const LISTING_CATEGORIES = [['women', 'Women'], ['men', 'Men'], ['shoes', 'Shoes'], ['bags', 'Bags'], ['accessories', 'Accessories']];

const oneLine = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const text = (v, max) => String(v || '').replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, max);
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function hourly(max) {
  const recent = new Map();
  return id => {
    const cutoff = Date.now() - 3_600_000, times = (recent.get(id) || []).filter(t => t > cutoff);
    if (times.length >= max) { recent.set(id, times); return false; }
    times.push(Date.now()); recent.set(id, times);
    if (recent.size > 5000) recent.delete(recent.keys().next().value);
    return true;
  };
}

/** The price a seller typed, in euros, or null. Accepts "1.250", "1,250", "250,50" and "€ 250". */
export function cleanPrice(v) {
  if (typeof v === 'number') return Number.isFinite(v) && v >= MIN_PRICE && v <= MAX_PRICE ? Math.round(v * 100) / 100 : null;
  let s = String(v || '').replace(/[^\d.,]/g, '');
  if (!s) return null;
  // A comma or dot followed by exactly two digits at the end is the cents; any other is thousands.
  const cents = /[.,](\d{2})$/.exec(s);
  const whole = (cents ? s.slice(0, -3) : s).replace(/[.,]/g, '');
  const n = Number(whole + (cents ? '.' + cents[1] : ''));
  return Number.isFinite(n) && n >= MIN_PRICE && n <= MAX_PRICE ? Math.round(n * 100) / 100 : null;
}

// Handles that would look official, or like someone else.
const RESERVED = /^(admin|administrator|support|help|official|staff|team|shop|shops|store|stores|seller|sellers|preloved|pre-loved|null|undefined|me|you|moderator|mod)$/;
// Words that make a name look like it speaks for PPOEESQUE, anywhere in it ("official.store", "support_team").
const OFFICIAL = new Set(['admin', 'administrator', 'support', 'help', 'helpdesk', 'official', 'staff', 'team', 'moderator', 'mod', 'verified', 'service']);

/** A seller profile as filled in, checked: { handle, data } or { error }. */
export function cleanProfile(body) {
  const handle = String(body.handle || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$/.test(handle) || /[._]{2}/.test(handle)) return { error: 'handle' };
  if (RESERVED.test(handle) || handle.replace(/[._]/g, '').includes('ppoeesque') || handle.split(/[._]/).some(w => OFFICIAL.has(w))) return { error: 'reserved' };
  const country = String(body.country || '').toUpperCase();
  if (!/^[A-Z]{2}$/.test(country)) return { error: 'country' };
  const ships = SHIPS[body.ships] ? body.ships : '';
  return { handle, data: { name: oneLine(body.name, 40), city: oneLine(body.city, 40), country, about: oneLine(body.about, 160), ships } };
}

/** What a seller filled in, checked: { data } or { error }. */
export function cleanListing(body, country) {
  const designer = oneLine(body.designer, 60), title = oneLine(body.title, 80);
  if (designer.length < 2) return { error: 'designer' };
  if (title.length < 2) return { error: 'title' };
  if (!TYPE[body.type]) return { error: 'type' };
  if (!COLOR_NAMES.includes(body.color)) return { error: 'color' };
  if (!WHO.includes(body.who)) return { error: 'who' };
  if (!COND[body.cond]) return { error: 'cond' };
  const price = cleanPrice(body.price);
  if (price == null) return { error: 'price' };
  if (body.confirm !== true) return { error: 'confirm' };
  const from = /^[A-Z]{2}$/.test(String(body.from || '')) ? body.from : country;
  return { data: { designer, title, type: body.type, color: body.color, who: body.who, size: oneLine(body.size, 24), cond: body.cond, price, currency: 'EUR',
    from: /^[A-Z]{2}$/.test(from || '') ? from : '', note: text(body.note, 1200), name: oneLine(body.name, 40) } };
}

export function createListings({ config, db, now = () => Date.now() }) {
  const allowAdd = hourly(6), allowWant = hourly(120), allowEdit = hourly(60), allowFollow = hourly(120);
  const seenRecently = new Map();   // customer -> when "last active" was last written, to write it at most every 10 minutes
  const site = `https://${config.shopDomain}`;
  // The shop's admin, for the owner's link to the seller.
  const adminStore = (config.allowedOrigins || []).map(o => /^https:\/\/([a-z0-9-]+)\.myshopify\.com$/.exec(o)).find(Boolean)?.[1] || '';
  let live = null;        // { at, list }: live items, for matching against photo searches
  let tidied = 0;

  const shown = l => l.status === 'live' || l.status === 'sold';
  const photos = (origin, l, withKey) => Array.from({ length: l.photos }, (_, n) => `${origin}/api/listings/photo/${l.id}/${n}${withKey || !shown(l) ? `?k=${l.pk}` : ''}`);
  /** The item's page on the website. */
  const pageOf = l => `${site}/?view=preloved#item=${l.id}`;

  // A seller's public profile: their handle, shown name, photo, where they are, a line about them and
  // how fast they ship. Never who they are.
  const face = (origin, s) => (s?.pv ? `${origin}/api/sellers/${encodeURIComponent(s.handle)}/photo?v=${s.pv}` : null);
  const profile = (s, origin) => (s ? { handle: s.handle, name: s.name || '', photo: face(origin, s), city: s.city || '', country: s.country || '', about: s.about || '',
    ships: s.ships || '', shipsLabel: SHIPS[s.ships] || '', since: s.created } : null);
  /** Roughly when a member was last here: today, this week or this month. Never the exact time. */
  const activeLabel = at => { const d = now() - at; return !at ? '' : d < 86_400_000 ? 'today' : d < 7 * 86_400_000 ? 'week' : d < 30 * 86_400_000 ? 'month' : ''; };
  // What anyone sees of an item: never who the seller is, only their seller profile.
  const out = (origin, l, s) => ({
    id: l.id, designer: l.designer, title: l.title, type: l.type, typeLabel: TYPE[l.type] || '', color: l.color, who: l.who, size: l.size || '',
    cond: l.cond, condLabel: COND[l.cond] || '', price: l.price, currency: l.currency || 'EUR', from: l.from || '', note: l.note || '',
    name: s?.handle || l.name || 'A PPOEESQUE member',
    seller: s ? { handle: s.handle, name: s.name || '', photo: face(origin, s), city: s.city || '', country: s.country || '' } : null,
    status: l.status, wants: l.wants, created: l.created, photos: photos(origin, l, false), url: pageOf(l)
  });
  // What the seller sees of their own item: the same, plus its status and how many want it.
  const own = (origin, l, s) => ({ ...out(origin, l, s), photos: photos(origin, l, true), updated: l.updated });
  /** The profiles of the sellers of some items, by customer. */
  const sellersFor = async list => new Map((list.length ? await db.sellersOf(list.map(l => l.customer)) : []).map(s => [s.customer, s]));

  async function tidy() {
    if (now() - tidied < 3_600_000) return;
    tidied = now();
    await db.retireSold(now() - SOLD_DAYS * 86_400_000);
  }

  /** Live items that match a piece found in a photo, as listings for the search results. */
  async function memberDeals(item, origin, limit = 4) {
    if (!live || now() - live.at > 300_000) live = { at: now(), list: await db.liveListings(2000) };
    return live.list
      .map(l => ({ l, s: score(item, cleanAttrs({ category: l.type, color: l.color, gender: l.who })) }))
      .filter(x => x.s >= 0.62)
      .sort((a, b) => b.s - a.s)
      .slice(0, limit)
      .map(({ l }) => ({
        id: `member:${l.id}`, listing: l.id, member: true, source: 'PPOEESQUE member', designer: l.designer, title: l.title, price: l.price, currency: l.currency || 'EUR',
        was: null, off: 0, condition: COND[l.cond] || 'Pre-owned', preloved: true, image: l.photos ? `${origin}/api/listings/photo/${l.id}/0` : null, url: pageOf(l)
      }));
  }

  return {
    memberDeals,
    forget: () => { live = null; },

    /** POST /api/listings: a signed-in member's own items, and the items they want. */
    async member(user, body, { origin, country }) {
      const cid = user.customerId;
      const action = body.action || 'mine';
      // "Last active": written at most every 10 minutes per member.
      if (now() - (seenRecently.get(cid) || 0) > 600_000) {
        seenRecently.set(cid, now());
        if (seenRecently.size > 5000) seenRecently.delete(seenRecently.keys().next().value);
        await db.seen(cid);
      }
      const mine = async (extra = {}) => {
        const me = await db.seller(cid);
        return json(200, { ...extra, profile: profile(me, origin), items: (await db.listingsOf(cid)).filter(l => l.status !== 'gone').map(l => own(origin, l, me)), max: MAX_OPEN });
      };
      if (action === 'mine') return mine();

      // The seller profile: needed before the first piece.
      if (action === 'profile') return json(200, { profile: profile(await db.seller(cid), origin) });
      if (action === 'save_profile') {
        const c = cleanProfile(body);
        if (c.error) return json(400, { error: c.error });
        if (!allowEdit(cid)) return json(429, { error: 'slow_down' });
        const other = await db.sellerByHandle(c.handle);
        if (other && other.customer !== String(cid)) return json(409, { error: 'taken' });
        const had = await db.seller(cid);
        try { await db.putSeller(cid, c.handle, { ...c.data, pv: had?.pv || 0 }); } catch { return json(409, { error: 'taken' }); }
        live = null;
        console.log(`[sellers] ${c.handle}: profile ${had ? 'changed' : 'made'}`);
        return json(200, { profile: profile(await db.seller(cid), origin) });
      }
      // The profile photo: a small square JPEG, or null to remove it.
      if (action === 'save_photo') {
        const me = await db.seller(cid);
        if (!me) return json(409, { error: 'profile' });
        const p = body.photo;
        if (p != null && (typeof p !== 'string' || p.length > MAX_FACE_CHARS || !JPEG_B64.test(p))) return json(400, { error: 'photo' });
        if (!allowEdit(cid)) return json(429, { error: 'slow_down' });
        await db.setSellerPhoto(cid, p || null);
        const { customer, handle, created, updated, ...data } = me;
        await db.putSeller(cid, me.handle, { ...data, pv: p ? now() : 0 });
        console.log(`[sellers] ${me.handle}: photo ${p ? 'set' : 'removed'}`);
        return json(200, { profile: profile(await db.seller(cid), origin) });
      }

      // Following sellers.
      if (action === 'follow' || action === 'is_following') {
        const s = await db.sellerByHandle(String(body.handle || '').toLowerCase().slice(0, 24));
        if (!s) return json(404, { error: 'seller' });
        if (action === 'is_following') return json(200, { handle: s.handle, following: await db.follows(cid, s.customer), own: s.customer === String(cid) });
        if (s.customer === String(cid)) return json(400, { error: 'own' });
        if (!allowFollow(cid)) return json(429, { error: 'slow_down' });
        const on = body.on !== false;
        const followers = await db.follow(cid, s.customer, on);
        return json(200, { handle: s.handle, following: on, followers });
      }
      if (action === 'following') {
        const ids = await db.followingOf(cid);
        const [list, counts] = await Promise.all([db.sellersOf(ids), db.liveCounts(ids)]);
        const byId = new Map(list.map(s => [s.customer, s]));
        const sellers = ids.map(id => byId.get(id)).filter(Boolean).map(s => ({ ...profile(s, origin), live: counts[s.customer] || 0 }));
        // The newest pieces from the sellers they follow.
        const set = new Set(ids);
        const items = set.size ? (await db.listingsByStatus('live', 2000)).filter(l => set.has(String(l.customer))).slice(0, 24) : [];
        return json(200, { sellers, items: items.map(l => out(origin, l, byId.get(String(l.customer)))) });
      }

      if (action === 'wanted') {
        const ids = await db.wantedBy(cid);
        const list = (await Promise.all(ids.map(id => db.listing(id)))).filter(l => l && shown(l));
        const who = await sellersFor(list);
        return json(200, { items: list.map(l => out(origin, l, who.get(l.customer))) });
      }

      if (action === 'want') {
        const l = await db.listing(String(body.id || '').slice(0, 40));
        if (!l || l.status !== 'live') return json(404, { error: 'item' });
        if (l.customer === cid) return json(400, { error: 'own' });
        if (!allowWant(cid)) return json(429, { error: 'slow_down' });
        const wants = await db.want(l.id, cid, body.on !== false);
        return json(200, { id: l.id, wants, wanted: body.on !== false });
      }

      if (action === 'add') {
        // An account, then a seller profile, then the piece.
        const me = await db.seller(cid);
        if (!me) return json(409, { error: 'profile' });
        const c = cleanListing(body, me.country || country);
        if (c.error) return json(400, { error: c.error });
        const list = Array.isArray(body.photos) ? body.photos : [];
        if (!list.length || list.length > MAX_PHOTOS) return json(400, { error: 'photos' });
        if (list.some(p => typeof p !== 'string' || p.length > MAX_PHOTO_CHARS || !JPEG_B64.test(p))) return json(400, { error: 'photo' });
        if (!allowAdd(cid)) return json(429, { error: 'slow_down' });
        if (await db.openListingCount(cid) >= MAX_OPEN) return json(409, { error: 'too_many', max: MAX_OPEN });
        if (await db.listingsSince(cid, now() - 86_400_000) >= PER_DAY) return json(429, { error: 'slow_down' });
        if (await db.listingCount('pending') >= MAX_PENDING) return json(429, { error: 'full' });
        const id = 'itm_' + crypto.randomBytes(6).toString('hex');
        await db.addListing({ id, customer: cid, pk: crypto.randomBytes(12).toString('hex'), data: { ...c.data, name: me.handle } }, list);
        console.log(`[listings] ${id}: ${c.data.designer} ${c.data.title}, €${c.data.price}, ${list.length} photo(s), waiting for the owner`);
        return mine({ id });
      }

      // Changing one of the seller's own items.
      const l = await db.listing(String(body.id || '').slice(0, 40));
      if (!l || l.customer !== cid || l.status === 'gone') return json(404, { error: 'item' });
      if (!allowEdit(cid)) return json(429, { error: 'slow_down' });
      if (action === 'price') {
        const price = cleanPrice(body.price);
        if (price == null) return json(400, { error: 'price' });
        if (!['pending', 'live'].includes(l.status)) return json(409, { error: 'status' });
        const { id, customer, status, created, updated, photos: n, pk, wants, ...data } = l;
        await db.setListingData(l.id, { ...data, price });
        live = null;
        return mine();
      }
      if (action === 'sold') {
        if (l.status !== 'live') return json(409, { error: 'status' });
        await db.setListingStatus(l.id, 'sold');
        live = null;
        return mine();
      }
      if (action === 'remove') {
        await db.removeListing(l.id);
        live = null;
        console.log(`[listings] ${l.id}: removed by the seller`);
        return mine();
      }
      return json(400, { error: 'action' });
    },

    /** GET /api/listings?cat=&offset=: live items, newest first. A sold item stays on its own page for a while. */
    async browse(origin, searchParams) {
      await tidy();
      const cat = searchParams.get('cat') || '', offset = Math.max(0, Math.min(5000, Math.round(Number(searchParams.get('offset')) || 0)));
      const fits = IN_CAT[cat] || (() => true);
      // The pilot holds a few hundred items at most: filter here rather than in SQL.
      const all = (await db.listingsByStatus('live', 2000)).filter(fits);
      const page = all.slice(offset, offset + PAGE);
      const who = await sellersFor(page);
      return json(200, { items: page.map(l => out(origin, l, who.get(l.customer))), total: all.length, more: offset + PAGE < all.length, categories: LISTING_CATEGORIES.map(([key, title]) => ({ key, title })) });
    },

    /** GET /api/listings/<id>[?k=]: one item. Waiting and hidden items only with their key. */
    async one(origin, id, k) {
      const l = /^itm_[a-f0-9]{12}$/.test(id) ? await db.listing(id) : null;
      if (!l || l.status === 'gone' || (!shown(l) && !(k && k === l.pk))) return json(404, { error: 'not_found' });
      return json(200, { item: out(origin, l, await db.seller(l.customer)) });
    },

    /** GET /api/sellers/<handle>: a seller's public page: their profile, numbers, and the pieces they
     *  have for sale (and recently sold). */
    async sellerPage(origin, handle) {
      const h = String(handle || '').toLowerCase();
      const s = /^[a-z0-9._]{3,24}$/.test(h) ? await db.sellerByHandle(h) : null;
      if (!s) return json(404, { error: 'not_found' });
      const [all, sold, counts, seen] = await Promise.all([db.listingsOf(s.customer), db.soldCount(s.customer), db.followCounts(s.customer), db.seenAt(s.customer)]);
      const list = all.filter(shown).sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1) || b.updated - a.updated);
      return json(200, {
        seller: { ...profile(s, origin), live: list.filter(l => l.status === 'live').length, sold, followers: counts.followers, following: counts.following, active: activeLabel(seen) },
        items: list.map(l => out(origin, l, s))
      });
    },

    /** GET /api/sellers/<handle>/photo: a seller's profile photo. */
    async sellerPhoto(handle) {
      const h = String(handle || '').toLowerCase();
      const s = /^[a-z0-9._]{3,24}$/.test(h) ? await db.sellerByHandle(h) : null;
      const b64 = s && s.pv ? await db.sellerPhoto(s.customer) : '';
      if (!b64) return json(404, { error: 'not_found' });
      return new Response(Buffer.from(b64, 'base64'), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' } });
    },

    /** GET /api/listings/photo/<id>/<n>[?k=]: a photo of an item. */
    async photo(pathname, k) {
      const m = /^\/api\/listings\/photo\/(itm_[a-f0-9]{12})\/([0-4])$/.exec(pathname);
      const l = m ? await db.listing(m[1]) : null;
      if (!l || l.status === 'gone' || (!shown(l) && !(k && k === l.pk))) return json(404, { error: 'not_found' });
      const b64 = await db.listingPhoto(l.id, Number(m[2]));
      if (!b64) return json(404, { error: 'not_found' });
      return new Response(Buffer.from(b64, 'base64'), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': shown(l) ? 'public, max-age=3600' : 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' } });
    },

    /** The owner approves, hides, shows again or removes an item. Returns a short note for the page. */
    async adminAct(form) {
      // A seller's profile photo the owner doesn't want shown.
      if (form.get('action') === 'remove_photo') {
        const s = await db.seller(String(form.get('seller') || '').slice(0, 40));
        if (!s) return 'missing';
        await db.setSellerPhoto(s.customer, null);
        const { customer, handle, created, updated, ...data } = s;
        await db.putSeller(s.customer, s.handle, { ...data, pv: 0 });
        console.log(`[sellers] ${s.handle}: photo removed by the owner`);
        return 'photo_removed';
      }
      const l = await db.listing(String(form.get('item') || '').slice(0, 40));
      if (!l) return 'missing';
      const action = form.get('action');
      if (action === 'approve' || action === 'unhide') { await db.setListingStatus(l.id, 'live'); live = null; console.log(`[listings] ${l.id}: approved`); return 'approved'; }
      if (action === 'hide') { await db.setListingStatus(l.id, 'hidden'); live = null; return 'hidden'; }
      if (action === 'remove') { await db.removeListing(l.id); live = null; return 'removed'; }
      return '';
    },

    /** The members' items part of the owner's shops page. */
    async adminHtml({ key, origin, note }) {
      const [pending, liveNow, hidden, faces] = await Promise.all([db.listingsByStatus('pending', 100), db.listingsByStatus('live', 60), db.listingsByStatus('hidden', 30), db.sellersWithPhotos(60)]);
      const who = await sellersFor([...pending, ...liveNow, ...hidden]);
      const shownAs = l => { const s = who.get(l.customer); return s ? `@${s.handle}${s.city || s.country ? ` (${[s.city, s.country].filter(Boolean).join(', ')})` : ''}` : (l.name || 'A PPOEESQUE member'); };
      const k = esc(encodeURIComponent(key || ''));
      const date = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
      const money = v => new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR' }).format(v);
      const act = (l, action, label) => `<form method="post" action="/shops/admin/listing?key=${k}"><input type="hidden" name="item" value="${esc(l.id)}"><input type="hidden" name="action" value="${action}"><button type="submit">${label}</button></form>`;
      const NOTES = { approved: 'The item is live. It shows on the Pre-loved page, in the app and in matching photo searches.', hidden: 'The item is hidden. The seller sees "Not approved".', removed: 'The item and its photos are deleted.', missing: 'That item no longer exists.', photo_removed: 'The profile photo is removed. The seller can add another one.' };
      const seller = l => (adminStore && /^\d+$/.test(l.customer) ? `<a href="https://admin.shopify.com/store/${esc(adminStore)}/customers/${esc(l.customer)}" target="_blank" rel="noopener noreferrer">Seller in Shopify</a>` : 'Seller');
      const pics = l => photos(origin, l, true).map(u => `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer"><img class="it-pic" src="${esc(u)}" alt="" loading="lazy"></a>`).join('');
      const row = (l, acts) => `<tr><td>${esc(date(l.created))}</td><td><div class="it-pics">${pics(l)}</div><b>${esc(l.designer)}</b> · ${esc(l.title)}<br>
<span class="m">${esc([TYPE[l.type], l.color, l.who, l.size && `Size ${l.size}`, COND[l.cond], l.from && `Ships from ${l.from}`].filter(Boolean).join(' · '))}</span>
${l.note ? `<br><span class="it-note">“${esc(l.note)}”</span>` : ''}<br><span class="m">Seller ${esc(shownAs(l))} · ${seller(l)}${l.wants ? ` · ${l.wants} want it` : ''}</span></td>
<td><b>${esc(money(l.price))}</b></td><td class="acts">${acts}</td></tr>`;
      return `<style>.it-faces{display:flex;flex-wrap:wrap;gap:16px}.it-face{display:grid;gap:6px;width:140px}.it-face img{width:96px;height:96px;border-radius:50%;object-fit:cover;background:#f2f2f2;display:block}.it-pics{display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap}.it-pic{width:96px;height:120px;object-fit:cover;background:#f2f2f2;display:block}.it-note{white-space:pre-line;font-size:13px}.it-n{border:1px solid #000;padding:12px 14px;margin:18px 0 0;font-size:14px}</style>
<h2 id="items">Items from members (${pending.length} waiting)</h2>
${NOTES[note] ? `<p class="it-n" role="status">${esc(NOTES[note])}</p>` : ''}
<p class="lead">Pieces members uploaded to sell. Nothing shows until you approve it. Look at the photos: hide anything that looks fake, isn't designer, isn't the seller's own photo, or shows a person's face or personal details. Buying isn't open yet: shoppers can only tap "I want this".</p>
<h2>Waiting (${pending.length})</h2>${pending.length ? `<table>${pending.map(l => row(l, act(l, 'approve', 'Approve') + act(l, 'hide', 'Hide') + act(l, 'remove', 'Delete'))).join('')}</table>` : '<p class="m">Nothing waiting.</p>'}
<h2>Live (${liveNow.length})</h2>${liveNow.length ? `<table>${liveNow.map(l => row(l, act(l, 'hide', 'Hide') + act(l, 'remove', 'Delete'))).join('')}</table>` : '<p class="m">No live items yet.</p>'}
${hidden.length ? `<details><summary class="m">Hidden (${hidden.length})</summary><table>${hidden.map(l => row(l, act(l, 'unhide', 'Show') + act(l, 'remove', 'Delete'))).join('')}</table></details>` : ''}
<h2>Seller photos (${faces.length})</h2><p class="lead">Profile photos show straight away. Remove any that isn't suitable: the seller can add another one.</p>
${faces.length ? `<div class="it-faces">${faces.map(f => `<div class="it-face"><a href="${esc(origin)}/api/sellers/${esc(encodeURIComponent(f.handle))}/photo?v=${f.updated}" target="_blank" rel="noopener noreferrer"><img src="${esc(origin)}/api/sellers/${esc(encodeURIComponent(f.handle))}/photo?v=${f.updated}" alt="" loading="lazy"></a><span class="m">@${esc(f.handle)} · ${esc(date(f.updated))}</span><form method="post" action="/shops/admin/listing?key=${k}"><input type="hidden" name="seller" value="${esc(f.customer)}"><input type="hidden" name="action" value="remove_photo"><button type="submit">Remove photo</button></form></div>`).join('')}</div>` : '<p class="m">No profile photos yet.</p>'}`;
    }
  };
}

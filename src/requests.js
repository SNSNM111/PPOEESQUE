import crypto from 'node:crypto';
import { cleanDomain } from './shops.js';

// "Ask our shops": the first step of a marketplace that starts from the shopper's photo.
//
//   1. A shopper can't find a piece and asks for it (POST /api/requests, from the finder): what the
//      piece is, a note, a budget and, only if they choose, a small picture of that piece.
//   2. Shops in the pilot see open requests on their dashboard (POST /api/shops/requests) and
//      answer with a link to a product in their own shop (POST /api/shops/offer). PPOEESQUE can
//      answer too, with any link, on the owner's shops page.
//   3. The shopper sees the offers under "Your requests" and buys from the shop itself.
//
// No money passes through PPOEESQUE, and a shop never learns who the shopper is.

const JPEG_B64 = /^\/9j\/[A-Za-z0-9+/]+=*$/;
const MAX_PHOTO_CHARS = 400_000; // about 300 KB: one piece, cut out and made small by the finder
const MAX_OPEN = 5;              // requests a shopper may have open at once
const MAX_OFFERS = 12;           // offers on one request
const PER_SHOP = 3;              // offers one shop may make on one request
const KEEP_DAYS = 45;            // an open request closes by itself after this long
const OWNER = 'ppoeesque';
const UA = 'Mozilla/5.0 (compatible; PPOEESQUE-FindTheLook/1.0)';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const oneLine = (v, max) => String(v || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const newId = (prefix, bytes) => prefix + crypto.randomBytes(bytes).toString('hex');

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

/** A pasted link as a URL when it is https, or null. People often paste without "https://". */
function httpsUrl(input) {
  const s = String(input || '').trim();
  if (!s || s.length > 600) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s);
    return u.protocol === 'https:' && cleanDomain(u.hostname) ? u : null;
  } catch { return null; }
}
/** The product's handle in a Shopify product link (also /collections/x/products/handle), or ''. */
function handleOf(u) {
  const m = /\/products\/([^/?#]{1,200})/.exec(u.pathname);
  if (!m) return '';
  try { return decodeURIComponent(m[1]).toLowerCase(); } catch { return ''; }
}

export function createRequests({ config, db, fetchImpl = fetch }) {
  const allowAsk = hourly(8), allowOffer = hourly(60);
  // The shop's admin, for the owner's link to the shopper who asked.
  const adminStore = (config.allowedOrigins || []).map(o => /^https:\/\/([a-z0-9-]+)\.myshopify\.com$/.exec(o)).find(Boolean)?.[1] || '';
  const photoUrl = (origin, r) => (r.pk ? `${origin}/api/requests/photo/${r.id}.${r.pk}` : '');
  const tagged = url => url + (url.includes('?') ? '&' : '?') + 'utm_source=ppoeesque&utm_medium=referral&utm_campaign=request';

  // What the shopper sees of an offer, and of their own request.
  const offerOut = o => ({ id: o.id, title: o.title, price: o.price ?? null, currency: o.currency || '', image: o.image || '', url: o.shop === OWNER ? o.url : tagged(o.url),
    shop: o.shopName || '', note: o.note || '', by: o.shop === OWNER ? 'ppoeesque' : 'shop', created: o.created, fresh: !o.seen });
  const mine = (origin, r) => ({ id: r.id, status: r.status, created: r.created, label: r.label, likely: r.likely || '', note: r.note || '', budget: r.budget || '', photo: photoUrl(origin, r), offers: r.offers.map(offerOut) });
  // What a shop sees: the piece and the shopper's words, never who they are.
  const forShop = (origin, r, shopId) => ({ id: r.id, created: r.created, label: r.label, details: r.details || '', likely: r.likely || '', note: r.note || '', budget: r.budget || '', country: r.country || '',
    photo: photoUrl(origin, r), offers: r.offers.length, mine: r.offers.filter(o => o.shop === shopId).map(o => ({ id: o.id, title: o.title, price: o.price ?? null, currency: o.currency || '', url: o.url, note: o.note || '' })) });

  /** A Shopify product's public page as JSON: its name and first picture. Null when it can't be read. */
  async function productJs(host, handle) {
    try {
      const r = await fetchImpl(`https://${host}/products/${encodeURIComponent(handle)}.js`, { headers: { Accept: 'application/json', 'User-Agent': UA }, signal: AbortSignal.timeout(6000) });
      if (!r.ok || !/json|javascript/.test(r.headers.get('content-type') || '')) return null;
      const p = await r.json();
      const title = oneLine(p?.title, 120);
      if (!title) return null;
      let image = typeof p.featured_image === 'string' ? p.featured_image : '';
      if (image.startsWith('//')) image = 'https:' + image;
      const cents = Number(p.price);
      return { title, image: image.startsWith('https://') ? image.slice(0, 500) : '', price: Number.isFinite(cents) && cents > 0 ? cents / 100 : null };
    } catch { return null; }
  }

  async function shopList(shop, origin) {
    if (shop.status !== 'approved') return json(200, { live: false, requests: [] });
    return json(200, { live: true, perShop: PER_SHOP, requests: (await db.openRequests(60)).map(r => forShop(origin, r, shop.id)) });
  }

  return {
    /** Requests open and offers not looked at yet, for the finder's badge. */
    news: customer => db.requestNews(customer),

    /** POST /api/requests: a signed-in shopper asks for a piece, lists their requests or closes one. */
    async buyer(user, body, { origin, country }) {
      const cid = user.customerId;
      const out = async (extra = {}) => json(200, { ...extra, requests: (await db.requestsOf(cid)).map(r => mine(origin, r)), news: await db.requestNews(cid), max: MAX_OPEN });
      const action = body.action || 'list';
      if (action === 'list') return out();
      if (action === 'seen') { await db.seeOffers(cid); return out(); }
      if (action === 'close') return (await db.closeRequest(String(body.id || '').slice(0, 40), cid)) ? out() : json(404, { error: 'request' });
      if (action !== 'add') return json(400, { error: 'action' });
      const label = oneLine(body.label, 80);
      if (label.length < 2) return json(400, { error: 'label' });
      let photo = '';
      if (body.image != null && body.image !== '') {
        if (typeof body.image !== 'string' || body.image.length > MAX_PHOTO_CHARS || !JPEG_B64.test(body.image)) return json(400, { error: 'image' });
        photo = body.image;
      }
      if (!allowAsk(cid)) return json(429, { error: 'slow_down' });
      await db.expireRequests(Date.now() - KEEP_DAYS * 86_400_000);
      if ((await db.requestNews(cid)).open >= MAX_OPEN) return json(409, { error: 'too_many', max: MAX_OPEN });
      const id = newId('req_', 6);
      await db.addRequest({ id, customer: cid, pk: photo ? crypto.randomBytes(12).toString('hex') : '', photo,
        data: { label, details: oneLine(body.details, 200), likely: oneLine(body.likely, 120), note: oneLine(body.note, 600), budget: oneLine(body.budget, 40), country: /^[A-Z]{2}$/.test(country || '') ? country : '' } });
      console.log(`[requests] ${id}: "${label}"${photo ? ', with a picture' : ''}`);
      return out({ id });
    },

    /** GET /api/requests/photo/<id>.<key>: the picture of the piece, while the request is open. */
    async photo(pathname) {
      const m = /^\/api\/requests\/photo\/(req_[a-f0-9]{12})\.([a-f0-9]{24})$/.exec(pathname);
      const b64 = m ? await db.requestPhoto(m[1], m[2]) : '';
      if (!b64) return json(404, { error: 'not_found' });
      return new Response(Buffer.from(b64, 'base64'), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=600', 'X-Robots-Tag': 'noindex', 'X-Content-Type-Options': 'nosniff' } });
    },

    shopList,
    /** A live shop offers one of its own products for a request. */
    async shopOffer(shop, body, origin) {
      if (shop.status !== 'approved') return json(403, { error: 'not_live' });
      const r = await db.request(String(body.request || '').slice(0, 40));
      if (!r || r.status !== 'open') return json(404, { error: 'request' });
      // Only a link to a product in the shop's own shop: nobody can send shoppers somewhere else.
      const u = httpsUrl(body.url), host = u ? cleanDomain(u.hostname) : '', handle = u ? handleOf(u) : '';
      if (!u || (host !== shop.domain && host !== shop.alt) || !handle) return json(400, { error: 'url' });
      const own = r.offers.filter(o => o.shop === shop.id);
      if (own.some(o => o.handle === handle)) return json(409, { error: 'again' });
      if (own.length >= PER_SHOP) return json(409, { error: 'too_many', max: PER_SHOP });
      if (r.offers.length >= MAX_OFFERS) return json(409, { error: 'full' });
      if (!allowOffer(shop.id)) return json(429, { error: 'slow_down' });
      const url = `https://${shop.domain}/products/${encodeURIComponent(handle)}`;
      // The name, price and picture come from the shop's own listing, not from what is typed.
      let p = (await db.shopProducts(shop.id)).find(x => x.url === url);
      if (!p) p = await productJs(shop.domain, handle);
      if (!p) return json(422, { error: 'product' });
      await db.addOffer({ id: newId('ofr_', 6), request: r.id, shop: shop.id,
        data: { url, handle, title: oneLine(p.title, 120), price: Number.isFinite(p.price) ? p.price : null, currency: shop.currency, image: p.image || '', note: oneLine(body.note, 300), shopName: shop.name } });
      console.log(`[requests] ${r.id}: ${shop.domain} offered a piece`);
      return shopList(shop, origin);
    },
    async shopWithdraw(shop, body, origin) {
      if (!(await db.removeOffer(String(body.offer || '').slice(0, 40), shop.id))) return json(404, { error: 'offer' });
      return shopList(shop, origin);
    },

    /** The owner's shops page: answer a request with any link, close it or remove it. Returns a short note for the page. */
    async adminAct(form) {
      const id = String(form.get('request') || '').slice(0, 40), action = form.get('action');
      if (action === 'unoffer') { await db.removeOffer(String(form.get('offer') || '').slice(0, 40), null); return 'offer_removed'; }
      const r = await db.request(id);
      if (!r) return 'missing';
      if (action === 'close') { await db.closeRequest(id, null); return 'closed'; }
      if (action === 'remove') { await db.removeRequest(id); return 'removed'; }
      if (action !== 'offer') return '';
      if (r.status !== 'open') return 'not_open';
      if (r.offers.length >= MAX_OFFERS) return 'full';
      const u = httpsUrl(form.get('url'));
      if (!u) return 'bad_link';
      const host = cleanDomain(u.hostname), handle = handleOf(u);
      let title = oneLine(form.get('title'), 120), image = '';
      // A Shopify shop's product page gives its name and picture; other sites show without a picture.
      const p = handle ? await productJs(u.hostname, handle) : null;
      if (p) { title ||= p.title; image = p.image; }
      const shopName = oneLine(form.get('shop'), 60) || host;
      const price = Number(String(form.get('price') || '').replace(/[^\d.,]/g, '').replace(',', '.'));
      const currency = String(form.get('currency') || '').trim().toUpperCase();
      await db.addOffer({ id: newId('ofr_', 6), request: r.id, shop: OWNER,
        data: { url: u.href.slice(0, 600), handle, title: title || `A piece at ${shopName}`, price: Number.isFinite(price) && price > 0 ? price : null, currency: /^[A-Z]{3}$/.test(currency) ? currency : 'EUR', image, note: oneLine(form.get('note'), 300), shopName } });
      return 'offered';
    },

    /** The Requests part of the owner's shops page. */
    async adminHtml({ key, origin, note, liveShops = [] }) {
      await db.expireRequests(Date.now() - KEEP_DAYS * 86_400_000);
      const all = await db.allRequests(120), open = all.filter(r => r.status === 'open'), closed = all.filter(r => r.status !== 'open').slice(0, 20);
      const k = esc(encodeURIComponent(key || ''));
      const date = t => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Amsterdam' });
      const money = (v, c) => { try { return new Intl.NumberFormat('en-GB', { style: 'currency', currency: c || 'EUR' }).format(v); } catch { return `${v} ${c || ''}`; } };
      const act = (r, action, label, extra = '') => `<form method="post" action="/shops/admin/request?key=${k}"><input type="hidden" name="request" value="${esc(r.id)}"><input type="hidden" name="action" value="${action}">${extra}<button type="submit">${label}</button></form>`;
      const NOTES = { offered: 'Your answer is sent. The shopper sees it under Your requests on the site.', closed: 'The request is closed.', removed: 'The request is removed.', offer_removed: 'The offer is removed.',
        bad_link: 'That link can\'t be used. Paste the full link of the piece, starting with https://.', full: 'This request already has the most offers it can show.', not_open: 'This request is already closed.', missing: 'That request no longer exists.' };
      const who = r => (adminStore && /^\d+$/.test(r.customer) ? `<a href="https://admin.shopify.com/store/${esc(adminStore)}/customers/${esc(r.customer)}" target="_blank" rel="noopener noreferrer">Open the shopper in Shopify</a>` : `Shopper ${esc(r.customer)}`);
      const what = r => `<td>${r.pk ? `<a href="${esc(photoUrl(origin, r))}" target="_blank" rel="noopener noreferrer"><img class="rq-pic" src="${esc(photoUrl(origin, r))}" alt="" loading="lazy"></a>` : ''}<b>${esc(r.label)}</b>
${r.likely ? `<br><span class="m">Likely ${esc(r.likely)} (the finder's guess)</span>` : ''}${r.details ? `<br><span class="m">${esc(r.details)}</span>` : ''}
${r.note ? `<br>“${esc(r.note)}”` : ''}<br><span class="m">${[r.budget && `Budget: ${esc(r.budget)}`, r.country && `Ships to: ${esc(r.country)}`, who(r)].filter(Boolean).join(' · ')}</span></td>`;
      const offers = r => (r.offers.length ? `<ul class="rq-offers">${r.offers.map(o => `<li><a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">${esc(o.title)}</a>${o.price != null ? ` · ${esc(money(o.price, o.currency))}` : ''}<br><span class="m">${esc(o.shop === OWNER ? `You, from ${o.shopName}` : o.shopName)}${o.seen ? ' · seen by the shopper' : ' · not seen yet'}</span>
<form method="post" action="/shops/admin/request?key=${k}" class="rq-x"><input type="hidden" name="action" value="unoffer"><input type="hidden" name="offer" value="${esc(o.id)}"><button type="submit">Remove</button></form></li>`).join('')}</ul>` : '<p class="m">No offers yet.</p>');
      const answer = r => `<details class="rq-answer"><summary>Answer with a link</summary><form method="post" action="/shops/admin/request?key=${k}" class="rq-form"><input type="hidden" name="request" value="${esc(r.id)}"><input type="hidden" name="action" value="offer">
<label>Link to the piece<input name="url" type="url" required placeholder="https://" autocomplete="off"></label>
<label>Name of the piece<input name="title" type="text" maxlength="120" placeholder="Black leather bucket bag"></label>
<label class="rq-half">Price<input name="price" type="text" inputmode="decimal" maxlength="12" placeholder="280"></label><label class="rq-half">Currency<input name="currency" type="text" maxlength="3" value="EUR"></label>
<label>Shop<input name="shop" type="text" maxlength="60" placeholder="Shop's name"></label>
<label>Note to the shopper (optional)<input name="note" type="text" maxlength="300" placeholder="Size 38, very good condition"></label>
<button type="submit">Send answer</button></form></details>`;
      const mailShops = liveShops.length && open.length ? `<p><a class="b" href="mailto:?bcc=${esc(liveShops.map(s => encodeURIComponent(s.email).replace(/%40/g, '@')).join(','))}&subject=${esc(encodeURIComponent('New requests from shoppers on PPOEESQUE'))}&body=${esc(encodeURIComponent(`Hi,\n\nShoppers on PPOEESQUE are asking for pieces they couldn't find. Open your dashboard (the private link we sent you), look under "Requests from shoppers" and offer a piece from your shop if you have it.\n\nPPOEESQUE`))}">Email your live shops about open requests</a></p>` : '';
      return `<style>.rq-pic{float:left;width:84px;height:84px;object-fit:cover;margin:0 14px 8px 0;background:#f2f2f2}.rq-offers{margin:0 0 10px;padding:0;list-style:none}.rq-offers li{margin-bottom:10px}
.rq-x{display:inline}.rq-x button,.rq-form button{font:inherit;font-size:11px;letter-spacing:.14em;text-transform:uppercase;padding:8px 12px;border:1px solid #000;background:#fff;color:#000;cursor:pointer}.rq-x button{padding:4px 8px;margin-left:6px;border-color:#bbb}
.rq-form{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px;max-width:420px}.rq-form label{flex:1 1 100%;font-size:12px;color:#6f6f6f}.rq-form .rq-half{flex:1 1 40%}.rq-form input{display:block;width:100%;font:inherit;font-size:16px;color:#000;padding:10px;border:1px solid #000;margin-top:4px}
.rq-form button{background:#000;color:#fff;padding:12px 18px}.rq-note{border:1px solid #000;padding:12px 14px;margin:18px 0 0;font-size:14px}.b{display:inline-block;font-size:11px;letter-spacing:.14em;text-transform:uppercase;padding:10px 14px;border:1px solid #000;color:#000;text-decoration:none}</style>
<h2 id="requests">Requests from shoppers (${open.length} open)</h2>
${NOTES[note] ? `<p class="rq-note" role="status">${esc(NOTES[note])}</p>` : ''}
<p class="lead">Pieces shoppers asked for because the finder couldn't find them. Your live shops see these on their dashboard and can offer their own pieces. You can answer too, with a link to the piece in any shop. The shopper sees every answer under Your requests on the site, and buys from the shop itself.</p>
${mailShops}
${open.length ? `<table>${open.map(r => `<tr><td>${esc(date(r.created))}</td>${what(r)}<td>${offers(r)}${answer(r)}</td><td class="acts">${act(r, 'close', 'Close')}${act(r, 'remove', 'Remove')}</td></tr>`).join('')}</table>` : '<p class="m">No open requests.</p>'}
${closed.length ? `<details><summary class="m">Closed (${closed.length})</summary><table>${closed.map(r => `<tr><td>${esc(date(r.created))}</td>${what(r)}<td>${r.offers.length} offer${r.offers.length === 1 ? '' : 's'}</td><td class="acts">${act(r, 'remove', 'Remove')}</td></tr>`).join('')}</table></details>` : ''}`;
    }
  };
}

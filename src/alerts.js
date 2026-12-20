// Price alerts: every piece a shopper saves is watched, unless they switch alerts off. Once a day
// we check each one and put what we find in their alerts list (the Saved drawer on the website,
// Favourites in the app):
//   drop     the same listing got cheaper (Shopify stores, and pre-loved pieces on PPOEESQUE),
//   cheaper  what looks like the same piece is cheaper in another shop (Shopify stores),
//   preloved what looks like the same piece is now pre-loved on PPOEESQUE.
// Checks run from the Worker's hourly schedule, a few pieces at a time (free sources only: no
// Claude and no Google Shopping searches), and at once when a pre-loved piece goes live or gets
// cheaper. Nothing is sent by email yet: alerts wait in the list, with a count on the Saved button.

import { watchData } from './alertstore.js';

const DAY = 86_400_000;
const CHECK_EVERY = 20 * 3_600_000; // a piece is checked again after 20 hours
// Pieces per run (the Worker runs hourly). Each costs up to two catalogue searches, and a run must
// stay under the free Workers plan's 50 outside requests.
const BATCH = 10;
const DROP = 0.95;                  // a drop worth telling: at least 5% under the price saved
const ELSEWHERE = 0.9;              // another listing: at least 10% under

// Words that say nothing about which piece it is.
const STOP = new Set(('the a an and or with without in of for by to on from at new nwt nwot bnwt women womens woman men mens man ladies unisex '
  + 'size sz eu us uk it fr pre owned preowned preloved loved used second hand secondhand vintage authentic genuine original rare item piece '
  + 'condition excellent good great very mint like sale free shipping').split(' '));
export const words = s => [...new Set(String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !STOP.has(w)))];

/**
 * Whether a listing's title looks like the same piece as the one saved: at least three of the saved
 * title's telling words, and three quarters of them, with the designer when we know it.
 */
export function samePiece(saved, other, designer = '') {
  const A = words(saved), B = new Set(words(other));
  if (A.length < 3) return false;
  const d = words(designer);
  if (d.length && !d.every(w => B.has(w))) return false;
  const hit = A.filter(w => B.has(w)).length;
  return hit >= 3 && hit / A.length >= 0.75;
}

/**
 * db: the store (alertstore.js methods). catalog: the Shopify Catalog source (lookup, searchByText).
 * toEur(price, currency): a rough price in euros, to compare prices in different currencies.
 * site: the website (pre-loved pieces' pages); api(): this server's address (their photos).
 */
export function createAlerts({ db, catalog, toEur, site = '', api: apiUrl = () => '', now = () => Date.now() }) {
  const pageOf = id => `${site}/?view=preloved#item=${id}`;
  const photoOf = l => (l.photos ? `${apiUrl()}/api/listings/photo/${l.id}/0` : null);
  const eur = (p, c) => (Number.isFinite(p) ? (c === 'EUR' || !c ? p : toEur(p, c)) : NaN);
  const clean = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

  /** A saved piece (from cleanDeal) starts being watched. */
  async function noteSave(customer, deal, country) {
    if (!customer || !deal?.id || !Number.isFinite(deal.price)) return;
    await db.watch(customer, deal.id, watchData(deal, country), deal.price, deal.currency || 'EUR', now());
  }
  const noteUnsave = (customer, id) => (customer && id ? db.unwatch(customer, id) : null);

  // What one alert says, kept with it so the list still shows it when the listing is gone.
  const alertOf = (w, kind, l) => ({
    kind, price: l.price, url: l.url,
    data: { title: clean(l.title || w.title, 160), image: l.image || w.image || null, source: clean(l.source || w.source, 60),
      currency: l.currency || w.currency, was: w.low ?? w.price, savedPrice: w.price, savedCurrency: w.currency, savedTitle: w.title }
  });
  /** The best of what was found for one piece, if it's worth telling: the lowest price, in euros. */
  function best(w, found) {
    const floor = eur(w.low ?? w.price, w.currency);
    let pick = null;
    for (const f of found) {
      const e = eur(f.l.price, f.l.currency);
      if (!Number.isFinite(e) || !Number.isFinite(floor)) continue;
      const bar = f.kind === 'drop' ? DROP : ELSEWHERE;
      // Under the saved price by enough, and under anything we told them before.
      if (e > eur(w.price, w.currency) * bar || (w.low != null && e >= floor * 0.99)) continue;
      if (!pick || e < pick.e) pick = { ...f, e };
    }
    return pick;
  }

  /** Checks a few watched pieces: run by the Worker's schedule (and by the owner's check link). */
  async function run({ batch = BATCH } = {}) {
    const t = now();
    // Pieces saved before alerts existed start being watched.
    await db.watchSaved(t);
    const due = await db.claimDue(t - CHECK_EVERY, t, batch);
    if (!due.length) return { checked: 0, told: 0 };
    const results = [];

    // The same listing, at today's price: Shopify stores (one look-up per country), PPOEESQUE pre-loved.
    const today = new Map();
    if (catalog?.lookup) {
      const byPlace = new Map();
      for (const w of due.filter(w => w.id.startsWith('shop:'))) {
        const k = `${w.country || 'NL'}:${w.currency}`;
        byPlace.set(k, [...(byPlace.get(k) || []), w]);
      }
      for (const [k, ws] of byPlace) {
        const [country, currency] = k.split(':');
        try {
          const got = await catalog.lookup(ws.map(w => w.id), { country, currency });
          for (const [id, v] of got) today.set(id, v);
        } catch (err) { console.error(`[alerts] lookup: ${err.message} ${err.detail || ''}`); }
      }
    }
    const member = due.filter(w => w.id.startsWith('member:'));
    const listings = new Map();
    for (const w of member) {
      const l = await Promise.resolve().then(() => db.listing(w.id.slice('member:'.length))).catch(() => null);
      listings.set(w.id, l);
    }
    // Pre-loved pieces live on PPOEESQUE, for "now pre-loved here" (read once per run).
    const live = await Promise.resolve().then(() => db.liveListings(2000)).catch(() => []);

    for (const w of due) {
      const out = { customer: w.customer, id: w.id };
      const found = [];
      if (w.id.startsWith('shop:')) {
        const v = today.get(w.id);
        if (v) {
          out.now = v.price;
          out.state = v.available ? '' : 'sold';
          if (v.available && v.currency === w.currency) found.push({ kind: 'drop', l: { price: v.price, currency: v.currency, url: w.url, title: w.title, image: w.image, source: w.source } });
        }
      } else if (w.id.startsWith('member:')) {
        const l = listings.get(w.id);
        if (!l || l.status === 'gone' || l.status === 'hidden') out.state = 'gone';
        else if (l.status === 'sold') out.state = 'sold';
        else if (l.status === 'live') {
          out.now = l.price; out.state = '';
          found.push({ kind: 'drop', l: { price: l.price, currency: l.currency || 'EUR', url: w.url, title: w.title, image: w.image, source: 'PPOEESQUE' } });
        }
      }
      // The same piece somewhere else: pre-loved on PPOEESQUE, and other Shopify stores (new and pre-owned).
      for (const l of live) {
        if (`member:${l.id}` === w.id) continue;
        if (samePiece(w.title, `${l.designer || ''} ${l.title}`, w.designer)) {
          found.push({ kind: 'preloved', l: { price: l.price, currency: l.currency || 'EUR', url: pageOf(l.id), pageId: l.id, title: `${l.designer ? l.designer + ' ' : ''}${l.title}`, image: photoOf(l), source: 'PPOEESQUE pre-loved' } });
        }
      }
      if (catalog?.searchByText && words(w.title).length >= 3) {
        for (const condition of ['secondhand', 'new']) {
          try {
            const list = await catalog.searchByText(w.title, { country: w.country || 'NL', currency: w.currency, condition, max: 10 });
            for (const d of list) {
              if (d.id === w.id || d.url === w.url) continue;
              if (samePiece(w.title, d.title, w.designer)) found.push({ kind: 'cheaper', l: d });
            }
          } catch (err) { console.error(`[alerts] search: ${err.message} ${err.detail || ''}`); }
        }
      }
      const pick = best(w, found);
      if (pick) {
        out.low = pick.l.currency === w.currency ? pick.l.price : (w.low ?? w.price) * (pick.e / eur(w.low ?? w.price, w.currency));
        out.alert = alertOf(w, pick.kind, pick.l);
      }
      results.push(out);
    }
    const told = await db.recordChecks(results, t);
    if (told) console.log(`[alerts] checked ${due.length}, told ${told}`);
    return { checked: due.length, told };
  }

  /**
   * A pre-loved piece went live on PPOEESQUE (approved by the owner), or a live one got cheaper:
   * shoppers watching this piece, or what looks like the same piece, hear about it at once.
   */
  async function onListing(l) {
    if (!l || l.status !== 'live') return 0;
    const id = `member:${l.id}`;
    const piece = { price: l.price, currency: l.currency || 'EUR', url: pageOf(l.id), title: `${l.designer ? l.designer + ' ' : ''}${l.title}`, image: photoOf(l), source: 'PPOEESQUE pre-loved' };
    const results = [];
    for (const w of await db.watchersOf(id)) {
      const pick = best(w, [{ kind: 'drop', l: { ...piece, url: w.url } }]);
      results.push({ customer: w.customer, id: w.id, now: l.price, state: '', ...(pick ? { low: l.price, alert: alertOf(w, 'drop', { ...piece, url: w.url }) } : {}) });
    }
    for (const w of await db.watchesAll(5000)) {
      if (w.id === id || !samePiece(w.title, piece.title, w.designer)) continue;
      const pick = best(w, [{ kind: 'preloved', l: piece }]);
      if (pick) results.push({ customer: w.customer, id: w.id, low: piece.currency === w.currency ? piece.price : undefined, alert: alertOf(w, 'preloved', piece) });
    }
    return results.length ? db.recordChecks(results, now()) : 0;
  }

  /** The alerts card for the session: whether alerts are on, and how many the shopper hasn't seen. */
  async function brief(customer) {
    if (!customer) return { on: false, fresh: 0 };
    const [off, fresh] = await Promise.all([db.alertsOff(customer), db.freshAlerts(customer)]);
    return { on: !off, fresh: off ? 0 : fresh };
  }
  /** Saved pieces with what the last check found: now (today's price, when lower), sold. */
  async function withState(customer, saved) {
    if (!customer || !saved.length) return saved;
    const st = await db.watchStates(customer);
    return saved.map(d => {
      const s = st[d.id];
      if (!s) return d;
      return { ...d, ...(s.now != null && s.now < d.price ? { now: s.now } : {}), ...(s.state === 'sold' || s.state === 'gone' ? { sold: true } : {}) };
    });
  }

  /** POST /api/alerts: list (and mark seen), switch on or off, remove one. */
  async function api(user, body) {
    const cid = user.customerId, action = String(body.action || 'list');
    if (action === 'switch') await db.setAlertsOff(cid, body.on === false, now());
    else if (action === 'remove') { const n = Number(body.n); if (Number.isInteger(n) && n > 0) await db.dropAlert(cid, n); }
    else if (action === 'seen') await db.seeAlerts(cid);
    else if (action !== 'list') return { status: 400, data: { error: 'action' } };
    const [off, list, watching] = await Promise.all([db.alertsOff(cid), db.alertsFor(cid), db.watchCount(cid)]);
    const fresh = list.filter(a => !a.seen).length;
    if (action === 'list' && body.markSeen !== false && fresh) await db.seeAlerts(cid);
    return { status: 200, data: { on: !off, watching, fresh, alerts: off ? [] : list.map(a => ({ ...a, fresh: !a.seen })) } };
  }

  return { noteSave, noteUnsave, run, onListing, brief, withState, api, CHECK_EVERY, DAY };
}

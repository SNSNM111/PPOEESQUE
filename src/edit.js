// Trending now: a catalog page of designer pieces, a few per trend (src/trends.js), each linking
// straight to the shop that sells it. Free: it searches Shopify's catalogue by words, no Claude.
//
//  - GET /api/trends lists the trends (title, text, sources, categories) and the categories.
//  - GET /api/trends/<key> returns that trend's pieces, new first, then pre-owned.
//
// What may be shown is strict on purpose, so the page stays a designer edit without anyone
// checking it by hand:
//  - the listing must name the designer that was searched for (in its title, the shop's name or
//    its web address) and the trend's own words;
//  - the shop must have its own website address (shops still on a *.myshopify.com address are
//    mostly new or temporary), and not one on a throwaway ending such as .top or .xyz;
//  - the price must be above the trend's floor, because copies are cheap. For new pieces the
//    floor is doubled unless the shop is a known luxury shop or the designer's own boutique;
//  - the price is in the shopper's currency, or in euros, dollars or pounds.
// Known luxury shops and designers' own boutiques come first within each search.
// Prices are kept 10 minutes at most, as Shopify Catalog's rules ask: 9 here and 1 in the browser.
// Nothing older is served.

import { TRENDS, SEASON, SKIP_SITES, CATEGORIES } from './trends.js';
import { isLuxuryShopSite } from './curate.js';

const KEEP_MS = 9 * 60_000;
const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const words = names => new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(n => escape(plain(n))).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'u');
// Not the designer's piece, or not clothing at all.
const JUNK = /\b(inspired|dupe|replica|look ?alike|style of|unbranded|kids?|baby|toddler|children|junior|doll|perfume|parfums?|fragrance|cologne|eau de|edp|edt|spray|tester|elixir|\d+ ?(ml|oz)|book|poster|magazine|sewing pattern|costume|cosplay|phone case|keychain|sticker|damaged|as is)\b/i;
// Titles in other scripts can't be read by most visitors or checked by the rules below.
const LATIN = /^[\p{Script=Latin}\p{N}\p{P}\p{Zs}\p{S}]+$/u;
// Web address endings that are nearly free, where shops come and go.
const THROWAWAY = /\.(top|xyz|site|online|club|vip|icu|cyou|buzz|click|lol|fun|live|space|website|work|cfd|sbs|rest|bond)$/;
const MAJOR = ['EUR', 'USD', 'GBP'];
const squash = s => plain(s).replace(/[^a-z0-9]/g, '');
const pathWords = url => { try { return decodeURIComponent(new URL(url).pathname).replace(/[-_/+]+/g, ' '); } catch { return ''; } };
// A men's piece says so, in its title or in the listing's own address ("mens-..."). "Women's" doesn't count.
const MENS = /(^|[^\p{L}])(men|mens|men['\u2019]s|homme|hommes|uomo|menswear|male|gents?)(?=$|[^\p{L}])/iu;

/** A known luxury shop, or the designer's own boutique (its web address holds the designer's name). */
export const trusted = (deal, search) => isLuxuryShopSite(deal.site) || [search.by, ...(search.also || [])].some(n => squash(n).length >= 4 && squash(deal.site).includes(squash(n)));

/** Whether a listing may be shown for this trend, as a piece by the designer that was searched for. */
export function fits(deal, trend, search, currency = 'EUR') {
  if (!deal || !deal.image || !deal.url || !deal.title) return false;
  // b2b.: a wholesale site, where shoppers can't buy.
  if (!deal.site || deal.site.endsWith('.myshopify.com') || deal.site.startsWith('b2b.') || THROWAWAY.test(deal.site) || SKIP_SITES.includes(deal.site)) return false;
  if (!LATIN.test(deal.title) || JUNK.test(deal.title)) return false;
  if (deal.currency !== currency && !MAJOR.includes(deal.currency)) return false;
  const base = trend.floor?.[search.c] ?? 0;
  const floor = search.c === 'new' && !trusted(deal, search) ? base * 2 : base;
  if (!(deal.price >= floor)) return false;
  // The designer's name: in the title, the shop's name, or the listing's own address (multi-brand
  // shops often leave it out of the title but keep it in the address).
  if (!words([search.by, ...(search.also || [])]).test(plain(`${deal.title} | ${deal.source} | ${pathWords(deal.url)}`))) return false;
  // A trend for men shows only pieces that say they are men's; one for women leaves those out.
  if (trend.who) {
    const mens = MENS.test(`${deal.title} ${pathWords(deal.url)}`);
    if (trend.who === 'men' ? !mens : mens) return false;
  }
  if (trend.must && !trend.must.test(deal.title)) return false;
  if (trend.kind && !trend.kind.test(deal.title)) return false;
  if (trend.not && trend.not.test(deal.title)) return false;
  return true;
}

// A word that is a stock code: letters and at least four digits in a row, like MN-SHIR000971.
const isCode = w => w.length >= 7 && /^[A-Za-z0-9_.-]+$/.test(w) && /\d{4}/.test(w) && /[A-Za-z]/.test(w);

/**
 * A title for a card: without stock codes and the shop's name, and without the designer's name
 * at the start, which the card shows on its own line.
 */
export function tidy(title, source = '', names = []) {
  const whole = String(title).normalize('NFC').replace(/\s+/g, ' ').trim();
  const parts = whole.replace(/^(\[[^\]]{2,20}\]\s*)+/, '').split(/\s+\|\s+/).filter(p => p && plain(p) !== plain(source) && !isCode(p));
  let t = (parts.join(' ') || whole).split(' ').filter(w => !isCode(w)).join(' ').replace(/\s+Auth\s*$/i, '').trim();
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    const name = n.normalize('NFC');
    if (plain(t.slice(0, name.length)) === plain(name) && /^[^\p{L}\p{N}]/u.test(t.slice(name.length))) {
      const rest = t.slice(name.length).replace(/^[\s\-\u2013\u2014:|,.]+/, '');
      if (rest.length >= 3) t = rest;
      break;
    }
  }
  t = t || whole;
  return (t[0].toUpperCase() + t.slice(1)).slice(0, 140);
}

/** A shop's name without the slogan some shops add after it ("Browns | Designer Fashion..."). */
export const shopName = source => (String(source || '').split(/\s+[|\u2013\u2014]\s+|\s+-\s+/)[0].trim() || String(source || '')).slice(0, 40);

/**
 * Picks a trend's pieces from its searches' results (one list per search, in the same order):
 * one from each search in turn, so no designer fills the row, at most `perShop` from one shop,
 * no piece twice. Within a search, known luxury shops and designers' own boutiques come first,
 * then prices in the shopper's currency. New pieces come first, then pre-owned.
 */
export function choose(lists, trend, { count = 10, perShop = 2, currency = 'EUR' } = {}) {
  const queues = trend.searches.map((s, i) => (lists[i] || []).filter(d => fits(d, trend, s, currency))
    .map((d, n) => ({ d: { ...d, title: tidy(d.title, d.source, [s.by, ...(s.also || [])]), source: shopName(d.source), designer: s.by }, n, rank: (trusted(d, s) ? 0 : 2) + (d.currency === currency ? 0 : 1) }))
    .sort((a, b) => a.rank - b.rank || a.n - b.n).map(x => x.d));
  const picked = [], seen = new Set(), shops = new Map();
  for (let round = 0; picked.length < count && queues.some(q => q.length); round++) {
    for (const q of queues) {
      if (picked.length >= count) break;
      while (q.length) {
        const d = q.shift();
        // The same piece listed twice: the same designer and the same words.
        const title = plain(`${d.designer} ${d.title}`).replace(/[^a-z0-9]+/g, ' ').trim();
        const n = shops.get(d.site) || 0;
        if (seen.has(d.id) || seen.has(title) || n >= perShop) continue;
        seen.add(d.id); seen.add(title); shops.set(d.site, n + 1);
        picked.push(d);
        break;
      }
    }
  }
  return [...picked.filter(d => !d.preloved), ...picked.filter(d => d.preloved)];
}

export function createEdit({ catalog, db, shopperOf, count = 10, enabled = true, now = () => Date.now() }) {
  const memory = new Map();      // `${key}:${country}` -> { at, data }
  const running = new Map();     // searches under way, shared by visitors who ask at the same time
  const on = enabled && !!catalog?.searchByText;

  const list = () => ({
    season: SEASON,
    // Only the categories that have a trend.
    categories: on ? CATEGORIES.filter(c => TRENDS.some(t => (t.cats || []).includes(c.key))) : [],
    trends: on ? TRENDS.map(t => ({ key: t.key, title: t.title, text: t.text, sources: t.sources, cats: t.cats || [] })) : []
  });

  async function load(trend, country, currency) {
    const lists = await Promise.all(trend.searches.map(s =>
      catalog.searchByText(`${s.by} ${s.q}`, { country, currency, condition: s.c, minPrice: trend.floor?.[s.c] || 0 })
        .catch(err => { console.error(`[trends] ${trend.key} "${s.by} ${s.q}": ${err.message} ${err.detail || ''}`); return null; })));
    const failed = lists.every(l => l === null);
    const pieces = choose(lists.map(l => l || []), trend, { count, currency }).map(d => ({
      id: d.id, designer: d.designer, title: d.title, price: d.price, currency: d.currency, was: d.was, off: d.off,
      condition: d.condition, preloved: d.preloved, image: d.image, url: d.url, source: d.source, site: d.site,
      ...(d.sponsored ? { sponsored: true } : {})
    }));
    return { key: trend.key, country, currency, pieces, ...(failed ? { error: 'busy' } : {}) };
  }

  async function trend(req, key, countryParam) {
    const t = on && TRENDS.find(x => x.key === key);
    if (!t) return null;
    const { country, currency } = shopperOf(req, { country: countryParam });
    const id = `${t.key}:${country}`;
    const fresh = e => e && now() - e.at < KEEP_MS;
    const hit = memory.get(id);
    if (fresh(hit)) return hit.data;
    if (running.has(id)) return running.get(id);
    const work = (async () => {
      // Another visitor's search from the last 10 minutes, kept in the store.
      const kept = await Promise.resolve(db?.kept?.(`trend:v2:${id}`)).catch(() => null);
      if (fresh(kept)) { memory.set(id, kept); return kept.data; }
      const data = await load(t, country, currency);
      if (!data.error) {
        memory.set(id, { at: now(), data });
        if (memory.size > 200) memory.delete(memory.keys().next().value);
        await Promise.resolve(db?.keep?.(`trend:v2:${id}`, data)).catch(() => {});
      }
      return data;
    })().finally(() => running.delete(id));
    running.set(id, work);
    return work;
  }

  return { enabled: on, list, trend };
}

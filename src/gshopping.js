// Google Shopping through SerpApi, sharing the free plan's 250 searches a month with Google Lens
// (one counter for both). Docs: https://serpapi.com/google-shopping-api
// A text search with the piece's description from the photo reader and the likely designer, so it
// finds new pieces with prices in shops that list on Google Shopping, luxury stores included
// (SSENSE, Farfetch, Mytheresa, Net-a-Porter...), and second-hand ones Google marks as used.
// When no designer was recognised, a second search narrowed with Google's own brand filter to the
// designer labels Google offers for that search (up to SERPAPI_DESIGNER_BRANDS of them) brings up
// designer pieces, mostly sold by luxury shops, that the plain search buries under cheaper listings.
// That uses two searches for the piece instead of one.
// Google Shopping gives no direct shop link: each listing opens on Google Shopping, which shows the
// shops that sell it. Nothing is uploaded: only the text is sent.
import { looksResale, isDesignerName } from './curate.js';

const https = u => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const COUNTER = '__serpapi';
const DOLLARS = ['USD', 'AUD', 'CAD', 'NZD', 'SGD', 'HKD', 'MXN'];

export function createShopping({ apiKey = '', monthlyLimit = 250, designerBrands = 8, db, month, fetchImpl = fetch } = {}) {
  const enabled = !!apiKey && monthlyLimit > 0;
  const left = async () => Math.max(0, monthlyLimit - await db.usage(COUNTER, month()));

  // One Google Shopping search: its listings, or [] when Google found nothing. The brands Google
  // offers to filter by, and all its filters for the owner's check, are kept on the list (not enumerable).
  async function one(params) {
    await db.addUsage(COUNTER, month());
    const r = await fetchImpl(`https://serpapi.com/search.json?${new URLSearchParams(params)}`);
    const data = await r.json().catch(() => ({}));
    if (/hasn't returned any results/i.test(String(data.error || ''))) return [];
    if (!r.ok || data.error) throw Object.assign(new Error(`SerpApi returned ${r.status}`), { detail: String(data.error || '').slice(0, 200) });
    const items = Array.isArray(data.shopping_results) ? data.shopping_results : [];
    const filters = Array.isArray(data.filters) ? data.filters : [];
    const brand = filters.find(f => /^brands?$/i.test(String(f?.type || '').trim()));
    Object.defineProperties(items, {
      brands: { value: (Array.isArray(brand?.options) ? brand.options : []).filter(o => o?.text && o?.shoprs).map(o => ({ text: String(o.text), shoprs: String(o.shoprs) })) },
      filters: { value: filters.slice(0, 12).map(f => `${String(f?.type || '').slice(0, 40)}: ${(Array.isArray(f?.options) ? f.options : []).slice(0, 30).map(o => String(o?.text || '').slice(0, 30)).join(', ')}`) }
    });
    return items;
  }

  async function searchByImage(_image, { query = '', country = 'NL', currency = 'EUR', designer = '' } = {}) {
    if (!enabled || !query || await left() <= 0) return null;
    const base = { engine: 'google_shopping', q: query, gl: country.toLowerCase(), hl: 'en', api_key: apiKey };
    const plain = await one(base);
    // No designer recognised: search again, filtered to the designer labels Google offers for it.
    const labels = designer || designerBrands <= 0 ? [] : plain.brands.filter(b => isDesignerName(b.text)).slice(0, designerBrands);
    let dear = [], dearError = '';
    if (labels.length && await left() > 0) {
      // The filter token carries the search words, so they aren't sent again.
      const { q: _q, ...rest } = base;
      dear = await one({ ...rest, shoprs: labels.map(b => b.shoprs).join('||') })
        .catch(err => { dearError = `${err.message} ${err.detail || ''}`.trim(); return []; });
    }
    // Taken in turns, the designer search first, so each tier shows designer pieces early.
    const items = [], seen = new Set();
    for (let i = 0; i < Math.max(plain.length, dear.length); i++) {
      for (const m of [dear[i], plain[i]]) {
        const id = m && String(m.product_id || m.product_link || '');
        if (!m || seen.has(id)) continue;
        seen.add(id); items.push(m);
      }
    }
    const out = items.map(m => mapProduct(m, currency)).filter(Boolean);
    // For the owner's check (/api/search?key=<ratings key>).
    const list = ms => ms.slice(0, 40).map(m => `${String(m?.source || '').slice(0, 30)} ${m?.price || ''}${m?.second_hand_condition ? ` (${m.second_hand_condition})` : ''} ${String(m?.title || '').slice(0, 40)}`);
    Object.defineProperty(out, 'debug', { value: {
      found: plain.length + dear.length, kept: out.length, labels: labels.map(b => b.text),
      matches: list(plain), filters: plain.filters || [], ...(labels.length ? { designers: list(dear), designersError: dearError } : {})
    } });
    return out;
  }

  return { searchByImage, enabled, left };
}

/** The currency of a Google Shopping price such as "€152.89", "152,89 €", "US$90" or "CHF 120". */
export function currencyOf(text, fallback = 'EUR') {
  const t = String(text || '');
  if (/US\$/.test(t)) return 'USD';
  if (/€/.test(t)) return 'EUR';
  if (/£/.test(t)) return 'GBP';
  const code = t.match(/\b(EUR|GBP|USD|CHF|SEK|DKK|NOK|PLN|CZK|AUD|CAD|JPY|AED)\b/);
  if (code) return code[1];
  if (/\$/.test(t)) return DOLLARS.includes(fallback) ? fallback : 'USD';
  if (/\bkr\b/i.test(t)) return ['SEK', 'DKK', 'NOK'].includes(fallback) ? fallback : 'SEK';
  return null;
}

export function mapProduct(m, fallbackCurrency = 'EUR') {
  const url = https(m?.product_link);
  const price = Number(m?.extracted_price);
  const currency = currencyOf(m?.price, fallbackCurrency);
  if (!url || !Number.isFinite(price) || price <= 0 || !currency) return null;
  const old = Number(m?.extracted_old_price);
  const was = Number.isFinite(old) && old > price ? old : null;
  const used = String(m?.second_hand_condition || '').trim();
  const usedLabel = /refurb/i.test(used) ? 'Refurbished' : 'Pre-owned';
  const source = String(m?.source || 'Google Shopping').slice(0, 60);
  const title = String(m?.title || '').slice(0, 160);
  let id = 0;
  for (const ch of String(m?.product_id || url)) id = (id * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    id: `gs:${id.toString(36)}`,
    source,
    title,
    price,
    currency,
    was,
    off: was ? Math.round((1 - price / was) * 100) : 0,
    condition: used ? usedLabel : '',
    // Marked used by Google: pre-loved. From a resale shop: left to the curator. Otherwise new.
    preloved: used ? true : looksResale(`${source} ${title}`) ? null : false,
    image: https(m?.thumbnail) || https(m?.serpapi_thumbnail),
    url
  };
}

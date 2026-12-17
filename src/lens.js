// Google Lens through SerpApi, kept inside SerpApi's free plan (250 searches a month).
// Docs: https://serpapi.com/google-lens-api and https://serpapi.com/image-api
// The free plan never charges: when the month's searches run out, Lens is skipped and the other
// sources carry on. The photo crop is uploaded to SerpApi, which keeps it for 10 minutes.

const https = u => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const SYMBOL = { '€': 'EUR', '£': 'GBP', 'US$': 'USD', '$': 'USD', 'CHF': 'CHF', 'kr': 'SEK', 'zł': 'PLN' };
const COUNTER = '__serpapi';
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function createLens({ apiKey = '', country = 'NL', monthlyLimit = 250, db, month, fetchImpl = fetch } = {}) {
  const enabled = !!apiKey && monthlyLimit > 0;
  const left = async () => Math.max(0, monthlyLimit - await db.usage(COUNTER, month()));

  async function searchByImage(image, { query = '', country: c = country } = {}) {
    if (!enabled || await left() <= 0) return null;
    const form = new FormData();
    form.append('image', new Blob([Buffer.from(image, 'base64')], { type: 'image/jpeg' }), 'piece.jpg');
    form.append('api_key', apiKey);
    const up = await fetchImpl('https://serpapi.com/image', { method: 'POST', body: form });
    const upData = await up.json().catch(() => ({}));
    if (!up.ok || !upData.image_id) throw Object.assign(new Error(`SerpApi upload returned ${up.status}`), { detail: String(upData.error || '').slice(0, 200) });
    const params = new URLSearchParams({ engine: 'google_lens', type: 'visual_matches', image_id: upData.image_id, hl: 'en', country: c.toLowerCase(), api_key: apiKey });
    if (query) params.set('q', query);
    await db.addUsage(COUNTER, month());
    const r = await fetchImpl(`https://serpapi.com/search.json?${params}`);
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.error) throw Object.assign(new Error(`SerpApi returned ${r.status}`), { detail: String(data.error || '').slice(0, 200) });
    const matches = Array.isArray(data.visual_matches) ? data.visual_matches : [];
    const out = matches.map(mapMatch).filter(Boolean);
    // For the owner's check (/api/search?key=<ratings key>): what Lens sent before listings without
    // a price were left out.
    Object.defineProperty(out, 'debug', { value: {
      found: matches.length, kept: out.length,
      sections: Object.keys(data).filter(k => Array.isArray(data[k])),
      matches: matches.slice(0, 60).map(m => `${hostOf(m?.link)}${m?.price ? ` ${m.price.extracted_value} ${m.price.currency}` : ''}`)
    } });
    return out;
  }

  return { searchByImage, enabled, left };
}

export function mapMatch(m) {
  const url = https(m?.link);
  const price = Number(m?.price?.extracted_value);
  const currency = SYMBOL[String(m?.price?.currency || '').trim()];
  if (!url || !Number.isFinite(price) || price <= 0 || !currency) return null;
  let id = 0;
  for (const ch of url) id = (id * 31 + ch.charCodeAt(0)) >>> 0;
  return {
    id: `lens:${id.toString(36)}`,
    source: String(m.source || 'Google Lens').slice(0, 60),
    title: String(m.title || '').slice(0, 160),
    price,
    currency,
    was: null,
    off: 0,
    condition: '',
    preloved: null,
    image: https(m.thumbnail) || https(m.image),
    url
  };
}

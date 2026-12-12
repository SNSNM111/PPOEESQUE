// eBay Browse API: search listings by image. Uses an application token
// (client credentials grant), cached until shortly before it expires.

export class EbayError extends Error {
  constructor(status, detail) { super(`eBay request failed (${status})`); this.status = status; this.detail = detail; }
}

const TOKEN_URL = 'https://api.ebay.com/identity/v1/oauth2/token';
const SEARCH_URL = 'https://api.ebay.com/buy/browse/v1/item_summary/search_by_image';

export function createEbay({ clientId, clientSecret, marketplace, currency, categoryId, campaignId, fetchImpl = fetch }) {
  let token = null, expires = 0;

  async function getToken() {
    if (token && Date.now() < expires - 60_000) return token;
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
    const r = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${basic}` },
      body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'https://api.ebay.com/oauth/api_scope' }).toString()
    });
    if (!r.ok) throw new EbayError(r.status, await r.text().catch(() => ''));
    const j = await r.json();
    token = j.access_token;
    expires = Date.now() + (Number(j.expires_in) || 7200) * 1000;
    return token;
  }

  async function searchByImage(base64Jpeg, { maxPrice, limit = 50 } = {}) {
    const params = new URLSearchParams({ limit: String(limit) });
    if (categoryId) params.set('category_ids', categoryId);
    const filter = ['buyingOptions:{FIXED_PRICE}'];
    if (maxPrice > 0) filter.push(`price:[..${Math.round(maxPrice)}]`, `priceCurrency:${currency}`);
    params.set('filter', filter.join(','));

    const send = async () => {
      const headers = {
        Authorization: `Bearer ${await getToken()}`,
        'Content-Type': 'application/json',
        'X-EBAY-C-MARKETPLACE-ID': marketplace
      };
      // With an eBay Partner Network campaign, listings come back with affiliate links.
      if (campaignId) headers['X-EBAY-C-ENDUSERCTX'] = `affiliateCampaignId=${campaignId}`;
      return fetchImpl(`${SEARCH_URL}?${params}`, { method: 'POST', headers, body: JSON.stringify({ image: base64Jpeg }) });
    };

    let r = await send();
    if (r.status === 401) { token = null; r = await send(); }
    if (!r.ok) throw new EbayError(r.status, (await r.text().catch(() => '')).slice(0, 500));
    const j = await r.json();
    return (j.itemSummaries || []).map(mapListing).filter(Boolean);
  }

  return { searchByImage, affiliate: !!campaignId };
}

const https = u => (typeof u === 'string' && u.startsWith('https://') ? u : null);

/** Keeps only the fields the widget shows, from one eBay item summary. */
export function mapListing(it) {
  const price = Number(it?.price?.value);
  const url = https(it?.itemAffiliateWebUrl) || https(it?.itemWebUrl);
  if (!it?.itemId || !Number.isFinite(price) || !url) return null;
  const original = Number(it.marketingPrice?.originalPrice?.value);
  const was = Number.isFinite(original) && original > price ? original : null;
  const pct = Number(it.marketingPrice?.discountPercentage);
  const off = Number.isFinite(pct) && pct > 0 ? Math.round(pct) : (was ? Math.round((1 - price / was) * 100) : 0);
  return {
    id: `ebay:${it.itemId}`,
    source: 'eBay',
    title: String(it.title || '').slice(0, 160),
    price,
    currency: String(it.price.currency || ''),
    was,
    off,
    condition: String(it.condition || ''),
    preloved: Number.isFinite(Number(it.conditionId)) && it.conditionId != null ? Number(it.conditionId) >= 2000 : null,
    image: https(it.image?.imageUrl) || https(it.thumbnailImages?.[0]?.imageUrl),
    url
  };
}

// Shopify Catalog: free photo search across products from Shopify stores worldwide.
// Docs: https://shopify.dev/docs/agents/catalog/global-catalog
// It works without a key at a low, shared rate limit; a free key from the Dev Dashboard
// (Catalogs > Get an API key) gives 5 searches a second and is what Shopify asks for in production.
// Usage rules: results are for showing products to shoppers; product URLs are used exactly as
// returned (they carry Shopify's attribution); prices are not kept longer than 10 minutes.
// Commission: with SHOPIFY_CATALOG_ID set to a saved catalog that has "Earn commission" on
// (Shopify's promoted placements, invite-only for now), purchases through these links earn a
// commission. Promoted listings come back with a `placement` object and are labelled Sponsored.
// Docs: https://shopify.dev/docs/agents/catalog/promoted-placement

const ENDPOINT = 'https://catalog.shopify.com/api/ucp/mcp';
const TOKEN_URL = 'https://api.shopify.com/auth/access_token';
const PROFILE = 'https://shopify.dev/ucp/agent-profiles/examples/2026-08-25/valid-with-capabilities.json';

const https = u => (typeof u === 'string' && u.startsWith('https://') ? u : null);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function createShopCatalog({ clientId = '', clientSecret = '', catalogId = '', excludeDomains = [], limit = 24, fetchImpl = fetch, now = () => Date.now(), sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  let token = null, tokenExp = 0;
  const excluded = new Set(excludeDomains.map(d => d.replace(/^www\./, '').toLowerCase()));

  let pending = null;
  function getToken(force) {
    if (!clientId || !clientSecret) return Promise.resolve(null);
    if (!force && token && now() < tokenExp - 60_000) return Promise.resolve(token);
    // Searches that start together share one token request.
    pending ??= fetchToken().finally(() => { pending = null; });
    return pending;
  }
  async function fetchToken() {
    const r = await fetchImpl(TOKEN_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, grant_type: 'client_credentials' })
    });
    if (!r.ok) throw Object.assign(new Error(`Shopify token request returned ${r.status}`), { detail: (await r.text()).slice(0, 300) });
    token = (await r.json()).access_token;
    tokenExp = now() + 55 * 60_000;
    try { tokenExp = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).exp * 1000; } catch { /* keep the default */ }
    return token;
  }

  async function call(catalog, retry = true, tool = 'search_catalog') {
    const auth = await getToken(false);
    const r = await fetchImpl(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', id: 1, params: { name: tool, arguments: { meta: { 'ucp-agent': { profile: PROFILE } }, catalog } } })
    });
    if (r.status === 401 && auth && retry) { await getToken(true); return call(catalog, false, tool); }
    // Too many searches at once: Shopify says how long to wait (a second or so); one more try.
    if (r.status === 429 && retry) { await sleep(Math.min(Math.max(Number(r.headers.get('retry-after')) || 1, 1), 3) * 1000); return call(catalog, false, tool); }
    if (!r.ok) throw Object.assign(new Error(`Shopify Catalog returned ${r.status}`), { detail: (await r.text()).slice(0, 300) });
    const data = await r.json();
    if (data.error) throw Object.assign(new Error('Shopify Catalog error'), { detail: JSON.stringify(data.error).slice(0, 300) });
    return data.result?.structuredContent?.products || [];
  }

  /** Finds products that look like the photo. condition: 'secondhand', 'new' or both. */
  async function searchByImage(image, { query = '', country = 'NL', currency = 'EUR', maxPrice = 0, conditions = ['secondhand', 'new'] } = {}) {
    const base = {
      ...(catalogId ? { catalog_id: catalogId } : {}),
      ...(query ? { query } : {}),
      like: [{ image: { content_type: 'image/jpeg', data: image } }],
      view: 'compact',
      context: { address_country: country, currency, language: 'en' },
      pagination: { limit }
    };
    const filters = { ships_to: { country }, available: true, ...(maxPrice ? { price: { max: Math.round(maxPrice * 100) } } : {}) };
    const lists = await Promise.all(conditions.map(c => call({ ...base, filters: { ...filters, condition: [c] } })));
    const seen = new Set();
    return lists.flatMap((list, i) => list.map(p => mapProduct(p, conditions[i]))).filter(d => {
      if (!d || seen.has(d.url) || excluded.has(d.domain)) return false;
      seen.add(d.url);
      return true;
    });
  }

  /**
   * Finds products by words, in one condition ('new' or 'secondhand'), for pages that list pieces
   * without a photo (Trending now). Without a key Shopify returns 10 at most per search.
   */
  async function searchByText(query, { country = 'NL', currency = 'EUR', condition = 'new', minPrice = 0, max = 10 } = {}) {
    const list = await call({
      ...(catalogId ? { catalog_id: catalogId } : {}),
      query: String(query).slice(0, 100),
      view: 'compact',
      context: { address_country: country, currency, language: 'en' },
      pagination: { limit: max },
      filters: { ships_to: { country }, available: true, condition: [condition], ...(minPrice ? { price: { min: Math.round(minPrice * 100) } } : {}) }
    });
    return list.map(p => mapProduct(p, condition)).filter(d => d && !excluded.has(d.domain));
  }

  /**
   * Today's price of listings found earlier (price alerts), up to 50 at once: ids are the ones
   * mapProduct gives ('shop:ProductVariant/123'). Returns a Map of id to
   * { price, currency, was, available } for the listings Shopify still knows; sold-out ones included.
   */
  async function lookup(ids, { country = 'NL', currency = 'EUR' } = {}) {
    const gids = new Map();
    for (const id of ids.slice(0, 50)) {
      const rest = String(id).replace(/^shop:/, '');
      if (/^(ProductVariant|Product|p)\/[\w-]+$/.test(rest)) gids.set(`gid://shopify/${rest}`, id);
    }
    const found = new Map();
    if (!gids.size) return found;
    const list = await call({
      ids: [...gids.keys()],
      view: 'compact',
      context: { address_country: country, currency, language: 'en' },
      filters: { ships_to: { country }, available: false }
    }, true, 'lookup_catalog');
    const ofIds = x => (Array.isArray(x) ? x : []).map(i => i?.id).filter(i => gids.has(i));
    const put = (id, v) => {
      const price = Number(v?.price?.amount) / 100;
      if (!Number.isFinite(price) || price <= 0) return;
      const list = Number(v.list_price?.amount) / 100;
      const next = { price, currency: String(v.price.currency || currency), was: Number.isFinite(list) && list > price ? list : null, available: v.availability?.available !== false };
      // A product saved as a whole: its cheapest variant for sale.
      const old = found.get(id);
      if (!old || (next.available && !old.available) || (next.available === old.available && next.price < old.price)) found.set(id, next);
    };
    for (const p of list) {
      const variants = p?.variants || [];
      // Shopify says which variant answers which id we asked for.
      for (const v of variants) for (const g of ofIds(v?.inputs)) put(gids.get(g), v);
      for (const g of ofIds(p?.inputs)) for (const v of variants) put(gids.get(g), v);
    }
    return found;
  }

  // Results are filtered to listings that ship to the shopper's country.
  return { searchByImage, searchByText, lookup, keyed: !!(clientId && clientSecret), shipsTo: true, affiliate: !!catalogId };
}

export function mapProduct(p, condition) {
  const v = (p?.variants || []).find(x => x?.price && https(x.url)) || null;
  if (!v) return null;
  const price = Number(v.price.amount) / 100;
  if (!Number.isFinite(price) || price <= 0) return null;
  const list = Number(v.list_price?.amount) / 100;
  const was = Number.isFinite(list) && list > price ? list : null;
  const cond = Array.isArray(v.condition) ? v.condition[0] : condition;
  const pic = https(v.media?.[0]?.url) || https(p.media?.[0]?.url);
  return {
    // Attributed ids carry ?shcgid=…&shclid=… for each search; the plain id identifies the piece.
    id: `shop:${String(v.id || p.id).replace(/^gid:\/\/[^/]+\//, '').replace(/\?.*$/, '').slice(0, 100)}`,
    source: String(v.seller?.name || 'Shopify store').slice(0, 60),
    domain: (v.seller?.domain || host(v.seller?.url || v.url) || '').replace(/^www\./, '').toLowerCase(),
    // The address the shopper lands on (the shop's own website, when it has one).
    site: host(v.url) || host(v.seller?.url),
    title: String(p.title || v.title || '').slice(0, 160),
    price,
    currency: String(v.price.currency || ''),
    was,
    off: was ? Math.round((1 - price / was) * 100) : 0,
    condition: cond === 'secondhand' ? 'Pre-owned' : cond === 'new' ? 'New' : '',
    preloved: cond === 'secondhand',
    image: pic ? pic + (pic.includes('?') ? '&' : '?') + 'width=600' : null,
    // Used exactly as returned, so the purchase stays attributed.
    url: v.url,
    ...(v.placement ? { sponsored: true } : {})
  };
}

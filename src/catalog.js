// The shop's own products, read from the storefront's public products.json
// (only published products appear there). Each product is tagged once by
// Claude; tags are cached in the database until the product changes.
// fixture (a file path, Node only) or loadFixture() give a fixed product list for tests and mock mode.

const strip = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const https = u => (typeof u === 'string' && u.startsWith('https://') ? u : null);

export function toProduct(raw, shopDomain, currency) {
  const variants = raw.variants || [];
  const price = Number(variants[0]?.price);
  const img = https(raw.images?.[0]?.src);
  return {
    id: String(raw.id),
    handle: raw.handle,
    title: String(raw.title || ''),
    vendor: String(raw.vendor || ''),
    type: String(raw.product_type || ''),
    options: (raw.options || []).filter(o => o.name !== 'Title').map(o => `${o.name}: ${(o.values || []).join(', ')}`).join('; '),
    description: strip(raw.body_html),
    price: Number.isFinite(price) ? price : null,
    currency,
    image: img ? img + (img.includes('?') ? '&' : '?') + 'width=600' : null,
    url: `https://${shopDomain}/products/${raw.handle}`,
    updated: String(raw.updated_at || ''),
    available: variants.some(v => v.available)
  };
}

export function createCatalog({ shopDomain, currency, refreshMinutes, fixture, loadFixture, db, describeProducts, fetchImpl = fetch }) {
  let products = [];
  let lastSync = 0;
  let running = null;
  let lastError = '';

  async function fetchRaw() {
    if (loadFixture) return (await loadFixture()).products;
    if (fixture) return JSON.parse(await (await import('node:fs/promises')).readFile(fixture, 'utf8')).products;
    const out = [];
    for (let page = 1; page <= 40; page++) {
      const r = await fetchImpl(`https://${shopDomain}/products.json?limit=250&page=${page}`, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; PPOEESQUE-FindTheLook/1.0)' } });
      if (!r.ok) throw new Error(`products.json returned ${r.status}`);
      if (!/json/.test(r.headers.get('content-type') || '')) throw new Error(`products.json returned ${r.headers.get('content-type') || 'no content type'} instead of JSON`);
      const batch = (await r.json()).products || [];
      out.push(...batch);
      if (batch.length < 250) break;
    }
    return out;
  }

  async function sync() {
    const all = (await fetchRaw()).map(p => toProduct(p, shopDomain, currency));
    const known = new Map(await Promise.all(all.map(async p => [p.id, await db.attrs(p.id)])));
    const stale = all.filter(p => known.get(p.id)?.updated !== p.updated);
    if (stale.length) {
      const tags = await describeProducts(stale);
      for (const p of stale) {
        await db.putAttrs(p.id, p.updated, tags.get(p.id));
        known.set(p.id, { updated: p.updated, data: tags.get(p.id) });
      }
    }
    products = all
      .map(p => ({ ...p, attrs: known.get(p.id)?.data }))
      .filter(p => p.available && p.attrs?.isFashion && p.attrs.category);
    lastSync = Date.now();
    lastError = '';
    console.log(`[catalog] ${products.length} fashion pieces ready (${all.length} products, ${stale.length} newly tagged)`);
    return products;
  }

  function refresh() {
    if (!running) running = sync().catch(err => { lastError = err.message; console.error(`[catalog] sync failed: ${err.message}`); return products; }).finally(() => { running = null; });
    return running;
  }

  return {
    refresh,
    /** Current products; starts a background refresh when the list is old, and waits only if it is empty.
        waitUntil (Cloudflare) keeps a background refresh running after the response is sent. */
    async list(waitUntil) {
      if (Date.now() - lastSync > refreshMinutes * 60_000) {
        const job = refresh();
        if (!products.length) await job;
        else waitUntil?.(job);
      }
      return products;
    },
    size: () => products.length,
    lastError: () => lastError
  };
}

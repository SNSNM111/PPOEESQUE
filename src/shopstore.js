import { toProduct } from './catalog.js';

// PPOEESQUE for shops: the shops in the pilot and their products, kept next to the rest of the
// store (store.js). A shop's product list is read here, inside the store, so that on Cloudflare the
// large products.json is parsed by the Durable Object and not by the Worker, whose time is short.

export const SHOP_SCHEMA = [
  // status: pending (waiting for the owner), approved (live), paused. kind: new or preowned, what
  // the shop mostly sells. listed: whether its pieces may show in PPOEESQUE's own results.
  // monthly: this shop's photo searches a month (0: the default). alt: its myshopify.com address.
  'CREATE TABLE IF NOT EXISTS shops (id TEXT PRIMARY KEY, secret TEXT NOT NULL, name TEXT NOT NULL, domain TEXT NOT NULL UNIQUE, alt TEXT NOT NULL DEFAULT \'\', email TEXT NOT NULL, currency TEXT NOT NULL DEFAULT \'EUR\', kind TEXT NOT NULL DEFAULT \'new\', status TEXT NOT NULL DEFAULT \'pending\', listed INTEGER NOT NULL DEFAULT 1, monthly INTEGER NOT NULL DEFAULT 0, products INTEGER NOT NULL DEFAULT 0, untagged INTEGER NOT NULL DEFAULT 0, synced INTEGER NOT NULL DEFAULT 0, tried INTEGER NOT NULL DEFAULT 0, busy INTEGER NOT NULL DEFAULT 0, error TEXT NOT NULL DEFAULT \'\', created INTEGER NOT NULL)',
  // sig: a fingerprint of the words Claude tags a product by; attrs: its tags, NULL until tagged.
  'CREATE TABLE IF NOT EXISTS shop_products (shop TEXT NOT NULL, id TEXT NOT NULL, sig TEXT NOT NULL, data TEXT NOT NULL, attrs TEXT, PRIMARY KEY (shop, id))'
];

const EDITABLE = ['status', 'listed', 'monthly', 'kind', 'synced'];

// FNV-1a: a short fingerprint, so a product is tagged again only when its words change
// (Shopify updates a product's date on every stock change).
function fingerprint(p) {
  const s = [p.title, p.vendor, p.type, p.options, p.description.slice(0, 700)].join('|');
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16);
}

const slim = r => { const { description, options, updated, handle, type, available, ...p } = JSON.parse(r.data); return { ...p, attrs: JSON.parse(r.attrs) }; };
const forSale = r => { const d = JSON.parse(r.data); const a = JSON.parse(r.attrs); return d.available && a?.isFashion && a.category; };

export function createShopStore(sql, { fetchImpl = fetch } = {}) {
  for (const s of SHOP_SCHEMA) sql.run(s);
  const get = id => sql.get('SELECT * FROM shops WHERE id = ?', id) ?? null;
  function recount(id) {
    const n = sql.get('SELECT COUNT(*) AS n, SUM(CASE WHEN attrs IS NULL THEN 1 ELSE 0 END) AS u FROM shop_products WHERE shop = ?', id);
    sql.run('UPDATE shops SET products = ?, untagged = ? WHERE id = ?', Number(n?.n || 0), Number(n?.u || 0), id);
    return { products: Number(n?.n || 0), untagged: Number(n?.u || 0) };
  }
  return {
    /** Adds a shop that asked to join. False when its web address is already signed up. */
    addShop: s => {
      if (sql.get('SELECT 1 AS x FROM shops WHERE domain = ? OR id = ?', s.domain, s.id)) return false;
      sql.run('INSERT INTO shops (id, secret, name, domain, alt, email, currency, kind, listed, products, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        s.id, s.secret, s.name, s.domain, s.alt || '', s.email, s.currency || 'EUR', s.kind === 'preowned' ? 'preowned' : 'new', s.listed ? 1 : 0, Number(s.products) || 0, Date.now());
      return true;
    },
    shop: get,
    shops: () => sql.all('SELECT * FROM shops ORDER BY created DESC LIMIT 300'),
    shopCount: status => Number(sql.get('SELECT COUNT(*) AS n FROM shops WHERE status = ?', status)?.n || 0),
    setShop: (id, fields) => {
      for (const [k, v] of Object.entries(fields || {})) if (EDITABLE.includes(k)) sql.run(`UPDATE shops SET ${k} = ? WHERE id = ?`, v, id);
    },
    removeShop: id => { sql.run('DELETE FROM shop_products WHERE shop = ?', id); sql.run('DELETE FROM shops WHERE id = ?', id); },
    /** Takes the shop's work lock for ms milliseconds, so two visits don't load or tag at once. */
    lockShop: (id, ms) => {
      const r = get(id);
      if (!r || Date.now() - r.busy < ms) return false;
      sql.run('UPDATE shops SET busy = ? WHERE id = ?', Date.now(), id);
      return true;
    },
    unlockShop: id => { sql.run('UPDATE shops SET busy = 0 WHERE id = ?', id); },

    /** Reads the shop's public product list (Shopify's products.json) and keeps it. Products whose
        words changed, and new ones, wait for tags; products no longer in the shop are dropped. */
    async loadShop(id, cap = 500) {
      const shop = get(id);
      if (!shop) return { error: 'missing' };
      sql.run('UPDATE shops SET tried = ? WHERE id = ?', Date.now(), id);
      try {
        const raw = [];
        for (let page = 1; raw.length < cap && page <= 20; page++) {
          const r = await fetchImpl(`https://${shop.domain}/products.json?limit=250&page=${page}`, { headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; PPOEESQUE-FindTheLook/1.0)' }, signal: AbortSignal.timeout(15000) });
          if (!r.ok) throw new Error(`The shop's product list answered ${r.status}`);
          if (!/json/.test(r.headers.get('content-type') || '')) throw new Error('The shop\'s product list is not readable');
          const batch = (await r.json()).products || [];
          raw.push(...batch);
          if (batch.length < 250) break;
        }
        const list = raw.slice(0, cap).map(p => toProduct(p, shop.domain, shop.currency)).filter(p => p.handle && p.title);
        const known = new Map(sql.all('SELECT id, sig FROM shop_products WHERE shop = ?', id).map(r => [r.id, r.sig]));
        const seen = new Set();
        for (const p of list) {
          if (seen.has(p.id)) continue;
          seen.add(p.id);
          const sig = fingerprint(p), data = JSON.stringify({ ...p, description: p.description.slice(0, 700) });
          if (known.get(p.id) === sig) sql.run('UPDATE shop_products SET data = ? WHERE shop = ? AND id = ?', data, id, p.id);
          else sql.run('INSERT OR REPLACE INTO shop_products (shop, id, sig, data, attrs) VALUES (?, ?, ?, ?, NULL)', id, p.id, sig, data);
        }
        for (const k of known.keys()) if (!seen.has(k)) sql.run('DELETE FROM shop_products WHERE shop = ? AND id = ?', id, k);
        sql.run('UPDATE shops SET synced = ?, error = \'\' WHERE id = ?', Date.now(), id);
        return { ...recount(id), more: raw.length > cap };
      } catch (err) {
        const message = String(err?.message || err).slice(0, 200);
        sql.run('UPDATE shops SET error = ? WHERE id = ?', message, id);
        return { error: message };
      }
    },
    /** Products waiting for tags, with the words Claude tags them by. */
    shopUntagged: (id, limit = 60) => sql.all('SELECT data FROM shop_products WHERE shop = ? AND attrs IS NULL LIMIT ?', id, limit)
      .map(r => { const p = JSON.parse(r.data); return { id: p.id, title: p.title, vendor: p.vendor, type: p.type, options: p.options, description: p.description }; }),
    /** entries: [[product id, tags], ...]. Returns how many products still wait. */
    putShopTags: (id, entries) => {
      for (const [pid, attrs] of entries || []) sql.run('UPDATE shop_products SET attrs = ? WHERE shop = ? AND id = ?', JSON.stringify(attrs ?? { isFashion: false }), id, String(pid));
      return recount(id).untagged;
    },
    /** A shop's tagged fashion pieces that are for sale. */
    shopProducts: id => sql.all('SELECT data, attrs FROM shop_products WHERE shop = ? AND attrs IS NOT NULL', id).filter(forSale).map(slim),
    /** The pieces of every live shop that lets PPOEESQUE show them, each with its shop. */
    listedProducts: (limit = 3000) => sql.all('SELECT p.data, p.attrs, s.id AS shop, s.name AS shop_name, s.domain AS shop_domain, s.kind AS shop_kind FROM shop_products p JOIN shops s ON s.id = p.shop WHERE s.status = \'approved\' AND s.listed = 1 AND p.attrs IS NOT NULL LIMIT ?', limit)
      .filter(forSale).map(r => ({ ...slim(r), shop: { id: r.shop, name: r.shop_name, domain: r.shop_domain, kind: r.shop_kind } }))
  };
}

export const SHOP_METHODS = ['addShop', 'shop', 'shops', 'shopCount', 'setShop', 'removeShop', 'lockShop', 'unlockShop', 'loadShop', 'shopUntagged', 'putShopTags', 'shopProducts', 'listedProducts'];

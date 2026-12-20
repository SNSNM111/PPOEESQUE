// What the app keeps: searches used per customer per month, saved deals, the tags Claude gave
// each shop product, and shoppers' 1 to 5 ratings of their searches. Runs on any SQLite that takes one statement at a time: node:sqlite when the app
// runs on Node, and a Durable Object's built-in SQLite on Cloudflare.
//   sql: { get(query, ...args) -> row or undefined, all(query, ...args) -> rows, run(query, ...args) }
// The shops of the pilot (PPOEESQUE for shops) are in shopstore.js and share this store.
// So do shoppers' requests for pieces and the offers that answer them (reqstore.js), and members'
// own items for sale (liststore.js), and price alerts on saved pieces (alertstore.js).
import { createShopStore, SHOP_METHODS } from './shopstore.js';
import { createRequestStore, REQ_METHODS } from './reqstore.js';
import { createListingStore, LIST_METHODS } from './liststore.js';
import { createAlertStore, ALERT_METHODS } from './alertstore.js';

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS usage (customer TEXT NOT NULL, month TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (customer, month))',
  'CREATE TABLE IF NOT EXISTS saved (customer TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (customer, id))',
  'CREATE TABLE IF NOT EXISTS product_attrs (id TEXT PRIMARY KEY, updated TEXT NOT NULL, data TEXT NOT NULL)',
  // Results kept between visits, such as the homepage example's Google Shopping listings.
  'CREATE TABLE IF NOT EXISTS kept (key TEXT PRIMARY KEY, at INTEGER NOT NULL, data TEXT NOT NULL)',
  // Taste learning (taste.js): one small card of words and weights per shopper, only while their
  // switch is on. Switching it off deletes the row.
  'CREATE TABLE IF NOT EXISTS taste (customer TEXT PRIMARY KEY, updated INTEGER NOT NULL, data TEXT NOT NULL)',
  // One rating per photo search: rating the same search again replaces it.
  'CREATE TABLE IF NOT EXISTS ratings (customer TEXT NOT NULL, search TEXT NOT NULL, stars INTEGER NOT NULL, note TEXT NOT NULL DEFAULT \'\', member INTEGER NOT NULL DEFAULT 0, found INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, PRIMARY KEY (customer, search))',
  // Written reviews for the website: one per customer (writing again replaces it and waits for the
  // owner again). status: pending until the owner approves or hides it; only approved ones are shown.
  'CREATE TABLE IF NOT EXISTS reviews (customer TEXT PRIMARY KEY, name TEXT NOT NULL, stars INTEGER NOT NULL, text TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'pending\', created INTEGER NOT NULL, updated INTEGER NOT NULL)'
];

/** fetchImpl: how the store reads a shop's public product list (default: fetch). */
export function createStore(sql, { fetchImpl } = {}) {
  for (const s of SCHEMA) sql.run(s);
  return {
    ...createShopStore(sql, fetchImpl ? { fetchImpl } : {}),
    ...createRequestStore(sql),
    ...createListingStore(sql),
    ...createAlertStore(sql),
    usage: (customer, month) => sql.get('SELECT count FROM usage WHERE customer = ? AND month = ?', customer, month)?.count ?? 0,
    addUsage: (customer, month) => { sql.run('INSERT INTO usage (customer, month, count) VALUES (?, ?, 1) ON CONFLICT (customer, month) DO UPDATE SET count = count + 1', customer, month); },
    addUsageBy: (customer, month, n) => { sql.run('INSERT INTO usage (customer, month, count) VALUES (?, ?, ?) ON CONFLICT (customer, month) DO UPDATE SET count = count + excluded.count', customer, month, n); },
    saved: customer => sql.all('SELECT data FROM saved WHERE customer = ? ORDER BY created DESC LIMIT 200', customer).map(r => JSON.parse(r.data)),
    savedCount: customer => sql.get('SELECT COUNT(*) AS n FROM saved WHERE customer = ?', customer).n,
    save: (customer, item) => { sql.run('INSERT OR REPLACE INTO saved (customer, id, data, created) VALUES (?, ?, ?, ?)', customer, item.id, JSON.stringify(item), Date.now()); },
    unsave: (customer, id) => { sql.run('DELETE FROM saved WHERE customer = ? AND id = ?', customer, id); },
    attrs: id => { const r = sql.get('SELECT updated, data FROM product_attrs WHERE id = ?', id); return r ? { updated: r.updated, data: JSON.parse(r.data) } : null; },
    putAttrs: (id, updated, data) => { sql.run('INSERT OR REPLACE INTO product_attrs (id, updated, data) VALUES (?, ?, ?)', id, updated, JSON.stringify(data)); },
    /** A kept result and when it was kept (milliseconds), or null. */
    kept: key => { const r = sql.get('SELECT at, data FROM kept WHERE key = ?', key); return r ? { at: Number(r.at), data: JSON.parse(r.data) } : null; },
    keep: (key, data) => { sql.run('INSERT OR REPLACE INTO kept (key, at, data) VALUES (?, ?, ?)', key, Date.now(), JSON.stringify(data)); },
    /** A shopper's taste card, or null when their switch is off. */
    taste: customer => { const r = sql.get('SELECT data FROM taste WHERE customer = ?', String(customer)); return r ? JSON.parse(r.data) : null; },
    putTaste: (customer, data) => { sql.run('INSERT OR REPLACE INTO taste (customer, updated, data) VALUES (?, ?, ?)', String(customer), Date.now(), JSON.stringify(data)); },
    dropTaste: customer => { sql.run('DELETE FROM taste WHERE customer = ?', String(customer)); },
    rate: (customer, search, stars, note, member, found) => {
      sql.run('INSERT INTO ratings (customer, search, stars, note, member, found, created) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (customer, search) DO UPDATE SET stars = excluded.stars, note = CASE WHEN excluded.note <> \'\' THEN excluded.note ELSE ratings.note END, created = excluded.created',
        customer, search, stars, note, member ? 1 : 0, found ? 1 : 0, Date.now());
    },
    /** Count, average and how many of each score, for ratings since a time in milliseconds (0: all). */
    ratingSummary: (since = 0) => {
      const rows = sql.all('SELECT stars, COUNT(*) AS n FROM ratings WHERE created >= ? GROUP BY stars', since);
      const dist = [0, 0, 0, 0, 0];
      for (const r of rows) if (r.stars >= 1 && r.stars <= 5) dist[r.stars - 1] = Number(r.n);
      const count = dist.reduce((a, b) => a + b, 0);
      return { count, avg: count ? dist.reduce((a, n, i) => a + n * (i + 1), 0) / count : 0, dist };
    },
    recentRatings: (limit = 100) => sql.all('SELECT stars, note, member, found, created FROM ratings ORDER BY created DESC LIMIT ?', limit),
    /** A customer's own review, or null. */
    myReview: customer => sql.get('SELECT name, stars, text, status, updated FROM reviews WHERE customer = ?', customer) ?? null,
    putReview: (customer, name, stars, text) => {
      const t = Date.now();
      sql.run('INSERT INTO reviews (customer, name, stars, text, status, created, updated) VALUES (?, ?, ?, ?, \'pending\', ?, ?) ON CONFLICT (customer) DO UPDATE SET name = excluded.name, stars = excluded.stars, text = excluded.text, status = \'pending\', updated = excluded.updated',
        customer, name, stars, text, t, t);
    },
    /** Reviews with a status ('approved', 'pending', 'hidden'), newest first. */
    reviews: (status, limit = 50) => sql.all('SELECT customer, name, stars, text, status, updated FROM reviews WHERE status = ? ORDER BY updated DESC LIMIT ?', status, limit),
    reviewSummary: () => {
      const r = sql.get('SELECT COUNT(*) AS n, AVG(stars) AS a FROM reviews WHERE status = \'approved\'');
      return { count: Number(r?.n || 0), avg: Number(r?.a || 0) };
    },
    setReview: (customer, status) => { sql.run('UPDATE reviews SET status = ? WHERE customer = ?', status, customer); }
  };
}

/** The store's method names, for calling it from outside a Durable Object. */
export const STORE_METHODS = ['usage', 'addUsage', 'addUsageBy', 'saved', 'savedCount', 'save', 'unsave', 'attrs', 'putAttrs', 'kept', 'keep', 'taste', 'putTaste', 'dropTaste', 'rate', 'ratingSummary', 'recentRatings', 'myReview', 'putReview', 'reviews', 'reviewSummary', 'setReview', ...SHOP_METHODS, ...REQ_METHODS, ...LIST_METHODS, ...ALERT_METHODS];

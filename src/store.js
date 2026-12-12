// What the app keeps: searches used per customer per month, saved deals, and the tags Claude gave
// each shop product. Runs on any SQLite that takes one statement at a time: node:sqlite when the app
// runs on Node, and a Durable Object's built-in SQLite on Cloudflare.
//   sql: { get(query, ...args) -> row or undefined, all(query, ...args) -> rows, run(query, ...args) }

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS usage (customer TEXT NOT NULL, month TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (customer, month))',
  'CREATE TABLE IF NOT EXISTS saved (customer TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (customer, id))',
  'CREATE TABLE IF NOT EXISTS product_attrs (id TEXT PRIMARY KEY, updated TEXT NOT NULL, data TEXT NOT NULL)'
];

export function createStore(sql) {
  for (const s of SCHEMA) sql.run(s);
  return {
    usage: (customer, month) => sql.get('SELECT count FROM usage WHERE customer = ? AND month = ?', customer, month)?.count ?? 0,
    addUsage: (customer, month) => { sql.run('INSERT INTO usage (customer, month, count) VALUES (?, ?, 1) ON CONFLICT (customer, month) DO UPDATE SET count = count + 1', customer, month); },
    addUsageBy: (customer, month, n) => { sql.run('INSERT INTO usage (customer, month, count) VALUES (?, ?, ?) ON CONFLICT (customer, month) DO UPDATE SET count = count + excluded.count', customer, month, n); },
    saved: customer => sql.all('SELECT data FROM saved WHERE customer = ? ORDER BY created DESC LIMIT 200', customer).map(r => JSON.parse(r.data)),
    savedCount: customer => sql.get('SELECT COUNT(*) AS n FROM saved WHERE customer = ?', customer).n,
    save: (customer, item) => { sql.run('INSERT OR REPLACE INTO saved (customer, id, data, created) VALUES (?, ?, ?, ?)', customer, item.id, JSON.stringify(item), Date.now()); },
    unsave: (customer, id) => { sql.run('DELETE FROM saved WHERE customer = ? AND id = ?', customer, id); },
    attrs: id => { const r = sql.get('SELECT updated, data FROM product_attrs WHERE id = ?', id); return r ? { updated: r.updated, data: JSON.parse(r.data) } : null; },
    putAttrs: (id, updated, data) => { sql.run('INSERT OR REPLACE INTO product_attrs (id, updated, data) VALUES (?, ?, ?)', id, updated, JSON.stringify(data)); }
  };
}

/** The store's method names, for calling it from outside a Durable Object. */
export const STORE_METHODS = ['usage', 'addUsage', 'addUsageBy', 'saved', 'savedCount', 'save', 'unsave', 'attrs', 'putAttrs'];

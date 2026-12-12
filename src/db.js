import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

// A small SQLite file: searches used per customer per month, saved deals,
// and the attributes Claude worked out for each shop product.
export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS usage (customer TEXT NOT NULL, month TEXT NOT NULL, count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (customer, month));
    CREATE TABLE IF NOT EXISTS saved (customer TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (customer, id));
    CREATE TABLE IF NOT EXISTS product_attrs (id TEXT PRIMARY KEY, updated TEXT NOT NULL, data TEXT NOT NULL);
  `);
  const q = {
    usage: db.prepare('SELECT count FROM usage WHERE customer = ? AND month = ?'),
    addUsage: db.prepare('INSERT INTO usage (customer, month, count) VALUES (?, ?, 1) ON CONFLICT (customer, month) DO UPDATE SET count = count + 1'),
    saved: db.prepare('SELECT data FROM saved WHERE customer = ? ORDER BY created DESC LIMIT 200'),
    savedCount: db.prepare('SELECT COUNT(*) AS n FROM saved WHERE customer = ?'),
    save: db.prepare('INSERT OR REPLACE INTO saved (customer, id, data, created) VALUES (?, ?, ?, ?)'),
    unsave: db.prepare('DELETE FROM saved WHERE customer = ? AND id = ?'),
    attrs: db.prepare('SELECT updated, data FROM product_attrs WHERE id = ?'),
    putAttrs: db.prepare('INSERT OR REPLACE INTO product_attrs (id, updated, data) VALUES (?, ?, ?)')
  };
  return {
    usage: (customer, month) => q.usage.get(customer, month)?.count ?? 0,
    addUsage: (customer, month) => { q.addUsage.run(customer, month); },
    saved: customer => q.saved.all(customer).map(r => JSON.parse(r.data)),
    savedCount: customer => q.savedCount.get(customer).n,
    save: (customer, item) => { q.save.run(customer, item.id, JSON.stringify(item), Date.now()); },
    unsave: (customer, id) => { q.unsave.run(customer, id); },
    attrs: id => { const r = q.attrs.get(id); return r ? { updated: r.updated, data: JSON.parse(r.data) } : null; },
    putAttrs: (id, updated, data) => { q.putAttrs.run(id, updated, JSON.stringify(data)); },
    close: () => db.close()
  };
}

import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { createStore } from './store.js';

// The store in a SQLite file, for running the app on Node.
export function openDb(file, options = {}) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  const prepared = new Map();
  const prep = q => { let s = prepared.get(q); if (!s) prepared.set(q, (s = db.prepare(q))); return s; };
  const store = createStore({
    get: (q, ...a) => prep(q).get(...a),
    all: (q, ...a) => prep(q).all(...a),
    run: (q, ...a) => { prep(q).run(...a); }
  }, options);
  return { ...store, close: () => db.close() };
}

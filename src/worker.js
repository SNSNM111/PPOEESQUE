import { DurableObject } from 'cloudflare:workers';
import { loadConfig, missingSettings } from './config.js';
import { createStore, STORE_METHODS } from './store.js';
import { createServices } from './setup.js';
import { createHandler } from './app.js';

// Runs the app on Cloudflare Workers (free plan). The widget's files in public/ are served by
// Cloudflare's static assets; everything else comes here. Data lives in one Durable Object with
// Cloudflare's built-in SQLite, which needs no database to set up.

export class Store extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    const sql = ctx.storage.sql;
    this.store = createStore({
      get: (q, ...a) => sql.exec(q, ...a).toArray()[0],
      all: (q, ...a) => sql.exec(q, ...a).toArray(),
      run: (q, ...a) => { sql.exec(q, ...a); }
    });
  }
  call(method, args) {
    if (!STORE_METHODS.includes(method)) throw new Error(`Unknown store method ${method}`);
    return this.store[method](...args);
  }
}

let app = null;

function build(env) {
  const config = loadConfig(env);
  const missing = missingSettings(config);
  if (missing.length) console.warn(`[setup] Missing settings: ${missing.join(', ')}. Add them under the Worker's Settings, Variables and Secrets.`);
  // A Durable Object stub belongs to the request that made it, so each call gets a fresh one.
  const id = env.STORE.idFromName('main');
  const db = Object.fromEntries(STORE_METHODS.map(m => [m, (...args) => env.STORE.get(id).call(m, args)]));
  const loadFixture = () => import('../test/fixtures/products.json').then(m => m.default);
  const services = createServices({ config, db, loadFixture });
  return createHandler({ config, db, ...services });
}

export default {
  fetch(request, env, ctx) {
    app ??= build(env);
    return app.fetch(request, ctx);
  },
  // Every hour (wrangler.jsonc, triggers): a few saved pieces are checked for a lower price.
  scheduled(event, env, ctx) {
    app ??= build(env);
    ctx.waitUntil(app.scheduled());
  }
};

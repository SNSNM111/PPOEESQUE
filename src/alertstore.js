// Price alerts (alerts.js): every piece a shopper saves is watched while their alerts are on, and
// what we find goes in their alerts list. Shares the store with store.js.
//   price_watch: one row per saved piece. price is the price when saved; now is the same listing's
//     price at the last check (when we can check it); low is the lowest price we told them about.
//     state: '' while for sale, 'sold' when the shop shows it sold out, 'gone' when it was removed.
//   price_alerts: what we told the shopper, newest first; seen once they open their list.
//   alert_prefs: only for shoppers who switched alerts off (or on again).
//   alert_email: only for shoppers who asked for emails too: their shop account's address (checked
//     with a signature from the theme), whether emails are on, the newest alert already emailed
//     (upto) and when the last email went. mail_log counts emails per day, for the daily cap.

const SCHEMA = [
  'CREATE TABLE IF NOT EXISTS price_watch (customer TEXT NOT NULL, id TEXT NOT NULL, data TEXT NOT NULL, price REAL NOT NULL, currency TEXT NOT NULL, now REAL, low REAL, state TEXT NOT NULL DEFAULT \'\', checked INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, PRIMARY KEY (customer, id))',
  'CREATE INDEX IF NOT EXISTS price_watch_checked ON price_watch (checked)',
  'CREATE INDEX IF NOT EXISTS price_watch_id ON price_watch (id)',
  'CREATE TABLE IF NOT EXISTS price_alerts (n INTEGER PRIMARY KEY AUTOINCREMENT, customer TEXT NOT NULL, watch TEXT NOT NULL, kind TEXT NOT NULL, price REAL NOT NULL, url TEXT NOT NULL, data TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS price_alerts_customer ON price_alerts (customer, n)',
  'CREATE TABLE IF NOT EXISTS alert_prefs (customer TEXT PRIMARY KEY, off INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS alert_email (customer TEXT PRIMARY KEY, email TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 0, upto INTEGER NOT NULL DEFAULT 0, sent INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL)',
  'CREATE TABLE IF NOT EXISTS mail_log (day TEXT PRIMARY KEY, n INTEGER NOT NULL DEFAULT 0)'
];

const KEEP_ALERTS = 60; // per shopper; older ones are deleted
const line = (v, n) => String(v || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

/** What a watch keeps about a saved piece (a deal from cleanDeal). */
export function watchData(deal, country) {
  return { title: line(deal.title, 160), designer: line(deal.designer, 40), url: deal.url, image: deal.image || null,
    source: line(deal.source, 60), country: /^[A-Z]{2}$/.test(country || '') ? country : 'NL' };
}

export function createAlertStore(sql) {
  for (const s of SCHEMA) sql.run(s);
  const shape = r => ({ customer: r.customer, id: r.id, ...JSON.parse(r.data), price: Number(r.price), currency: r.currency,
    now: r.now == null ? null : Number(r.now), low: r.low == null ? null : Number(r.low), state: r.state, checked: Number(r.checked) });
  const on = 'NOT EXISTS (SELECT 1 FROM alert_prefs p WHERE p.customer = w.customer AND p.off = 1)';

  return {
    /** Starts (or starts again) watching a saved piece. data: title, designer, url, image, source, country. */
    watch: (customer, id, data, price, currency, at) => {
      sql.run(`INSERT INTO price_watch (customer, id, data, price, currency, created) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT (customer, id) DO UPDATE SET data = excluded.data, price = excluded.price, currency = excluded.currency, now = NULL, low = NULL, state = '', checked = 0, created = excluded.created`,
      customer, id, JSON.stringify(data), price, currency, at);
    },
    unwatch: (customer, id) => {
      sql.run('DELETE FROM price_watch WHERE customer = ? AND id = ?', customer, id);
      sql.run('DELETE FROM price_alerts WHERE customer = ? AND watch = ?', customer, id);
    },
    /** Saved pieces from before alerts existed start being watched (in one call, for the Worker's limits). */
    watchSaved: (at, limit = 200) => {
      const rows = sql.all(`SELECT s.customer, s.id, s.data FROM saved s LEFT JOIN price_watch w ON w.customer = s.customer AND w.id = s.id
        WHERE w.id IS NULL ORDER BY s.created DESC LIMIT ?`, limit);
      for (const r of rows) {
        const d = JSON.parse(r.data), price = Number(d.price);
        if (!Number.isFinite(price)) continue;
        sql.run('INSERT OR IGNORE INTO price_watch (customer, id, data, price, currency, created) VALUES (?, ?, ?, ?, ?, ?)', r.customer, r.id, JSON.stringify(watchData(d)), price, d.currency || 'EUR', at);
      }
      return rows.length;
    },
    /**
     * Takes up to `limit` watched pieces last checked before `before` (shoppers with alerts on), oldest
     * check first, and marks them checked at `at`, so two runs at once don't check the same piece.
     */
    claimDue: (before, at, limit = 12) => {
      const rows = sql.all(`SELECT * FROM price_watch w WHERE w.checked < ? AND w.state != 'gone' AND ${on} ORDER BY w.checked LIMIT ?`, before, limit);
      for (const r of rows) sql.run('UPDATE price_watch SET checked = ? WHERE customer = ? AND id = ?', at, r.customer, r.id);
      return rows.map(shape);
    },
    /** Everyone watching one piece (a pre-loved piece on PPOEESQUE whose price changed), alerts on. */
    watchersOf: id => sql.all(`SELECT * FROM price_watch w WHERE w.id = ? AND ${on}`, id).map(shape),
    /** Watched pieces of shoppers with alerts on, for matching a pre-loved piece that just went live. */
    watchesAll: (limit = 5000) => sql.all(`SELECT * FROM price_watch w WHERE w.state != 'gone' AND ${on} ORDER BY w.created DESC LIMIT ?`, limit).map(shape),
    /**
     * What a check found, for many pieces at once: { customer, id, now?, state?, low?, alert? }.
     * alert: { kind, price, url, data }. The same listing at the same price is only told once.
     */
    recordChecks: (results, at) => {
      let told = 0;
      for (const r of results) {
        const sets = [], args = [];
        if (r.now !== undefined) { sets.push('now = ?'); args.push(r.now); }
        if (r.state !== undefined) { sets.push('state = ?'); args.push(r.state); }
        if (r.low !== undefined) { sets.push('low = ?'); args.push(r.low); }
        if (sets.length) sql.run(`UPDATE price_watch SET ${sets.join(', ')} WHERE customer = ? AND id = ?`, ...args, r.customer, r.id);
        const a = r.alert;
        if (!a) continue;
        if (sql.get('SELECT n FROM price_alerts WHERE customer = ? AND watch = ? AND url = ? AND price <= ?', r.customer, r.id, a.url, a.price)) continue;
        sql.run('INSERT INTO price_alerts (customer, watch, kind, price, url, data, created) VALUES (?, ?, ?, ?, ?, ?, ?)', r.customer, r.id, a.kind, a.price, a.url, JSON.stringify(a.data), at);
        sql.run('DELETE FROM price_alerts WHERE customer = ? AND n NOT IN (SELECT n FROM price_alerts WHERE customer = ? ORDER BY n DESC LIMIT ?)', r.customer, r.customer, KEEP_ALERTS);
        told++;
      }
      return told;
    },
    /** The latest price, low and state of each of a shopper's watched pieces, by id. */
    watchStates: customer => Object.fromEntries(sql.all('SELECT id, price, now, low, state FROM price_watch WHERE customer = ?', customer)
      .map(r => [r.id, { price: Number(r.price), now: r.now == null ? null : Number(r.now), low: r.low == null ? null : Number(r.low), state: r.state }])),
    watchCount: customer => Number(sql.get('SELECT COUNT(*) AS n FROM price_watch WHERE customer = ?', customer).n),
    alertsFor: (customer, limit = KEEP_ALERTS) => sql.all('SELECT n, watch, kind, price, url, data, created, seen FROM price_alerts WHERE customer = ? ORDER BY n DESC LIMIT ?', customer, limit)
      .map(r => ({ n: Number(r.n), watch: r.watch, kind: r.kind, price: Number(r.price), url: r.url, ...JSON.parse(r.data), at: Number(r.created), seen: !!r.seen })),
    freshAlerts: customer => Number(sql.get('SELECT COUNT(*) AS n FROM price_alerts WHERE customer = ? AND seen = 0', customer).n),
    seeAlerts: customer => { sql.run('UPDATE price_alerts SET seen = 1 WHERE customer = ? AND seen = 0', customer); },
    dropAlert: (customer, n) => { sql.run('DELETE FROM price_alerts WHERE customer = ? AND n = ?', customer, n); },
    alertsOff: customer => !!sql.get('SELECT off FROM alert_prefs WHERE customer = ?', customer)?.off,
    setAlertsOff: (customer, off, at) => {
      sql.run('INSERT INTO alert_prefs (customer, off, updated) VALUES (?, ?, ?) ON CONFLICT (customer) DO UPDATE SET off = excluded.off, updated = excluded.updated', customer, off ? 1 : 0, at);
    },
    /** Email alerts: { email, on, upto, sent } or null if the shopper never asked for emails. */
    emailPrefs: customer => {
      const r = sql.get('SELECT email, enabled, upto, sent FROM alert_email WHERE customer = ?', customer);
      return r ? { email: r.email, on: !!r.enabled, upto: Number(r.upto), sent: Number(r.sent) } : null;
    },
    /** Turns emails on or off; a new address replaces the old one. */
    setEmailPrefs: (customer, email, on, at) => {
      if (email) {
        sql.run(`INSERT INTO alert_email (customer, email, enabled, updated) VALUES (?, ?, ?, ?)
          ON CONFLICT (customer) DO UPDATE SET email = excluded.email, enabled = excluded.enabled, updated = excluded.updated`, customer, email, on ? 1 : 0, at);
      } else {
        sql.run('UPDATE alert_email SET enabled = ?, updated = ? WHERE customer = ?', on ? 1 : 0, at, customer);
      }
    },
    /**
     * Shoppers to email now: emails and alerts on, nothing emailed since `before`, and at least one alert
     * they haven't seen on the site or in the app that wasn't emailed yet. Least recently emailed first.
     */
    mailDue: (before, limit = 4) => sql.all(`SELECT e.customer, e.email, e.upto FROM alert_email e
        WHERE e.enabled = 1 AND e.sent < ?
          AND NOT EXISTS (SELECT 1 FROM alert_prefs p WHERE p.customer = e.customer AND p.off = 1)
          AND EXISTS (SELECT 1 FROM price_alerts a WHERE a.customer = e.customer AND a.n > e.upto AND a.seen = 0)
        ORDER BY e.sent LIMIT ?`, before, limit)
      .map(r => ({ customer: r.customer, email: r.email, upto: Number(r.upto) })),
    /** The alerts for one email: not seen and not emailed yet, newest first. */
    alertsToMail: (customer, upto, limit = 6) => sql.all('SELECT n, watch, kind, price, url, data, created FROM price_alerts WHERE customer = ? AND n > ? AND seen = 0 ORDER BY n DESC LIMIT ?', customer, upto, limit)
      .map(r => ({ n: Number(r.n), watch: r.watch, kind: r.kind, price: Number(r.price), url: r.url, ...JSON.parse(r.data), at: Number(r.created) })),
    /** After an email went: remembers the newest alert in it and when it went, and counts it for the day. */
    markMailed: (customer, upto, at, day) => {
      sql.run('UPDATE alert_email SET upto = MAX(upto, ?), sent = ? WHERE customer = ?', upto, at, customer);
      sql.run('INSERT INTO mail_log (day, n) VALUES (?, 1) ON CONFLICT (day) DO UPDATE SET n = n + 1', day);
    },
    mailCount: day => Number(sql.get('SELECT n FROM mail_log WHERE day = ?', day)?.n || 0),
    /** For the owner's check: how many pieces are watched and alerts sent. */
    alertTotals: () => ({
      watched: Number(sql.get('SELECT COUNT(*) AS n FROM price_watch').n),
      shoppers: Number(sql.get('SELECT COUNT(DISTINCT customer) AS n FROM price_watch').n),
      alerts: Number(sql.get('SELECT COUNT(*) AS n FROM price_alerts').n),
      emailShoppers: Number(sql.get('SELECT COUNT(*) AS n FROM alert_email WHERE enabled = 1').n)
    })
  };
}

export const ALERT_METHODS = ['watch', 'unwatch', 'watchSaved', 'claimDue', 'watchersOf', 'watchesAll', 'recordChecks', 'watchStates', 'watchCount',
  'alertsFor', 'freshAlerts', 'seeAlerts', 'dropAlert', 'alertsOff', 'setAlertsOff', 'alertTotals',
  'emailPrefs', 'setEmailPrefs', 'mailDue', 'alertsToMail', 'markMailed', 'mailCount'];

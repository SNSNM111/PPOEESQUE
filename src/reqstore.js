// "Ask our shops": a shopper's requests for pieces the finder couldn't find, and the offers that
// shops in the pilot (and PPOEESQUE itself) answer them with. Kept next to the rest of the store
// (store.js). Nobody's money passes through here: an offer is a link to the shop's own listing.

export const REQ_SCHEMA = [
  // status: open or closed. data: what is asked (the piece, the shopper's note, budget, country).
  // photo: a small JPEG of the piece as base64, only when the shopper chose to add it, and removed
  // when the request closes. pk: the hard-to-guess part of that photo's address.
  'CREATE TABLE IF NOT EXISTS requests (id TEXT PRIMARY KEY, customer TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'open\', created INTEGER NOT NULL, closed INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, pk TEXT NOT NULL DEFAULT \'\', photo TEXT NOT NULL DEFAULT \'\')',
  'CREATE INDEX IF NOT EXISTS requests_customer ON requests (customer, created)',
  // shop: a pilot shop's id, or 'ppoeesque' for a piece PPOEESQUE found itself. seen: whether the
  // shopper has looked at it yet.
  'CREATE TABLE IF NOT EXISTS offers (id TEXT PRIMARY KEY, request TEXT NOT NULL, shop TEXT NOT NULL, created INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL)',
  'CREATE INDEX IF NOT EXISTS offers_request ON offers (request, created)'
];

const COLS = 'id, customer, status, created, closed, data, pk, (photo <> \'\') AS has_photo';

export function createRequestStore(sql) {
  for (const s of REQ_SCHEMA) sql.run(s);
  const offersOf = id => sql.all('SELECT id, shop, created, seen, data FROM offers WHERE request = ? ORDER BY created', id)
    .map(o => ({ id: o.id, shop: o.shop, created: Number(o.created), seen: !!o.seen, ...JSON.parse(o.data) }));
  const shape = r => ({ id: r.id, customer: r.customer, status: r.status, created: Number(r.created), closed: Number(r.closed), pk: r.has_photo ? r.pk : '', ...JSON.parse(r.data), offers: offersOf(r.id) });
  const dropPhoto = 'status = \'closed\', closed = ?, photo = \'\'';
  return {
    addRequest: r => { sql.run('INSERT INTO requests (id, customer, created, data, pk, photo) VALUES (?, ?, ?, ?, ?, ?)', r.id, r.customer, Date.now(), JSON.stringify(r.data), r.pk || '', r.photo || ''); },
    /** One request with its offers, or null. */
    request: id => { const r = sql.get(`SELECT ${COLS} FROM requests WHERE id = ?`, id); return r ? shape(r) : null; },
    /** The piece's picture as base64 when the key matches and the request is still open, or ''. */
    requestPhoto: (id, pk) => sql.get('SELECT photo FROM requests WHERE id = ? AND pk = ? AND pk <> \'\' AND status = \'open\'', id, pk)?.photo || '',
    /** A shopper's own requests, newest first. */
    requestsOf: (customer, limit = 30) => sql.all(`SELECT ${COLS} FROM requests WHERE customer = ? ORDER BY created DESC LIMIT ?`, customer, limit).map(shape),
    /** Open requests, newest first: what shops see. */
    openRequests: (limit = 60) => sql.all(`SELECT ${COLS} FROM requests WHERE status = 'open' ORDER BY created DESC LIMIT ?`, limit).map(shape),
    /** Every request, open first: what the owner sees. */
    allRequests: (limit = 100) => sql.all(`SELECT ${COLS} FROM requests ORDER BY (status = 'open') DESC, created DESC LIMIT ?`, limit).map(shape),
    /** How many requests a shopper has made, how many are open, and how many offers they haven't looked at yet. */
    requestNews: customer => ({
      all: Number(sql.get('SELECT COUNT(*) AS n FROM requests WHERE customer = ?', customer)?.n || 0),
      open: Number(sql.get('SELECT COUNT(*) AS n FROM requests WHERE customer = ? AND status = \'open\'', customer)?.n || 0),
      fresh: Number(sql.get('SELECT COUNT(*) AS n FROM offers WHERE seen = 0 AND request IN (SELECT id FROM requests WHERE customer = ?)', customer)?.n || 0)
    }),
    /** Closes a request and forgets its picture. With a customer: only when it is theirs. */
    closeRequest: (id, customer) => {
      const r = sql.get('SELECT customer, status FROM requests WHERE id = ?', id);
      if (!r || (customer != null && r.customer !== customer)) return false;
      if (r.status === 'open') sql.run(`UPDATE requests SET ${dropPhoto} WHERE id = ?`, Date.now(), id);
      return true;
    },
    removeRequest: id => { sql.run('DELETE FROM offers WHERE request = ?', id); sql.run('DELETE FROM requests WHERE id = ?', id); },
    /** Closes open requests made before a time (milliseconds), and forgets their pictures. */
    expireRequests: before => { sql.run(`UPDATE requests SET ${dropPhoto} WHERE status = 'open' AND created < ?`, Date.now(), before); },
    addOffer: o => { sql.run('INSERT INTO offers (id, request, shop, created, data) VALUES (?, ?, ?, ?, ?)', o.id, o.request, o.shop, Date.now(), JSON.stringify(o.data)); },
    /** Takes an offer back. With a shop: only when it is that shop's. */
    removeOffer: (id, shop) => {
      const o = sql.get('SELECT shop FROM offers WHERE id = ?', id);
      if (!o || (shop != null && o.shop !== shop)) return false;
      sql.run('DELETE FROM offers WHERE id = ?', id);
      return true;
    },
    /** Takes back every offer a shop made: for a shop that leaves the pilot. */
    removeOffersOf: shop => { sql.run('DELETE FROM offers WHERE shop = ?', shop); },
    /** Marks every offer on a shopper's requests as looked at. */
    seeOffers: customer => { sql.run('UPDATE offers SET seen = 1 WHERE seen = 0 AND request IN (SELECT id FROM requests WHERE customer = ?)', customer); }
  };
}

export const REQ_METHODS = ['addRequest', 'request', 'requestPhoto', 'requestsOf', 'openRequests', 'allRequests', 'requestNews', 'closeRequest', 'removeRequest', 'expireRequests', 'addOffer', 'removeOffer', 'removeOffersOf', 'seeOffers'];

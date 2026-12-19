// Members' own items for sale (listings.js): what they upload, its photos, and who wants it.
// Kept next to the rest of the store (store.js). No money passes through here: until buying opens,
// a shopper can only say they want an item.

export const LIST_SCHEMA = [
  // status: pending (waits for the owner), live (shown), hidden (the owner hid it), sold (the seller
  // marked it sold; shown as sold for a while). data: what the seller filled in (designer, item,
  // type, colour, size, condition, price, country, note, the name shown). pk: the hard-to-guess part
  // of the photos' addresses while the item isn't live. wants: how many shoppers want it.
  'CREATE TABLE IF NOT EXISTS listings (id TEXT PRIMARY KEY, customer TEXT NOT NULL, status TEXT NOT NULL DEFAULT \'pending\', created INTEGER NOT NULL, updated INTEGER NOT NULL, data TEXT NOT NULL, photos INTEGER NOT NULL DEFAULT 0, pk TEXT NOT NULL, wants INTEGER NOT NULL DEFAULT 0)',
  'CREATE INDEX IF NOT EXISTS listings_customer ON listings (customer, created)',
  'CREATE INDEX IF NOT EXISTS listings_status ON listings (status, updated)',
  // One row per photo, as base64 JPEG: n is its place, 0 first.
  'CREATE TABLE IF NOT EXISTS listing_photos (listing TEXT NOT NULL, n INTEGER NOT NULL, data TEXT NOT NULL, PRIMARY KEY (listing, n))',
  'CREATE TABLE IF NOT EXISTS wants (listing TEXT NOT NULL, customer TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (listing, customer))',
  'CREATE INDEX IF NOT EXISTS wants_customer ON wants (customer, created)'
];

const COLS = 'id, customer, status, created, updated, data, photos, pk, wants';
const shape = r => ({ id: r.id, customer: r.customer, status: r.status, created: Number(r.created), updated: Number(r.updated), photos: Number(r.photos), pk: r.pk, wants: Number(r.wants), ...JSON.parse(r.data) });

export function createListingStore(sql) {
  for (const s of LIST_SCHEMA) sql.run(s);
  const count = (q, ...a) => Number(sql.get(q, ...a)?.n || 0);
  return {
    /** Adds an item and its photos (base64 JPEGs, in order). */
    addListing: (l, photos) => {
      const t = Date.now();
      sql.run('INSERT INTO listings (id, customer, status, created, updated, data, photos, pk) VALUES (?, ?, \'pending\', ?, ?, ?, ?, ?)', l.id, l.customer, t, t, JSON.stringify(l.data), photos.length, l.pk);
      photos.forEach((p, n) => sql.run('INSERT INTO listing_photos (listing, n, data) VALUES (?, ?, ?)', l.id, n, p));
    },
    /** One item, or null. */
    listing: id => { const r = sql.get(`SELECT ${COLS} FROM listings WHERE id = ?`, id); return r ? shape(r) : null; },
    /** A seller's own items, newest first. */
    listingsOf: (customer, limit = 60) => sql.all(`SELECT ${COLS} FROM listings WHERE customer = ? ORDER BY created DESC LIMIT ?`, customer, limit).map(shape),
    /** Items with a status, newest change first. */
    listingsByStatus: (status, limit = 100, offset = 0) => sql.all(`SELECT ${COLS} FROM listings WHERE status = ? ORDER BY updated DESC LIMIT ? OFFSET ?`, status, limit, offset).map(shape),
    listingCount: status => count('SELECT COUNT(*) AS n FROM listings WHERE status = ?', status),
    /** How many items a seller has waiting or live. */
    openListingCount: customer => count('SELECT COUNT(*) AS n FROM listings WHERE customer = ? AND status IN (\'pending\', \'live\')', customer),
    /** How many items a seller added since a time (milliseconds). */
    listingsSince: (customer, since) => count('SELECT COUNT(*) AS n FROM listings WHERE customer = ? AND created >= ?', customer, since),
    setListingStatus: (id, status) => { sql.run('UPDATE listings SET status = ?, updated = ? WHERE id = ?', status, Date.now(), id); },
    /** Changes what the seller filled in (such as the price), keeping the rest. */
    setListingData: (id, data) => { sql.run('UPDATE listings SET data = ? WHERE id = ?', JSON.stringify(data), id); },
    removeListing: id => {
      sql.run('DELETE FROM listing_photos WHERE listing = ?', id);
      sql.run('DELETE FROM wants WHERE listing = ?', id);
      sql.run('DELETE FROM listings WHERE id = ?', id);
    },
    /** One photo as base64, or ''. */
    listingPhoto: (id, n) => sql.get('SELECT data FROM listing_photos WHERE listing = ? AND n = ?', id, n)?.data || '',
    /** A shopper wants an item (on) or not any more. Returns the item's new count. */
    want: (id, customer, on) => {
      if (on) sql.run('INSERT OR IGNORE INTO wants (listing, customer, created) VALUES (?, ?, ?)', id, customer, Date.now());
      else sql.run('DELETE FROM wants WHERE listing = ? AND customer = ?', id, customer);
      const n = count('SELECT COUNT(*) AS n FROM wants WHERE listing = ?', id);
      sql.run('UPDATE listings SET wants = ? WHERE id = ?', n, id);
      return n;
    },
    /** The ids of the items a shopper wants, newest first. */
    wantedBy: (customer, limit = 100) => sql.all('SELECT listing FROM wants WHERE customer = ? ORDER BY created DESC LIMIT ?', customer, limit).map(r => r.listing),
    /** Live items, newest first, for matching against a photo search. */
    liveListings: (limit = 2000) => sql.all(`SELECT ${COLS} FROM listings WHERE status = 'live' ORDER BY updated DESC LIMIT ?`, limit).map(shape),
    /** Sold items marked sold before a time (milliseconds) stop being shown: their photos go. */
    retireSold: before => {
      for (const r of sql.all('SELECT id FROM listings WHERE status = \'sold\' AND updated < ?', before)) {
        sql.run('DELETE FROM listing_photos WHERE listing = ?', r.id);
        sql.run('UPDATE listings SET status = \'gone\', photos = 0 WHERE id = ?', r.id);
      }
    }
  };
}

export const LIST_METHODS = ['addListing', 'listing', 'listingsOf', 'listingsByStatus', 'listingCount', 'openListingCount', 'listingsSince', 'setListingStatus', 'setListingData',
  'removeListing', 'listingPhoto', 'want', 'wantedBy', 'liveListings', 'retireSold'];

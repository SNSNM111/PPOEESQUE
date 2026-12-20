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
  'CREATE INDEX IF NOT EXISTS wants_customer ON wants (customer, created)',
  // Seller profiles: made before a member's first piece. handle: the public name shoppers see, one
  // per seller (lowercase). data: city, country and a short line about them. Never the email.
  'CREATE TABLE IF NOT EXISTS sellers (customer TEXT PRIMARY KEY, handle TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, updated INTEGER NOT NULL, data TEXT NOT NULL)',
  // A seller's profile photo (base64 JPEG, small and square). Public; the owner can remove it.
  'CREATE TABLE IF NOT EXISTS seller_photos (customer TEXT PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)',
  // Who follows which seller (both are customer ids).
  'CREATE TABLE IF NOT EXISTS follows (follower TEXT NOT NULL, seller TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (follower, seller))',
  'CREATE INDEX IF NOT EXISTS follows_seller ON follows (seller)',
  // When a member last used their items, favourites or profile: shown as "Active today" and so on.
  'CREATE TABLE IF NOT EXISTS seller_seen (customer TEXT PRIMARY KEY, at INTEGER NOT NULL)'
];

const COLS = 'id, customer, status, created, updated, data, photos, pk, wants';
const seller = r => (r ? { customer: r.customer, handle: r.handle, created: Number(r.created), updated: Number(r.updated), ...JSON.parse(r.data) } : null);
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
    /** A member's seller profile, or null. */
    seller: customer => seller(sql.get('SELECT customer, handle, created, updated, data FROM sellers WHERE customer = ?', String(customer))),
    /** The seller with a handle, or null. */
    sellerByHandle: handle => seller(sql.get('SELECT customer, handle, created, updated, data FROM sellers WHERE handle = ?', String(handle))),
    /** The profiles of several sellers at once (for a page of items). */
    sellersOf: customers => {
      const ids = [...new Set(customers.map(String))].slice(0, 200);
      return ids.length ? sql.all(`SELECT customer, handle, created, updated, data FROM sellers WHERE customer IN (${ids.map(() => '?').join(', ')})`, ...ids).map(seller) : [];
    },
    /** Makes or changes a seller's profile. The handle must not belong to another seller (checked first). */
    putSeller: (customer, handle, data) => {
      const t = Date.now();
      sql.run('INSERT INTO sellers (customer, handle, created, updated, data) VALUES (?, ?, ?, ?, ?) ON CONFLICT (customer) DO UPDATE SET handle = excluded.handle, updated = excluded.updated, data = excluded.data',
        String(customer), handle, t, t, JSON.stringify(data));
    },
    /** How many items a seller has sold, ever (sold ones stop showing after a while but still count). */
    soldCount: customer => count('SELECT COUNT(*) AS n FROM listings WHERE customer = ? AND status IN (\'sold\', \'gone\')', String(customer)),
    /** How many live items each of several sellers has, by customer. */
    liveCounts: customers => {
      const ids = [...new Set(customers.map(String))].slice(0, 200);
      if (!ids.length) return {};
      return Object.fromEntries(sql.all(`SELECT customer, COUNT(*) AS n FROM listings WHERE status = 'live' AND customer IN (${ids.map(() => '?').join(', ')}) GROUP BY customer`, ...ids).map(r => [r.customer, Number(r.n)]));
    },
    /** A seller's profile photo as base64, or ''. */
    sellerPhoto: customer => sql.get('SELECT data FROM seller_photos WHERE customer = ?', String(customer))?.data || '',
    /** Sets (base64 JPEG) or removes (null) a seller's profile photo. */
    setSellerPhoto: (customer, data) => {
      if (data) sql.run('INSERT INTO seller_photos (customer, data, updated) VALUES (?, ?, ?) ON CONFLICT (customer) DO UPDATE SET data = excluded.data, updated = excluded.updated', String(customer), data, Date.now());
      else sql.run('DELETE FROM seller_photos WHERE customer = ?', String(customer));
    },
    /** The sellers with a profile photo, newest photo first, for the owner's check. */
    sellersWithPhotos: (limit = 60) => sql.all('SELECT s.customer, s.handle, p.updated FROM seller_photos p JOIN sellers s ON s.customer = p.customer ORDER BY p.updated DESC LIMIT ?', limit)
      .map(r => ({ customer: r.customer, handle: r.handle, updated: Number(r.updated) })),
    /** A member follows a seller (on) or stops. Returns the seller's number of followers. */
    follow: (follower, seller, on) => {
      if (on) sql.run('INSERT OR IGNORE INTO follows (follower, seller, created) VALUES (?, ?, ?)', String(follower), String(seller), Date.now());
      else sql.run('DELETE FROM follows WHERE follower = ? AND seller = ?', String(follower), String(seller));
      return count('SELECT COUNT(*) AS n FROM follows WHERE seller = ?', String(seller));
    },
    /** Whether a member follows a seller. */
    follows: (follower, seller) => !!sql.get('SELECT 1 AS y FROM follows WHERE follower = ? AND seller = ?', String(follower), String(seller)),
    /** How many follow a member, and how many they follow. */
    followCounts: customer => ({
      followers: count('SELECT COUNT(*) AS n FROM follows WHERE seller = ?', String(customer)),
      following: count('SELECT COUNT(*) AS n FROM follows WHERE follower = ?', String(customer))
    }),
    /** The sellers a member follows (customer ids), newest first. */
    followingOf: (follower, limit = 200) => sql.all('SELECT seller FROM follows WHERE follower = ? ORDER BY created DESC LIMIT ?', String(follower), limit).map(r => r.seller),
    /** Remembers that a member was here just now. */
    seen: customer => { sql.run('INSERT INTO seller_seen (customer, at) VALUES (?, ?) ON CONFLICT (customer) DO UPDATE SET at = excluded.at', String(customer), Date.now()); },
    /** When a member was last here (milliseconds), or 0. */
    seenAt: customer => Number(sql.get('SELECT at FROM seller_seen WHERE customer = ?', String(customer))?.at || 0),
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
  'removeListing', 'listingPhoto', 'want', 'wantedBy', 'liveListings', 'retireSold', 'seller', 'sellerByHandle', 'sellersOf', 'putSeller',
  'soldCount', 'liveCounts', 'sellerPhoto', 'setSellerPhoto', 'sellersWithPhotos', 'follow', 'follows', 'followCounts', 'followingOf', 'seen', 'seenAt'];

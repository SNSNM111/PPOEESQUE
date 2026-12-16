import crypto from 'node:crypto';

// The theme section signs who is looking at the page with Liquid's hmac_sha256 filter:
//   "<customer id or 0>.<1 if member else 0>.<unix seconds>.<hex HMAC-SHA256 of the first three parts>"
// The secret lives only in the theme section settings and in TOKEN_SECRET here.

const sign = (payload, secret) => crypto.createHmac('sha256', secret).update(payload).digest('hex');

export function verifyToken(token, secret, ttlSeconds, nowSeconds = Date.now() / 1000) {
  if (typeof token !== 'string' || !secret || token.length > 200) return null;
  const parts = token.split('.');
  if (parts.length !== 4) return null;
  const [cid, mem, ts, sig] = parts;
  if (!/^\d{1,20}$/.test(cid) || !/^[01]$/.test(mem) || !/^\d{1,12}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) return null;
  const want = Buffer.from(sign(`${cid}.${mem}.${ts}`, secret));
  if (!crypto.timingSafeEqual(want, Buffer.from(sig))) return null;
  const age = nowSeconds - Number(ts);
  if (age > ttlSeconds || age < -300) return null;
  return { customerId: cid === '0' ? null : cid, member: mem === '1' };
}

// The phone app signs in once through the shop (see theme/sections/ppq-app-login.liquid), then swaps
// that short-lived shop token for an app token that lasts longer:
//   "app.<customer id>.<1 if member else 0>.<unix seconds>.<hex HMAC-SHA256 of the first four parts>"
export function makeAppToken(customerId, member, secret, ts = Math.floor(Date.now() / 1000)) {
  const payload = `app.${customerId}.${member ? 1 : 0}.${ts}`;
  return `${payload}.${sign(payload, secret)}`;
}

export function verifyAppToken(token, secret, ttlSeconds, nowSeconds = Date.now() / 1000) {
  if (typeof token !== 'string' || !secret || token.length > 200) return null;
  const parts = token.split('.');
  if (parts.length !== 5 || parts[0] !== 'app') return null;
  const [, cid, mem, ts, sig] = parts;
  if (!/^[1-9]\d{0,19}$/.test(cid) || !/^[01]$/.test(mem) || !/^\d{1,12}$/.test(ts) || !/^[0-9a-f]{64}$/.test(sig)) return null;
  const want = Buffer.from(sign(`app.${cid}.${mem}.${ts}`, secret));
  if (!crypto.timingSafeEqual(want, Buffer.from(sig))) return null;
  const age = nowSeconds - Number(ts);
  if (age > ttlSeconds || age < -300) return null;
  return { customerId: cid, member: mem === '1', app: true };
}

/** The key in the link to the owner's private ratings page, made from the same secret. */
export function ratingsKey(secret) {
  return secret ? sign('ppoeesque-ratings-page', secret).slice(0, 32) : '';
}
export function checkRatingsKey(key, secret) {
  const want = ratingsKey(secret);
  if (!want || typeof key !== 'string' || key.length !== want.length) return false;
  return crypto.timingSafeEqual(Buffer.from(key), Buffer.from(want));
}

/** Same format as the theme section makes. Used by tests and the local dev page. */
export function makeToken(customerId, member, secret, ts = Math.floor(Date.now() / 1000)) {
  const payload = `${customerId || 0}.${member ? 1 : 0}.${ts}`;
  return `${payload}.${sign(payload, secret)}`;
}

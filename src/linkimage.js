// Paste a link: the picture behind a link to a post or a shop page, which the finder then searches
// like an uploaded photo. We only use what a site shares for link previews, as chat apps do:
//   TikTok:  its public oEmbed (https://developers.tiktok.com/doc/embed-videos), the video's cover.
//   Others:  the page's Open Graph picture (og:image, or twitter:image), or the link itself when it
//            is a picture. Instagram often shows a sign-in page instead; then we say so, and the
//            shopper takes a screenshot.
// We say who we are, follow at most 5 redirects, read at most 1.5 MB of a page and 8 MB of a
// picture, and keep nothing.

const UA = 'Mozilla/5.0 (compatible; PPOEESQUE-LinkPreview/1.0; +https://ppoeesque.com)';
const MAX_PAGE = 1_500_000;
const MAX_IMAGE = 8_000_000;
const IMAGE = /^image\/(jpeg|jpg|pjpeg|png|webp|gif|avif)$/;
const fail = (code, msg, site = '') => Object.assign(new Error(msg || code), { code, site });

/** A link we may open: http(s), a public name (no bare IP addresses, no local names), normal ports. */
export function safeLink(u) {
  let x;
  try { x = new URL(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : `https://${u}`); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || x.username || x.password) return null;
  if (x.port && !['80', '443'].includes(x.port)) return null;
  const h = x.hostname.toLowerCase();
  if (!h.includes('.') || h.startsWith('[') || /^[\d.]+$/.test(h) || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(h)) return null;
  return x;
}

const decode = s => String(s || '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|#39|lt|gt);/gi, (m, e) => {
  const k = e.toLowerCase();
  if (k[0] === '#') { const n = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
  return { amp: '&', quot: '"', apos: "'", '#39': "'", lt: '<', gt: '>' }[k] ?? m;
});

/** The page's preview picture, title and site name, from its <meta> and <link> tags. */
export function previewOf(html, base) {
  const head = html.slice(0, 400_000);
  const meta = {};
  for (const tag of head.match(/<(meta|link)\b[^>]*>/gi) || []) {
    const a = {};
    for (const m of tag.matchAll(/([a-zA-Z_:-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) a[m[1].toLowerCase()] = decode(m[3] ?? m[4] ?? m[5] ?? '');
    const key = (a.property || a.name || a.itemprop || (/^link$/i.test(tag.slice(1, 5)) && /\bimage_src\b/i.test(a.rel || '') ? 'image_src' : '')).toLowerCase();
    const val = key === 'image_src' ? a.href : a.content;
    if (key && val && !(key in meta)) meta[key] = val.trim();
  }
  const pic = ['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src', 'image_src', 'image'].map(k => meta[k]).find(Boolean);
  let image = null;
  if (pic) { try { image = new URL(pic, base).href; } catch { image = null; } }
  const title = meta['og:title'] || meta['twitter:title'] || decode((/<title[^>]*>([^<]{1,300})/i.exec(head) || [])[1] || '');
  return { image, title: title.replace(/\s+/g, ' ').trim().slice(0, 140), site: (meta['og:site_name'] || '').trim().slice(0, 60) };
}

const siteOf = h => {
  const n = h.replace(/^(www|m|vm|vt)\./, '');
  if (/(^|\.)instagram\.com$/.test(n) || n === 'instagr.am') return 'instagram';
  if (/(^|\.)tiktok\.com$/.test(n)) return 'tiktok';
  if (/(^|\.)pinterest\.[a-z.]+$/.test(n) || n === 'pin.it') return 'pinterest';
  return '';
};
const NAMES = { instagram: 'Instagram', tiktok: 'TikTok', pinterest: 'Pinterest' };

export function createLinkImage({ fetchImpl = fetch } = {}) {
  /** Opens a link, following redirects by hand so each address is checked. */
  async function open(link, accept) {
    let url = safeLink(link);
    for (let hop = 0; hop <= 5; hop++) {
      if (!url) throw fail('link', 'not a link we can open');
      let r;
      try {
        r = await fetchImpl(url.href, { redirect: 'manual', headers: { 'User-Agent': UA, Accept: accept, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(10_000) });
      } catch (err) { throw fail('fetch', `${url.hostname}: ${err.message}`); }
      const to = r.status >= 300 && r.status < 400 ? r.headers.get('location') : null;
      if (to) { try { url = safeLink(new URL(to, url).href); } catch { url = null; } continue; }
      return { r, url };
    }
    throw fail('fetch', 'too many redirects');
  }
  /** Reads a body up to `max` bytes; longer ones are cut (pages) or refused (pictures). */
  async function read(r, max, refuse) {
    const len = Number(r.headers.get('content-length') || 0);
    if (refuse && len > max) throw fail('too_big', 'picture too large');
    if (!r.body?.getReader) { const b = new Uint8Array(await r.arrayBuffer()); if (refuse && b.length > max) throw fail('too_big', 'picture too large'); return b.slice(0, max); }
    const reader = r.body.getReader(), parts = [];
    let n = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value); n += value.length;
      if (n > max) { reader.cancel().catch(() => {}); if (refuse) throw fail('too_big', 'picture too large'); break; }
    }
    const out = new Uint8Array(Math.min(n, max));
    let at = 0;
    for (const p of parts) { const take = Math.min(p.length, out.length - at); out.set(p.subarray(0, take), at); at += take; if (at >= out.length) break; }
    return out;
  }
  async function picture(link, from) {
    const { r } = await open(link, 'image/avif,image/webp,image/jpeg,image/png,image/*;q=0.8');
    const type = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!r.ok) throw fail(r.status === 404 || r.status === 410 ? 'not_found' : 'blocked', `picture ${r.status}`, NAMES[from] || '');
    if (!IMAGE.test(type)) throw fail('no_image', `not a picture (${type})`);
    const bytes = await read(r, MAX_IMAGE, true);
    if (bytes.length < 200) throw fail('no_image', 'picture too small');
    return { type: type === 'image/jpg' || type === 'image/pjpeg' ? 'image/jpeg' : type, data: Buffer.from(bytes).toString('base64') };
  }

  /** The picture behind a link: { type, data (base64), title, site, from }. Errors carry a code. */
  async function resolve(input) {
    const url = safeLink(input);
    if (!url) throw fail('link', 'not a link');
    const from = siteOf(url.hostname.toLowerCase());
    const name = NAMES[from] || url.hostname.replace(/^www\./, '');

    // TikTok shares each video's cover through its public oEmbed.
    if (from === 'tiktok') {
      try {
        const { r } = await open(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url.href)}`, 'application/json');
        if (r.ok) {
          const o = JSON.parse(new TextDecoder().decode(await read(r, 200_000)));
          const pic = safeLink(o?.thumbnail_url || '');
          if (pic) return { ...await picture(pic.href, from), title: String(o.title || '').slice(0, 140), site: 'TikTok', from };
        }
      } catch (err) { if (err.code === 'too_big') throw err; /* fall back to the page's preview */ }
    }

    const { r, url: page } = await open(url.href, 'text/html,application/xhtml+xml,image/avif,image/webp,image/*;q=0.9,*/*;q=0.5');
    const type = String(r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (r.status === 404 || r.status === 410) throw fail('not_found', `page ${r.status}`, name);
    if (!r.ok) throw fail('blocked', `page ${r.status}`, name);
    // The link is the picture itself.
    if (IMAGE.test(type)) {
      const bytes = await read(r, MAX_IMAGE, true);
      return { type: type === 'image/jpg' || type === 'image/pjpeg' ? 'image/jpeg' : type, data: Buffer.from(bytes).toString('base64'), title: '', site: name, from: from || 'image' };
    }
    if (!/html|xml/.test(type)) throw fail('no_image', `not a page (${type})`, name);
    const html = new TextDecoder().decode(await read(r, MAX_PAGE, false));
    const p = previewOf(html, page.href);
    // A sign-in page instead of the post (Instagram often does this): its picture is just the logo.
    const signIn = from === 'instagram' && (/\/accounts\/login/.test(page.pathname) || !p.image || /static\.cdninstagram\.com\/rsrc|instagram.*logo/i.test(p.image));
    if (signIn) throw fail('blocked', 'sign-in page', name);
    if (!p.image) throw fail('no_image', 'no preview picture', name);
    const got = await picture(p.image, from);
    return { ...got, title: p.title, site: p.site || name, from: from || 'page' };
  }

  return { resolve };
}

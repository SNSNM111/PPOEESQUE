/* Preview only. Stands in for the Find the look server inside one page, so the real widget can be
   tried before the server is deployed. Photos are read by Claude through the page's "sample"
   capability; the shop's pieces are real; eBay results are drawn sample listings.
   Relies on match.js, the photo prompt helpers and the garment drawings, inlined before this file. */
{
  const st = { view: 'free', used: { free: 0, member: 0 }, saved: [] };
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const note = t => { const el = $('pvNote'); el.textContent = t; el.hidden = !t; };

  let sampleP = null;
  const getSample = () => (sampleP ??= (window.claude && window.claude.use ? window.claude.use('sample') : Promise.resolve(null)));

  const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  function plan(v) {
    const loggedIn = v === 'free' || v === 'member', member = v === 'member', limit = member ? 300 : 3, used = loggedIn ? st.used[v] : 0;
    return { loggedIn, member, used, limit, left: Math.max(0, limit - used) };
  }

  const realFetch = window.fetch.bind(window);
  window.fetch = async (url, opts = {}) => {
    const path = typeof url === 'string' ? url : url.url;
    if (!path.startsWith('/api/')) return realFetch(url, opts);
    const v = String((opts.headers || {}).Authorization || '').replace(/^Bearer\s+/i, '');
    let body = {};
    try { body = JSON.parse(opts.body || '{}'); } catch { /* empty body */ }
    try { return await route(path, v, body); } catch (e) { console.error(e); return json(500, { error: 'http' }); }
  };

  async function route(path, v, b) {
    const p = plan(v);
    if (path === '/api/session') return json(200, { ...p, saved: p.loggedIn ? st.saved : [], affiliate: false });
    if (!p.loggedIn) return json(401, { error: 'login' });
    if (path === '/api/detect') {
      if (p.left <= 0) return json(402, { error: p.member ? 'member_limit' : 'free_limit', ...p });
      const r = await detect(b.image, Math.round(b.width), Math.round(b.height));
      if (r.error) return json(r.status, { error: r.error });
      if (r.items.length) st.used[v]++;
      return json(200, { items: r.items, note: r.note, ...plan(v) });
    }
    if (path === '/api/search') {
      const item = cleanAttrs(b.item);
      if (!item.category) return json(400, { error: 'item' });
      item.label = String((b.item && b.item.label) || '').slice(0, 60);
      const all = sampleDeals(item, Math.max(0, Number(b.maxPrice) || 0), p.member);
      const show = p.member ? 36 : 6;
      const country = /^[A-Za-z]{2}$/.test(String(b.country || '')) ? b.country.toUpperCase() : 'NL';
      await wait(450);
      return json(200, { own: matchOwn(item, PRODUCTS), deals: all.slice(0, show), more: Math.max(0, Math.min(all.length, 36) - show), dealsError: false, links: searchLinks(item.label || item.category, country), member: p.member });
    }
    if (path === '/api/saved') {
      if (b.action === 'add' && b.deal && typeof b.deal.id === 'string' && !st.saved.some(d => d.id === b.deal.id)) st.saved.unshift(b.deal);
      else if (b.action === 'remove') st.saved = st.saved.filter(d => d.id !== b.id);
      return json(200, { saved: st.saved });
    }
    return json(404, { error: 'http' });
  }

  /* ---------- photo reading with Claude ---------- */
  const FORMAT = `

Reply with only a JSON object in this shape:
{"items":[{"label":"","category":"","color":"","hex":"#000000","pattern":"","styles":[""],"gender":"","box":{"x_min":0,"y_min":0,"x_max":0,"y_max":0}}],"note":""}
color is one of: ${COLOR_NAMES.join(', ')}.
pattern is one of: ${PATTERNS.join(', ')}.
styles are from: ${STYLES.join(', ')}.`;

  async function detect(b64, w, h) {
    const S = await getSample();
    if (!S) {
      note("Photo reading uses Claude, which this view doesn't offer. Open this preview in Claude to try a photo.");
      return { status: 502, error: 'vision' };
    }
    try {
      const lim = S.limits ? await S.limits() : { images: true };
      if (!lim || !lim.images) { note("Photo reading isn't available in this view. Open this preview in Claude to try a photo."); return { status: 502, error: 'vision' }; }
      const bin = atob(b64), bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const v = await S.json(detectPrompt(w, h) + FORMAT, { images: [new Blob([bytes], { type: 'image/jpeg' })], modelTier: 'default' });
      note('');
      return { items: normalizeItems(v && v.items, w, h), note: String((v && v.note) || '').slice(0, 300) };
    } catch (e) {
      const c = e && e.code;
      if (c === 'not_granted') { note("Claude access was turned down, so photos can't be read here. Reload the preview and allow it to try again."); return { status: 502, error: 'vision' }; }
      if (c === 'rate_limited') return { status: 503, error: 'busy' };
      return { status: 502, error: 'vision' };
    }
  }

  /* ---------- sample eBay listings ---------- */
  SH.flats = SH.heels; SH.jewellery = SH.bag; SH.accessory = SH.bag;
  const BASE = { tops: 90, outer: 240, dress: 170, bottoms: 120, shoes: 150, bag: 300, accessory: 80 };
  const WORDS = { old: ['pre-loved', 'vintage', 'archive'], new: ['designer', 'deadstock', 'new season'], any: ['designer', 'vintage', 'similar'] };
  const svgUri = (cat, hex, pat) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-14 -12 128 144"><rect x="-14" y="-12" width="128" height="144" fill="#f2f2f2"/>${garment(cat, hex, pat)}</svg>`);
  function vary(hex, t) {
    const k = (t - 0.5) * 0.36;
    return '#' + [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)).map(c => Math.round(k > 0 ? c + (255 - c) * k : c * (1 + k))).map(c => c.toString(16).padStart(2, '0')).join('');
  }
  // Sources take turns, as on the live server. Google Lens is for members.
  const SOURCES = [
    { source: 'Shopify store', cond: ['Pre-owned', 'Pre-owned', 'New'] },
    { source: 'eBay', cond: ['Pre-owned', 'New with tags', 'Pre-owned', 'New without tags'] },
    { source: 'Google Lens', cond: [''], member: true }
  ];
  function sampleDeals(item, max, member) {
    let seed = [...(item.category + item.color + item.label)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
    const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    const noun = CATEGORY_LIST.find(c => c[0] === item.category)[1].split(' or ')[0].toLowerCase();
    const q = item.label || `${item.color} ${noun}`;
    const url = `https://www.ebay.de/sch/i.html?_nkw=${encodeURIComponent(q)}&_sacat=11450`;
    const out = [];
    const src = SOURCES.filter(s => member || !s.member);
    for (let i = 0; i < 36; i++) {
      const s = src[i % src.length], cond = s.cond[Math.floor(i / src.length) % s.cond.length];
      const was = Math.round(BASE[GROUP[item.category]] * (0.5 + rnd() * 1.9));
      const off = rnd() < 0.72 ? Math.round(10 + rnd() * 55) : 0;
      const price = off ? Math.round(was * (100 - off)) / 100 : was;
      out.push({
        id: `sample-${item.category}-${item.color.replace(/\s/g, '')}-${i}`, source: `${s.source} (sample)`, currency: 'EUR', approx: price,
        title: `Sample listing: ${(w => w[i % w.length])(WORDS[!cond ? 'any' : cond === 'Pre-owned' ? 'old' : 'new'])} ${item.color} ${noun}`,
        price, was: off ? was : null, off, condition: cond, preloved: cond ? cond === 'Pre-owned' : null,
        image: svgUri(item.category, vary(item.hex, rnd()), i % 4 === 3 ? 'solid' : item.pattern), url
      });
    }
    return max ? out.filter(d => d.price <= max) : out;
  }

  /* ---------- preview controls ---------- */
  const NOTE = { anon: 'Signed out: what a visitor sees before signing in.', free: 'Free account: 3 photo searches a month, top 6 lookalikes per piece.', member: 'Member: up to 36 lookalikes per piece, Google Lens results, up to 300 searches a month.' };
  function mount() {
    const old = $('ppq-finder'), el = document.createElement('div');
    el.id = 'ppq-finder';
    Object.assign(el.dataset, { api: '', token: st.view, login: '/account/login', register: '/account/register', membership: '/pages/membership', currency: 'EUR', country: 'NL' });
    old.replaceWith(el);
    window.ppqMount();
    for (const b of document.querySelectorAll('[data-view]')) b.setAttribute('aria-pressed', String(b.dataset.view === st.view));
    $('pvWho').textContent = NOTE[st.view];
  }
  function setView(v, msg) { st.view = v; mount(); if (msg) flash(msg); }
  let ft;
  function flash(t) { const el = $('pvMsg'); el.textContent = t; el.hidden = false; clearTimeout(ft); ft = setTimeout(() => { el.hidden = true; }, 6000); }

  document.addEventListener('click', e => {
    const v = e.target.closest('[data-view]');
    if (v) { setView(v.dataset.view); return; }
    if (e.target.closest('#pvReset')) { st.used = { free: 0, member: 0 }; st.saved = []; mount(); flash('Searches and saved deals reset.'); return; }
    if (e.target.closest('#pvTry')) { trySample(); return; }
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href');
    if (href.startsWith('/account/')) { e.preventDefault(); setView('free', 'Signed in as a free account. On your shop this button opens the sign-in page.'); }
    else if (href.startsWith('/pages/membership')) { e.preventDefault(); setView('member', 'Switched to the member view. On your shop this button opens your membership page.'); }
  }, true);

  async function trySample() {
    if (st.view === 'anon') setView('free');
    for (let i = 0; i < 60 && ($('ppqPlan') || {}).textContent === 'Loading…'; i++) await wait(50);
    const input = document.getElementById('ppqFile');
    if (!input) return;
    const bin = atob(SAMPLE_PHOTO.split(',')[1]), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], 'sample-outfit.jpg', { type: 'image/jpeg' }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    document.getElementById('ppq-finder').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  mount();
}

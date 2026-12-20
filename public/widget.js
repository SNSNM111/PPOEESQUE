/* PPOEESQUE "Find the look" widget. Mounts into <div id="ppq-finder">, which the
   theme section renders with the API address and a signed customer token. */
(() => {
  const root = document.getElementById('ppq-finder');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = '1';

  const API = (root.dataset.api || '').replace(/\/$/, '');
  const TOKEN = root.dataset.token || '';
  // The shopper's account email, signed by the theme: only sent when they turn on price alert emails.
  const EMAIL = root.dataset.email || '', EMAIL_SIG = root.dataset.emailSig || '';
  const LOGIN = root.dataset.login || '/account/login';
  const REGISTER = root.dataset.register || '/account/register';
  // Membership is only offered when it helps: when a shopper runs out of searches, and on the
  // "+N more listings" card. It isn't advertised anywhere else.
  const MEMBERSHIP = root.dataset.membership || '';
  // The membership's price, such as "€7,99", shown on the Become a member button when the theme knows it.
  const PRICE = (root.dataset.membershipPrice || '').trim().slice(0, 20);
  const CURRENCY = root.dataset.currency || 'EUR';
  const COUNTRY = /^[A-Z]{2}$/.test(root.dataset.country || '') ? root.dataset.country : '';
  const LANG = document.documentElement.lang || 'en';
  // "Ask our shops": a shopper asks for a piece the finder couldn't find. The request is kept by the
  // server, where the shops we work with and the PPOEESQUE team answer it with a link. A copy also
  // goes to the team's inbox through the shop's contact form, which the theme renders hidden.
  const SOURCE_FORM = document.getElementById('ppq-source-form');
  const SOURCE_FOR = ['all', 'members', 'off'].includes(root.dataset.source) ? root.dataset.source : SOURCE_FORM ? 'all' : 'off';
  const KEEP = 'ppq-finder-state';
  // Outside listings are shown in sections: pre-owned and new kept apart (new starts with independent
  // designers), then listings whose condition the shop doesn't give.
  const SECTIONS = [['new', 'New', ['independent', 'new']], ['pre', 'Pre-owned', ['original']], ['more', 'Other shops', ['more']]];

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safeUrl = u => (typeof u === 'string' && (u.startsWith('https://') || (u.startsWith('/') && !u.startsWith('//')) || (API && u.startsWith(API + '/'))) ? u : '');
  const money0 = (v, c) => { try { return new Intl.NumberFormat(LANG, { style: 'currency', currency: c || CURRENCY, maximumFractionDigits: 0 }).format(v); } catch { return `${Math.round(v)} ${c || CURRENCY}`; } };
  // Country names, with "the" where English needs it (the Netherlands, the United States).
  const THE = new Set('US GB NL AE PH BS DO GM KY MV MH SB VG VI TC FK FO CF CD CG SC'.split(' '));
  const place = code => { try { const n = new Intl.DisplayNames([LANG], { type: 'region' }).of(code) || ''; return n && /^en/i.test(LANG) && THE.has(code) ? `the ${n}` : n; } catch { return ''; } };
  // The server also gives each listing a rough price in the shopper's currency (approx).
  const SHOP_CURRENCY = 'EUR';
  // The shopper's own currency and its rough rate from euros, from the server (by where they are).
  // Listings keep their real price; a rough "≈" price in this currency is shown next to others.
  let SHOW = SHOP_CURRENCY, RATE = 1;
  const local = eur => eur * RATE;
  // Price filter steps (100, 250, 500 euros) as round amounts in the shopper's currency.
  const round2 = v => { const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(v)) - 1)); return Math.round(v / p) * p; };
  const priceSteps = () => [100, 250, 500].map(e => SHOW === SHOP_CURRENCY ? e : round2(local(e)));
  const money = (v, c) => { try { return new Intl.NumberFormat(LANG, { style: 'currency', currency: c || CURRENCY }).format(v); } catch { return `${Number(v).toFixed(2)} ${c || CURRENCY}`; } };
  const heart = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s-7.4-4.5-9.3-9.1C1.3 8 3.4 4.8 6.6 4.8c2 0 3.4 1.1 4.4 2.5 1-1.4 2.4-2.5 4.4-2.5 3.2 0 5.3 3.2 3.9 6.6-1.9 4.6-9.3 9.1-9.3 9.1z"/></svg>';

  const st = { session: null, view: 'loading', photo: null, photoUrl: '', items: [], active: 0, results: {}, err: '', saved: new Map(), sort: 'match', saleOnly: false, hideHigh: false, cond: 'all', maxPrice: 0, t0: 0, sourcing: -1, sourced: [], searchId: '', rating: 0, rateNote: '', rateDraft: '', rated: null,
    reqs: null, reqNews: { open: 0, fresh: 0, all: 0 }, askNote: '', askBudget: '', askPic: false, drawer: 'saved',
    taste: { on: false, ready: false, points: 0, need: 5 }, tasteCard: null, tasteOpts: null, tasteErr: '', tasteAsk: '', fy: { status: 'idle', pieces: [] },
    // Price alerts on saved pieces: on unless switched off; fresh: alerts not seen yet; list once loaded.
    alerts: { on: true, fresh: 0, list: null, err: '', email: { ready: false, on: false, address: '' } }, linkBusy: false };

  root.innerHTML = `
  <div class="ppq">
    <div class="ppq-bar">
      <span class="ppq-plan" id="ppqPlan">Loading…</span>
      <button type="button" class="ppq-link" id="ppqSignBtn" data-act="join" hidden>Sign in</button>
      <button type="button" class="ppq-link" id="ppqTasteBtn" data-act="taste" hidden>Your taste</button>
      <button type="button" class="ppq-link" id="ppqReqBtn" data-act="requests" hidden>Requests</button>
      <button type="button" class="ppq-link" id="ppqSavedBtn" data-act="saved">Saved (0)</button>
    </div>
    <div class="ppq-wrap">
      <section class="ppq-side" id="ppqSide" aria-label="Your photo">
        <div class="ppq-frame" id="ppqFrame"></div>
        <div class="ppq-up">
          <button type="button" class="ppq-btn" data-act="upload" id="ppqUpBtn">Upload a photo</button>
          <form class="ppq-linkform" id="ppqLinkForm" novalidate>
            <label class="ppq-vh" for="ppqLinkIn">Paste a link to a post or a shop page</label>
            <input id="ppqLinkIn" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" placeholder="Or paste a link to a look">
            <button type="submit" class="ppq-btn ppq-ghost" id="ppqLinkBtn">Search</button>
          </form>
          <p class="ppq-linkmsg" id="ppqLinkMsg" role="status" hidden></p>
          <p class="ppq-out-note" id="ppqOutNote" hidden></p>
          <input type="file" id="ppqFile" accept="image/*" class="ppq-vh" tabindex="-1">
        </div>
        <p class="ppq-hint" id="ppqPrivacy">We use your photo only for this search and don't keep it.</p>
        <p class="ppq-rated" id="ppqRated" hidden></p>
        <div class="ppq-items" id="ppqItems"></div>
      </section>
      <section class="ppq-main" id="ppqMain" aria-live="polite"></section>
    </div>
    <div class="ppq-drawer" id="ppqDrawer" hidden>
      <div class="ppq-panel" role="dialog" aria-modal="true" aria-labelledby="ppqSavedTitle">
        <button type="button" class="ppq-x" data-act="close" aria-label="Close">×</button>
        <h2 class="ppq-h" id="ppqSavedTitle">Saved</h2>
        <div id="ppqSavedList"></div>
      </div>
    </div>
    <div class="ppq-toast" id="ppqToast" role="status"></div>
  </div>`;
  const $ = id => root.querySelector('#' + id);

  /* ---------- sign-up popup ----------
     Visitors who aren't signed in and try to upload get a popup asking them to create a free
     account, instead of the page quietly staying the same. It's a native <dialog> on the page body,
     so it sits above everything and closes with Escape. */
  const join = document.createElement('dialog');
  join.className = 'ppq ppq-dlg';
  join.setAttribute('aria-labelledby', 'ppqJoinTitle');
  join.innerHTML = `<div class="ppq-dlg__box">
      <button type="button" class="ppq-x" data-dlg="close" aria-label="Close">×</button>
      <p class="ppq-dlg__kick">Free to try</p>
      <h2 class="ppq-dlg__title" id="ppqJoinTitle">Create a free account to search</h2>
      <p class="ppq-dlg__text" id="ppqJoinText"></p>
      <div class="ppq-dlg__actions">
        <a class="ppq-btn" href="${esc(safeUrl(REGISTER) || '/account/register')}" autofocus>Create a free account</a>
        <a class="ppq-btn ppq-ghost" href="${esc(safeUrl(LOGIN) || '/account/login')}">I already have an account</a>
      </div>
      <p class="ppq-hint">No card needed. We use your photo only for the search and don't keep it.</p>
    </div>`;
  document.body.appendChild(join);
  join.addEventListener('click', e => { if (e.target === join || e.target.closest('[data-dlg="close"]')) join.close(); });
  function askToJoin(why) {
    const n = (st.session && st.session.limit) || 3;
    join.querySelector('#ppqJoinTitle').textContent = why === 'ask' ? 'Create a free account to ask' : 'Create a free account to search';
    join.querySelector('#ppqJoinText').textContent = why === 'ask'
      ? `Asking is free. Sign up in a minute, tell us the piece you're looking for, and see every offer here on the site. You also get ${n} photo searches a month.`
      : `Searching is free. Sign up in a minute and get ${n} photo searches a month: upload a look, and we find each piece.`;
    if (typeof join.showModal === 'function') { if (!join.open) join.showModal(); return; }
    // Very old browsers without <dialog>: show the sign-in panel in the finder instead.
    st.view = 'login'; render(); root.scrollIntoView({ block: 'start' });
  }

  /* ---------- welcome back after signing in ----------
     Sign-in and sign-up links return shoppers to the homepage with ?ppq=welcome. A phone won't open
     the photo picker by itself, so the page scrolls to the finder and shows one button that does. */
  const hi = document.createElement('dialog');
  hi.className = 'ppq ppq-dlg';
  hi.setAttribute('aria-labelledby', 'ppqHiTitle');
  hi.innerHTML = `<div class="ppq-dlg__box">
      <button type="button" class="ppq-x" data-dlg="close" aria-label="Close">×</button>
      <p class="ppq-dlg__kick">You're signed in</p>
      <h2 class="ppq-dlg__title" id="ppqHiTitle">Now upload a photo of a look</h2>
      <p class="ppq-dlg__text" id="ppqHiText"></p>
      <div class="ppq-dlg__actions">
        <button type="button" class="ppq-btn" data-dlg="upload" autofocus>Upload a photo</button>
        <button type="button" class="ppq-btn ppq-ghost" data-dlg="close">Not now</button>
      </div>
      <p class="ppq-hint">We use your photo only for the search and don't keep it.</p>
    </div>`;
  document.body.appendChild(hi);
  hi.addEventListener('click', e => {
    if (e.target === hi || e.target.closest('[data-dlg="close"]')) { hi.close(); return; }
    if (e.target.closest('[data-dlg="upload"]')) { hi.close(); $('ppqFile').click(); }
  });
  function welcomeBack() {
    let fromLink = false, wasOut = false;
    try {
      const u = new URL(location.href);
      if (u.searchParams.get('ppq') === 'welcome') {
        fromLink = true;
        u.searchParams.delete('ppq');
        history.replaceState(history.state, '', u.pathname + u.search + u.hash);
      }
    } catch { /* old browser */ }
    // Also catches sign-ins that started somewhere else, such as Shopify's own account button.
    try {
      wasOut = sessionStorage.getItem('ppq_out') === '1';
      if (st.session.loggedIn) sessionStorage.removeItem('ppq_out'); else sessionStorage.setItem('ppq_out', '1');
    } catch { /* storage blocked */ }
    if (!st.session.loggedIn || !(fromLink || wasOut)) return;
    root.scrollIntoView({ block: 'start' });
    if (st.session.left <= 0 || st.items.length) { toast("You're signed in."); return; }
    const n = st.session.left;
    hi.querySelector('#ppqHiText').textContent = `You have ${n} free photo ${n === 1 ? 'search' : 'searches'} this month. Pick a photo and we find each piece.`;
    if (typeof hi.showModal === 'function') hi.showModal();
    else toast("You're signed in. Upload a photo to start.");
  }

  /* ---------- server ---------- */
  async function call(path, body) {
    let r;
    try {
      r = await fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(body || {}) });
    } catch { const e = new Error('network'); e.status = 0; throw e; }
    let data = {};
    try { data = await r.json(); } catch { /* not JSON */ }
    if (!r.ok) { const e = new Error(data.error || 'http'); e.status = r.status; e.data = data; throw e; }
    return data;
  }
  function message(e) {
    const code = e && e.message;
    if (e.status === 0) return "Couldn't connect. Check your connection and try again.";
    if (code === 'session') return 'Your session has expired. Reload the page and try again.';
    if (code === 'slow_down') return "You're searching very fast. Wait a few minutes, then try again.";
    if (code === 'busy') return 'Our photo reader is busy right now. Try again in a minute.';
    if (code === 'refused') return "We can't search with this photo. Try a different one.";
    if (code === 'paused') return 'Photo search is taking a break for now. Please check back soon. Your saved finds are still here.';
    if (code === 'image') return "This photo couldn't be read. Try a JPG or PNG.";
    return 'Something went wrong. Try again.';
  }
  function setSession(data) {
    st.session = { ...(st.session || {}), ...data };
    if (Array.isArray(data.saved)) st.saved = new Map(data.saved.map(d => [d.id, d]));
    if (data.requests && typeof data.requests.open === 'number') st.reqNews = data.requests;
    if (data.alerts && typeof data.alerts.on === 'boolean') st.alerts = { ...st.alerts, on: data.alerts.on, fresh: Number(data.alerts.fresh) || 0 };
    if (data.taste && typeof data.taste.on === 'boolean') st.taste = { on: data.taste.on, ready: !!data.taste.ready, points: data.taste.points || 0, need: data.taste.need || 5 };
    if (/^[A-Z]{3}$/.test(data.currency || '') && Number(data.rate) > 0) { SHOW = data.currency; RATE = Number(data.rate); }
  }

  /* ---------- images ---------- */
  async function loadImage(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall back */ }
    }
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); res(img); };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('format')); };
      img.src = url;
    });
  }
  function fit(src, sw, sh, maxEdge, sx = 0, sy = 0, cw = sw, ch = sh) {
    const k = Math.min(1, maxEdge / Math.max(cw, ch));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(cw * k)); c.height = Math.max(1, Math.round(ch * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(src, sx, sy, cw, ch, 0, 0, c.width, c.height);
    return c;
  }
  const b64 = (canvas, q) => canvas.toDataURL('image/jpeg', q).split(',')[1];
  /** Crops one detected item out of the photo, with a little margin around it. */
  function crop(box, maxEdge) {
    const P = st.photo;
    if (!box) return fit(P, P.width, P.height, maxEdge);
    const pad = 0.06;
    let x = (box.x - pad * box.w) * P.width, y = (box.y - pad * box.h) * P.height;
    let w = box.w * (1 + 2 * pad) * P.width, h = box.h * (1 + 2 * pad) * P.height;
    x = Math.max(0, x); y = Math.max(0, y); w = Math.min(P.width - x, Math.max(64, w)); h = Math.min(P.height - y, Math.max(64, h));
    return fit(P, P.width, P.height, maxEdge, x, y, w, h);
  }

  /* ---------- rendering ---------- */
  function renderBar() {
    const s = st.session;
    const plan = !s ? 'Loading…' : !s.loggedIn ? `Free · ${s.limit || 3} searches a month` : usedUp() ? (s.member ? 'Member · no searches left this month' : 'Free plan · no searches left this month') : s.member ? 'Member' : `Free plan · ${s.left} of ${s.limit} photo searches left this month`;
    // A small meter for the free plan: one square per search, filled while it's still left.
    const lim = s && !s.member ? Number(s.limit || 3) : 0;
    const left = s && s.loggedIn ? Math.max(0, Number(s.left) || 0) : lim;
    const meter = lim > 0 && lim <= 10 ? `<span class="ppq-meter" aria-hidden="true">${Array.from({ length: lim }, (_, i) => `<i${i < left ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
    $('ppqPlan').innerHTML = meter + `<span>${esc(plan)}</span>`;
    $('ppqPlan').classList.toggle('ppq-plan--out', usedUp());
    // "Upload a photo" buttons elsewhere on the page say there are no searches left instead.
    document.querySelectorAll('[data-ppq-upload]').forEach(el => {
      if (root.contains(el)) return;
      if (el.dataset.ppqLabel === undefined) el.dataset.ppqLabel = el.textContent;
      el.textContent = usedUp() ? 'No searches left this month' : el.dataset.ppqLabel;
    });
    // Saved, or how many saved pieces got cheaper since the shopper last looked.
    const drops = st.alerts.on ? st.alerts.fresh : 0;
    $('ppqSavedBtn').textContent = drops > 0 ? `Saved · ${drops} price ${drops === 1 ? 'drop' : 'drops'}` : `Saved (${st.saved.size})`;
    $('ppqSavedBtn').classList.toggle('ppq-link--new', drops > 0);
    $('ppqSavedBtn').hidden = !(s && s.loggedIn);
    $('ppqTasteBtn').hidden = !(s && s.loggedIn);
    // Requests: where a signed-in shopper asks for a piece and sees the offers, with how many are new.
    const n = st.reqNews, rb = $('ppqReqBtn');
    rb.hidden = !(s && s.loggedIn && SOURCE_FOR !== 'off');
    rb.textContent = n.fresh > 0 ? `Requests · ${n.fresh} new` : `Requests (${n.open})`;
    rb.classList.toggle('ppq-link--new', n.fresh > 0);
    $('ppqSignBtn').hidden = !(s && !s.loggedIn);
  }
  // Signed in with no searches left this month: the upload box and buttons give way to a clear message.
  const usedUp = () => !!(st.session && st.session.loggedIn && st.session.left <= 0);
  const resetDay = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth() + 1, 1).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }); };
  function outPanel() {
    const s = st.session;
    const more = s.member ? '' : MEMBERSHIP
      ? `<a class="ppq-out__btn" href="${esc(safeUrl(MEMBERSHIP) || '#')}">Become a member${PRICE ? ` · ${esc(PRICE)} a month` : ''}</a><small>Members get ${esc(s.memberLimit || 100)} searches a month.</small>`
      : `<small>Membership opens soon, with ${esc(s.memberLimit || 100)} searches a month.</small>`;
    return `<div class="ppq-out" role="status"><span class="ppq-out__count">0 of ${esc(s.limit)} searches left</span>
      <b>You've used all your ${s.member ? '' : 'free '}searches this month.</b>
      <span>You can search again on ${esc(resetDay())}.${st.saved.size ? ' Your saved finds are still here.' : ''}</span>
      ${st.saved.size ? `<button type="button" class="ppq-out__link" data-act="saved">See your saved finds</button>` : ''}
      ${SOURCE_FOR === 'all' || (SOURCE_FOR === 'members' && s.member) ? `<button type="button" class="ppq-out__link" data-act="ask">Looking for one piece? Ask for it</button>` : ''}${more}</div>`;
  }
  function renderFrame() {
    const f = $('ppqFrame'), out = usedUp();
    $('ppqOutNote').hidden = !(out && st.photoUrl);
    $('ppqOutNote').textContent = out ? `No searches left this month. You can search again on ${resetDay()}.` : '';
    $('ppqPrivacy').hidden = out && !st.photoUrl;
    f.classList.toggle('ppq-frame--out', out && !st.photoUrl);
    f.classList.toggle('ppq-frame--empty', !st.photoUrl && !out);
    f.classList.toggle('ppq-busy', !!st.photoUrl && st.view === 'detecting');
    // With no photo yet, the box itself is the upload button, so the separate button only appears afterwards.
    $('ppqUpBtn').textContent = 'Try another photo';
    $('ppqUpBtn').hidden = !st.photoUrl || out;
    $('ppqLinkForm').hidden = out;
    $('ppqLinkBtn').disabled = st.linkBusy;
    if (st.photoUrl) {
      f.innerHTML = '';
      const img = new Image();
      img.alt = 'Your photo';
      img.src = st.photoUrl;
      f.appendChild(img);
      if (st.view === 'detecting') f.insertAdjacentHTML('beforeend', '<div class="ppq-scan"></div>');
    } else if (out) {
      f.innerHTML = outPanel();
    } else {
      f.innerHTML = '<button type="button" class="ppq-empty" data-act="upload"><span class="ppq-empty__icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg></span><b><span class="ppq-desk">Drop or paste a photo of a look</span><span class="ppq-touch">Add a photo of a look</span></b><span>A full outfit, a street-style shot or a single piece</span><span class="ppq-empty__cta">Upload a photo</span></button>';
    }
  }
  function renderItems() {
    $('ppqItems').innerHTML = st.items.length ? `<h3 class="ppq-sub">In this photo</h3>` + st.items.map((it, i) => {
      const r = st.results[i];
      const note = !r ? 'Tap to search' : r.status === 'loading' ? 'Searching…' : r.status === 'error' ? 'Try again' : `${r.own.length ? r.own.length + ' at PPOEESQUE · ' : ''}${r.deals.length + (r.more || 0)} elsewhere`;
      return `<button type="button" class="ppq-chip" data-act="pick" data-i="${i}" aria-pressed="${i === st.active}"><img src="${it.thumb}" alt=""><span><b>${esc(it.label)}</b><small>${esc(note)}</small></span></button>`;
    }).join('') : '';
  }
  // How it works: three steps that open one at a time, next to a small animated example when the
  // theme gives a demo photo (data-demo, with the pieces' boxes in data-demo-boxes as x,y,w,h in %).
  const HOW = [
    ['Upload a photo', 'Any look you love: a runway image, a street-style shot or your own outfit.'],
    ['We read every piece', 'Each piece, one by one. When we recognise it, we name the likely designer and era, what to check before you buy and a fair price.'],
    ['Shop every piece', 'New and pre-owned listings for each piece, from shops around the world, in one place. Designers always come first.']
  ];
  // Shopify gives image addresses without the scheme (//shop.com/cdn/...).
  const DEMO = safeUrl(String(root.dataset.demo || '').replace(/^\/\/(?=[^/])/, 'https://'));
  const DEMO_BOXES = String(root.dataset.demoBoxes || '').split(';').map(b => b.split(',').map(Number))
    .filter(b => b.length === 4 && b.every(n => Number.isFinite(n) && n >= 0 && n <= 100)).slice(0, 6);
  const DEMO_LABELS = String(root.dataset.demoLabels || 'Pre-loved|Indie designer|New').split('|').map(s => s.trim().slice(0, 24));
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const HOW_MS = 3800;
  // data-how="off": the page shows its own How it works (the theme's customer journey), so the
  // finder leaves its short one out and the upload box takes the full width until there are results.
  const SHOW_HOW = root.dataset.how !== 'off';
  st.how = 0;
  function steps() {
    if (!SHOW_HOW) return '';
    const rated = st.rated && st.rated.avg ? `<p class="ppq-rated"><b>${esc(st.rated.avg.toFixed(1))}</b> out of 5 <span>from ${esc(st.rated.count)} rating${st.rated.count === 1 ? '' : 's'} by shoppers</span></p>` : '';
    const stage = DEMO ? `<div class="ppq-how__stage" aria-hidden="true"><div class="ppq-how__pic"><img src="${esc(DEMO)}" alt="" loading="lazy">${DEMO_BOXES.map((b, i) =>
      `<span class="ppq-how__box" style="left:${b[0]}%;top:${b[1]}%;width:${b[2]}%;height:${b[3]}%;--i:${i}"><b>0${i + 1}</b>${DEMO_LABELS[i] ? `<em>${esc(DEMO_LABELS[i])}</em>` : ''}</span>`).join('')}<span class="ppq-how__scan"></span></div></div>` : '';
    const list = HOW.map(([t, x], i) => `<li class="${i === st.how ? 'ppq-on' : ''}"><button type="button" data-act="how" data-n="${i}" aria-expanded="${i === st.how}" aria-controls="ppqHow${i}"><span class="ppq-steps__n">0${i + 1}</span><b>${esc(t)}</b></button><div class="ppq-steps__panel" id="ppqHow${i}" aria-hidden="${i !== st.how}"><div><p>${esc(x)}</p></div></div>${REDUCED ? '' : '<span class="ppq-steps__bar"></span>'}</li>`).join('');
    return `<div class="ppq-intro">${rated}<h2 class="ppq-sub">How it works</h2><div class="ppq-how${DEMO ? ' ppq-how--demo' : ''}" data-step="${st.how}">${stage}<ol class="ppq-steps">${list}</ol></div></div>`;
  }
  function setHow(n) {
    st.how = n;
    const how = root.querySelector('.ppq-how');
    if (!how) return;
    how.dataset.step = String(n);
    how.querySelectorAll('.ppq-steps li').forEach((li, i) => {
      const on = i === n;
      li.classList.toggle('ppq-on', on);
      li.querySelector('button').setAttribute('aria-expanded', String(on));
      li.querySelector('.ppq-steps__panel').setAttribute('aria-hidden', String(!on));
      const bar = li.querySelector('.ppq-steps__bar');
      if (bar && on) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; }
    });
  }
  // Moves to the next step every few seconds while the steps are on screen. Not with reduced motion.
  let howTimer = 0;
  function howTick() {
    clearTimeout(howTimer);
    if (REDUCED || !SHOW_HOW) return;
    howTimer = setTimeout(() => {
      const how = root.querySelector('.ppq-how');
      if (how && !document.hidden) {
        const r = how.getBoundingClientRect();
        if (r.bottom > 0 && r.top < innerHeight) setHow((st.how + 1) % HOW.length);
      }
      howTick();
    }, HOW_MS);
  }
  function renderMain() {
    const m = $('ppqMain'), s = st.session;
    if (st.view === 'loading') { m.innerHTML = '<p class="ppq-hint">Loading…</p>'; return; }
    if (st.view === 'error') { m.innerHTML = `<div class="ppq-msg">${esc(st.err)}</div>`; return; }
    if (st.view === 'login') {
      // The sign-up popup does the asking; the page itself just explains how it works. Browsers
      // without the popup get the sign-in panel here instead.
      m.innerHTML = (typeof join.showModal === 'function' ? '' : `<div class="ppq-gate"><h2 class="ppq-h">Sign in to find the look</h2><p>Create a free account to start. Free accounts get ${esc(s ? s.limit : 3)} photo searches a month, and members get ${esc(s && s.memberLimit || 100)}.</p>
        <div class="ppq-row"><a class="ppq-btn" href="${esc(safeUrl(LOGIN) || '/account/login')}">Sign in</a><a class="ppq-btn ppq-ghost" href="${esc(safeUrl(REGISTER) || '/account/register')}">Create a free account</a></div></div>`) + steps();
      return;
    }
    if (st.view === 'limit' && usedUp()) { m.innerHTML = steps(); return; }
    if (st.view === 'limit') {
      m.innerHTML = s.member
        ? `<div class="ppq-gate"><h2 class="ppq-h">You've used this month's searches</h2><p>Members get ${esc(s.limit)} photo searches a month, and they reset on the 1st. Your saved finds are still here.</p></div>`
        : `<div class="ppq-gate"><h2 class="ppq-h">You've used your free searches this month</h2><p>Free accounts get ${esc(s.limit)} photo searches a month, and they reset on the 1st. ${MEMBERSHIP ? `Members get ${esc(s.memberLimit || 100)} a month, see every match and get early access to new pieces.` : `Membership opens soon, with ${esc(s.memberLimit || 100)} searches a month, every match and early access to new pieces.`}</p>
        ${MEMBERSHIP ? `<a class="ppq-btn ppq-accent" href="${esc(safeUrl(MEMBERSHIP) || '#')}">Become a member${PRICE ? ` · ${esc(PRICE)} a month` : ''}</a>` : ''}</div>`;
      return;
    }
    if (st.view === 'detecting') {
      m.innerHTML = `<h2 class="ppq-h">Looking at your photo…</h2><p class="ppq-hint">Picking out each piece · <span id="ppqElapsed">0s</span></p><div class="ppq-grid">${'<div class="ppq-card ppq-sk"><div class="ppq-pic"></div></div>'.repeat(6)}</div>`;
      return;
    }
    if (!st.items.length) { m.innerHTML = (st.err ? `<div class="ppq-msg">${esc(st.err)}</div>` : '') + steps(); return; }
    renderResults();
  }
  function ownCard(p) {
    const img = safeUrl(p.image);
    return `<article class="ppq-card"><a class="ppq-pic" href="${esc(safeUrl(p.url))}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}</a>
      <p class="ppq-vendor">${esc(p.vendor)}</p><h4><a href="${esc(safeUrl(p.url))}">${esc(p.title)}</a></h4>
      ${p.price != null ? `<p class="ppq-price"><b>${esc(money(p.price, p.currency))}</b></p>` : ''}</article>`;
  }
  function dealCard(d) {
    const on = st.saved.has(d.id), img = safeUrl(d.image), url = esc(safeUrl(d.url));
    return `<article class="ppq-card"><a class="ppq-pic" href="${url}" target="_blank" rel="noopener sponsored" data-open="${esc(d.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}${d.off > 0 ? `<span class="ppq-off">-${esc(d.off)}%</span>` : ''}</a>
      <button type="button" class="ppq-save" data-act="save" data-id="${esc(d.id)}" aria-pressed="${on}" aria-label="${on ? 'Remove from saved' : 'Save'}">${heart}</button>
      ${brandOf(d) ? `<p class="ppq-brand">${esc(brandOf(d))}</p>` : ''}
      <h4><a href="${url}" target="_blank" rel="noopener sponsored" data-open="${esc(d.id)}">${esc(nameOf(d))}</a></h4>
      <p class="ppq-price"><b>${esc(money(d.price, d.currency))}</b>${d.was ? ` <s>${esc(money(d.was, d.currency))}</s>` : ''}${d.currency && d.currency !== SHOW && d.approx ? ` <small>≈ ${esc(money0(d.approx, SHOW))}</small>` : ''}</p>
      <p class="ppq-meta">${esc([d.sponsored ? 'Sponsored' : '', d.highStreet ? 'High street' : '', d.group === 'independent' && !d.partner ? 'Independent designer' : d.condition, d.source].filter(Boolean).join(' · '))}</p></article>`;
  }
  // As in the app: the designer on its own line first, and the piece's name without it.
  function brandOf(d) { return String(d.designer || '').trim(); }
  function nameOf(d) {
    const b = brandOf(d), t = String(d.title || '');
    if (!b || t.toLowerCase().indexOf(b.toLowerCase()) !== 0) return t;
    return t.slice(b.length).replace(/^[\s\-\u2013\u2014\u00b7,:|]+/, '') || t;
  }
  const likely = it => [it.designer, it.collection, it.era].filter(Boolean).join(' · ');
  /** The middle half of pre-loved prices found, in the shopper's currency, when there are enough listings to say. */
  function listingRange(r) {
    if (!r || r.status !== 'done') return null;
    const p = (r.deals || []).filter(d => d.preloved === true && Number.isFinite(d.approx ?? d.price)).map(d => d.approx ?? d.price).sort((a, b) => a - b);
    if (p.length < 3) return null;
    const at = q => p[Math.min(p.length - 1, Math.max(0, Math.round(q * (p.length - 1))))];
    return { low: at(0.25), high: at(0.75), n: p.length };
  }
  // The piece's story: likely designer, collection and era, why it matters, what to check and what it should cost.
  function story(it, r) {
    const line = likely(it), range = listingRange(r), checks = Array.isArray(it.checks) ? it.checks : [];
    const guide = it.price && it.price.low > 0 ? it.price : null;
    if (!line && !range) return '';
    const span = (a, b) => a === b ? money0(a, SHOW) : `${money0(a, SHOW)}–${money0(b, SHOW)}`;
    const facts = [
      guide && `<div><dt>Rough guide, pre-loved</dt><dd>${esc(span(local(guide.low), local(guide.high)))}</dd></div>`,
      range && `<div><dt>Pre-loved listings we found</dt><dd>${esc(span(range.low, range.high))} <small>${esc(range.n)} listings</small></dd></div>`
    ].filter(Boolean).join('');
    return `<div class="ppq-story">
      ${line ? `<p class="ppq-likely"><span>Likely</span> ${esc(line)}</p>` : ''}
      ${it.about ? `<p class="ppq-about">${esc(it.about)}</p>` : ''}
      ${facts ? `<dl class="ppq-kv">${facts}</dl>` : ''}
      ${checks.length ? `<details class="ppq-checks"><summary>What to check before you buy</summary><ul>${checks.map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="ppq-hint">Tips to help you spot a fake, not a guarantee. For an expensive piece, ask the seller for photos of the labels, or use an authentication service.</p></details>` : ''}
      ${line ? '<p class="ppq-hint ppq-small">Our best guess from your photo. It can be wrong.</p>' : ''}
    </div>`;
  }
  function sourceBlock() {
    if (SOURCE_FOR === 'off') return '';
    const s = st.session, i = st.active, it = st.items[i];
    let body;
    if (st.sourced.includes(i)) body = `<p>Your request is in. We look for this piece, and the shops we work with can offer you theirs.</p>
      <button type="button" class="ppq-btn ppq-ghost" data-act="requests">See your requests</button>
      <p class="ppq-hint">Offers show up under Requests, at the top of the finder. You buy from the shop itself.</p>`;
    else if (SOURCE_FOR === 'members' && !s.member) body = `<p>Members can ask for any piece. We look for it by hand, and the shops we work with can offer theirs.</p>${MEMBERSHIP ? `<a class="ppq-btn" href="${esc(safeUrl(MEMBERSHIP) || '#')}">Become a member</a>` : ''}`;
    else if (st.sourcing === i) body = `<p>Tell us anything that helps: your size, the colour, the condition you'd accept.</p>
      <label class="ppq-field"><span>Your note (optional)</span><textarea id="ppqSourceNote" rows="3" maxlength="600">${esc(st.askNote)}</textarea></label>
      <label class="ppq-field"><span>Your budget (optional)</span><input id="ppqSourceBudget" type="text" maxlength="40" placeholder="Up to ${esc(money0(priceSteps()[1], SHOW))}" value="${esc(st.askBudget)}" autocomplete="off"></label>
      ${st.photo && it ? `<label class="ppq-askpic"><input type="checkbox" id="ppqSourcePic"${st.askPic ? ' checked' : ''}><img src="${it.thumb}" alt=""><span><b>Add this picture of the piece</b><small>Shops find a piece much faster with a picture. They see only this part of your photo, and we delete it when your request closes.</small></span></label>` : ''}
      <div class="ppq-row"><button type="button" class="ppq-btn" data-act="source-send">Send request</button><button type="button" class="ppq-btn ppq-ghost" data-act="source-close">Cancel</button></div>
      <p class="ppq-hint">Free. PPOEESQUE and the shops we work with see your request. Shops see the piece and your note, never your name or email.</p>`;
    else body = `<p>Ask for it. We look for this piece by hand, and the shops we work with can offer you theirs.</p><button type="button" class="ppq-btn" data-act="source-open">Ask for this piece</button>
      <p class="ppq-hint">Free. Offers show up here on the site, and you buy from the shop itself.</p>`;
    return `<div class="ppq-source"><h3 class="ppq-sub">Can't find it?</h3>${body}</div>`;
  }
  // "How was this search?": one 1 to 5 rating per photo, with an optional note after.
  function rateBlock() {
    if (!st.searchId) return '';
    const on = st.rating;
    const nums = [1, 2, 3, 4, 5].map(n => `<button type="button" class="ppq-rate__n" data-act="rate" data-n="${n}" aria-pressed="${on === n}" aria-label="${n} out of 5">${n}</button>`).join('');
    let after = '';
    if (on && st.rateNote === 'sent') after = '<p class="ppq-hint">Thanks, that helps us get better.</p>';
    else if (on) after = `<p class="ppq-hint">Thanks for rating this search ${esc(on)} out of 5.</p>
      <label class="ppq-field"><span>${on <= 3 ? 'What could be better? (optional)' : 'Anything to add? (optional)'}</span><textarea id="ppqRateNote" rows="2" maxlength="500">${esc(st.rateDraft)}</textarea></label>
      <div class="ppq-row"><button type="button" class="ppq-btn ppq-ghost" data-act="rate-note">Send</button></div>`;
    return `<div class="ppq-rate"><h3 class="ppq-sub">How was this search?</h3>
      <div class="ppq-rate__row" role="group" aria-label="Rate this search from 1, not useful, to 5, spot on">${nums}</div>
      <p class="ppq-rate__ends" aria-hidden="true"><span>Not useful</span><span>Spot on</span></p>${after}</div>`;
  }
  const foundAny = () => Object.values(st.results).some(r => r.status === 'done' && ((r.own || []).length || (r.deals || []).length));
  async function sendRating(note) {
    try {
      await call('/api/rate', { search: st.searchId, stars: st.rating, note: note || '', found: foundAny() });
      if (note) { st.rateNote = 'sent'; st.rateDraft = ''; renderMain(); }
    } catch (e) {
      toast(e.message === 'slow_down' ? "You're rating very fast. Try again later." : "Couldn't save your rating. Try again.");
    }
  }

  function renderResults() {
    const it = st.items[st.active], r = st.results[st.active], m = $('ppqMain');
    const head = `<h2 class="ppq-h">${esc(it.label)}</h2>` + story(it, r);
    if (!r || r.status === 'loading') { m.innerHTML = head + `<p class="ppq-hint">Searching the shop and the web…</p><div class="ppq-grid">${'<div class="ppq-card ppq-sk"><div class="ppq-pic"></div></div>'.repeat(6)}</div>`; return; }
    if (r.status === 'error') { m.innerHTML = head + `<div class="ppq-msg">${esc(r.msg)}</div><button type="button" class="ppq-btn" data-act="retry">Try again</button>` + sourceBlock(); return; }
    m.innerHTML = head + `
      <div class="ppq-own"><h3 class="ppq-sub">At PPOEESQUE</h3>${r.own.length ? `<div class="ppq-grid">${r.own.map(ownCard).join('')}</div>` : `<p class="ppq-hint">Nothing like this in the shop right now.</p>`}</div>
      <h3 class="ppq-sub">Across the web</h3>
      <p class="ppq-orig">${r.fastFashion === 'hide'
        ? `Originals only. Never fast-fashion copies${r.blocked > 0 ? `: we left out ${esc(r.blocked)} listing${r.blocked === 1 ? '' : 's'} from fast-fashion brands` : ''}.`
        : `Designers first. High-street brands come last${r.highStreet > 0 ? ', marked High street' : ''}.`}${r.shipsTo && place(r.shipsTo) ? ` Every listing here ships to ${esc(place(r.shipsTo))}.` : ''}</p>
      ${r.dealsError ? '<div class="ppq-msg">We couldn\'t reach the other shops just now. Try again in a minute.</div>' : `
      ${st.session.affiliate ? '<p class="ppq-hint ppq-small">We may earn a commission when you buy through some of these links.</p>' : ''}
      <div class="ppq-seg" id="ppqSeg" role="group" aria-label="Show"></div>
      <div class="ppq-filters">
        <label>Sort<select id="ppqSort"><option value="match">Best match</option><option value="off">Biggest discount</option><option value="low">Lowest price</option></select></label>
        <label>Price<select id="ppqMax"><option value="0">Any price</option>${priceSteps().map(v => `<option value="${v}">Under ${esc(money0(v, SHOW))}</option>`).join('')}</select></label>
        <label class="ppq-check"><input type="checkbox" id="ppqSale"> On sale only</label>
        ${r.highStreet > 0 && r.fastFashion !== 'hide' ? '<label class="ppq-check"><input type="checkbox" id="ppqHigh"> Hide high street</label>' : ''}
      </div>
      <div id="ppqDeals"></div>`}
      ${(r.links || []).length ? `<p class="ppq-more"><span>Search resale shops</span> ${r.links.filter(l => safeUrl(l.url)).map(l => `<a href="${esc(safeUrl(l.url))}" target="_blank" rel="noopener">${esc(l.name)}</a>`).join('')}</p>` : ''}
      ${rateBlock()}
      ${st.taste.on ? '' : '<p class="ppq-fyline"><span>Want pieces picked for you?</span> <button type="button" class="ppq-link" data-act="taste">Switch on taste learning</button></p>'}
      ${sourceBlock()}`;
    const sort = $('ppqSort');
    if (sort) { sort.value = st.sort; $('ppqMax').value = String(st.maxPrice); $('ppqSale').checked = st.saleOnly; if ($('ppqHigh')) $('ppqHigh').checked = st.hideHigh; renderDeals(); }
  }
  function renderDeals() {
    const r = st.results[st.active], box = $('ppqDeals');
    if (!box || !r || r.status !== 'done') return;
    let list = r.deals.filter(d => (!st.saleOnly || d.off > 0) && (!st.hideHigh || !d.highStreet) && (!st.maxPrice || (d.approx ?? d.price) <= st.maxPrice));
    if (st.sort === 'off') list = [...list].sort((a, b) => b.off - a.off);
    if (st.sort === 'low') list = [...list].sort((a, b) => (a.approx ?? a.price) - (b.approx ?? b.price));
    // Whatever the sort, high-street brands stay after the designers.
    list = [...list.filter(d => !d.highStreet), ...list.filter(d => d.highStreet)];
    const filtered = st.saleOnly || st.hideHigh || st.maxPrice > 0;
    const parts = SECTIONS.map(([k, title, groups]) => ({ k, title, ds: list.filter(d => groups.includes(d.group || 'more')) }));
    // The switch above the listings: All, New or Pre-owned, with how many of each.
    const seg = $('ppqSeg');
    if (seg) seg.innerHTML = [{ k: 'all', title: 'All', ds: list }, ...parts.filter(p => p.k !== 'more')]
      .map(p => `<button type="button" data-act="cond" data-c="${p.k}" aria-pressed="${st.cond === p.k}">${esc(p.title)} <span>${p.ds.length}</span></button>`).join('');
    // New and Pre-owned always get their heading, so it's clear when one of them found nothing.
    const shown = parts.filter(p => (st.cond === 'all' ? p.k !== 'more' || p.ds.length : p.k === st.cond));
    const lock = r.more > 0 ? `<article class="ppq-card ppq-lock"><div class="ppq-pic"><div><b>+${esc(r.more)} more</b><span>listings for members</span>${MEMBERSHIP ? `<a class="ppq-lock-cta" href="${esc(safeUrl(MEMBERSHIP) || '#')}">Become a member</a>` : ''}</div></div></article>` : '';
    const none = k => filtered ? 'None match these filters.'
      : k === 'pre' ? 'No pre-owned listings found for this piece. Try the resale shops below.'
      : 'No new listings found for this piece.';
    box.innerHTML = shown.map((p, n) => {
      const end = n === shown.length - 1 ? lock : '';
      return `<h4 class="ppq-group">${esc(p.title)} <span>${p.ds.length}</span></h4>`
        + (p.ds.length ? '' : `<p class="ppq-hint">${esc(none(p.k))}</p>`)
        + (p.ds.length || end ? `<div class="ppq-grid">${p.ds.map(dealCard).join('')}${end}</div>` : '');
    }).join('');
  }
  /* Saved, with price alerts on top: what got cheaper (the same listing, another shop, or pre-loved
     on PPOEESQUE), then the saved pieces with today's price when it dropped. */
  const ALERT_KIND = { drop: 'Price drop', cheaper: 'Cheaper elsewhere', preloved: 'Now pre-loved' };
  function alertRow(a) {
    const img = safeUrl(a.image), url = esc(safeUrl(a.url));
    const where = a.kind === 'preloved' ? 'On PPOEESQUE' : a.source ? `At ${a.source}` : '';
    return `<div class="ppq-srow ppq-arow">${img ? `<img src="${esc(img)}" alt="">` : '<span></span>'}<div>
      <p class="ppq-arow__k">${esc(ALERT_KIND[a.kind] || 'Price alert')}${a.fresh ? '<i>New</i>' : ''}</p>
      <h4><a href="${url}" target="_blank" rel="noopener sponsored">${esc(a.title)}</a></h4>
      <p class="ppq-price"><b>${esc(money(a.price, a.currency))}</b>${a.was ? ` <s>${esc(money(a.was, a.savedCurrency || a.currency))}</s>` : ''}</p>
      <p class="ppq-arow__m">${esc([where, when(a.at)].filter(Boolean).join(' · '))}</p></div>
      <a class="ppq-link" href="${url}" target="_blank" rel="noopener sponsored">View</a></div>`;
  }
  function savedRow(d) {
    const price = d.sold ? `<b class="ppq-sold">Sold out</b>`
      : d.now ? `<b>${esc(money(d.now, d.currency))}</b> <s>${esc(money(d.price, d.currency))}</s>`
      : `<b>${esc(money(d.price, d.currency))}</b>${d.was ? ` <s>${esc(money(d.was, d.currency))}</s>` : ''}`;
    return `<div class="ppq-srow">${safeUrl(d.image) ? `<img src="${esc(safeUrl(d.image))}" alt="">` : '<span></span>'}<div><h4><a href="${esc(safeUrl(d.url))}" target="_blank" rel="noopener sponsored">${esc(d.title)}</a></h4><p class="ppq-price">${price}</p></div><button type="button" class="ppq-link" data-act="unsave" data-id="${esc(d.id)}">Remove</button></div>`;
  }
  function renderSaved() {
    const rows = [...st.saved.values()], a = st.alerts, list = a.on && a.list ? a.list : [];
    const note = a.on ? 'We check your saved pieces every day.' : 'Price alerts are off.';
    const alerts = !rows.length && !list.length ? '' : `<h3 class="ppq-dsub">Price alerts</h3>${list.map(alertRow).join('')}
      ${a.on && a.list && !list.length ? '<p class="ppq-hint">No price drops yet.</p>' : ''}${a.err ? `<p class="ppq-hint">${esc(a.err)}</p>` : ''}
      <p class="ppq-alerts__note"><span>${esc(note)}</span><button type="button" class="ppq-link" data-act="alerts-switch">${a.on ? 'Turn off' : 'Turn on'}</button></p>${emailRow()}`;
    $('ppqSavedList').innerHTML = alerts + (rows.length ? `<h3 class="ppq-dsub">Saved pieces <span>${rows.length}</span></h3>${rows.map(savedRow).join('')}`
      : '<p class="ppq-hint">Nothing saved yet. Tap the heart on any listing to keep it here. If it gets cheaper, we tell you here.</p>');
  }
  // Price alert emails: offered once the email service is set up, to the shop account's own address.
  function emailRow() {
    const a = st.alerts, m = a.email || {}, address = m.address || EMAIL;
    if (!a.on || !m.ready || (!m.on && !address)) return '';
    return `<p class="ppq-alerts__note ppq-alerts__mail"><span>${m.on ? `Emails go to <b>${esc(address)}</b>, at most once a day.` : 'Get them by email too, at most once a day.'}</span>
      <button type="button" class="ppq-link" data-act="alerts-email">${m.on ? 'Stop emails' : 'Email me'}</button></p>`;
  }
  const alertsFrom = d => ({ on: !!d.on, fresh: 0, list: Array.isArray(d.alerts) ? d.alerts : [], err: '',
    email: d.email && typeof d.email.ready === 'boolean' ? d.email : st.alerts.email });
  async function alertsEmail() {
    const on = !(st.alerts.email && st.alerts.email.on);
    try {
      const d = await call('/api/alerts', { action: 'email', on, ...(on && EMAIL ? { email: EMAIL, emailSig: EMAIL_SIG } : {}) });
      st.alerts = alertsFrom(d);
      toast(on ? `We'll email ${st.alerts.email.address || 'you'} when a saved piece gets cheaper.` : "Emails stopped. Your alerts still show here.");
    } catch (e) {
      toast(['email_needed', 'email_check'].includes(e.message) ? 'Please sign in again to turn on emails.' : message(e));
    }
    if (!$('ppqDrawer').hidden && st.drawer === 'saved') renderSaved();
  }
  async function loadAlerts() {
    try {
      const d = await call('/api/alerts', { action: 'list' });
      st.alerts = alertsFrom(d);
    } catch (e) { st.alerts.err = st.alerts.list ? '' : message(e); }
    renderBar();
    if (!$('ppqDrawer').hidden && st.drawer === 'saved') renderSaved();
  }
  async function alertsSwitch() {
    const on = !st.alerts.on;
    try {
      const d = await call('/api/alerts', { action: 'switch', on, markSeen: false });
      st.alerts = alertsFrom(d);
      toast(on ? "Price alerts are on. We'll tell you when a saved piece gets cheaper." : 'Price alerts are off.');
    } catch (e) { toast(message(e)); }
    renderBar();
    if (!$('ppqDrawer').hidden && st.drawer === 'saved') renderSaved();
  }
  // Your requests: each piece asked for, with the offers that came in.
  const when = t => { try { return new Date(t).toLocaleDateString(LANG, { day: 'numeric', month: 'short' }); } catch { return ''; } };
  function offerRow(o) {
    const img = safeUrl(o.image), url = safeUrl(o.url);
    const line = [o.shop, o.price != null ? money(o.price, o.currency || SHOP_CURRENCY) : ''].filter(Boolean).join(' · ');
    return `<a class="ppq-offer" href="${esc(url || '#')}" target="_blank" rel="noopener">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<span class="ppq-offer__none" aria-hidden="true">${esc((o.shop || '?').slice(0, 1))}</span>`}
      <span class="ppq-offer__text"><b>${esc(o.title)}</b><small>${esc(line)}</small>${o.note ? `<em>“${esc(o.note)}”</em>` : ''}<u>View at ${esc(o.shop || 'the shop')}</u></span>${o.fresh ? '<i class="ppq-offer__new">New</i>' : ''}</a>`;
  }
  function renderRequests() {
    const box = $('ppqSavedList');
    if (!st.reqs) { box.innerHTML = '<p class="ppq-hint">Loading…</p>'; return; }
    const askBtn = '<button type="button" class="ppq-btn ppq-req__ask" data-act="ask">Ask for a piece</button>';
    if (!st.reqs.length) { box.innerHTML = `<p class="ppq-askform__lead">No requests yet. Looking for a piece? Ask for it: we look for it by hand, and the shops we work with can offer you theirs.</p>${askBtn}`; return; }
    box.innerHTML = askBtn + st.reqs.map(r => {
      const open = r.status === 'open', n = r.offers.length, pic = safeUrl(r.photo);
      return `<article class="ppq-req${open ? '' : ' ppq-req--closed'}">
        <div class="ppq-req__head">${pic ? `<img src="${esc(pic)}" alt="">` : ''}<div><h4>${esc(r.label)}</h4>
          <p class="ppq-hint">${esc([when(r.created), open ? 'Open' : 'Closed', r.budget ? `Budget: ${r.budget}` : ''].filter(Boolean).join(' · '))}</p>${r.note ? `<p class="ppq-req__note">“${esc(r.note)}”</p>` : ''}</div></div>
        ${n ? `<h5 class="ppq-req__sub">${n} offer${n === 1 ? '' : 's'}</h5>${r.offers.map(offerRow).join('')}` : `<p class="ppq-hint">${open ? "No offers yet. We're looking, and so can the shops we work with. New offers show up here." : 'Closed without offers.'}</p>`}
        ${open ? `<button type="button" class="ppq-link" data-act="req-close" data-id="${esc(r.id)}">${n ? 'Found it? Close this request' : 'Close this request'}</button>` : ''}
      </article>`;
    }).join('') + '<p class="ppq-hint">You buy from the shop itself, on its own website. A request stays open until you close it, for 45 days at most.</p>';
  }
  // Ask for a piece without searching first: what it is, a note and a budget.
  function renderAsk() {
    const box = $('ppqSavedList'), s = st.session || {};
    if (SOURCE_FOR === 'members' && !s.member) {
      box.innerHTML = `<p class="ppq-askform__lead">Members can ask for any piece. We look for it by hand, and the shops we work with can offer theirs.</p>${MEMBERSHIP ? `<a class="ppq-btn" href="${esc(safeUrl(MEMBERSHIP) || '#')}">Become a member</a>` : ''}`;
      return;
    }
    box.innerHTML = `<form class="ppq-askform" id="ppqAskForm" novalidate>
      <p class="ppq-askform__lead">Tell us the piece you're looking for. We look for it by hand, and the shops we work with can offer you theirs.</p>
      <label class="ppq-field"><span>What are you looking for?</span><input id="ppqAskLabel" type="text" maxlength="80" placeholder="Black tailored jacket, 1990s" autocomplete="off" enterkeyhint="next"></label>
      <label class="ppq-field"><span>Your note (optional)</span><textarea id="ppqAskNote" rows="3" maxlength="600" placeholder="Your size, the colour, the designer, the condition you'd accept"></textarea></label>
      <label class="ppq-field"><span>Your budget (optional)</span><input id="ppqAskBudget" type="text" maxlength="40" placeholder="Up to ${esc(money0(priceSteps()[1], SHOW))}" autocomplete="off"></label>
      <p class="ppq-askform__err" id="ppqAskErr" role="alert" hidden></p>
      <div class="ppq-row"><button type="submit" class="ppq-btn">Send request</button><button type="button" class="ppq-btn ppq-ghost" data-act="requests">Your requests</button></div>
      <p class="ppq-hint">Have a photo of it? Upload it in the finder first, then tap Ask for this piece under the piece. Shops find it faster with its picture.</p>
      <p class="ppq-hint">Free. PPOEESQUE and the shops we work with see your request. Shops never see your name or email. You buy from the shop itself.</p>
    </form>`;
  }
  const askError = e => e.message === 'too_many' ? `You have ${(e.data && e.data.max) || 5} requests open. Close one first, under Requests.` : e.message === 'slow_down' ? "You're asking very fast. Try again later." : e.message === 'login' || e.message === 'session' ? message(e) : "Your request couldn't be sent. Try again.";
  async function sendAsk() {
    if (asking) return;
    const val = id => String(($(id) || {}).value || '').trim();
    const label = val('ppqAskLabel').slice(0, 80), note = val('ppqAskNote').slice(0, 600), budget = val('ppqAskBudget').slice(0, 40);
    const err = $('ppqAskErr'), btn = root.querySelector('#ppqAskForm [type="submit"]');
    const fail = t => { err.textContent = t; err.hidden = false; };
    if (label.length < 3) { fail('Tell us what the piece is, in a few words.'); $('ppqAskLabel').focus(); return; }
    err.hidden = true;
    asking = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    let data;
    try { data = await call('/api/requests', { action: 'add', label, note, budget, country: COUNTRY, image: '' }); }
    catch (e) { asking = false; if (btn) { btn.disabled = false; btn.textContent = 'Send request'; } fail(askError(e)); return; }
    asking = false;
    setRequests(data);
    // The request is kept. A copy goes to the team's inbox the same way as a request made under a result.
    const text = ['A shopper asked for a piece (Ask our shops)', '', `Piece: ${label}`, 'Asked without a photo search.', ...(note ? ['', `Shopper's note: ${note}`] : []), ...(budget ? [`Budget: ${budget}`] : []),
      '', `Request ${data.id || ''}. Answer it on your private shops page, under Requests from shoppers: the shopper sees your answer on the site.`].join('\n');
    const done = () => { openDrawer('requests'); toast('Request sent. Offers show up under Requests.'); };
    if (!mailCopy(text, true, done)) done();
  }
  function setRequests(data) {
    if (Array.isArray(data.requests)) st.reqs = data.requests;
    if (data.news) st.reqNews = data.news;
    renderBar();
    if (!$('ppqDrawer').hidden && st.drawer === 'requests') renderRequests();
  }
  async function loadRequests() {
    try {
      const data = await call('/api/requests', { action: 'list' });
      setRequests(data);
      // Offers count as looked at once the list has been opened; the New marks stay until it is opened again.
      if (data.news && data.news.fresh > 0) call('/api/requests', { action: 'seen' }).then(d => { st.reqNews = d.news || st.reqNews; renderBar(); }).catch(() => {});
    } catch (e) {
      if (!st.reqs) $('ppqSavedList').innerHTML = `<p class="ppq-hint">${esc(message(e))}</p>`;
    }
  }
  async function closeRequest(id) {
    if (!window.confirm('Close this request? Shops stop seeing it and its picture is deleted. The offers you got stay here.')) return;
    try { setRequests(await call('/api/requests', { action: 'close', id })); toast('Request closed.'); }
    catch (e) { toast("Couldn't close that. Try again."); }
  }
  function render() { renderBar(); renderFrame(); renderItems(); renderMain(); }

  let tt;
  function toast(t) { const el = $('ppqToast'); el.textContent = t; el.classList.add('ppq-on'); clearTimeout(tt); tt = setTimeout(() => el.classList.remove('ppq-on'), 2800); }

  /* ---------- actions ---------- */
  let tick;
  async function onFile(file) {
    if (!st.session) { toast('One moment, the finder is still loading.'); return; }
    if (!st.session.loggedIn) { askToJoin(); return; }
    if (!file || !/^image\//.test(file.type)) { toast("That file isn't a photo. Try a JPG or PNG."); return; }
    if (st.view === 'detecting') return;
    if (st.session.left <= 0) { if (st.items.length) toast(`You've used this month's searches. You can search again on ${resetDay()}.`); else { st.view = 'limit'; render(); } return; }
    let img;
    try { img = await loadImage(file); } catch { st.photo = null; st.photoUrl = ''; st.items = []; st.err = "This photo can't be opened here. Try a JPG or PNG."; st.view = 'results'; render(); return; }
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
    st.photo = fit(img, w, h, 1280);
    st.photoUrl = st.photo.toDataURL('image/jpeg', 0.9);
    if (img.close) img.close();
    Object.assign(st, { items: [], results: {}, active: 0, err: '', view: 'detecting', t0: Date.now(), sourcing: -1, askNote: '', askBudget: '', askPic: false, sourced: [], searchId: '', rating: 0, rateNote: '', rateDraft: '' });
    render();
    tick = setInterval(() => { const el = $('ppqElapsed'); if (el) el.textContent = Math.round((Date.now() - st.t0) / 1000) + 's'; }, 1000);
    try {
      const data = await call('/api/detect', { image: b64(st.photo, 0.85), width: st.photo.width, height: st.photo.height });
      setSession(data);
      st.items = data.items.map(it => ({ ...it, thumb: crop(it.box, 120).toDataURL('image/jpeg', 0.8) }));
      if (st.items.length) st.searchId = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      if (!st.items.length) st.err = (data.note ? data.note + ' ' : '') + "We couldn't pick out any clothing, shoes or bags in this photo. Try a clearer photo of the outfit.";
      st.view = 'results';
    } catch (e) {
      if (e.status === 402) { setSession(e.data || {}); st.view = 'limit'; }
      else if (e.message === 'login') st.view = 'login';
      else { st.err = message(e); st.view = 'results'; }
    }
    clearInterval(tick);
    render();
    if (st.items.length) search(0);
  }
  /* Paste a link: the server gets the picture behind an Instagram, TikTok or Pinterest post or a
     shop page, and it is searched like an uploaded photo (it uses one search, as a photo does). */
  function linkMsg(text) { const el = $('ppqLinkMsg'); el.textContent = text; el.hidden = !text; }
  function linkError(e) {
    const site = (e.data && e.data.site) || '';
    if (e.message === 'blocked') return `${site || 'This site'} didn't share the picture with us. Take a screenshot and upload it instead.`;
    if (e.message === 'no_image') return "We couldn't find a picture at that link. Take a screenshot and upload it instead.";
    if (e.message === 'not_found') return "That link doesn't open. Check it and try again.";
    if (e.message === 'link') return "That doesn't look like a link. Tap Share on the post, then Copy link, and paste it here.";
    if (e.message === 'too_big') return 'That picture is too large. Take a screenshot and upload it instead.';
    if (e.message === 'fetch') return "We couldn't open that link right now. Try again, or upload a screenshot.";
    return message(e);
  }
  function dataBlob(uri) {
    const m = /^data:(image\/[\w+.-]+);base64,(.+)$/.exec(uri || '');
    if (!m) throw new Error('image');
    const bin = atob(m[2]), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: m[1] });
  }
  async function fromLink(raw) {
    const url = String(raw || '').trim();
    if (!st.session) { toast('One moment, the finder is still loading.'); return; }
    if (!st.session.loggedIn) { askToJoin(); return; }
    if (!url) { linkMsg('Paste a link to a post or a shop page first.'); $('ppqLinkIn').focus(); return; }
    if (usedUp()) { if (st.items.length) toast(`You've used this month's searches. You can search again on ${resetDay()}.`); else { st.view = 'limit'; render(); } return; }
    if (st.linkBusy || st.view === 'detecting') return;
    st.linkBusy = true; $('ppqLinkBtn').disabled = true;
    linkMsg('Getting the picture…');
    try {
      const d = await call('/api/from-link', { url });
      const blob = dataBlob(d.image);
      st.linkBusy = false; $('ppqLinkBtn').disabled = false;
      linkMsg(''); $('ppqLinkIn').value = '';
      await onFile(new File([blob], 'link', { type: blob.type }));
    } catch (e) {
      st.linkBusy = false; $('ppqLinkBtn').disabled = false;
      if (e.message === 'login') { linkMsg(''); askToJoin(); return; }
      linkMsg(linkError(e));
    }
  }
  async function search(i, again) {
    const it = st.items[i];
    if (!it) return;
    if (!st.photo) { if (st.photoUrl) setTimeout(() => search(i, again), 200); return; } // the photo is still loading after a reload
    const r = st.results[i];
    if (r && (r.status === 'loading' || (r.status === 'done' && !again))) return;
    st.results[i] = { status: 'loading' };
    if (i === st.active) renderMain();
    renderItems();
    try {
      const data = await call('/api/search', { item: { category: it.category, color: it.color, hex: it.hex, pattern: it.pattern, styles: it.styles, gender: it.gender }, label: it.label, designer: it.designer || '', country: COUNTRY, image: b64(crop(it.box, 800), 0.85) });
      st.results[i] = { status: 'done', ...data };
    } catch (e) {
      st.results[i] = { status: 'error', msg: message(e) };
    }
    if (i === st.active) renderMain();
    renderItems();
  }
  async function toggleSave(id) {
    const r = st.results[st.active];
    const found = (r && r.deals || []).find(d => d.id === id);
    const deal = found || st.fy.pieces.find(d => d.id === id) || st.saved.get(id);
    if (!deal) return;
    const adding = !st.saved.has(id);
    // The piece a listing was found for says more about the shopper's taste than its title does.
    const it = found ? st.items[st.active] : null;
    const item = it ? { category: it.category, color: it.color, hex: it.hex, pattern: it.pattern, styles: it.styles, gender: it.gender } : undefined;
    if (adding) st.saved.set(id, deal); else st.saved.delete(id);
    renderBar(); renderDeals(); paintForYou(); if (!$('ppqDrawer').hidden && st.drawer === 'saved') renderSaved();
    try {
      const data = await call('/api/saved', adding ? { action: 'add', deal, item } : { action: 'remove', id });
      st.saved = new Map(data.saved.map(d => [d.id, d]));
      if (adding) toast(st.alerts.on ? "Saved. We'll tell you if it gets cheaper." : 'Saved');
    } catch (e) {
      if (adding) st.saved.delete(id); else st.saved.set(id, deal);
      toast(e.message === 'too_many' ? 'Your saved list is full. Remove a few first.' : "Couldn't save that. Try again.");
    }
    renderBar(); renderDeals(); paintForYou(); if (!$('ppqDrawer').hidden && st.drawer === 'saved') renderSaved();
  }

  /* ---------- taste learning ----------
     With the shopper's yes, the finder learns what they like from the pieces they search, save and
     open, and picks pieces for them. "Your taste" shows what it learnt and lets them change it or
     switch it off, which deletes it. Words only: no photo is kept. */
  const cap = s => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const BUDGETS = [100, 250, 500, 1000, 2500];
  async function tasteCall(body) {
    const data = await call('/api/taste', { country: COUNTRY, ...body });
    if (data.taste) {
      if ('mine' in data.taste || !data.taste.on) st.tasteCard = data.taste;
      st.taste = { on: !!data.taste.on, ready: !!data.taste.ready, points: data.taste.points || 0, need: data.taste.need || 5 };
    }
    if (data.options) st.tasteOpts = data.options;
    return data;
  }
  async function loadTaste() {
    st.tasteErr = '';
    try { await tasteCall({ action: 'get' }); } catch (e) { st.tasteErr = message(e); }
    if (st.drawer === 'taste') renderTaste();
    paintForYou();
    loadForYou();
  }
  async function loadForYou(again) {
    if (!st.taste.on || !st.taste.ready) return;
    if (st.fy.status === 'loading' || (st.fy.status === 'done' && !again)) return;
    st.fy = { status: 'loading', pieces: st.fy.pieces };
    paintForYou();
    try { const d = await tasteCall({ action: 'foryou' }); st.fy = { status: 'done', pieces: Array.isArray(d.pieces) ? d.pieces : [] }; }
    catch { st.fy = { status: 'error', pieces: [] }; }
    paintForYou();
  }
  // A piece picked for the shopper, with the reason it was picked.
  function fyCard(d) {
    const on = st.saved.has(d.id), img = safeUrl(d.image), url = esc(safeUrl(d.url));
    return `<article class="ppq-card"><a class="ppq-pic" href="${url}" target="_blank" rel="noopener sponsored" data-open="${esc(d.id)}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}${d.off > 0 ? `<span class="ppq-off">-${esc(d.off)}%</span>` : ''}</a>
      <button type="button" class="ppq-save" data-act="save" data-id="${esc(d.id)}" aria-pressed="${on}" aria-label="${on ? 'Remove from saved' : 'Save'}">${heart}</button>
      <p class="ppq-meta">${esc([d.sponsored ? 'Sponsored' : '', d.condition, d.source].filter(Boolean).join(' · '))}</p>
      <h4><a href="${url}" target="_blank" rel="noopener sponsored" data-open="${esc(d.id)}">${esc([d.designer, d.title].filter(Boolean).join(' '))}</a></h4>
      <p class="ppq-price"><b>${esc(money(d.price, d.currency))}</b>${d.was ? ` <s>${esc(money(d.was, d.currency))}</s>` : ''}</p>
      ${d.why ? `<p class="ppq-because">${esc(d.why)}</p>` : ''}</article>`;
  }
  const skeleton = n => '<div class="ppq-card ppq-sk"><div class="ppq-pic"></div></div>'.repeat(n);
  // "For you" in two places: on the card, and in a row on the page (an element with data-ppq-foryou).
  function paintForYou() {
    const t = st.taste, f = st.fy, s = st.session;
    const inCard = root.querySelector('#ppqFyCard');
    if (inCard) {
      inCard.innerHTML = !t.ready ? ''
        : f.status === 'loading' && !f.pieces.length ? `<h3 class="ppq-sub">For you</h3><div class="ppq-grid">${skeleton(4)}</div>`
        : f.pieces.length ? `<h3 class="ppq-sub">For you</h3><div class="ppq-grid">${f.pieces.slice(0, 6).map(fyCard).join('')}</div>`
        : f.status === 'done' ? '<h3 class="ppq-sub">For you</h3><p class="ppq-hint">Nothing to show right now. Add a designer you like below, or check back soon.</p>' : '';
    }
    document.querySelectorAll('[data-ppq-foryou]').forEach(el => {
      if (root.contains(el)) return;
      el.classList.add('ppq', 'ppq-fy');
      let html = '';
      if (s && s.loggedIn) {
        if (!t.on) html = `<div class="ppq-fy__invite"><p><b>Pieces picked for you.</b> Switch on taste learning and we learn what you like as you search.</p><button type="button" class="ppq-btn ppq-ghost" data-ppq-taste>See how it works</button></div>`;
        else if (!t.ready) html = `<div class="ppq-fy__invite"><p><b>Learning your taste: ${esc(t.points)} of ${esc(t.need)}.</b> Search, save or open a few more pieces, or tell us what you like.</p><button type="button" class="ppq-btn ppq-ghost" data-ppq-taste>Your taste</button></div>`;
        else if (f.pieces.length || f.status === 'loading' || f.status === 'idle') html = `<div class="ppq-fy__head"><h2 class="ppq-fy__title">For you</h2><p class="ppq-hint">Picked from what you search, save and open.</p><button type="button" class="ppq-link" data-ppq-taste>Your taste</button></div>
          <div class="ppq-fy__row">${f.pieces.length ? f.pieces.map(fyCard).join('') : skeleton(5)}</div>`;
      }
      el.innerHTML = html;
      el.hidden = !html;
    });
  }
  const tasteRow = (label, text) => (text ? `<div class="ppq-taste__row"><dt>${esc(label)}</dt><dd>${esc(text)}</dd></div>` : '');
  function renderTaste() {
    const box = $('ppqSavedList'), t = st.tasteCard, o = st.tasteOpts;
    // The card is drawn again after every tap, so remember which control had the keyboard's focus.
    const was = document.activeElement, held = was && box.contains(was) ? { id: was.id, act: was.dataset.act, k: was.dataset.k, v: was.dataset.v } : null;
    const refocus = () => {
      if (!held) return;
      const same = held.id ? box.querySelector('#' + held.id) : [...box.querySelectorAll('[data-act]')].find(el => el.dataset.act === held.act && el.dataset.k === held.k && el.dataset.v === held.v);
      const el = same || (held.k === 'designers' ? box.querySelector('#ppqTasteDesigner') : null) || root.querySelector('#ppqDrawer .ppq-x');
      if (el) el.focus({ preventScroll: true });
    };
    if (!t || (t.on && !o)) { box.innerHTML = `<p class="ppq-hint">${esc(st.tasteErr || 'Loading…')}</p>`; return; }
    if (!t.on) {
      box.innerHTML = `<div class="ppq-taste">
        <p class="ppq-taste__lead">Let us learn what you like, and we pick pieces for you.</p>
        <ul class="ppq-taste__list"><li>We learn from the pieces you search, save and open.</li><li>We keep words, like “black blazer” and the designers you like. Never your photos.</li><li>Switch it off any time and we delete what we learnt.</li></ul>
        <button type="button" class="ppq-btn" data-act="taste-on">Switch on taste learning</button></div>`;
      refocus();
      return;
    }
    const m = t.mine;
    const pills = (k, all, on) => `<div class="ppq-pills">${all.map(x => `<button type="button" class="ppq-pill" data-act="taste-pick" data-k="${k}" data-v="${esc(x)}" aria-pressed="${on.includes(x)}">${esc(k === 'designers' ? x : cap(x))}</button>`).join('')}</div>`;
    const seg = (k, cur, opts) => `<div class="ppq-seg ppq-taste__seg" role="group">${opts.map(([v, label]) => `<button type="button" data-act="taste-one" data-k="${k}" data-v="${v}" aria-pressed="${(cur || '') === v}">${label}</button>`).join('')}</div>`;
    const learnt = [tasteRow('Designers', t.designers.join(', ')), tasteRow('Pieces', t.cats.map(c => c.label).join(', ')), tasteRow('Colours', t.colors.map(cap).join(', ')),
      tasteRow('Styles', t.styles.map(cap).join(', ')), tasteRow('Mostly', t.cond === 'preloved' ? 'Pre-owned' : t.cond === 'new' ? 'New' : ''), tasteRow('For', t.who ? cap(t.who) : ''),
      tasteRow(m.budget ? 'Up to' : 'Around', t.price ? money0(t.price, SHOP_CURRENCY) + (m.budget ? '' : ' a piece') : '')].join('');
    const ask = st.tasteAsk;
    box.innerHTML = `<div class="ppq-taste">
      ${t.ready ? '' : `<p class="ppq-taste__lead">Learning your taste: ${esc(t.points)} of ${esc(t.need)}.</p><p class="ppq-hint">Search, save or open a few more pieces, or tell us what you like below.</p>`}
      ${learnt ? `<h3 class="ppq-sub">Your taste so far</h3><dl class="ppq-taste__dl">${learnt}</dl>` : ''}
      <div id="ppqFyCard"></div>
      <h3 class="ppq-sub">Tell us yourself</h3>
      <p class="ppq-taste__q">Styles you like</p>${pills('styles', o.styles, m.styles)}
      <p class="ppq-taste__q">Colours you wear</p>${pills('colors', o.colors, m.colors)}
      <p class="ppq-taste__q">Designers you like</p>${m.designers.length ? pills('designers', m.designers, m.designers) : ''}
      <label class="ppq-taste__pick"><span class="ppq-vh">Add a designer</span><select id="ppqTasteDesigner"><option value="">Add a designer</option>${o.designers.filter(d => !m.designers.includes(d)).map(d => `<option>${esc(d)}</option>`).join('')}</select></label>
      <p class="ppq-taste__q">New or pre-owned</p>${seg('cond', m.cond, [['', 'Both'], ['new', 'New'], ['preloved', 'Pre-owned']])}
      <p class="ppq-taste__q">Pieces for</p>${seg('who', m.who, [['', 'Everyone'], ['women', 'Women'], ['men', 'Men']])}
      <p class="ppq-taste__q">Most you would pay for one piece</p>
      <label class="ppq-taste__pick"><span class="ppq-vh">Budget</span><select id="ppqTasteBudget"><option value="0">Any price</option>${BUDGETS.map(b => `<option value="${b}"${m.budget === b ? ' selected' : ''}>${esc(money0(b, SHOP_CURRENCY))}</option>`).join('')}</select></label>
      ${ask ? `<div class="ppq-taste__ask"><p>${ask === 'off' ? 'Switch off and delete what we learnt?' : 'Delete what we learnt and start again?'}</p><div class="ppq-row"><button type="button" class="ppq-btn" data-act="${ask === 'off' ? 'taste-off-yes' : 'taste-reset-yes'}">Yes, delete</button><button type="button" class="ppq-btn ppq-ghost" data-act="taste-keep">Keep it</button></div></div>`
        : `<div class="ppq-taste__end"><button type="button" class="ppq-link" data-act="taste-reset">Start again</button><button type="button" class="ppq-link" data-act="taste-off">Switch off and delete</button></div>`}
      <p class="ppq-hint">We keep words, never your photos. Switching off deletes what we learnt.</p></div>`;
    paintForYou();
    refocus();
  }
  // What the shopper sets by hand is saved as they tap, then the picks are loaded again.
  let mineTimer = 0, mineSeq = 0;
  function setMine(change) {
    const t = st.tasteCard;
    if (!t || !t.on) return;
    change(t.mine);
    renderTaste();
    clearTimeout(mineTimer);
    const seq = ++mineSeq, mine = t.mine;
    mineTimer = setTimeout(async () => {
      try {
        await tasteCall({ action: 'set', mine });
        // A tap made while this was saving stays on screen; its own save follows.
        if (seq !== mineSeq && st.tasteCard && st.tasteCard.on) st.tasteCard.mine = mine;
        st.fy = { status: 'idle', pieces: [] };
      } catch { toast("Couldn't save that. Try again."); }
      if (seq !== mineSeq) return;
      if (st.drawer === 'taste' && !$('ppqDrawer').hidden) renderTaste();
      paintForYou();
      loadForYou(true);
    }, 700);
  }
  async function tasteSwitch(action) {
    st.tasteAsk = '';
    try {
      await tasteCall({ action });
      st.fy = { status: 'idle', pieces: [] };
      toast(action === 'on' ? 'Taste learning is on' : action === 'off' ? 'Switched off and deleted' : 'Started again');
    } catch (e) { toast(message(e)); }
    if (st.drawer === 'taste') renderTaste();
    renderMain();
    paintForYou();
  }
  // Opening a listing at its shop says the shopper likes it. Only sent while the switch is on.
  function noteOpen(e) {
    const a = e.target.closest && e.target.closest('a[data-open]');
    if (!a || !st.taste.on || !(root.contains(a) || a.closest('.ppq-fy'))) return;
    const id = a.dataset.open, r = st.results[st.active];
    const found = ((r && r.deals) || []).find(d => d.id === id);
    const d = found || st.fy.pieces.find(x => x.id === id);
    if (!d) return;
    const it = found ? st.items[st.active] : null;
    fetch(API + '/api/taste', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN },
      body: JSON.stringify({ action: 'open', deal: { title: d.title, source: d.source, price: d.price, currency: d.currency, condition: d.condition, group: d.group, preloved: d.preloved, designer: d.designer },
        item: it ? { category: it.category, color: it.color, hex: it.hex, pattern: it.pattern, styles: it.styles, gender: it.gender } : undefined }) }).catch(() => {});
  }
  document.addEventListener('click', noteOpen, true);
  document.addEventListener('auxclick', noteOpen, true);
  // Outside the finder: "Your taste" buttons, and the hearts in the "For you" row on the page.
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-ppq-taste]');
    if (t && !root.contains(t)) { e.preventDefault(); if (st.session && st.session.loggedIn) openDrawer('taste'); else if (st.session) askToJoin(); return; }
    const h = e.target.closest && e.target.closest('.ppq-fy [data-act="save"]');
    if (h && !root.contains(h)) toggleSave(h.dataset.id);
  });

  /* ---------- "Ask our shops" ---------- */
  // The copy for the team's inbox, sent through the shop's contact form.
  function sourceText(note, budget, id) {
    const it = st.items[st.active], r = st.results[st.active] || {};
    const abs = u => { try { return new URL(u, location.origin).href; } catch { return ''; } };
    const lines = ['A shopper asked for a piece (Ask our shops)', '', `Piece: ${it.label}`];
    if (likely(it)) lines.push(`Likely: ${likely(it)} (the finder's guess, it can be wrong)`);
    if (it.price && it.price.low > 0) lines.push(`Rough pre-loved price guide: ${money0(it.price.low, SHOP_CURRENCY)}–${money0(it.price.high, SHOP_CURRENCY)}`); // for the shop team, in euros
    lines.push(`Details: ${pieceDetails(it)}`);
    if (note) lines.push('', `Shopper's note: ${note}`);
    if (budget) lines.push(`Budget: ${budget}`);
    const finds = [...(r.own || []).map(p => `${p.title} (at PPOEESQUE) ${abs(p.url)}`), ...(r.deals || []).slice(0, 3).map(d => `${d.title} (${d.source}, ${money(d.price, d.currency)}) ${d.url}`)];
    if (finds.length) lines.push('', 'Closest finds so far:', ...finds.map(f => '- ' + f));
    lines.push('', `Request ${id || ''}. Answer it on your private shops page, under Requests from shoppers: the shopper sees your answer on the site.`);
    return lines.join('\n');
  }
  const pieceDetails = it => [it.category, it.color, it.pattern, (it.styles || []).join(', '), it.gender].filter(Boolean).join(' · ');
  function keepState(showRequests) {
    const results = {};
    for (const [i, r] of Object.entries(st.results)) if (r.status === 'done') results[i] = r;
    try { sessionStorage.setItem(KEEP, JSON.stringify({ at: Date.now(), photoUrl: st.photoUrl, items: st.items, results, active: st.active, sourcing: st.sourcing, sourced: st.sourced, searchId: st.searchId, rating: st.rating, rateNote: st.rateNote, showRequests: !!showRequests })); } catch { /* storage full or off: the request still goes */ }
  }
  let asking = false;
  // A copy of a new request goes to the team's inbox as a normal form post, so Shopify's spam check can
  // run: the page reloads and the finder picks up where it was. The request itself is already kept, so
  // if the page still hasn't left after a few seconds (a blocked spam check, say), carry on without it.
  function mailCopy(text, showRequests, done) {
    const f = SOURCE_FORM, body = f && f.querySelector('[name="contact[body]"]');
    if (!body) return false;
    body.value = text;
    keepState(showRequests);
    setTimeout(done, 5000);
    try { if (f.requestSubmit) f.requestSubmit(); else f.submit(); } catch { /* the timer above carries on */ }
    return true;
  }
  async function sendSource() {
    if (asking) return;
    const i = st.active, it = st.items[i];
    if (!it) return;
    const note = String(st.askNote || '').trim().slice(0, 600), budget = String(st.askBudget || '').trim().slice(0, 40);
    const btn = root.querySelector('[data-act="source-send"]');
    asking = true;
    if (btn) { btn.disabled = true; btn.textContent = 'Sending…'; }
    let data;
    try {
      data = await call('/api/requests', { action: 'add', label: it.label, details: pieceDetails(it), likely: likely(it), note, budget, country: COUNTRY,
        image: st.askPic && st.photo ? b64(crop(it.box, 640), 0.8) : '' });
    } catch (e) {
      asking = false;
      if (btn) { btn.disabled = false; btn.textContent = 'Send request'; }
      toast(askError(e));
      return;
    }
    asking = false;
    st.sourced.push(i); st.sourcing = -1; st.askNote = ''; st.askBudget = ''; st.askPic = false;
    setRequests(data);
    // The request is kept. A copy goes to the team's inbox.
    const done = () => { renderMain(); toast('Request sent. Offers show up under Requests.'); };
    if (!mailCopy(sourceText(note, budget, data.id), false, done)) done();
  }
  // After the request: put the photo and results back, and confirm.
  function restoreState() {
    const sent = !!(SOURCE_FORM && SOURCE_FORM.querySelector('[data-ppq-sent]'));
    const failed = !!(SOURCE_FORM && SOURCE_FORM.querySelector('[data-ppq-error]'));
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(KEEP) || 'null'); sessionStorage.removeItem(KEEP); } catch { /* nothing kept */ }
    if (sent || failed) {
      try {
        const u = new URL(location.href);
        u.searchParams.delete('contact_posted');
        if (/^#(ppq-source-form|contact_form)/.test(u.hash)) u.hash = '';
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      } catch { /* keep the address */ }
    }
    if (saved && Date.now() - saved.at < 30 * 60_000 && saved.photoUrl && Array.isArray(saved.items) && (sent || failed)) {
      Object.assign(st, { photoUrl: saved.photoUrl, items: saved.items, results: saved.results || {}, active: saved.active || 0, sourced: saved.sourced || [], sourcing: saved.sourcing, searchId: saved.searchId || '', rating: saved.rating || 0, rateNote: saved.rateNote || '' });
      st.sourcing = -1;
      const img = new Image();
      img.onload = () => { st.photo = fit(img, img.naturalWidth, img.naturalHeight, 1280); };
      img.onerror = () => { st.photoUrl = ''; renderFrame(); };
      img.src = st.photoUrl;
    }
    // The request itself is already kept by the server, whether or not the copy reached the inbox.
    if (sent || failed) toast('Request sent. Offers show up under Requests.');
    // Asked from the form: show the request where its offers will appear.
    if ((sent || failed) && saved && saved.showRequests && Date.now() - saved.at < 30 * 60_000) openDrawer('requests');
  }

  let lastFocus = null;
  function openDrawer(kind) {
    st.drawer = kind;
    $('ppqSavedTitle').textContent = kind === 'requests' ? 'Your requests' : kind === 'ask' ? 'Ask for a piece' : kind === 'taste' ? 'Your taste' : 'Saved';
    if (kind === 'requests') { renderRequests(); loadRequests(); } else if (kind === 'ask') renderAsk(); else if (kind === 'taste') { st.tasteAsk = ''; renderTaste(); loadTaste(); } else { renderSaved(); loadAlerts(); }
    const was = $('ppqDrawer').hidden;
    $('ppqDrawer').hidden = false;
    if (was) lastFocus = document.activeElement !== document.body ? document.activeElement : lastFocus;
    root.querySelector('.ppq-panel').scrollTop = 0;
    root.querySelector('.ppq-x').focus();
  }
  const openSaved = () => openDrawer('saved');
  function closeSaved() { $('ppqDrawer').hidden = true; if (lastFocus) lastFocus.focus(); }

  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || !root.contains(b)) { if (e.target.id === 'ppqDrawer') closeSaved(); return; }
    const a = b.dataset.act;
    if (a === 'cond') { st.cond = b.dataset.c; renderDeals(); return; }
    if (a === 'upload') { if (!st.session) toast('One moment, the finder is still loading.'); else if (!st.session.loggedIn) askToJoin(); else if (usedUp()) { if (!st.items.length) { st.view = 'limit'; render(); } } else $('ppqFile').click(); }
    else if (a === 'pick') { st.active = Number(b.dataset.i); renderItems(); renderMain(); search(st.active); if (innerWidth < 900) $('ppqMain').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); }
    else if (a === 'join') askToJoin();
    else if (a === 'how') { setHow(Number(b.dataset.n)); howTick(); }
    else if (a === 'retry') search(st.active, true);
    else if (a === 'source-open') { st.sourcing = st.active; st.askPic = false; renderMain(); const t = $('ppqSourceNote'); if (t) t.focus(); }
    else if (a === 'source-close') { st.sourcing = -1; renderMain(); }
    else if (a === 'source-send') sendSource();
    else if (a === 'rate') { st.rating = Number(b.dataset.n); if (st.rateNote !== 'sent') st.rateNote = 'open'; renderMain(); sendRating(''); const n = root.querySelector(`[data-act="rate"][data-n="${st.rating}"]`); if (n) n.focus(); }
    else if (a === 'rate-note') { const note = String(($('ppqRateNote') || {}).value || '').trim().slice(0, 500); if (note) sendRating(note); else { st.rateNote = 'sent'; renderMain(); } }
    else if (a === 'save' || a === 'unsave') toggleSave(b.dataset.id);
    else if (a === 'saved') openSaved();
    else if (a === 'alerts-switch') alertsSwitch();
    else if (a === 'alerts-email') alertsEmail();
    else if (a === 'requests') openDrawer('requests');
    else if (a === 'ask') openDrawer('ask');
    else if (a === 'req-close') closeRequest(b.dataset.id);
    else if (a === 'taste') openDrawer('taste');
    else if (a === 'taste-on') tasteSwitch('on');
    else if (a === 'taste-off' || a === 'taste-reset') { st.tasteAsk = a === 'taste-off' ? 'off' : 'reset'; renderTaste(); const y = root.querySelector('.ppq-taste__ask .ppq-btn'); if (y) y.focus(); }
    else if (a === 'taste-keep') { st.tasteAsk = ''; renderTaste(); }
    else if (a === 'taste-off-yes') tasteSwitch('off');
    else if (a === 'taste-reset-yes') tasteSwitch('reset');
    else if (a === 'taste-pick') { const k = b.dataset.k, v = b.dataset.v; setMine(m => { m[k] = m[k].includes(v) ? m[k].filter(x => x !== v) : [...m[k], v]; }); }
    else if (a === 'taste-one') { const k = b.dataset.k, v = b.dataset.v; setMine(m => { m[k] = v; }); }
    else if (a === 'close') closeSaved();
  });
  // "Upload a photo" buttons elsewhere on the page (such as the one on the homepage photo) carry
  // data-ppq-upload: they open the photo picker, or the sign-up popup for visitors who aren't signed in.
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-ppq-upload]');
    if (!t || root.contains(t) || !st.session) return;
    e.preventDefault();
    if (!st.session.loggedIn) { askToJoin(); return; }
    root.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    if (st.session.left > 0 && st.view !== 'detecting') $('ppqFile').click();
    else if (st.session.left <= 0 && !st.items.length) { st.view = 'limit'; render(); }
  });
  // "Ask for a piece" buttons elsewhere on the page carry data-ppq-ask: they open the request form,
  // or the sign-up popup for visitors who aren't signed in.
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('[data-ppq-ask]');
    if (!t || root.contains(t)) return;
    e.preventDefault();
    if (!st.session) { toast('One moment, the finder is still loading.'); return; }
    if (!st.session.loggedIn) { askToJoin('ask'); return; }
    openDrawer('ask');
  });
  root.addEventListener('submit', e => {
    if (e.target.id === 'ppqAskForm') { e.preventDefault(); sendAsk(); }
    else if (e.target.id === 'ppqLinkForm') { e.preventDefault(); fromLink($('ppqLinkIn').value); }
  });
  root.addEventListener('input', e => { if (e.target.id === 'ppqAskLabel' && $('ppqAskErr')) $('ppqAskErr').hidden = true; });
  root.addEventListener('change', e => {
    if (e.target.id === 'ppqFile') { onFile(e.target.files[0]); e.target.value = ''; }
    else if (e.target.id === 'ppqSort') { st.sort = e.target.value; renderDeals(); }
    else if (e.target.id === 'ppqMax') { st.maxPrice = Number(e.target.value); renderDeals(); }
    else if (e.target.id === 'ppqSale') { st.saleOnly = e.target.checked; renderDeals(); }
    else if (e.target.id === 'ppqHigh') { st.hideHigh = e.target.checked; renderDeals(); }
    else if (e.target.id === 'ppqSourcePic') st.askPic = e.target.checked;
    else if (e.target.id === 'ppqTasteDesigner') { const v = e.target.value; if (v) setMine(m => { if (!m.designers.includes(v)) m.designers = [...m.designers, v]; }); }
    else if (e.target.id === 'ppqTasteBudget') { const v = Number(e.target.value) || 0; setMine(m => { m.budget = v; }); }
  });
  root.addEventListener('input', e => {
    if (e.target.id === 'ppqRateNote') st.rateDraft = e.target.value;
    else if (e.target.id === 'ppqSourceNote') st.askNote = e.target.value;
    else if (e.target.id === 'ppqSourceBudget') st.askBudget = e.target.value;
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('ppqDrawer').hidden) closeSaved(); });
  const side = $('ppqSide');
  side.addEventListener('dragover', e => { e.preventDefault(); side.classList.add('ppq-drag'); });
  side.addEventListener('dragleave', e => { if (!side.contains(e.relatedTarget)) side.classList.remove('ppq-drag'); });
  side.addEventListener('drop', e => { e.preventDefault(); side.classList.remove('ppq-drag'); onFile(e.dataTransfer.files[0]); });
  document.addEventListener('paste', e => {
    const f = [...(e.clipboardData ? e.clipboardData.files : [])].find(x => /^image\//.test(x.type));
    if (f) { onFile(f); return; }
    // A pasted link: in the link box it searches at once; elsewhere on the page too, unless the
    // shopper is typing in another box.
    const text = String((e.clipboardData && e.clipboardData.getData('text/plain')) || '').trim();
    if (!/^(https?:\/\/)?[\w-]+(\.[\w-]+)+\/\S*$/i.test(text) || text.length > 2000) return;
    const t = e.target, typing = t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
    if (t && t.id === 'ppqLinkIn') { e.preventDefault(); t.value = text; fromLink(text); }
    else if (!typing) fromLink(text);
  });

  // Without its own How it works, the finder is one column while the right-hand side is empty.
  if (!SHOW_HOW) {
    const main = $('ppqMain'), box = root.querySelector('.ppq');
    const solo = () => box.classList.toggle('ppq--solo', !main.childElementCount && !main.textContent.trim());
    new MutationObserver(solo).observe(main, { childList: true });
    solo();
  }
  restoreState();
  render();
  howTick();
  // The average rating, once enough shoppers have rated: shown above How it works.
  fetch(API + '/api/rating-summary').then(r => (r.ok ? r.json() : null)).then(d => {
    if (d && typeof d.avg === 'number' && d.count > 0) {
      st.rated = d;
      if (!SHOW_HOW) { const el = $('ppqRated'); el.innerHTML = `<b>${esc(d.avg.toFixed(1))}</b> out of 5 <span>from ${esc(d.count)} rating${d.count === 1 ? '' : 's'} by shoppers</span>`; el.hidden = false; }
      else if (!st.items.length && st.view !== 'detecting') renderMain();
    }
  }).catch(() => {});
  call('/api/session', { country: COUNTRY }).then(data => {
    setSession(data);
    st.view = data.loggedIn ? (data.left > 0 || st.items.length ? 'results' : 'limit') : 'login';
    render();
    welcomeBack();
    // Saved pieces that got cheaper since the last visit.
    // The "See your saved pieces" button in a price alert email opens Saved straight away.
    if (location.hash === '#saved' && data.loggedIn) {
      history.replaceState(null, '', location.pathname + location.search);
      openSaved();
    } else if (st.alerts.on && st.alerts.fresh > 0) setTimeout(() => toast(`${st.alerts.fresh === 1 ? 'A new price drop' : `${st.alerts.fresh} new price drops`} on your saved pieces. Open Saved to see.`), 900);
    // The "For you" row on the page loads when the shopper scrolls near it.
    paintForYou();
    const row = [...document.querySelectorAll('[data-ppq-foryou]')].find(el => !root.contains(el));
    if (row && st.taste.ready) {
      if ('IntersectionObserver' in window) { const io = new IntersectionObserver(list => { if (list.some(x => x.isIntersecting)) { io.disconnect(); loadForYou(); } }, { rootMargin: '600px 0px' }); io.observe(row); }
      else loadForYou();
    }
  }).catch(e => {
    st.err = e.status === 401 ? 'This page has been open a long time. Reload it to continue.' : message(e);
    st.view = 'error';
    render();
  });
})();

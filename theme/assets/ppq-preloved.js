/* PPOEESQUE Pre-loved (sections/ppq-preloved.liquid): members' pieces, one piece, sell a piece, your items.
   The view follows the address's ending: nothing, #item=<id>, #sell, #profile, #seller=<name>,
   #following or #mine. */
(() => {
  const root = document.querySelector('[data-ppq-preloved]');
  if (!root) return;
  const API = (root.dataset.api || '').replace(/\/$/, '');
  const TOKEN = root.dataset.token || '';
  const SIGNED = !!TOKEN;
  const LOGIN = root.dataset.login || '/account/login';
  const CONTACT = root.dataset.contact || '/pages/contact';
  const $ = (sel, el = root) => el.querySelector(sel);
  const $$ = (sel, el = root) => [...el.querySelectorAll(sel)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (v, cur = 'EUR') => { try { return new Intl.NumberFormat('en-IE', { style: 'currency', currency: cur }).format(v); } catch { return '€' + v; } };

  const TYPES = [['bag', 'Bag'], ['heels', 'Heels or sandals'], ['boots', 'Boots'], ['sneakers', 'Sneakers'], ['flats', 'Flat shoes'], ['dress', 'Dress'], ['skirt', 'Skirt'], ['coat', 'Coat'], ['jacket', 'Jacket'], ['blazer', 'Blazer'], ['shirt', 'Shirt or blouse'], ['tee', 'Top or T-shirt'], ['sweater', 'Knitwear'], ['hoodie', 'Hoodie'], ['trousers', 'Trousers'], ['jeans', 'Jeans'], ['shorts', 'Shorts'], ['jewellery', 'Jewellery'], ['accessory', 'Other accessory']];
  const COLORS = [['black', '#1d1d1f'], ['white', '#f4f4f1'], ['cream', '#efe4cc'], ['beige', '#d6bf9b'], ['camel', '#b8834f'], ['brown', '#6b4630'], ['grey', '#8d8d92'], ['silver', '#c0c0c4'], ['gold', '#c9a64b'], ['navy', '#1f2a48'], ['blue', '#3a6fd8'], ['denim', '#4b6c92'], ['light blue', '#a8c6e8'], ['red', '#c8202f'], ['burgundy', '#6e1f2e'], ['pink', '#f2a7bd'], ['green', '#2f7d4f'], ['olive', '#6f6c3a'], ['yellow', '#f0c419'], ['orange', '#e8742a'], ['purple', '#6c4a9e'], ['multicolour', 'conic-gradient(#c8202f, #f0c419, #2f7d4f, #3a6fd8, #6c4a9e, #c8202f)']];
  const WHO = [['women', 'Women'], ['men', 'Men'], ['unisex', 'Everyone']];
  const CONDS = [['new_tags', 'New with tags', 'Never worn, original tags on.'], ['new', 'Never worn', 'Never worn, no tags.'], ['very_good', 'Very good', 'Worn a few times, no visible flaws.'], ['good', 'Good', 'Worn, small signs of wear. Show them in the photos.'], ['fair', 'Fair', 'Clearly worn. Describe the flaws.']];
  const COUNTRIES = [['NL', 'Netherlands'], ['BE', 'Belgium'], ['DE', 'Germany'], ['FR', 'France'], ['IT', 'Italy'], ['ES', 'Spain'], ['GB', 'United Kingdom'], ['DK', 'Denmark'], ['SE', 'Sweden'], ['AT', 'Austria'], ['CH', 'Switzerland'], ['US', 'United States']];
  const WHO_LABEL = Object.fromEntries(WHO);
  const COUNTRY = Object.fromEntries(COUNTRIES);
  const STATUS = { pending: 'Waiting for our check', live: 'For sale', hidden: 'Not approved', sold: 'Sold' };
  const ERR = {
    designer: 'Add the designer or brand.', title: 'Say what the piece is, like "Black leather tote".', type: 'Choose what kind of piece it is.',
    color: 'Choose its main colour.', who: 'Choose who it is for.', cond: 'Choose its condition.', price: 'Add a price between €5 and €100,000.',
    confirm: 'Tick the box to confirm the piece is yours and authentic.', photos: 'Add between 1 and 5 photos.', photo: 'One of the photos could not be read. Try another one.',
    too_many: 'You have 20 pieces for sale or waiting. Mark one as sold or delete one first.', slow_down: 'You have added a lot of pieces today. Please try again tomorrow.',
    full: 'We have a lot of pieces to check right now. Please try again tomorrow.', login: 'Please sign in again.', own: 'This is your own piece.',
    handle: 'Choose a seller name of 3 to 24 letters, numbers, dots or underscores.', reserved: 'That name is kept for PPOEESQUE. Choose another one.', taken: 'That name is taken. Try another one.', country: 'Choose your country.'
  };

  async function call(body) {
    const r = await fetch(API + '/api/listings', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'failed'), { code: d.error || 'failed' });
    return d;
  }
  const get = async path => {
    const r = await fetch(API + path);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || 'failed'), { code: d.error || 'failed' });
    return d;
  };

  // What the member has: their own pieces, and the pieces they want.
  let mine = null;
  // The member's seller profile: undefined until known, null when there is none yet.
  let me;
  const where = p => [p.city, COUNTRY[p.country] || p.country].filter(Boolean).join(', ');
  // A seller's photo in a circle, or the first letter of their name.
  const face = (p, size = 'sm') => `<span class="ppq-pl__face ppq-pl__face--${size}" aria-hidden="true">${p.photo ? `<img src="${esc(p.photo)}" alt="" loading="lazy">` : esc((p.name || p.handle || '?')[0].toUpperCase())}</span>`;
  const ACTIVE = { today: 'Active today', week: 'Active this week', month: 'Active this month' };
  // "Sofia" with "@sofia.archive · Amsterdam, Netherlands" under it; or the handle when there is no name.
  const whoLine = p => [p.name ? '@' + p.handle : '', where(p)].filter(Boolean).join(' · ');
  let wanted = new Set();
  const loadMine = async () => { if (!SIGNED) return []; try { const d = await call({ action: 'mine' }); mine = d.items || []; me = d.profile || null; } catch { mine = mine || []; } return mine; };
  const loadWanted = async () => { if (!SIGNED) return; try { wanted = new Set(((await call({ action: 'wanted' })).items || []).map(l => l.id)); } catch { /* keep */ } };

  /* ---------- The pieces ---------- */
  let cat = 'all', items = [], total = 0, more = false, loading = false, catsShown = false;
  const card = l => `
    <a class="ppq-pl__card" href="#item=${esc(l.id)}">
      <span class="ppq-pl__pic">${l.photos?.[0] ? `<img src="${esc(l.photos[0])}" alt="" loading="lazy">` : ''}${l.status === 'sold' ? '<span class="ppq-pl__flag ppq-label">Sold</span>' : wanted.has(l.id) ? '<span class="ppq-pl__flag ppq-label">You want this</span>' : ''}</span>
      <span class="ppq-label ppq-pl__brand">${esc(l.designer)}</span>
      <span class="ppq-pl__name">${esc(l.title)}</span>
      <span class="ppq-pl__price">${money(l.price, l.currency)}</span>
      <span class="ppq-label ppq-pl__meta">${esc([l.condLabel, l.size].filter(Boolean).join(' · '))}</span>
    </a>`;

  function drawGrid() {
    $('[data-grid]').innerHTML = items.map(card).join('');
    $('[data-count]').textContent = items.length ? (total === 1 ? '1 piece' : `${total} pieces`) : '';
    $('[data-empty]').hidden = loading || !!items.length || !$('[data-error]').hidden;
    $('[data-more]').hidden = !more;
    $('[data-empty] .ppq-pl__empty-t').textContent = cat === 'all' ? $('[data-empty] .ppq-pl__empty-t').dataset.all || $('[data-empty] .ppq-pl__empty-t').textContent : 'Nothing in this category yet.';
  }

  async function loadPage(offset = 0) {
    loading = true;
    $('[data-error]').hidden = true;
    if (!offset) { items = []; $('[data-grid]').innerHTML = '<span class="ppq-pl__ghost"></span>'.repeat(4); $('[data-empty]').hidden = true; }
    try {
      const d = await get(`/api/listings?cat=${encodeURIComponent(cat)}&offset=${offset}`);
      items = offset ? items.concat(d.items.filter(x => !items.some(o => o.id === x.id))) : d.items;
      total = d.total; more = d.more;
      if (!catsShown && d.categories?.length) {
        catsShown = true;
        $('[data-tabs]').insertAdjacentHTML('beforeend', d.categories.map(c => `<button type="button" class="ppq-label" role="tab" aria-selected="false" data-cat="${esc(c.key)}">${esc(c.title)}</button>`).join(''));
      }
    } catch {
      $('[data-error]').hidden = false;
      if (!offset) $('[data-grid]').innerHTML = '';
    }
    loading = false;
    drawGrid();
  }
  $('[data-empty] .ppq-pl__empty-t').dataset.all = $('[data-empty] .ppq-pl__empty-t').textContent;
  $('[data-tabs]').addEventListener('click', e => {
    const b = e.target.closest('[data-cat]');
    if (!b || b.dataset.cat === cat) return;
    cat = b.dataset.cat;
    $$('[data-cat]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
    loadPage(0);
  });
  $('[data-retry]').addEventListener('click', () => loadPage(0));
  $('[data-more] button').addEventListener('click', () => loadPage(items.length));

  /* ---------- One piece ---------- */
  let current = null;
  async function showItem(id) {
    const box = $('[data-item]');
    $('[data-share]').hidden = true;
    box.innerHTML = '<div class="ppq-pl__ghost ppq-pl__ghost--big"></div>';
    let l = null;
    if (SIGNED) { if (!mine) await loadMine(); l = mine.find(x => x.id === id) || null; }
    if (!l) { try { l = (await get('/api/listings/' + encodeURIComponent(id))).item; } catch { l = null; } }
    if (location.hash !== '#item=' + id) return;
    current = l;
    if (!l) {
      box.innerHTML = `<div class="ppq-pl__narrow ppq-pl__gone"><h1 class="ppq-pl__done-t">This piece isn't here any more.</h1><p>It may have sold or been taken down by its seller.</p><a class="ppq-cta ppq-cta--ghost" href="#">See all pre-loved pieces</a></div>`;
      return;
    }
    const own = !!mine?.some(x => x.id === l.id);
    const rows = [['Condition', `${l.condLabel}${condText(l.cond) ? `<small>${esc(condText(l.cond))}</small>` : ''}`], ['Size', esc(l.size)], ['Colour', esc(cap(l.color))], ['Kind', esc(l.typeLabel)], ['For', esc(WHO_LABEL[l.who] || '')], ['Ships from', esc(COUNTRY[l.from] || l.from)], ['Seller', l.seller ? '' : esc(l.name)]].filter(r => r[1]);
    const by = l.seller;
    box.innerHTML = `
      <div class="ppq-pl__item">
        <div class="ppq-pl__gallery">
          <div class="ppq-pl__slides" data-slides>${l.photos.map((p, i) => `<img src="${esc(p)}" alt="${esc(l.designer + ' ' + l.title)}${l.photos.length > 1 ? `, photo ${i + 1} of ${l.photos.length}` : ''}"${i ? ' loading="lazy"' : ''}>`).join('')}</div>
          ${l.photos.length > 1 ? `<div class="ppq-pl__dots">${l.photos.map((_, i) => `<button type="button" aria-label="Photo ${i + 1}" data-dot="${i}"${i ? '' : ' aria-current="true"'}></button>`).join('')}</div>` : ''}
          ${l.status === 'sold' ? '<span class="ppq-pl__flag ppq-label">Sold</span>' : ''}
        </div>
        <div class="ppq-pl__info">
          <p class="ppq-label ppq-pl__meta">Pre-loved · ${by ? `@${esc(by.handle)}` : 'From a PPOEESQUE member'}</p>
          <p class="ppq-label ppq-pl__by">${esc(l.designer)}</p>
          <h1 class="ppq-pl__item-t">${esc(l.title)}</h1>
          <p class="ppq-pl__item-p">${money(l.price, l.currency)}</p>
          ${own ? `<p class="ppq-pl__own">This is your piece. ${l.status === 'pending' ? 'It is waiting for our check and not shown yet.' : l.status === 'hidden' ? 'We did not approve it, so it is not shown.' : l.status === 'sold' ? 'You marked it as sold.' : `${l.wants === 1 ? '1 person wants' : `${l.wants || 0} people want`} it.`} <a href="#mine">Your items</a></p>` : ''}
          ${!own && l.status === 'live' ? `
            <div class="ppq-pl__want">
              <button type="button" class="ppq-cta${wanted.has(l.id) ? '' : ' ppq-cta--ghost'}" data-want aria-pressed="${wanted.has(l.id)}">${wanted.has(l.id) ? '♥ You want this' : '♡ I want this'}</button>
              <span class="ppq-pl__wants" data-wants>${wantsText(l.wants, wanted.has(l.id))}</span>
            </div>` : ''}
          <dl class="ppq-pl__dl">${rows.map(([k, v]) => `<div><dt class="ppq-label">${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
          ${by ? `<a class="ppq-pl__seller-row" href="#seller=${esc(by.handle)}">${face(by)}<span><span class="ppq-label">Seller</span><b>${esc(by.name || '@' + by.handle)}</b>${whoLine(by) ? `<small>${esc(whoLine(by))}</small>` : ''}</span><span class="ppq-pl__chev" aria-hidden="true">›</span></a>` : ''}
          ${l.note ? `<div class="ppq-pl__note"><p class="ppq-label">From the seller</p><p>${esc(l.note).replace(/\n/g, '<br>')}</p></div>` : ''}
          <div class="ppq-pl__box">
            <p class="ppq-label">How buying works</p>
            <p>Buying through PPOEESQUE opens soon, with payment held safely until the piece arrives. Until then, tap I want this: it is kept in your account, the seller sees that someone wants it, and we let you know when you can buy.</p>
          </div>
          ${own ? '' : `<p class="ppq-pl__small"><a href="${esc(CONTACT)}">Report this piece</a></p>`}
        </div>
      </div>`;
    $('[data-share]').hidden = l.status !== 'live';
    const slides = $('[data-slides]', box);
    slides?.addEventListener('scroll', () => {
      const n = Math.round(slides.scrollLeft / slides.clientWidth);
      $$('[data-dot]', box).forEach((d, i) => d.toggleAttribute('aria-current', i === n));
    }, { passive: true });
    $$('[data-dot]', box).forEach(d => d.addEventListener('click', () => slides.scrollTo({ left: slides.clientWidth * Number(d.dataset.dot), behavior: 'smooth' })));
    $('[data-want]', box)?.addEventListener('click', toggleWant);
  }
  const cap = s => String(s || '').replace(/^./, c => c.toUpperCase());
  const condText = c => CONDS.find(x => x[0] === c)?.[2] || '';
  const wantsText = (n, me) => (me ? (n > 1 ? `You and ${n - 1} other${n === 2 ? '' : 's'} want this` : 'We\'ll let you know when buying opens') : n ? `${n === 1 ? '1 person wants' : `${n} people want`} this` : 'Be the first to want this');

  async function toggleWant(e) {
    const b = e.currentTarget;
    if (!SIGNED) { location.href = LOGIN.replace('ppq%3Dsell', 'ppq%3Ditem-' + current.id.slice(4)); return; }
    const on = !wanted.has(current.id);
    b.disabled = true;
    try {
      const d = await call({ action: 'want', id: current.id, on });
      on ? wanted.add(current.id) : wanted.delete(current.id);
      current.wants = d.wants;
      b.textContent = on ? '♥ You want this' : '♡ I want this';
      b.classList.toggle('ppq-cta--ghost', !on);
      b.setAttribute('aria-pressed', String(on));
      $('[data-wants]').textContent = wantsText(d.wants, on);
    } catch (err) {
      $('[data-wants]').textContent = ERR[err.code] || 'That didn\'t work. Please try again.';
    }
    b.disabled = false;
  }
  $('[data-share]').addEventListener('click', async () => {
    if (!current) return;
    const url = current.url || location.href;
    const text = `${current.designer} ${current.title}, ${money(current.price, current.currency)} on PPOEESQUE`;
    try {
      if (navigator.share) await navigator.share({ title: text, url });
      else { await navigator.clipboard.writeText(url); $('[data-share]').textContent = 'Link copied'; setTimeout(() => { $('[data-share]').textContent = 'Share'; }, 2000); }
    } catch { /* closed */ }
  });

  /* ---------- Sell a piece ----------
     Three steps, as in the app: 01 an account, 02 a seller profile, 03 the piece. */
  const form = $('[data-form]');
  const pform = $('[data-profile-form]');
  const photos = [];   // { url, data }
  const pills = (key, list, label = x => x[1]) => {
    $(`[data-pills="${key}"]`).innerHTML = list.map(x => `<label class="${key === 'cond' ? 'ppq-pl__cond' : 'ppq-pl__pill'}"><input type="radio" name="${key}" value="${esc(x[0])}"><span>${key === 'color' ? `<i style="background:${x[1]}"></i>${esc(cap(x[0]))}` : key === 'cond' ? `<b>${esc(x[1])}</b><small>${esc(x[2])}</small>` : esc(label(x))}</span></label>`).join('');
  };
  pills('type', TYPES); pills('color', COLORS); pills('who', WHO); pills('cond', CONDS);
  $$('[data-countries]').forEach(el => { el.innerHTML = COUNTRIES.map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join(''); });

  function drawPhotos() {
    const box = $('[data-photos]');
    $$('.ppq-pl__ph', box).forEach(x => x.remove());
    box.insertAdjacentHTML('afterbegin', photos.map((p, i) => `<div class="ppq-pl__ph"><button type="button" class="ppq-pl__ph-img" data-cover="${i}" aria-label="${i ? `Make photo ${i + 1} the cover` : 'Cover photo'}"><img src="${p.url}" alt="">${i ? '' : '<span class="ppq-label">Cover</span>'}</button><button type="button" class="ppq-pl__ph-x" data-drop="${i}" aria-label="Remove photo ${i + 1}">×</button></div>`).join(''));
    $('.ppq-pl__add', box).hidden = photos.length >= 5;
    $('.ppq-pl__drag').hidden = photos.length >= 5;
    $('[data-photo-count]').textContent = `${photos.length} of 5`;
    $('[data-cover-hint]').hidden = photos.length < 2;
    if (photos.length) clearField(form, 'photos');
  }
  // A photo made small enough to send: a JPEG of at most 440,000 characters.
  async function shrink(file) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    for (const [side, q] of [[1200, 0.8], [1000, 0.7], [800, 0.6], [640, 0.55]]) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', q);
      const data = url.slice(url.indexOf(',') + 1);
      if (data.length <= 440000) { URL.revokeObjectURL(img.src); return { url, data }; }
    }
    throw new Error('photo');
  }
  async function addFiles(list) {
    const files = [...list].filter(f => !f.type || f.type.startsWith('image/')).slice(0, 5 - photos.length);
    const add = $('.ppq-pl__add .ppq-label');
    if (files.length) add.textContent = 'Adding…';
    let bad = false;
    for (const f of files) {
      try { photos.push(await shrink(f)); } catch { bad = true; }
    }
    add.textContent = 'Add';
    drawPhotos();
    if (bad) showError(form, ERR.photo, 'photos');
  }
  $('[data-file]').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; addFiles(files); });
  // On a computer, photos can be dragged onto the photo area.
  const zone = $('[data-f="photos"]');
  zone.addEventListener('dragover', e => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); zone.classList.add('is-over'); } });
  zone.addEventListener('dragleave', e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-over'); });
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('is-over'); if (e.dataTransfer?.files?.length) addFiles(e.dataTransfer.files); });
  $('[data-photos]').addEventListener('click', e => {
    const drop = e.target.closest('[data-drop]'), cover = e.target.closest('[data-cover]');
    if (drop) { photos.splice(Number(drop.dataset.drop), 1); drawPhotos(); }
    else if (cover && Number(cover.dataset.cover) > 0) { photos.unshift(...photos.splice(Number(cover.dataset.cover), 1)); drawPhotos(); }
  });

  // What's missing is shown at the field itself, which scrolls into view, as in the app.
  function clearField(f, key) {
    const el = $(`[data-f="${key}"]`, f);
    if (!el) return;
    el.classList.remove('is-missing');
    $$('.ppq-pl__ferr', el).forEach(x => x.remove());
  }
  function showError(f, msg, key) {
    $$('[data-f].is-missing', f).forEach(el => clearField(f, el.dataset.f));
    const box = $('[data-form-error], [data-profile-error]', f);
    const el = key && $(`[data-f="${key}"]`, f);
    if (msg && el) {
      box.hidden = true;
      el.classList.add('is-missing');
      el.insertAdjacentHTML('beforeend', `<span class="ppq-pl__ferr" role="alert">${esc(msg)}</span>`);
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      if (['designer', 'title', 'price', 'handle'].includes(key)) $('input', el)?.focus({ preventScroll: true });
      return;
    }
    box.textContent = msg;
    box.hidden = !msg;
    if (msg) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }
  for (const f of [form, pform]) {
    const clear = e => { const el = e.target.closest('[data-f]'); if (el?.classList.contains('is-missing')) clearField(f, el.dataset.f); };
    f.addEventListener('input', clear);
    f.addEventListener('change', clear);
  }

  /* 02 The seller profile (me, at the top). */
  async function loadProfile() {
    if (!SIGNED) { me = null; return me; }
    try { me = (await call({ action: 'profile' })).profile || null; } catch { me = me ?? null; }
    return me;
  }
  // The profile photo: undefined while unchanged, { url, data } once chosen, null to remove it.
  let facePick;
  function drawFace() {
    const now = facePick === undefined ? me?.photo || '' : facePick ? facePick.url : '';
    $('[data-face]').innerHTML = now ? `<img src="${esc(now)}" alt="">` : esc((pform.elements.namedItem('name').value || pform.elements.namedItem('handle').value || '+')[0].toUpperCase());
    $('[data-face-label]').textContent = now ? 'Change photo' : 'Add a photo';
    $('[data-face-remove]').hidden = !now;
  }
  // A square photo from the middle of the picture, small enough to send (at most 200,000 characters).
  async function shrinkFace(file) {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    for (const [px, q] of [[480, 0.85], [400, 0.75], [320, 0.7]]) {
      const c = document.createElement('canvas');
      c.width = c.height = Math.min(px, side);
      c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
      const url = c.toDataURL('image/jpeg', q);
      const data = url.slice(url.indexOf(',') + 1);
      if (data.length <= 200000) { URL.revokeObjectURL(img.src); return { url, data }; }
    }
    throw new Error('photo');
  }
  $('[data-face-file]').addEventListener('change', async e => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try { facePick = await shrinkFace(f); clearField(pform, 'photo'); } catch { showError(pform, 'That photo could not be read. Try another one.', 'photo'); }
    drawFace();
  });
  $('[data-face-remove]').addEventListener('click', () => { facePick = null; drawFace(); });
  pform.elements.namedItem('name').addEventListener('input', drawFace);
  pform.elements.namedItem('handle').addEventListener('input', drawFace);
  function fillProfile() {
    facePick = undefined;
    pform.elements.namedItem('name').value = me?.name || '';
    pform.elements.namedItem('ships').value = me?.ships || '';
    pform.elements.namedItem('handle').value = me?.handle || '';
    pform.elements.namedItem('country').value = me?.country || guess() || 'NL';
    pform.elements.namedItem('city').value = me?.city || '';
    pform.elements.namedItem('about').value = me?.about || '';
    drawFace();
  }
  pform.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(pform);
    const v = k => String(f.get(k) || '').trim();
    const body = { action: 'save_profile', handle: v('handle').replace(/^@/, '').toLowerCase(), name: v('name'), country: v('country'), city: v('city'), about: v('about'), ships: v('ships') };
    if (!/^[a-z0-9][a-z0-9._]{1,22}[a-z0-9]$/.test(body.handle) || /[._]{2}/.test(body.handle)) return showError(pform, ERR.handle, 'handle');
    showError(pform, '');
    const btn = $('[data-profile-submit]');
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = 'Saving…';
    try {
      me = (await call(body)).profile;
      // The photo is sent after the profile: it needs one.
      if (facePick !== undefined) {
        me = (await call({ action: 'save_photo', photo: facePick ? facePick.data : null })).profile;
        facePick = undefined;
      }
      if (editing) { if (steps > 0) history.back(); else location.hash = 'mine'; }
      else { showStep(); window.scrollTo({ top: 0 }); }
    } catch (err) {
      const msg = err.code === 'photo' ? 'That photo could not be read. Try another one.' : ERR[err.code] || 'That didn\'t work. Check your connection and try again.';
      showError(pform, msg, ['handle', 'reserved', 'taken'].includes(err.code) ? 'handle' : err.code === 'country' ? 'country' : err.code === 'photo' ? 'photo' : '');
    }
    btn.disabled = false; btn.textContent = label;
  });

  /* Which step shows: the account, the profile, or the piece (or the thank-you after sending). */
  let editing = false;
  function showStep() {
    const done = !$('[data-done]').hidden;
    const step = !SIGNED ? 'account' : !me || editing ? 'profile' : 'piece';
    $('[data-sell-head]').hidden = done || editing;
    $('[data-sell-wait]').hidden = true;
    $('[data-gate]').hidden = step !== 'account';
    pform.hidden = step !== 'profile' || done;
    form.hidden = step !== 'piece' || done;
    $('[data-selling-as]').hidden = step !== 'piece' || done;
    $$('[data-step]').forEach(li => {
      const order = ['account', 'profile', 'piece'];
      li.toggleAttribute('aria-current', li.dataset.step === step);
      li.classList.toggle('is-done', order.indexOf(li.dataset.step) < order.indexOf(step));
    });
    if (step === 'profile') {
      $('[data-profile-title]').textContent = editing ? 'Your seller profile' : 'Make your profile';
      $('[data-profile-submit]').textContent = editing ? 'Save' : 'Save and continue';
      if (!pform.dataset.filled || editing) { fillProfile(); pform.dataset.filled = '1'; }
    }
    if (step === 'piece') {
      $('[data-selling-as]').innerHTML = `${face(me)}<span>Selling as <a href="#seller=${esc(me.handle)}">@${esc(me.handle)}</a></span><a class="ppq-pl__as-edit" href="#profile">Edit profile</a>`;
      const from = form.elements.namedItem('from');
      if (!form.dataset.from && COUNTRY[me.country]) { from.value = me.country; form.dataset.from = '1'; }
    }
  }
  async function openSell(edit) {
    editing = edit && SIGNED;
    if (SIGNED && me === undefined) {
      $$('[data-gate], [data-profile-form], [data-form], [data-selling-as]').forEach(el => { el.hidden = true; });
      $('[data-sell-wait]').hidden = false;
      await loadProfile();
    }
    if (edit && !SIGNED) editing = false;
    showStep();
  }

  /* 03 The piece. */
  const TEXT = ['designer', 'title', 'size', 'price', 'from', 'note'];
  function fields() {
    const f = new FormData(form);
    const v = k => String(f.get(k) || '').trim();
    return { designer: v('designer'), title: v('title'), type: v('type'), color: v('color'), who: v('who'), size: v('size'), cond: v('cond'), price: v('price'), from: v('from'), note: String(f.get('note') || '').trim(), confirm: f.get('confirm') === 'on' };
  }
  const missing = b => !photos.length ? 'photos' : b.designer.length < 2 ? 'designer' : b.title.length < 2 ? 'title' : !b.type ? 'type' : !b.color ? 'color' : !b.who ? 'who' : !b.cond ? 'cond' : !/^\d[\d.,]*$/.test(b.price) ? 'price' : !b.confirm ? 'confirm' : '';
  const FIELD = { photo: 'photos', photos: 'photos', designer: 'designer', title: 'title', type: 'type', color: 'color', who: 'who', cond: 'cond', price: 'price', confirm: 'confirm' };
  const submit = $('[data-submit]', form);
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const b = fields();
    const miss = missing(b);
    if (miss) return showError(form, ERR[miss], miss);
    showError(form, '');
    submit.disabled = true; submit.textContent = 'Sending…';
    try {
      const d = await call({ action: 'add', ...b, photos: photos.map(p => p.data) });
      mine = d.items || mine;
      if (d.profile) me = d.profile;
      $('[data-done]').hidden = false;
      showStep();
      window.scrollTo({ top: root.getBoundingClientRect().top + scrollY - 80 });
    } catch (err) {
      if (err.code === 'profile') { me = null; showStep(); window.scrollTo({ top: 0 }); }
      else showError(form, ERR[err.code] || 'That didn\'t work. Check your connection and try again.', FIELD[err.code]);
    }
    submit.disabled = false; submit.textContent = 'Send for our check';
  });
  $('[data-again]').addEventListener('click', () => {
    form.reset(); photos.length = 0; drawPhotos(); delete form.dataset.from;
    $('[data-done]').hidden = true;
    showStep();
    window.scrollTo({ top: 0 });
  });
  // The shopper's country, when it is in the list.
  const guess = () => { const g = (document.documentElement.lang || '').split('-')[1]?.toUpperCase(); return g && COUNTRY[g] ? g : ''; };
  if (guess()) $$('[data-countries]').forEach(el => { el.value = guess(); });

  /* ---------- A seller's page ---------- */
  // The seller page shown now: for Follow and Share.
  let seller = null;
  async function showSeller(handle) {
    const box = $('[data-seller]');
    box.innerHTML = '<div class="ppq-pl__ghost ppq-pl__ghost--big"></div>';
    $('[data-share-seller]').hidden = true;
    let d = null;
    try { d = await get('/api/sellers/' + encodeURIComponent(handle)); } catch { d = null; }
    if (location.hash !== '#seller=' + handle) return;
    seller = d?.seller || null;
    if (!seller) {
      box.innerHTML = `<div class="ppq-pl__narrow ppq-pl__gone"><h1 class="ppq-pl__done-t">This seller isn't here.</h1><p>The name may have changed.</p><a class="ppq-cta ppq-cta--ghost" href="#">See all pre-loved pieces</a></div>`;
      return;
    }
    const sl = seller;
    const isMe = me?.handle === sl.handle;
    let following = false;
    if (SIGNED && !isMe) { try { following = !!(await call({ action: 'is_following', handle: sl.handle })).following; } catch { /* shown as not following */ } }
    if (location.hash !== '#seller=' + handle) return;
    $('[data-share-seller]').hidden = false;
    const since = new Date(sl.since).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
    const facts = [
      where(sl) && `<li><svg viewBox="0 0 12 16" aria-hidden="true"><path d="M6 15s5-5.2 5-9A5 5 0 0 0 1 6c0 3.8 5 9 5 9Z" fill="none" stroke="currentColor" stroke-width="1.3"/><circle cx="6" cy="6" r="1.8" fill="currentColor"/></svg>${esc(where(sl))}</li>`,
      ACTIVE[sl.active] && `<li>${esc(ACTIVE[sl.active])}</li>`,
      sl.shipsLabel && `<li>Usually ships in <b>${esc(sl.shipsLabel)}</b></li>`,
      `<li>On PPOEESQUE since ${esc(since)}</li>`
    ].filter(Boolean).join('');
    const live = d.items.filter(l => l.status === 'live'), sold = d.items.filter(l => l.status === 'sold');
    const grid = (list, empty) => list.length ? `<div class="ppq-pl__grid">${list.map(card).join('')}</div>` : `<p class="ppq-pl__small">${empty}</p>`;
    box.innerHTML = `
      <div class="ppq-pl__sp">
        <div class="ppq-pl__sp-head">
          ${face(sl, 'lg')}
          <div class="ppq-pl__sp-who">
            <h1 class="ppq-title ppq-pl__sp-name">${esc(sl.name || '@' + sl.handle)}</h1>
            ${sl.name ? `<p class="ppq-pl__sp-handle">@${esc(sl.handle)}</p>` : ''}
          </div>
        </div>
        ${sl.about ? `<p class="ppq-pl__sp-about">${esc(sl.about)}</p>` : ''}
        <ul class="ppq-pl__sp-facts">${facts}</ul>
        <div class="ppq-pl__sp-stats">
          <div><b>${sl.live}</b><span class="ppq-label">For sale</span></div>
          <div><b>${sl.sold}</b><span class="ppq-label">Sold</span></div>
          <div><b data-followers>${sl.followers}</b><span class="ppq-label">Followers</span></div>
          <div><b>${sl.following}</b><span class="ppq-label">Following</span></div>
        </div>
        ${isMe ? '<a class="ppq-cta ppq-cta--ghost ppq-pl__wide" href="#profile">Edit profile</a>'
          : `<button type="button" class="ppq-cta ppq-pl__wide${following ? ' ppq-cta--ghost' : ''}" data-follow aria-pressed="${following}">${following ? 'Following' : 'Follow'}</button>`}
      </div>
      <div class="ppq-pl__tabs ppq-pl__sp-tabs" role="tablist" aria-label="Pieces">
        <button type="button" class="ppq-label" role="tab" aria-selected="true" data-sp-tab="live">For sale</button>
        <button type="button" class="ppq-label" role="tab" aria-selected="false" data-sp-tab="sold">Sold</button>
      </div>
      <div data-sp-list="live">${grid(live, isMe ? 'Nothing for sale yet. <a href="#sell">Sell a piece</a>' : 'Nothing for sale right now.')}</div>
      <div data-sp-list="sold" hidden>${grid(sold, 'Nothing sold recently.')}</div>`;
  }
  $('[data-seller]').addEventListener('click', async e => {
    const tab = e.target.closest('[data-sp-tab]');
    if (tab) {
      $$('[data-sp-tab]').forEach(t => t.setAttribute('aria-selected', String(t === tab)));
      $$('[data-sp-list]').forEach(l => { l.hidden = l.dataset.spList !== tab.dataset.spTab; });
      return;
    }
    const b = e.target.closest('[data-follow]');
    if (!b || !seller) return;
    // Not signed in: sign in, then back to this seller.
    if (!SIGNED) { location.href = LOGIN.replace('ppq%3Dsell', 'ppq%3Dseller-' + encodeURIComponent(seller.handle)); return; }
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.disabled = true;
    try {
      const d = await call({ action: 'follow', handle: seller.handle, on });
      b.setAttribute('aria-pressed', String(d.following));
      b.textContent = d.following ? 'Following' : 'Follow';
      b.classList.toggle('ppq-cta--ghost', d.following);
      $('[data-followers]').textContent = d.followers;
    } catch (err) { b.textContent = err.code === 'slow_down' ? 'Try again later' : 'Try again'; }
    b.disabled = false;
  });
  $('[data-share-seller]').addEventListener('click', async () => {
    if (!seller) return;
    const url = `${location.origin}${location.pathname}?view=preloved#seller=${encodeURIComponent(seller.handle)}`;
    const text = `${seller.name || '@' + seller.handle} on PPOEESQUE`;
    const btn = $('[data-share-seller]');
    try {
      if (navigator.share) await navigator.share({ title: text, url });
      else { await navigator.clipboard.writeText(url); btn.textContent = 'Link copied'; setTimeout(() => { btn.textContent = 'Share'; }, 2000); }
    } catch { /* closed */ }
  });

  /* ---------- Following: the sellers a member follows, and their newest pieces ---------- */
  async function showFollowing() {
    const box = $('[data-following]');
    $('[data-following-gate]').hidden = SIGNED;
    if (!SIGNED) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="ppq-pl__ghost"></div>';
    let d = null;
    try { d = await call({ action: 'following' }); } catch { d = null; }
    if (location.hash !== '#following') return;
    if (!d) { box.innerHTML = '<p class="ppq-pl__msg">We couldn\'t load this. Check your connection and try again.</p>'; return; }
    if (!d.sellers.length) {
      box.innerHTML = '<div class="ppq-pl__narrow"><p class="ppq-pl__small">You don\'t follow anyone yet. Tap Follow on a seller\'s page to see their new pieces here.</p><a class="ppq-cta ppq-cta--ghost ppq-pl__wide" href="#">See pre-loved pieces</a></div>';
      return;
    }
    box.innerHTML = `
      <div class="ppq-pl__narrow ppq-pl__people">${d.sellers.map(p => `
        <a class="ppq-pl__seller-row" href="#seller=${esc(p.handle)}">${face(p)}<span><b>${esc(p.name || '@' + p.handle)}</b><small>${esc([p.name ? '@' + p.handle : '', p.live === 1 ? '1 piece for sale' : `${p.live} pieces for sale`].filter(Boolean).join(' · '))}</small></span><span class="ppq-pl__chev" aria-hidden="true">›</span></a>`).join('')}
      </div>
      ${d.items.length ? `<p class="ppq-label ppq-kicker ppq-pl__new">New from sellers you follow</p><div class="ppq-pl__grid">${d.items.map(card).join('')}</div>` : ''}`;
  }

  /* ---------- Your items ---------- */
  async function showMine() {
    const box = $('[data-mine]');
    $('[data-mine-gate]').hidden = SIGNED;
    if (!SIGNED) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="ppq-pl__ghost"></div>';
    await loadMine();
    if (location.hash !== '#mine') return;
    const n = st => mine.filter(l => l.status === st).length;
    const wants = mine.reduce((a, l) => a + (l.status === 'live' ? l.wants || 0 : 0), 0);
    box.innerHTML = `
      ${me ? `<p class="ppq-pl__as">${face(me)}<span>Selling as <a href="#seller=${esc(me.handle)}">@${esc(me.handle)}</a></span><a class="ppq-pl__as-edit" href="#profile">Edit profile</a></p>` : '<p class="ppq-pl__small"><a href="#sell">Make your seller profile</a></p>'}
      <div class="ppq-pl__stats"><div><b>${n('live')}</b><span class="ppq-label">For sale</span></div><div><b>${n('pending')}</b><span class="ppq-label">Waiting</span></div><div><b>${wants}</b><span class="ppq-label">Want them</span></div></div>
      <a class="ppq-cta ppq-pl__wide" href="#sell">Sell another piece</a>
      ${mine.length ? mine.map(l => `
        <div class="ppq-pl__row" data-row="${esc(l.id)}">
          <a class="ppq-pl__row-pic" href="#item=${esc(l.id)}">${l.photos[0] ? `<img src="${esc(l.photos[0])}" alt="">` : ''}</a>
          <div class="ppq-pl__row-in">
            <p class="ppq-label ppq-pl__meta">${STATUS[l.status] || ''}${l.status === 'live' && l.wants ? ` · ${l.wants === 1 ? '1 wants it' : `${l.wants} want it`}` : ''}</p>
            <p class="ppq-label ppq-pl__by">${esc(l.designer)}</p>
            <p class="ppq-pl__row-t">${esc(l.title)}</p>
            <p class="ppq-pl__row-p">${money(l.price, l.currency)}</p>
            ${l.status === 'hidden' ? '<p class="ppq-pl__small">We did not approve this piece. Write to us if you think that is a mistake.</p>' : ''}
            <details class="ppq-pl__change">
              <summary>Change</summary>
              ${['pending', 'live'].includes(l.status) ? `<form class="ppq-pl__reprice" data-price><label class="ppq-pl__euro"><span aria-hidden="true">€</span><input name="price" inputmode="decimal" maxlength="9" value="${esc(String(l.price))}" aria-label="New price"></label><button type="submit" class="ppq-cta ppq-cta--ghost">Save price</button></form>` : ''}
              <div class="ppq-pl__row-acts">
                ${l.status === 'live' ? '<button type="button" class="ppq-pl__textbtn" data-sold>Mark as sold</button>' : ''}
                <button type="button" class="ppq-pl__textbtn" data-del>Delete</button>
              </div>
              <p class="ppq-pl__small" data-row-msg hidden></p>
            </details>
          </div>
        </div>`).join('') : '<p class="ppq-pl__small">You have no pieces for sale yet.</p>'}
      <p class="ppq-pl__small">Buying through PPOEESQUE opens soon. You keep your pieces until they sell. We never show your name or email to shoppers.</p>`;
  }
  $('[data-mine]').addEventListener('submit', async e => {
    if (!e.target.matches('[data-price]')) return;
    e.preventDefault();
    const row = e.target.closest('[data-row]');
    await change(row, 'price', e.target.price.value);
  });
  $('[data-mine]').addEventListener('click', async e => {
    const row = e.target.closest('[data-row]');
    if (!row) return;
    if (e.target.closest('[data-sold]') && confirm('Mark this piece as sold? It stays on the page as Sold for two weeks.')) await change(row, 'sold');
    if (e.target.closest('[data-del]') && confirm('Delete this piece? This can\'t be undone.')) await change(row, 'remove');
  });
  async function change(row, action, price) {
    const msg = $('[data-row-msg]', row);
    try {
      const d = await call({ action, id: row.dataset.row, price });
      mine = d.items || mine;
      showMine();
    } catch (err) {
      msg.hidden = false;
      msg.textContent = ERR[err.code] || (err.code === 'status' ? 'This piece can\'t be changed any more.' : 'That didn\'t work. Please try again.');
    }
  }

  /* ---------- Views ---------- */
  let browsed = false;
  async function route() {
    const h = location.hash;
    const view = h.startsWith('#item=') ? 'item' : h === '#sell' || h === '#profile' ? 'sell' : h === '#mine' ? 'mine' : h.startsWith('#seller=') ? 'seller' : h === '#following' ? 'following' : 'browse';
    $$('[data-view]').forEach(v => { v.hidden = v.dataset.view !== view; });
    if (view !== 'browse') window.scrollTo({ top: 0 });
    if (view === 'browse') { if (!browsed) { browsed = true; await loadWanted(); loadPage(0); } else drawGrid(); }
    if (view === 'item') { if (SIGNED && !wanted.size) await loadWanted(); showItem(decodeURIComponent(h.slice(6))); }
    if (view === 'sell') openSell(h === '#profile');
    if (view === 'seller') { if (SIGNED && me === undefined) await loadProfile(); showSeller(decodeURIComponent(h.slice(8)).toLowerCase()); }
    if (view === 'mine') showMine();
    if (view === 'following') showFollowing();
  }
  // Back to the pieces: a step back when the shopper came from them, else straight to them.
  let steps = 0;
  $$('[data-back]').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    if (steps > 0) history.back();
    else { history.pushState(null, '', location.pathname + location.search); route(); }
  }));
  $$('[data-signed-only]').forEach(el => { el.hidden = !SIGNED; });
  // Back from signing in: ?ppq=sell opens the form, ?ppq=item-<id> the piece they wanted, ?ppq=seller-<name> the seller.
  const p = new URLSearchParams(location.search).get('ppq') || '';
  if (p === 'sell' || p.startsWith('item-') || p.startsWith('seller-')) {
    const u = new URL(location.href);
    u.searchParams.delete('ppq');
    u.hash = p === 'sell' ? 'sell' : p.startsWith('seller-') ? 'seller=' + p.slice(7).toLowerCase().replace(/[^a-z0-9._]/g, '') : 'item=itm_' + p.slice(5).replace(/[^a-f0-9]/g, '');
    history.replaceState(null, '', u);
  }
  addEventListener('hashchange', () => { steps = location.hash.length > 1 ? steps + 1 : 0; route(); });
  addEventListener('popstate', () => { if (!location.hash) route(); });
  route();
})();

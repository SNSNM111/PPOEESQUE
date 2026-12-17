/* PPOEESQUE for shops (sections/ppq-shops.liquid): the sign-up form, and each shop's own
   dashboard. A shop's dashboard link ends in #shop=<id>.<key>; the same pair is remembered in
   this browser, so coming back to the page opens the dashboard again. Plain ASCII only. */
(function () {
  var root = document.querySelector('[data-ppq-shops]');
  if (!root) return;
  var API = (root.dataset.api || '').replace(/\/$/, '');
  var HERE = root.dataset.here || location.origin + location.pathname + location.search;
  var KEEP = 'ppqShop';
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var join = $('[data-join]'), dash = $('[data-dash]'), form = $('[data-form]'), msg = $('[data-msg]');
  var note = $('[data-note]'), live = $('[data-live]'), keep = $('[data-keep]'), bar = $('[data-bar]');
  var me = null, timer = 0, byLink = false, busy = false;
  var reqs = $('[data-reqs]'), reqList = $('[data-req-list]'), reqAt = 0, myDomain = '';
  var d = function (name) { return $('[data-d="' + name + '"]'); };

  var ERR = {
    name: 'Add your shop\u2019s name.',
    email: 'Check the email address.',
    url: 'Add your shop\u2019s web address, like yourshop.com.',
    not_shopify: 'We couldn\u2019t read a product list at that address. The pilot works with shops on Shopify that are open to visitors. Check the address, or write to us.',
    exists: 'This shop has already asked to join. Open the dashboard link you saved, or write to us and we\u2019ll send it again.',
    slow_down: 'That\u2019s a lot of tries. Please wait an hour and try again.',
    full: 'The pilot is full right now. Write to us and we\u2019ll put you on the list.',
    other: 'That didn\u2019t work. Please try again in a moment.'
  };
  var STATUS = { pending: 'Waiting for approval', approved: 'Live', paused: 'Paused' };

  function post(path, body) {
    return fetch(API + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (data) { return { status: r.status, data: data }; }); });
  }
  function fromHash() {
    var m = /^#shop=(shp_[a-f0-9]{6,24})\.([a-f0-9]{16,80})$/.exec(location.hash);
    return m ? { id: m[1], key: m[2] } : null;
  }
  function remembered() {
    try { var s = JSON.parse(localStorage.getItem(KEEP) || 'null'); return s && s.id && s.key ? { id: String(s.id), key: String(s.key) } : null; } catch (e) { return null; }
  }
  function remember(s) { try { s ? localStorage.setItem(KEEP, JSON.stringify(s)) : localStorage.removeItem(KEEP); } catch (e) {} }
  function link() { return HERE + '#shop=' + me.id + '.' + me.key; }
  function say(text, good) { msg.textContent = text; msg.hidden = !text; msg.classList.toggle('is-good', !!good); }
  function num(n) { return Number(n || 0).toLocaleString('en'); }

  // ----- The sign-up form -----
  function mail(body, shop) {
    // A copy by email, through the store's own contact form. If it fails, the sign-up still counts.
    var m = document.getElementById('ppq-shops-mail');
    if (!m) return;
    try {
      m.querySelector('[name="contact[name]"]').value = body.name;
      m.querySelector('[name="contact[email]"]').value = body.email;
      m.querySelector('[name="contact[body]"]').value = body.name + ' (' + shop.domain + ') asked to join PPOEESQUE (For designers & shops).\n\n'
        + 'Products: ' + shop.products + '\nSells: ' + (body.kind === 'preowned' ? 'pre-owned, vintage and archive' : 'new pieces (own designs or new stock)')
        + '\nShow on ppoeesque.com: ' + (body.listed ? 'yes' : 'no') + '\n\nApprove or decline it on your private shops page.';
      fetch(m.getAttribute('action') || '/contact', { method: 'POST', body: new FormData(m), credentials: 'same-origin' }).catch(function () {});
    } catch (e) {}
  }
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy) return;
    var f = new FormData(form);
    var body = { name: String(f.get('name') || '').trim(), url: String(f.get('url') || '').trim(), email: String(f.get('email') || '').trim(),
      kind: f.get('kind') === 'preowned' ? 'preowned' : 'new', listed: !!f.get('listed'), company: String(f.get('company') || '') };
    if (body.name.length < 2) return say(ERR.name);
    if (!body.url) return say(ERR.url);
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(body.email)) return say(ERR.email);
    var btn = form.querySelector('button[type="submit"]'), label = btn.textContent;
    busy = true; btn.disabled = true; btn.textContent = 'Checking your shop\u2026'; say('');
    var done = function () { busy = false; btn.disabled = false; btn.textContent = label; };
    post('/api/shops/apply', body).then(function (r) {
      done();
      if (r.status === 200 && r.data.id && r.data.key) { mail(body, r.data); form.reset(); open({ id: r.data.id, key: r.data.key }, false); return; }
      if (r.status === 200) { form.reset(); return say('Thank you. We\u2019ll be in touch by email.', true); }
      say(ERR[r.data.error] || ERR.other);
    }, function () { done(); say(ERR.other); });
  });

  // ----- The dashboard -----
  function open(shop, cameByLink) {
    me = shop; byLink = !!cameByLink; remember(me);
    try { history.replaceState(null, '', location.pathname + location.search + '#shop=' + me.id + '.' + me.key); } catch (e) {}
    join.hidden = true; dash.hidden = false; live.hidden = true; note.hidden = true; keep.hidden = true;
    reqAt = 0; reqs.hidden = true; reqList.textContent = '';
    d('name').textContent = ''; d('domain').textContent = ''; d('status').textContent = '';
    window.scrollTo(0, 0);
    load();
  }
  function leave(text) {
    clearTimeout(timer); me = null; remember(null);
    try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    dash.hidden = true; join.hidden = false; $('[data-try-box]').textContent = '';
    say(text || '');
    if (text) form.scrollIntoView({ block: 'center' }); else window.scrollTo(0, 0);
  }
  function load() {
    clearTimeout(timer);
    var asked = me;
    post('/api/shops/me', { id: me.id, key: me.key }).then(function (r) {
      if (me !== asked) return;
      if (r.status === 404) return leave('We can\u2019t find that shop. The link may be incomplete, or the shop was removed. You can ask to join again here, or write to us.');
      if (r.status !== 200) return tell('We couldn\u2019t load your dashboard. Please try again in a moment.');
      draw(r.data);
      if (r.data.loading) timer = setTimeout(load, 5000);
    }, function () { if (me === asked) tell('We couldn\u2019t load your dashboard. Check your connection and try again.'); });
  }
  function tell(text) { note.textContent = text; note.hidden = !text; }
  function draw(v) {
    document.title = v.name + ' \u2013 PPOEESQUE';
    d('name').textContent = v.name;
    d('domain').textContent = v.domain;
    d('status').textContent = STATUS[v.status] || v.status;
    d('status').dataset.state = v.status;
    keep.hidden = byLink && v.status !== 'pending';
    $('[data-link]').value = link();
    live.hidden = v.status !== 'approved';
    myDomain = v.domain;
    if (v.status === 'approved' && !reqAt) loadReqs();
    if (v.status === 'pending') return tell('Thank you. We look at every shop ourselves and email you as soon as yours is live. There is nothing you need to do until then.');
    if (v.status === 'paused') return tell('Your finder is paused. Write to us if you\u2019d like it switched back on.');
    tell(v.problem ? 'We couldn\u2019t read your product list. Check that your shop is open to visitors (not password protected), then press "Read my products again".'
      : v.loading ? 'We\u2019re getting your pieces ready. This takes a few minutes; you can leave this page and come back.' : '');

    var capped = v.products >= v.limitProducts;
    d('ready').textContent = num(v.ready);
    d('ready-sub').textContent = 'of ' + num(v.products) + (capped ? ' (the pilot covers your first ' + num(v.limitProducts) + ')' : v.products === 1 ? ' piece in your shop' : ' pieces in your shop');
    d('used').textContent = num(v.searches.used);
    d('used-sub').textContent = 'of ' + num(v.searches.limit) + ' included. Each visitor can search ' + num(v.visitorDaily) + ' times a day.';
    d('shown').textContent = v.listed ? num(v.shown) : '\u2013';
    d('shown-sub').textContent = v.listed ? 'times your pieces appeared in results' : 'Switched off in your settings';
    bar.hidden = !v.loading || !v.products;
    bar.firstElementChild.style.width = (v.products ? Math.round(100 * v.ready / v.products) : 0) + '%';

    $('[data-code]').textContent = '<div data-ppq-shop="' + v.id + '"></div>\n<script src="' + v.script + '" defer></' + 'script>';
    d('domain2').textContent = v.domain;
    $('[data-set="listed"]').checked = !!v.listed;
    $('[data-set="kind"]').value = v.kind === 'preowned' ? 'preowned' : 'new';
    d('refreshed').textContent = v.refreshed ? 'Last read ' + new Date(v.refreshed).toLocaleString('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + '. We read it again every day.' : '';

    var box = $('[data-try-box]');
    $('[data-try]').hidden = !(v.ready > 0);
    if (v.ready > 0 && !box.firstChild) {
      var el = document.createElement('div');
      el.setAttribute('data-ppq-shop', v.id);
      el.setAttribute('data-key', me.key);
      el.setAttribute('data-title', 'Find the look in ' + v.name);
      box.appendChild(el);
      if (window.PPOEESQUE && window.PPOEESQUE.mountShopFinders) window.PPOEESQUE.mountShopFinders();
      else { var s = document.createElement('script'); s.src = v.script; document.head.appendChild(s); }
    }
  }
  // ----- Requests from shoppers: pieces people asked PPOEESQUE for, which this shop can offer -----
  var OFFER_ERR = {
    url: 'Paste the link to a product page in your own shop.',
    product: 'We couldn\u2019t read that product page. Check the link, and that the product is visible in your shop.',
    again: 'You already offered that piece for this request.',
    too_many: 'You can offer up to 3 pieces for one request.',
    full: 'This request already has all the offers it can show.',
    request: 'This request was just closed.',
    not_live: 'Your shop isn\u2019t live yet.',
    slow_down: 'That\u2019s a lot of offers. Please wait a while and try again.',
    other: 'That didn\u2019t work. Please try again in a moment.'
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function https(u) { return typeof u === 'string' && u.indexOf('https://') === 0 ? u : ''; }
  function place(code) { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch (e) { return code; } }
  function price(v, c) { try { return new Intl.NumberFormat('en', { style: 'currency', currency: c || 'EUR' }).format(v); } catch (e) { return v + ' ' + (c || ''); } }
  function day(t) { return new Date(t).toLocaleDateString('en', { day: 'numeric', month: 'short' }); }
  function loadReqs() {
    if (!me) return;
    var asked = me;
    reqAt = Date.now();
    post('/api/shops/requests', { id: me.id, key: me.key }).then(function (r) { if (me === asked && r.status === 200) drawReqs(r.data); }, function () {});
  }
  function drawReqs(data) {
    var list = data.requests || [], max = data.perShop || 3;
    reqs.hidden = !data.live;
    d('req-count').textContent = list.length ? '(' + list.length + ')' : '';
    if (!list.length) { reqList.innerHTML = '<p class="ppq-shops__fine">No open requests right now. New ones show up here.</p>'; return; }
    reqList.innerHTML = list.map(function (r) {
      var pic = https(r.photo), facts = [];
      if (r.budget) facts.push('Budget: ' + esc(r.budget));
      if (r.country) facts.push('Ships to: ' + esc(place(r.country)));
      facts.push('Asked ' + esc(day(r.created)));
      facts.push(r.offers === 1 ? '1 offer so far' : r.offers + ' offers so far');
      var mine = (r.mine || []).map(function (o) {
        return '<li><span>You offered <a href="' + esc(https(o.url)) + '" target="_blank" rel="noopener">' + esc(o.title) + '</a>' + (o.price != null ? ' \u00b7 ' + esc(price(o.price, o.currency)) : '') + '</span>'
          + '<button type="button" class="ppq-shops__leave" data-withdraw="' + esc(o.id) + '">Take it back</button></li>';
      }).join('');
      var form = (r.mine || []).length >= max ? '' : '<details class="ppq-shops__offer"><summary class="ppq-label">Offer a piece</summary><form data-offer="' + esc(r.id) + '" novalidate>'
        + '<label class="ppq-shops__field"><span class="ppq-label">Link to the product in your shop</span><input type="url" name="url" required maxlength="600" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://' + esc(myDomain) + '/products/..."></label>'
        + '<label class="ppq-shops__field"><span class="ppq-label">Note to the shopper (optional)</span><input type="text" name="note" maxlength="300" placeholder="Size 38, one left"></label>'
        + '<p class="ppq-shops__msg" data-offer-msg role="alert" hidden></p>'
        + '<button type="submit" class="ppq-cta">Offer this piece</button></form></details>';
      return '<article class="ppq-shops__req' + (pic ? '' : ' ppq-shops__req--nopic') + '">'
        + (pic ? '<a class="ppq-shops__req-pic" href="' + esc(pic) + '" target="_blank" rel="noopener"><img src="' + esc(pic) + '" alt="The piece the shopper is looking for" loading="lazy"></a>' : '')
        + '<div class="ppq-shops__req-body"><h3>' + esc(r.label) + '</h3>'
        + (r.likely || r.details ? '<p class="ppq-shops__fine">' + (r.likely ? 'Likely ' + esc(r.likely) + ' (our finder\u2019s guess)' : '') + (r.likely && r.details ? '<br>' : '') + esc(r.details) + '</p>' : '')
        + (r.note ? '<p class="ppq-shops__req-note">\u201c' + esc(r.note) + '\u201d</p>' : '')
        + '<p class="ppq-shops__fine">' + facts.join(' \u00b7 ') + '</p>'
        + (mine ? '<ul class="ppq-shops__req-mine">' + mine + '</ul>' : '') + form + '</div></article>';
    }).join('');
  }
  reqList.addEventListener('submit', function (e) {
    var f = e.target.closest('[data-offer]');
    if (!f || !me) return;
    e.preventDefault();
    var msg = f.querySelector('[data-offer-msg]'), btn = f.querySelector('button[type="submit"]');
    var url = String(f.elements.url.value || '').trim();
    var fail = function (text) { msg.textContent = text; msg.hidden = false; btn.disabled = false; btn.textContent = 'Offer this piece'; };
    if (!url) return fail(OFFER_ERR.url);
    btn.disabled = true; btn.textContent = 'Checking the link\u2026'; msg.hidden = true;
    post('/api/shops/offer', { id: me.id, key: me.key, request: f.getAttribute('data-offer'), url: url, note: String(f.elements.note.value || '').trim() }).then(function (r) {
      if (r.status === 200) return drawReqs(r.data);
      fail(OFFER_ERR[r.data.error] || OFFER_ERR.other);
      if (r.status === 404) loadReqs();
    }, function () { fail(OFFER_ERR.other); });
  });
  reqList.addEventListener('click', function (e) {
    var b = e.target.closest('[data-withdraw]');
    if (!b || !me || !confirm('Take this offer back? The shopper no longer sees it.')) return;
    b.disabled = true;
    post('/api/shops/withdraw', { id: me.id, key: me.key, offer: b.getAttribute('data-withdraw') }).then(function (r) { if (r.status === 200) drawReqs(r.data); else loadReqs(); }, function () { b.disabled = false; });
  });
  // Coming back to the tab after a while shows new requests.
  document.addEventListener('visibilitychange', function () { if (!document.hidden && me && reqAt && Date.now() - reqAt > 60000 && !reqList.querySelector('details[open]')) loadReqs(); });

  function update(change, el) {
    if (!me) return;
    if (el) el.disabled = true;
    post('/api/shops/update', Object.assign({ id: me.id, key: me.key }, change)).then(function (r) {
      if (el) el.disabled = false;
      if (r.status !== 200) return tell('That didn\u2019t save. Please try again in a moment.');
      draw(r.data);
      if (change.refresh && !r.data.loading && !r.data.problem) tell('Your pieces are up to date. You can read the list again every 10 minutes.');
      clearTimeout(timer);
      if (r.data.loading) timer = setTimeout(load, 5000);
    }, function () { if (el) el.disabled = false; tell('That didn\u2019t save. Check your connection and try again.'); });
  }
  function copy(text, btn) {
    var label = btn.textContent;
    var ok = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = label; }, 1600); };
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(text).then(ok, function () { old(); });
    old();
    function old() {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { if (document.execCommand('copy')) ok(); } catch (e) {}
      t.remove();
    }
  }
  dash.addEventListener('click', function (e) {
    var c = e.target.closest('[data-copy]');
    if (c) return copy(c.dataset.copy === 'code' ? $('[data-code]').textContent : $('[data-link]').value, c);
    if (e.target.closest('[data-refresh]')) return update({ refresh: true }, e.target.closest('[data-refresh]'));
    if (e.target.closest('[data-leave]') && confirm('Leave this dashboard on this device? Keep your dashboard link: you need it to come back.')) leave('');
  });
  dash.addEventListener('change', function (e) {
    var s = e.target.closest('[data-set]');
    if (!s) return;
    update(s.dataset.set === 'listed' ? { listed: s.checked } : { kind: s.value }, s);
  });
  $('[data-link]').addEventListener('focus', function () { this.select(); });
  window.addEventListener('hashchange', function () { var h = fromHash(); if (h && (!me || h.id !== me.id || h.key !== me.key)) open(h, true); });

  var start = fromHash();
  if (start) open(start, true);
  else { start = remembered(); if (start) open(start, false); }
})();

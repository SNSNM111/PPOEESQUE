/* Trending now (sections/ppq-trending.liquid): the trends come from the app, and each trend's
   pieces load when the visitor scrolls near it, so prices are fresh. Plain ASCII only. */
(function () {
  var root = document.querySelector('[data-ppq-trending]');
  if (!root) return;
  var API = (root.dataset.api || '').replace(/\/$/, '');
  var COUNTRY = root.dataset.country || '';
  var LANG = root.dataset.lang || 'en';
  var FIRST = 6; // pieces shown on a phone before "Show all"
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var box = $('[data-trends]');

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function money(amount, currency) {
    try { return new Intl.NumberFormat(LANG, { style: 'currency', currency: currency, maximumFractionDigits: 0 }).format(Math.round(amount)); }
    catch (e) { return Math.round(amount) + ' ' + currency; }
  }
  function get(path) {
    return fetch(API + path).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  var two = function (n) { return (n < 10 ? '0' : '') + n; };

  function card(p) {
    var a = el('a', 'ppq-tr__card');
    a.href = p.url;
    a.target = '_blank';
    a.rel = 'noopener';
    var pic = el('span', 'ppq-tr__pic');
    var img = new Image();
    img.loading = 'lazy';
    img.decoding = 'async';
    img.alt = '';
    img.onerror = function () { a.remove(); };
    // Square and wide product shots are shown whole on the tile; tall ones fill it.
    img.onload = function () { if (img.naturalWidth / img.naturalHeight > 0.95) pic.classList.add('ppq-tr__pic--fit'); };
    img.src = p.image;
    pic.appendChild(img);
    pic.appendChild(el('span', 'ppq-tr__tag' + (p.preloved ? ' ppq-tr__tag--used' : ''), p.preloved ? 'Pre-owned' : 'New'));
    if (p.sponsored) pic.appendChild(el('span', 'ppq-tr__tag ppq-tr__tag--ad', 'Sponsored'));
    a.appendChild(pic);
    a.appendChild(el('span', 'ppq-label ppq-tr__by', p.designer));
    a.appendChild(el('span', 'ppq-tr__name', p.title));
    var price = el('span', 'ppq-tr__price', money(p.price, p.currency));
    if (p.was && p.off >= 5) {
      price.appendChild(document.createTextNode(' '));
      price.appendChild(el('s', '', money(p.was, p.currency)));
      price.appendChild(el('em', '', ' -' + p.off + '%'));
    }
    a.appendChild(price);
    a.appendChild(el('span', 'ppq-tr__shop', p.source)); // the arrow after it is drawn in CSS: as a character, iPhones turn it into an emoji
    a.setAttribute('aria-label', p.designer + ', ' + p.title + ', ' + money(p.price, p.currency) + ', at ' + p.source + ' (opens the shop in a new tab)');
    return a;
  }

  function skeleton(grid) {
    for (var i = 0; i < 5; i++) {
      var c = el('div', 'ppq-tr__card ppq-tr__card--wait');
      c.appendChild(el('span', 'ppq-tr__pic'));
      c.appendChild(el('span', 'ppq-tr__line'));
      c.appendChild(el('span', 'ppq-tr__line ppq-tr__line--short'));
      grid.appendChild(c);
    }
  }

  function load(sec, key) {
    if (sec.dataset.state) return;
    sec.dataset.state = 'loading';
    var grid = $('[data-grid]', sec), more = $('[data-more]', sec), msg = $('[data-msg]', sec);
    grid.textContent = '';
    msg.hidden = true;
    skeleton(grid);
    get('/api/trends/' + key + (COUNTRY ? '?country=' + encodeURIComponent(COUNTRY) : '')).then(function (data) {
      grid.textContent = '';
      var pieces = data.pieces || [];
      if (!pieces.length) throw new Error(data.error || 'empty');
      pieces.forEach(function (p, i) {
        var c = card(p);
        if (i >= FIRST) c.classList.add('ppq-tr__card--more');
        grid.appendChild(c);
      });
      sec.dataset.state = 'done';
      if (pieces.length > FIRST) {
        more.hidden = false;
        more.textContent = 'Show all ' + pieces.length;
      }
    }).catch(function (err) {
      grid.textContent = '';
      sec.dataset.state = '';
      msg.hidden = false;
      msg.textContent = '';
      msg.appendChild(document.createTextNode(err && err.message === 'empty' ? 'No pieces for this trend right now. ' : 'These pieces couldn\u2019t be loaded. '));
      var again = el('button', 'ppq-tr__again', 'Try again');
      again.type = 'button';
      again.addEventListener('click', function () { load(sec, key); });
      msg.appendChild(again);
    });
  }

  function build(list) {
    var index = $('[data-index]'), ol = $('[data-index-list]');
    var watch = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        watch.unobserve(e.target);
        load(e.target, e.target.dataset.key);
      });
    }, { rootMargin: '700px 0px' }) : null;
    box.textContent = '';
    var names = [];
    list.trends.forEach(function (t, i) {
      var sec = el('section', 'ppq-tr__trend');
      sec.id = 'trend-' + t.key;
      sec.dataset.key = t.key;
      var wrap = el('div', 'ppq-container');
      var head = el('div', 'ppq-tr__thead');
      head.appendChild(el('span', 'ppq-label ppq-tr__num', two(i + 1) + ' / ' + two(list.trends.length)));
      head.appendChild(el('h2', 'ppq-tr__title', t.title));
      var side = el('div', 'ppq-tr__side');
      side.appendChild(el('p', 'ppq-tr__text', t.text));
      side.appendChild(el('p', 'ppq-label ppq-tr__src', 'Reported by ' + t.sources.join(' \u00b7 ')));
      head.appendChild(side);
      wrap.appendChild(head);
      var grid = el('div', 'ppq-tr__grid');
      grid.setAttribute('data-grid', '');
      wrap.appendChild(grid);
      var msg = el('p', 'ppq-tr__msg');
      msg.setAttribute('data-msg', '');
      msg.hidden = true;
      wrap.appendChild(msg);
      var more = el('button', 'ppq-tr__more');
      more.type = 'button';
      more.setAttribute('data-more', '');
      more.hidden = true;
      more.addEventListener('click', function () { sec.classList.add('ppq-tr__trend--all'); more.hidden = true; });
      wrap.appendChild(more);
      sec.appendChild(wrap);
      box.appendChild(sec);

      var li = el('li');
      var a = el('a', '', t.title);
      a.href = '#trend-' + t.key;
      a.addEventListener('click', function () { load(sec, t.key); });
      li.appendChild(el('span', 'ppq-label', two(i + 1)));
      li.appendChild(a);
      ol.appendChild(li);
      t.sources.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });

      if (watch) watch.observe(sec); else load(sec, t.key);
    });
    index.hidden = !list.trends.length;
    var season = $('[data-season]');
    if (season && list.season) season.textContent = ' \u00b7 ' + list.season;
    var src = $('[data-sources]');
    if (src && names.length) {
      $('[data-sources-list]').textContent = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
      src.hidden = false;
    }
    // A link straight to one trend (#trend-skirts): go there once the page has its sections.
    if (location.hash.indexOf('#trend-') === 0) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) { load(target, target.dataset.key); target.scrollIntoView(); }
    }
  }

  function start() {
    get('/api/trends').then(function (list) {
      if (!list.trends || !list.trends.length) throw new Error('none');
      build(list);
    }).catch(function () {
      box.textContent = '';
      var wrap = el('div', 'ppq-container');
      var p = el('p', 'ppq-tr__msg', 'The trends couldn\u2019t be loaded right now. ');
      var again = el('button', 'ppq-tr__again', 'Try again');
      again.type = 'button';
      again.addEventListener('click', start);
      p.appendChild(again);
      wrap.appendChild(p);
      box.appendChild(wrap);
    });
  }
  start();
})();

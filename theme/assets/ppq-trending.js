/* Trending items: the page (sections/ppq-trending.liquid) and the three rows on the homepage
   (snippets/ppq-trending-row.liquid). The trends and their categories come from the app, and each
   trend's pieces load when the visitor scrolls near it, so prices are fresh. Plain ASCII only. */
(function () {
  if (window.ppqTrendingReady) return;
  window.ppqTrendingReady = true;
  var root = document.querySelector('[data-ppq-trending]');      // the page
  var strip = document.querySelector('[data-ppq-trending-row]'); // the row on the homepage
  if (!root && !strip) return;
  var from = (root || strip).dataset;
  var API = (from.api || '').replace(/\/$/, '');
  var COUNTRY = from.country || '';
  var LANG = from.lang || 'en';
  var FIRST = 6; // pieces shown on a phone before "Show all"
  var $ = function (s, el) { return (el || root).querySelector(s); };
  var box = root ? $('[data-trends]') : null;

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

  /* Categories: All first, then the ones the app lists (Women, Men, Shoes, Bags...). */
  function inCat(t, cat) { return cat === 'all' || (t.cats || []).indexOf(cat) >= 0; }
  function catNames(t, cats) {
    return (cats || []).filter(function (c) { return (t.cats || []).indexOf(c.key) >= 0; }).map(function (c) { return c.title; }).join(', ');
  }
  function tabs(box, cats, current, pick) {
    if (!box) return;
    box.textContent = '';
    if (!cats || !cats.length) { box.hidden = true; return; }
    [{ key: 'all', title: 'All' }].concat(cats).forEach(function (c) {
      var b = el('button', 'ppq-cat', c.title);
      b.type = 'button';
      b.setAttribute('aria-pressed', c.key === current ? 'true' : 'false');
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-pressed') === 'true') return;
        Array.prototype.forEach.call(box.children, function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        pick(c.key);
      });
      box.appendChild(b);
    });
    box.hidden = false;
  }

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
    var names = [], items = [];
    list.trends.forEach(function (t, i) {
      var sec = el('section', 'ppq-tr__trend');
      sec.id = 'trend-' + t.key;
      sec.dataset.key = t.key;
      var wrap = el('div', 'ppq-container');
      var head = el('div', 'ppq-tr__thead');
      var num = el('span', 'ppq-label ppq-tr__num', two(i + 1) + ' / ' + two(list.trends.length));
      head.appendChild(num);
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
      var liNum = el('span', 'ppq-label', two(i + 1));
      li.appendChild(liNum);
      li.appendChild(a);
      ol.appendChild(li);
      items.push({ t: t, sec: sec, li: li, num: num, liNum: liNum });
      t.sources.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });

      if (watch) watch.observe(sec); else load(sec, t.key);
    });
    index.hidden = !list.trends.length;

    /* One category at a time: its trends, numbered again from 01. The address keeps the choice
       (&cat=men), so a category can be linked to. A hidden trend loads once it is shown. */
    function apply(cat) {
      var total = list.trends.filter(function (t) { return inCat(t, cat); }).length, n = 0;
      items.forEach(function (it) {
        var on = inCat(it.t, cat);
        it.sec.hidden = !on;
        it.li.hidden = !on;
        if (!on) return;
        n++;
        var kinds = catNames(it.t, list.categories);
        it.num.textContent = two(n) + ' / ' + two(total) + (kinds ? ' \u00b7 ' + kinds : '');
        it.liNum.textContent = two(n);
      });
      try {
        var u = new URL(location.href);
        if (cat === 'all') u.searchParams.delete('cat'); else u.searchParams.set('cat', cat);
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      } catch (e) { /* the address stays as it was */ }
    }
    var first = 'all';
    try {
      var asked = new URLSearchParams(location.search).get('cat');
      if (asked && (list.categories || []).some(function (c) { return c.key === asked; })) first = asked;
    } catch (e) { /* no category asked for */ }
    tabs($('[data-cats]'), list.categories, first, apply);
    apply(first);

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
  if (root) start();

  /* The rows on the homepage: for a few trends (a different set every day), a few pieces each,
     new and pre-owned in turn, in three rows that swipe sideways as one. Each trend fills its own
     places, two trends at a time, so the first pieces show quickly. A category above the rows
     shows that category's trends. Nothing to show at all: the section hides. */
  function row(strip) {
    var track = $('[data-row]', strip), all = $('[data-all]', strip), catBox = $('[data-cats]', strip);
    var prev = $('[data-prev]', strip), next = $('[data-next]', strip);
    var links = strip.querySelectorAll('[data-all-link]');
    var allUrl = strip.dataset.allUrl || (all ? all.getAttribute('href') : '') || '';
    var many = Math.max(1, Number(strip.dataset.trends) || 6);
    var CARDS = 24; // three rows of eight
    var still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    var begun = false, tick = 0, list = null, turn = 0, kept = {};

    function arrows() {
      var max = track.scrollWidth - track.clientWidth - 2;
      prev.disabled = track.scrollLeft <= 2;
      next.disabled = track.scrollLeft >= max;
    }
    function later() {
      if (tick) return;
      tick = requestAnimationFrame(function () { tick = 0; arrows(); });
    }
    function step(dir) {
      track.scrollBy({ left: dir * Math.max(track.clientWidth * 0.8, 200), behavior: still ? 'auto' : 'smooth' });
    }
    prev.addEventListener('click', function () { step(-1); });
    next.addEventListener('click', function () { step(1); });
    track.addEventListener('scroll', later, { passive: true });
    window.addEventListener('resize', later);

    /* n pieces of a trend: new and pre-owned in turn, new first. */
    function mix(pieces, n) {
      var fresh = pieces.filter(function (p) { return !p.preloved; });
      var used = pieces.filter(function (p) { return p.preloved; });
      var out = [];
      while (out.length < n && (fresh.length || used.length)) {
        if (fresh.length) out.push(fresh.shift());
        if (out.length < n && used.length) out.push(used.shift());
      }
      return out;
    }

    /* A trend's pieces, asked for once and kept while the page is open. */
    function pieces(key) {
      if (!kept[key]) {
        kept[key] = get('/api/trends/' + key + (COUNTRY ? '?country=' + encodeURIComponent(COUNTRY) : '')).then(function (d) { return d.pieces || []; });
        kept[key].catch(function () { delete kept[key]; });
      }
      return kept[key];
    }

    /* Which trends to show: a different set every day. For All, one from each category in turn,
       so women's and men's pieces, shoes, bags and accessories all show up. */
    function choose(cat) {
      var day = Math.floor(Date.now() / 86400000);
      var turned = function (pool) {
        var out = [];
        for (var i = 0; i < pool.length; i++) out.push(pool[(day + i) % pool.length]);
        return out;
      };
      var cats = list.categories || [];
      if (cat !== 'all' || !cats.length) return turned(list.trends.filter(function (t) { return inCat(t, cat); })).slice(0, many);
      var pools = cats.map(function (c) { return turned(list.trends.filter(function (t) { return inCat(t, c.key); })); });
      var out = [];
      while (out.length < many && pools.some(function (p) { return p.length; })) {
        pools.forEach(function (p) {
          while (p.length && out.length < many) {
            var t = p.shift();
            if (out.indexOf(t) < 0) { out.push(t); break; }
          }
        });
      }
      return out;
    }

    function show(cat) {
      var mine = ++turn;
      var chosen = choose(cat);
      Array.prototype.forEach.call(track.querySelectorAll('.ppq-tr__card'), function (c) { c.remove(); });
      all.hidden = true;
      track.scrollLeft = 0;
      strip.classList.remove('is-ready');

      // "See all" opens the Trending items page on the same category.
      var href = allUrl + (cat === 'all' ? '' : (allUrl.indexOf('?') < 0 ? '?' : '&') + 'cat=' + encodeURIComponent(cat));
      Array.prototype.forEach.call(links, function (a) { a.href = href; });
      var count = $('[data-all-count]', strip);
      if (count) {
        var total = list.trends.filter(function (t) { return inCat(t, cat); }).length;
        var name = '';
        (list.categories || []).forEach(function (c) { if (c.key === cat) name = c.title + ' \u00b7 '; });
        count.textContent = name + total + (total === 1 ? ' trend' : ' trends');
      }

      // Grey places until the pieces arrive. A column is one trend's three pieces, and the trends
      // take turns, column by column, so the first screen shows several of them.
      var columns = Math.min(3, Math.max(1, Math.round(CARDS / 3 / Math.max(1, chosen.length))));
      var per = columns * 3;
      var places = chosen.map(function () { return []; });
      for (var col = 0; col < columns; col++) {
        chosen.forEach(function (t, i) {
          for (var k = 0; k < 3; k++) {
            var w = el('div', 'ppq-tr__card ppq-tr__card--wait');
            w.setAttribute('aria-hidden', 'true');
            w.appendChild(el('span', 'ppq-tr__pic'));
            w.appendChild(el('span', 'ppq-tr__line'));
            w.appendChild(el('span', 'ppq-tr__line ppq-tr__line--short'));
            track.insertBefore(w, all);
            places[i].push(w);
          }
        });
      }

      var at = 0, left = chosen.length, shown = 0;
      function end() {
        // Nothing at all on the first load: no section. Otherwise the last tile leads to the page.
        if (!shown && cat === 'all') { strip.hidden = true; return; }
        all.hidden = false;
        strip.classList.add('is-ready');
      }
      function done() {
        if (mine !== turn) return;
        left--;
        if (!left) end();
        arrows();
      }
      function one() {
        if (mine !== turn || at >= chosen.length) return;
        var i = at++;
        pieces(chosen[i].key).then(function (got) {
          if (mine !== turn) return;
          var picked = mix(got, per);
          places[i].forEach(function (w, k) {
            if (!picked[k]) { w.remove(); return; }
            var c = card(picked[k]);
            c.querySelector('img').addEventListener('error', later);
            track.replaceChild(c, w);
            shown++;
          });
        }).catch(function () {
          if (mine !== turn) return;
          places[i].forEach(function (w) { w.remove(); });
        }).then(function () { done(); one(); });
      }
      if (!left) { end(); arrows(); return; }
      one();
      one();
    }

    function begin() {
      if (begun) return;
      begun = true;
      get('/api/trends').then(function (got) {
        if (!got.trends || !got.trends.length) throw new Error('none');
        list = got;
        var season = $('[data-season]', strip);
        if (season && list.season) season.textContent = ' \u00b7 ' + list.season;
        tabs(catBox, list.categories, 'all', show);
        show('all');
      }).catch(function () { strip.hidden = true; });
    }

    if ('IntersectionObserver' in window) {
      var watch = new IntersectionObserver(function (entries) {
        if (!entries.some(function (e) { return e.isIntersecting; })) return;
        watch.disconnect();
        begin();
      }, { rootMargin: '600px 0px' });
      watch.observe(strip);
    } else begin();
  }
  if (strip) row(strip);
})();

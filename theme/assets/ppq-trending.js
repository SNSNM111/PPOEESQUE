/* Trending items: the page (sections/ppq-trending.liquid) and the three rows on the homepage (one trend each)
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
  var LEFT = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg>';
  var RIGHT = '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg>';
  var STILL = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* Move a row of pieces by most of a screen, for the arrows. */
  function slide(track, dir) {
    track.scrollBy({ left: dir * Math.max(track.clientWidth * 0.8, 200), behavior: STILL ? 'auto' : 'smooth' });
  }

  /* Categories: All first, then the ones the app lists (Women, Men, Shoes, Bags...). */
  function inCat(t, cat) { return cat === 'all' || (t.cats || []).indexOf(cat) >= 0; }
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
    // On the picture: only a reduction, like in the app. New or pre-owned is said under it.
    if (p.was && p.off >= 5) pic.appendChild(el('span', 'ppq-tr__tag', '-' + p.off + '%'));
    if (p.sponsored) pic.appendChild(el('span', 'ppq-tr__tag ppq-tr__tag--ad', 'Sponsored'));
    a.appendChild(pic);
    // Designer first, then the piece, the price, and where it is sold.
    a.appendChild(el('span', 'ppq-label ppq-tr__by', p.designer));
    a.appendChild(el('span', 'ppq-tr__name', p.title));
    var price = el('span', 'ppq-tr__price', money(p.price, p.currency));
    if (p.was && p.off >= 5) {
      price.appendChild(document.createTextNode(' '));
      price.appendChild(el('s', '', money(p.was, p.currency)));
    }
    a.appendChild(price);
    // The arrow after the shop is drawn in CSS: as a character, iPhones turn it into an emoji.
    a.appendChild(el('span', 'ppq-tr__shop', (p.preloved ? 'Pre-owned' : 'New') + ' \u00b7 ' + p.source));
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
    var grid = $('[data-grid]', sec), msg = $('[data-msg]', sec);
    grid.textContent = '';
    msg.hidden = true;
    skeleton(grid);
    get('/api/trends/' + key + (COUNTRY ? '?country=' + encodeURIComponent(COUNTRY) : '')).then(function (data) {
      grid.textContent = '';
      var pieces = data.pieces || [];
      if (!pieces.length) throw new Error(data.error || 'empty');
      pieces.forEach(function (p) { grid.appendChild(card(p)); });
      sec.dataset.state = 'done';
      if (sec.ppqArrows) sec.ppqArrows();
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
      // As in the app: the number, a thin line, then the trend's name. Arrows for a mouse.
      var head = el('div', 'ppq-tr__thead');
      var num = el('span', 'ppq-label ppq-tr__num', two(i + 1));
      head.appendChild(num);
      head.appendChild(el('span', 'ppq-tr__rule'));
      var nav = el('div', 'ppq-trow__nav');
      nav.hidden = true;
      var prev = el('button', 'ppq-trow__btn'), next = el('button', 'ppq-trow__btn');
      prev.type = next.type = 'button';
      prev.setAttribute('aria-label', 'Earlier items: ' + t.title);
      next.setAttribute('aria-label', 'More items: ' + t.title);
      prev.innerHTML = LEFT;
      next.innerHTML = RIGHT;
      nav.appendChild(prev);
      nav.appendChild(next);
      head.appendChild(nav);
      wrap.appendChild(head);
      wrap.appendChild(el('h2', 'ppq-tr__title', t.title));
      var grid = el('div', 'ppq-trow__track ppq-tr__track');
      grid.setAttribute('data-grid', '');
      skeleton(grid); // grey places until the trend is near the screen and its pieces arrive
      wrap.appendChild(grid);
      var msg = el('p', 'ppq-tr__msg');
      msg.setAttribute('data-msg', '');
      msg.hidden = true;
      wrap.appendChild(msg);
      sec.appendChild(wrap);
      box.appendChild(sec);

      var arrows = function () {
        var max = grid.scrollWidth - grid.clientWidth - 2;
        prev.disabled = grid.scrollLeft <= 2;
        next.disabled = grid.scrollLeft >= max;
        nav.hidden = max <= 2;
      };
      sec.ppqArrows = arrows;
      grid.addEventListener('scroll', function () { requestAnimationFrame(arrows); }, { passive: true });
      prev.addEventListener('click', function () { slide(grid, -1); });
      next.addEventListener('click', function () { slide(grid, 1); });
      items.push({ t: t, sec: sec, num: num });
      t.sources.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });

      if (watch) watch.observe(sec); else load(sec, t.key);
    });
    window.addEventListener('resize', function () { items.forEach(function (it) { it.sec.ppqArrows(); }); });

    /* One category at a time: its trends, numbered again from 01. The address keeps the choice
       (&cat=men), so a category can be linked to. A hidden trend loads once it is shown. */
    function apply(cat) {
      var n = 0;
      items.forEach(function (it) {
        var on = inCat(it.t, cat);
        it.sec.hidden = !on;
        if (!on) return;
        n++;
        it.num.textContent = two(n);
      });
      items.forEach(function (it) { if (!it.sec.hidden) it.sec.ppqArrows(); });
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
    if (season && list.season) season.textContent = (season.parentNode.textContent.trim() ? ' \u00b7 ' : '') + list.season;
    var src = $('[data-sources]');
    if (src && names.length) {
      $('[data-sources-list]').textContent = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
      src.hidden = false;
    }
    // A link straight to one trend (#trend-skirts): go there once the page has its sections.
    // The trends above it grow as their pieces arrive, which would push it off the screen, so it
    // is put back in place for a few seconds, until the visitor scrolls or taps.
    if (location.hash.indexOf('#trend-') === 0) {
      var target = document.getElementById(location.hash.slice(1));
      if (target && !target.hidden) {
        load(target, target.dataset.key);
        target.scrollIntoView();
        var until = Date.now() + 7000, mine = false;
        var hold = setInterval(function () {
          if (mine || Date.now() > until) { clearInterval(hold); return; }
          target.scrollIntoView();
        }, 250);
        ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (ev) {
          window.addEventListener(ev, function () { mine = true; }, { passive: true, once: true });
        });
      }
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

  /* The rows on the homepage: three trends (a different set every day), one row each, with the
     trend's name above its pieces. A row shows the trend's pieces, new and pre-owned in turn, and
     swipes sideways on its own. A category above the rows shows that category's trends. Nothing
     to show at all: the section hides. */
  function row(strip) {
    var rows = $('[data-rows]', strip), catBox = $('[data-cats]', strip);
    var links = strip.querySelectorAll('[data-all-link]');
    var allUrl = strip.dataset.allUrl || '';
    var many = Math.max(1, Number(strip.dataset.trends) || 3);
    var PER = 10;  // pieces in a row
    var WAIT = 6;  // grey places while a row loads
    var begun = false, tick = 0, list = null, turn = 0, kept = {}, live = [];
    var ARROW = '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6"/></svg>';

    function arrows() {
      live.forEach(function (r) {
        var max = r.track.scrollWidth - r.track.clientWidth - 2;
        r.prev.disabled = r.track.scrollLeft <= 2;
        r.next.disabled = r.track.scrollLeft >= max;
        // A row that fits on the screen needs no arrows.
        r.nav.hidden = max <= 2;
      });
    }
    function later() {
      if (tick) return;
      tick = requestAnimationFrame(function () { tick = 0; arrows(); });
    }
    var step = slide;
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

    /* The Trending items page, on one category, and at one trend if a key is given. */
    function to(cat, key) {
      var u = allUrl + (cat === 'all' ? '' : (allUrl.indexOf('?') < 0 ? '?' : '&') + 'cat=' + encodeURIComponent(cat));
      return key ? u + '#trend-' + key : u;
    }
    function count(cat) { return list.trends.filter(function (t) { return inCat(t, cat); }).length; }
    function catTitle(cat) {
      var name = '';
      (list.categories || []).forEach(function (c) { if (c.key === cat) name = c.title; });
      return name;
    }

    /* Which trends to show, one per row: a different set every day. For All, the first two
       categories (women, men) each give a row and the others (shoes, bags, accessories) take
       turns for the third, day by day. Each choice remembers the category it stands for. */
    function choose(cat) {
      var day = Math.floor(Date.now() / 86400000);
      var turned = function (pool) {
        var out = [];
        for (var i = 0; i < pool.length; i++) out.push(pool[(day + i) % pool.length]);
        return out;
      };
      var of = function (key) { return turned(list.trends.filter(function (t) { return inCat(t, key); })); };
      var cats = list.categories || [];
      if (cat !== 'all' || !cats.length) return of(cat).slice(0, many).map(function (t) { return { t: t, cat: cat }; });
      var pools = cats.slice(0, 2).concat(turned(cats.slice(2))).map(function (c) { return { cat: c.key, pool: of(c.key) }; });
      var out = [], seen = [];
      while (out.length < many && pools.some(function (p) { return p.pool.length; })) {
        pools.forEach(function (p) {
          while (p.pool.length && out.length < many) {
            var t = p.pool.shift();
            if (seen.indexOf(t) < 0) { seen.push(t); out.push({ t: t, cat: p.cat }); break; }
          }
        });
      }
      return out;
    }

    /* One row: the trend's name (it opens the trend on the Trending items page), arrows for a
       mouse, grey places for its pieces, and a last tile that leads to more of its category. */
    function make(t, home, cat, i) {
      var box = el('div', 'ppq-trow__row');
      box.setAttribute('role', 'group');
      var id = 'ppq-trow-' + t.key;
      box.setAttribute('aria-labelledby', id);

      // As in the app: the number and a thin line, then the trend's name under them.
      var head = el('div', 'ppq-trow__rowhead');
      head.appendChild(el('span', 'ppq-label ppq-tr__num', two(i + 1)));
      head.appendChild(el('span', 'ppq-tr__rule'));
      var h = el('h3', 'ppq-trow__rowtitle');
      h.id = id;
      var a = el('a', '', t.title);
      a.href = to(cat, t.key);
      h.appendChild(a);

      var nav = el('div', 'ppq-trow__nav');
      nav.hidden = true;
      var prev = el('button', 'ppq-trow__btn'), next = el('button', 'ppq-trow__btn');
      prev.type = next.type = 'button';
      prev.disabled = next.disabled = true;
      prev.setAttribute('aria-label', 'Earlier items: ' + t.title);
      next.setAttribute('aria-label', 'More items: ' + t.title);
      prev.innerHTML = LEFT;
      next.innerHTML = RIGHT;
      nav.appendChild(prev);
      nav.appendChild(next);
      head.appendChild(nav);
      box.appendChild(head);
      box.appendChild(h);

      var track = el('div', 'ppq-trow__track');
      var waits = [];
      for (var k = 0; k < WAIT; k++) {
        var w = el('div', 'ppq-tr__card ppq-tr__card--wait');
        w.setAttribute('aria-hidden', 'true');
        w.appendChild(el('span', 'ppq-tr__pic'));
        w.appendChild(el('span', 'ppq-tr__line'));
        w.appendChild(el('span', 'ppq-tr__line ppq-tr__line--short'));
        track.appendChild(w);
        waits.push(w);
      }
      var all = el('a', 'ppq-trow__all');
      all.href = to(home);
      all.hidden = true;
      var total = count(home), name = catTitle(home);
      all.appendChild(el('span', 'ppq-label', (name ? name + ' \u00b7 ' : '') + total + (total === 1 ? ' trend' : ' trends')));
      all.appendChild(el('b', '', name ? 'More in ' + name : 'See all trending items'));
      var arrow = el('span', 'ppq-trow__allgo');
      arrow.innerHTML = ARROW;
      all.appendChild(arrow);
      track.appendChild(all);
      box.appendChild(track);

      prev.addEventListener('click', function () { step(track, -1); });
      next.addEventListener('click', function () { step(track, 1); });
      track.addEventListener('scroll', later, { passive: true });
      return { t: t, box: box, track: track, waits: waits, all: all, prev: prev, next: next, nav: nav };
    }

    function show(cat) {
      var mine = ++turn;
      var chosen = choose(cat);
      rows.textContent = '';
      live = [];
      strip.classList.remove('is-ready');

      // "See all" opens the Trending items page on the same category.
      Array.prototype.forEach.call(links, function (a) { a.href = to(cat); });

      var built = chosen.map(function (c, i) { return make(c.t, c.cat, cat, i); });
      built.forEach(function (b) { rows.appendChild(b.box); live.push(b); });

      var at = 0, left = built.length, shown = 0;
      function end() {
        // Nothing at all on the first load: no section.
        if (!shown && cat === 'all') { strip.hidden = true; return; }
        strip.classList.add('is-ready');
      }
      function drop(b) {
        b.box.remove();
        live = live.filter(function (x) { return x !== b; });
      }
      function done() {
        if (mine !== turn) return;
        left--;
        if (!left) end();
        arrows();
      }
      function one() {
        if (mine !== turn || at >= built.length) return;
        var b = built[at++];
        pieces(b.t.key).then(function (got) {
          if (mine !== turn) return;
          var picked = mix(got, PER);
          if (!picked.length) { drop(b); return; }
          b.waits.forEach(function (w) { w.remove(); });
          picked.forEach(function (p) {
            var c = card(p);
            c.querySelector('img').addEventListener('error', later);
            b.track.insertBefore(c, b.all);
          });
          b.all.hidden = false;
          shown += picked.length;
        }).catch(function () {
          if (mine !== turn) return;
          drop(b);
        }).then(function () { done(); one(); });
      }
      if (!left) { end(); return; }
      one();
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
        if (season && list.season) season.textContent = (season.parentNode.textContent.trim() ? ' \u00b7 ' : '') + list.season;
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

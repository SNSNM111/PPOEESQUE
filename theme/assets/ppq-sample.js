/* Example results on the homepage: a few real photos, and real listings for each piece in them,
   searched live by the app. The photos and their pieces come from GET /api/looks; the listings for
   one photo from GET /api/example?look=<key> (kept 10 minutes). Pick a photo, tap a piece, sort.
   When the section is kept closed, its closed block shows the photos as a preview (no listings yet).
   The first piece plays its "reading your photo" moment when the section scrolls into view. */
(() => {
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = u => (typeof u === 'string' && /^https:\/\//.test(u) ? u : '');
  const lang = document.documentElement.lang || 'en';
  const money = (v, cur, digits) => {
    try { return new Intl.NumberFormat(lang, { style: 'currency', currency: cur, maximumFractionDigits: digits, minimumFractionDigits: digits === 0 ? 0 : undefined }).format(v); }
    catch { return `${cur} ${Math.round(v)}`; }
  };
  // Country names, with "the" where English needs it (the Netherlands, the United States).
  const THE = new Set('US GB NL AE PH BS DO GM KY MV MH SB VG VI TC FK FO CF CD CG SC'.split(' '));
  const countryName = c => { try { const n = new Intl.DisplayNames([lang], { type: 'region' }).of(c) || c; return /^en/i.test(lang) && THE.has(c) ? `the ${n}` : n; } catch { return c; } };
  const two = n => String(n).padStart(2, '0');
  const pct = v => `${Math.max(0, Math.min(100, Number(v) || 0))}%`;

  document.querySelectorAll('[data-ppq-sample]').forEach(root => {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    const t = root.dataset;
    const api = t.api.replace(/\/$/, '');
    const country = /^[A-Z]{2}$/.test(t.country || '') ? t.country : '';
    const lookBar = root.querySelector('[data-looks]');
    const tabBar = root.querySelector('[data-tabs]');
    const holder = root.querySelector('[data-panels]');
    const tpl = root.querySelector('template[data-panel]');
    const uid = Math.random().toString(36).slice(2, 7);
    let looks = [], look = 0, at = 0, tabs = [], panels = [];
    const results = new Map(); // look key -> Promise of its listings

    // One listing card, in the same style as the finder's results. Links go to the shop exactly as
    // the app returns them, so the shop knows where the visitor came from.
    const card = (d, n, cur) => {
      const url = safe(d.url), img = safe(d.image);
      const meta = [d.sponsored ? t.tSponsored : '', d.highStreet ? t.tHigh : '', d.condition, d.source].filter(Boolean).join(' · ');
      const near = d.currency && d.currency !== cur && Number.isFinite(d.approx) ? ` <small>≈ ${esc(money(d.approx, cur, 0))}</small>` : '';
      const sortPrice = Number.isFinite(d.approx) ? d.approx : d.price;
      return `<li class="ppq-sm__card" data-order="${n}" data-price="${esc(sortPrice)}" style="--i: ${n}">
        <a class="ppq-sm__link" href="${esc(url)}" target="_blank" rel="noopener">
          <div class="ppq-sm__pic">${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}${d.off > 0 ? `<span class="ppq-sm__off">-${esc(d.off)}%</span>` : ''}</div>
          <p class="ppq-label ppq-sm__meta">${esc(meta)}</p>
          <p class="ppq-sm__title">${esc(d.title)}</p>
          <p class="ppq-sm__price"><b>${esc(money(d.price, d.currency))}</b>${d.was ? ` <s>${esc(money(d.was, d.currency))}</s>` : ''}${near}</p>
        </a>
      </li>`;
    };

    // Show one piece of the chosen photo.
    const show = (i, focus) => {
      if (!tabs.length) return;
      at = (i + tabs.length) % tabs.length;
      tabs.forEach((tab, j) => { tab.setAttribute('aria-selected', j === at); tab.tabIndex = j === at ? 0 : -1; });
      panels.forEach((p, j) => {
        const on = j === at;
        p.hidden = !on;
        p.classList.remove('is-on');
        if (on) { void p.offsetWidth; p.classList.add('is-on'); }
      });
      if (focus) tabs[at].focus();
    };

    // The photos to pick from.
    const drawLooks = () => {
      lookBar.innerHTML = looks.map((L, i) => `<button type="button" class="ppq-sm__look" role="tab" aria-selected="${i === look}"${i === look ? '' : ' tabindex="-1"'}>
          <img src="${esc(safe(L.photo))}" alt="" width="60" height="80" loading="lazy" decoding="async">
          <span><small>${esc(t.tLook)} ${two(i + 1)}</small>${esc(L.label)}</span>
        </button>`).join('');
      [...lookBar.children].forEach((b, i) => b.addEventListener('click', () => pick(i)));
    };

    // The chosen photo: one tab and one panel per piece, then its listings.
    const pick = (i, focus) => {
      look = (i + looks.length) % looks.length;
      [...lookBar.children].forEach((b, j) => { b.setAttribute('aria-selected', j === look); b.tabIndex = j === look ? 0 : -1; });
      if (focus) lookBar.children[look].focus();
      const L = looks[look];
      tabBar.innerHTML = L.pieces.map((p, j) => `<button type="button" class="ppq-sm__tab" role="tab" id="ppq-sm-tab-${uid}-${j}" aria-controls="ppq-sm-panel-${uid}-${j}" aria-selected="${j === 0}"${j ? ' tabindex="-1"' : ''}>
          <img src="${esc(safe(p.thumb))}" alt="" width="40" height="53" loading="lazy">
          <span><small>${two(j + 1)}</small>${esc(p.label)}</span>
        </button>`).join('');
      tabs = [...tabBar.children];
      tabs.forEach((tab, j) => tab.addEventListener('click', () => show(j)));
      panels = L.pieces.map((p, j) => {
        const panel = tpl.content.firstElementChild.cloneNode(true);
        panel.id = `ppq-sm-panel-${uid}-${j}`;
        panel.setAttribute('aria-labelledby', `ppq-sm-tab-${uid}-${j}`);
        panel.dataset.key = p.key;
        panel.hidden = j !== 0;
        const img = panel.querySelector('.ppq-sm__youpic img');
        img.src = safe(L.photo); img.alt = L.alt || '';
        Object.assign(panel.querySelector('.ppq-sm__box').style, { left: pct(p.box.x), top: pct(p.box.y), width: pct(p.box.w), height: pct(p.box.h) });
        panel.querySelector('[data-piece]').textContent = p.label;
        if (p.designer) { const d = panel.querySelector('[data-designer]'); d.querySelector('b').textContent = p.designer; d.hidden = false; }
        return panel;
      });
      holder.replaceChildren(...panels);
      at = 0;
      const credit = root.querySelector('[data-credit]');
      if (credit && L.credit) credit.innerHTML = `${esc(t.tPhoto)} <a href="${esc(safe(L.credit.url))}" target="_blank" rel="noopener">${esc(L.credit.name)}</a>.`;
      if (seen) show(0);
      const key = L.key;
      if (!results.has(key)) {
        results.set(key, fetch(`${api}/api/example?look=${encodeURIComponent(key)}${country ? `&country=${encodeURIComponent(country)}` : ''}`)
          .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
          .catch(err => { results.delete(key); throw err; }));
      }
      results.get(key).then(data => { if (looks[look].key === key) fill(data); }).catch(() => { if (looks[look].key === key) fail(); });
    };

    const fill = data => {
      const cur = data.currency || 'EUR';
      panels.forEach(p => {
        const piece = (data.pieces || []).find(x => x.key === p.dataset.key);
        const live = p.querySelector('[data-live]');
        if (!piece || piece.error) {
          p.querySelectorAll('[data-list]').forEach(l => { l.innerHTML = ''; l.removeAttribute('aria-busy'); });
          live.textContent = t.tError;
          return;
        }
        for (const k of ['preowned', 'new']) {
          const list = p.querySelector(`[data-list="${k}"]`), ds = piece[k] || [];
          list.innerHTML = ds.length ? ds.map((d, n) => card(d, n + 1, cur)).join('') : `<li class="ppq-sm__none">${esc(t.tNone)}</li>`;
          list.removeAttribute('aria-busy');
          const count = p.querySelector(`[data-n="${k}"]`);
          if (count) count.textContent = ds.length || '';
        }
        const r = piece.range, dl = p.querySelector('[data-range]');
        if (r && dl) {
          dl.querySelector('dd').innerHTML = `${esc(r.low === r.high ? money(r.low, cur, 0) : `${money(r.low, cur, 0)}–${money(r.high, cur, 0)}`)} <small>${esc(r.n)} ${esc(t.tListings)}</small>`;
          dl.hidden = false;
        }
        live.textContent = (t.tLive || '').replace('[country]', countryName(data.country));
        p.querySelector('[data-commission]')?.toggleAttribute('hidden', !data.affiliate);
      });
      // Replay the arrival on the piece in view.
      if (seen) show(at);
    };

    const fail = () => {
      if (!panels.length) { holder.innerHTML = `<p class="ppq-sm__live ppq-sm__muted">${esc(t.tError)}</p>`; lookBar.innerHTML = ''; return; }
      panels.forEach(p => {
        p.querySelectorAll('[data-list]').forEach(l => { l.innerHTML = ''; l.removeAttribute('aria-busy'); });
        p.querySelector('[data-live]').textContent = t.tError;
      });
    };

    // Arrow keys move between photos and between pieces, like tabs.
    const arrows = (e, move) => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); move(d);
    };
    lookBar.addEventListener('keydown', e => arrows(e, d => pick(look + d, true)));
    tabBar.addEventListener('keydown', e => arrows(e, d => show(at + d, true)));

    let asked = false, seen = false;
    // The photos are asked for once, by the closed block's preview or by the section itself.
    let looksAsked = null;
    const getLooks = () => looksAsked || (looksAsked = fetch(`${api}/api/looks`)
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .catch(err => { looksAsked = null; throw err; }));
    const load = () => {
      if (asked) return;
      asked = true;
      getLooks()
        .then(d => {
          looks = (d.looks || []).filter(L => L && L.pieces && L.pieces.length);
          if (!looks.length) throw new Error('no looks');
          drawLooks();
          pick(0);
        })
        .catch(fail);
    };

    root.addEventListener('click', e => {
      const chip = e.target.closest('.ppq-sm__chip');
      if (!chip) return;
      const panel = chip.closest('.ppq-sm__panel');
      panel.querySelectorAll('.ppq-sm__chip').forEach(c => c.setAttribute('aria-pressed', c === chip));
      const key = chip.dataset.sort === 'price' ? 'price' : 'order';
      panel.querySelectorAll('[data-list]').forEach(list => {
        // Put fresh copies of the cards in the new order and glide each from its old place. (Moving the
        // same cards would make phones, where the row scrolls sideways, jump back to the card shown before.)
        const cards = [...list.querySelectorAll('.ppq-sm__card')];
        if (cards.length < 2) return;
        const before = new Map(cards.map(c => [c.dataset.order, c.getBoundingClientRect()]));
        const sorted = cards.sort((a, b) => Number(a.dataset[key]) - Number(b.dataset[key])).map(c => { const n = c.cloneNode(true); n.classList.add('is-moved'); return n; });
        list.replaceChildren(...sorted);
        list.scrollLeft = 0;
        if (!REDUCED) sorted.forEach(c => {
          const a = before.get(c.dataset.order), b = c.getBoundingClientRect();
          const dx = a.left - b.left, dy = a.top - b.top;
          if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
        });
      });
    });

    // Kept closed: show the photos in the closed block once it gets close. Nothing is searched yet.
    const fold = root.closest('details.ppq-fold');
    const peek = fold && fold.querySelector('[data-peek]');
    if (peek) {
      const fillPeek = () => getLooks().then(d => {
        const pics = (d.looks || []).map(L => L && safe(L.photo)).filter(Boolean).slice(0, 3);
        if (!pics.length) return;
        peek.innerHTML = pics.map(u => `<img src="${esc(u)}" alt="" width="120" height="160" decoding="async">`).join('');
        peek.hidden = false;
      }).catch(() => {});
      if ('IntersectionObserver' in window) {
        const close = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { close.disconnect(); fillPeek(); } }, { rootMargin: '900px 0px' });
        close.observe(fold);
      } else fillPeek();
    }

    // Load when the section gets close, and play the first piece once it is in view.
    if ('IntersectionObserver' in window) {
      const near = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '900px 0px' });
      near.observe(root);
      const io = new IntersectionObserver(es => {
        if (!es.some(x => x.isIntersecting)) return;
        io.disconnect();
        seen = true;
        show(at);
      }, { rootMargin: '0px 0px -20% 0px' });
      io.observe(holder);
    } else { seen = true; load(); }
    if (REDUCED) seen = true;
  });
})();

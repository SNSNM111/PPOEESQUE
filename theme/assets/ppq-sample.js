/* Example results on the homepage: one real photo, and real listings for each piece in it,
   searched live by the app (GET /api/example, kept 10 minutes). Tap a piece, sort the listings.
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

  document.querySelectorAll('[data-ppq-sample]').forEach(root => {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    const t = root.dataset;
    const tabs = [...root.querySelectorAll('.ppq-sm__tab')];
    const panels = [...root.querySelectorAll('.ppq-sm__panel')];
    let at = 0;

    const show = (i, focus) => {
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

    tabs.forEach((tab, i) => tab.addEventListener('click', () => show(i)));
    root.querySelector('[role="tablist"]')?.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); show(at + d, true);
    });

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
      if (root.querySelector('.ppq-sm__panel.is-on')) show(at);
    };

    const fail = () => panels.forEach(p => {
      p.querySelectorAll('[data-list]').forEach(l => { l.innerHTML = ''; l.removeAttribute('aria-busy'); });
      p.querySelector('[data-live]').textContent = t.tError;
    });

    let asked = false;
    const load = () => {
      if (asked) return;
      asked = true;
      fetch(`${t.api.replace(/\/$/, '')}/api/example`)
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
        .then(fill)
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

    // Search when the section gets close, and play the first piece once it is in view.
    if ('IntersectionObserver' in window) {
      const near = new IntersectionObserver(es => { if (es.some(x => x.isIntersecting)) { near.disconnect(); load(); } }, { rootMargin: '900px 0px' });
      near.observe(root);
      if (!REDUCED && panels[0]) {
        const io = new IntersectionObserver(es => {
          if (!es.some(x => x.isIntersecting)) return;
          io.disconnect();
          if (!root.querySelector('.ppq-sm__panel.is-on')) show(at);
        }, { rootMargin: '0px 0px -20% 0px' });
        io.observe(panels[0]);
      }
    } else load();
  });
})();

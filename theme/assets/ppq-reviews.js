/* Reviews: approved reviews from the app (GET /api/reviews), and the box to write one (POST
   /api/review), signed in with the finder's token on the same page. A shopper's own review comes
   from POST /api/my-review, so they see whether it is waiting or on the site, and can change it. */
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const lang = document.documentElement.lang || 'en';
  const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.8l2.8 6 6.6.7-4.9 4.5 1.3 6.5L12 17.3l-5.8 3.2 1.3-6.5-4.9-4.5 6.6-.7z"/></svg>';
  const stars = n => `<span class="ppq-rv__s" role="img" aria-label="${esc(n)} out of 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}">${STAR}</i>`).join('')}</span>`;
  const when = t => { try { return new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric' }).format(new Date(t)); } catch { return ''; } };
  const STATUS = {
    pending: 'Thanks. Your review is waiting to be checked and will show here soon.',
    approved: 'Your review is on the site. You can change it below; a changed review is checked again.',
    hidden: "Your review isn't shown on the site. You can write a new one below."
  };
  const ERRORS = { stars: 'Choose 1 to 5 stars.', text: 'Write a few words: at least 10 characters.', name: 'Add the name to show with your review.', slow_down: "You've sent a lot of reviews. Try again later.", session: 'Your sign-in has expired. Reload the page and try again.', login: 'Sign in to write a review.' };

  document.querySelectorAll('[data-ppq-reviews]').forEach(root => {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    const t = root.dataset, api = t.api.replace(/\/$/, '');
    const list = root.querySelector('[data-list]'), more = root.querySelector('[data-more]');
    const form = root.querySelector('[data-form]'), msg = root.querySelector('[data-msg]'), mine = root.querySelector('[data-mine]');
    const token = (document.getElementById('ppq-finder') || document.querySelector('[data-token]'))?.dataset.token || '';
    let all = [], shown = 6;

    const draw = () => {
      list.innerHTML = all.slice(0, shown).map(r => `<li class="ppq-rv__item">${stars(r.stars)}<p class="ppq-rv__text">${esc(r.text)}</p><p class="ppq-rv__by">${esc(r.name)}${r.at ? ` &middot; ${esc(when(r.at))}` : ''}</p></li>`).join('');
      list.removeAttribute('aria-busy');
      more.hidden = all.length <= shown;
      more.textContent = t.tMore;
    };
    fetch(api + '/api/reviews')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
      .then(d => {
        all = Array.isArray(d.reviews) ? d.reviews : [];
        root.classList.toggle('is-empty', all.length === 0);
        const avg = root.querySelector('[data-avg]');
        if (d.avg) { avg.textContent = t.tAvg.replace('[avg]', Number(d.avg).toFixed(1)).replace('[count]', d.count); avg.hidden = false; }
        const empty = root.querySelector('[data-empty]');
        empty.textContent = t.tEmpty; empty.hidden = all.length > 0;
        draw();
      })
      .catch(() => { list.removeAttribute('aria-busy'); const e = root.querySelector('[data-empty]'); e.textContent = t.tError; e.hidden = false; });
    more.addEventListener('click', () => { shown += 6; draw(); });

    if (!form) return;
    const call = async (path, body) => {
      const r = await fetch(api + path, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token }, body: JSON.stringify(body || {}) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'server');
      return d;
    };
    // The stars light up to the one chosen.
    const starBox = form.querySelector('[data-stars]');
    const light = () => { const n = Number(form.querySelector('input[name="stars"]:checked')?.value || 0); starBox.querySelectorAll('label').forEach((l, i) => l.classList.toggle('on', i < n)); };
    starBox.addEventListener('change', light);
    const showMine = r => {
      if (!r) return;
      mine.textContent = STATUS[r.status] || '';
      mine.hidden = !mine.textContent;
    };
    if (token) call('/api/my-review').then(d => {
      const r = d.review;
      if (!r) return;
      showMine(r);
      const s = form.querySelector(`input[name="stars"][value="${Number(r.stars)}"]`);
      if (s) s.checked = true;
      light();
      form.elements.text.value = r.text || '';
      form.elements.name.value = r.name || form.elements.name.value;
    }).catch(() => {});

    form.addEventListener('submit', async e => {
      e.preventDefault();
      const body = { stars: Number(form.querySelector('input[name="stars"]:checked')?.value || 0), text: form.elements.text.value.trim(), name: form.elements.name.value.trim() };
      const bad = !body.stars ? 'stars' : body.text.length < 10 ? 'text' : !body.name ? 'name' : '';
      if (bad) { msg.textContent = ERRORS[bad]; return; }
      if (!token) { msg.textContent = ERRORS.session; return; }
      const btn = form.querySelector('button[type="submit"]');
      btn.disabled = true; msg.textContent = 'Sending\u2026';
      try {
        const d = await call('/api/review', body);
        msg.textContent = '';
        showMine(d.review);
        mine.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      } catch (err) {
        msg.textContent = ERRORS[err.message] || "Your review couldn't be sent. Try again.";
      }
      btn.disabled = false;
    });
  });
})();

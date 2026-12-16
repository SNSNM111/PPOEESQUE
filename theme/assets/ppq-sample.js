/* Example results on the homepage: tap an example search, sort the listings, save a card.
   The first example plays its "reading your photo" moment when the section scrolls into view. */
(() => {
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-ppq-sample]').forEach(root => {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    const tabs = [...root.querySelectorAll('.ppq-sm__tab')];
    const panels = [...root.querySelectorAll('.ppq-sm__panel')];
    let at = 0;

    const show = (i, focus) => {
      at = (i + tabs.length) % tabs.length;
      tabs.forEach((t, j) => { t.setAttribute('aria-selected', j === at); t.tabIndex = j === at ? 0 : -1; });
      panels.forEach((p, j) => {
        const on = j === at;
        p.hidden = !on;
        p.classList.remove('is-on');
        if (on) { void p.offsetWidth; p.classList.add('is-on'); }
      });
      if (focus) tabs[at].focus();
    };

    tabs.forEach((t, i) => t.addEventListener('click', () => show(i)));
    root.querySelector('[role="tablist"]')?.addEventListener('keydown', e => {
      const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!d) return;
      e.preventDefault(); show(at + d, true);
    });

    root.addEventListener('click', e => {
      const chip = e.target.closest('.ppq-sm__chip');
      if (chip) {
        const panel = chip.closest('.ppq-sm__panel'), list = panel.querySelector('.ppq-sm__cards');
        panel.querySelectorAll('.ppq-sm__chip').forEach(c => c.setAttribute('aria-pressed', c === chip));
        const key = chip.dataset.sort === 'price' ? 'price' : 'order';
        // Put fresh copies of the cards in the new order and glide each from its old place. (Moving the
        // same cards would make phones, where the row scrolls sideways, jump back to the card shown before.)
        const cards = [...list.children], before = new Map(cards.map(c => [c.dataset.order, c.getBoundingClientRect()]));
        const sorted = cards.sort((a, b) => Number(a.dataset[key]) - Number(b.dataset[key])).map(c => { const n = c.cloneNode(true); n.classList.add('is-moved'); return n; });
        list.replaceChildren(...sorted);
        list.scrollLeft = 0;
        if (!REDUCED) sorted.forEach(c => {
          const a = before.get(c.dataset.order), b = c.getBoundingClientRect();
          const dx = a.left - b.left, dy = a.top - b.top;
          if (dx || dy) c.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
        });
        return;
      }
      const heart = e.target.closest('.ppq-sm__heart');
      if (heart) heart.setAttribute('aria-pressed', heart.getAttribute('aria-pressed') !== 'true');
    });

    // Play the first example once, when it comes into view.
    if (!REDUCED && 'IntersectionObserver' in window && panels[0]) {
      const io = new IntersectionObserver(es => {
        if (!es.some(x => x.isIntersecting)) return;
        io.disconnect();
        if (!root.querySelector('.ppq-sm__panel.is-on')) show(at);
      }, { rootMargin: '0px 0px -20% 0px' });
      io.observe(panels[0]);
    }
  });
})();

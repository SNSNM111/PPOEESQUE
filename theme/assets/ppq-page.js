/* PPOEESQUE text pages: the customer journey stepper and the counting numbers. */
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.querySelectorAll('[data-ppq-journey]').forEach((root) => {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    const steps = [...root.querySelectorAll('.ppq-journey__step')];
    const screen = root.querySelector('.ppq-phone__screen');
    const screens = screen ? [...screen.children] : [];
    const dwell = 4500;
    let on = 0;
    let timer = 0;
    let seen = false;
    let held = false;

    const show = (n) => {
      on = (n + steps.length) % steps.length;
      steps.forEach((b, i) => b.setAttribute('aria-pressed', String(i === on)));
      screens.forEach((s, i) => s.classList.toggle('is-on', i === on));
      if (screen) screen.dataset.on = String(on);
    };

    const stop = () => {
      clearInterval(timer);
      timer = 0;
      root.classList.remove('is-playing');
    };

    const play = () => {
      if (still || held || timer || !seen) return;
      root.style.setProperty('--ppq-dwell', dwell / 1000 + 's');
      root.classList.add('is-playing');
      timer = setInterval(() => show(on + 1), dwell);
    };

    steps.forEach((b, i) =>
      b.addEventListener('click', () => {
        held = true;
        stop();
        show(i);
      })
    );

    root.addEventListener('keydown', (e) => {
      const i = steps.indexOf(document.activeElement);
      if (i < 0 || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
      e.preventDefault();
      const next = steps[(i + (e.key === 'ArrowDown' ? 1 : -1) + steps.length) % steps.length];
      next.focus();
      next.click();
    });

    show(0);

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            seen = e.isIntersecting;
            if (seen) {
              if (!timer && !held) show(on);
              play();
            } else stop();
          });
        },
        { threshold: 0.35 }
      ).observe(root);
    }
  });

  // Numbers count up the first time they come into view.
  const nums = [...document.querySelectorAll('.ppq-facts [data-count]')];
  if (!nums.length || still || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        const el = e.target;
        const m = /^(\D*)(\d+)(.*)$/.exec(el.dataset.count.trim());
        if (!m) return;
        const [, pre, digits, post] = m;
        const end = parseInt(digits, 10);
        if (end < 2) return;
        const t0 = performance.now();
        const ms = 1100;
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / ms);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = pre + Math.round(end * eased) + post;
          if (p < 1) requestAnimationFrame(tick);
        };
        el.textContent = pre + '0' + post;
        requestAnimationFrame(tick);
      });
    },
    { threshold: 0.6 }
  );
  nums.forEach((n) => io.observe(n));
})();

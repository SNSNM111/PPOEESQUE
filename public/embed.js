/* PPOEESQUE for shops: the photo finder on a shop's own website.
   The shop pastes:  <div data-ppq-shop="shp_..."></div>  <script src=".../embed.js" defer></script>
   A visitor adds a photo of an outfit; the finder shows the closest pieces this shop sells.
   Optional words: data-title, data-text, data-button. It takes the page's own font and text colour,
   and keeps its styles to itself (a shadow root), so the shop's theme and the finder don't mix. */
(() => {
  const me = document.currentScript;
  const API = (me?.dataset.api || (me?.src ? new URL(me.src).origin : '')).replace(/\/$/, '');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const two = n => String(n).padStart(2, '0');
  const https = u => (typeof u === 'string' && u.startsWith('https://') ? u : '');
  const SAY = {
    shop_limit: 'Photo search is resting for now. It is back next month.',
    visitor_limit: 'That was today\u2019s last photo search. Come back tomorrow for more.',
    loading: 'We\u2019re still getting the shop\u2019s pieces ready. Try again in a few minutes.',
    empty: 'There are no pieces to search in this shop yet.',
    refused: 'We couldn\u2019t read this photo. Try another one.',
    image: 'This photo can\u2019t be opened here. Try a JPG or PNG.',
    busy: 'Photo search is busy right now. Try again in a minute.',
    paused: 'Photo search is resting for now. Try again later.',
    origin: 'This finder is set up for another web address. The shop\u2019s owner can check it on their PPOEESQUE dashboard.',
    shop: 'Photo search isn\u2019t switched on for this shop.'
  };
  const CSS = `
:host{display:block;font:inherit;color:inherit;line-height:1.5;text-align:left;-webkit-font-smoothing:antialiased}
*{box-sizing:border-box;min-width:0}
p,h2,h3{margin:0;font-weight:inherit}
[hidden]{display:none!important}
.k{font-size:12px;letter-spacing:.16em;text-transform:uppercase;font-weight:500}
.m{opacity:.66;font-size:14px}
.drop{border:1px solid color-mix(in srgb,currentColor 22%,transparent);padding:clamp(22px,4vw,40px);display:grid;gap:14px;justify-items:start}
.drop.over{border-color:currentColor;background:color-mix(in srgb,currentColor 5%,transparent)}
.drop h2{font-size:clamp(24px,3.4vw,34px);line-height:1.1;letter-spacing:-.01em;margin-top:2px}
.drop .t{max-width:46ch}
.btn{font:inherit;font-size:13px;letter-spacing:.14em;text-transform:uppercase;font-weight:500;color:inherit;background:transparent;border:1px solid currentColor;min-height:50px;padding:0 24px;cursor:pointer;display:inline-flex;align-items:center;gap:10px;text-decoration:none;border-radius:0}
.btn:hover{background:color-mix(in srgb,currentColor 9%,transparent)}
.btn:focus-visible,a:focus-visible{outline:2px solid currentColor;outline-offset:3px}
.btn[disabled]{opacity:.5;cursor:default}
.msg{padding:14px 16px;background:color-mix(in srgb,currentColor 7%,transparent);font-size:15px}
.res{display:grid;grid-template-columns:minmax(0,300px) minmax(0,1fr);gap:clamp(20px,4vw,48px);align-items:start}
.pic{position:relative;background:color-mix(in srgb,currentColor 6%,transparent);overflow:hidden}
.pic img{display:block;width:100%;height:auto}
.box{position:absolute;border:1.5px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.3)}
.box b{position:absolute;left:-1.5px;top:-1.5px;background:#fff;color:#000;font-size:11px;letter-spacing:.1em;padding:2px 6px;font-weight:500;line-height:1.4}
.scan{position:absolute;left:0;right:0;top:8%;height:2px;background:#fff;box-shadow:0 0 14px #fff;animation:s 1.5s ease-in-out infinite alternate}
@keyframes s{to{top:92%}}
.side{display:grid;gap:14px;justify-items:start;margin-top:14px}
.piece+.piece{margin-top:34px}
.piece h3{display:flex;gap:12px;align-items:baseline;font-size:18px;padding-bottom:10px;border-bottom:1px solid color-mix(in srgb,currentColor 22%,transparent)}
.piece h3 small{font-size:12px;letter-spacing:.12em;opacity:.66}
.piece .m{margin-top:10px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:18px 14px;margin-top:16px}
.card{display:block;color:inherit;text-decoration:none}
.card i{display:block;aspect-ratio:4/5;background:color-mix(in srgb,currentColor 6%,transparent);overflow:hidden}
.card img{display:block;width:100%;height:100%;object-fit:cover}
.card span{display:block;font-size:14px;margin-top:8px;line-height:1.35}
.card b{display:block;font-size:14px;font-weight:500;margin-top:2px}
.card:hover span{text-decoration:underline;text-underline-offset:3px}
.by{margin-top:18px;font-size:12px;opacity:.66}
.by a{color:inherit}
@media(min-width:641px){.res>div:first-child{position:sticky;top:16px}}
@media(max-width:640px){.res{grid-template-columns:minmax(0,1fr)}.pic{max-width:260px}}
@media(prefers-reduced-motion:reduce){.scan{animation:none;top:50%}}
`;

  async function loadImage(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* fall back */ }
    }
    return new Promise((ok, no) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => { URL.revokeObjectURL(url); ok(img); };
      img.onerror = () => { URL.revokeObjectURL(url); no(new Error('image')); };
      img.src = url;
    });
  }
  // The photo, at most 1280 pixels on its long side, as a JPEG.
  function fit(img) {
    const w = img.width || img.naturalWidth, h = img.height || img.naturalHeight;
    const k = Math.min(1, 1280 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
    const x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }

  function mount(host) {
    if (host.dataset.ppqReady) return;
    const shop = host.dataset.ppqShop || '';
    if (!/^shp_[a-z0-9]{6,20}$/.test(shop) || !API) return;
    host.dataset.ppqReady = '1';
    const root = host.attachShadow({ mode: 'open' });
    const words = {
      title: host.dataset.title || 'Find the look in our shop',
      text: host.dataset.text || 'Add a photo of an outfit you love. We\u2019ll show you the closest pieces we have.',
      button: host.dataset.button || 'Add a photo'
    };
    const st = { view: 'start', info: null, photo: '', items: [], currency: 'EUR', err: '', note: '' };
    root.innerHTML = `<style>${CSS}</style><div id="app" hidden></div><input type="file" accept="image/*" hidden>`;
    const app = root.getElementById('app'), input = root.querySelector('input');
    const by = `<p class="by">Photo search by <a href="https://ppoeesque.com/?utm_source=${encodeURIComponent(location.hostname)}&utm_medium=shop-finder" target="_blank" rel="noopener">PPOEESQUE</a></p>`;
    const money = v => { try { return new Intl.NumberFormat(document.documentElement.lang || undefined, { style: 'currency', currency: st.currency }).format(v); } catch { return `${v} ${st.currency}`; } };

    function draw() {
      app.hidden = false;
      if (st.view === 'start') {
        const closed = st.info && !st.info.open ? SAY.shop_limit : st.info && !st.info.ready ? SAY.loading : '';
        app.innerHTML = `<div class="drop"><p class="k">Photo search</p><h2>${esc(words.title)}</h2><p class="t">${esc(words.text)}</p>`
          + (closed ? `<p class="msg">${esc(closed)}</p>` : `<button class="btn" type="button" data-pick>${esc(words.button)}</button>`)
          + (st.err ? `<p class="msg" role="alert">${esc(st.err)}</p>` : '')
          + `<p class="m">Your photo is used for this search only and isn\u2019t kept.</p></div>${by}`;
        return;
      }
      const reading = st.view === 'reading';
      const boxes = reading ? '<span class="scan" aria-hidden="true"></span>' : st.items.map((it, i) => it.box
        ? `<span class="box" aria-hidden="true" style="left:${it.box.x * 100}%;top:${it.box.y * 100}%;width:${it.box.w * 100}%;height:${it.box.h * 100}%"><b>${two(i + 1)}</b></span>` : '').join('');
      const pieces = reading ? '<p class="msg" role="status">Reading your photo\u2026 This takes a few seconds.</p>'
        : st.err ? `<p class="msg" role="alert">${esc(st.err)}</p>`
        : !st.items.length ? `<p class="msg">${esc(st.note || 'We couldn\u2019t find clothes in this photo. Try one where the outfit is clear.')}</p>`
        : st.items.map((it, i) => `<section class="piece"><h3><small>${two(i + 1)}</small>${esc(it.label)}</h3>`
          + (it.matches.length
            ? (it.loose ? '<p class="m">Nothing quite like it right now. The closest pieces we have:</p>' : '')
              + `<div class="grid">${it.matches.filter(m => https(m.url)).map(m => `<a class="card" href="${esc(m.url)}"><i>${https(m.image) ? `<img src="${esc(m.image)}" alt="" loading="lazy">` : ''}</i><span>${esc(m.title)}</span>${Number.isFinite(m.price) ? `<b>${esc(money(m.price))}</b>` : ''}</a>`).join('')}</div>`
            : '<p class="m">Nothing like this in the shop right now.</p>')
          + '</section>').join('');
      app.innerHTML = `<div class="res"><div><div class="pic"><img src="${esc(st.photo)}" alt="Your photo">${boxes}</div>`
        + `<div class="side">${reading ? '' : `<button class="btn" type="button" data-pick>Try another photo</button>`}${st.last ? '<p class="m">That was today\u2019s last photo search.</p>' : ''}</div></div>`
        + `<div aria-live="polite">${pieces}</div></div>${by}`;
      // A product picture that doesn't load leaves its plain tile, not a broken-image mark.
      app.querySelectorAll('.card img').forEach(img => img.addEventListener('error', () => img.remove()));
    }

    async function onFile(file) {
      if (!file || st.view === 'reading') return;
      if (!/^image\//.test(file.type)) { st.err = SAY.image; st.view = 'start'; draw(); return; }
      let canvas;
      try { const img = await loadImage(file); canvas = fit(img); if (img.close) img.close(); } catch { st.err = SAY.image; st.view = 'start'; draw(); return; }
      Object.assign(st, { view: 'reading', photo: canvas.toDataURL('image/jpeg', 0.85), items: [], err: '', note: '', last: false });
      draw();
      try {
        const r = await fetch(`${API}/api/embed/find`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ shop, image: st.photo.split(',')[1], width: canvas.width, height: canvas.height, ...(host.dataset.key ? { key: host.dataset.key } : {}) }) });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) st.err = SAY[data.error] || 'Something went wrong. Try again in a minute.';
        else Object.assign(st, { items: Array.isArray(data.items) ? data.items : [], note: String(data.note || ''), currency: /^[A-Z]{3}$/.test(data.currency) ? data.currency : 'EUR', last: data.left === 0 });
      } catch { st.err = 'We couldn\u2019t reach photo search. Check your connection and try again.'; }
      st.view = 'results';
      draw();
    }

    app.addEventListener('click', e => { if (e.target.closest('[data-pick]')) input.click(); });
    input.addEventListener('change', () => { const f = input.files?.[0]; input.value = ''; onFile(f); });
    app.addEventListener('dragover', e => { if (st.view !== 'start') return; e.preventDefault(); app.querySelector('.drop')?.classList.add('over'); });
    app.addEventListener('dragleave', () => app.querySelector('.drop')?.classList.remove('over'));
    app.addEventListener('drop', e => { if (st.view !== 'start') return; e.preventDefault(); onFile(e.dataTransfer?.files?.[0]); });

    // Nothing shows until the shop is known to be live: a paused or removed shop keeps a clean page.
    fetch(`${API}/api/embed/info?shop=${encodeURIComponent(shop)}`).then(r => r.json()).then(info => {
      if (!info?.ok) return;
      st.info = info;
      draw();
    }).catch(() => {});
  }

  const init = () => document.querySelectorAll('[data-ppq-shop]').forEach(mount);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  // Shopify's theme editor adds sections after the page has loaded.
  document.addEventListener('shopify:section:load', init);
  window.PPOEESQUE = Object.assign(window.PPOEESQUE || {}, { mountShopFinders: init });
})();

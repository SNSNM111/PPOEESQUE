/* The drop page (/?view=drop): the countdown, the sheet that opens for each piece, and the
   note after joining the list. The clock runs on the two real dates the page carries
   (data-open and data-close, in seconds); nothing here invents a time or a stock level. */
(function () {
  var root = document.querySelector('[data-ppq-drop]');
  if (!root) return;

  var state = root.getAttribute('data-state');
  var openAt = Number(root.getAttribute('data-open')) * 1000;
  var closeAt = Number(root.getAttribute('data-close')) * 1000;

  /* Dates in the visitor's own time zone. */
  var lang = document.documentElement.lang || 'en';
  if (/^en\b/i.test(lang)) lang = 'en-GB';
  root.querySelectorAll('time[data-ts]').forEach(function (el) {
    var d = new Date(Number(el.getAttribute('data-ts')) * 1000);
    if (isNaN(d.getTime())) return;
    try {
      el.textContent = d.toLocaleString(lang, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    } catch (e) { /* keep the date the page came with */ }
  });

  /* The countdown: to the opening while the drop is scheduled, to the closing while it is open. */
  var clock = root.querySelector('[data-clock]');
  var target = state === 'scheduled' ? openAt : state === 'open' ? closeAt : 0;
  var timer = 0;

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  /* The moment has come: get the page again, with an address the cache has not seen. */
  function turn() {
    if (clock) clock.hidden = true;
    if (state === 'open') root.setAttribute('data-state', 'closed');
    var tries = 0, key = 'ppq-drop-turn-' + target;
    try { tries = Number(sessionStorage.getItem(key) || 0); sessionStorage.setItem(key, String(tries + 1)); } catch (e) { tries = 6; }
    if (tries >= 6) return;
    setTimeout(function () {
      var u = new URL(location.href);
      u.searchParams.set('t', String(Date.now()));
      u.hash = '';
      location.replace(u.toString());
    }, tries ? 10000 : 1200);
  }

  function tick() {
    var left = target - Date.now();
    if (left <= 0) { clearInterval(timer); turn(); return; }
    var sec = Math.floor(left / 1000);
    var d = Math.floor(sec / 86400), h = Math.floor(sec % 86400 / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
    var timeEl = clock.querySelector('[data-clock-time]');
    timeEl.textContent = (d ? d + 'd ' : '') + pad(h) + 'h ' + pad(m) + 'm ' + pad(s) + 's';
    clock.hidden = false;
  }

  if (target > 0) {
    if (clock) {
      clock.querySelector('[data-clock-label]').textContent = root.getAttribute(state === 'scheduled' ? 'data-opens-label' : 'data-closes-label') || '';
      tick();
      timer = setInterval(tick, 1000);
    } else if (target <= Date.now()) {
      turn();
    }
  }

  /* A piece opens in a sheet; without this script its link goes to the product page. */
  root.addEventListener('click', function (e) {
    var opener = e.target.closest('[data-piece]');
    if (opener) {
      var sheet = document.getElementById('ppq-piece-' + opener.getAttribute('data-piece'));
      if (sheet && sheet.showModal) { e.preventDefault(); sheet.showModal(); sheet.scrollTop = 0; }
      return;
    }
    var closer = e.target.closest('[data-close]');
    if (closer) { closer.closest('dialog').close(); return; }
    if (e.target.tagName === 'DIALOG') e.target.close(); /* a tap beside the sheet */
  });

  /* After joining the list: say so, whichever way the store sends the visitor back. */
  var row = root.querySelector('[data-list-row]'), ok = root.querySelector('[data-list-ok]');
  var joined = !!root.querySelector('.ppq-news__ok:not([data-list-ok])');
  if (!joined && row && ok && /[?&]customer_posted=true/.test(location.search)) {
    row.hidden = true;
    ok.hidden = false;
    joined = true;
  }
  if (joined || root.querySelector('.ppq-news__err')) {
    var list = document.getElementById('drop-list');
    if (list) list.scrollIntoView();
  }
})();

// Price alert emails: at most one a day, only to shoppers who turned them on, with the alerts they
// haven't already seen on the site or in the app. Sent through Resend (resend.com) once RESEND_API_KEY
// is set; until then nothing is sent and the website and app don't offer emails.
//
// The address is always the shopper's own shop account email: the theme signs it (token.js mailSig), so
// nobody can sign someone else up. Every email has a "Stop these emails" link (and the one-click
// List-Unsubscribe header mail apps use), which needs no sign-in.

import { checkMailSig, unsubKey, checkUnsubKey } from './token.js';

const EVERY = 20 * 3600 * 1000; // at most one email per shopper in this time (the checks run once a day)
const BATCH = 4;                // emails per hourly run, within the free Worker plan's outside calls
const MAX_ROWS = 6;             // alerts in one email
const KIND = { drop: 'Price drop', cheaper: 'Cheaper elsewhere', preloved: 'Now pre-loved' };
const HEAD = { drop: 'A saved piece got cheaper', cheaper: 'Found for less elsewhere', preloved: 'Now on PPOEESQUE Pre-loved' };
const EMAIL = /^[^\s@<>()",;:\\[\]]{1,64}@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,24}$/i;
const FONT = "'Helvetica Neue',Helvetica,Arial,sans-serif";

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const https = u => (/^https:\/\/[^\s"'<>]+$/.test(String(u || '')) ? String(u) : '');
const cut = (s, n) => { const t = String(s || '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t; };
function money(v, currency) {
  try { return new Intl.NumberFormat('en-IE', { style: 'currency', currency: currency || 'EUR' }).format(v); }
  catch { return `${currency || ''} ${Number(v).toFixed(2)}`.trim(); }
}

export function createMailer({ config, db, fetchImpl = (...a) => fetch(...a), now = () => Date.now(), site = '', api = () => '' }) {
  // Read each time, so a change to the settings applies at once (tests change the daily cap).
  const opt = () => ({ from: 'PPOEESQUE <alerts@ppoeesque.com>', replyTo: '', dailyMax: 90, address: '', ...config.email });
  const ready = !!opt().key;
  const secret = config.tokenSecret;
  const unsubUrl = cid => `${api()}/alerts/unsubscribe?c=${encodeURIComponent(cid)}&k=${unsubKey(cid, secret)}`;

  /** One email: subject, HTML and plain text for a shopper's new alerts (newest first). */
  function compose(customer, list) {
    const one = list.length === 1 ? list[0] : null;
    const subject = one ? cut(`${KIND[one.kind] || 'Price alert'}: ${one.title}`, 90) : `${list.length} updates on your saved pieces`;
    const heading = one ? HEAD[one.kind] || 'A saved piece changed' : `${list.length} updates on your saved pieces`;
    const saved = `${site}/#saved`, unsub = unsubUrl(customer);
    const rows = list.map(a => {
      const url = https(a.url) || saved, img = https(a.image);
      const where = a.kind === 'preloved' ? 'On PPOEESQUE' : a.source ? `At ${a.source}` : '';
      const was = a.was ? ` <s style="color:#6f6f6f;font-weight:400">${esc(money(a.was, a.savedCurrency || a.currency))}</s>` : '';
      return `<tr><td style="padding:18px 0;border-top:1px solid #e4e4e4">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="96" valign="top" style="padding-right:18px">${img
    ? `<a href="${esc(url)}"><img src="${esc(img)}" width="96" height="120" alt="" style="display:block;width:96px;height:120px;object-fit:cover;background:#f3f3f1;border:0"></a>`
    : '<div style="width:96px;height:120px;background:#f3f3f1"></div>'}</td>
<td valign="top" style="font-family:${FONT}">
<div style="font-size:10px;line-height:14px;letter-spacing:1.4px;text-transform:uppercase;color:#000000;font-weight:600">${esc(KIND[a.kind] || 'Price alert')}</div>
<div style="font-size:15px;line-height:21px;color:#3d3d3d;padding-top:6px"><a href="${esc(url)}" style="color:#3d3d3d;text-decoration:none">${esc(cut(a.title, 120))}</a></div>
<div style="font-size:15px;line-height:21px;color:#000000;padding-top:6px;font-weight:600">${esc(money(a.price, a.currency))}${was}</div>
${where ? `<div style="font-size:12px;line-height:17px;color:#6f6f6f;padding-top:6px">${esc(where)}</div>` : ''}
<div style="padding-top:10px"><a href="${esc(url)}" style="font-size:12px;line-height:17px;color:#000000;text-decoration:underline">View</a></div>
</td></tr></table></td></tr>`;
    }).join('\n');
    const address = opt().address ? `<br><br>${esc(opt().address)}` : '';
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(one ? `${money(one.price, one.currency)}${one.source ? ` at ${one.source}` : ''}` : 'We checked your saved pieces today.')}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#ffffff"><tr><td align="center" style="padding:36px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td style="font-family:${FONT};font-size:13px;line-height:16px;letter-spacing:5px;color:#000000;font-weight:500;padding-bottom:40px">PPOEESQUE</td></tr>
<tr><td style="font-family:${FONT};font-size:30px;line-height:35px;letter-spacing:-0.6px;color:#000000;padding-bottom:28px">${esc(heading)}</td></tr>
${rows}
<tr><td style="padding-top:30px;border-top:1px solid #e4e4e4"><a href="${esc(saved)}" style="display:inline-block;background:#000000;color:#ffffff;font-family:${FONT};font-size:11px;line-height:14px;letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:17px 24px">See your saved pieces</a></td></tr>
<tr><td style="padding-top:44px;font-family:${FONT};font-size:12px;line-height:18px;color:#6f6f6f">You get this email because you turned on price alert emails on ppoeesque.com. We check your saved pieces every day and email at most once a day.<br><a href="${esc(unsub)}" style="color:#6f6f6f;text-decoration:underline">Stop these emails</a>${address}</td></tr>
</table></td></tr></table></body></html>`;
    const text = [heading, '',
      ...list.flatMap(a => [`${KIND[a.kind] || 'Price alert'}: ${cut(a.title, 120)}`,
        `${money(a.price, a.currency)}${a.was ? ` (was ${money(a.was, a.savedCurrency || a.currency)})` : ''}${a.kind === 'preloved' ? ' · On PPOEESQUE' : a.source ? ` · At ${a.source}` : ''}`,
        https(a.url) || saved, '']),
      `See your saved pieces: ${saved}`, '',
      'You get this email because you turned on price alert emails on ppoeesque.com.',
      `Stop these emails: ${unsub}`, ...(opt().address ? ['', opt().address] : [])].join('\n');
    return { subject, html, text, unsub };
  }

  async function send(to, m, key) {
    const res = await fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${opt().key}`, 'Content-Type': 'application/json', 'Idempotency-Key': key, 'User-Agent': 'PPOEESQUE-Alerts/1.0' },
      body: JSON.stringify({ from: opt().from, to: [to], subject: m.subject, html: m.html, text: m.text,
        ...(opt().replyTo ? { reply_to: opt().replyTo } : {}),
        headers: { 'List-Unsubscribe': `<${m.unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } })
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw Object.assign(new Error(`Resend ${res.status}: ${body.slice(0, 200)}`), { status: res.status });
    }
  }

  /** One hourly round: emails up to `batch` shoppers who have new alerts, within the daily cap. */
  async function run({ batch = BATCH } = {}) {
    if (!ready) return { sent: 0, ready: false };
    const t = now(), day = new Date(t).toISOString().slice(0, 10);
    const room = Math.min(batch, opt().dailyMax - await db.mailCount(day));
    if (room <= 0) return { sent: 0, ready: true, capped: true };
    const due = await db.mailDue(t - EVERY, room);
    let sent = 0, failed = 0;
    for (const d of due) {
      const list = await db.alertsToMail(d.customer, d.upto, MAX_ROWS);
      if (!list.length) continue;
      const top = Math.max(...list.map(a => a.n));
      try {
        await send(d.email, compose(d.customer, list), `ppq-alerts-${d.customer}-${top}`);
        await db.markMailed(d.customer, top, t, day);
        sent++;
      } catch (err) {
        failed++;
        console.error(`[mail] ${err.message}`);
        // A refused address: don't try the same alerts again every hour.
        if (err.status === 400 || err.status === 422) await db.markMailed(d.customer, top, t, day);
        // Wrong key, domain not checked yet, or too many: stop this round and try next hour.
        else break;
      }
    }
    return { sent, failed, due: due.length, ready: true };
  }

  /** What the website and app show: whether emails can be turned on, are on, and where they go. */
  async function brief(customer) {
    if (!ready || !customer) return { ready: false, on: false, address: '' };
    const p = await db.emailPrefs(customer);
    return { ready: true, on: !!p?.on, address: p?.email || '' };
  }

  /**
   * Turns emails on or off for a signed-in shopper. Turning on needs the signed account email from the
   * theme (email, emailSig) the first time; after that the kept address is used.
   * Returns null when done, or { status, data } for an error.
   */
  async function setPrefs(user, body) {
    if (!ready) return { status: 409, data: { error: 'email_off' } };
    const cid = user.customerId, on = body.on !== false;
    let email = '';
    if (typeof body.email === 'string' && body.email) {
      const raw = body.email.trim();
      if (raw.length > 254 || !checkMailSig(cid, raw, String(body.emailSig || ''), secret)) return { status: 403, data: { error: 'email_check' } };
      email = raw.toLowerCase();
      if (!EMAIL.test(email)) return { status: 400, data: { error: 'email' } };
    }
    if (on && !email && !await db.emailPrefs(cid)) return { status: 400, data: { error: 'email_needed' } };
    await db.setEmailPrefs(cid, email, on, now());
    return null;
  }

  /**
   * "Stop these emails": GET shows a page with one button (so link checkers in mail apps can't stop
   * emails by opening the link); POST stops them, from that button or a mail app's one-click unsubscribe.
   */
  async function unsubscribe(method, cid, key) {
    if (!checkUnsubKey(cid, key, secret)) return page(404, "This link doesn't work", 'Open Saved on ppoeesque.com to change your price alert emails.');
    if (method === 'POST') {
      await db.setEmailPrefs(cid, '', false, now());
      return page(200, 'Emails stopped', "You won't get price alert emails any more. Your alerts still show in Saved on ppoeesque.com and in the app, where you can turn emails back on.");
    }
    return page(200, 'Stop price alert emails?', 'Your alerts will still show in Saved on ppoeesque.com and in the app.', 'Stop emails');
  }

  function page(status, title, text, button) {
    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)} · PPOEESQUE</title>
<style>body{margin:0;font-family:${FONT};color:#000;background:#fff}main{max-width:460px;margin:0 auto;padding:44px 24px}
.w{font-size:13px;letter-spacing:5px;font-weight:500;margin:0 0 56px}h1{font-size:30px;line-height:1.15;letter-spacing:-.6px;font-weight:400;margin:0 0 16px}
p{font-size:15px;line-height:1.5;color:#6f6f6f;margin:0 0 28px}button,a.b{display:inline-block;background:#000;color:#fff;border:0;font:500 11px/14px ${FONT};letter-spacing:2px;text-transform:uppercase;text-decoration:none;padding:17px 24px;cursor:pointer}
a.l{color:#000;font-size:13px}</style></head><body><main><p class="w">PPOEESQUE</p><h1>${esc(title)}</h1><p>${esc(text)}</p>
${button ? `<form method="post"><button type="submit">${esc(button)}</button></form>` : `<a class="b" href="${esc(site)}/">Go to PPOEESQUE</a>`}</main></body></html>`;
    return new Response(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'" } });
  }

  return { ready, run, brief, setPrefs, unsubscribe, compose, EVERY };
}

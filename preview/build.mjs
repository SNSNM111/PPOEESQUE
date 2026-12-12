// Builds preview/out/index.html: the real widget on a page styled like the shop, with a stand-in
// server (preview.js) so it can be tried before the real server is deployed.
// Run: node preview/build.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { toProduct } from '../src/catalog.js';
import { cleanAttrs } from '../src/match.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const dataUri = f => 'data:image/jpeg;base64,' + fs.readFileSync(path.join(here, 'assets', f)).toString('base64');
function replaceOnce(src, from, to) {
  if (src.split(from).length !== 2) throw new Error(`Expected exactly one match for: ${from.slice(0, 60)}`);
  return src.replace(from, () => to);
}

// The shop's pieces, with the tags Claude would give them on the live server.
const TAGS = {
  'isabella-florence-hand-sewn-skin-bag': { category: 'bag', color: 'gold', pattern: 'solid', styles: ['avant-garde', 'boho'], gender: 'women' },
  'miumiu-red-python-leather-shoulder-bag': { category: 'bag', color: 'red', pattern: 'animal print', styles: ['vintage', 'classic'], gender: 'women' },
  'blue-fringe-flare-jeans': { category: 'jeans', color: 'denim', pattern: 'solid', styles: ['vintage', 'edgy', 'boho'], gender: 'women' },
  'plein-sud': { category: 'blazer', color: 'black', pattern: 'solid', styles: ['evening', 'edgy', 'classic'], gender: 'women' },
  'ss2007-black-bubble-hem-dress': { category: 'dress', color: 'black', pattern: 'solid', styles: ['evening', 'vintage', 'minimal'], gender: 'women' }
};
const raw = JSON.parse(read('test/fixtures/products.json')).products;
const products = raw.filter(r => TAGS[r.handle]).map(r => {
  const p = toProduct(r, 'ppoeesque.com', 'EUR');
  return { id: p.id, title: p.title, vendor: p.vendor, price: p.price, currency: 'EUR', image: dataUri(`${r.handle}.jpg`), url: p.url, attrs: cleanAttrs(TAGS[r.handle]) };
});

// match.js runs as-is in the browser once its exports are plain declarations.
const matchSrc = read('src/match.js').replace(/^export /gm, '');
const linksSrc = read('src/links.js').replace(/^export /gm, '');
// The photo prompt and box handling, taken from vision.js so the preview asks Claude the same way.
const vision = read('src/vision.js');
const slice = (start, end) => { const a = vision.indexOf(start), b = vision.indexOf(end, a); if (a < 0 || b < 0) throw new Error('vision.js changed: ' + start); return vision.slice(a, b); };
const visionSrc = [
  slice('const categoryGuide', '\n') + '\n',
  slice('function detectPrompt', '\n}\n') + '\n}\n',
  slice('export function normalizeItems', '\n}\n').replace('export ', '') + '\n}\n',
  slice('const clamp', '\n') + '\n',
  slice('const round', '\n') + '\n'
].join('');

// The real widget, with two preview-only changes: images may be data: URIs, and a widget that was
// replaced (when switching views) stops listening for pasted photos.
let widget = read('public/widget.js');
widget = replaceOnce(widget, "const safeUrl = u => (typeof u === 'string' && (", "const safeUrl = u => (typeof u === 'string' && (u.startsWith('data:image/') || ");
widget = replaceOnce(widget, "document.addEventListener('paste', e => {", "document.addEventListener('paste', e => { if (!root.isConnected) return;");
// Where the live site lists other shops' items, the preview explains why it can't (see preview.js).
widget = replaceOnce(widget, "${r.dealsError ? '<div class=\"ppq-msg\">", "${r.dealsError === 'preview' ? PREVIEW_ELSEWHERE(st.session.member) : r.dealsError ? '<div class=\"ppq-msg\">");
widget = replaceOnce(widget, "${r.deals.length + (r.more || 0)} elsewhere", "${r.dealsError === 'preview' ? 'more on your live site' : (r.deals.length + (r.more || 0)) + ' elsewhere'}");
const css = read('public/widget.css');
const shim = fs.readFileSync(path.join(here, 'preview.js'), 'utf8');
const esc = s => s.replace(/<\/(script)/gi, '<\\/$1');
const intro = 'Upload a photo of a look you love. We pick out each piece, show what we have at PPOEESQUE, then find pre-loved and discounted lookalikes across the web.';

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Find the look preview</title>
<meta name="claude:search" content="A working preview of the Find the look page for a fashion shop. Upload an outfit photo and the page picks out each piece, shows matching pieces from the shop first, with links to search other shops. Switch between signed-out, free and member views to see each plan. Styled like the shop: white page, black type, tracked capital wordmark.">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Chivo:wght@700&family=Geist:wght@400;600&display=swap" rel="stylesheet">
<style>
:root{color-scheme:light;--font-heading--family:Chivo,'Helvetica Neue',Arial,sans-serif;--ink:#202020;--mut:#5c5c5c;--line:#e6e6e6}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:#fff;color:var(--ink);font:16px/1.55 Geist,'Helvetica Neue',Arial,sans-serif;overflow-x:clip}
.pv{background:#202020;color:#fff;padding:12px 5vw 14px;display:grid;gap:10px}
.pv-row{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px}
.pv b{font-weight:600}
.pv p{margin:0;color:#d6d6d6;font-size:14px;max-width:80ch}
.seg{display:inline-flex;border:1.5px solid #fff}
.seg button,.pv-btn{font:inherit;font-size:15px;min-height:44px;padding:0 16px;border:0;background:transparent;color:#fff;cursor:pointer}
.seg button+button{border-left:1.5px solid #fff}
.seg button[aria-pressed=true]{background:#fff;color:#202020;font-weight:600}
.pv-btn{border:1.5px solid #fff}
.pv-btn.pv-main{background:#c9584c;border-color:#c9584c;font-weight:600}
.pv-btn:hover,.seg button:hover{text-decoration:underline}
.pv :focus-visible{outline:2px solid #fff;outline-offset:2px}
.pv-msg{background:#fff;color:#202020;padding:8px 12px;font-size:14px;justify-self:start}
.pv-note{background:#c9584c;color:#fff;padding:8px 12px;font-size:14px;justify-self:start}
.shop{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 24px;padding:20px 5vw;border-bottom:1px solid var(--line)}
.mark{font:700 20px/1 var(--font-heading--family);letter-spacing:.25em}
.shop nav{display:flex;flex-wrap:wrap;gap:6px 22px;font-size:14px;color:var(--mut)}
.shop nav span[aria-current]{color:var(--ink);text-decoration:underline;text-underline-offset:5px}
main{max-width:1340px;margin:0 auto;padding:32px 5vw 56px}
h1{font:700 clamp(28px,4vw,40px)/1.05 var(--font-heading--family);letter-spacing:.06em;text-transform:uppercase;margin:0 0 10px}
.intro{max-width:640px;margin:0 0 20px;color:var(--ink)}
footer{border-top:1px solid var(--line);padding:18px 5vw 28px;color:var(--mut);font-size:13px}
footer p{margin:0 0 4px;max-width:90ch}
.pv-live{border:1.5px dashed #9a9a9a;padding:18px 20px;display:grid;gap:6px;max-width:72ch;margin:4px 0 8px}
.pv-live b{font-weight:600}
.pv-live span{color:var(--mut);font-size:15px}
${css}
</style>
</head>
<body>
<div class="pv" role="region" aria-label="Preview controls">
  <div class="pv-row">
    <b>Preview of your Find the look page</b>
    <div class="seg" role="group" aria-label="View as">
      <button type="button" data-view="anon" aria-pressed="false">Signed out</button>
      <button type="button" data-view="free" aria-pressed="true">Free account</button>
      <button type="button" data-view="member" aria-pressed="false">Member</button>
    </div>
    <button type="button" class="pv-btn pv-main" id="pvTry">Try a sample outfit photo</button>
    <button type="button" class="pv-btn" id="pvReset">Reset</button>
  </div>
  <p id="pvWho"></p>
  <div class="pv-msg" id="pvMsg" role="status" hidden></div>
  <div class="pv-note" id="pvNote" role="alert" hidden></div>
</div>
<header class="shop">
  <span class="mark">PPOEESQUE</span>
  <nav aria-label="Shop menu (preview)"><span>Shop</span><span>Designers</span><span>About</span><span aria-current="page">Find the look</span></nav>
</header>
<main>
  <h1>Find the look</h1>
  <p class="intro">${intro}</p>
  <div id="ppq-finder"></div>
</main>
<footer>
  <p>Preview only. Photos are read by Claude for real. Your five pieces, photos and prices come from ppoeesque.com.</p>
  <p>Listings from other shops don't appear here, because a preview page can't load pictures from other websites. On your live site they are real listings with real photos from Shopify stores, eBay and Google Lens. The "Search more shops" links are real. Searches and saved deals here reset when you reload.</p>
</footer>
<script>
{
const PRODUCTS = ${JSON.stringify(products).replace(/</g, '\\u003c')};
const SAMPLE_PHOTO = ${JSON.stringify(dataUri('sample-outfit.jpg'))};
${esc(matchSrc)}
${esc(visionSrc)}
${esc(linksSrc)}
const PREVIEW_ELSEWHERE = member => '<div class="pv-live"><b>On your live site, real listings from other shops show here, each with the shop’s own photo, price and link.</b>'
  + '<span>' + (member ? 'Members see up to 36' : 'Free accounts see the top 6') + ' per piece, from Shopify stores worldwide, plus eBay and Google Lens once their free keys are added. '
  + 'This preview page isn’t allowed to load pictures from other websites, so it leaves this space empty rather than show made-up ones. The links below open real searches.</span></div>';
window.ppqMount = () => {
${esc(widget)}
};
${esc(shim)}
}
</script>
</body>
</html>
`;
fs.mkdirSync(path.join(here, 'out'), { recursive: true });
fs.writeFileSync(path.join(here, 'out', 'index.html'), html);
console.log(`preview/out/index.html: ${(html.length / 1024).toFixed(0)} KB, ${products.length} shop pieces`);

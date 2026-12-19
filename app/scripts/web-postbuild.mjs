// Cloudflare never uploads folders named node_modules, and the web export puts the fonts and
// some icons in one. This moves them to assets/nm and updates the references. It also drops the
// "@" from scoped package folders (@expo-google-fonts), which Cloudflare redirects in a loop.
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'dist');
const from = path.join(dist, 'assets', 'node_modules');
const nm = path.join(dist, 'assets', 'nm');
if (fs.existsSync(from)) fs.renameSync(from, nm);
const scoped = fs.existsSync(nm) ? fs.readdirSync(nm).filter(n => n.startsWith('@')) : [];
for (const n of scoped) fs.renameSync(path.join(nm, n), path.join(nm, n.slice(1)));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
let changed = 0;
for (const f of walk(dist)) {
  if (!/\.(js|html|json|css)$/.test(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  let t = s.replaceAll('/assets/node_modules/', '/assets/nm/');
  for (const n of scoped) t = t.replaceAll(`/assets/nm/${n}/`, `/assets/nm/${n.slice(1)}/`);
  if (t !== s) { fs.writeFileSync(f, t); changed++; }
}
console.log(`web-postbuild: ${changed} files updated`);

// The app saved to an iPhone's home screen should open full screen like an app, with its own icon,
// no grey flash when you tap, no rubber-band bounce and no zoom when you type.
const HEAD = [
  '<meta name="theme-color" content="#ffffff"/>',
  '<meta name="apple-mobile-web-app-capable" content="yes"/>',
  '<meta name="mobile-web-app-capable" content="yes"/>',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default"/>',
  '<meta name="apple-mobile-web-app-title" content="PPOEESQUE"/>',
  '<link rel="apple-touch-icon" href="/app/apple-touch-icon.png"/>',
  '<link rel="manifest" href="/app/manifest.json"/>',
  '<style id="ppq-app">html,body{background:#fff;overscroll-behavior:none}body{-webkit-touch-callout:none;-webkit-font-smoothing:antialiased}'
    + '*{-webkit-tap-highlight-color:transparent}[role=button],[role=tab],[role=link],[role=tablist]{-webkit-user-select:none;user-select:none}'
    + 'input,textarea{-webkit-user-select:text;user-select:text}:focus:not(:focus-visible){outline:none}</style>'
].join('');
// Each screen's code is a separate file, fetched the first time the screen opens, which shows a blank
// moment. The browser fetches the rest quietly once a page has loaded, so screens open at once.
const jsDir = path.join(dist, '_expo', 'static', 'js', 'web');
const chunks = fs.existsSync(jsDir) ? fs.readdirSync(jsDir).filter(n => n.endsWith('.js')) : [];
let pages = 0;
for (const f of walk(dist)) {
  if (!f.endsWith('.html')) continue;
  const s = fs.readFileSync(f, 'utf8');
  if (s.includes('id="ppq-app"') || !s.includes('</head>')) continue;
  const warm = chunks.filter(n => !s.includes(n)).map(n => `<link rel="prefetch" href="/app/_expo/static/js/web/${n}" as="script"/>`).join('');
  const t = s
    .replace(/<meta name="viewport" content="[^"]*"\/?>/, '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"/>')
    .replace('</head>', HEAD + warm + '</head>');
  fs.writeFileSync(f, t);
  pages++;
}
console.log(`web-postbuild: home-screen settings added to ${pages} pages`);

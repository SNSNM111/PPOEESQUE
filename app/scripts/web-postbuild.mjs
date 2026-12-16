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

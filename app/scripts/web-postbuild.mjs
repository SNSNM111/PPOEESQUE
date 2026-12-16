// Cloudflare never uploads folders named node_modules, and the web export puts the fonts and
// some icons in one. This moves them to assets/nm and updates the references.
import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] || 'dist');
const from = path.join(dist, 'assets', 'node_modules');
if (fs.existsSync(from)) fs.renameSync(from, path.join(dist, 'assets', 'nm'));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
let changed = 0;
for (const f of walk(dist)) {
  if (!/\.(js|html|json|css)$/.test(f)) continue;
  const s = fs.readFileSync(f, 'utf8');
  const t = s.replaceAll('/assets/node_modules/', '/assets/nm/');
  if (t !== s) { fs.writeFileSync(f, t); changed++; }
}
console.log(`web-postbuild: ${changed} files updated`);

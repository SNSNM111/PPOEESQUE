/* Flat garment drawings (viewBox 0 0 100 120, light from the left), used for the sample listings. */
const { garment, SH } = (() => {
const rgb = h => [1,3,5].map(i => parseInt(h.slice(i,i+2),16));
const lum = h => { const c = rgb(h); return (.299*c[0] + .587*c[1] + .114*c[2]) / 255; };
const shade = h => { const c = rgb(h), dark = lum(h) < .25, t = dark ? 255 : 0, k = dark ? .38 : .42; return '#' + c.map(v => Math.round(v + (t-v)*k).toString(16).padStart(2,'0')).join(''); };
const LONG = 'M34 16 L44 12 L50 18 L56 12 L66 16 L82 30 L90 84 L80 86 L70 42 L68 106 L32 106 L30 42 L20 86 L10 84 L18 30 Z';
const SH = {
  tee:{p:['M34 18 L44 14 Q50 22 56 14 L66 18 L84 32 L76 44 L68 38 L68 104 L32 104 L32 38 L24 44 L16 32 Z'],d:'M44 14 Q50 24 56 14 M24 44 L32 38 M76 44 L68 38',y:108},
  shirt:{p:[LONG],d:'M44 12 L46 22 L50 18 L54 22 L56 12 M50 18 L50 106 M11 79 L21 81 M79 81 L89 79',b:[[53,32],[53,48],[53,64],[53,80],[53,96]],y:110},
  sweater:{p:[LONG],d:'M44 12 Q50 21 56 12 M32 99 L68 99 M11 79 L21 81 M79 81 L89 79',y:110},
  hoodie:{p:[LONG,'M40 18 Q36 2 50 2 Q64 2 60 18 Q50 26 40 18 Z'],d:'M38 72 L62 72 L66 92 L34 92 Z M47 22 L46 36 M53 22 L54 36 M32 99 L68 99',y:110},
  jacket:{p:['M34 16 L44 12 L50 20 L56 12 L66 16 L82 30 L88 82 L78 84 L70 42 L70 94 L30 94 L30 42 L22 84 L12 82 L18 30 Z'],d:'M44 12 L50 28 L56 12 M50 28 L50 94 M36 64 L44 64 M56 64 L64 64 M30 88 L70 88',y:98},
  coat:{p:['M34 14 L44 10 L50 22 L56 10 L66 14 L82 28 L90 90 L80 92 L72 42 L74 114 L26 114 L28 42 L20 92 L10 90 L18 28 Z'],d:'M44 10 L41 30 L50 44 L59 30 L56 10 M50 44 L50 114 M28 64 L72 64',b:[[44,52],[56,52],[44,78],[56,78]],y:117},
  blazer:{p:['M34 14 L44 10 L50 20 L56 10 L66 14 L82 28 L88 86 L78 88 L71 42 L71 100 L29 100 L29 42 L22 88 L12 86 L18 28 Z'],d:'M44 10 L41 28 L50 58 L59 28 L56 10 M50 58 L50 100 M34 78 L44 78 M56 78 L66 78',b:[[50,66],[50,82]],y:104},
  dress:{p:['M40 10 L46 10 Q50 18 54 10 L60 10 L62 36 Q70 70 82 110 L18 110 Q30 70 38 36 Z'],d:'M37 40 Q50 45 63 40',y:113},
  skirt:{p:['M34 28 L66 28 L80 104 L20 104 Z'],d:'M34 35 L66 35 M42 35 L35 104 M50 35 L50 104 M58 35 L65 104',y:107},
  jeans:{p:['M32 12 L68 12 L72 112 L55 112 L50 42 L45 112 L28 112 Z'],d:'M32 19 L68 19 M50 19 L50 40 M35 22 Q40 31 45 22 M55 22 Q60 31 65 22',y:115},
  trousers:{p:['M32 12 L68 12 L77 112 L56 112 L50 44 L44 112 L23 112 Z'],d:'M32 19 L68 19 M50 19 L50 42 M39 26 L34 112 M61 26 L66 112',y:115},
  shorts:{p:['M30 34 L70 34 L75 84 L54 84 L50 62 L46 84 L25 84 Z'],d:'M30 41 L70 41 M50 41 L50 58',y:88},
  sneakers:{p:['M12 80 Q12 64 26 62 L44 56 Q52 64 66 66 Q86 68 88 82 L88 86 L12 86 Z',{d:'M10 86 L90 86 L90 93 Q50 97 10 93 Z',f:'#f3f2ee'}],d:'M40 60 L47 66 M44 58 L51 64 M48 57 L55 63 M26 76 Q50 70 72 78',y:97},
  boots:{p:['M34 20 L58 20 L58 66 Q82 70 86 84 L86 92 L34 92 Z',{d:'M32 92 L88 92 L88 100 L32 100 Z',f:'#2b2523'}],d:'M34 28 L58 28 M50 36 Q53 52 58 62',y:103},
  heels:{p:['M14 86 Q20 68 38 68 Q58 70 72 54 L80 57 Q80 70 72 78 L70 100 L65 100 L63 82 Q42 88 22 90 Z'],d:'M38 68 Q30 76 24 88',y:103},
  bag:{p:['M22 50 L78 50 L84 104 L16 104 Z'],d:'M22 50 L28 70 L72 70 L78 50 M50 70 L50 76',h:'M38 50 Q38 22 50 22 Q62 22 62 50',y:107}
};
let uidN = 0;
function patDef(p, hex, id){
  if (p === 'solid') return '';
  const k = lum(hex) < .55 ? '#ffffff' : '#1d1d1f';
  const body = {
    striped:`<rect width="8" height="3" fill="${k}" opacity=".5"/>`,
    plaid:`<rect width="10" height="3" fill="${k}" opacity=".32"/><rect width="3" height="10" fill="${k}" opacity=".32"/><rect y="6" width="10" height="1" fill="${k}" opacity=".3"/>`,
    dots:`<circle cx="4" cy="4" r="1.5" fill="${k}" opacity=".7"/>`,
    floral:`<g fill="${k}" opacity=".6"><circle cx="6" cy="4.3" r="1.7"/><circle cx="6" cy="7.7" r="1.7"/><circle cx="4.3" cy="6" r="1.7"/><circle cx="7.7" cy="6" r="1.7"/></g><circle cx="6" cy="6" r="1.1" fill="#f0c419"/>`
  }[p];
  const w = {striped:8, plaid:10, dots:8, floral:12}[p];
  return `<pattern id="p${id}" width="${w}" height="${w}" patternUnits="userSpaceOnUse">${body}</pattern>`;
}

function garment(cat, hex, pattern){
  const s = SH[cat] || SH.tee, dk = shade(hex), id = 'g' + (++uidN);
  const parts = s.p.map(x => typeof x === 'string' ? {d:x} : x);
  return `<defs><clipPath id="c${id}">${parts.map(q => `<path d="${q.d}"/>`).join('')}</clipPath>${patDef(pattern, hex, id)}</defs>`
    + `<ellipse cx="50" cy="${s.y}" rx="36" ry="3.5" fill="#000" opacity=".13"/>`
    + (s.h ? `<path d="${s.h}" fill="none" stroke="${dk}" stroke-width="4" stroke-linecap="round"/>` : '')
    + parts.map(q => `<path d="${q.d}" fill="${q.f || hex}"/>` + (pattern !== 'solid' && !q.f ? `<path d="${q.d}" fill="url(#p${id})"/>` : '')).join('')
    + `<g clip-path="url(#c${id})"><rect x="52" y="0" width="60" height="120" fill="#000" opacity=".1"/><rect x="0" y="0" width="28" height="120" fill="#fff" opacity=".12"/></g>`
    + parts.map(q => `<path d="${q.d}" fill="none" stroke="${dk}" stroke-width="1.2" stroke-linejoin="round"/>`).join('')
    + (s.d ? `<path d="${s.d}" fill="none" stroke="${dk}" stroke-width="1.1" stroke-linecap="round"/>` : '')
    + (s.b || []).map(([x,y]) => `<circle cx="${x}" cy="${y}" r="1.3" fill="${dk}"/>`).join('');
}
return { garment, SH };
})();

// Shared vocabulary and attribute matching, used to match a detected item
// against the shop's own products.

export const CATEGORY_LIST = [
  ['tee', 'T-shirt or top', 'tops'], ['shirt', 'Shirt or blouse', 'tops'], ['sweater', 'Sweater or knit', 'tops'], ['hoodie', 'Hoodie', 'tops'],
  ['jacket', 'Jacket', 'outer'], ['coat', 'Coat', 'outer'], ['blazer', 'Blazer or tailored jacket', 'outer'],
  ['dress', 'Dress', 'dress'], ['skirt', 'Skirt', 'bottoms'], ['jeans', 'Jeans', 'bottoms'], ['trousers', 'Trousers', 'bottoms'], ['shorts', 'Shorts', 'bottoms'],
  ['sneakers', 'Sneakers', 'shoes'], ['boots', 'Boots', 'shoes'], ['heels', 'Heels or sandals', 'shoes'], ['flats', 'Flat shoes', 'shoes'],
  ['bag', 'Bag', 'bag'], ['jewellery', 'Jewellery', 'accessory'], ['accessory', 'Other accessory', 'accessory']
];
export const CATEGORIES = CATEGORY_LIST.map(c => c[0]);
const GROUP = Object.fromEntries(CATEGORY_LIST.map(([k, , g]) => [k, g]));

export const COLORS = [
  ['black', '#1d1d1f'], ['white', '#f4f4f1'], ['cream', '#efe4cc'], ['beige', '#d6bf9b'], ['camel', '#b8834f'], ['brown', '#6b4630'],
  ['grey', '#8d8d92'], ['silver', '#c0c0c4'], ['gold', '#c9a64b'], ['navy', '#1f2a48'], ['blue', '#3a6fd8'], ['denim', '#4b6c92'],
  ['light blue', '#a8c6e8'], ['red', '#c8202f'], ['burgundy', '#6e1f2e'], ['pink', '#f2a7bd'], ['green', '#2f7d4f'], ['olive', '#6f6c3a'],
  ['yellow', '#f0c419'], ['orange', '#e8742a'], ['purple', '#6c4a9e'], ['multicolour', '#8a7f8f']
];
export const COLOR_NAMES = COLORS.map(c => c[0]);
export const COLOR_HEX = Object.fromEntries(COLORS);
export const PATTERNS = ['solid', 'striped', 'plaid', 'floral', 'dots', 'animal print', 'graphic', 'other'];
export const STYLES = ['casual', 'minimal', 'classic', 'sporty', 'streetwear', 'boho', 'romantic', 'edgy', 'vintage', 'avant-garde', 'workwear', 'evening'];
export const GENDERS = ['women', 'men', 'unisex'];

const HEX = /^#[0-9a-f]{6}$/i;
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const LAB = new Map();
function lab(h) {
  if (LAB.has(h)) return LAB.get(h);
  const [r, g, b] = rgb(h).map(v => { v /= 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const f = t => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047), y = f(r * 0.2126 + g * 0.7152 + b * 0.0722), z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883);
  const out = [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  LAB.set(h, out);
  return out;
}
export const colorDistance = (a, b) => { const A = lab(a), B = lab(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
export const nearestColor = h => COLORS.reduce((best, c) => colorDistance(h, c[1]) < colorDistance(h, best[1]) ? c : best)[0];

/** Makes a detected or described item safe to use: known values only. */
export function cleanAttrs(x = {}) {
  const category = CATEGORIES.includes(x.category) ? x.category : null;
  let hex = typeof x.hex === 'string' && HEX.test(x.hex) ? x.hex.toLowerCase() : null;
  let color = COLOR_NAMES.includes(x.color) ? x.color : (hex ? nearestColor(hex) : 'black');
  if (!hex) hex = COLOR_HEX[color];
  return {
    category, color, hex,
    pattern: PATTERNS.includes(x.pattern) ? x.pattern : 'solid',
    styles: Array.isArray(x.styles) ? x.styles.filter(s => STYLES.includes(s)).slice(0, 3) : [],
    gender: GENDERS.includes(x.gender) ? x.gender : 'unisex'
  };
}

function categoryScore(a, b) {
  if (a === b) return 1;
  if (GROUP[a] && GROUP[a] === GROUP[b]) return 0.5;
  if ((a === 'dress' && b === 'skirt') || (a === 'skirt' && b === 'dress')) return 0.35;
  return 0;
}

/** 0..1 similarity between a detected item and a product's attributes. */
export function score(item, p) {
  const c = categoryScore(item.category, p.category);
  if (!c) return 0;
  const col = Math.max(0, 1 - colorDistance(item.hex, p.hex) / 55);
  const pat = item.pattern === p.pattern ? 1 : (item.pattern !== 'solid' && p.pattern !== 'solid' ? 0.4 : 0);
  const sty = item.styles.length ? item.styles.filter(s => p.styles.includes(s)).length / item.styles.length : 0.5;
  let s = 0.45 * c + 0.35 * col + 0.12 * pat + 0.08 * sty;
  if ((item.gender === 'women' && p.gender === 'men') || (item.gender === 'men' && p.gender === 'women')) s *= 0.6;
  return s;
}

/** The shop's best matches for one detected item. */
export function matchOwn(item, products, { limit = 3, threshold = 0.62 } = {}) {
  return products
    .map(p => ({ p, s: score(item, p.attrs) }))
    .filter(x => x.s >= threshold)
    .sort((a, b) => b.s - a.s)
    .slice(0, limit)
    .map(({ p, s }) => ({ id: p.id, title: p.title, vendor: p.vendor, price: p.price, currency: p.currency, image: p.image, url: p.url, match: Math.round(s * 100) }));
}

// Keyword fallback, used when Claude is unavailable (and in mock mode).
const WORDS = [
  ['blazer', 'blazer tailored'], ['coat', 'coat trench overcoat'], ['jacket', 'jacket bomber parka puffer'], ['hoodie', 'hoodie sweatshirt'],
  ['sweater', 'sweater jumper knit cardigan pullover'], ['shirt', 'shirt blouse'], ['tee', 't-shirt tshirt tee top tank cami'],
  ['dress', 'dress gown'], ['skirt', 'skirt'], ['jeans', 'jeans denim'], ['shorts', 'shorts'], ['trousers', 'trousers pants slacks leggings'],
  ['sneakers', 'sneaker trainer'], ['boots', 'boot'], ['heels', 'heel pump sandal'], ['flats', 'loafer ballet flat mule'],
  ['bag', 'bag tote purse clutch backpack'], ['jewellery', 'ring necklace earring bracelet jewel']
];
export function guessAttrs(text) {
  const t = String(text || '').toLowerCase();
  const cat = WORDS.find(([, w]) => w.split(' ').some(x => t.includes(x)));
  const col = [...COLOR_NAMES].sort((a, b) => b.length - a.length).find(c => t.includes(c));
  return { isFashion: !!cat, ...cleanAttrs({ category: cat ? cat[0] : null, color: col || (t.includes('blue') ? 'blue' : 'black') }) };
}

/** Keyword tags for a shop product: the title decides first, the description only if the title says nothing. */
export function guessProduct(p) {
  const fromTitle = guessAttrs(`${p.title} ${p.type}`);
  if (fromTitle.isFashion) return fromTitle;
  return guessAttrs(`${p.title} ${p.type} ${p.description}`);
}

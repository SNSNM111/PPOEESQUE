// Taste learning: with a shopper's yes, PPOEESQUE remembers the kind of pieces they search, save
// and open, and uses it to pick pieces for them ("For you") and to nudge their search results.
//
// What is kept, per shopper, is a small card of words and weights: categories, colours, styles,
// designers, new or pre-owned, and a few recent prices. Never a photo, never a list of what they
// looked at. It only exists while the switch is on: switching it off deletes it.
//
// It learns taste in clothes from what the shopper does. It never guesses who they are.
//
//  - A search counts once, opening a listing twice, saving one three times.
//  - Weights fade: after HALF_LIFE_DAYS without it, a liking counts half.
//  - Pieces are picked once the shopper has done READY points' worth, or has filled the card in.
//
// "For you" is free to run: it asks Shopify's catalogue by words (like Trending items), with the
// same strict rules for what may be shown (edit.js), and keeps prices 10 minutes at most.

import { CATEGORY_LIST, COLOR_NAMES, STYLES, cleanAttrs } from './match.js';
import { fits, tidy, shopName, trusted } from './edit.js';
import { TRENDS } from './trends.js';

export const HALF_LIFE_DAYS = 120;
export const READY = 5;
const WEIGHT = { search: 1, open: 2, save: 3 };
const KEEP_MS = 9 * 60_000;
const DAY = 86_400_000;

// The designers a shopper can pick on the card, spelled as they are shown.
export const HOUSES = [
  'A.P.C.', 'Acne Studios', 'Alaïa', 'Alexander McQueen', 'Ann Demeulemeester', 'Balenciaga', 'Bode', 'Bottega Veneta',
  'Brunello Cucinelli', 'Burberry', 'Celine', 'Chanel', 'Chloé', 'Comme des Garçons', 'Coperni', 'Courrèges', 'Dior',
  'Dries Van Noten', 'Erdem', 'Etro', 'Fendi', 'Ganni', 'Givenchy', 'Gucci', 'Helmut Lang', 'Hermès', 'Isabel Marant',
  'Issey Miyake', 'Jacquemus', 'Jean Paul Gaultier', 'Jil Sander', 'Junya Watanabe', 'JW Anderson', 'Kapital', 'Kenzo',
  'Khaite', 'Lanvin', 'Lemaire', 'Loewe', 'Loro Piana', 'Louis Vuitton', 'Magda Butrym', 'Maison Margiela', 'Marine Serre',
  'Marni', 'Max Mara', 'Missoni', 'Miu Miu', 'Molly Goddard', 'Mugler', 'Nanushka', 'Off-White', 'Ottolinger', 'Our Legacy',
  'Prada', 'Proenza Schouler', 'Raf Simons', 'Rick Owens', 'Sacai', 'Saint Laurent', 'Schiaparelli', 'Simone Rocha',
  'Stella McCartney', 'Stone Island', 'The Attico', 'The Row', 'Thom Browne', 'Tom Ford', 'Toteme', 'Ulla Johnson',
  'Undercover', 'Valentino', 'Versace', 'Vivienne Westwood', 'Wales Bonner', 'Yohji Yamamoto', 'Zimmermann'
];
// Other ways the same designers are written in listings.
const ALIAS = {
  margiela: 'Maison Margiela', mcqueen: 'Alexander McQueen', cdg: 'Comme des Garçons', 'yves saint laurent': 'Saint Laurent',
  ysl: 'Saint Laurent', gaultier: 'Jean Paul Gaultier', yamamoto: 'Yohji Yamamoto', 'pleats please': 'Issey Miyake',
  'thierry mugler': 'Mugler', 'christian dior': 'Dior', 'apc': 'A.P.C.'
};
// PPOEESQUE's own reading of which designers stand for a style, for shoppers whose designers
// aren't known yet. Only names from HOUSES.
const STYLE_HOUSES = {
  minimal: ['Jil Sander', 'The Row', 'Lemaire', 'Toteme'],
  classic: ['Max Mara', 'Celine', 'Loro Piana', 'Burberry'],
  casual: ['A.P.C.', 'Acne Studios', 'Ganni', 'Our Legacy'],
  sporty: ['Wales Bonner', 'Stone Island', 'Prada', 'Sacai'],
  streetwear: ['Off-White', 'Undercover', 'Stone Island', 'Acne Studios'],
  boho: ['Isabel Marant', 'Etro', 'Ulla Johnson', 'Chloé'],
  romantic: ['Simone Rocha', 'Chloé', 'Molly Goddard', 'Erdem'],
  edgy: ['Rick Owens', 'Ann Demeulemeester', 'Ottolinger', 'Marine Serre'],
  vintage: ['Vivienne Westwood', 'Jean Paul Gaultier', 'Missoni', 'Kenzo'],
  'avant-garde': ['Comme des Garçons', 'Yohji Yamamoto', 'Issey Miyake', 'Maison Margiela'],
  workwear: ['Bode', 'Kapital', 'Our Legacy', 'Lemaire'],
  evening: ['Valentino', 'Saint Laurent', 'Alaïa', 'Schiaparelli']
};

// For each category: the word to search with, and the words a listing's title must have.
const CAT = {
  tee: ['top', /\b(t-?shirts?|tees?|tops?|tank|camisole)\b/i],
  shirt: ['shirt', /\b(shirts?|blouses?)\b/i],
  sweater: ['knit', /\b(sweaters?|jumpers?|knit|knitwear|cardigans?|pullover)\b/i],
  hoodie: ['hoodie', /\b(hoodies?|hooded|sweatshirts?)\b/i],
  jacket: ['jacket', /\b(jackets?|bomber|blouson)\b/i],
  coat: ['coat', /\b(coats?|trench|parka)\b/i],
  blazer: ['blazer', /\b(blazers?|tailored jacket|suit jacket)\b/i],
  dress: ['dress', /\b(dress|dresses|gown)\b/i],
  skirt: ['skirt', /\bskirts?\b/i],
  jeans: ['jeans', /\b(jeans|denim)\b/i],
  trousers: ['trousers', /\b(trousers|pants|slacks)\b/i],
  shorts: ['shorts', /\bshorts\b/i],
  sneakers: ['sneakers', /\b(sneakers?|trainers?)\b/i],
  boots: ['boots', /\bboots?\b/i],
  heels: ['heels', /\b(heels?|pumps?|sandals?|slingbacks?)\b/i],
  flats: ['flats', /\b(loafers?|flats?|ballerinas?|mules?|derby|derbies)\b/i],
  bag: ['bag', /\b(bags?|tote|clutch|pouch|backpack)\b/i],
  jewellery: ['jewellery', /\b(rings?|necklaces?|earrings?|bracelets?|brooch)\b/i]
};
const GROUP = Object.fromEntries(CATEGORY_LIST.map(([k, , g]) => [k, g]));
const LABEL = Object.fromEntries(CATEGORY_LIST.map(([k, n]) => [k, n]));
// Below these prices a "designer" piece is usually a copy. New, and pre-owned.
const FLOOR = { bag: { new: 250, secondhand: 120 }, shoes: { new: 150, secondhand: 80 }, outer: { new: 200, secondhand: 100 }, dress: { new: 150, secondhand: 80 } };
const FLOOR_ELSE = { new: 100, secondhand: 50 };
// Something to wear or carry, for searches by designer alone.
const WEAR = /\b(dress|gown|top|blouse|shirt|skirt|jacket|blazer|coat|trench|trousers|pants|jeans|shorts|knit|jumper|sweater|cardigan|bag|tote|clutch|pumps?|heels?|sandals?|mules?|boots?|loafers?|sneakers?|suit|vest|waistcoat|cape)\b/i;
// The kinds of piece to pick when the shopper's own are few, so "For you" shows a spread.
const SPREAD = {
  women: ['jacket', 'bag', 'dress', 'boots', 'trousers', 'sweater'],
  men: ['jacket', 'sneakers', 'shirt', 'trousers', 'sweater', 'bag'],
  '': ['jacket', 'bag', 'trousers', 'boots', 'sweater', 'shirt']
};
// Which Trending categories suit a kind of piece.
const TREND_CAT = { shoes: 'shoes', bag: 'bags', accessory: 'accessories' };

const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const whole = name => new RegExp(`(^|[^\\p{L}\\p{N}])${escape(plain(name))}(?=$|[^\\p{L}\\p{N}])`, 'u');
// Longest names first, so "Maison Margiela" is found before "Margiela".
const NAMES = [...HOUSES.map(n => [n, n]), ...Object.entries(ALIAS)].sort((a, b) => b[0].length - a[0].length).map(([w, n]) => [whole(w), n]);

/** The designer named in a listing's title or shop name, as shown on the card, or ''. */
export function designerIn(text) {
  const t = plain(text);
  const hit = NAMES.find(([re]) => re.test(t));
  return hit ? hit[1] : '';
}
/** A designer the photo reader named: one of HOUSES when it is one, otherwise the name tidied. */
export function designerName(free) {
  const known = designerIn(free);
  if (known) return known;
  const t = String(free || '').replace(/[^\p{L}\p{N} '&.-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return t.length >= 2 ? t : '';
}
const colourIn = text => { const t = ` ${plain(text)} `; return [...COLOR_NAMES].sort((a, b) => b.length - a.length).find(c => t.includes(` ${c} `)) || ''; };
const categoryIn = text => (Object.entries(CAT).find(([, [, re]]) => re.test(text)) || [''])[0];

const emptyMine = () => ({ designers: [], styles: [], colors: [], cond: '', who: '', budget: 0 });
export const emptyTaste = at => ({ v: 1, at, n: 0, w: { cat: {}, color: {}, style: {}, who: {}, designer: {}, cond: {} }, prices: [], mine: emptyMine() });

/** A stored taste made safe to use: known shapes only. */
function sound(t, at) {
  const base = emptyTaste(at);
  if (!t || typeof t !== 'object') return base;
  const map = m => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).filter(([k, v]) => typeof k === 'string' && Number.isFinite(v) && v > 0).slice(0, 60));
  return {
    v: 1, at: Number.isFinite(t.at) ? t.at : at, n: Number.isFinite(t.n) && t.n > 0 ? t.n : 0,
    w: Object.fromEntries(Object.keys(base.w).map(k => [k, map(t.w?.[k])])),
    prices: (Array.isArray(t.prices) ? t.prices : []).filter(p => Number.isFinite(p) && p > 0).slice(-30),
    mine: cleanMine(t.mine)
  };
}

/** What a shopper sets by hand on the card, known values only. */
export function cleanMine(m = {}) {
  const pick = (list, from, max) => [...new Set((Array.isArray(list) ? list : []).filter(x => from.includes(x)))].slice(0, max);
  const budget = Math.round(Number(m?.budget));
  return {
    designers: pick(m?.designers, HOUSES, 12),
    styles: pick(m?.styles, STYLES, 6),
    colors: pick(m?.colors, COLOR_NAMES, 8),
    cond: ['new', 'preloved'].includes(m?.cond) ? m.cond : '',
    who: ['women', 'men'].includes(m?.who) ? m.who : '',
    budget: budget >= 20 && budget <= 100_000 ? budget : 0
  };
}
const hasMine = m => m.designers.length + m.styles.length + m.colors.length > 0 || !!m.cond || !!m.who || m.budget > 0;

// Fades every weight by how long it has been, at most once a day.
function fade(t, at) {
  const days = (at - t.at) / DAY;
  if (!(days >= 1)) return;
  const f = 0.5 ** (days / HALF_LIFE_DAYS);
  for (const m of Object.values(t.w)) for (const k of Object.keys(m)) { m[k] *= f; if (m[k] < 0.05) delete m[k]; }
  t.at = at;
}
function bump(m, k, by) {
  if (!k) return;
  m[k] = (m[k] || 0) + by;
  const keys = Object.keys(m);
  if (keys.length > 40) delete m[keys.reduce((a, b) => (m[a] <= m[b] ? a : b))];
}

/**
 * Adds one thing the shopper did. kind: 'search', 'open' or 'save'.
 * sig: { category, color, styles, gender, designer, preloved, price } with whatever is known.
 */
export function learn(t, kind, sig, at) {
  const by = WEIGHT[kind];
  if (!by || !sig) return t;
  fade(t, at);
  bump(t.w.cat, CAT[sig.category] || GROUP[sig.category] ? sig.category : '', by);
  bump(t.w.color, COLOR_NAMES.includes(sig.color) ? sig.color : '', by);
  for (const s of (Array.isArray(sig.styles) ? sig.styles : []).filter(s => STYLES.includes(s)).slice(0, 3)) bump(t.w.style, s, by);
  bump(t.w.who, ['women', 'men'].includes(sig.gender) ? sig.gender : '', by);
  bump(t.w.designer, designerName(sig.designer), by);
  if (sig.preloved === true || sig.preloved === false) bump(t.w.cond, sig.preloved ? 'preloved' : 'new', by);
  if (Number.isFinite(sig.price) && sig.price > 0) t.prices = [...t.prices, Math.round(sig.price)].slice(-30);
  t.n += by;
  return t;
}

/** What a search says: the piece's kind, colour, styles, and the designer the photo reader named. */
export function fromSearch(item, designer) {
  const a = cleanAttrs(item);
  return a.category ? { category: a.category, color: a.color, styles: a.styles, gender: a.gender, designer } : null;
}
/**
 * What a saved or opened listing says. item: the piece it was found for, when known.
 * toEur(price, currency): the price in euros, roughly.
 */
export function fromDeal(deal, item, toEur = p => p) {
  if (!deal || typeof deal !== 'object') return null;
  const text = `${String(deal.title || '').slice(0, 160)} | ${String(deal.source || '').slice(0, 60)}`;
  const a = item && typeof item === 'object' ? cleanAttrs(item) : null;
  const cond = String(deal.condition || '');
  const price = Number(deal.price);
  return {
    category: a?.category || categoryIn(text),
    color: a?.category ? a.color : colourIn(deal.title),
    styles: a?.category ? a.styles : [],
    gender: a?.category ? a.gender : '',
    designer: String(deal.designer || '').slice(0, 40) || designerIn(text),
    preloved: deal.preloved === true || deal.group === 'original' || /pre-?owned|pre-?loved|second ?hand|used|vintage/i.test(cond) ? true
      : deal.preloved === false || deal.group === 'new' || deal.group === 'independent' || /^new\b/i.test(cond) ? false : null,
    price: Number.isFinite(price) && price > 0 ? toEur(price, String(deal.currency || 'EUR')) : NaN
  };
}

const top = (m, n, min) => Object.entries(m).filter(([, w]) => w >= min).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const uniq = list => [...new Set(list)];
// One side of a pair, when it clearly leads.
function lean(m, a, b) {
  const x = m[a] || 0, y = m[b] || 0;
  if (x + y < 3) return '';
  return x >= (x + y) * 0.65 ? a : y >= (x + y) * 0.65 ? b : '';
}
function typical(prices) {
  if (prices.length < 3) return 0;
  const s = [...prices].sort((a, b) => a - b), mid = s[Math.floor(s.length / 2)];
  return mid >= 100 ? Math.round(mid / 10) * 10 : Math.round(mid);
}

/** The card: what a shopper's taste says, in words. null: the switch is off. */
export function view(t) {
  if (!t) return { on: false, ready: false };
  return {
    on: true,
    ready: t.n >= READY || hasMine(t.mine),
    points: Math.min(READY, Math.floor(t.n)),
    need: READY,
    designers: uniq([...t.mine.designers, ...top(t.w.designer, 5, 1.5)]).slice(0, 8),
    cats: top(t.w.cat, 4, 1.5).map(k => ({ key: k, label: LABEL[k] || k })),
    colors: uniq([...t.mine.colors, ...top(t.w.color, 4, 1.5)]).slice(0, 6),
    styles: uniq([...t.mine.styles, ...top(t.w.style, 3, 1.5)]).slice(0, 5),
    cond: t.mine.cond || lean(t.w.cond, 'preloved', 'new'),
    who: t.mine.who || lean(t.w.who, 'women', 'men'),
    price: t.mine.budget || typical(t.prices),
    mine: t.mine
  };
}

/**
 * The searches that fill "For you": one designer and one kind of piece each, new or pre-owned.
 * Each carries `why`, the reason shown with its pieces. Empty when no designer or style is known yet.
 */
export function plan(t, { max = 6 } = {}) {
  const v = view(t);
  let by = v.designers.slice(0, 4).map(d => ({ d, why: `Because you like ${d}` }));
  if (!by.length) {
    by = v.styles.slice(0, 2).flatMap(s => (STYLE_HOUSES[s] || []).slice(0, 2).map(d => ({ d, why: `For your ${s} taste` })));
    by = by.filter((x, i) => by.findIndex(y => y.d === x.d) === i);
  }
  if (!by.length) return [];
  // The kinds of piece they look for come first; others fill in, so one designer isn't one kind of piece.
  const cats = uniq([...v.cats.map(c => c.key).filter(k => CAT[k]).slice(0, 3), ...SPREAD[v.who || '']]).slice(0, 4);
  // Whose turn it is in a pattern that repeats every `period` searches, without tying it to one designer.
  const turn = period => { const n = out.length; return (by.length % period ? n : n + Math.floor(n / by.length)) % period; };
  const out = [], seen = new Set();
  for (let i = 0; out.length < max && i < max * 3; i++) {
    const { d, why } = by[i % by.length];
    // Each designer in turn, and a different kind of piece each time round.
    const cat = cats[((i % by.length) + Math.floor(i / by.length)) % cats.length];
    if (seen.has(`${d}|${cat}`)) continue;
    seen.add(`${d}|${cat}`);
    // Only the kind they asked for by hand. Learnt: mostly that kind (two in three). No leaning: new first, half and half.
    const asked = t.mine.cond;
    const second = asked ? asked === 'preloved'
      : v.cond === 'preloved' ? turn(3) !== 2 : v.cond === 'new' ? turn(3) === 2 : turn(2) === 1;
    out.push({ by: d, q: cat ? CAT[cat][0] : '', c: second ? 'secondhand' : 'new', cat, why });
  }
  return out;
}

/**
 * How well a listing suits a shopper, 0 to 3: a designer they like (2) and a colour they like (1).
 * Used to nudge the order of search results; designers first stays.
 */
export function prefer(t) {
  const v = view(t);
  if (!v.on || !v.ready) return null;
  const designers = v.designers.map(d => whole(d));
  const colours = v.colors.map(c => whole(c));
  if (!designers.length && !colours.length) return null;
  return d => {
    const text = plain(`${d.title} | ${d.source}`);
    return (designers.some(re => re.test(text)) ? 2 : 0) + (colours.some(re => re.test(plain(d.title))) ? 1 : 0);
  };
}

const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };

/**
 * db: the store (taste, putTaste, dropTaste, kept, keep). catalog: Shopify's catalogue (searchByText).
 * edit: Trending items, for shoppers whose designers aren't known yet. toEur(price, currency).
 */
export function createTaste({ db, catalog, edit, shopperOf, toEur = p => p, now = () => Date.now() }) {
  const memory = new Map();
  const canSearch = typeof catalog?.searchByText === 'function';

  const get = async customer => { const row = await db.taste(customer); return row ? sound(row, now()) : null; };
  const put = (customer, t) => db.putTaste(customer, t);
  /** Adds something the shopper did, when their switch is on. Never throws. */
  async function note(customer, kind, sig) {
    try {
      if (!sig) return;
      const t = await get(customer);
      if (t) await put(customer, learn(t, kind, sig, now()));
    } catch (err) { console.error(`[taste] ${kind}: ${err.message}`); }
  }

  async function pieces(t, req, body) {
    const { country, currency } = shopperOf(req, body);
    const v = view(t);
    const searches = canSearch ? plan(t) : [];
    if (!searches.length) return fromTrends(v, req, country);
    const id = `fy:v1:${hash(JSON.stringify([searches, v.who, v.mine.budget, v.colors]))}:${country}`;
    const fresh = e => e && now() - e.at < KEEP_MS;
    const hit = memory.get(id);
    if (fresh(hit)) return hit.data;
    const kept = await Promise.resolve(db.kept?.(id)).catch(() => null);
    if (fresh(kept)) { memory.set(id, kept); return kept.data; }
    const lists = await Promise.all(searches.map(s => {
      const floor = (FLOOR[GROUP[s.cat]] || FLOOR_ELSE)[s.c];
      return catalog.searchByText(`${s.by} ${s.q}`.trim(), { country, currency, condition: s.c, minPrice: floor })
        .catch(err => { console.error(`[taste] "${s.by} ${s.q}": ${err.message} ${err.detail || ''}`); return null; });
    }));
    if (lists.every(l => l === null)) return { pieces: [], error: 'busy' };
    const budget = v.mine.budget;
    const queues = searches.map((s, i) => {
      const trend = { floor: FLOOR[GROUP[s.cat]] || FLOOR_ELSE, who: v.who || undefined, must: s.cat ? CAT[s.cat][1] : WEAR };
      return (lists[i] || []).filter(d => fits(d, trend, s, currency) && (!budget || toEur(d.price, d.currency) <= budget))
        .map((d, n) => ({ d, n, rank: (trusted(d, s) ? 0 : 2) + (d.currency === currency ? 0 : 1) }))
        .sort((a, b) => a.rank - b.rank || a.n - b.n)
        .map(({ d }) => ({
          id: d.id, designer: s.by, title: tidy(d.title, d.source, [s.by]).replace(/^[\s+\-–—:|,.]+/, ''), price: d.price, currency: d.currency, was: d.was, off: d.off,
          condition: d.condition, preloved: d.preloved, image: d.image, url: d.url, source: shopName(d.source), site: d.site, why: s.why,
          ...(d.sponsored ? { sponsored: true } : {})
        }));
    });
    // One from each search in turn, so no designer fills the row; at most two from one shop.
    const picked = [], seen = new Set(), shops = new Map();
    while (picked.length < 12 && queues.some(q => q.length)) {
      for (const q of queues) {
        while (q.length) {
          const d = q.shift(), title = plain(`${d.designer} ${d.title}`).replace(/[^a-z0-9]+/g, ' ').trim(), n = shops.get(d.site) || 0;
          if (seen.has(d.id) || seen.has(title) || n >= 2) continue;
          seen.add(d.id); seen.add(title); shops.set(d.site, n + 1);
          picked.push(d);
          break;
        }
        if (picked.length >= 12) break;
      }
    }
    // Their colours first, otherwise the order stays.
    const colours = v.colors.map(c => whole(c));
    const liked = d => (colours.some(re => re.test(plain(d.title))) ? 0 : 1);
    const sorted = picked.map((d, i) => ({ d, i })).sort((a, b) => liked(a.d) - liked(b.d) || a.i - b.i).map(x => x.d);
    // New first, as everywhere on the site, unless they asked for pre-owned.
    const firstNew = sorted.findIndex(d => !d.preloved);
    if (firstNew > 0 && v.mine.cond !== 'preloved') sorted.unshift(...sorted.splice(firstNew, 1));
    const data = { pieces: sorted };
    memory.set(id, { at: now(), data });
    if (memory.size > 300) memory.delete(memory.keys().next().value);
    await Promise.resolve(db.keep?.(id, data)).catch(() => {});
    return data;
  }

  // No designer or style known yet: pieces from the Trending items that suit what they look for.
  async function fromTrends(v, req, country) {
    if (!edit?.enabled) return { pieces: [] };
    const want = uniq([v.who, ...v.cats.map(c => TREND_CAT[GROUP[c.key]])].filter(Boolean));
    const fitsWho = t => !v.who || !t.who || t.who === v.who;
    const match = TRENDS.filter(t => fitsWho(t) && want.some(w => (t.cats || []).includes(w)));
    const trends = (match.length ? match : TRENDS.filter(fitsWho)).slice(0, 3);
    const lists = await Promise.all(trends.map(t => edit.trend(req, t.key, country).catch(() => null)));
    const out = [];
    for (let i = 0; i < 4; i++) lists.forEach((l, n) => { const p = l?.pieces?.[i]; if (p) out.push({ ...p, why: `Trending: ${trends[n].title}` }); });
    return { pieces: out.slice(0, 12) };
  }

  /** POST /api/taste: the card, the switch, and what the shopper opens. */
  async function api(user, body, req) {
    const c = user.customerId, action = String(body.action || 'get');
    if (action === 'on') {
      if (!await get(c)) await put(c, emptyTaste(now()));
    } else if (action === 'off') {
      await db.dropTaste(c);
    } else if (action === 'reset') {
      if (await get(c)) await put(c, emptyTaste(now()));
    } else if (action === 'set') {
      const t = await get(c);
      if (!t) return { status: 400, data: { error: 'off' } };
      t.mine = cleanMine(body.mine);
      await put(c, t);
    } else if (action === 'open') {
      await note(c, 'open', fromDeal(body.deal, body.item, toEur));
      return { status: 200, data: { ok: true } };
    } else if (action === 'foryou') {
      const t = await get(c);
      const v = view(t);
      if (!v.on || !v.ready) return { status: 200, data: { taste: lite(v), pieces: [] } };
      const data = await pieces(t, req, body);
      return { status: 200, data: { taste: lite(v), ...data } };
    } else if (action !== 'get') return { status: 400, data: { error: 'action' } };
    return { status: 200, data: { taste: view(await get(c)), options: { designers: HOUSES, styles: STYLES, colors: COLOR_NAMES } } };
  }
  const lite = v => ({ on: v.on, ready: v.ready, points: v.points || 0, need: READY });

  return {
    get, api,
    /** For /api/session: whether the switch is on and there is enough to pick from. */
    async brief(customer) { try { return lite(view(await get(customer))); } catch { return { on: false, ready: false, points: 0, need: READY }; } },
    noteSearch: (customer, item, designer) => note(customer, 'search', fromSearch(item, designer)),
    noteSave: (customer, deal, item) => note(customer, 'save', fromDeal(deal, item, toEur))
  };
}

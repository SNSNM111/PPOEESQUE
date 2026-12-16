// PPOEESQUE's point of view on outside results: "Find the look. Not the copy." Designers first.
//  - Every listing is tagged with its group: pre-loved and archive pieces ("original"), independent
//    designers, new pieces, and listings whose condition is unknown ("more"). The finder shows pre-owned
//    and new as separate sections (see SECTIONS in app.js).
//  - Within each group: the designer the photo reader recognised first, then other designer labels,
//    then everything else, and fast-fashion brands last, tagged highStreet. New pieces on sale come
//    before full price at the same level.
//  - With fastFashion: 'hide', fast-fashion brands are left out completely instead, and counted.

// Names that are only ever a fast-fashion brand: matched in the title, the seller's name or the web address.
const FAST_FASHION = [
  'shein', 'temu', 'aliexpress', 'zara', 'h&m', 'h & m', 'hennes & mauritz', 'primark', 'boohoo', 'boohooman',
  'prettylittlething', 'pretty little thing', 'fashion nova', 'fashionnova', 'forever 21', 'forever21', 'missguided',
  'nasty gal', 'romwe', 'zaful', 'halara', 'emmiol', 'cupshe', 'bershka', 'pull&bear', 'pull & bear', 'pull and bear',
  'stradivarius', 'lefties', 'topshop', 'topman', 'asos design', 'sinsay', 'pepco', 'kiabi', 'c&a', 'takko',
  'terranova', 'tally weijl', 'na-kd', 'nakd', 'dazy', 'motf', 'shein curve', 'yesstyle', 'wish.com', 'patpat'
];
// Names that are also ordinary words or design names (Dior's "New Look", "mango yellow"): only matched
// when they are the seller's whole name, or by web address, never in a title.
const FAST_FASHION_SELLERS = /^\s*(mango|new look|cider|wish|reserved|cropp|house|monki)\s*$/i;
const FAST_FASHION_DOMAINS = [
  'shein.com', 'temu.com', 'aliexpress.com', 'zara.com', 'hm.com', 'primark.com', 'boohoo.com', 'boohooman.com',
  'prettylittlething.com', 'fashionnova.com', 'forever21.com', 'missguided.com', 'nastygal.com', 'romwe.com',
  'zaful.com', 'halara.com', 'cupshe.com', 'bershka.com', 'pullandbear.com', 'stradivarius.com', 'mango.com',
  'newlook.com', 'shopcider.com', 'wish.com', 'sinsay.com', 'kiabi.com', 'topshop.com', 'emmiol.com', 'na-kd.com'
];

// Designer labels, matched as whole words in the title or the seller's name (accents ignored).
// Not exhaustive: the likely designer from the photo and INDEPENDENT_DESIGNERS come first anyway.
const DESIGNERS = [
  'acne studios', 'alaia', 'alexander mcqueen', 'mcqueen', 'alexander wang', 'ann demeulemeester', 'a.p.c.', 'balenciaga',
  'balmain', 'blumarine', 'bode', 'bottega veneta', 'brunello cucinelli', 'burberry', 'celine', 'chanel', 'chloe',
  'comme des garcons', 'cdg', 'coperni', 'courreges', 'craig green', 'dior', 'dolce & gabbana', 'dolce gabbana',
  'dries van noten', 'dsquared2', 'emilio pucci', 'pucci', 'etro', 'fendi', 'ganni', 'givenchy', 'gucci', 'helmut lang',
  'hermes', 'hysteric glamour', 'isabel marant', 'issey miyake', 'pleats please', 'jacquemus', 'jean paul gaultier', 'gaultier',
  'jil sander', 'junya watanabe', 'jw anderson', 'kapital', 'kenzo', 'khaite', 'lanvin', 'lemaire', 'loewe', 'loro piana',
  'louis vuitton', 'maison margiela', 'margiela', 'marine serre', 'marni', 'max mara', 'sportmax', 'missoni', 'miu miu',
  'molly goddard', 'moschino', 'mugler', 'thierry mugler', 'mulberry', 'nina ricci', 'number nine', 'off-white',
  'ottolinger', 'our legacy', 'paco rabanne', 'rabanne', 'patou', 'plein sud', 'prada', 'raf simons', 'rick owens',
  'roberto cavalli', 'cavalli', 'sacai', 'saint laurent', 'yves saint laurent', 'ysl', 'salvatore ferragamo', 'ferragamo',
  'schiaparelli', 'simone rocha', 'sonia rykiel', 'stella mccartney', 'stone island', 'the row', 'thom browne', 'tom ford',
  'undercover', 'valentino', 'versace', 'vetements', 'vivienne westwood', 'wales bonner', 'yohji yamamoto', 'yamamoto',
  'y-3', 'zimmermann'
];

// Resale and archive shops, and words that mark a listing as second-hand, for sources that don't say.
const RESALE = /\b(vestiaire|the ?real ?real|vinted|depop|grailed|rebag|fashionphile|poshmark|thredup|hardly ever worn it|reluxe|collector square|designer exchange|vintage|archive|pre[- ]?owned|pre[- ]?loved|second[- ]?hand|resale|consign)/i;

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Accents ignored: "Comme des Garçons" matches "comme des garcons".
const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '');
// Whole-word match, so "zara" doesn't match "Zarafa" but does match "ZARA Woman".
const words = names => new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(escape).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu');
const host = u => { try { return new URL(u).hostname.replace(/^www\d?\./, '').toLowerCase(); } catch { return ''; } };
const onDomain = (h, list) => list.some(d => h === d || h.endsWith('.' + d));

export function createCurator({ blocked = [], independent = [], fastFashion = 'last' } = {}) {
  const designerWords = words(DESIGNERS);
  const extra = blocked.map(s => s.toLowerCase()).filter(Boolean);
  const anywhere = words([...FAST_FASHION, ...extra.filter(s => !s.includes('.'))]);
  const domains = [...FAST_FASHION_DOMAINS, ...extra.filter(s => s.includes('.'))];
  const indieNames = independent.filter(s => s && !s.includes('.'));
  const indie = indieNames.length ? words(indieNames) : null;
  const indieDomains = independent.filter(s => s.includes('.')).map(s => s.toLowerCase().replace(/^www\./, ''));

  const domainOf = d => d.domain || host(d.url);
  function isFastFashion(d) {
    const h = domainOf(d);
    return anywhere.test(d.title || '') || anywhere.test(d.source || '') || FAST_FASHION_SELLERS.test(d.source || '') || (h && onDomain(h, domains));
  }
  function isIndependent(d) {
    const h = domainOf(d);
    return (indie && (indie.test(d.source || '') || indie.test(d.title || ''))) || (h && onDomain(h, indieDomains));
  }
  function groupOf(d) {
    if (isIndependent(d)) return 'independent';
    const preloved = d.preloved ?? (RESALE.test(`${d.source} ${d.title} ${d.condition}`) ? true : null);
    if (preloved) return 'original';
    if (preloved === false || d.off > 0) return 'new';
    return 'more';
  }

  function isDesigner(d) {
    return designerWords.test(plain(d.title)) || designerWords.test(plain(d.source));
  }

  /**
   * Tags each listing with its group and puts them in PPOEESQUE's order: designers first, fast fashion
   * last (or left out with fastFashion: 'hide'). designer is the one the photo reader recognised, if any.
   */
  function curate(deals, { designer = '' } = {}) {
    const likely = plain(designer).trim().length >= 3 ? words([plain(designer).trim().toLowerCase()]) : null;
    const groups = { independent: [], original: [], new: [], more: [] };
    let blockedCount = 0, highStreet = 0;
    for (const d of deals) {
      const ff = isFastFashion(d);
      if (ff && fastFashion === 'hide') { blockedCount++; continue; }
      const g = groupOf(d);
      if (!g) continue;
      const { domain, ...rest } = d;
      // 0: the recognised designer, 1: another designer label, 2: everything else, 3: fast fashion.
      const tier = ff ? 3 : likely && (likely.test(plain(d.title)) || likely.test(plain(d.source))) ? 0 : isDesigner(d) ? 1 : 2;
      if (ff) highStreet++;
      groups[g].push({ ...rest, group: g, ...(ff ? { highStreet: true } : {}), _tier: tier });
    }
    // Stable sort: by tier, then (new pieces) on sale before full price; otherwise the order stays as matched.
    const order = (list, sale) => list
      .map((d, i) => ({ d, i }))
      .sort((a, b) => a.d._tier - b.d._tier || (sale ? (b.d.off > 0) - (a.d.off > 0) : 0) || a.i - b.i)
      .map(({ d: { _tier, ...d } }) => d);
    return {
      deals: [...order(groups.independent), ...order(groups.original), ...order(groups.new, true), ...order(groups.more)],
      blocked: blockedCount,
      highStreet
    };
  }

  return { curate, isFastFashion, isIndependent, isDesigner };
}

export const GROUPS = ['independent', 'original', 'new', 'more'];

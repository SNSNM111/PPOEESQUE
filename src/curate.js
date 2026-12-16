// PPOEESQUE's point of view on outside results: "Find the look. Not the copy."
//  - Fast-fashion brands are left out completely, new or second-hand.
//  - What's left is tagged with its group: pre-loved and archive pieces ("original"), independent designers,
//    new pieces (those on sale first), and listings whose condition is unknown ("more").
//    The finder shows pre-owned and new as separate sections (see SECTIONS in app.js).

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

// Resale and archive shops, and words that mark a listing as second-hand, for sources that don't say.
const RESALE = /\b(vestiaire|the ?real ?real|vinted|depop|grailed|rebag|fashionphile|poshmark|thredup|hardly ever worn it|reluxe|collector square|designer exchange|vintage|archive|pre[- ]?owned|pre[- ]?loved|second[- ]?hand|resale|consign)/i;

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whole-word match, so "zara" doesn't match "Zarafa" but does match "ZARA Woman".
const words = names => new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(escape).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu');
const host = u => { try { return new URL(u).hostname.replace(/^www\d?\./, '').toLowerCase(); } catch { return ''; } };
const onDomain = (h, list) => list.some(d => h === d || h.endsWith('.' + d));

export function createCurator({ blocked = [], independent = [] } = {}) {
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

  /** Drops fast fashion, tags each listing with its group and puts the groups in order. */
  function curate(deals) {
    const groups = { independent: [], original: [], new: [], more: [] };
    let blockedCount = 0;
    for (const d of deals) {
      if (isFastFashion(d)) { blockedCount++; continue; }
      const g = groupOf(d);
      if (!g) continue;
      const { domain, ...rest } = d;
      groups[g].push({ ...rest, group: g });
    }
    // New pieces on sale come before those at full price; otherwise the order stays as matched.
    groups.new = [...groups.new.filter(d => d.off > 0), ...groups.new.filter(d => !(d.off > 0))];
    return { deals: [...groups.independent, ...groups.original, ...groups.new, ...groups.more], blocked: blockedCount };
  }

  return { curate, isFastFashion, isIndependent };
}

export const GROUPS = ['independent', 'original', 'new', 'more'];

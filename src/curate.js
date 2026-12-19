// PPOEESQUE's point of view on outside results: designers first.
//  - Every listing is tagged with its group: pre-loved and archive pieces ("original"), independent
//    designers, new pieces, and listings whose condition is unknown ("more"). The finder shows pre-owned
//    and new as separate sections (see SECTIONS in app.js).
//  - Within each group: the designer the photo reader recognised first, then other designer labels
//    and luxury shops (SSENSE, Net-a-Porter, designers' own boutiques...), then everything else, and fast-fashion brands last, tagged highStreet. New pieces on sale come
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
  'y-3', 'zimmermann',
  // More designer and luxury labels, so Google Shopping's brand filter can find them (see gshopping.js).
  'adam lippes', 'alberta ferretti', 'ami paris', 'amiri', 'bally', 'by far', 'carolina herrera', 'christopher kane',
  'common projects', 'cult gaia', 'diane von furstenberg', 'dodo bar or', 'emilia wickstead', 'erdem', 'ermanno scervino',
  'fear of god', 'gabriela hearst', 'giambattista valli', 'golden goose', 'hodakova', 'jimmy choo', 'jonathan simkhai',
  'la doublej', 'magda butrym', 'manolo blahnik', 'marc jacobs', 'maison kitsune', 'nanushka', 'oscar de la renta',
  'philosophy di lorenzo serafini', 'proenza schouler', 'richard quinn', 'roksanda', 'self-portrait', 'simkhai', 'staud',
  'the attico', 'toteme', 'ulla johnson', 'victoria beckham', 'wardrobe.nyc'
];

// Luxury shops by web address: multi-brand stores and designers' own boutiques. For sources that
// don't give the condition (Google Lens), their listings count as new, and they rank with designer
// labels, so they come first in New. Not exhaustive.
const LUXURY_SHOPS = [
  // Multi-brand stores and department stores
  'net-a-porter.com', 'mrporter.com', 'theoutnet.com', 'ssense.com', 'farfetch.com', 'mytheresa.com', '24s.com',
  'luisaviaroma.com', 'brownsfashion.com', 'selfridges.com', 'harrods.com', 'harveynichols.com', 'libertylondon.com',
  'bergdorfgoodman.com', 'saksfifthavenue.com', 'neimanmarcus.com', 'modaoperandi.com', 'fwrd.com', 'italist.com',
  'antonioli.eu', 'slamjam.com', 'doverstreetmarket.com', 'endclothing.com', 'lanecrawford.com', 'galerieslafayette.com',
  'lebonmarche.com', 'kadewe.de', 'breuninger.com', 'debijenkorf.nl', 'ounass.com', 'thewebster.us', 'hbx.com',
  'tessabit.com', 'giglio.com', 'leclaireur.com', 'smets.lu',
  // Designers' own boutiques
  'dior.com', 'gucci.com', 'prada.com', 'miumiu.com', 'loewe.com', 'bottegaveneta.com', 'ysl.com', 'balenciaga.com',
  'celine.com', 'louisvuitton.com', 'hermes.com', 'chanel.com', 'valentino.com', 'fendi.com', 'givenchy.com',
  'burberry.com', 'jilsander.com', 'marni.com', 'viviennewestwood.com', 'acnestudios.com', 'jacquemus.com',
  'toteme-studio.com', 'maisonmargiela.com', 'rickowens.eu', 'maison-alaia.com', 'khaite.com', 'therow.com',
  'zimmermann.com', 'driesvannoten.com', 'simonerocha.com', 'mollygoddard.com', 'lemaire.fr', 'stoneisland.com',
  'thombrowne.com', 'alexandermcqueen.com', 'versace.com', 'dolcegabbana.com', 'maxmara.com', 'isabelmarant.com',
  'ganni.com', 'chloe.com', 'lanvin.com', 'schiaparelli.com', 'loropiana.com', 'brunellocucinelli.com', 'mulberry.com',
  'isseymiyake.com', 'jwanderson.com', 'anndemeulemeester.com', 'helmutlang.com', 'alexanderwang.com',
  'stellamccartney.com', 'tomford.com', 'y-3.com', 'marineserre.com', 'vetements.com', 'off---white.com',
  'robertocavalli.com', 'moschino.com', 'pucci.com', 'ferragamo.com', 'balmain.com', 'kenzo.com', 'etro.com',
  'missoni.com', 'courreges.com', 'rabanne.com', 'mugler.com', 'patou.com', 'coperniparis.com', 'walesbonner.net',
  'bode.com', 'craig-green.com', 'ourlegacy.com', 'sacai.jp', 'ottolinger.com', 'blumarine.com', 'nanushka.com',
  'proenzaschouler.com', 'theattico.com', 'magdabutrym.com'
];
// The same stores by name, for sources that link through Google (Google Shopping gives the shop's
// name, not its address). Designers' own boutiques are found by name as designer labels.
const LUXURY_SHOP_NAMES = [
  'net-a-porter', 'net a porter', 'mr porter', 'mrporter', 'the outnet', 'ssense', 'farfetch', 'mytheresa', '24s',
  'luisaviaroma', 'browns fashion', 'selfridges', 'harrods', 'harvey nichols', 'liberty london', 'bergdorf goodman',
  'saks fifth avenue', 'neiman marcus', 'moda operandi', 'fwrd', 'italist', 'antonioli', 'slam jam', 'dover street market',
  'end clothing', 'end.', 'lane crawford', 'galeries lafayette', 'le bon marche', 'kadewe', 'breuninger', 'de bijenkorf',
  'ounass', 'the webster', 'hbx', 'tessabit', 'giglio', 'leclaireur', 'smets'
];
// Resale and archive shops by web address, for sources that don't say.
const RESALE_SHOPS = [
  'vestiairecollective.com', 'therealreal.com', '1stdibs.com', 'rebag.com', 'fashionphile.com', 'hardlyeverwornit.com',
  'grailed.com', 'depop.com', 'collectorsquare.com', 'designer-vintage.com', 'thredup.com', 'poshmark.com'
];

// Resale and archive shops, and words that mark a listing as second-hand, for sources that don't say.
const RESALE = /\b(1st ?dibs|vestiaire|the ?real ?real|vinted|depop|grailed|rebag|fashionphile|poshmark|thredup|hardly ever worn it|reluxe|collector square|designer exchange|vintage|archive|pre[- ]?owned|pre[- ]?loved|second[- ]?hand|resale|consign)/i;

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Accents ignored: "Comme des Garçons" matches "comme des garcons".
const plain = s => String(s || '').normalize('NFD').replace(/\p{M}/gu, '');
// Whole-word match, so "zara" doesn't match "Zarafa" but does match "ZARA Woman".
const words = names => new RegExp(`(^|[^\\p{L}\\p{N}])(${names.map(escape).join('|')})(?=$|[^\\p{L}\\p{N}])`, 'iu');
const host = u => { try { return new URL(u).hostname.replace(/^www\d?\./, '').toLowerCase(); } catch { return ''; } };
const onDomain = (h, list) => list.some(d => h === d || h.endsWith('.' + d));

// Whether a brand name is one of the designer labels above.
const DESIGNER_WORDS = words(DESIGNERS);
export const isDesignerName = text => DESIGNER_WORDS.test(plain(text));
// Whether a web address belongs to one of the luxury shops or designers' own boutiques above.
export const isLuxuryShopSite = site => !!site && onDomain(String(site).toLowerCase().replace(/^www\d?\./, ''), LUXURY_SHOPS);

export function createCurator({ blocked = [], independent = [], fastFashion = 'last' } = {}) {
  const designerWords = DESIGNER_WORDS;
  const luxuryNames = words(LUXURY_SHOP_NAMES);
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
  function isLuxuryShop(d) {
    const h = domainOf(d);
    return (!!h && onDomain(h, LUXURY_SHOPS)) || luxuryNames.test(plain(d.source));
  }
  function groupOf(d) {
    // independent: true marks a piece from a shop in PPOEESQUE's own pilot (shops.js).
    if (d.independent === true || isIndependent(d)) return 'independent';
    const h = domainOf(d);
    const preloved = d.preloved ?? (RESALE.test(`${d.source} ${d.title} ${d.condition}`) || (h && onDomain(h, RESALE_SHOPS)) ? true
      : isLuxuryShop(d) ? false : null);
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
   * prefer(listing): how well a listing suits the shopper's taste (taste.js), higher first. It only
   * reorders listings that are in the same group and of the same kind: designers still come first.
   */
  function curate(deals, { designer = '', prefer = null } = {}) {
    const likely = plain(designer).trim().length >= 3 ? words([plain(designer).trim().toLowerCase()]) : null;
    const groups = { independent: [], original: [], new: [], more: [] };
    let blockedCount = 0, highStreet = 0;
    for (const d of deals) {
      const ff = isFastFashion(d);
      if (ff && fastFashion === 'hide') { blockedCount++; continue; }
      const g = groupOf(d);
      if (!g) continue;
      const { domain, ...rest } = d;
      // 0: the recognised designer, 1: another designer label or a luxury shop, 2: everything else, 3: fast fashion.
      const tier = ff ? 3 : likely && (likely.test(plain(d.title)) || likely.test(plain(d.source))) ? 0 : isDesigner(d) || isLuxuryShop(d) ? 1 : 2;
      if (ff) highStreet++;
      // Sources that don't name the condition get the one their group stands for.
      const named = String(rest.condition || '').trim();
      const condition = named ? named[0].toUpperCase() + named.slice(1) : g === 'original' ? 'Pre-owned' : g === 'new' ? 'New' : '';
      groups[g].push({ ...rest, condition, group: g, ...(ff ? { highStreet: true } : {}), _tier: tier, _like: prefer ? Number(prefer(d)) || 0 : 0 });
    }
    // Stable sort: by tier, then the shopper's taste, then (new pieces) on sale before full price;
    // otherwise the order stays as matched.
    const order = (list, sale) => list
      .map((d, i) => ({ d, i }))
      .sort((a, b) => a.d._tier - b.d._tier || b.d._like - a.d._like || (sale ? (b.d.off > 0) - (a.d.off > 0) : 0) || a.i - b.i)
      .map(({ d: { _tier, _like, ...d } }) => d);
    return {
      deals: [...order(groups.independent), ...order(groups.original), ...order(groups.new, true), ...order(groups.more)],
      blocked: blockedCount,
      highStreet
    };
  }

  return { curate, isFastFashion, isIndependent, isDesigner, isLuxuryShop };
}

export const GROUPS = ['independent', 'original', 'new', 'more'];

/** Whether a shop name or title marks a listing as second-hand (resale shops, "pre-owned", "vintage"). */
export const looksResale = text => RESALE.test(String(text || ''));

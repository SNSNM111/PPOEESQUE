// Trending now: the trends on ppoeesque.com's catalog page, and the searches that fill each one.
//
// The trends are PPOEESQUE's own reading of what the fashion press reported from the
// spring/summer 2027 shows (September and October 2026). `sources` names the publications each
// one was reported by; the words are ours, not theirs. Review the list each season.
//
// Each search asks Shopify's catalogue for one designer and one kind of piece, new or pre-owned
// ('secondhand'). A listing is shown only when its title names that designer and matches the
// trend's `must` words (see edit.js), so a search that returns something else shows nothing.

export const SEASON = 'Spring/Summer 2027';

// Shops left out of this page: their listings open with a picture that isn't a photo of the
// piece (a magazine page, a collage). Web addresses without www.
export const SKIP_SITES = ['myrunwayarchive.com'];

// A piece of clothing, a bag or a pair of shoes: asked of colour trends, whose words alone
// ("gold", "green") also match perfume, jewellery and sunglasses.
const WEAR = /\b(dress|gown|top|blouse|shirt|skirt|jacket|blazer|coat|trench|trousers|pants|jeans|shorts|knit|jumper|sweater|cardigan|bag|tote|clutch|pumps?|heels?|sandals?|mules?|bodysuit|jumpsuit|suit|vest|waistcoat|cape|bustier|corset|camisole|tunic|kaftan|pleats)\b/i;

export const TRENDS = [
  {
    key: 'skirts',
    title: 'The season of the skirt',
    text: 'Prada built a whole show around skirts, and editors called it the piece of the season: knee-length, pleated, slip and full midi.',
    sources: ['W Magazine', 'Who What Wear', 'Vogue Adria'],
    must: /\bskirts?\b/i,
    not: /\b(skort|set|suit|dress)\b/i,
    floor: { new: 120, secondhand: 60 },
    searches: [
      { by: 'Prada', q: 'skirt', c: 'secondhand' },
      { by: 'Dries Van Noten', q: 'skirt', c: 'new' },
      { by: 'Miu Miu', q: 'skirt', c: 'secondhand' },
      { by: 'Simone Rocha', q: 'skirt', c: 'new' },
      { by: 'Comme des Garçons', q: 'skirt', c: 'secondhand' },
      { by: 'Marni', q: 'skirt', c: 'new' },
      { by: 'Jil Sander', q: 'skirt', c: 'new' },
      { by: 'Issey Miyake', q: 'pleated skirt', c: 'secondhand' }
    ]
  },
  {
    key: 'plaid',
    title: 'Plaid and clashing prints',
    text: 'Every kind of plaid walked the runways, often worn with florals and stripes in the same look.',
    sources: ['W Magazine', 'CBC Life', 'ELLE Singapore'],
    must: /\b(plaid|tartan|check|checked|checkered|chequered|gingham|houndstooth|madras|prince of wales)\b/i,
    not: /\b(scarf|scarves|tie|socks?|cap|hat|umbrella|wallet|keyring|bag|pouch|purse|clutch|tote|sneakers?|trainers?|shoes?|boots?|lining|lined)\b/i,
    floor: { new: 120, secondhand: 60 },
    searches: [
      { by: 'Vivienne Westwood', q: 'tartan', c: 'secondhand' },
      { by: 'Burberry', q: 'check', c: 'secondhand' },
      { by: 'Comme des Garçons', q: 'plaid', c: 'secondhand' },
      { by: 'Dries Van Noten', q: 'check', c: 'new' },
      { by: 'Marni', q: 'check', c: 'new' },
      { by: 'Vivienne Westwood', q: 'tartan', c: 'new' },
      { by: 'Acne Studios', q: 'check', c: 'new' },
      { by: 'Junya Watanabe', q: 'plaid', c: 'secondhand' }
    ]
  },
  {
    key: 'sheer',
    title: 'Sheer layers',
    text: 'Transparent fabrics moved into daytime: organza, tulle and mesh, worn over and under solid pieces.',
    sources: ['Who What Wear', 'Vogue Adria', 'FACES Magazin'],
    must: /\b(sheer|mesh|tulle|organza|chiffon|lace|transparent|see[- ]through)\b/i,
    not: /\b(lace[- ]?up|lace[- ]trim(med)?|sneakers?|trainers?|low[- ]top|high[- ]top|runner|boots?|shoes?|pumps?|cap|bag|tights|socks?|bra)\b/i,
    floor: { new: 120, secondhand: 60 },
    searches: [
      { by: 'Jean Paul Gaultier', q: 'mesh top', c: 'secondhand', also: ['gaultier'] },
      { by: 'Simone Rocha', q: 'tulle', c: 'new' },
      { by: 'Dries Van Noten', q: 'sheer', c: 'new' },
      { by: 'Prada', q: 'sheer', c: 'secondhand' },
      { by: 'Comme des Garçons', q: 'tulle', c: 'secondhand' },
      { by: 'Ann Demeulemeester', q: 'sheer', c: 'new' },
      { by: 'Dolce & Gabbana', q: 'lace', c: 'secondhand', also: ['dolce gabbana', 'dolce and gabbana'] },
      { by: 'Rick Owens', q: 'sheer', c: 'new' }
    ]
  },
  {
    key: 'bra-tops',
    title: 'The bra top',
    text: 'Bras, bustiers and corsets were shown as tops in their own right, from bikini bralettes to sportier takes.',
    sources: ['ELLE Singapore', 'Who What Wear', 'Coveteur'],
    must: /\b(bra|bralette|bustier|corset|bandeau|bra[- ]top)\b/i,
    not: /\b(dress|gown|belt|swim|bikini set|brief|thong|set)\b/i,
    floor: { new: 100, secondhand: 60 },
    searches: [
      { by: 'Vivienne Westwood', q: 'corset', c: 'secondhand' },
      { by: 'Dolce & Gabbana', q: 'bustier', c: 'secondhand', also: ['dolce gabbana', 'dolce and gabbana'] },
      { by: 'Jean Paul Gaultier', q: 'corset top', c: 'secondhand', also: ['gaultier'] },
      { by: 'Miu Miu', q: 'bra top', c: 'secondhand' },
      { by: 'Prada', q: 'bralette', c: 'secondhand' },
      { by: 'Vivienne Westwood', q: 'corset', c: 'new' },
      { by: 'Dion Lee', q: 'corset', c: 'new' },
      { by: 'Versace', q: 'bustier', c: 'secondhand' }
    ]
  },
  {
    key: 'shirts',
    title: 'The statement shirt',
    text: 'Crisp, oversized and striped shirts took centre stage, with novelty collars and exaggerated cuffs.',
    sources: ['CBC Life', 'ELLE India'],
    must: /\b(shirt|blouse)\b/i,
    not: /\b(t[- ]?shirt|tee|sweatshirt|polo|shirt dress|shirtdress|overshirt)\b/i,
    floor: { new: 120, secondhand: 60 },
    searches: [
      { by: 'Comme des Garçons', q: 'button up shirt', c: 'secondhand', also: ['cdg'] },
      { by: 'Dries Van Noten', q: 'cotton shirt', c: 'new' },
      { by: 'Jil Sander', q: 'poplin shirt', c: 'new' },
      { by: 'Marni', q: 'poplin shirt', c: 'new' },
      { by: 'Prada', q: 'poplin shirt', c: 'secondhand' },
      { by: 'Maison Margiela', q: 'button shirt', c: 'new', also: ['margiela'] },
      { by: 'Yohji Yamamoto', q: 'button up shirt', c: 'secondhand' },
      { by: 'Acne Studios', q: 'striped shirt', c: 'new' }
    ]
  },
  {
    key: 'gold',
    title: 'Gold and metallics',
    text: 'Gold was a standout shade on the runways, with metallic jackets and dresses at Saint Laurent, Chanel and Valentino.',
    sources: ['Who What Wear', 'Heuritech'],
    must: /\b(gold|golden|metallic|lam[eé]|lurex|sequins?|sequinn?ed|foil|silver|chainmail|chain mail)\b/i,
    kind: WEAR,
    not: /\b(necklace|ring|earrings?|bracelet|brooch|pendant|watch|cufflinks?|belt|sunglasses|gold[- ]tone|gold hardware|hardware|buttons?|logo|chain strap|wallet|card ?holder|keyring|charm|sneakers?|trainers?)\b/i,
    floor: { new: 150, secondhand: 80 },
    searches: [
      { by: 'Paco Rabanne', q: 'metallic', c: 'secondhand', also: ['rabanne'] },
      { by: 'Saint Laurent', q: 'gold lamé', c: 'secondhand', also: ['yves saint laurent', 'ysl'] },
      { by: 'Dries Van Noten', q: 'metallic', c: 'new' },
      { by: 'Prada', q: 'sequin', c: 'secondhand' },
      { by: 'Dolce & Gabbana', q: 'gold', c: 'secondhand', also: ['dolce gabbana', 'dolce and gabbana'] },
      { by: 'Isabel Marant', q: 'metallic', c: 'new' },
      { by: 'Miu Miu', q: 'sequin', c: 'secondhand' },
      { by: 'Rabanne', q: 'chainmail', c: 'new', also: ['paco rabanne'] }
    ]
  },
  {
    key: 'turquoise',
    title: 'Turquoise and spring greens',
    text: 'Something turquoise is on the list of pieces to buy for 2027, next to the grounded greens of the spring collections.',
    sources: ['Who What Wear'],
    must: /\b(turquoise|aqua|teal|green|mint|emerald|jade|sage|pistachio|lime)\b/i,
    kind: WEAR,
    not: /\b(dark|olive|army|khaki|forest|military|bottle|hunter|camo|sneakers?|trainers?|cap|socks?|wallet|card ?holder|keyring|sunglasses|necklace|ring|earrings?|bracelet|scarf|t[- ]?shirt|tee|logo)\b/i,
    floor: { new: 150, secondhand: 80 },
    searches: [
      { by: 'Bottega Veneta', q: 'green', c: 'secondhand' },
      { by: 'Issey Miyake', q: 'turquoise pleats', c: 'secondhand', also: ['pleats please'] },
      { by: 'Dries Van Noten', q: 'green dress', c: 'new' },
      { by: 'Prada', q: 'turquoise', c: 'secondhand' },
      { by: 'Jil Sander', q: 'mint green', c: 'new' },
      { by: 'Marni', q: 'turquoise', c: 'new' },
      { by: 'Loewe', q: 'green', c: 'secondhand' },
      { by: 'Emilio Pucci', q: 'turquoise', c: 'secondhand', also: ['pucci'] }
    ]
  },
  {
    key: 'jackets',
    title: 'The fitted jacket',
    text: 'Tailoring is cut close to the body again, and the dinner jacket is back in black and cream with satin lapels.',
    sources: ['Who What Wear'],
    must: /\b(blazer|jacket|tuxedo|smoking)\b/i,
    not: /\b(bomber|puffer|down|denim|jean|track|rain|windbreaker|biker|moto|leather|shearling|fleece|parka|anorak|varsity|coach|quilted|hooded|skirt suit|set)\b/i,
    floor: { new: 200, secondhand: 90 },
    searches: [
      { by: 'Saint Laurent', q: 'tuxedo jacket', c: 'secondhand', also: ['yves saint laurent', 'ysl'] },
      { by: 'Helmut Lang', q: 'blazer', c: 'secondhand' },
      { by: 'Jil Sander', q: 'blazer', c: 'new' },
      { by: 'Mugler', q: 'jacket', c: 'secondhand', also: ['thierry mugler'] },
      { by: 'Alexander McQueen', q: 'blazer', c: 'secondhand', also: ['mcqueen'] },
      { by: 'Dries Van Noten', q: 'blazer', c: 'new' },
      { by: 'Vivienne Westwood', q: 'jacket', c: 'secondhand' },
      { by: 'Maison Margiela', q: 'blazer', c: 'new', also: ['margiela'] }
    ]
  },
  {
    key: 'bags',
    title: 'Market bags and big totes',
    text: 'Bags got bigger and more useful: slouchy woven market bags and oversized totes made for the commute.',
    sources: ['CBC Life', 'The Impression', 'Who What Wear'],
    must: /\b(tote|basket|market|shopper|shopping bag|cabas|woven|intrecciato|raffia)\b/i,
    not: /\b(wallet|card ?holder|pouch|keyring|charm|dust ?bag|strap|mini|micro|nano|belt)\b/i,
    floor: { new: 180, secondhand: 120 },
    searches: [
      { by: 'Bottega Veneta', q: 'intrecciato tote', c: 'secondhand' },
      { by: 'Marni', q: 'market bag', c: 'new' },
      { by: 'Loewe', q: 'basket bag', c: 'secondhand' },
      { by: 'Prada', q: 'raffia tote', c: 'secondhand' },
      { by: 'Maison Margiela', q: 'tote', c: 'new', also: ['margiela'] },
      { by: 'Dries Van Noten', q: 'tote', c: 'new' },
      { by: 'Jil Sander', q: 'tote', c: 'new' },
      { by: 'Comme des Garçons', q: 'tote', c: 'new', also: ['cdg'] }
    ]
  },
  {
    key: 'pumps',
    title: 'Statement pumps',
    text: 'Pumps are on the list of 2027 buys, and sky-high heels ran through the Milan shows.',
    sources: ['Who What Wear', 'Coveteur'],
    must: /\b(pumps?|heels?|slingbacks?|mules?|stilettos?)\b/i,
    not: /\b(sneakers?|trainers?|boots?|loafers?|flats?|sandals? flat|insoles?|heel ?tips?|socks?)\b/i,
    floor: { new: 200, secondhand: 90 },
    searches: [
      { by: 'Prada', q: 'pumps', c: 'secondhand' },
      { by: 'Miu Miu', q: 'pumps', c: 'secondhand' },
      { by: 'Manolo Blahnik', q: 'pumps', c: 'secondhand' },
      { by: 'Maison Margiela', q: 'tabi pumps', c: 'new', also: ['margiela'] },
      { by: 'Saint Laurent', q: 'pumps', c: 'secondhand', also: ['yves saint laurent', 'ysl'] },
      { by: 'Dries Van Noten', q: 'heels', c: 'new' },
      { by: 'Loewe', q: 'pumps', c: 'secondhand' },
      { by: 'Jil Sander', q: 'pumps', c: 'new' }
    ]
  }
];

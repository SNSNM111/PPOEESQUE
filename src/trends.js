// Trending now: the trends on ppoeesque.com's catalog page, and the searches that fill each one.
//
// The trends are PPOEESQUE's own reading of what the fashion press reported from the
// spring/summer 2027 shows (September and October 2026). `sources` names the publications each
// one was reported by; the words are ours, not theirs. Review the list each season.
//
// Each search asks Shopify's catalogue for one designer and one kind of piece, new or pre-owned
// ('secondhand'). A listing is shown only when its title names that designer and matches the
// trend's `must` words (see edit.js), so a search that returns something else shows nothing.
//
// `cats` puts a trend in the site's categories (CATEGORIES below); a trend can be in two, like men's
// sandals in Men and in Shoes. `who` keeps the two apart: a trend for 'men' shows only listings that
// say they are men's, and one for 'women' leaves those out. The men's trends come from the press
// reports on the spring/summer 2027 men's shows (June 2026); shoes, bags and accessories from the
// season's accessories reports.

export const SEASON = 'Spring/Summer 2027';

// The categories shoppers can pick, in this order. One without any trend isn't shown.
export const CATEGORIES = [
  { key: 'women', title: 'Women' },
  { key: 'men', title: 'Men' },
  { key: 'shoes', title: 'Shoes' },
  { key: 'bags', title: 'Bags' },
  { key: 'accessories', title: 'Accessories' }
];

// Shops left out of this page: their listings open with a picture that isn't a photo of the
// piece (a magazine page, a collage). Web addresses without www.
export const SKIP_SITES = ['myrunwayarchive.com'];

// A piece of clothing, a bag or a pair of shoes: asked of colour trends, whose words alone
// ("gold", "green") also match perfume, jewellery and sunglasses.
const WEAR = /\b(dress|gown|top|blouse|shirt|skirt|jacket|blazer|coat|trench|trousers|pants|jeans|shorts|knit|jumper|sweater|cardigan|bag|tote|clutch|pumps?|heels?|sandals?|mules?|bodysuit|jumpsuit|suit|vest|waistcoat|cape|bustier|corset|camisole|tunic|kaftan|pleats)\b/i;

export const TRENDS = [
  {
    key: 'skirts',
    cats: ['women'],
    who: 'women',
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
    key: 'men-polos',
    cats: ['men'],
    who: 'men',
    title: 'Men\'s polos in colour',
    text: 'The men\'s shows swapped restraint for colour: polo shirts in sorbet shades, and preppy classics with a playful edge.',
    sources: ['Outlook Luxe', 'FashionUnited'],
    must: /\bpolo\b/i,
    not: /\b(dress|sweatshirt|hoodie|bag|cap|shorts|women'?s?)\b/i,
    floor: { new: 150, secondhand: 70 },
    searches: [
      { by: 'Dries Van Noten', q: 'mens polo', c: 'new' },
      { by: 'Maison Margiela', q: 'mens polo', c: 'new', also: ['margiela'] },
      { by: 'Comme des Garçons', q: 'mens polo shirt', c: 'secondhand', also: ['cdg'] },
      { by: 'Jil Sander', q: 'mens polo', c: 'new' },
      { by: 'Gucci', q: 'mens polo shirt', c: 'secondhand' },
      { by: 'Burberry', q: 'mens polo shirt', c: 'secondhand' },
      { by: 'Prada', q: 'mens polo', c: 'new' },
      { by: 'Loewe', q: 'mens polo', c: 'new' }
    ]
  },
  {
    key: 'flats',
    cats: ['shoes', 'women'],
    who: 'women',
    title: 'Ballet flats',
    text: 'Ballet flats took centre stage in the season\'s footwear, part of a nostalgic, very feminine mood.',
    sources: ['Hypebae'],
    must: /\b(ballet|ballerinas?)\b/i,
    kind: /\b(flats?|ballerinas?|shoes?|slippers?|pumps?|mary[- ]janes?)\b/i,
    not: /\b(sneakers?|trainers?|boots?|heel(ed|s)?|wedges?|platforms?|socks?|insoles?|kids?)\b/i,
    floor: { new: 180, secondhand: 80 },
    searches: [
      { by: 'Miu Miu', q: 'ballet flats', c: 'secondhand' },
      { by: 'Chanel', q: 'ballet flats', c: 'secondhand' },
      { by: 'Maison Margiela', q: 'tabi ballerina', c: 'new', also: ['margiela'] },
      { by: 'Prada', q: 'ballet flats', c: 'secondhand' },
      { by: 'Simone Rocha', q: 'ballet flats', c: 'new' },
      { by: 'Alaïa', q: 'ballet flats', c: 'secondhand', also: ['alaia'] },
      { by: 'The Row', q: 'ballet flats', c: 'secondhand' },
      { by: 'Jil Sander', q: 'ballerina', c: 'new' }
    ]
  },
  {
    key: 'plaid',
    cats: ['women'],
    who: 'women',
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
    key: 'drawstring',
    cats: ['bags', 'women'],
    who: 'women',
    title: 'Drawstring and bucket bags',
    text: 'Drawstring bags made a strong comeback for spring: soft, slouchy and cinched at the top.',
    sources: ['Coveteur'],
    must: /\b(drawstring|bucket|flamenco|no[eé])\b/i,
    kind: /\b(bag|pouch|bucket|tote|flamenco|no[eé])\b/i,
    not: /\b(hat|wallet|card ?holder|keyring|charm|dust ?bag|strap|mini|micro|nano|backpack|shorts|trousers|pants|hoodie|jacket|dress)\b/i,
    floor: { new: 180, secondhand: 120 },
    searches: [
      { by: 'Loewe', q: 'flamenco bag', c: 'secondhand' },
      { by: 'Louis Vuitton', q: 'noe bucket bag', c: 'secondhand' },
      { by: 'Prada', q: 'drawstring bucket bag', c: 'secondhand' },
      { by: 'Saint Laurent', q: 'bucket bag', c: 'secondhand', also: ['yves saint laurent', 'ysl'] },
      { by: 'Jil Sander', q: 'drawstring bag', c: 'new' },
      { by: 'Marni', q: 'bucket bag', c: 'new' },
      { by: 'Chanel', q: 'drawstring bucket bag', c: 'secondhand' },
      { by: 'Bottega Veneta', q: 'bucket bag', c: 'secondhand' }
    ]
  },
  {
    key: 'sheer',
    cats: ['women'],
    who: 'women',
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
    key: 'men-tailoring',
    cats: ['men'],
    who: 'men',
    title: 'Lighter tailoring for men',
    text: 'Men\'s tailoring felt lighter this season: slimmer cuts in Milan, lightweight fabrics and fluid shapes in Paris.',
    sources: ['Outlook Luxe', 'Maze35', 'FashionUnited'],
    must: /\b(blazer|suit|jacket)\b/i,
    not: /\b(bomber|puffer|down|denim|jean|track|rain|windbreaker|biker|moto|leather|shearling|fleece|parka|anorak|varsity|coach|quilted|hooded|swim|women'?s?)\b/i,
    floor: { new: 250, secondhand: 100 },
    searches: [
      { by: 'Giorgio Armani', q: 'mens blazer', c: 'secondhand', also: ['armani'] },
      { by: 'Dries Van Noten', q: 'mens blazer', c: 'new' },
      { by: 'Comme des Garçons', q: 'homme plus jacket', c: 'secondhand', also: ['cdg'] },
      { by: 'Yohji Yamamoto', q: 'pour homme jacket', c: 'secondhand' },
      { by: 'Jil Sander', q: 'mens blazer', c: 'new' },
      { by: 'Prada', q: 'mens blazer', c: 'secondhand' },
      { by: 'Dior', q: 'homme blazer', c: 'secondhand', also: ['dior homme', 'christian dior'] }
    ]
  },
  {
    key: 'scarves',
    cats: ['accessories'],
    title: 'The scarf',
    text: 'Scarves were a major theme of the season\'s accessories, from long, trailing styles at Saint Laurent to scarves worn as belts.',
    sources: ['W Magazine', 'Coveteur'],
    must: /\b(scarf|scarves|carr[eé]|foulard|stole|shawl|bandana)\b/i,
    not: /\b(dress|top|shirt|blouse|skirt|trousers|pants|bag|ring|holder|jacket|coat)\b/i,
    floor: { new: 120, secondhand: 80 },
    searches: [
      { by: 'Hermès', q: 'silk scarf', c: 'secondhand', also: ['hermes'] },
      { by: 'Dries Van Noten', q: 'scarf', c: 'new' },
      { by: 'Dior', q: 'silk scarf', c: 'secondhand', also: ['christian dior'] },
      { by: 'Saint Laurent', q: 'scarf', c: 'secondhand', also: ['yves saint laurent', 'ysl'] },
      { by: 'Emilio Pucci', q: 'silk scarf', c: 'secondhand', also: ['pucci'] },
      { by: 'Chanel', q: 'silk scarf', c: 'secondhand' },
      { by: 'Marni', q: 'scarf', c: 'new' }
    ]
  },
  {
    key: 'bra-tops',
    cats: ['women'],
    who: 'women',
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
    key: 'derbies',
    cats: ['shoes'],
    title: 'Derbies, Oxfords and brogues',
    text: 'Lace-up derbies, Oxfords and brogues are among the shoe shapes editors picked out from the spring runways.',
    sources: ['Who What Wear'],
    must: /\b(derby|derbies|brogues?|oxfords|oxford shoes?)\b/i,
    not: /\b(shirt|sneakers?|trainers?|boots?|bag|hat|heel(ed|s)?|kids?)\b/i,
    floor: { new: 250, secondhand: 100 },
    searches: [
      { by: 'Prada', q: 'derby shoes', c: 'secondhand' },
      { by: "Church's", q: 'brogues', c: 'secondhand', also: ['churchs', 'church'] },
      { by: 'Dries Van Noten', q: 'derby', c: 'new' },
      { by: 'Comme des Garçons', q: 'derby shoes', c: 'secondhand', also: ['cdg'] },
      { by: 'Maison Margiela', q: 'derby', c: 'new', also: ['margiela'] },
      { by: 'Miu Miu', q: 'brogues', c: 'secondhand' }
    ]
  },
  {
    key: 'shirts',
    cats: ['women'],
    who: 'women',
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
    key: 'men-sandals',
    cats: ['men', 'shoes'],
    who: 'men',
    title: 'Men\'s open-toe sandals',
    text: 'Open-toe sandals were the shoe of the men\'s shows, seen at Lemaire, Junya Watanabe, Prada and Dries Van Noten.',
    sources: ['Out', 'Hypebae'],
    must: /\b(sandals?|slides?)\b/i,
    not: /\b(heel(ed|s)?|wedges?|platforms?|women'?s?|kids?|socks?|crocs|rubber|pool|flip[- ]?flops?)\b/i,
    floor: { new: 180, secondhand: 80 },
    searches: [
      { by: 'Prada', q: 'mens sandals', c: 'new' },
      { by: 'Dries Van Noten', q: 'mens sandals', c: 'new' },
      { by: 'Hermès', q: 'izmir sandals men', c: 'secondhand', also: ['hermes'] },
      { by: 'Loewe', q: 'mens sandals', c: 'new' },
      { by: 'Dior', q: 'mens sandals', c: 'secondhand', also: ['christian dior', 'dior homme'] },
      { by: 'Bottega Veneta', q: 'mens sandals', c: 'new' },
      { by: 'Fendi', q: 'mens sandals', c: 'secondhand' },
      { by: 'Jil Sander', q: 'mens sandals', c: 'new' },
      { by: 'Gucci', q: 'mens sandals', c: 'secondhand' },
      { by: 'Maison Margiela', q: 'mens sandals', c: 'new', also: ['margiela'] }
    ]
  },
  {
    key: 'gold',
    cats: ['women'],
    who: 'women',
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
    key: 'belts',
    cats: ['accessories'],
    title: 'The statement belt',
    text: 'Belts got bigger and more decorative than practical: oversized at Celine, worn two at a time at Ferragamo.',
    sources: ['Wallpaper*', 'Who What Wear', 'Marie Claire'],
    must: /\bbelts?\b/i,
    not: /\b(bag|dress|coat|jacket|trench|trousers|pants|skirt|shorts|jeans|belted|blazer|pouch|wallet)\b/i,
    floor: { new: 150, secondhand: 90 },
    searches: [
      { by: 'Alaïa', q: 'corset belt', c: 'secondhand', also: ['alaia'] },
      { by: 'Saint Laurent', q: 'leather belt', c: 'secondhand', also: ['yves saint laurent', 'ysl'] },
      { by: 'Hermès', q: 'belt', c: 'secondhand', also: ['hermes'] },
      { by: 'Dries Van Noten', q: 'belt', c: 'new' },
      { by: 'Isabel Marant', q: 'belt', c: 'new' },
      { by: 'Maison Margiela', q: 'belt', c: 'new', also: ['margiela'] },
      { by: 'Celine', q: 'belt', c: 'secondhand', also: ['céline'] },
      { by: 'Prada', q: 'belt', c: 'secondhand' }
    ]
  },
  {
    key: 'turquoise',
    cats: ['women'],
    who: 'women',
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
    key: 'men-bags',
    cats: ['men', 'bags'],
    title: 'The briefcase',
    text: 'Bags led the men\'s collections in Paris and Milan, with briefcases and oversized fold-over clutches to the fore.',
    sources: ['FashionUnited'],
    must: /\b(briefcase|brief case|document (case|holder|bag)|portfolio|attach[eé]|business bag)\b/i,
    not: /\b(wallet|card ?holder|keyring|charm|dust ?bag|strap|laptop sleeve|women'?s?)\b/i,
    floor: { new: 300, secondhand: 150 },
    searches: [
      { by: 'Prada', q: 'briefcase', c: 'secondhand' },
      { by: 'Bottega Veneta', q: 'briefcase', c: 'new' },
      { by: 'Louis Vuitton', q: 'briefcase', c: 'secondhand' },
      { by: 'Tom Ford', q: 'briefcase', c: 'new' },
      { by: 'Gucci', q: 'briefcase', c: 'secondhand' },
      { by: 'Prada', q: 'briefcase', c: 'new' },
      { by: 'Dior', q: 'briefcase', c: 'secondhand', also: ['christian dior', 'dior homme'] },
      { by: 'Berluti', q: 'briefcase', c: 'secondhand' },
      { by: 'Saint Laurent', q: 'briefcase', c: 'secondhand', also: ['yves saint laurent', 'ysl'] }
    ]
  },
  {
    key: 'jackets',
    cats: ['women'],
    who: 'women',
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
    cats: ['bags', 'women'],
    who: 'women',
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
    cats: ['shoes', 'women'],
    who: 'women',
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

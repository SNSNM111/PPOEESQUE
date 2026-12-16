// "Search more shops" links: free, no keys. Each opens a resale shop's own search for the piece.
// Only second-hand shops: a general shopping search would mostly turn up fast fashion.
// The shops follow where the shopper is: Europe, the US, Canada, Japan, and worldwide shops for everyone.

const VINTED = { AT: 'vinted.at', BE: 'vinted.be', CZ: 'vinted.cz', DE: 'vinted.de', DK: 'vinted.dk', ES: 'vinted.es', FI: 'vinted.fi', FR: 'vinted.fr', GB: 'vinted.co.uk', GR: 'vinted.gr', HR: 'vinted.hr', HU: 'vinted.hu', IE: 'vinted.ie', IT: 'vinted.it', LT: 'vinted.lt', LU: 'vinted.lu', NL: 'vinted.nl', PL: 'vinted.pl', PT: 'vinted.pt', RO: 'vinted.ro', SE: 'vinted.se', SK: 'vinted.sk' };
const EBAY = { AT: 'ebay.at', AU: 'ebay.com.au', BE: 'befr.ebay.be', CA: 'ebay.ca', CH: 'ebay.ch', DE: 'ebay.de', ES: 'ebay.es', FR: 'ebay.fr', GB: 'ebay.co.uk', IE: 'ebay.ie', IT: 'ebay.it', NL: 'ebay.nl', PL: 'ebay.pl' };
// Europe: Catawiki's auctions ship across Europe.
const EUROPE = new Set('AD AT BE BG CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MT NL NO PL PT RO SE SI SK SM'.split(' '));

// Local classifieds and resale shops where a lot of archive and vintage changes hands.
const LOCAL = {
  NL: [{ name: 'Marktplaats', base: 'https://www.marktplaats.nl/q/', end: '/' }],
  BE: [{ name: '2dehands', base: 'https://www.2dehands.be/q/', end: '/' }],
  US: [{ name: 'The RealReal', base: 'https://www.therealreal.com/products?keywords=' }, { name: 'Poshmark', base: 'https://poshmark.com/search?query=' }, { name: 'Mercari', base: 'https://www.mercari.com/search/?keyword=' }],
  CA: [{ name: 'Poshmark', base: 'https://poshmark.ca/search?query=' }],
  JP: [{ name: 'Mercari', base: 'https://jp.mercari.com/search?keyword=' }]
};

export const LINK_NAMES = ['Vinted', 'Vestiaire Collective', 'Catawiki', 'Marktplaats', '2dehands', 'The RealReal', 'Poshmark', 'Mercari', 'Depop', 'Grailed', 'eBay'];

/** Links for one piece. query is the piece's name, such as "Plein Sud black feather trim blazer". */
export function searchLinks(query, country = 'NL') {
  const q = encodeURIComponent(String(query || '').slice(0, 80));
  if (!q) return [];
  const c = String(country || '').toUpperCase();
  return [
    VINTED[c] && { name: 'Vinted', url: `https://www.${VINTED[c]}/catalog?search_text=${q}` },
    { name: 'Vestiaire Collective', url: `https://www.vestiairecollective.com/search/?q=${q}` },
    EUROPE.has(c) && { name: 'Catawiki', url: `https://www.catawiki.com/en/s?q=${q}` },
    ...(LOCAL[c] || []).map(l => ({ name: l.name, url: `${l.base}${q}${l.end || ''}` })),
    { name: 'Depop', url: `https://www.depop.com/search/?q=${q}` },
    { name: 'Grailed', url: `https://www.grailed.com/shop?query=${q}` },
    { name: 'eBay', url: `https://www.${EBAY[c] || 'ebay.com'}/sch/i.html?_nkw=${q}&_sacat=11450` }
  ].filter(Boolean);
}

// "Search more shops" links: free, no keys. Each opens the other shop's own search for the piece.

const VINTED = { AT: 'vinted.at', BE: 'vinted.be', CZ: 'vinted.cz', DE: 'vinted.de', DK: 'vinted.dk', ES: 'vinted.es', FI: 'vinted.fi', FR: 'vinted.fr', GB: 'vinted.co.uk', GR: 'vinted.gr', HR: 'vinted.hr', HU: 'vinted.hu', IE: 'vinted.ie', IT: 'vinted.it', LT: 'vinted.lt', LU: 'vinted.lu', NL: 'vinted.nl', PL: 'vinted.pl', PT: 'vinted.pt', RO: 'vinted.ro', SE: 'vinted.se', SK: 'vinted.sk' };
const EBAY = { AT: 'ebay.at', AU: 'ebay.com.au', BE: 'befr.ebay.be', CA: 'ebay.ca', CH: 'ebay.ch', DE: 'ebay.de', ES: 'ebay.es', FR: 'ebay.fr', GB: 'ebay.co.uk', IE: 'ebay.ie', IT: 'ebay.it', NL: 'ebay.nl', PL: 'ebay.pl' };

export const LINK_NAMES = ['Vinted', 'Vestiaire Collective', 'Depop', 'eBay', 'Google Shopping'];

/** Links for one piece. query is the piece's name, such as "Black feather trim blazer". */
export function searchLinks(query, country = 'NL') {
  const q = encodeURIComponent(String(query || '').slice(0, 80));
  if (!q) return [];
  const c = String(country || '').toUpperCase();
  return [
    VINTED[c] && { name: 'Vinted', url: `https://www.${VINTED[c]}/catalog?search_text=${q}` },
    { name: 'Vestiaire Collective', url: `https://www.vestiairecollective.com/search/?q=${q}` },
    { name: 'Depop', url: `https://www.depop.com/search/?q=${q}` },
    { name: 'eBay', url: `https://www.${EBAY[c] || 'ebay.com'}/sch/i.html?_nkw=${q}&_sacat=11450` },
    { name: 'Google Shopping', url: `https://www.google.com/search?tbm=shop&q=${q}` }
  ].filter(Boolean);
}

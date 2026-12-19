import { guessProduct } from './match.js';

// Stand-ins for Claude and eBay, for local testing without API keys (MOCK=1).
// Mock listings are clearly fake: every title starts with "Sample".

export function createMockVision() {
  return {
    async detect() {
      return {
        note: '',
        items: [
          { label: 'Black tailored jacket', category: 'blazer', color: 'black', hex: '#1d1d1f', pattern: 'solid', styles: ['evening', 'edgy'], gender: 'women', designer: 'Plein Sud', collection: '', era: 'early 2000s', about: 'Sample text for testing: the piece story appears here when the designer is recognised.', checks: ['Sample check: the label at the neck', 'Sample check: even stitching on the lapels'], price: { low: 150, high: 400 }, box: { x: 0.03, y: 0.02, w: 0.47, h: 0.5 } },
          { label: 'Light-wash flare jeans', category: 'jeans', color: 'light blue', hex: '#a8c6e8', pattern: 'solid', styles: ['vintage', 'edgy'], gender: 'women', designer: '', era: '', box: { x: 0.52, y: 0.03, w: 0.44, h: 0.5 } },
          { label: 'Red leather shoulder bag', category: 'bag', color: 'red', hex: '#c8202f', pattern: 'solid', styles: ['vintage', 'classic'], gender: 'women', designer: '', era: '1990s', box: { x: 0.06, y: 0.62, w: 0.42, h: 0.36 } }
        ]
      };
    },
    async describeProducts(products) {
      return new Map(products.map(p => [p.id, guessProduct(p)]));
    }
  };
}

const COND = ['Pre-owned', 'Pre-owned', 'New with tags', 'New without tags'];
const HUES = ['#1d1d1f', '#3a3a3c', '#a8c6e8', '#c8202f', '#6e1f2e', '#d6bf9b', '#4b6c92', '#8d8d92'];

export function createMockEbay(baseUrl) {
  return {
    affiliate: false,
    async searchByImage(_image, { maxPrice } = {}) {
      const out = [];
      for (let i = 1; i <= 30; i++) {
        const was = 80 + ((i * 53) % 700);
        const discounted = i % 3 !== 0;
        const price = discounted ? Math.round(was * (1 - (15 + (i * 7) % 55) / 100)) - 0.01 : was;
        out.push({
          id: `ebay:mock-${i}`, source: 'eBay', title: `Sample listing ${i}: designer piece, similar cut and colour`,
          price, currency: 'EUR', was: discounted ? was : null, off: discounted ? Math.round((1 - price / was) * 100) : 0,
          condition: COND[i % COND.length], preloved: !/^New/.test(COND[i % COND.length]), image: `${baseUrl}/mock/listing-${i}.svg`, url: `https://www.ebay.com/itm/mock-${i}`
        });
      }
      return out.filter(x => !maxPrice || x.price <= maxPrice);
    }
  };
}

export function createMockShopCatalog(baseUrl) {
  const SHOPS = ['Sample resale shop', 'Sample vintage store', 'Sample independent label'];
  return {
    async searchByImage(_image, { maxPrice } = {}) {
      const out = [];
      for (let i = 1; i <= 20; i++) {
        const was = 120 + ((i * 71) % 900);
        const discounted = i % 2 === 0;
        const price = discounted ? Math.round(was * (1 - (10 + (i * 11) % 50) / 100)) : was;
        out.push({
          id: `shop:mock-${i}`, source: SHOPS[i % SHOPS.length], title: `Sample store listing ${i}: similar piece`,
          price, currency: 'EUR', was: discounted ? was : null, off: discounted ? Math.round((1 - price / was) * 100) : 0,
          condition: i % 3 === 0 ? 'New' : 'Pre-owned', preloved: i % 3 !== 0, image: `${baseUrl}/mock/listing-${i + 30}.svg`, url: `https://example.com/products/sample-${i}`
        });
      }
      // Fast fashion, which the finder leaves out.
      out.splice(2, 0, { id: 'shop:mock-ff', source: 'Sample fast-fashion shop', title: 'ZARA sample copy of the piece', price: 39.95, currency: 'EUR', was: 59.95, off: 33, condition: 'New', preloved: false, image: `${baseUrl}/mock/listing-60.svg`, url: 'https://www.zara.com/sample' });
      return out.filter(x => !maxPrice || x.price <= maxPrice);
    },
    // Search by words, as Trending items and "For you" use it. Sample listings named after the search.
    async searchByText(query, { condition = 'new', minPrice = 0 } = {}) {
      const q = String(query || '').trim(), second = condition === 'secondhand';
      const piece = /\b(dress|shirt|skirt|jacket|blazer|coat|trousers|jeans|shorts|sweater|bag|boots|sneakers|heels|flats|tee|hoodie)\b/i.test(q) ? '' : ' jacket';
      const slug = q.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      let seed = 0; for (const ch of q) seed = (seed * 31 + ch.charCodeAt(0)) % 997;
      return Array.from({ length: 6 }, (_, i) => {
        const was = Math.max(minPrice * 2, 240) + ((seed + i * 137) % 700);
        const sale = i % 3 === 1, price = sale ? Math.round(was * 0.7) : was;
        const site = `${second ? 'sample-resale' : 'sample-store'}-${i % 3}.example`;
        return {
          id: `shop:mock-t-${slug}-${second ? 's' : 'n'}-${i}`, source: second ? 'Sample resale shop' : 'Sample designer store', site,
          title: `${q}${piece}, sample ${i + 1}`, price, currency: 'EUR', was: sale ? was : null, off: sale ? 30 : 0,
          condition: second ? 'Pre-owned' : 'New', preloved: second, image: `${baseUrl}/mock/listing-${1 + ((seed + i) % 50)}.svg`,
          url: `https://${site}/products/${slug}-${i + 1}`
        };
      });
    }
  };
}

export function mockListingSvg(n) {
  const c = HUES[n % HUES.length];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 360"><rect width="300" height="360" fill="#f2f2f2"/><path d="M102 60 L132 48 Q150 70 168 48 L198 60 L246 104 L222 134 L204 118 L204 312 L96 312 L96 118 L78 134 L54 104 Z" fill="${c}" stroke="#00000033" stroke-width="3"/><text x="150" y="345" font-family="sans-serif" font-size="18" text-anchor="middle" fill="#5c5c5c">Sample ${n}</text></svg>`;
}

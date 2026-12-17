import { createVision } from './vision.js';
import { createEbay } from './ebay.js';
import { createShopCatalog } from './shopcat.js';
import { createLens } from './lens.js';
import { createShopping } from './gshopping.js';
import { createCatalog } from './catalog.js';
import { createBudget } from './budget.js';
import { createMockVision, createMockEbay, createMockShopCatalog } from './mock.js';

/** Builds photo reading, the outside shops and the shop's own product list from the settings. */
export function createServices({ config, db, fixture, loadFixture, log = console.log }) {
  const budget = createBudget({ limitUsd: config.claudeMonthlyBudget, db });
  const vision = config.mock ? createMockVision() : createVision({
    model: config.claudeModel, apiKey: config.anthropicKey,
    onUsage: budget.record, canSpend: async () => !(await budget.paused())
  });
  const sources = [];
  if (config.mock && !config.liveSources) sources.push({ name: 'Shopify stores', ...createMockShopCatalog('') }, { name: 'eBay', ...createMockEbay('') });
  else {
    if (config.shopCatalog.enabled) {
      sources.push({ name: 'Shopify stores', ...createShopCatalog({ ...config.shopCatalog, excludeDomains: [config.shopDomain, ...config.allowedOrigins.map(o => o.replace(/^https?:\/\//, ''))] }) });
    }
    if (config.ebay.clientId && config.ebay.clientSecret) sources.push({ name: 'eBay', ...createEbay(config.ebay) });
    const month = () => new Date().toISOString().slice(0, 7);
    const forUser = user => config.lens.forAll || user.member;
    const shopping = createShopping({ ...config.lens, db, month });
    if (shopping.enabled && config.lens.use.includes('shopping')) sources.push({ name: 'Google Shopping', ...shopping, forUser });
    const lens = createLens({ ...config.lens, country: config.buyerCountry, db, month });
    if (lens.enabled && config.lens.use.includes('lens')) sources.push({ name: 'Google Lens', ...lens, forUser });
  }
  log(`[setup] Outside shops: ${sources.map(s => s.name).join(', ') || 'none'}`);
  const catalog = createCatalog({
    shopDomain: config.shopDomain, currency: config.shopCurrency, refreshMinutes: config.catalogRefreshMinutes,
    fixture: config.catalogFixture || (config.mock && !loadFixture ? fixture : ''), loadFixture: config.mock ? loadFixture : undefined,
    db, describeProducts: vision.describeProducts
  });
  return { vision, sources, catalog, budget };
}

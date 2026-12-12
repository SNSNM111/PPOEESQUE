// All settings come from environment variables. See .env.example.
const env = process.env;
const list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const CURRENCY = { EBAY_GB: 'GBP', EBAY_US: 'USD', EBAY_CH: 'CHF', EBAY_PL: 'PLN', EBAY_AU: 'AUD', EBAY_CA: 'CAD' };

export function loadConfig() {
  const marketplace = env.EBAY_MARKETPLACE || 'EBAY_DE';
  return {
    port: num(env.PORT, 3000),
    mock: env.MOCK === '1',
    devPage: env.DEV_PAGE === '1',
    tokenSecret: env.TOKEN_SECRET || '',
    tokenTtl: num(env.TOKEN_TTL_HOURS, 12) * 3600,
    shopDomain: (env.SHOP_DOMAIN || 'ppoeesque.com').replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
    shopCurrency: env.SHOP_CURRENCY || 'EUR',
    allowedOrigins: list(env.ALLOWED_ORIGINS || 'https://ppoeesque.com,https://www.ppoeesque.com,https://1smwvb-gh.myshopify.com'),
    freeSearches: num(env.FREE_SEARCHES_PER_MONTH, 3),
    memberSearches: num(env.MEMBER_SEARCHES_PER_MONTH, 300),
    freeDeals: num(env.FREE_DEALS_PER_ITEM, 6),
    memberDeals: num(env.MEMBER_DEALS_PER_ITEM, 24),
    searchesPerHour: num(env.ITEM_SEARCHES_PER_HOUR, 60),
    dbPath: env.DB_PATH || './data/finder.db',
    catalogFixture: env.CATALOG_FIXTURE || '',
    catalogRefreshMinutes: num(env.CATALOG_REFRESH_MINUTES, 360),
    claudeModel: env.CLAUDE_MODEL || 'claude-opus-5-5',
    ebay: {
      clientId: env.EBAY_CLIENT_ID || '',
      clientSecret: env.EBAY_CLIENT_SECRET || '',
      marketplace,
      currency: CURRENCY[marketplace] || 'EUR',
      categoryId: env.EBAY_CATEGORY_ID || '11450',
      campaignId: env.EBAY_CAMPAIGN_ID || ''
    }
  };
}

/** Names of settings the server can't work without. */
export function missingSettings(config) {
  const missing = [];
  if (!config.tokenSecret) missing.push('TOKEN_SECRET');
  if (!config.mock) {
    if (!env.ANTHROPIC_API_KEY) missing.push('ANTHROPIC_API_KEY');
    if (!config.ebay.clientId) missing.push('EBAY_CLIENT_ID');
    if (!config.ebay.clientSecret) missing.push('EBAY_CLIENT_SECRET');
  }
  return missing;
}

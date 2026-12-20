// All settings come from environment variables (on Cloudflare: the Worker's variables and secrets).
// See .env.example.
const list = s => String(s || '').split(',').map(x => x.trim()).filter(Boolean);
const num = (v, d) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? d : Number(v));

const CURRENCY = { EBAY_GB: 'GBP', EBAY_US: 'USD', EBAY_CH: 'CHF', EBAY_PL: 'PLN', EBAY_AU: 'AUD', EBAY_CA: 'CAD' };

export function loadConfig(env = process.env) {
  const marketplace = env.EBAY_MARKETPLACE || 'EBAY_DE';
  return {
    port: num(env.PORT, 3000),
    mock: env.MOCK === '1',
    // With MOCK=1: photo reading stays fake, but outside shops are searched for real.
    liveSources: env.LIVE_SOURCES === '1',
    devPage: env.DEV_PAGE === '1',
    tokenSecret: env.TOKEN_SECRET || '',
    tokenTtl: num(env.TOKEN_TTL_HOURS, 12) * 3600,
    // How long the phone app stays signed in before it asks the shopper to sign in again.
    appTokenTtl: num(env.APP_TOKEN_DAYS, 60) * 86400,
    shopDomain: (env.SHOP_DOMAIN || 'ppoeesque.com').replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
    // This server's own address, for links made outside a request (the hourly price-alert check).
    apiUrl: String(env.API_URL || '').replace(/\/+$/, ''),
    shopCurrency: env.SHOP_CURRENCY || 'EUR',
    // Price alert emails (optional): sent through Resend once RESEND_API_KEY is set and the sending
    // domain is checked in Resend. EMAIL_DAILY_MAX stays under Resend's free 100 a day.
    email: {
      key: env.RESEND_API_KEY || '',
      from: env.EMAIL_FROM || 'PPOEESQUE <alerts@ppoeesque.com>',
      replyTo: env.EMAIL_REPLY_TO || '',
      dailyMax: num(env.EMAIL_DAILY_MAX, 90),
      // The business's postal address for the bottom of each email, once there is one.
      address: env.EMAIL_ADDRESS || ''
    },
    allowedOrigins: list(env.ALLOWED_ORIGINS || 'https://ppoeesque.com,https://www.ppoeesque.com,https://1smwvb-gh.myshopify.com'),
    freeSearches: num(env.FREE_SEARCHES_PER_MONTH, 3),
    memberSearches: num(env.MEMBER_SEARCHES_PER_MONTH, 100),
    freeDeals: num(env.FREE_DEALS_PER_ITEM, 6),
    memberDeals: num(env.MEMBER_DEALS_PER_ITEM, 36),
    searchesPerHour: num(env.ITEM_SEARCHES_PER_HOUR, 60),
    // The average rating shows on the site once this many searches have been rated.
    ratingsShowAfter: num(env.RATINGS_SHOW_AFTER, 10),
    dbPath: env.DB_PATH || './data/finder.db',
    catalogFixture: env.CATALOG_FIXTURE || '',
    catalogRefreshMinutes: num(env.CATALOG_REFRESH_MINUTES, 360),
    claudeModel: env.CLAUDE_MODEL || 'claude-opus-5-5',
    anthropicKey: env.ANTHROPIC_API_KEY || '',
    // Most Claude may cost in a calendar month, in US dollars. 0 means no limit.
    claudeMonthlyBudget: num(env.CLAUDE_MONTHLY_BUDGET_USD, 5),
    // Independent designers to show first among outside results: names or web addresses, comma-separated.
    independentDesigners: list(env.INDEPENDENT_DESIGNERS),
    // More brands to leave out, on top of the built-in fast-fashion list: names or web addresses.
    blockedBrands: list(env.BLOCKED_BRANDS),
    // last (default): fast-fashion brands are shown after everything else, tagged High street. hide: left out.
    fastFashion: env.FAST_FASHION === 'hide' ? 'hide' : 'last',
    // Used when the shop page doesn't say where the shopper is.
    buyerCountry: (env.BUYER_COUNTRY || 'NL').toUpperCase(),
    shopCatalog: {
      enabled: env.SHOPIFY_CATALOG !== 'off',
      clientId: env.SHOPIFY_CATALOG_CLIENT_ID || '',
      clientSecret: env.SHOPIFY_CATALOG_CLIENT_SECRET || '',
      catalogId: (env.SHOPIFY_CATALOG_ID || '').trim(),
      conditions: list(env.SHOPIFY_CATALOG_CONDITIONS || 'secondhand,new').filter(c => c === 'secondhand' || c === 'new')
    },
    lens: {
      apiKey: env.SERPAPI_KEY || '',
      monthlyLimit: num(env.LENS_MONTHLY_LIMIT, 250),
      forAll: env.LENS_FOR === 'all',
      // Which SerpApi searches to run for each piece, sharing the monthly searches: 'shopping'
      // (Google Shopping, by the piece's description) and/or 'lens' (Google Lens, by its picture).
      use: list(env.SERPAPI_USE || 'shopping').filter(u => u === 'shopping' || u === 'lens'),
      // The homepage example's share: its Google Shopping listings are kept EXAMPLE_KEEP_DAYS and
      // refreshed with at most EXAMPLE_MONTHLY_SEARCHES of the monthly searches (the rest are shoppers').
      exampleMonthly: num(env.EXAMPLE_MONTHLY_SEARCHES, 30),
      exampleKeepDays: num(env.EXAMPLE_KEEP_DAYS, 7)
    },
    // Trending now (the catalog page): TRENDS=off switches it off; pieces shown per trend.
    trends: { enabled: env.TRENDS !== 'off', pieces: Math.min(Math.max(num(env.TREND_PIECES, 10), 1), 20) },
    // PPOEESQUE for shops (the pilot): other shops put the finder on their own site.
    shops: {
      enabled: env.SHOPS !== 'off',
      // Photo searches a shop's visitors may make in a month, and one visitor in a day.
      monthly: num(env.SHOP_SEARCHES_PER_MONTH, 100),
      visitorDaily: num(env.SHOP_VISITOR_SEARCHES_PER_DAY, 5),
      // The most products read from one shop, and how often its list is read again.
      maxProducts: num(env.SHOP_MAX_PRODUCTS, 500),
      refreshHours: num(env.SHOP_REFRESH_HOURS, 24)
    },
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

/** Names of settings the server can't work without. Every outside shop source is optional. */
export function missingSettings(config) {
  const missing = [];
  if (!config.tokenSecret) missing.push('TOKEN_SECRET');
  if (!config.mock && !config.anthropicKey) missing.push('ANTHROPIC_API_KEY');
  return missing;
}

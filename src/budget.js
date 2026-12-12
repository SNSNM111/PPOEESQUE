// A monthly cap on what Claude costs. Each photo's real cost is added up from the token counts
// Claude reports, and photo search pauses before the month's total reaches the limit.
// Anthropic's prepaid credit is a second cap: when it runs out, photo search also pauses.

const KEY = '__claude_usd_micro';  // spend this month, in millionths of a dollar
const RESERVE = 0.10;              // stop this far below the limit: one photo costs well under this

// Dollars per million tokens [input, output]. An unknown model is priced as the most expensive.
const PRICES = {
  'claude-opus-5-5': [4, 20], 'claude-sonnet-5-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5],
  'claude-opus-5': [5, 25], 'claude-opus-4-8': [5, 25], 'claude-sonnet-5': [2, 10]
};
const MOST = [10, 50];

export function costUsd(model, usage = {}) {
  const [inPrice, outPrice] = PRICES[model] || MOST;
  const input = (usage.input_tokens || 0) + (usage.cache_creation_input_tokens || 0) * 1.25 + (usage.cache_read_input_tokens || 0) * 0.1;
  return (input * inPrice + (usage.output_tokens || 0) * outPrice) / 1e6;
}

/** limitUsd: the monthly cap (0 = no cap). db: the store. */
export function createBudget({ limitUsd, db, now = () => new Date() }) {
  const month = () => now().toISOString().slice(0, 7);
  const spent = async () => (await db.usage(KEY, month())) / 1e6;
  return {
    limitUsd,
    spent,
    async paused() { return limitUsd > 0 && (await spent()) + RESERVE >= limitUsd; },
    async record(model, usage) {
      const micro = Math.round(costUsd(model, usage) * 1e6);
      if (micro > 0) await db.addUsageBy(KEY, month(), micro);
    }
  };
}

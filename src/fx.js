// Rough exchange rates in euros, used only to sort and filter listings priced in different
// currencies. Prices are always shown in the shop's own currency, never converted.
const EUR = { EUR: 1, USD: 0.86, GBP: 1.15, CHF: 1.07, SEK: 0.09, DKK: 0.134, NOK: 0.085, PLN: 0.235, CZK: 0.04, HUF: 0.0025, HKD: 0.11, JPY: 0.0057, AUD: 0.57, CAD: 0.62, NZD: 0.52, SGD: 0.66 };

/** The price in the shop's currency, roughly, or null when a rate is unknown. */
export function approx(price, from, to = 'EUR') {
  const a = EUR[from], b = EUR[to];
  if (!a || !b || !Number.isFinite(price)) return null;
  return Math.round((price * a / b) * 100) / 100;
}

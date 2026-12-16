// Rough exchange rates in euros. Used to sort and filter listings priced in different currencies,
// and to show a rough "≈" price in the shopper's own currency next to a listing's real price.
// A listing's own price is always shown as the shop gives it.
const EUR = {
  EUR: 1, USD: 0.86, GBP: 1.15, CHF: 1.07, SEK: 0.09, DKK: 0.134, NOK: 0.085, PLN: 0.235, CZK: 0.04, HUF: 0.0025,
  RON: 0.2, ISK: 0.0071, TRY: 0.021, HKD: 0.11, JPY: 0.0057, KRW: 0.00062, CNY: 0.12, TWD: 0.027, SGD: 0.66,
  THB: 0.026, MYR: 0.2, IDR: 0.000052, PHP: 0.015, INR: 0.0099, AUD: 0.57, NZD: 0.52, CAD: 0.62, MXN: 0.047,
  BRL: 0.16, ZAR: 0.049, AED: 0.234, SAR: 0.229, ILS: 0.25
};

// The currency of each country, for the currencies above. Countries not listed fall back to the shop's.
const EURO_COUNTRIES = 'AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK AD MC SM VA ME XK';
const CURRENCY_OF = {
  ...Object.fromEntries(EURO_COUNTRIES.split(' ').map(c => [c, 'EUR'])),
  US: 'USD', PR: 'USD', GB: 'GBP', IM: 'GBP', JE: 'GBP', GG: 'GBP', CH: 'CHF', LI: 'CHF', SE: 'SEK', DK: 'DKK',
  FO: 'DKK', GL: 'DKK', NO: 'NOK', PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', IS: 'ISK', TR: 'TRY', HK: 'HKD',
  JP: 'JPY', KR: 'KRW', CN: 'CNY', TW: 'TWD', SG: 'SGD', TH: 'THB', MY: 'MYR', ID: 'IDR', PH: 'PHP', IN: 'INR',
  AU: 'AUD', NZ: 'NZD', CA: 'CAD', MX: 'MXN', BR: 'BRL', ZA: 'ZAR', AE: 'AED', SA: 'SAR', IL: 'ILS'
};

/** The price in another currency, roughly, or null when a rate is unknown. */
export function approx(price, from, to = 'EUR') {
  const a = EUR[from], b = EUR[to];
  if (!a || !b || !Number.isFinite(price)) return null;
  return Math.round((price * a / b) * 100) / 100;
}

/** The currency used in a country (two-letter code), or '' when it isn't one of the currencies above. */
export function currencyFor(country) {
  return CURRENCY_OF[String(country || '').toUpperCase()] || '';
}

export function money(v: number, currency: string, digits = 2): string {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, minimumFractionDigits: digits === 0 ? 0 : undefined, maximumFractionDigits: digits }).format(v);
  } catch {
    return `${Math.round(v)} ${currency}`;
  }
}

export const money0 = (v: number, currency: string) => money(v, currency, 0);

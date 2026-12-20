export type ForeignCurrencyCode = 'XOF' | 'EUR' | 'USD' | 'SAR' | 'AED' | 'EGP' | 'MAD' | 'GBP' | 'CAD';

// Official fixed peg: 1 EUR = 655.957 XOF (BCEAO / West African CFA franc).
// Other rates are standard reference defaults and can be customized by the user in-app.
export const DEFAULT_RATES_TO_XOF: Record<ForeignCurrencyCode, number> = {
  XOF: 1,
  EUR: 655.957,
  USD: 615,
  GBP: 775,
  CAD: 445,
  SAR: 164,
  AED: 167.5,
  MAD: 61.5,
  EGP: 12.5,
};

export const FOREIGN_CURRENCY_META: Record<ForeignCurrencyCode, { symbol: string; isFixed?: boolean }> = {
  XOF: { symbol: 'FCFA', isFixed: true },
  EUR: { symbol: '€', isFixed: true },
  USD: { symbol: '$' },
  GBP: { symbol: '£' },
  CAD: { symbol: 'C$' },
  SAR: { symbol: 'SAR' },
  AED: { symbol: 'AED' },
  MAD: { symbol: 'MAD' },
  EGP: { symbol: 'EGP' },
};

const STORAGE_KEY = 'mizan_fx_rates_xof_v1';

export function loadRatesToXof(): Record<ForeignCurrencyCode, number> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RATES_TO_XOF };
    const parsed = JSON.parse(raw) as Partial<Record<ForeignCurrencyCode, number>>;
    const merged: Record<ForeignCurrencyCode, number> = { ...DEFAULT_RATES_TO_XOF };
    (Object.keys(DEFAULT_RATES_TO_XOF) as ForeignCurrencyCode[]).forEach((code) => {
      if (code === 'XOF') {
        merged.XOF = 1;
        return;
      }
      const val = Number(parsed[code]);
      if (Number.isFinite(val) && val > 0) merged[code] = val;
    });
    return merged;
  } catch {
    return { ...DEFAULT_RATES_TO_XOF };
  }
}

export function saveRatesToXof(rates: Record<ForeignCurrencyCode, number>): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...rates, XOF: 1 }));
  } catch {
    // ignore storage errors
  }
}

export function convertToTargetCurrency(
  amount: number,
  fromCurrency: ForeignCurrencyCode,
  targetCurrency: string,
  ratesToXof: Record<ForeignCurrencyCode, number>
): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  if (fromCurrency === targetCurrency) return Math.round(amount * 100) / 100;
  const fromRate = ratesToXof[fromCurrency] ?? 1;
  const amountInXof = amount * fromRate;
  const targetRate = (ratesToXof as Record<string, number>)[targetCurrency] ?? 1;
  const converted = targetRate > 0 ? amountInXof / targetRate : amountInXof;
  return targetCurrency === 'XOF' ? Math.round(converted) : Math.round(converted * 100) / 100;
}

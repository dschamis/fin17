import { toHP12 } from './decimal';
import type { CurrxState } from './types';

export interface CurrencyInfo {
  code: string;
  name: string;
  /** Standard ISO 4217 code used for live FX lookup, or null for manual-only custom slots */
  iso: string | null;
}

// Modernized ISO 4217 currency list ordered by everyday usage (5 per SELCT page + MORE)
export const CURRENCY_LIST: CurrencyInfo[] = [
  // Page 1: Major Western currencies
  { code: 'USD', name: 'US Dollar', iso: 'USD' },
  { code: 'EUR', name: 'Euro', iso: 'EUR' },
  { code: 'GBP', name: 'British Pound', iso: 'GBP' },
  { code: 'CAD', name: 'Canadian Dollar', iso: 'CAD' },
  { code: 'CHF', name: 'Swiss Franc', iso: 'CHF' },
  // Page 2: Major global & Americas/Asia
  { code: 'JPY', name: 'Japanese Yen', iso: 'JPY' },
  { code: 'AUD', name: 'Australian Dollar', iso: 'AUD' },
  { code: 'MXN', name: 'Mexican Peso', iso: 'MXN' },
  { code: 'CNY', name: 'Chinese Yuan', iso: 'CNY' },
  { code: 'INR', name: 'Indian Rupee', iso: 'INR' },
  // Page 3: Finance & Pacific hubs
  { code: 'ILS', name: 'Israeli New Shekel', iso: 'ILS' },
  { code: 'HKD', name: 'Hong Kong Dollar', iso: 'HKD' },
  { code: 'SGD', name: 'Singapore Dollar', iso: 'SGD' },
  { code: 'NZD', name: 'New Zealand Dollar', iso: 'NZD' },
  { code: 'KRW', name: 'South Korean Won', iso: 'KRW' },
  // Page 4: Europe & LatAm
  { code: 'TWD', name: 'New Taiwan Dollar', iso: 'TWD' },
  { code: 'BRL', name: 'Brazilian Real', iso: 'BRL' },
  { code: 'SEK', name: 'Swedish Krona', iso: 'SEK' },
  { code: 'NOK', name: 'Norwegian Krone', iso: 'NOK' },
  { code: 'DKK', name: 'Danish Krone', iso: 'DKK' },
  // Page 5: Middle East, Africa & EMEA
  { code: 'ZAR', name: 'South African Rand', iso: 'ZAR' },
  { code: 'AED', name: 'UAE Dirham', iso: 'AED' },
  { code: 'SAR', name: 'Saudi Riyal', iso: 'SAR' },
  { code: 'PLN', name: 'Polish Zloty', iso: 'PLN' },
  { code: 'TRY', name: 'Turkish Lira', iso: 'TRY' },
  // Page 6: Southeast & South Asia
  { code: 'THB', name: 'Thai Baht', iso: 'THB' },
  { code: 'MYR', name: 'Malaysian Ringgit', iso: 'MYR' },
  { code: 'IDR', name: 'Indonesian Rupiah', iso: 'IDR' },
  { code: 'PHP', name: 'Philippine Peso', iso: 'PHP' },
  { code: 'PKR', name: 'Pakistani Rupee', iso: 'PKR' },
  // Page 7: Additional LatAm & manual custom slots
  { code: 'ARS', name: 'Argentine Peso', iso: 'ARS' },
  { code: 'CLP', name: 'Chilean Peso', iso: 'CLP' },
  { code: 'COP', name: 'Colombian Peso', iso: 'COP' },
  { code: 'PEN', name: 'Peruvian Sol', iso: 'PEN' },
  { code: 'CURR1', name: 'Custom Currency 1 (Manual)', iso: null },
  { code: 'CURR2', name: 'Custom Currency 2 (Manual)', iso: null },
];

// Migrates saved continuous-memory states from v1.0/v1.1 classic HP codes to ISO codes
const LEGACY_CODE_MAP: Record<string, string> = {
  'US$': 'USD',
  'EUR€': 'EUR',
  'CAN$': 'CAD',
  'UK£': 'GBP',
  SF: 'CHF',
  NIS: 'ILS',
  'D.KR': 'DKK',
  'N.KR': 'NOK',
  'S.KR': 'SEK',
  R: 'ZAR',
  A: 'ARS',
  'CZ$': 'BRL',
  INTI: 'PEN',
  PESO: 'MXN',
  'HK$': 'HKD',
  'NT$': 'TWD',
  RMB: 'CNY',
  WON: 'KRW',
  YEN: 'JPY',
  'A$': 'AUD',
  'M$': 'MYR',
  'NZ$': 'NZD',
  RP: 'IDR',
  'S$': 'SGD',
  BAHT: 'THB',
  'IN.RS': 'INR',
  'PK.RS': 'PKR',
};

export function normalizeCurrencyCode(code: string): string {
  return LEGACY_CODE_MAP[code] ?? code;
}

export function getCurrencyIso(code: string): string | null {
  const normalized = normalizeCurrencyCode(code);
  const found = CURRENCY_LIST.find((c) => c.code === normalized);
  return found ? found.iso : null;
}

// RATE = number of units of curr2 equivalent to 1 unit of curr1
// So val2 = val1 * rate, val1 = val2 / rate, rate = val2 / val1
export function currxCalcCurr2(c: CurrxState): number {
  return toHP12(c.val1 * c.rate);
}

export function currxCalcCurr1(c: CurrxState): number {
  if (c.rate === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(c.val2 / c.rate);
}

export function currxCalcRate(c: CurrxState): number {
  if (c.val1 === 0) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(c.val2 / c.val1);
}

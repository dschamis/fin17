import Decimal from 'decimal.js';
import type { DecimalPoint, DisplayMode } from './types';

// Configure Decimal.js for high internal precision while respecting HP 17bII+ 12-digit BCD rules
Decimal.set({
  precision: 24,
  rounding: Decimal.ROUND_HALF_UP,
  minE: -499,
  maxE: 499,
  toExpNeg: -12,
  toExpPos: 12,
});

export const HP_MAX = new Decimal('9.99999999999e499');
export const HP_MIN_POS = new Decimal('1e-499');
export const HP_PI = new Decimal('3.14159265359');

export interface CheckedResult {
  value: number;
  warning?: 'OVERFLOW' | 'UNDERFLOW';
}

export function toDecimal(n: number | string | Decimal): Decimal {
  if (n instanceof Decimal) return n;
  return new Decimal(n);
}

/**
 * Round a value to HP 17bII+ 12 significant digits.
 */
export function toHP12(val: number | Decimal): number {
  const d = val instanceof Decimal ? val : new Decimal(val);
  if (!d.isFinite()) return val instanceof Decimal ? val.toNumber() : val;
  if (d.isZero()) return 0;
  return Number(d.toSignificantDigits(12).toString());
}

/**
 * Round to fixed decimal places using HP half-away-from-zero rounding.
 */
export function hpRoundFixed(val: number, digits: number): number {
  if (!Number.isFinite(val)) return val;
  const d = new Decimal(val);
  if (digits >= 0) {
    return Number(d.toDecimalPlaces(digits, Decimal.ROUND_HALF_UP).toString());
  }
  // Negative digits = significant digits (used by Solver RND(x:y) when -12 <= y <= -1)
  return Number(d.toSignificantDigits(-digits, Decimal.ROUND_HALF_UP).toString());
}

/**
 * Truncate to fixed decimal places or significant digits (used by Solver TRN(x:y)).
 */
export function hpTruncFixed(val: number, digits: number): number {
  if (!Number.isFinite(val)) return val;
  const d = new Decimal(val);
  if (digits >= 0) {
    return Number(d.toDecimalPlaces(digits, Decimal.ROUND_DOWN).toString());
  }
  return Number(d.toSignificantDigits(-digits, Decimal.ROUND_DOWN).toString());
}

/**
 * Check range limits (±9.99999999999E499, ±1E-499).
 * Note: standard JS number overflows at ~1.8e308, so we clamp near ±1e308 / Infinity cleanly.
 */
export function checkNumberRange(val: number): CheckedResult {
  if (Number.isNaN(val)) {
    throw new Error('ERROR: INVALID');
  }
  if (!Number.isFinite(val)) {
    return {
      value: val > 0 ? 9.99999999999e307 : -9.99999999999e307,
      warning: 'OVERFLOW',
    };
  }
  if (val !== 0 && Math.abs(val) < 1e-307) {
    return { value: 0, warning: 'UNDERFLOW' };
  }
  return { value: toHP12(val) };
}

/**
 * Add thousands separators to an integer string (without leading minus).
 */
function addThousandsSeparators(intPart: string, sep: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/**
 * Format a number for the HP 17bII+ 22-character LCD display.
 */
export function formatHPNumber(
  value: number,
  displayMode: DisplayMode,
  decimalPoint: DecimalPoint,
  forceAll = false
): string {
  if (!Number.isFinite(value)) return 'OVERFLOW';
  if (Object.is(value, -0)) value = 0;

  const decChar = decimalPoint;
  const grpChar = decimalPoint === '.' ? ',' : '.';

  const d = new Decimal(value).toSignificantDigits(12, Decimal.ROUND_HALF_UP);
  const absD = d.abs();

  if (d.isZero()) {
    if (forceAll || displayMode.type === 'ALL') return '0';
    return displayMode.digits === 0
      ? '0'
      : `0${decChar}${'0'.repeat(displayMode.digits)}`;
  }

  const exp = d.e; // base-10 exponent

  // Scientific notation if magnitude >= 1e12 or very small
  const useAll = forceAll || displayMode.type === 'ALL';
  const needSci =
    exp >= 12 ||
    (useAll && exp < -4 && absD.lt('0.0001')) ||
    (!useAll && absD.gt(0) && exp < -11);

  if (needSci) {
    let sciStr: string;
    if (useAll) {
      sciStr = d.toExponential().replace(/\.?0+e/, 'e');
    } else {
      const fixDigits = Math.min(displayMode.digits, 11);
      sciStr = d.toExponential(fixDigits, Decimal.ROUND_HALF_UP);
    }
    const [mantissa, rawExp] = sciStr.split('e');
    const expNum = parseInt(rawExp, 10);
    const fmtMantissa = mantissa.replace('.', decChar);
    return `${fmtMantissa}E${expNum}`;
  }

  if (useAll) {
    // Fixed notation with up to 12 significant digits, no trailing fractional zeros
    const fixed = d.toFixed();
    const neg = fixed.startsWith('-');
    const body = neg ? fixed.slice(1) : fixed;
    const [intPart, fracPart] = body.split('.');
    const intFmt = addThousandsSeparators(intPart, grpChar);
    if (fracPart !== undefined) {
      const trimmedFrac = fracPart.replace(/0+$/, '');
      if (trimmedFrac.length > 0) {
        return `${neg ? '-' : ''}${intFmt}${decChar}${trimmedFrac}`;
      }
    }
    return `${neg ? '-' : ''}${intFmt}`;
  }

  // FIX mode
  const digits = displayMode.digits;
  const rounded = d.toDecimalPlaces(digits, Decimal.ROUND_HALF_UP);
  // Check if rounding pushed total digits past 12
  if (rounded.e >= 12 || (rounded.e + 1 + digits > 12 && rounded.e >= 0)) {
    // Fall back to scientific notation if integer + decimals > 12 digits
    if (rounded.e >= 12) {
      const sciStr = d.toExponential(Math.min(digits, 11), Decimal.ROUND_HALF_UP);
      const [mantissa, rawExp] = sciStr.split('e');
      return `${mantissa.replace('.', decChar)}E${parseInt(rawExp, 10)}`;
    }
  }
  const fixed = rounded.toFixed(digits);
  const neg = fixed.startsWith('-') && !rounded.isZero();
  const body = fixed.startsWith('-') ? fixed.slice(1) : fixed;
  const [intPart, fracPart] = body.split('.');
  const intFmt = addThousandsSeparators(intPart, grpChar);
  if (digits === 0) {
    return `${neg ? '-' : ''}${intFmt}`;
  }
  return `${neg ? '-' : ''}${intFmt}${decChar}${fracPart ?? '0'.repeat(digits)}`;
}

export { Decimal };

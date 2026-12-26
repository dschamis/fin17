import type { DateFormat } from './types';

export interface HPDate {
  year: number;
  month: number; // 1..12
  day: number;   // 1..31
}

const DAYS_IN_MONTH = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS_IN_MONTH[month] ?? 30;
}

export function isValidHPDate(d: HPDate): boolean {
  if (!Number.isInteger(d.year) || !Number.isInteger(d.month) || !Number.isInteger(d.day)) {
    return false;
  }
  if (d.year < 1582 || d.year > 9999) return false;
  if (d.month < 1 || d.month > 12) return false;
  if (d.day < 1 || d.day > daysInMonth(d.year, d.month)) return false;
  // Calendar runs from October 15, 1582 to December 31, 9999
  if (d.year === 1582 && (d.month < 10 || (d.month === 10 && d.day < 15))) {
    return false;
  }
  return true;
}

/**
 * Convert Gregorian date to Julian Day Number (exact integer).
 */
export function dateToJDN(d: HPDate): number {
  const a = Math.floor((14 - d.month) / 12);
  const y = d.year + 4800 - a;
  const m = d.month + 12 * a - 3;
  return (
    d.day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045
  );
}

/**
 * Convert Julian Day Number back to Gregorian HPDate.
 */
export function jdnToDate(jdn: number): HPDate {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const day = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return { year, month, day };
}

export function dayOfWeekName(d: HPDate): string {
  // JDN 0 is Monday; (JDN + 1) % 7 gives 0 = Sunday .. 6 = Saturday
  const idx = ((dateToJDN(d) + 1) % 7 + 7) % 7;
  return DAY_NAMES[idx];
}

/**
 * Parse an HP date number (MM.DDYYYY or DD.MMYYYY).
 * If year digits are omitted (e.g. 4.22), uses defaultYear.
 */
export function parseHPDateNumber(
  num: number,
  format: DateFormat,
  defaultYear = new Date().getFullYear()
): HPDate {
  if (!Number.isFinite(num) || num <= 0) {
    throw new Error('INVALID DATE');
  }
  const intPart = Math.trunc(num);
  // Extract exactly 6 fractional digits with rounding
  const fracInt = Math.round((num - intPart) * 1_000_000);
  const fracStr = String(fracInt).padStart(6, '0');
  const secondPart = parseInt(fracStr.slice(0, 2), 10);
  const yearPart = parseInt(fracStr.slice(2, 6), 10);
  const year = yearPart === 0 ? defaultYear : yearPart;

  const month = format === 'MDY' ? intPart : secondPart;
  const day = format === 'MDY' ? secondPart : intPart;

  const parsed: HPDate = { year, month, day };
  if (!isValidHPDate(parsed)) {
    throw new Error('INVALID DATE');
  }
  return parsed;
}

/**
 * Convert HPDate to HP date number (MM.DDYYYY or DD.MMYYYY).
 */
export function formatHPDateNumber(d: HPDate, format: DateFormat): number {
  const p1 = format === 'MDY' ? d.month : d.day;
  const p2 = format === 'MDY' ? d.day : d.month;
  const str = `${p1}.${String(p2).padStart(2, '0')}${String(d.year).padStart(4, '0')}`;
  return parseFloat(str);
}

/**
 * Format HPDate for display: e.g. "04/20/2003 SUN" or "20.04.2003 SUN"
 */
export function formatHPDateDisplay(d: HPDate, format: DateFormat, shortYear = false): string {
  const mm = String(d.month).padStart(2, '0');
  const dd = String(d.day).padStart(2, '0');
  const yyyy = shortYear ? String(d.year % 100).padStart(2, '0') : String(d.year).padStart(4, '0');
  const dow = dayOfWeekName(d);
  if (format === 'MDY') {
    return `${mm}/${dd}/${yyyy} ${dow}`;
  }
  return `${dd}.${mm}.${yyyy} ${dow}`;
}

/**
 * Actual days between d1 and d2 (d2 - d1).
 */
export function actualDaysBetween(d1: HPDate, d2: HPDate): number {
  return dateToJDN(d2) - dateToJDN(d1);
}

/**
 * 360-day calendar (SIA / US 30/360) days between d1 and d2.
 */
export function days360Between(d1: HPDate, d2: HPDate): number {
  let dd1 = d1.day;
  let dd2 = d2.day;
  if (dd1 === 31) dd1 = 30;
  if (dd2 === 31 && dd1 === 30) dd2 = 30;
  return (d2.year - d1.year) * 360 + (d2.month - d1.month) * 30 + (dd2 - dd1);
}

/**
 * 365-day calendar days between d1 and d2 (ignoring Feb 29).
 * Matches HP 17bII+ manual p. 151: Apr 20, 2003 to Aug 2, 2040 -> 13,609 days.
 */
export function days365Between(d1: HPDate, d2: HPDate): number {
  const actual = actualDaysBetween(d1, d2);
  if (actual === 0) return 0;

  const sign = actual > 0 ? 1 : -1;
  const start = sign > 0 ? d1 : d2;
  const end = sign > 0 ? d2 : d1;

  // Count how many Feb 29 dates fall strictly in (start, end]
  let leapDays = 0;
  const jdnStart = dateToJDN(start);
  const jdnEnd = dateToJDN(end);
  for (let y = start.year; y <= end.year; y++) {
    if (isLeapYear(y)) {
      const feb29 = dateToJDN({ year: y, month: 2, day: 29 });
      if (feb29 > jdnStart && feb29 <= jdnEnd) {
        leapDays++;
      }
    }
  }
  return sign * (Math.abs(actual) - leapDays);
}

/**
 * Add n actual days to an HPDate.
 */
export function addDays(d: HPDate, n: number): HPDate {
  const res = jdnToDate(dateToJDN(d) + Math.round(n));
  if (!isValidHPDate(res)) {
    throw new Error('INVALID DATE');
  }
  return res;
}

/**
 * Compare two HPDates: -1 if a < b, 0 if equal, 1 if a > b.
 */
export function compareDates(a: HPDate, b: HPDate): number {
  const ja = dateToJDN(a);
  const jb = dateToJDN(b);
  return ja < jb ? -1 : ja > jb ? 1 : 0;
}

/**
 * Add or subtract months with SIA end-of-month bond rule.
 */
export function shiftBondMonths(base: HPDate, monthsDelta: number, endOfMonthRule: boolean): HPDate {
  const totalMonths = base.year * 12 + (base.month - 1) + monthsDelta;
  const year = Math.floor(totalMonths / 12);
  const month = ((totalMonths % 12) + 12) % 12 + 1;
  const maxDay = daysInMonth(year, month);
  const day = endOfMonthRule ? maxDay : Math.min(base.day, maxDay);
  return { year, month, day };
}

import { toHP12 } from './decimal';
import type { CurveModel } from './types';

// ======================== 1-Variable Statistics ========================

export function sumTotal(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  return toHP12(items.reduce((a, b) => a + b, 0));
}

export function sumMean(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  return toHP12(items.reduce((a, b) => a + b, 0) / items.length);
}

export function sumMedian(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  const sorted = [...items].sort((a, b) => a - b);
  const n = sorted.length;
  if (n % 2 === 1) {
    return toHP12(sorted[(n - 1) / 2]);
  }
  return toHP12((sorted[n / 2 - 1] + sorted[n / 2]) / 2);
}

export function sumStdev(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  if (items.length < 2) throw new Error('INSUFFICIENT DATA');
  const mean = items.reduce((a, b) => a + b, 0) / items.length;
  const sumSq = items.reduce((acc, x) => acc + (x - mean) * (x - mean), 0);
  return toHP12(Math.sqrt(sumSq / (items.length - 1)));
}

export function sumMin(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  return toHP12(Math.min(...items));
}

export function sumMax(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  return toHP12(Math.max(...items));
}

export function sumRange(items: number[]): number {
  if (items.length === 0) throw new Error('EMPTY LIST');
  return toHP12(Math.max(...items) - Math.min(...items));
}

// ======================== 2-Variable Statistics & Forecasting ========================

export interface RegressionResult {
  m: number;
  b: number;
  corr: number;
}

function validateTwoLists(xs: number[], ys: number[]): void {
  if (xs.length === 0 || ys.length === 0) throw new Error('EMPTY LIST');
  if (xs.length !== ys.length) throw new Error('UNEQUAL LIST LENGTHS');
}

export function computeRegression(
  xs: number[],
  ys: number[],
  model: CurveModel
): RegressionResult {
  validateTwoLists(xs, ys);
  const n = xs.length;
  if (n < 2) throw new Error('INSUFFICIENT DATA');

  const tx: number[] = [];
  const ty: number[] = [];

  for (let i = 0; i < n; i++) {
    let xi = xs[i];
    let yi = ys[i];
    if (model === 'LOG' || model === 'PWR') {
      if (xi < 0) throw new Error('ERROR: LOGARITHM(NEG)');
      if (xi === 0) throw new Error('ERROR: LOGARITHM(0)');
      xi = Math.log(xi);
    }
    if (model === 'EXP' || model === 'PWR') {
      if (yi < 0) throw new Error('ERROR: LOGARITHM(NEG)');
      if (yi === 0) throw new Error('ERROR: LOGARITHM(0)');
      yi = Math.log(yi);
    }
    tx.push(xi);
    ty.push(yi);
  }

  const meanX = tx.reduce((a, v) => a + v, 0) / n;
  const meanY = ty.reduce((a, v) => a + v, 0) / n;

  let sx2 = 0;
  let sy2 = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    const dx = tx[i] - meanX;
    const dy = ty[i] - meanY;
    sx2 += dx * dx;
    sy2 += dy * dy;
    sxy += dx * dy;
  }

  if (sx2 === 0) throw new Error('INSUFFICIENT DATA');

  const m = sxy / sx2;
  const bRaw = meanY - m * meanX;
  const b = model === 'EXP' || model === 'PWR' ? Math.exp(bRaw) : bRaw;
  const corr = sy2 === 0 ? 1 : sxy / Math.sqrt(sx2 * sy2);

  return {
    m: toHP12(m),
    b: toHP12(b),
    corr: toHP12(corr),
  };
}

export function forecastY(xs: number[], ys: number[], model: CurveModel, x: number): number {
  const { m, b } = computeRegression(xs, ys, model);
  switch (model) {
    case 'LIN':
      return toHP12(b + m * x);
    case 'EXP':
      return toHP12(b * Math.exp(m * x));
    case 'LOG':
      if (x < 0) throw new Error('ERROR: LOGARITHM(NEG)');
      if (x === 0) throw new Error('ERROR: LOGARITHM(0)');
      return toHP12(b + m * Math.log(x));
    case 'PWR':
      if (x <= 0 && !Number.isInteger(m)) throw new Error('ERROR: NEG^NONINTEGER');
      return toHP12(b * Math.pow(x, m));
  }
}

export function forecastX(xs: number[], ys: number[], model: CurveModel, y: number): number {
  const { m, b } = computeRegression(xs, ys, model);
  if (m === 0) throw new Error('INPUTS CAUSED ÷0');
  switch (model) {
    case 'LIN':
      return toHP12((y - b) / m);
    case 'EXP':
      if (y / b <= 0) throw new Error('ERROR: LOGARITHM(NEG)');
      return toHP12(Math.log(y / b) / m);
    case 'LOG':
      return toHP12(Math.exp((y - b) / m));
    case 'PWR':
      if (y / b <= 0) throw new Error('NO SOLUTION');
      return toHP12(Math.pow(y / b, 1 / m));
  }
}

export function weightedMean(xs: number[], weights: number[]): number {
  validateTwoLists(xs, weights);
  const sumW = weights.reduce((a, w) => a + w, 0);
  if (sumW === 0) throw new Error('INPUTS CAUSED ÷0');
  const sumWX = xs.reduce((acc, x, i) => acc + x * weights[i], 0);
  return toHP12(sumWX / sumW);
}

export function groupedStdev(xs: number[], freqs: number[]): number {
  validateTwoLists(xs, freqs);
  if (freqs.some((f) => f < 0)) throw new Error('ERROR: SQRT(NEG)');
  const sumF = freqs.reduce((a, f) => a + f, 0);
  if (sumF <= 1) throw new Error('INSUFFICIENT DATA');
  const wMean = xs.reduce((acc, x, i) => acc + x * freqs[i], 0) / sumF;
  const sumFX2 = xs.reduce((acc, x, i) => acc + freqs[i] * x * x, 0);
  const variance = (sumFX2 - sumF * wMean * wMean) / (sumF - 1);
  if (variance < 0 && Math.abs(variance) < 1e-12) return 0;
  if (variance < 0) throw new Error('ERROR: SQRT(NEG)');
  return toHP12(Math.sqrt(variance));
}

export function summationStats(xs: number[], ys: number[]) {
  validateTwoLists(xs, ys);
  let sumX = 0;
  let sumY = 0;
  let sumX2 = 0;
  let sumY2 = 0;
  let sumXY = 0;
  for (let i = 0; i < xs.length; i++) {
    sumX += xs[i];
    sumY += ys[i];
    sumX2 += xs[i] * xs[i];
    sumY2 += ys[i] * ys[i];
    sumXY += xs[i] * ys[i];
  }
  return {
    size: xs.length,
    sumX: toHP12(sumX),
    sumY: toHP12(sumY),
    sumX2: toHP12(sumX2),
    sumY2: toHP12(sumY2),
    sumXY: toHP12(sumXY),
  };
}

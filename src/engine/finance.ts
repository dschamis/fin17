import { hpRoundFixed, toHP12 } from './decimal';
import {
  actualDaysBetween,
  compareDates,
  days360Between,
  daysInMonth,
  HPDate,
  parseHPDateNumber,
  shiftBondMonths,
} from './dates';
import type {
  BondState,
  CfloList,
  DateFormat,
  DeprcState,
  DisplayMode,
  IcnvState,
  TvmState,
} from './types';

// ======================== Actuarial Functions ========================

export function spfv(iPct: number, n: number): number {
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  return Math.pow(1 + r, n);
}

export function sppv(iPct: number, n: number): number {
  return 1 / spfv(iPct, n);
}

export function usfv(iPct: number, n: number): number {
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  if (Math.abs(r) < 1e-13) return n;
  return (Math.pow(1 + r, n) - 1) / r;
}

export function uspv(iPct: number, n: number): number {
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  if (Math.abs(r) < 1e-13) return n;
  return (1 - Math.pow(1 + r, -n)) / r;
}

// ======================== Root Finder (Brent / Secant) ========================

export function brentRoot(
  fn: (x: number) => number,
  a: number,
  b: number,
  tol = 1e-13,
  maxIter = 200
): number | null {
  let fa = fn(a);
  let fb = fn(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) return null;
  if (Math.abs(fa) < 1e-15) return a;
  if (Math.abs(fb) < 1e-15) return b;
  if (fa * fb > 0) return null;

  let c = a;
  let fc = fa;
  let d = b - a;
  let e = d;

  for (let iter = 0; iter < maxIter; iter++) {
    if (fb * fc > 0) {
      c = a;
      fc = fa;
      d = b - a;
      e = d;
    }
    if (Math.abs(fc) < Math.abs(fb)) {
      a = b;
      b = c;
      c = a;
      fa = fb;
      fb = fc;
      fc = fa;
    }
    const tol1 = 2 * Number.EPSILON * Math.abs(b) + 0.5 * tol;
    const xm = 0.5 * (c - b);
    if (Math.abs(xm) <= tol1 || fb === 0) {
      return b;
    }
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p: number;
      let q: number;
      if (a === c) {
        p = 2 * xm * s;
        q = 1 - s;
      } else {
        const q0 = fa / fc;
        const r0 = fb / fc;
        p = s * (2 * xm * q0 * (q0 - r0) - (b - a) * (r0 - 1));
        q = (q0 - 1) * (r0 - 1) * (s - 1);
      }
      if (p > 0) q = -q;
      p = Math.abs(p);
      if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) {
        e = d;
        d = p / q;
      } else {
        d = xm;
        e = d;
      }
    } else {
      d = xm;
      e = d;
    }
    a = b;
    fa = fb;
    if (Math.abs(d) > tol1) {
      b += d;
    } else {
      b += xm > 0 ? tol1 : -tol1;
    }
    fb = fn(b);
    if (!Number.isFinite(fb)) return null;
  }
  return b;
}

// ======================== Time Value of Money (TVM) ========================

function tvmResidual(
  n: number,
  iPct: number,
  pv: number,
  pmt: number,
  fv: number,
  beginMode: boolean
): number {
  const s = beginMode ? 1 : 0;
  const r = iPct / 100;
  if (r <= -1) return NaN;
  if (Math.abs(r) < 1e-13) {
    return pv + pmt * n + fv;
  }
  const u = (1 - Math.pow(1 + r, -n)) / r;
  const sp = Math.pow(1 + r, -n);
  return pv + (1 + r * s) * pmt * u + fv * sp;
}

export function solveTvmPV(tvm: TvmState): number {
  const iPct = tvm.iYr / tvm.pYr;
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  const s = tvm.beginMode ? 1 : 0;
  const pv = -((1 + r * s) * tvm.pmt * uspv(iPct, tvm.n) + tvm.fv * sppv(iPct, tvm.n));
  return toHP12(pv);
}

export function solveTvmFV(tvm: TvmState): number {
  const iPct = tvm.iYr / tvm.pYr;
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  const s = tvm.beginMode ? 1 : 0;
  const fv = -(tvm.pv * spfv(iPct, tvm.n) + (1 + r * s) * tvm.pmt * usfv(iPct, tvm.n));
  return toHP12(fv);
}

export function solveTvmPMT(tvm: TvmState): number {
  const iPct = tvm.iYr / tvm.pYr;
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  const s = tvm.beginMode ? 1 : 0;
  const denom = (1 + r * s) * uspv(iPct, tvm.n);
  if (Math.abs(denom) < 1e-15) throw new Error('INPUTS CAUSED ÷0');
  const pmt = -(tvm.pv + tvm.fv * sppv(iPct, tvm.n)) / denom;
  return toHP12(pmt);
}

export function solveTvmN(tvm: TvmState): number {
  const iPct = tvm.iYr / tvm.pYr;
  const r = iPct / 100;
  if (r <= -1) throw new Error('INTEREST <= -100%');
  const s = tvm.beginMode ? 1 : 0;
  if (Math.abs(r) < 1e-13) {
    if (Math.abs(tvm.pmt) < 1e-15) throw new Error('NO SOLUTION');
    return toHP12(-(tvm.pv + tvm.fv) / tvm.pmt);
  }
  const c = (tvm.pmt * (1 + r * s)) / r;
  const num = c - tvm.fv;
  const den = tvm.pv + c;
  if (den === 0 || num / den <= 0) {
    throw new Error('NO SOLUTION');
  }
  const n = Math.log(num / den) / Math.log(1 + r);
  if (!Number.isFinite(n)) throw new Error('NO SOLUTION');
  return toHP12(n);
}

export function solveTvmIYr(tvm: TvmState): number {
  if (tvm.n <= 0.99999 || tvm.n >= 1e10) {
    throw new Error('INVALID N');
  }
  const { n, pv, pmt, fv, pYr, beginMode } = tvm;

  // Special case: PMT = 0 -> direct closed-form solution
  if (pmt === 0) {
    if (pv === 0 || fv === 0 || (pv > 0 && fv > 0) || (pv < 0 && fv < 0)) {
      throw new Error('NO SOLUTION');
    }
    const r = Math.pow(-fv / pv, 1 / n) - 1;
    if (!Number.isFinite(r) || r <= -1) throw new Error('NO SOLUTION');
    return toHP12(r * 100 * pYr);
  }

  // Check sign convention: cannot all have same non-zero sign
  const vals = [pv, pmt, fv].filter((v) => v !== 0);
  if (vals.length < 2) throw new Error('NO SOLUTION');
  const allPos = vals.every((v) => v > 0);
  const allNeg = vals.every((v) => v < 0);
  if (allPos || allNeg) throw new Error('NO SOLUTION');

  const f = (r: number) => tvmResidual(n, r * 100, pv, pmt, fv, beginMode);

  // Check r = 0 directly
  if (Math.abs(f(0)) < 1e-13) return 0;

  // Search grid across realistic and wide interest rate brackets (-0.9999 to 1000)
  const grid = [
    -0.9999, -0.99, -0.95, -0.8, -0.5, -0.25, -0.1, -0.05, -0.02, -0.01, -0.005, -0.001, -1e-5,
    0, 1e-5, 0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 50, 200, 1000,
  ];

  // Prefer positive rate first if bracketed, otherwise negative
  const posBrackets: [number, number][] = [];
  const negBrackets: [number, number][] = [];

  for (let k = 0; k < grid.length - 1; k++) {
    const x1 = grid[k];
    const x2 = grid[k + 1];
    const y1 = f(x1);
    const y2 = f(x2);
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) continue;
    if (y1 === 0) return toHP12(x1 * 100 * pYr);
    if (y1 * y2 <= 0) {
      if (x2 > 0) posBrackets.push([x1, x2]);
      else negBrackets.push([x1, x2]);
    }
  }

  const ordered = [...posBrackets, ...negBrackets];
  for (const [lo, hi] of ordered) {
    const root = brentRoot(f, lo, hi, 1e-14, 200);
    if (root !== null && Number.isFinite(root) && root > -1) {
      return toHP12(root * 100 * pYr);
    }
  }

  throw new Error('MANY OR NO SOLUTIONS');
}

// ======================== Amortization (AMRT) ========================

export interface AmrtStepResult {
  start: number;
  end: number;
  interest: number;
  principal: number;
  balance: number;
}

function roundForDisplay(val: number, displayMode: DisplayMode): number {
  if (displayMode.type === 'FIX') {
    return hpRoundFixed(val, displayMode.digits);
  }
  return toHP12(val);
}

/**
 * Compute amortization for a block of `count` payments starting after `prevEnd`.
 * Matches Appendix B (pages 247-248) and Manual p. 80-83 exactly!
 */
export function computeAmortization(
  tvm: TvmState,
  count: number,
  displayMode: DisplayMode,
  prevEnd: number,
  prevBal: number
): AmrtStepResult {
  if (!Number.isInteger(count) || count < 1 || count > 1200) {
    throw new Error('INVALID INPUT');
  }
  const i = tvm.iYr / (tvm.pYr * 100);
  const pmtRounded = roundForDisplay(tvm.pmt, displayMode);
  let bal = prevEnd === 0 ? roundForDisplay(tvm.pv, displayMode) : prevBal;

  let sumInt = 0;
  let sumPrin = 0;

  for (let step = 1; step <= count; step++) {
    const paymentNum = prevEnd + step;
    let intPrime: number;
    if (tvm.beginMode && paymentNum === 1) {
      intPrime = 0;
    } else {
      intPrime = roundForDisplay(bal * i, displayMode);
    }
    const intSigned = -intPrime; // matches sign of PMT when PV & PMT have opposite signs
    const prin = roundForDisplay(pmtRounded + intPrime, displayMode);
    bal = roundForDisplay(bal + prin, displayMode);
    sumInt = roundForDisplay(sumInt + intSigned, displayMode);
    sumPrin = roundForDisplay(sumPrin + prin, displayMode);
  }

  return {
    start: prevEnd + 1,
    end: prevEnd + count,
    interest: sumInt,
    principal: sumPrin,
    balance: bal,
  };
}

// ======================== Interest Conversions (ICNV) ========================

export function icnvPerEff(icnv: IcnvState): number {
  if (icnv.p <= 0) throw new Error('INPUTS CAUSED ÷0');
  if (icnv.nom / icnv.p <= -100) throw new Error('INTEREST <= -100%');
  const eff = (Math.pow(1 + icnv.nom / (100 * icnv.p), icnv.p) - 1) * 100;
  return toHP12(eff);
}

export function icnvPerNom(icnv: IcnvState): number {
  if (icnv.p <= 0) throw new Error('INPUTS CAUSED ÷0');
  if (icnv.eff <= -100) throw new Error('INTEREST <= -100%');
  const nom = (Math.pow(1 + icnv.eff / 100, 1 / icnv.p) - 1) * icnv.p * 100;
  return toHP12(nom);
}

export function icnvContEff(icnv: IcnvState): number {
  const eff = (Math.exp(icnv.nom / 100) - 1) * 100;
  return toHP12(eff);
}

export function icnvContNom(icnv: IcnvState): number {
  if (icnv.eff <= -100) throw new Error('INTEREST <= -100%');
  const nom = Math.log(1 + icnv.eff / 100) * 100;
  return toHP12(nom);
}

// ======================== Cash Flows (CFLO) ========================

export function cfloTotal(list: CfloList): number {
  if (list.initial === null && list.flows.length === 0) {
    throw new Error('EMPTY LIST');
  }
  let sum = list.initial ?? 0;
  for (const f of list.flows) {
    sum += f.amount * f.times;
  }
  return toHP12(sum);
}

export function cfloTotalPeriods(list: CfloList): number {
  return list.flows.reduce((acc, f) => acc + f.times, 0);
}

export function cfloNpv(list: CfloList, iPct: number): number {
  if (list.initial === null && list.flows.length === 0) {
    throw new Error('EMPTY LIST');
  }
  if (iPct <= -100) throw new Error('INTEREST <= -100%');
  let npv = list.initial ?? 0;
  let priorPeriods = 0;
  for (const f of list.flows) {
    npv += f.amount * uspv(iPct, f.times) * sppv(iPct, priorPeriods);
    priorPeriods += f.times;
  }
  return toHP12(npv);
}

export function cfloNfv(list: CfloList, iPct: number): number {
  const npv = cfloNpv(list, iPct);
  const totalN = cfloTotalPeriods(list);
  return toHP12(npv * spfv(iPct, totalN));
}

export function cfloNus(list: CfloList, iPct: number): number {
  const npv = cfloNpv(list, iPct);
  const totalN = cfloTotalPeriods(list);
  if (totalN === 0) throw new Error('INPUTS CAUSED ÷0');
  const denom = uspv(iPct, totalN);
  if (Math.abs(denom) < 1e-15) throw new Error('INPUTS CAUSED ÷0');
  return toHP12(npv / denom);
}

export interface IrrOutcome {
  value: number | null;
  status: 'FOUND' | 'POS_EXISTS' | 'MANY_OR_NO' | 'NO_SOLUTION';
}

export function cfloIrr(list: CfloList, guessPct: number | null = null): IrrOutcome {
  if (list.initial === null && list.flows.length === 0) {
    throw new Error('EMPTY LIST');
  }

  // Build expanded sign sequence to count sign changes
  const allFlows: number[] = [];
  if (list.initial !== null) allFlows.push(list.initial);
  for (const f of list.flows) {
    if (f.amount !== 0) allFlows.push(f.amount);
  }
  const nonZero = allFlows.filter((v) => v !== 0);
  const hasPos = nonZero.some((v) => v > 0);
  const hasNeg = nonZero.some((v) => v < 0);
  if (!hasPos || !hasNeg) {
    return { value: null, status: 'NO_SOLUTION' };
  }

  let signChanges = 0;
  for (let k = 1; k < nonZero.length; k++) {
    if ((nonZero[k - 1] > 0 && nonZero[k] < 0) || (nonZero[k - 1] < 0 && nonZero[k] > 0)) {
      signChanges++;
    }
  }

  const evalNpv = (iPct: number): number => {
    if (iPct <= -100) return NaN;
    let npv = list.initial ?? 0;
    let prior = 0;
    for (const f of list.flows) {
      npv += f.amount * uspv(iPct, f.times) * sppv(iPct, prior);
      prior += f.times;
    }
    return npv;
  };

  // If user supplied a guess, run secant/Newton from guess first
  if (guessPct !== null) {
    if (guessPct <= -100) throw new Error('INTEREST <= -100%');
    let x0 = guessPct;
    let x1 = guessPct === 0 ? 1 : guessPct * 1.05 + 0.1;
    let f0 = evalNpv(x0);
    let f1 = evalNpv(x1);
    for (let iter = 0; iter < 150; iter++) {
      if (Math.abs(f1) < 1e-11) return { value: toHP12(x1), status: 'FOUND' };
      const denom = f1 - f0;
      if (!Number.isFinite(denom) || Math.abs(denom) < 1e-18) break;
      let x2 = x1 - (f1 * (x1 - x0)) / denom;
      if (x2 <= -99.9999) x2 = (x1 - 99.9999) / 2;
      if (x2 > 1e6) x2 = 1e6;
      const f2 = evalNpv(x2);
      if (!Number.isFinite(f2)) break;
      x0 = x1;
      f0 = f1;
      x1 = x2;
      f1 = f2;
      if (Math.abs(x1 - x0) < 1e-12 && Math.abs(f1) < 1e-7) {
        return { value: toHP12(x1), status: 'FOUND' };
      }
    }
  }

  // Scan brackets
  const grid = [
    -99.99, -99, -95, -90, -80, -60, -40, -25, -15, -10, -5, -2, -1, -0.1,
    0, 0.1, 0.5, 1, 2, 3, 5, 7, 10, 15, 20, 30, 50, 75, 100, 150, 250, 500, 1000, 5000,
  ];
  const roots: number[] = [];
  for (let k = 0; k < grid.length - 1; k++) {
    const a = grid[k];
    const b = grid[k + 1];
    const fa = evalNpv(a);
    const fb = evalNpv(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
    if (Math.abs(fa) < 1e-12) {
      if (!roots.some((r) => Math.abs(r - a) < 1e-6)) roots.push(a);
      continue;
    }
    if (fa * fb < 0) {
      const r = brentRoot(evalNpv, a, b, 1e-13, 200);
      if (r !== null && !roots.some((existing) => Math.abs(existing - r) < 1e-6)) {
        roots.push(r);
      }
    }
  }

  if (roots.length === 0) {
    return { value: null, status: signChanges > 1 ? 'MANY_OR_NO' : 'NO_SOLUTION' };
  }

  if (signChanges > 1 && roots.length > 1 && guessPct === null) {
    return { value: null, status: 'MANY_OR_NO' };
  }

  // Prefer positive root if unique positive exists
  const posRoots = roots.filter((r) => r >= 0);
  if (posRoots.length === 1) {
    return { value: toHP12(posRoots[0]), status: 'FOUND' };
  }
  if (posRoots.length > 1 && guessPct === null) {
    return { value: null, status: 'MANY_OR_NO' };
  }

  return { value: toHP12(roots[0]), status: 'FOUND' };
}

// ======================== Bonds (BOND) ========================

interface BondScheduleParams {
  A: number;
  E: number;
  DSC: number;
  M: number;
  N: number;
}

function computeBondSchedule(bond: BondState, dateFormat: DateFormat): BondScheduleParams {
  const settDate = parseHPDateNumber(bond.sett, dateFormat);
  const matDate = parseHPDateNumber(bond.mat, dateFormat);
  if (compareDates(settDate, matDate) >= 0) {
    throw new Error('INVALID DATE');
  }

  const M = bond.period === 'SEMI' ? 2 : 1;
  const stepMonths = 12 / M;

  // SIA end-of-month convention (Manual p. 250)
  const matIsEndOfMonth = matDate.day === daysInMonth(matDate.year, matDate.month);
  const matIsAug29or30Semi = M === 2 && matDate.month === 8 && (matDate.day === 29 || matDate.day === 30);
  const eom = matIsEndOfMonth;

  // Walk backwards from maturity date in coupon steps until <= settDate
  let N = 0;
  let nextCpn: HPDate = matDate;
  let prevCpn: HPDate = matDate;

  while (compareDates(prevCpn, settDate) > 0) {
    N++;
    nextCpn = prevCpn;
    const rawPrev = shiftBondMonths(matDate, -N * stepMonths, eom);
    if (matIsAug29or30Semi && rawPrev.month === 2) {
      prevCpn = { ...rawPrev, day: daysInMonth(rawPrev.year, 2) };
    } else {
      prevCpn = rawPrev;
    }
    if (N > 2000) throw new Error('INVALID DATE');
  }

  // Now prevCpn <= settDate < nextCpn, and N is number of coupon periods remaining
  let E: number;
  let A: number;
  let DSC: number;

  if (bond.calendar === '360') {
    E = 360 / M; // 180 for semi-annual, 360 for annual
    A = days360Between(prevCpn, settDate);
    if (A < 0) A = 0;
    if (A > E) A = E;
    DSC = E - A;
  } else {
    E = actualDaysBetween(prevCpn, nextCpn);
    A = actualDaysBetween(prevCpn, settDate);
    DSC = actualDaysBetween(settDate, nextCpn);
  }

  return { A, E, DSC, M, N };
}

export function bondAccruedInterest(bond: BondState, dateFormat: DateFormat): number {
  const { A, E, M } = computeBondSchedule(bond, dateFormat);
  return toHP12((A / E) * (bond.cpn / M));
}

export function bondPriceFromYield(bond: BondState, yldPct: number, dateFormat: DateFormat): number {
  const { A, E, DSC, M, N } = computeBondSchedule(bond, dateFormat);
  const Y = yldPct / 100;
  const cpnPerPeriod = bond.cpn / M;
  const accru = (A / E) * cpnPerPeriod;

  if (N <= 1) {
    const denom = 1 + (DSC / E) * (Y / M);
    if (Math.abs(denom) < 1e-15) throw new Error('INPUTS CAUSED ÷0');
    return toHP12((bond.call + cpnPerPeriod) / denom - accru);
  }

  const base = 1 + Y / M;
  if (base <= 0) throw new Error('INTEREST <= -100%');

  const dscFrac = DSC / E;
  let pv = bond.call / Math.pow(base, N - 1 + dscFrac);
  for (let k = 1; k <= N; k++) {
    pv += cpnPerPeriod / Math.pow(base, k - 1 + dscFrac);
  }
  return toHP12(pv - accru);
}

export function bondYieldFromPrice(bond: BondState, targetPrice: number, dateFormat: DateFormat): number {
  if (targetPrice <= 0) throw new Error('NO SOLUTION');
  const { A, E, DSC, M, N } = computeBondSchedule(bond, dateFormat);
  const cpnPerPeriod = bond.cpn / M;
  const accru = (A / E) * cpnPerPeriod;

  if (N <= 1) {
    const fullPrice = targetPrice + accru;
    if (fullPrice <= 0 || DSC === 0) throw new Error('NO SOLUTION');
    const y = (((bond.call + cpnPerPeriod) / fullPrice - 1) * M * E) / DSC;
    return toHP12(y * 100);
  }

  const f = (yldPct: number) => {
    const base = 1 + yldPct / (100 * M);
    if (base <= 1e-9) return NaN;
    const dscFrac = DSC / E;
    let pv = bond.call / Math.pow(base, N - 1 + dscFrac);
    for (let k = 1; k <= N; k++) {
      pv += cpnPerPeriod / Math.pow(base, k - 1 + dscFrac);
    }
    return pv - accru - targetPrice;
  };

  // Price is strictly decreasing with yield -> bracket cleanly
  const grid = [-90, -50, -20, -10, -5, 0, 2, 5, 8, 12, 20, 40, 80, 150, 300, 1000];
  for (let k = 0; k < grid.length - 1; k++) {
    const lo = grid[k];
    const hi = grid[k + 1];
    const flo = f(lo);
    const fhi = f(hi);
    if (!Number.isFinite(flo) || !Number.isFinite(fhi)) continue;
    if (flo * fhi <= 0) {
      const root = brentRoot(f, lo, hi, 1e-13, 200);
      if (root !== null) return toHP12(root);
    }
  }
  throw new Error('NO SOLUTION');
}

// ======================== Depreciation (DEPRC) ========================

export interface DeprcResult {
  depreciation: number;
  rdv: number;
}

export function deprcACRS(d: DeprcState): number {
  return toHP12((d.acrsPct / 100) * d.basis);
}

export function deprcSL(d: DeprcState, displayMode: DisplayMode): DeprcResult {
  if (d.life <= 0) throw new Error('INPUTS CAUSED ÷0');
  if (d.yr < 1 || d.yr > d.life || !Number.isInteger(d.yr)) throw new Error('INVALID INPUT');
  const depreciable = Math.max(0, d.basis - d.salv);
  const sl = roundForDisplay(depreciable / d.life, displayMode);
  const rdv = Math.max(0, roundForDisplay(depreciable - d.yr * sl, displayMode));
  return { depreciation: sl, rdv };
}

export function deprcSOYD(d: DeprcState, displayMode: DisplayMode): DeprcResult {
  if (d.life <= 0) throw new Error('INPUTS CAUSED ÷0');
  if (d.yr < 1 || d.yr > d.life || !Number.isInteger(d.yr)) throw new Error('INVALID INPUT');
  const depreciable = Math.max(0, d.basis - d.salv);
  const sumDigits = (d.life * (d.life + 1)) / 2;
  let acc = 0;
  let dep = 0;
  for (let y = 1; y <= d.yr; y++) {
    dep = roundForDisplay((depreciable * (d.life - y + 1)) / sumDigits, displayMode);
    acc = roundForDisplay(acc + dep, displayMode);
  }
  const rdv = Math.max(0, roundForDisplay(depreciable - acc, displayMode));
  return { depreciation: dep, rdv };
}

export function deprcDB(d: DeprcState, displayMode: DisplayMode): DeprcResult {
  if (d.life <= 0) throw new Error('INPUTS CAUSED ÷0');
  if (d.yr < 1 || d.yr > d.life || !Number.isInteger(d.yr)) throw new Error('INVALID INPUT');
  const rate = (d.factPct / 100) / d.life;
  const depreciable = Math.max(0, d.basis - d.salv);
  let rdv = depreciable;
  let bookVal = d.basis;
  let dep = 0;

  for (let y = 1; y <= d.yr; y++) {
    if (y === d.life) {
      // Manual p. 251: For the last year of depreciation, DB equals remaining depreciable value
      dep = rdv;
    } else {
      const raw = roundForDisplay(bookVal * rate, displayMode);
      dep = Math.min(rdv, raw);
    }
    bookVal = roundForDisplay(bookVal - dep, displayMode);
    rdv = Math.max(0, roundForDisplay(rdv - dep, displayMode));
  }
  return { depreciation: dep, rdv };
}

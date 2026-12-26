import { describe, expect, it } from 'vitest';
import {
  applyLiveCurrxRate,
  createInitialState,
  getLcdView,
  migrateCurrxLegacyCodes,
  pressKey,
  upsertSolverEquation,
} from '../calculator';
import { computeCrossRate } from '../fxRates';
import type { CalculatorState, PhysicalKey } from '../types';

function seq(s: CalculatorState, keys: PhysicalKey[]): CalculatorState {
  return keys.reduce((acc, k) => pressKey(acc, k), s);
}

function typeNum(s: CalculatorState, numStr: string): CalculatorState {
  let cur = s;
  for (const ch of numStr) {
    if (ch === '-') {
      cur = pressKey(cur, 'CHS');
    } else if (ch === '.') {
      cur = pressKey(cur, 'DOT');
    } else {
      cur = pressKey(cur, ch as PhysicalKey);
    }
  }
  return cur;
}

describe('HP 17bII+ Owner Manual Verification Suite', () => {
  it('Ch. 1 & 2: ALG arithmetic, chain calculations, parentheses, %, math, registers, LAST', () => {
    let s = createInitialState();

    // p. 21: 21.1 + 23.8 = 44.90
    s = typeNum(s, '21.1');
    s = pressKey(s, 'ADD');
    s = typeNum(s, '23.8');
    s = pressKey(s, 'EQ');
    expect(getLcdView(s).line1).toBe('44.90');

    // p. 21: Left-to-right 65 + 12 ÷ 3.5 = 22.00
    s = typeNum(s, '65');
    s = pressKey(s, 'ADD');
    s = typeNum(s, '12');
    s = pressKey(s, 'DIV');
    s = typeNum(s, '3.5');
    s = pressKey(s, 'EQ');
    expect(getLcdView(s).line1).toBe('22.00');

    // p. 22: Parentheses 65 + ( 12 ÷ 3.5 ) = 68.43
    s = typeNum(s, '65');
    s = seq(s, ['ADD', 'LPAREN']);
    s = typeNum(s, '12');
    s = pressKey(s, 'DIV');
    s = typeNum(s, '3.5');
    s = seq(s, ['RPAREN', 'EQ']);
    expect(getLcdView(s).line1).toBe('68.43');

    // p. 39: 30 ÷ ( 85 - 12 ) × 9 = 3.70
    s = typeNum(s, '30');
    s = seq(s, ['DIV', 'LPAREN']);
    s = typeNum(s, '85');
    s = pressKey(s, 'SUB');
    s = typeNum(s, '12');
    s = seq(s, ['RPAREN', 'MUL']);
    s = typeNum(s, '9');
    s = pressKey(s, 'EQ');
    expect(getLcdView(s).line1).toBe('3.70');

    // p. 40: Simple interest with % key: 1250 + 7 % = 1,337.50
    s = typeNum(s, '1250');
    s = pressKey(s, 'ADD');
    s = typeNum(s, '7');
    s = seq(s, ['PCT', 'EQ']);
    expect(getLcdView(s).line1).toBe('1,337.50');

    // p. 41: Cube root of 125 -> 5.00
    s = typeNum(s, '125');
    s = seq(s, ['SHIFT', 'MUL']); // y^x
    s = typeNum(s, '3');
    s = seq(s, ['SHIFT', 'DIV', 'EQ']); // 1/x =
    expect(getLcdView(s).line1).toBe('5.00');

    // p. 42: MATH menu 10^2.5 = 316.23 and 4! = 24.00
    s = typeNum(s, '2.5');
    s = seq(s, ['SHIFT', 'PCT', 'M1']); // MATH -> 10^X
    expect(getLcdView(s).line1).toBe('316.23');
    s = typeNum(s, '4');
    s = pressKey(s, 'M4'); // N!
    expect(getLcdView(s).line1).toBe('24.00');
    s = pressKey(s, 'EXIT');

    // p. 46: Register arithmetic 45.7 STO 3, 2.5 STO × 3, RCL 3 -> 114.25
    s = typeNum(s, '45.7');
    s = seq(s, ['STO', '3']);
    s = typeNum(s, '2.5');
    s = seq(s, ['STO', 'MUL', '3', 'RCL', '3']);
    expect(getLcdView(s).line1).toBe('114.25');
  });

  it('Ch. 3: BUS menus (%CHG, %TOTL, MU%C, MU%P shared variables)', () => {
    let s = createInitialState();

    // p. 51: %CHG 90000 -> 95000 = 5.56%; 12% -> 100,800.00
    s = seq(s, ['M1', 'M0']); // BUS -> %CHG
    s = pressKey(typeNum(s, '90000'), 'M0'); // OLD
    s = pressKey(typeNum(s, '95000'), 'M1'); // NEW
    s = pressKey(s, 'M2'); // %CH
    expect(getLcdView(s).line1).toBe('%CHANGE=5.56');
    s = pressKey(typeNum(s, '12'), 'M2');
    s = pressKey(s, 'M1');
    expect(getLcdView(s).line1).toBe('NEW=100,800.00');

    // p. 51: %TOTL 23457 / 67584 = 34.71%
    s = seq(s, ['EXIT', 'M1']); // %TOTL
    s = pressKey(typeNum(s, '67584'), 'M0'); // TOTAL
    s = pressKey(typeNum(s, '23457'), 'M1'); // PART
    s = pressKey(s, 'M2'); // %T
    expect(getLcdView(s).line1).toBe('%TOTAL=34.71');

    // p. 53: Shared COST & PRICE between MU%C and MU%P
    s = seq(s, ['EXIT', 'M2']); // MU%C
    s = pressKey(typeNum(s, '9.6'), 'M0'); // COST
    s = pressKey(typeNum(s, '15'), 'M2'); // M%C
    s = pressKey(s, 'M1'); // PRICE -> 11.04
    expect(getLcdView(s).line1).toBe('PRICE=11.04');
    s = seq(s, ['EXIT', 'M3', 'M2']); // MU%P -> M%P -> 13.04
    expect(getLcdView(s).line1).toBe('MARKUP%P=13.04');
  });

  it('Ch. 4: CURRX currency exchange & C.STO/C.RCL', () => {
    let s = createInitialState();
    s = pressKey(s, 'M5'); // CURRX
    // Store rate 0.1282 (HK$ -> US$)
    s = pressKey(typeNum(s, '0.1282'), 'M2'); // RATE
    s = pressKey(typeNum(s, '3000'), 'M0'); // curr1 = 3000
    s = pressKey(s, 'M1'); // curr2 = 384.60
    expect(s.stack[0]).toBeCloseTo(384.6, 2);

    s = pressKey(typeNum(s, '75'), 'M1'); // curr2 = 75
    s = pressKey(s, 'M0'); // curr1 = 585.02
    expect(s.stack[0]).toBeCloseTo(585.02, 2);

    // Manual override sets rateManual=true so background live updates don't clobber it
    expect(s.currx.rateManual).toBe(true);
    const unchanged = applyLiveCurrxRate(s, 0.92, false);
    expect(unchanged.currx.rate).toBeCloseTo(0.1282, 4);

    // Explicit Refresh (force=true) updates rate & clears rateManual
    const forced = applyLiveCurrxRate(s, 0.92, true);
    expect(forced.currx.rate).toBeCloseTo(0.92, 4);
    expect(forced.currx.rateManual).toBe(false);

    // Cross-rate calculation & custom manual CURR1/CURR2 handling
    const sampleRates = { USD: 1, EUR: 0.9, GBP: 0.78, JPY: 155 };
    expect(computeCrossRate('EUR', 'GBP', sampleRates)).toBeCloseTo(0.78 / 0.9, 6);
    expect(computeCrossRate('USD', 'JPY', sampleRates)).toBeCloseTo(155, 6);
    expect(computeCrossRate('USD', 'CURR1', sampleRates)).toBeNull();

    // Legacy v1.0/v1.1 Continuous Memory code migration
    const legacy = createInitialState();
    legacy.currx.curr1 = 'US$';
    legacy.currx.curr2 = 'UK£';
    legacy.currx.slots[0] = { curr1: 'EUR€', curr2: 'YEN', rate: 165 };
    const migrated = migrateCurrxLegacyCodes(legacy);
    expect(migrated.currx.curr1).toBe('USD');
    expect(migrated.currx.curr2).toBe('GBP');
    expect(migrated.currx.slots[0]?.curr1).toBe('EUR');
    expect(migrated.currx.slots[0]?.curr2).toBe('JPY');
  });

  it('Ch. 5: TVM (Car Loan, Home Mortgage, Balloon, Savings, IRA, Lease) & Amortization', () => {
    let s = createInitialState();
    s = seq(s, ['M0', 'M0']); // FIN -> TVM

    // Car Loan (p. 67-68): N=36, I%YR=10.5, PV=5750 -> PMT=-186.89; PMT=-176.89 -> I%YR=6.75
    s = seq(s, ['SHIFT', 'INPUT']); // CLR DATA
    s = pressKey(typeNum(s, '36'), 'M0'); // N
    s = pressKey(typeNum(s, '10.5'), 'M1'); // I%YR
    s = typeNum(s, '7250');
    s = pressKey(s, 'SUB');
    s = typeNum(s, '1500');
    s = pressKey(s, 'M2'); // PV = 5,750.00
    expect(getLcdView(s).line1).toBe('PV=5,750.00');
    s = pressKey(s, 'M3'); // PMT
    expect(getLcdView(s).line1).toBe('PMT=-186.89');
    s = seq(s, ['ADD']);
    s = pressKey(typeNum(s, '10'), 'M3'); // PMT=-176.89
    s = pressKey(s, 'M1'); // I%YR -> 6.75
    expect(getLcdView(s).line1).toBe('I%YR=6.75');

    // Home Mortgage (p. 69): 30 SHIFT N (=360), 11.5 I%YR, -630 PMT -> PV=63,617.64
    s = seq(s, ['SHIFT', 'INPUT']);
    s = typeNum(s, '30');
    s = seq(s, ['SHIFT', 'M0']); // 30 * 12 = 360
    expect(getLcdView(s).line1).toBe('N=360.00');
    s = pressKey(typeNum(s, '11.5'), 'M1');
    s = pressKey(typeNum(s, '630-'), 'M3');
    s = pressKey(s, 'M2');
    expect(getLcdView(s).line1).toBe('PV=63,617.64');

    // Balloon Mortgage (p. 70-71): 25 yr, 13.8%, 75250 -> PMT=-894.33 -> 4 yr FV=-73,408.81
    s = seq(s, ['SHIFT', 'INPUT']);
    s = seq(typeNum(s, '25'), ['SHIFT', 'M0']);
    s = pressKey(typeNum(s, '13.8'), 'M1');
    s = pressKey(typeNum(s, '75250'), 'M2');
    s = pressKey(s, 'M3');
    expect(getLcdView(s).line1).toBe('PMT=-894.33');
    s = pressKey(typeNum(s, '894.33-'), 'M3');
    s = seq(typeNum(s, '4'), ['SHIFT', 'M0']);
    s = pressKey(s, 'M4');
    expect(getLcdView(s).line1).toBe('FV=-73,408.81');

    // IRA Semimonthly (p. 73): 24 P/YR, 15 yr, 8.3%, PV=-2000, PMT=-80 -> FV=63,963.84
    s = seq(s, ['SHIFT', 'INPUT', 'M5']); // OTHER
    s = pressKey(typeNum(s, '24'), 'M0'); // P/YR=24
    s = seq(s, ['M2', 'EXIT']); // END, EXIT
    s = seq(typeNum(s, '15'), ['SHIFT', 'M0']); // N=360
    s = pressKey(typeNum(s, '8.3'), 'M1');
    s = pressKey(typeNum(s, '2000-'), 'M2');
    s = pressKey(typeNum(s, '80-'), 'M3');
    s = pressKey(s, 'M4');
    expect(getLcdView(s).line1).toBe('FV=63,963.84');

    // Lease Payment Begin Mode (p. 74-75): 12 P/YR, BEG, N=36, I%YR=14, PV=-13500, FV=7500 -> PMT=289.19
    s = seq(s, ['M5']);
    s = pressKey(typeNum(s, '12'), 'M0');
    s = seq(s, ['M1', 'EXIT']); // BEG, EXIT
    s = pressKey(typeNum(s, '36'), 'M0');
    s = pressKey(typeNum(s, '14'), 'M1');
    s = pressKey(typeNum(s, '13500-'), 'M2');
    s = pressKey(typeNum(s, '7500'), 'M4');
    s = pressKey(s, 'M3');
    expect(getLcdView(s).line1).toBe('PMT=289.19');

    // Amortization Schedule (p. 80-81): I%YR=12.5, PV=65000, PMT=-693.72, 12 P/YR, END
    s = seq(s, ['SHIFT', 'INPUT']);
    s = pressKey(typeNum(s, '12.5'), 'M1');
    s = pressKey(typeNum(s, '65000'), 'M2');
    s = pressKey(typeNum(s, '693.72-'), 'M3');
    s = seq(s, ['M5', 'SHIFT', 'INPUT', 'M5']); // OTHER -> CLR DATA (12 END) -> AMRT
    s = pressKey(typeNum(s, '12'), 'M0'); // #P = 12 (1-12)
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('INTEREST=-8,113.16');
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('PRINCIPAL=-211.48');
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('BALANCE=64,788.52');

    // Year 2 (13-24)
    s = pressKey(s, 'M4'); // NEXT
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('INTEREST=-8,085.15');
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('PRINCIPAL=-239.49');
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('BALANCE=64,549.03');

    // Next 18 months (25-42)
    s = pressKey(typeNum(s, '18'), 'M0');
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('INTEREST=-12,066.98');
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('PRINCIPAL=-419.98');
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('BALANCE=64,129.05');

    // Amortization Table Print (p. 82-83): FIRST=49, LAST=72, INCR=12
    s = pressKey(s, 'M5'); // TABLE
    s = pressKey(typeNum(s, '49'), 'M0');
    s = pressKey(typeNum(s, '72'), 'M1');
    s = pressKey(typeNum(s, '12'), 'M2');
    s = pressKey(s, 'M3'); // GO
    const tape = s.printerTape.map((l) => l.text).join('\n');
    expect(tape).toContain('PMTS:49-60');
    expect(tape).toContain('-7,976.87');
    expect(tape).toContain('63,622.94');
    expect(tape).toContain('PMTS:61-72');
    expect(tape).toContain('63,229.12');
  });

  it('Ch. 6: ICNV (Periodic & Continuous Interest Conversions)', () => {
    let s = createInitialState();
    s = seq(s, ['M0', 'M1', 'M0']); // FIN -> ICNV -> PER
    s = pressKey(typeNum(s, '4'), 'M2'); // P=4
    s = pressKey(typeNum(s, '6.7'), 'M0'); // NOM%=6.7
    s = pressKey(s, 'M1'); // EFF%
    expect(getLcdView(s).line1).toBe('EFF%=6.87');

    s = pressKey(typeNum(s, '12'), 'M2');
    s = pressKey(typeNum(s, '6.65'), 'M0');
    s = pressKey(s, 'M1');
    expect(getLcdView(s).line1).toBe('EFF%=6.86');

    s = seq(s, ['EXIT', 'M1', 'M1']); // CONT -> EFF% (shared NOM%=6.65)
    expect(getLcdView(s).line1).toBe('EFF%=6.88');
  });

  it('Ch. 7: CFLO (Ungrouped & Grouped IRR%, NPV, NUS, NFV)', () => {
    let s = createInitialState();
    s = seq(s, ['M0', 'M2']); // FIN -> CFLO

    // p. 102-103: Ungrouped [-80000, 5000, 4500, 5500, 4000, 115000]
    s = pressKey(s, 'M5'); // #T? -> OFF
    for (const v of ['80000-', '5000', '4500', '5500', '4000', '115000']) {
      s = pressKey(typeNum(s, v), 'INPUT');
    }
    s = seq(s, ['EXIT', 'M0']); // CALC
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('TOTAL=54,000.00');
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('IRR%=11.93');
    s = pressKey(typeNum(s, '10.5'), 'M2'); // I% = 10.5
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('NPV=4,774.63');
    expect(getLcdView(pressKey(s, 'M5')).line1).toBe('NFV=7,865.95');

    // p. 104-105: Grouped [-9000, 500x3, 1000x4, 0x1, 1500x3]
    s = seq(s, ['EXIT', 'SHIFT', 'INPUT', 'M0']); // CLR DATA -> YES
    s = pressKey(typeNum(s, '9000-'), 'INPUT');
    s = pressKey(typeNum(s, '500'), 'INPUT');
    s = pressKey(typeNum(s, '3'), 'INPUT');
    s = pressKey(typeNum(s, '1000'), 'INPUT');
    s = pressKey(typeNum(s, '4'), 'INPUT');
    s = pressKey(typeNum(s, '0'), 'INPUT');
    s = pressKey(s, 'INPUT'); // default #TIMES=1
    s = pressKey(typeNum(s, '1500'), 'INPUT');
    s = pressKey(typeNum(s, '3'), 'INPUT');
    s = seq(s, ['EXIT', 'M0']); // CALC
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('IRR%=1.53');
    s = pressKey(typeNum(s, '0.75'), 'M2');
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('NPV=492.95');
    expect(getLcdView(pressKey(s, 'M5')).line1).toBe('NFV=535.18');
  });

  it('Ch. 8 & 14: BOND (Treasury A/A, Corporate Callable 30/360, Zero-Coupon)', () => {
    let s = createInitialState();
    s = seq(s, ['M0', 'M3']); // FIN -> BOND

    // p. 111-112: U.S. Treasury Bond (A/A, SEMI)
    s = seq(s, ['SHIFT', 'INPUT', 'M0', 'M1', 'M2', 'EXIT']); // TYPE -> A/A, SEMI, EXIT
    s = pressKey(typeNum(s, '8.102003'), 'M1'); // SETT
    s = pressKey(typeNum(s, '5.012018'), 'M2'); // MAT
    s = pressKey(typeNum(s, '6.75'), 'M3'); // CPN%
    s = pressKey(s, 'M5'); // MORE
    s = typeNum(s, '3');
    s = pressKey(s, 'DIV');
    s = typeNum(s, '8');
    s = pressKey(s, 'ADD');
    s = pressKey(typeNum(s, '8'), 'M0'); // YLD% = 8.375
    s = pressKey(s, 'M1'); // PRICE -> 86.38
    expect(getLcdView(s).line1).toBe('PRICE=86.38');
    s = seq(s, ['ADD', 'M2', 'EQ']); // + ACCRU = 88.23
    expect(getLcdView(s).line1).toBe('88.23');
    s = pressKey(typeNum(s, '88.25'), 'M1');
    s = pressKey(s, 'M0'); // YLD% -> 8.13
    expect(getLcdView(s).line1).toBe('YLD%=8.13');

    // p. 112-113: Corporate Bond with Call (30/360, SEMI)
    s = seq(s, ['M5', 'SHIFT', 'INPUT', 'M0', 'M0', 'M2', 'EXIT']); // 360, SEMI
    s = pressKey(typeNum(s, '5.022003'), 'M1');
    s = pressKey(typeNum(s, '3.032022'), 'M2');
    s = pressKey(typeNum(s, '6'), 'M3');
    s = pressKey(s, 'M5'); // MORE
    s = pressKey(typeNum(s, '5.7'), 'M0');
    s = pressKey(s, 'M1');
    expect(getLcdView(s).line1).toBe('PRICE=103.43');
    s = pressKey(s, 'M5'); // back to page 1
    s = pressKey(typeNum(s, '3.032006'), 'M2'); // call date
    s = pressKey(typeNum(s, '102.75'), 'M4'); // CALL
    s = seq(s, ['M5', 'M0']); // YLD% -> 5.58
    expect(getLcdView(s).line1).toBe('YLD%=5.58');

    // p. 113: Zero-Coupon Bond (30/360, SEMI)
    s = seq(s, ['M5', 'SHIFT', 'INPUT']);
    s = pressKey(typeNum(s, '5.192003'), 'M1');
    s = pressKey(typeNum(s, '6.302017'), 'M2');
    s = pressKey(typeNum(s, '0'), 'M3');
    s = pressKey(s, 'M5');
    s = pressKey(typeNum(s, '10'), 'M0');
    s = pressKey(s, 'M1');
    expect(getLcdView(s).line1).toBe('PRICE=25.23');

    // p. 215-216: YTM=9.00 & YTC=7.63
    s = seq(s, ['M5', 'SHIFT', 'INPUT']);
    s = pressKey(typeNum(s, '3.162003'), 'M1');
    s = pressKey(typeNum(s, '1.012031'), 'M2');
    s = pressKey(typeNum(s, '10.5'), 'M3');
    s = pressKey(s, 'M5');
    s = pressKey(typeNum(s, '115.174'), 'M1');
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('YLD%=9.00');
    s = pressKey(s, 'M5');
    s = pressKey(typeNum(s, '1.012006'), 'M2');
    s = pressKey(typeNum(s, '110'), 'M4');
    s = seq(s, ['M5', 'M0']);
    expect(getLcdView(s).line1).toBe('YLD%=7.63');
  });

  it('Ch. 9: DEPRC (DB, SL, SOYD, ACRS & RDV)', () => {
    let s = createInitialState();
    s = seq(s, ['M0', 'M4']); // FIN -> DEPRC
    s = pressKey(typeNum(s, '10000'), 'M0'); // BASIS
    s = pressKey(typeNum(s, '500'), 'M1'); // SALV
    s = pressKey(typeNum(s, '5'), 'M2'); // LIFE
    s = pressKey(s, 'M5'); // MORE
    s = pressKey(typeNum(s, '1'), 'M0'); // YR#=1
    s = pressKey(typeNum(s, '200'), 'M1'); // FACT%=200
    s = pressKey(s, 'M2'); // DB -> 4,000.00
    expect(getLcdView(s).line1).toBe('DB=4,000.00');
    expect(getLcdView(pressKey(s, 'DOWN')).line1).toBe('RDV=5,500.00');

    s = pressKey(typeNum(s, '2'), 'M0');
    s = pressKey(s, 'M2');
    expect(getLcdView(s).line1).toBe('DB=2,400.00');
    expect(getLcdView(pressKey(s, 'DOWN')).line1).toBe('RDV=3,100.00');

    s = pressKey(typeNum(s, '3'), 'M0');
    s = pressKey(s, 'M2');
    expect(getLcdView(s).line1).toBe('DB=1,440.00');
    expect(getLcdView(pressKey(s, 'DOWN')).line1).toBe('RDV=1,660.00');

    s = pressKey(s, 'M4'); // SL -> 1,900.00
    expect(getLcdView(s).line1).toBe('SL=1,900.00');
    expect(getLcdView(pressKey(s, 'DOWN')).line1).toBe('RDV=3,800.00');

    // ACRS p. 118
    s = pressKey(s, 'M5'); // back to page 1
    s = pressKey(typeNum(s, '25000'), 'M0');
    s = pressKey(typeNum(s, '15'), 'M3');
    expect(getLcdView(pressKey(s, 'M4')).line1).toBe('ACRS=3,750.00');
  });

  it('Ch. 10: SUM (1-Var Stats, 2-Var Linear Regression, Weighted Mean & Grouped SD)', () => {
    let s = createInitialState();
    s = pressKey(s, 'M2'); // SUM
    for (const v of ['340', '175', '450', '780', '245', '625']) {
      s = pressKey(typeNum(s, v), 'INPUT');
    }
    s = seq(s, ['EXIT', 'M0']); // CALC
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('TOTAL=2,615.00');
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('MEAN=435.83');
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('MEDIAN=395.00');
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('STDEV=231.55');
    s = pressKey(s, 'M5'); // MORE
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('MIN=175.00');

    // Curve Fitting (p. 135-137)
    s = createInitialState();
    s.sumSaved.push({ name: 'MINUTES', items: [2, 1, 3, 5, 5, 4] });
    s.sumCurrent = { name: 'SALES', items: [1400, 920, 1100, 2265, 2890, 2200] };
    s = seq(s, ['M2', 'M0', 'M5', 'M3']); // SUM -> CALC -> MORE -> FRCST
    s = seq(s, ['M1', 'M0']); // pick MINUTES (x), SALES (y)
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('CORR=0.90');
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('M=425.88');
    s = pressKey(typeNum(s, '7'), 'M0'); // MINUTES=7
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('SALES=3,357.38');
    s = pressKey(typeNum(s, '3000'), 'M1'); // SALES=3000
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('MINUTES=6.16');

    // Weighted Mean & Grouped SD (p. 138-139)
    s = createInitialState();
    s.sumSaved.push({ name: 'RENT', items: [200, 205, 210, 216] });
    s.sumCurrent = { name: '', items: [54, 32, 88, 92] };
    s = seq(s, ['M2', 'M0', 'M5', 'M3', 'M1', 'M0', 'M5']); // FRCST -> RENT (x), *CURR (y) -> MORE
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('W.MN=209.44');
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('G.SD=5.97');
  });

  it('Ch. 11: TIME Date Arithmetic (Actual, 365D, Future Date)', () => {
    let s = createInitialState();
    s = seq(s, ['M3', 'M0']); // TIME -> CALC
    s = pressKey(typeNum(s, '4.202003'), 'M0'); // DATE1 = 04/20/2003 SUN
    expect(getLcdView(s).line2).toBe('04/20/2003 SUN');
    s = pressKey(typeNum(s, '8.022040'), 'M1'); // DATE2 = 08/02/2040 THU
    expect(getLcdView(s).line2).toBe('08/02/2040 THU');
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('ACTUAL DAYS=13,619.00');
    expect(getLcdView(pressKey(s, 'M4')).line1).toBe('365 DAYS=13,609.00');

    // p. 152: Feb 9, 2003 + 120 days = 06/09/2003 MON
    s = pressKey(typeNum(s, '2.092003'), 'M0');
    s = pressKey(typeNum(s, '120'), 'M2');
    s = pressKey(s, 'M1');
    expect(getLcdView(s).line2).toBe('06/09/2003 MON');
  });

  it('Ch. 12 & 14: Equation Solver (Direct, Iterative, IF, S(), USPV, DDAYS, Σ & Lists)', () => {
    // 1. Carpet Cost (p. 33)
    let { state: s } = upsertSolverEquation(createInitialState(), 'RUG:P/YD×L×W÷9=COST');
    s = pressKey(typeNum(s, '22.5'), 'M0'); // P/YD
    s = pressKey(typeNum(s, '12'), 'M1'); // L
    s = pressKey(typeNum(s, '9'), 'M2'); // W
    s = pressKey(s, 'M3'); // COST -> 270.00
    expect(getLcdView(s).line1).toBe('COST=270.00');
    s = pressKey(typeNum(s, '300'), 'M3');
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('P/YD=25.00');

    // 2. Nested IF Salary Raise (p. 176)
    ({ state: s } = upsertSolverEquation(
      createInitialState(),
      'NEW=OLD×(1+IF(R=1:.03:IF(R=2:.06:.1)))'
    ));
    s = pressKey(typeNum(s, '27500'), 'M1'); // OLD
    s = pressKey(typeNum(s, '2'), 'M2'); // R
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('NEW=29,150.00');

    // 3. Unit Conversions with S() (p. 178-179)
    ({ state: s } = upsertSolverEquation(
      createInitialState(),
      'IF(S(KG) OR S(LB):KG×2.21-LB:M×3.28-FT)'
    ));
    s = pressKey(typeNum(s, '225'), 'M1'); // LB
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('KG=101.81');
    s = pressKey(typeNum(s, '100'), 'M2'); // M
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('FT=328.00');

    // 4. Iterative Solver with two guesses (p. 182-183)
    ({ state: s } = upsertSolverEquation(
      createInitialState(),
      'PROFIT=PRICE×QTY-VARCOST×QTY-FIXCOST'
    ));
    s = pressKey(typeNum(s, '6000'), 'M1'); // PRICE
    s = pressKey(typeNum(s, '4100'), 'M3'); // VARCOST
    s = pressKey(typeNum(s, '112000'), 'M4'); // FIXCOST
    s = pressKey(typeNum(s, '130000'), 'M0'); // PROFIT
    s = pressKey(typeNum(s, '100'), 'M2'); // guess 1
    s = pressKey(typeNum(s, '200'), 'M2'); // guess 2
    expect(getLcdView(pressKey(s, 'M2')).line1).toBe('QTY=127.37');

    // 5. Odd First Period Loan with USPV & Iterative I% (p. 196-197)
    ({ state: s } = upsertSolverEquation(
      createInitialState(),
      'ODD:PV×(I%÷100×FP(DAYS÷30)+1)=-IF(DAYS<30:(1+I%÷100)×PMT:PMT)×USPV(I%:N)-FV×SPPV(I%:N)'
    ));
    // All 6 vars fit on one menu page: M0=PV, M1=I%, M2=DAYS, M3=PMT, M4=N, M5=FV
    s = pressKey(typeNum(s, '4500'), 'M0'); // PV
    s = pressKey(typeNum(s, '1.25'), 'M1'); // I%
    s = pressKey(typeNum(s, '46'), 'M2'); // DAYS
    s = pressKey(typeNum(s, '36'), 'M4'); // N
    s = pressKey(typeNum(s, '0'), 'M5'); // FV
    expect(getLcdView(pressKey(s, 'M3')).line1).toBe('PMT=-157.03');

    // Balloon + Odd Period solve for I% (p. 197): PV=10000, N=24, PMT=-400, FV=-3000, DAYS=8 -> I%=1.64
    s = pressKey(typeNum(s, '10000'), 'M0');
    s = pressKey(typeNum(s, '24'), 'M4');
    s = pressKey(typeNum(s, '400-'), 'M3');
    s = pressKey(typeNum(s, '8'), 'M2');
    s = pressKey(typeNum(s, '3000-'), 'M5');
    s = pressKey(s, 'M1'); // solve I%
    expect(getLcdView(s).line1).toBe('I%=1.64');

    // 6. Canadian Mortgage Solver (p. 198): PV=30000, I%YR=12, N=360, FV=0 -> PMT=-301.92
    ({ state: s } = upsertSolverEquation(
      createInitialState(),
      'CAN:PV=-PMT×USPV(((1+I%YR÷200)^(1÷6)-1)×100:N)-FV×SPPV(((1+I%YR÷200)^(1÷6)-1)×100:N)'
    ));
    s = pressKey(typeNum(s, '30000'), 'M0'); // PV
    s = pressKey(typeNum(s, '12'), 'M2'); // I%YR
    s = pressKey(typeNum(s, '360'), 'M3'); // N
    s = pressKey(typeNum(s, '0'), 'M4'); // FV
    expect(getLcdView(pressKey(s, 'M1')).line1).toBe('PMT=-301.92');

    // 7. Discounted Note with DDAYS (p. 216-217): PRICE=96.25
    ({ state: s } = upsertSolverEquation(
      createInitialState(),
      'NOTE:PRICE=RV-(DISC×RV×DDAYS(SETT:MAT:1)÷36000)'
    ));
    s = pressKey(typeNum(s, '100'), 'M1'); // RV
    s = pressKey(typeNum(s, '8.7'), 'M2'); // DISC
    s = pressKey(typeNum(s, '10.142003'), 'M3'); // SETT
    s = pressKey(typeNum(s, '3.172004'), 'M4'); // MAT
    expect(getLcdView(pressKey(s, 'M0')).line1).toBe('PRICE=96.25');

    // 8. Chi-Squared with Σ, ITEM, SIZES (p. 220-221): CHI=5.00
    let sChi = createInitialState();
    sChi.sumSaved.push({ name: 'OBS', items: [25, 17, 15, 23, 24, 16] });
    ({ state: sChi } = upsertSolverEquation(
      sChi,
      'CHI=Σ(I:1:SIZES(OBS):1:(ITEM(OBS:I)-EXP)^2÷EXP)'
    ));
    sChi = pressKey(typeNum(sChi, '20'), 'M1'); // EXP=20
    expect(getLcdView(pressKey(sChi, 'M0')).line1).toBe('CHI=5.00');
  });

  it('Appendices D, E, F: RPN Mode (4-level stack, %, LAST X, chain exercises)', () => {
    let s = createInitialState();
    s = seq(s, ['SHIFT', 'DSP', 'M4']); // MODES -> RPN

    // p. 265: 200 ENTER 27 % - -> 146.00
    s = pressKey(typeNum(s, '200'), 'EQ');
    s = seq(typeNum(s, '27'), ['PCT', 'SUB']);
    expect(getLcdView(s).line1).toBe('146.00');

    // p. 267: {(456 - 75) ÷ 18.5} × (68 ÷ 1.9) = 737.07
    s = pressKey(typeNum(s, '456'), 'EQ');
    s = pressKey(typeNum(s, '75'), 'SUB');
    s = pressKey(typeNum(s, '18.5'), 'DIV');
    s = pressKey(typeNum(s, '68'), 'EQ');
    s = seq(typeNum(s, '1.9'), ['DIV', 'MUL']);
    expect(getLcdView(s).line1).toBe('737.07');

    // p. 271-272: Filling stack with constant 2 ENTER ENTER ENTER 84 × × × -> 672
    s = seq(typeNum(s, '2'), ['EQ', 'EQ', 'EQ']);
    s = seq(typeNum(s, '84'), ['MUL']);
    expect(getLcdView(s).line1).toBe('168.00');
    s = pressKey(s, 'MUL');
    expect(getLcdView(s).line1).toBe('336.00');
    s = pressKey(s, 'MUL');
    expect(getLcdView(s).line1).toBe('672.00');

    // p. 273-274: LAST X -> (96.74 + 52.39) ÷ 52.39 = 2.85
    s = pressKey(typeNum(s, '96.74'), 'EQ');
    s = pressKey(typeNum(s, '52.39'), 'ADD');
    s = seq(s, ['SHIFT', 'EQ', 'DIV']);
    expect(getLcdView(s).line1).toBe('2.85');

    // p. 275 Exercise: sqrt((5.4 * 0.8) / (12.5 - 0.7^3)) = 0.60
    s = pressKey(typeNum(s, '5.4'), 'EQ');
    s = pressKey(typeNum(s, '.8'), 'MUL');
    s = pressKey(typeNum(s, '12.5'), 'EQ');
    s = pressKey(typeNum(s, '.7'), 'EQ');
    s = seq(typeNum(s, '3'), ['SHIFT', 'MUL', 'SUB', 'DIV', 'SHIFT', 'SUB']);
    expect(getLcdView(s).line1).toBe('0.60');
  });
});

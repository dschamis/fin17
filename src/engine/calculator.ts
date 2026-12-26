import {
  calcBusCostFromMuC,
  calcBusCostFromMuP,
  calcBusMuC,
  calcBusMuP,
  calcBusNew,
  calcBusOld,
  calcBusPart,
  calcBusPctChg,
  calcBusPctTotl,
  calcBusPriceFromMuC,
  calcBusPriceFromMuP,
  calcBusTotal,
} from './business';
import {
  CURRENCY_LIST,
  currxCalcCurr1,
  currxCalcCurr2,
  currxCalcRate,
  normalizeCurrencyCode,
} from './currency';
import {
  actualDaysBetween,
  addDays,
  days360Between,
  days365Between,
  dayOfWeekName,
  formatHPDateDisplay,
  formatHPDateNumber,
  parseHPDateNumber,
} from './dates';
import { checkNumberRange, formatHPNumber, hpRoundFixed, toHP12 } from './decimal';
import {
  bondAccruedInterest,
  bondPriceFromYield,
  bondYieldFromPrice,
  cfloIrr,
  cfloNfv,
  cfloNpv,
  cfloNus,
  cfloTotal,
  computeAmortization,
  deprcACRS,
  deprcDB,
  deprcSL,
  deprcSOYD,
  icnvContEff,
  icnvContNom,
  icnvPerEff,
  icnvPerNom,
  solveTvmFV,
  solveTvmIYr,
  solveTvmN,
  solveTvmPMT,
  solveTvmPV,
} from './finance';
import { parseSolverEquation, solveEquationFor } from './solver';
import {
  computeRegression,
  forecastX,
  forecastY,
  groupedStdev,
  sumMax,
  sumMean,
  sumMedian,
  sumMin,
  summationStats,
  sumRange,
  sumStdev,
  sumTotal,
  weightedMean,
} from './stats';
import type {
  AlphaSession,
  Appointment,
  CalculatorState,
  CfloList,
  CurveModel,
  LcdView,
  MenuId,
  PhysicalKey,
  SoftKey,
  SolverEquation,
  SumList,
} from './types';

// ======================== ALPHA Menu Definitions (Manual p. 30-32) ========================

const ALPHA_GROUPS = [
  { label: 'ABCDE', chars: ['A', 'B', 'C', 'D', 'E'] },
  { label: 'FGHI', chars: ['F', 'G', 'H', 'I', ' '] },
  { label: 'JKLM', chars: ['J', 'K', 'L', 'M', ' '] },
  { label: 'NOPQ', chars: ['N', 'O', 'P', 'Q', ' '] },
  { label: 'RSTUV', chars: ['R', 'S', 'T', 'U', 'V'] },
  { label: 'WXYZ', chars: ['W', 'X', 'Y', 'Z', ' '] },
];

const ALPHA_OTHER_PAGES = [
  [':', '<', '>', '#', '$'],
  ['Σ', ',', '.', '/', '?'],
  ['%', '!', '@', '^', '*'],
  ['[', ']', '"', "'", ';'],
];

const TOTAL_MEMORY_BYTES = 30740;

// ======================== Initial State Factory ========================

function createDefaultAppointments(): Appointment[] {
  return Array.from({ length: 10 }, (_, idx) => ({
    id: idx + 1,
    set: false,
    pastDue: false,
    year: 0,
    month: 0,
    day: 0,
    hour: 0,
    minute: 0,
    message: '',
    repeatUnit: 'NONE',
    repeatValue: 0,
  }));
}

export function createInitialState(): CalculatorState {
  return {
    isOn: true,
    contrast: 6,
    shiftActive: false,

    entryMode: 'ALG',
    displayMode: { type: 'FIX', digits: 2 },
    decimalPoint: '.',
    beeperMode: 'ON',
    language: 'ENGL',
    printerAcAdapter: false,
    printerDoubleSpace: false,
    printerTrace: false,

    stack: [0],
    lastX: 0,
    stackLiftEnabled: false,

    entering: false,
    entryBuffer: '',
    showingAll: false,

    algFrames: [{ acc: null, op: null, exprPrefix: '' }],
    algDisplayExpr: '',
    algResultJustComputed: false,
    algCurrentResultLabel: null,

    registers: new Array(10).fill(0),
    pendingOp: null,

    menu: 'MAIN',
    menuHistory: [],
    overlayReturnMenu: null,

    message: null,
    messageLine2: null,
    isError: false,
    beepCount: 0,

    tvm: {
      n: 0,
      iYr: 0,
      pv: 0,
      pmt: 0,
      fv: 0,
      pYr: 12,
      beginMode: false,
      amrtCount: 12,
      amrtStart: 0,
      amrtEnd: 0,
      amrtInt: 0,
      amrtPrin: 0,
      amrtBal: 0,
      amrtInitialized: false,
      tableFirst: 1,
      tableLast: 12,
      tableIncr: 12,
    },

    icnv: {
      nom: 0,
      eff: 0,
      p: 1,
    },

    bond: {
      calendar: '360',
      period: 'SEMI',
      sett: 0,
      mat: 0,
      cpn: 0,
      call: 100,
      yld: 0,
      price: 0,
      accru: 0,
    },

    deprc: {
      basis: 0,
      salv: 0,
      life: 0,
      acrsPct: 0,
      yr: 1,
      factPct: 200,
      lastRdv: null,
    },

    bus: {
      oldVal: 0,
      newVal: 0,
      pctChg: 0,
      total: 0,
      part: 0,
      pctTotl: 0,
      cost: 0,
      price: 0,
      muC: 0,
      muP: 0,
    },

    currx: {
      curr1: 'USD',
      curr2: 'EUR',
      val1: 0,
      val2: 0,
      rate: 1,
      rateManual: false,
      slots: [null, null, null, null, null, null],
      selectStep: 1,
      selectPage: 0,
      pendingCurr1: 'USD',
    },

    time: {
      offsetMs: 0,
      dateFormat: 'MDY',
      timeFormat: '12',
      appointments: createDefaultAppointments(),
      selectedAppt: 1,
      date1: 0,
      date2: 0,
      days: 0,
    },

    cfloCurrent: { name: '', initial: null, flows: [] },
    cfloSaved: [],
    cfloIndex: 0,
    cfloPromptTimes: true,
    cfloAtTimesPrompt: false,
    cfloI: 0,
    cfloIrrGuess: null,
    cfloGetPage: 0,

    sumCurrent: { name: '', items: [] },
    sumSaved: [],
    sumIndex: 1,
    sumGetPage: 0,
    frcst: {
      xListKey: '__CURR__',
      yListKey: '__CURR__',
      model: 'LIN',
      xVal: 0,
      yVal: 0,
    },

    solveEquations: [],
    solveIndex: 0,
    solveVars: {},
    solvePrevVar: null,
    solveGuess1: null,
    solveGuess2: null,
    solveCalcPage: 0,
    solveLastLeftRight: null,

    alpha: null,

    printerTape: [],
    printingAnnunciator: false,
  };
}

// ======================== Internal Utilities ========================

function cloneState(s: CalculatorState): CalculatorState {
  return structuredClone(s);
}

function fmt(s: CalculatorState, n: number, forceAll = false): string {
  return formatHPNumber(n, s.displayMode, s.decimalPoint, forceAll);
}

function opSymbol(op: '+' | '-' | '*' | '/' | '^'): string {
  if (op === '*') return '×';
  if (op === '/') return '÷';
  return op;
}

function appendPrint(s: CalculatorState, line: string): void {
  s.printerTape.push({
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    text: line,
    timestamp: Date.now(),
  });
  if (s.printerDoubleSpace) {
    s.printerTape.push({
      id: `${Date.now()}-sp-${Math.random().toString(36).slice(2, 6)}`,
      text: '',
      timestamp: Date.now(),
    });
  }
  if (s.printerTape.length > 500) {
    s.printerTape = s.printerTape.slice(-500);
  }
}

function traceKey(s: CalculatorState, label: string, val?: number): void {
  if (!s.printerTrace) return;
  if (val !== undefined) {
    appendPrint(s, `${fmt(s, val).padStart(14)}  ${label}`);
  } else {
    appendPrint(s, `${''.padStart(14)}  ${label}`);
  }
}

function setError(s: CalculatorState, msg: string, line2: string | null = null): void {
  s.message = msg;
  s.messageLine2 = line2;
  s.isError = true;
  if (s.beeperMode === 'ON') {
    s.beepCount++;
  }
}

function setStatus(s: CalculatorState, msg: string, line2: string | null = null): void {
  s.message = msg;
  s.messageLine2 = line2;
  s.isError = false;
}

function clearMessage(s: CalculatorState): void {
  s.message = null;
  s.messageLine2 = null;
  s.isError = false;
}

function getCurrentTime(s: CalculatorState): Date {
  return new Date(Date.now() + s.time.offsetMs);
}

function estimateFreeMemory(s: CalculatorState): { bytes: number; pct: number } {
  let used = 0;
  for (const eq of s.solveEquations) used += eq.text.length + 20;
  used += Object.keys(s.solveVars).length * 24;
  for (const list of [s.cfloCurrent, ...s.cfloSaved]) {
    used += list.name.length + list.flows.length * 16 + (list.initial !== null ? 16 : 0);
  }
  for (const list of [s.sumCurrent, ...s.sumSaved]) {
    used += list.name.length + list.items.length * 12;
  }
  for (const a of s.time.appointments) {
    if (a.set) used += 24 + a.message.length;
  }
  const free = Math.max(0, TOTAL_MEMORY_BYTES - used);
  const pct = Math.round((free / TOTAL_MEMORY_BYTES) * 100);
  return { bytes: free, pct };
}

function parseEntryBuffer(buf: string): number {
  if (!buf || buf === '-' || buf === '.') return 0;
  const cleaned = buf.replace(',', '.');
  if (cleaned.endsWith('E') || cleaned.endsWith('E-')) {
    return parseFloat(cleaned.split('E')[0]) || 0;
  }
  const n = parseFloat(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function hasPendingAlgExpression(s: CalculatorState): boolean {
  if (s.algFrames.length > 1) return true;
  const top = s.algFrames[0];
  return top.op !== null;
}

function resetAlgState(s: CalculatorState): void {
  s.algFrames = [{ acc: null, op: null, exprPrefix: '' }];
  s.algDisplayExpr = '';
}

function applyBinaryOp(a: number, op: '+' | '-' | '*' | '/' | '^', b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      if (b === 0) throw new Error(a === 0 ? 'ERROR: 0÷0' : 'ERROR: ÷0');
      return a / b;
    case '^':
      if (a === 0 && b === 0) throw new Error('ERROR: 0^0');
      if (a === 0 && b < 0) throw new Error('ERROR: 0^NEG');
      if (a < 0 && !Number.isInteger(b)) throw new Error('ERROR: NEG^NONINTEGER');
      return Math.pow(a, b);
  }
}

function pushHistoryStack(s: CalculatorState, value: number): void {
  // History stack keeps up to 4 results: stack[0] is current displayed result
  s.lastX = s.stack[0] ?? 0;
  s.stack.unshift(value);
  if (s.stack.length > 4) s.stack.length = 4;
}

function setX(s: CalculatorState, value: number, pushHistoryInAlg = true): void {
  const checked = checkNumberRange(value);
  if (checked.warning) {
    setStatus(s, checked.warning);
  }
  if (s.entryMode === 'ALG') {
    if (pushHistoryInAlg && s.stack[0] !== checked.value) {
      pushHistoryStack(s, checked.value);
    } else {
      s.stack[0] = checked.value;
    }
  } else {
    s.stack[0] = checked.value;
    s.stackLiftEnabled = true;
  }
  s.entering = false;
  s.entryBuffer = '';
}

function rpnLiftIfEnabled(s: CalculatorState): void {
  if (s.stackLiftEnabled) {
    s.stack.unshift(0);
    if (s.stack.length > 4) s.stack.length = 4;
    s.stackLiftEnabled = false;
  }
}

function commitEntryToX(s: CalculatorState): number {
  if (s.entering) {
    const val = parseEntryBuffer(s.entryBuffer);
    s.stack[0] = val;
    s.entering = false;
    s.entryBuffer = '';
    return val;
  }
  return s.stack[0] ?? 0;
}

/**
 * Evaluate any pending ALG expression and return the current numeric value.
 * Used before storing into variables, lists, or registers.
 */
function finalizeCurrentValue(s: CalculatorState): number {
  if (s.entryMode === 'RPN') {
    const v = commitEntryToX(s);
    s.stackLiftEnabled = true;
    return v;
  }
  // ALG mode
  if (hasPendingAlgExpression(s)) {
    evaluateAlgEquals(s, false);
  } else if (s.entering) {
    const v = parseEntryBuffer(s.entryBuffer);
    s.entering = false;
    s.entryBuffer = '';
    s.stack[0] = v;
  }
  return s.stack[0] ?? 0;
}

function rebuildAlgDisplay(s: CalculatorState): string {
  let out = '';
  for (let i = 0; i < s.algFrames.length; i++) {
    const f = s.algFrames[i];
    if (i > 0) out += '(';
    if (f.acc !== null && f.op !== null) {
      out += `${fmt(s, f.acc)}${opSymbol(f.op)}`;
    }
  }
  if (s.entering) {
    out += s.entryBuffer;
  } else if (s.algDisplayExpr) {
    out = s.algDisplayExpr;
  }
  return out;
}

function evaluateAlgEquals(s: CalculatorState, pushHistory = true): number {
  let current = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
  const hadEntry = s.entering;
  s.entering = false;
  s.entryBuffer = '';

  while (s.algFrames.length > 0) {
    const frame = s.algFrames.pop()!;
    if (frame.acc !== null && frame.op !== null) {
      current = applyBinaryOp(frame.acc, frame.op, current);
    } else if (frame.acc !== null && !hadEntry) {
      current = frame.acc;
    }
  }

  resetAlgState(s);
  const checked = checkNumberRange(current);
  if (checked.warning) setStatus(s, checked.warning);
  if (pushHistory) {
    pushHistoryStack(s, checked.value);
  } else {
    s.stack[0] = checked.value;
  }
  s.algResultJustComputed = true;
  s.algCurrentResultLabel = null;
  traceKey(s, '=', checked.value);
  return checked.value;
}

/**
 * Determine if pressing a menu variable key should STORE or CALCULATE.
 * Manual p. 28:
 * - If user keyed in a number or expression (or pressed STO), STORE!
 * - Otherwise (no new number entered since last menu switch / variable store / calc), CALCULATE!
 */
function shouldStoreVariable(s: CalculatorState): boolean {
  if (s.pendingOp?.type === 'STO') return true;
  if (s.entering) return true;
  if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) return true;
  if (s.entryMode === 'ALG' && s.algResultJustComputed && s.algCurrentResultLabel === null) {
    // e.g., user just computed 7250 - 1500 = 5750, then pressed PV -> stores 5750!
    return true;
  }
  if (s.entryMode === 'RPN' && s.algCurrentResultLabel === null && s.algResultJustComputed) {
    // User just did an RPN arithmetic calculation (e.g. RCL PV 2 % -) then pressed PV -> stores result!
    return true;
  }
  return false;
}

function applyVariableStoreOrArith(
  s: CalculatorState,
  currentVal: number,
  inputVal: number
): number {
  if (s.pendingOp?.type === 'STO' && s.pendingOp.arith) {
    const res = applyBinaryOp(currentVal, s.pendingOp.arith, inputVal);
    const checked = checkNumberRange(res);
    s.pendingOp = null;
    return checked.value;
  }
  s.pendingOp = null;
  return toHP12(inputVal);
}

function showVarResult(s: CalculatorState, label: string, value: number, pushHistory = false): void {
  const checked = checkNumberRange(value);
  if (checked.warning) setStatus(s, checked.warning);
  if (s.entryMode === 'ALG') {
    if (pushHistory) {
      pushHistoryStack(s, checked.value);
    } else {
      s.stack[0] = checked.value;
    }
    resetAlgState(s);
    s.algResultJustComputed = false;
  } else {
    s.stack[0] = checked.value;
    s.stackLiftEnabled = true;
    s.algResultJustComputed = false;
  }
  s.entering = false;
  s.entryBuffer = '';
  s.algCurrentResultLabel = `${label}=${fmt(s, checked.value)}`;
  traceKey(s, label, checked.value);
}

function recallVarToLine(s: CalculatorState, value: number): void {
  s.pendingOp = null;
  clearMessage(s);
  if (s.entryMode === 'RPN') {
    if (s.entering) {
      commitEntryToX(s);
      s.stackLiftEnabled = true;
    }
    rpnLiftIfEnabled(s);
    s.stack[0] = value;
    s.stackLiftEnabled = true;
    s.algCurrentResultLabel = null;
    s.algResultJustComputed = true;
  } else {
    s.entering = false;
    s.entryBuffer = '';
    s.stack[0] = value;
    s.algCurrentResultLabel = null;
    s.algResultJustComputed = true;
    if (hasPendingAlgExpression(s)) {
      const prefix = rebuildAlgDisplay(s);
      s.algDisplayExpr = `${prefix}${fmt(s, value)}`;
    }
  }
}

// ======================== Navigation Helpers ========================

function pushMenu(s: CalculatorState, next: MenuId): void {
  s.menuHistory.push(s.menu);
  s.menu = next;
}

function goMenuReplace(s: CalculatorState, next: MenuId): void {
  s.menu = next;
}

function openOverlayMenu(s: CalculatorState, overlay: MenuId): void {
  if (s.overlayReturnMenu === null) {
    s.overlayReturnMenu = s.menu;
  }
  s.menu = overlay;
}

function exitOverlayOrMenu(s: CalculatorState): void {
  if (s.overlayReturnMenu !== null) {
    s.menu = s.overlayReturnMenu;
    s.overlayReturnMenu = null;
    clearMessage(s);
    return;
  }
  if (s.menuHistory.length > 0) {
    s.menu = s.menuHistory.pop()!;
    clearMessage(s);
    // Show context prompt when returning to TVM / BOND
    if (s.menu === 'TVM') {
      setStatus(s, `${s.tvm.pYr} P/YR  ${s.tvm.beginMode ? 'BEGIN' : 'END'} MODE`);
    }
  } else {
    s.menu = 'MAIN';
    clearMessage(s);
  }
}

// ======================== CFLO & SUM Helpers ========================

function allCfloLists(s: CalculatorState): CfloList[] {
  return [s.cfloCurrent, ...s.cfloSaved];
}

function allSumLists(s: CalculatorState): SumList[] {
  return [s.sumCurrent, ...s.sumSaved];
}

function getSumItemsByKey(s: CalculatorState, key: string): number[] {
  if (key === '__CURR__') return s.sumCurrent.items;
  const found = allSumLists(s).find((l) => l.name === key);
  return found ? found.items : [];
}

function getSumFullNameByKey(s: CalculatorState, key: string): string {
  if (key === '__CURR__') return s.sumCurrent.name || '*CURR';
  return key;
}

function getSumLabelByKey(s: CalculatorState, key: string): string {
  return getSumFullNameByKey(s, key).slice(0, 5);
}

// ======================== ALPHA Editor ========================

function startAlpha(
  s: CalculatorState,
  target: AlphaSession['target'],
  initialText: string,
  prompt: string,
  editMode = false
): void {
  s.alpha = {
    active: true,
    mode: editMode ? 'ALPHA_EDIT' : 'ALPHA',
    subGroup: 0,
    otherPage: 0,
    buffer: initialText,
    cursor: initialText.length,
    target,
    prompt,
  };
  clearMessage(s);
}

function alphaInsert(s: CalculatorState, str: string): void {
  if (!s.alpha) return;
  const { buffer, cursor } = s.alpha;
  s.alpha.buffer = buffer.slice(0, cursor) + str + buffer.slice(cursor);
  s.alpha.cursor = cursor + str.length;
}

function finishAlpha(s: CalculatorState): void {
  const a = s.alpha;
  if (!a) return;
  const text = a.buffer.trim();
  s.alpha = null;

  switch (a.target) {
    case 'SOLVE_NEW': {
      if (!text) return;
      const eq: SolverEquation = {
        id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text,
        verified: false,
        variables: [],
      };
      const insertAt = Math.max(0, Math.min(s.solveIndex, s.solveEquations.length));
      s.solveEquations.splice(insertAt, 0, eq);
      s.solveIndex = insertAt;
      s.menu = 'SOLVE';
      break;
    }
    case 'SOLVE_EDIT': {
      const existing = s.solveEquations[s.solveIndex];
      if (existing && text) {
        existing.text = text;
        existing.verified = false;
        existing.variables = [];
      }
      s.menu = 'SOLVE';
      break;
    }
    case 'CFLO_NAME': {
      if (text && s.cfloSaved.some((l) => l.name.toUpperCase() === text.toUpperCase())) {
        setError(s, 'NAME ALREADY USED:', 'TYPE A NAME; [INPUT]');
        startAlpha(s, 'CFLO_NAME', text, 'TYPE A NAME; [INPUT]');
        return;
      }
      s.cfloCurrent.name = text.slice(0, 22);
      break;
    }
    case 'SUM_NAME': {
      if (text && s.sumSaved.some((l) => l.name.toUpperCase() === text.toUpperCase())) {
        setError(s, 'NAME ALREADY USED:', 'TYPE A NAME; [INPUT]');
        startAlpha(s, 'SUM_NAME', text, 'TYPE A NAME; [INPUT]');
        return;
      }
      s.sumCurrent.name = text.slice(0, 22);
      break;
    }
    case 'APPT_MSG': {
      const appt = s.time.appointments[s.time.selectedAppt - 1];
      if (appt) appt.message = text.slice(0, 22);
      break;
    }
    case 'PRINT_MSG': {
      if (text) appendPrint(s, text.slice(0, 22));
      exitOverlayOrMenu(s);
      break;
    }
  }
}

// ======================== Math Unary Functions ========================

function applyUnaryMath(s: CalculatorState, fn: (x: number) => number, label: string): void {
  const applyTo = (x: number): number => {
    const res = fn(x);
    const checked = checkNumberRange(res);
    if (checked.warning) setStatus(s, checked.warning);
    return checked.value;
  };

  if (s.entryMode === 'RPN') {
    const x = commitEntryToX(s);
    s.lastX = x;
    const res = applyTo(x);
    s.stack[0] = res;
    s.stackLiftEnabled = true;
    s.algCurrentResultLabel = null;
    s.algResultJustComputed = true;
    traceKey(s, label, res);
  } else {
    const x = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
    s.entering = false;
    s.entryBuffer = '';
    const res = applyTo(x);
    s.stack[0] = res;
    s.algCurrentResultLabel = null;
    if (hasPendingAlgExpression(s)) {
      const prefix = rebuildAlgDisplay(s);
      s.algDisplayExpr = `${prefix}${fmt(s, res)}`;
    } else {
      s.algResultJustComputed = true;
    }
    traceKey(s, label, res);
  }
}

// ======================== Menu Soft Keys Definition ========================

export function getSoftKeys(s: CalculatorState): SoftKey[] {
  if (s.alpha?.active) {
    if (s.alpha.mode === 'ALPHA') {
      return ALPHA_GROUPS.map((g, idx) => ({
        label: g.label,
        action: 'ALPHA_GROUP',
        payload: String(idx),
      }));
    }
    if (s.alpha.mode === 'ALPHA_SUB') {
      const grp = ALPHA_GROUPS[s.alpha.subGroup];
      return [
        ...grp.chars.map((c) => ({
          label: c === ' ' ? '␣' : c,
          action: 'ALPHA_CHAR',
          payload: c,
        })),
        { label: 'OTHER', action: 'ALPHA_OTHER' },
      ];
    }
    if (s.alpha.mode === 'ALPHA_OTHER') {
      const page = ALPHA_OTHER_PAGES[s.alpha.otherPage % ALPHA_OTHER_PAGES.length];
      return [
        ...page.map((c) => ({ label: c, action: 'ALPHA_CHAR', payload: c })),
        { label: 'MORE', action: 'ALPHA_OTHER_MORE' },
      ];
    }
    // ALPHA_EDIT
    return [
      { label: 'DEL', action: 'ALPHA_DEL' },
      { label: '<<-', action: 'ALPHA_FAR_LEFT' },
      { label: '<-', action: 'ALPHA_LEFT' },
      { label: '->', action: 'ALPHA_RIGHT' },
      { label: '->>', action: 'ALPHA_FAR_RIGHT' },
      { label: 'ALPHA', action: 'ALPHA_SHOW' },
    ];
  }

  switch (s.menu) {
    case 'MAIN':
      return [
        { label: 'FIN', action: 'MENU', payload: 'FIN' },
        { label: 'BUS', action: 'MENU', payload: 'BUS' },
        { label: 'SUM', action: 'MENU', payload: 'SUM' },
        { label: 'TIME', action: 'MENU', payload: 'TIME' },
        { label: 'SOLVE', action: 'MENU', payload: 'SOLVE' },
        { label: 'CURRX', action: 'MENU', payload: 'CURRX' },
      ];

    case 'FIN':
      return [
        { label: 'TVM', action: 'MENU', payload: 'TVM' },
        { label: 'ICNV', action: 'MENU', payload: 'ICNV' },
        { label: 'CFLO', action: 'MENU', payload: 'CFLO' },
        { label: 'BOND', action: 'MENU', payload: 'BOND' },
        { label: 'DEPRC', action: 'MENU', payload: 'DEPRC' },
        { label: '', action: 'NONE' },
      ];

    case 'TVM':
      return [
        { label: 'N', action: 'TVM_VAR', payload: 'n' },
        { label: 'I%YR', action: 'TVM_VAR', payload: 'iYr' },
        { label: 'PV', action: 'TVM_VAR', payload: 'pv' },
        { label: 'PMT', action: 'TVM_VAR', payload: 'pmt' },
        { label: 'FV', action: 'TVM_VAR', payload: 'fv' },
        { label: 'OTHER', action: 'MENU', payload: 'TVM_OTHER' },
      ];

    case 'TVM_OTHER':
      return [
        { label: 'P/YR', action: 'TVM_PYR' },
        { label: 'BEG', action: 'TVM_BEG' },
        { label: 'END', action: 'TVM_END' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'AMRT', action: 'MENU', payload: 'AMRT' },
      ];

    case 'AMRT':
      return [
        { label: '#P', action: 'AMRT_P' },
        { label: 'INT', action: 'AMRT_INT' },
        { label: 'PRIN', action: 'AMRT_PRIN' },
        { label: 'BAL', action: 'AMRT_BAL' },
        { label: 'NEXT', action: 'AMRT_NEXT' },
        { label: 'TABLE', action: 'MENU', payload: 'AMRT_TABLE' },
      ];

    case 'AMRT_TABLE':
      return [
        { label: 'FIRST', action: 'AMRT_T_FIRST' },
        { label: 'LAST', action: 'AMRT_T_LAST' },
        { label: 'INCR', action: 'AMRT_T_INCR' },
        { label: 'GO', action: 'AMRT_T_GO' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'ICNV':
      return [
        { label: 'PER', action: 'MENU', payload: 'ICNV_PER' },
        { label: 'CONT', action: 'MENU', payload: 'ICNV_CONT' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'ICNV_PER':
      return [
        { label: 'NOM%', action: 'ICNV_NOM', payload: 'PER' },
        { label: 'EFF%', action: 'ICNV_EFF', payload: 'PER' },
        { label: 'P', action: 'ICNV_P' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'ICNV_CONT':
      return [
        { label: 'NOM%', action: 'ICNV_NOM', payload: 'CONT' },
        { label: 'EFF%', action: 'ICNV_EFF', payload: 'CONT' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'CFLO':
      return [
        { label: 'CALC', action: 'CFLO_OPEN_CALC' },
        { label: 'INSR', action: 'CFLO_INSR' },
        { label: 'DELET', action: 'CFLO_DELET' },
        { label: 'NAME', action: 'CFLO_NAME' },
        { label: 'GET', action: 'CFLO_OPEN_GET' },
        { label: '#T?', action: 'CFLO_TOGGLE_T' },
      ];

    case 'CFLO_CALC':
      return [
        { label: 'TOTAL', action: 'CFLO_TOTAL' },
        { label: 'IRR%', action: 'CFLO_IRR' },
        { label: 'I%', action: 'CFLO_I' },
        { label: 'NPV', action: 'CFLO_NPV' },
        { label: 'NUS', action: 'CFLO_NUS' },
        { label: 'NFV', action: 'CFLO_NFV' },
      ];

    case 'CFLO_GET': {
      const items: SoftKey[] = [{ label: '*NEW', action: 'CFLO_GET_NEW' }];
      for (const l of s.cfloSaved) {
        items.push({ label: l.name.slice(0, 5), action: 'CFLO_GET_LIST', payload: l.name });
      }
      return paginateSoftKeys(items, s.cfloGetPage, 'CFLO_GET_MORE');
    }

    case 'CFLO_CONFIRM_CLR':
      return [
        { label: 'YES', action: 'CFLO_CLR_YES' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'NO', action: 'CFLO_CLR_NO' },
      ];

    case 'CFLO_CONFIRM_CLR_NAME':
      return [
        { label: 'YES', action: 'CFLO_CLR_NAME_YES' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'NO', action: 'CFLO_CLR_NAME_NO' },
      ];

    case 'BOND':
      return [
        { label: 'TYPE', action: 'MENU', payload: 'BOND_TYPE' },
        { label: 'SETT', action: 'BOND_SETT' },
        { label: 'MAT', action: 'BOND_MAT' },
        { label: 'CPN%', action: 'BOND_CPN' },
        { label: 'CALL', action: 'BOND_CALL' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'BOND_2' },
      ];

    case 'BOND_2':
      return [
        { label: 'YLD%', action: 'BOND_YLD' },
        { label: 'PRICE', action: 'BOND_PRICE' },
        { label: 'ACCRU', action: 'BOND_ACCRU' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'BOND' },
      ];

    case 'BOND_TYPE':
      return [
        { label: '360', action: 'BOND_SET_360' },
        { label: 'A/A', action: 'BOND_SET_AA' },
        { label: 'SEMI', action: 'BOND_SET_SEMI' },
        { label: 'ANN', action: 'BOND_SET_ANN' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'DEPRC':
      return [
        { label: 'BASIS', action: 'DEPRC_BASIS' },
        { label: 'SALV', action: 'DEPRC_SALV' },
        { label: 'LIFE', action: 'DEPRC_LIFE' },
        { label: 'ACRS%', action: 'DEPRC_ACRSPCT' },
        { label: 'ACRS', action: 'DEPRC_ACRS' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'DEPRC_2' },
      ];

    case 'DEPRC_2':
      return [
        { label: 'YR#', action: 'DEPRC_YR' },
        { label: 'FACT%', action: 'DEPRC_FACT' },
        { label: 'DB', action: 'DEPRC_DB' },
        { label: 'SOYD', action: 'DEPRC_SOYD' },
        { label: 'SL', action: 'DEPRC_SL' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'DEPRC' },
      ];

    case 'BUS':
      return [
        { label: '%CHG', action: 'MENU', payload: 'BUS_CHG' },
        { label: '%TOTL', action: 'MENU', payload: 'BUS_TOTL' },
        { label: 'MU%C', action: 'MENU', payload: 'BUS_MUC' },
        { label: 'MU%P', action: 'MENU', payload: 'BUS_MUP' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'BUS_CHG':
      return [
        { label: 'OLD', action: 'BUS_OLD' },
        { label: 'NEW', action: 'BUS_NEW' },
        { label: '%CH', action: 'BUS_PCTCHG' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'BUS_TOTL':
      return [
        { label: 'TOTAL', action: 'BUS_TOTAL' },
        { label: 'PART', action: 'BUS_PART' },
        { label: '%T', action: 'BUS_PCTT' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'BUS_MUC':
      return [
        { label: 'COST', action: 'BUS_COST', payload: 'MUC' },
        { label: 'PRICE', action: 'BUS_PRICE', payload: 'MUC' },
        { label: 'M%C', action: 'BUS_MUC' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'BUS_MUP':
      return [
        { label: 'COST', action: 'BUS_COST', payload: 'MUP' },
        { label: 'PRICE', action: 'BUS_PRICE', payload: 'MUP' },
        { label: 'M%P', action: 'BUS_MUP' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'SUM':
      return [
        { label: 'CALC', action: 'MENU', payload: 'SUM_CALC' },
        { label: 'INSR', action: 'SUM_INSR' },
        { label: 'DELET', action: 'SUM_DELET' },
        { label: 'NAME', action: 'SUM_NAME' },
        { label: 'GET', action: 'SUM_OPEN_GET' },
        { label: 'TOTAL', action: 'SUM_TOTAL' },
      ];

    case 'SUM_CALC':
      return [
        { label: 'TOTAL', action: 'SUM_TOTAL' },
        { label: 'MEAN', action: 'SUM_MEAN' },
        { label: 'MEDN', action: 'SUM_MEDN' },
        { label: 'STDEV', action: 'SUM_STDEV' },
        { label: 'RANG', action: 'SUM_RANG' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'SUM_CALC_2' },
      ];

    case 'SUM_CALC_2':
      return [
        { label: 'MIN', action: 'SUM_MIN' },
        { label: 'MAX', action: 'SUM_MAX' },
        { label: 'SORT', action: 'SUM_SORT' },
        { label: 'FRCST', action: 'SUM_OPEN_FRCST' },
        { label: '', action: 'NONE' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'SUM_CALC' },
      ];

    case 'SUM_GET': {
      const items: SoftKey[] = [{ label: '*NEW', action: 'SUM_GET_NEW' }];
      for (const l of s.sumSaved) {
        items.push({ label: l.name.slice(0, 5), action: 'SUM_GET_LIST', payload: l.name });
      }
      return paginateSoftKeys(items, s.sumGetPage, 'SUM_GET_MORE');
    }

    case 'SUM_FRCST_SEL_X':
    case 'SUM_FRCST_SEL_Y': {
      const action = s.menu === 'SUM_FRCST_SEL_X' ? 'FRCST_PICK_X' : 'FRCST_PICK_Y';
      const items: SoftKey[] = [];
      if (s.sumCurrent.items.length > 0) {
        items.push({
          label: s.sumCurrent.name ? s.sumCurrent.name.slice(0, 5) : '*CURR',
          action,
          payload: '__CURR__',
        });
      }
      for (const l of s.sumSaved) {
        items.push({ label: l.name.slice(0, 5), action, payload: l.name });
      }
      return paginateSoftKeys(items, s.sumGetPage, 'SUM_GET_MORE');
    }

    case 'SUM_FRCST':
      return [
        { label: getSumLabelByKey(s, s.frcst.xListKey), action: 'FRCST_X' },
        { label: getSumLabelByKey(s, s.frcst.yListKey), action: 'FRCST_Y' },
        { label: 'CORR', action: 'FRCST_CORR' },
        { label: 'M', action: 'FRCST_M' },
        { label: 'B', action: 'FRCST_B' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'SUM_FRCST_2' },
      ];

    case 'SUM_FRCST_2':
      return [
        { label: 'MODL', action: 'MENU', payload: 'SUM_FRCST_MODL' },
        { label: 'W.MN', action: 'FRCST_WMN' },
        { label: 'G.SD', action: 'FRCST_GSD' },
        { label: '', action: 'NONE' },
        { label: 'SIZE', action: 'FRCST_SIZE' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'SUM_FRCST_3' },
      ];

    case 'SUM_FRCST_3':
      return [
        { label: 'ΣX', action: 'FRCST_SUMX' },
        { label: 'ΣY', action: 'FRCST_SUMY' },
        { label: 'ΣX2', action: 'FRCST_SUMX2' },
        { label: 'ΣY2', action: 'FRCST_SUMY2' },
        { label: 'ΣXY', action: 'FRCST_SUMXY' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'SUM_FRCST' },
      ];

    case 'SUM_FRCST_MODL':
      return [
        { label: 'LIN', action: 'FRCST_SET_MODL', payload: 'LIN' },
        { label: 'LOG', action: 'FRCST_SET_MODL', payload: 'LOG' },
        { label: 'EXP', action: 'FRCST_SET_MODL', payload: 'EXP' },
        { label: 'PWR', action: 'FRCST_SET_MODL', payload: 'PWR' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'SUM_CONFIRM_CLR':
      return [
        { label: 'YES', action: 'SUM_CLR_YES' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'NO', action: 'SUM_CLR_NO' },
      ];

    case 'SUM_CONFIRM_CLR_NAME':
      return [
        { label: 'YES', action: 'SUM_CLR_NAME_YES' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'NO', action: 'SUM_CLR_NAME_NO' },
      ];

    case 'TIME':
      return [
        { label: 'CALC', action: 'MENU', payload: 'TIME_CALC' },
        { label: 'APPT', action: 'MENU', payload: 'TIME_APPT' },
        { label: 'ADJST', action: 'MENU', payload: 'TIME_ADJST' },
        { label: 'SET', action: 'MENU', payload: 'TIME_SET' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'TIME_CALC':
      return [
        { label: 'DATE1', action: 'TIME_DATE1' },
        { label: 'DATE2', action: 'TIME_DATE2' },
        { label: 'DAYS', action: 'TIME_DAYS' },
        { label: '360D', action: 'TIME_360D' },
        { label: '365D', action: 'TIME_365D' },
        { label: 'TODAY', action: 'TIME_TODAY' },
      ];

    case 'TIME_SET':
      return [
        { label: 'DATE', action: 'TIME_SET_DATE' },
        { label: 'TIME', action: 'TIME_SET_TIME' },
        { label: 'A/PM', action: 'TIME_SET_APM' },
        { label: 'M/D', action: 'TIME_SET_MD' },
        { label: '12/24', action: 'TIME_SET_1224' },
        { label: 'HELP', action: 'TIME_SET_HELP' },
      ];

    case 'TIME_ADJST':
      return [
        { label: '+HR', action: 'TIME_ADJ', payload: '3600000' },
        { label: '-HR', action: 'TIME_ADJ', payload: '-3600000' },
        { label: '+MIN', action: 'TIME_ADJ', payload: '60000' },
        { label: '-MIN', action: 'TIME_ADJ', payload: '-60000' },
        { label: '+SEC', action: 'TIME_ADJ', payload: '1000' },
        { label: '-SEC', action: 'TIME_ADJ', payload: '-1000' },
      ];

    case 'TIME_APPT':
      return [
        { label: 'APT1', action: 'APPT_OPEN', payload: '1' },
        { label: 'APT2', action: 'APPT_OPEN', payload: '2' },
        { label: 'APT3', action: 'APPT_OPEN', payload: '3' },
        { label: 'APT4', action: 'APPT_OPEN', payload: '4' },
        { label: 'APT5', action: 'APPT_OPEN', payload: '5' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'TIME_APPT_2' },
      ];

    case 'TIME_APPT_2':
      return [
        { label: 'APT6', action: 'APPT_OPEN', payload: '6' },
        { label: 'APT7', action: 'APPT_OPEN', payload: '7' },
        { label: 'APT8', action: 'APPT_OPEN', payload: '8' },
        { label: 'APT9', action: 'APPT_OPEN', payload: '9' },
        { label: 'APT10', action: 'APPT_OPEN', payload: '10' },
        { label: 'MORE', action: 'REPLACE_MENU', payload: 'TIME_APPT' },
      ];

    case 'TIME_APPT_EDIT':
      return [
        { label: 'DATE', action: 'APPT_DATE' },
        { label: 'TIME', action: 'APPT_TIME' },
        { label: 'A/PM', action: 'APPT_APM' },
        { label: 'MSG', action: 'APPT_MSG' },
        { label: 'RPT', action: 'MENU', payload: 'TIME_APPT_RPT' },
        { label: 'HELP', action: 'TIME_SET_HELP' },
      ];

    case 'TIME_APPT_RPT':
      return [
        { label: 'NONE', action: 'APPT_RPT_SET', payload: 'NONE' },
        { label: 'MIN', action: 'APPT_RPT_SET', payload: 'MIN' },
        { label: 'HOUR', action: 'APPT_RPT_SET', payload: 'HOUR' },
        { label: 'DAY', action: 'APPT_RPT_SET', payload: 'DAY' },
        { label: 'WEEK', action: 'APPT_RPT_SET', payload: 'WEEK' },
        { label: '', action: 'NONE' },
      ];

    case 'TIME_APPT_CONFIRM_CLR':
      return [
        { label: 'YES', action: 'APPT_CLR_ALL_YES' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'NO', action: 'APPT_CLR_ALL_NO' },
      ];

    case 'SOLVE':
      return [
        { label: 'CALC', action: 'SOLVE_CALC' },
        { label: 'EDIT', action: 'SOLVE_EDIT' },
        { label: 'DELET', action: 'SOLVE_DELET' },
        { label: 'NEW', action: 'SOLVE_NEW' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'SOLVE_CALC': {
      const eq = s.solveEquations[s.solveIndex];
      const vars = eq?.variables ?? [];
      const items: SoftKey[] = vars.map((v) => ({
        label: v.slice(0, 5),
        action: 'SOLVE_VAR',
        payload: v,
      }));
      return paginateSoftKeys(items, s.solveCalcPage, 'SOLVE_CALC_MORE');
    }

    case 'SOLVE_DELET_VARS':
    case 'SOLVE_DELET_EQ':
    case 'SOLVE_CLR_ALL_VARS':
    case 'SOLVE_CLR_ALL_EQS':
      return [
        { label: 'YES', action: `${s.menu}_YES` },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: 'NO', action: `${s.menu}_NO` },
      ];

    case 'CURRX':
      return [
        { label: s.currx.curr1.slice(0, 5), action: 'CURRX_C1' },
        { label: s.currx.curr2.slice(0, 5), action: 'CURRX_C2' },
        { label: 'RATE', action: 'CURRX_RATE' },
        { label: 'C.STO', action: 'MENU', payload: 'CURRX_STO' },
        { label: 'C.RCL', action: 'MENU', payload: 'CURRX_RCL' },
        { label: 'SELCT', action: 'CURRX_OPEN_SELCT' },
      ];

    case 'CURRX_SELCT': {
      const items: SoftKey[] = CURRENCY_LIST.map((c) => ({
        label: c.code.slice(0, 5),
        action: 'CURRX_PICK',
        payload: c.code,
      }));
      return paginateSoftKeys(items, s.currx.selectPage, 'CURRX_SELCT_MORE');
    }

    case 'CURRX_STO':
    case 'CURRX_RCL': {
      const act = s.menu === 'CURRX_STO' ? 'CURRX_STO_SLOT' : 'CURRX_RCL_SLOT';
      return s.currx.slots.map((slot, idx) => ({
        label: slot ? `${slot.curr1.slice(0, 2)}/${slot.curr2.slice(0, 2)}` : `---`,
        action: act,
        payload: String(idx),
      }));
    }

    case 'DSP':
      return [
        { label: 'FIX', action: 'DSP_FIX' },
        { label: 'ALL', action: 'DSP_ALL' },
        { label: '.', action: 'DSP_DOT' },
        { label: ',', action: 'DSP_COMMA' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'DSP_FIX_PROMPT':
      return [
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
        { label: '', action: 'NONE' },
      ];

    case 'MATH':
      return [
        { label: 'LOG', action: 'MATH_LOG' },
        { label: '10^X', action: 'MATH_ALOG' },
        { label: 'LN', action: 'MATH_LN' },
        { label: 'EXP', action: 'MATH_EXP' },
        { label: 'N!', action: 'MATH_FACT' },
        { label: 'PI', action: 'MATH_PI' },
      ];

    case 'MODES':
      return [
        { label: 'BEEP', action: 'MODES_BEEP' },
        { label: 'PRNT', action: 'MODES_PRNT' },
        { label: 'DBL', action: 'MODES_DBL' },
        { label: 'ALG', action: 'MODES_ALG' },
        { label: 'RPN', action: 'MODES_RPN' },
        { label: 'INTL', action: 'REPLACE_MENU', payload: 'MODES_INTL' },
      ];

    case 'MODES_INTL':
      return [
        { label: 'DEUT', action: 'MODES_LANG', payload: 'DEUT' },
        { label: 'ENGL', action: 'MODES_LANG', payload: 'ENGL' },
        { label: 'ESPÑ', action: 'MODES_LANG', payload: 'ESPN' },
        { label: 'FRAN', action: 'MODES_LANG', payload: 'FRAN' },
        { label: 'ITAL', action: 'MODES_LANG', payload: 'ITAL' },
        { label: 'PORT', action: 'MODES_LANG', payload: 'PORT' },
      ];

    case 'PRINTER':
      return [
        { label: 'LIST', action: 'PRT_LIST' },
        { label: 'STK', action: 'PRT_STK' },
        { label: 'REGS', action: 'PRT_REGS' },
        { label: 'TIME', action: 'PRT_TIME' },
        { label: 'MSG', action: 'PRT_MSG' },
        { label: 'TRACE', action: 'PRT_TRACE' },
      ];
  }
}

function paginateSoftKeys(items: SoftKey[], page: number, moreAction: string): SoftKey[] {
  if (items.length <= 6) {
    const padded = [...items];
    while (padded.length < 6) padded.push({ label: '', action: 'NONE' });
    return padded;
  }
  const pageCount = Math.ceil(items.length / 5);
  const p = ((page % pageCount) + pageCount) % pageCount;
  const slice = items.slice(p * 5, p * 5 + 5);
  while (slice.length < 5) slice.push({ label: '', action: 'NONE' });
  slice.push({ label: 'MORE', action: moreAction });
  return slice;
}

// ======================== LCD View Renderer ========================

export function getLcdView(s: CalculatorState): LcdView {
  const hasDueAppt = s.time.appointments.some((a) => a.pastDue);
  const annunciators = {
    shift: s.shiftActive,
    printer: s.printingAnnunciator || s.printerTrace,
    alarm: hasDueAppt,
    battery: false,
    rpn: s.entryMode === 'RPN',
  };

  if (!s.isOn) {
    return {
      line1: '',
      line2: '',
      softKeys: [],
      showCursor: false,
      annunciators: { shift: false, printer: false, alarm: false, battery: false, rpn: false },
    };
  }

  // SHOW full precision hold
  if (s.showingAll) {
    const val = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
    return {
      line1: 'FULL PRECISION IS:',
      line2: fmt(s, val, true),
      softKeys: [],
      showCursor: false,
      annunciators,
    };
  }

  const softKeys = getSoftKeys(s);

  // ALPHA editor view
  if (s.alpha?.active) {
    const buf = s.alpha.buffer;
    const cur = s.alpha.cursor;
    let display = buf;
    if (buf.length === 0) {
      display = s.alpha.prompt;
    } else if (buf.length > 21) {
      const start = Math.max(0, Math.min(cur - 16, buf.length - 20));
      const slice = buf.slice(start, start + 20);
      display = `${start > 0 ? '…' : ''}${slice}${start + 20 < buf.length ? '…' : ''}`;
    }
    return {
      line1: display,
      line2: null,
      softKeys,
      showCursor: buf.length > 0,
      annunciators,
    };
  }

  // Two-line status or error message
  if (s.message !== null) {
    return {
      line1: s.message,
      line2: s.messageLine2,
      softKeys: s.messageLine2 ? [] : softKeys,
      showCursor: false,
      annunciators,
    };
  }

  // Special full-line views for menus
  if (s.menu === 'DSP_FIX_PROMPT') {
    return {
      line1: `FIX: ${s.entering ? s.entryBuffer : ''}`,
      line2: 'KEY 0-11; PRESS [INPUT]',
      softKeys: [],
      showCursor: true,
      annunciators,
    };
  }

  if (s.menu === 'TIME' && !s.entering && !hasPendingAlgExpression(s) && !s.algCurrentResultLabel) {
    const now = getCurrentTime(s);
    const d = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
    const dow = dayOfWeekName(d);
    const mm = String(d.month).padStart(2, '0');
    const dd = String(d.day).padStart(2, '0');
    const yy = String(d.year % 100).padStart(2, '0');
    const dateStr = s.time.dateFormat === 'MDY' ? `${mm}/${dd}/${yy}` : `${dd}.${mm}.${yy}`;
    let hr = now.getHours();
    let suffix = '';
    if (s.time.timeFormat === '12') {
      suffix = hr >= 12 ? 'P' : 'A';
      hr = hr % 12 || 12;
    }
    const timeStr = `${String(hr).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}${suffix}`;
    return {
      line1: `${dow} ${dateStr} ${timeStr}`,
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  if ((s.menu === 'TIME_APPT' || s.menu === 'TIME_APPT_2') && !s.entering) {
    const setIds = s.time.appointments.filter((a) => a.set).map((a) => a.id);
    const dueIds = s.time.appointments.filter((a) => a.pastDue).map((a) => a.id);
    const parts: string[] = [];
    if (dueIds.length) parts.push(`DUE:${dueIds.join(',')}`);
    if (setIds.length) parts.push(`SET:${setIds.join(',')}`);
    return {
      line1: parts.length ? parts.join(' ') : 'NO APPOINTMENTS SET',
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  if (s.menu === 'TIME_APPT_EDIT' && !s.entering) {
    const a = s.time.appointments[s.time.selectedAppt - 1];
    if (!a.set) {
      return {
        line1: `${a.id}: 00/00/00  12:00A`,
        line2: null,
        softKeys,
        showCursor: false,
        annunciators,
      };
    }
    const mm = String(a.month).padStart(2, '0');
    const dd = String(a.day).padStart(2, '0');
    const yy = String(a.year % 100).padStart(2, '0');
    const dStr = s.time.dateFormat === 'MDY' ? `${mm}/${dd}/${yy}` : `${dd}.${mm}.${yy}`;
    let h = a.hour;
    let ap = '';
    if (s.time.timeFormat === '12') {
      ap = h >= 12 ? 'P' : 'A';
      h = h % 12 || 12;
    }
    const tStr = `${String(h).padStart(2, '0')}:${String(a.minute).padStart(2, '0')}${ap}`;
    return {
      line1: `${a.id}: ${dStr} ${tStr}`,
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  // CFLO list entry view
  if (s.menu === 'CFLO' && !s.entering && !hasPendingAlgExpression(s)) {
    const list = s.cfloCurrent;
    let line1: string;
    if (s.cfloIndex === 0) {
      line1 = list.initial === null ? 'FLOW(0)=?' : `FLOW(0)=${fmt(s, list.initial)}`;
    } else if (s.cfloIndex <= list.flows.length) {
      const entry = list.flows[s.cfloIndex - 1];
      if (s.cfloAtTimesPrompt) {
        line1 = `#TIMES(${s.cfloIndex})=${entry.times}`;
      } else {
        line1 = `FLOW(${s.cfloIndex})=${fmt(s, entry.amount)}`;
      }
    } else {
      line1 = `FLOW(${list.flows.length + 1})=?`;
    }
    return {
      line1,
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  // SUM list entry view
  if (s.menu === 'SUM' && !s.entering && !hasPendingAlgExpression(s)) {
    const list = s.sumCurrent;
    let line1: string;
    if (s.sumIndex <= list.items.length) {
      line1 = `ITEM(${s.sumIndex})=${fmt(s, list.items[s.sumIndex - 1])}`;
    } else {
      line1 = `ITEM(${list.items.length + 1})=?`;
    }
    return {
      line1,
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  // SOLVE equation list view
  if (s.menu === 'SOLVE' && !s.entering) {
    let line1: string;
    if (s.solveEquations.length === 0) {
      line1 = '{NEW} FOR NEW EQUATION';
    } else if (s.solveIndex < 0) {
      line1 = '<TOP OF LIST>';
    } else if (s.solveIndex >= s.solveEquations.length) {
      line1 = '<BOTTOM OF LIST>';
    } else {
      const eqText = s.solveEquations[s.solveIndex].text;
      line1 = eqText.length > 22 ? `${eqText.slice(0, 21)}…` : eqText;
    }
    return {
      line1,
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  // Pending STO / RCL indicator
  if (s.pendingOp) {
    const prefix =
      s.pendingOp.type === 'STO'
        ? `STO${s.pendingOp.arith ? opSymbol(s.pendingOp.arith) : ''} _`
        : 'RCL _';
    return {
      line1: prefix,
      line2: null,
      softKeys,
      showCursor: false,
      annunciators,
    };
  }

  // Standard Calculator Line
  let calcLine: string;
  let showCursor = false;

  if (s.entering) {
    if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) {
      calcLine = rebuildAlgDisplay(s);
    } else {
      calcLine = s.entryBuffer;
    }
    showCursor = true;
  } else if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) {
    calcLine = s.algDisplayExpr || rebuildAlgDisplay(s);
    showCursor = true;
  } else if (s.algCurrentResultLabel) {
    calcLine = s.algCurrentResultLabel;
  } else {
    calcLine = fmt(s, s.stack[0] ?? 0);
  }

  // Right-scroll if calcLine exceeds 22 chars
  if (calcLine.length > 21) {
    calcLine = `…${calcLine.slice(-20)}`;
  }

  return {
    line1: calcLine,
    line2: null,
    softKeys,
    showCursor,
    annunciators,
  };
}

// ======================== Main Key Dispatcher ========================

export function pressKey(prevState: CalculatorState, key: PhysicalKey): CalculatorState {
  const s = cloneState(prevState);
  s.showingAll = false;
  s.printingAnnunciator = false;

  // Power ON via CLR when off
  if (!s.isOn) {
    if (key === 'CLR') {
      s.isOn = true;
      s.shiftActive = false;
    }
    return s;
  }

  // SHIFT key toggles shift annunciator
  if (key === 'SHIFT') {
    s.shiftActive = !s.shiftActive;
    return s;
  }

  const shifted = s.shiftActive;
  s.shiftActive = false;

  // Handle SHIFT + OFF (SHIFT + CLR)
  if (shifted && key === 'CLR') {
    s.isOn = false;
    clearMessage(s);
    return s;
  }

  // Handle SHIFT + MAIN (SHIFT + EXIT)
  if (shifted && key === 'EXIT') {
    s.alpha = null;
    s.pendingOp = null;
    s.overlayReturnMenu = null;
    s.menuHistory = [];
    s.menu = 'MAIN';
    clearMessage(s);
    return s;
  }

  // Handle SHIFT + SHOW (SHIFT + DOT)
  if (shifted && key === 'DOT') {
    s.showingAll = true;
    return s;
  }

  // Handle SHIFT + MEM (SHIFT + 0)
  if (shifted && key === '0') {
    const { bytes, pct } = estimateFreeMemory(s);
    setStatus(s, 'AVAILABLE MEMORY:', `${bytes.toLocaleString('en-US')} BYTES  ${pct}%`);
    return s;
  }

  // Handle SHIFT + MATH (SHIFT + PCT) — works even inside ALPHA as typing aid!
  if (shifted && key === 'PCT') {
    openOverlayMenu(s, 'MATH');
    clearMessage(s);
    return s;
  }

  // Handle SHIFT + MODES (SHIFT + DSP)
  if (shifted && key === 'DSP') {
    openOverlayMenu(s, 'MODES');
    clearMessage(s);
    return s;
  }

  // Handle SHIFT + PRINTER (SHIFT + PRT)
  if (shifted && key === 'PRT') {
    openOverlayMenu(s, 'PRINTER');
    clearMessage(s);
    return s;
  }

  // Handle DSP (unshifted)
  if (!shifted && key === 'DSP' && !s.alpha?.active) {
    openOverlayMenu(s, 'DSP');
    setStatus(s, 'SELECT DISPLAY FORMAT');
    return s;
  }

  // Handle PRT (unshifted) — print current display line
  if (!shifted && key === 'PRT' && !s.alpha?.active) {
    const view = getLcdView(s);
    appendPrint(s, view.line1);
    s.printingAnnunciator = true;
    return s;
  }

  // Remember if a 2-line list-entry display was active before clearing transient messages
  const wasListEntryDisplay =
    (s.menu === 'CFLO' || s.menu === 'SUM') && s.messageLine2 !== null && !s.isError;

  // If an error or two-line message is showing, CLR or BACK clears it without further action
  if (s.message !== null && (key === 'CLR' || key === 'BACK') && !shifted && !s.alpha?.active) {
    clearMessage(s);
    return s;
  }
  // In CFLO/SUM list entry mode, EXIT ends list entry and restores the CFLO/SUM soft-key menu
  if (wasListEntryDisplay && key === 'EXIT' && !shifted && !s.alpha?.active) {
    clearMessage(s);
    s.cfloAtTimesPrompt = false;
    return s;
  }
  // Any other key clears transient messages first
  if (s.message !== null && !s.alpha?.active) {
    clearMessage(s);
  }

  try {
    // 1. ALPHA Text Entry Mode (for SOLVE equations, list names, messages)
    if (s.alpha?.active) {
      handleAlphaKey(s, key, shifted);
      return s;
    }

    // 2. DSP FIX digit prompt
    if (s.menu === 'DSP_FIX_PROMPT') {
      handleDspFixPrompt(s, key);
      return s;
    }

    // 3. Soft menu keys M0..M5
    if (key.startsWith('M') && key.length === 2) {
      const idx = parseInt(key[1], 10);
      handleSoftKey(s, idx, shifted);
      return s;
    }

    // 4. SHIFT + CLR DATA (SHIFT + INPUT)
    if (shifted && key === 'INPUT') {
      handleClearData(s);
      return s;
    }

    // 5. Pending STO / RCL register operations
    if (s.pendingOp !== null) {
      if (handlePendingStoRcl(s, key, shifted)) {
        return s;
      }
    }

    // 6. Standard physical keys
    handleNormalKey(s, key, shifted);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'ERROR';
    setError(s, msg);
  }

  return s;
}

// ======================== ALPHA Key Handler ========================

function handleAlphaKey(s: CalculatorState, key: PhysicalKey, shifted: boolean): void {
  const a = s.alpha!;

  // Soft keys in ALPHA
  if (key.startsWith('M') && key.length === 2) {
    const idx = parseInt(key[1], 10);
    const keys = getSoftKeys(s);
    const sk = keys[idx];
    if (!sk || sk.action === 'NONE') return;

    switch (sk.action) {
      case 'ALPHA_GROUP':
        a.subGroup = parseInt(sk.payload!, 10);
        a.mode = 'ALPHA_SUB';
        return;
      case 'ALPHA_CHAR':
        alphaInsert(s, sk.payload!);
        a.mode = 'ALPHA';
        return;
      case 'ALPHA_OTHER':
        a.otherPage = 0;
        a.mode = 'ALPHA_OTHER';
        return;
      case 'ALPHA_OTHER_MORE':
        a.otherPage = (a.otherPage + 1) % ALPHA_OTHER_PAGES.length;
        return;
      case 'ALPHA_DEL':
        if (a.cursor < a.buffer.length) {
          a.buffer = a.buffer.slice(0, a.cursor) + a.buffer.slice(a.cursor + 1);
        }
        return;
      case 'ALPHA_LEFT':
        a.cursor = Math.max(0, a.cursor - 1);
        return;
      case 'ALPHA_RIGHT':
        a.cursor = Math.min(a.buffer.length, a.cursor + 1);
        return;
      case 'ALPHA_FAR_LEFT':
        a.cursor = Math.max(0, a.cursor - 18);
        return;
      case 'ALPHA_FAR_RIGHT':
        a.cursor = Math.min(a.buffer.length, a.cursor + 18);
        return;
      case 'ALPHA_SHOW':
        a.mode = 'ALPHA';
        return;
    }
    return;
  }

  if (key === 'INPUT') {
    finishAlpha(s);
    return;
  }
  if (key === 'EXIT') {
    if (a.mode === 'ALPHA_SUB' || a.mode === 'ALPHA_OTHER') {
      a.mode = 'ALPHA';
    } else if (a.mode === 'ALPHA') {
      a.mode = 'ALPHA_EDIT';
    } else {
      // Abort editing
      s.alpha = null;
    }
    return;
  }
  if (key === 'CLR') {
    a.buffer = '';
    a.cursor = 0;
    return;
  }
  if (key === 'BACK') {
    if (a.cursor > 0) {
      a.buffer = a.buffer.slice(0, a.cursor - 1) + a.buffer.slice(a.cursor);
      a.cursor--;
    }
    return;
  }

  // Typing aids & keyboard symbols inside ALPHA (Manual p. 167-168)
  if (shifted) {
    if (key === 'DIV') { alphaInsert(s, 'INV('); return; }
    if (key === 'MUL') { alphaInsert(s, '^'); return; }
    if (key === 'SUB') { alphaInsert(s, 'SQRT('); return; }
    if (key === 'ADD') { alphaInsert(s, 'SQ('); return; }
    if (key === 'CHS') { alphaInsert(s, 'E'); return; }
  }

  const charMap: Partial<Record<PhysicalKey, string>> = {
    '0': '0', '1': '1', '2': '2', '3': '3', '4': '4',
    '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
    DOT: '.', ADD: '+', SUB: '-', MUL: '×', DIV: '÷',
    EQ: '=', LPAREN: '(', RPAREN: ')', PCT: '%', CHS: '-',
  };
  if (charMap[key]) {
    alphaInsert(s, charMap[key]!);
  }
}

// ======================== DSP FIX Prompt Handler ========================

function handleDspFixPrompt(s: CalculatorState, key: PhysicalKey): void {
  if (key === 'EXIT') {
    s.entering = false;
    s.entryBuffer = '';
    exitOverlayOrMenu(s);
    return;
  }
  if (key === 'CLR' || key === 'BACK') {
    s.entryBuffer = s.entryBuffer.slice(0, -1);
    return;
  }
  if (key >= '0' && key <= '9') {
    s.entering = true;
    if (s.entryBuffer.length < 2) s.entryBuffer += key;
    return;
  }
  if (key === 'INPUT' || key === 'EQ') {
    const n = parseInt(s.entryBuffer || '2', 10);
    s.entering = false;
    s.entryBuffer = '';
    if (Number.isNaN(n) || n < 0 || n > 11) {
      setError(s, 'INVALID INPUT');
      return;
    }
    s.displayMode = { type: 'FIX', digits: n };
    exitOverlayOrMenu(s);
  }
}

// ======================== Pending STO / RCL Handler ========================

function handlePendingStoRcl(s: CalculatorState, key: PhysicalKey, shifted: boolean): boolean {
  const pending = s.pendingOp!;

  if (key === 'BACK' || key === 'CLR' || key === 'EXIT') {
    s.pendingOp = null;
    return true;
  }

  // Register arithmetic modifier: STO + / - / × / ÷ / y^x
  if (pending.type === 'STO' && !pending.arith) {
    if (!shifted && key === 'ADD') { pending.arith = '+'; return true; }
    if (!shifted && key === 'SUB') { pending.arith = '-'; return true; }
    if (!shifted && key === 'MUL') { pending.arith = '*'; return true; }
    if (!shifted && key === 'DIV') { pending.arith = '/'; return true; }
    if (shifted && key === 'MUL') { pending.arith = '^'; return true; }
  }

  // Storage register 0..9
  if (!shifted && key >= '0' && key <= '9') {
    const regIdx = parseInt(key, 10);
    if (pending.type === 'STO') {
      const val = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
      if (s.entering) {
        s.entering = false;
        s.entryBuffer = '';
        s.stack[0] = val;
      }
      if (pending.arith) {
        const res = applyBinaryOp(s.registers[regIdx], pending.arith, val);
        s.registers[regIdx] = checkNumberRange(res).value;
      } else {
        s.registers[regIdx] = toHP12(val);
      }
      if (s.entryMode === 'RPN') s.stackLiftEnabled = true;
      s.pendingOp = null;
      return true;
    } else {
      // RCL 0..9
      recallVarToLine(s, s.registers[regIdx]);
      return true;
    }
  }

  // RCL INPUT copies current list item to calculator line (Manual p. 98, 126)
  if (pending.type === 'RCL' && key === 'INPUT') {
    if (s.menu === 'CFLO') {
      let val = 0;
      if (s.cfloIndex === 0) val = s.cfloCurrent.initial ?? 0;
      else if (s.cfloIndex <= s.cfloCurrent.flows.length) {
        const entry = s.cfloCurrent.flows[s.cfloIndex - 1];
        val = s.cfloAtTimesPrompt ? entry.times : entry.amount;
      }
      recallVarToLine(s, val);
      return true;
    }
    if (s.menu === 'SUM') {
      const val = s.sumCurrent.items[s.sumIndex - 1] ?? 0;
      recallVarToLine(s, val);
      return true;
    }
  }

  return false;
}

// ======================== Clear Data Handler (SHIFT + CLR DATA) ========================

function handleClearData(s: CalculatorState): void {
  // Always clears stack/history (Manual p. 44, 272)
  s.stack = [0];
  s.lastX = 0;
  s.entering = false;
  s.entryBuffer = '';
  s.stackLiftEnabled = false;
  resetAlgState(s);
  s.algResultJustComputed = false;
  s.algCurrentResultLabel = null;

  switch (s.menu) {
    case 'TVM':
      s.tvm.n = 0;
      s.tvm.iYr = 0;
      s.tvm.pv = 0;
      s.tvm.pmt = 0;
      s.tvm.fv = 0;
      s.tvm.amrtInitialized = false;
      s.tvm.amrtEnd = 0;
      setStatus(s, `${s.tvm.pYr} P/YR  ${s.tvm.beginMode ? 'BEGIN' : 'END'} MODE`);
      break;
    case 'TVM_OTHER':
      s.tvm.pYr = 12;
      s.tvm.beginMode = false;
      setStatus(s, '12 P/YR  END MODE');
      break;
    case 'AMRT':
      s.tvm.amrtInitialized = false;
      s.tvm.amrtStart = 0;
      s.tvm.amrtEnd = 0;
      s.tvm.amrtInt = 0;
      s.tvm.amrtPrin = 0;
      s.tvm.amrtBal = s.tvm.pv;
      setStatus(s, 'KEY #PMTS; PRESS {#P}');
      break;
    case 'ICNV_PER':
    case 'ICNV_CONT':
      s.icnv.nom = 0;
      s.icnv.eff = 0;
      break;
    case 'BOND':
    case 'BOND_2':
      s.bond.sett = 0;
      s.bond.mat = 0;
      s.bond.cpn = 0;
      s.bond.call = 100;
      s.bond.yld = 0;
      s.bond.price = 0;
      s.bond.accru = 0;
      setStatus(s, `${s.bond.calendar === '360' ? '30/360' : 'A/A'} ${s.bond.period === 'SEMI' ? 'SEMIANNUAL' : 'ANNUAL'}`);
      break;
    case 'DEPRC':
    case 'DEPRC_2':
      s.deprc.basis = 0;
      s.deprc.salv = 0;
      s.deprc.life = 0;
      s.deprc.acrsPct = 0;
      s.deprc.yr = 1;
      s.deprc.factPct = 200;
      s.deprc.lastRdv = null;
      break;
    case 'BUS_CHG':
      s.bus.oldVal = 0;
      s.bus.newVal = 0;
      s.bus.pctChg = 0;
      break;
    case 'BUS_TOTL':
      s.bus.total = 0;
      s.bus.part = 0;
      s.bus.pctTotl = 0;
      break;
    case 'BUS_MUC':
    case 'BUS_MUP':
      s.bus.cost = 0;
      s.bus.price = 0;
      s.bus.muC = 0;
      s.bus.muP = 0;
      break;
    case 'CURRX':
      s.currx.val1 = 0;
      s.currx.val2 = 0;
      s.currx.rate = 1;
      s.currx.rateManual = false;
      break;
    case 'TIME_CALC':
      s.time.date1 = 0;
      s.time.date2 = 0;
      s.time.days = 0;
      break;
    case 'TIME_APPT':
    case 'TIME_APPT_2':
      pushMenu(s, 'TIME_APPT_CONFIRM_CLR');
      setStatus(s, 'CLEAR ALL APPTS?');
      break;
    case 'TIME_APPT_EDIT': {
      const a = s.time.appointments[s.time.selectedAppt - 1];
      a.set = false;
      a.pastDue = false;
      a.year = 0;
      a.month = 0;
      a.day = 0;
      a.hour = 0;
      a.minute = 0;
      a.message = '';
      a.repeatUnit = 'NONE';
      a.repeatValue = 0;
      break;
    }
    case 'CFLO':
      pushMenu(s, 'CFLO_CONFIRM_CLR');
      setStatus(s, 'CLEAR THE LIST?');
      break;
    case 'SUM':
      pushMenu(s, 'SUM_CONFIRM_CLR');
      setStatus(s, 'CLEAR THE LIST?');
      break;
    case 'SOLVE':
      pushMenu(s, 'SOLVE_CLR_ALL_VARS');
      setStatus(s, 'DELETE ALL VARIABLES?');
      break;
    case 'SOLVE_CALC': {
      const eq = s.solveEquations[s.solveIndex];
      if (eq) {
        for (const v of eq.variables) {
          s.solveVars[v] = 0;
        }
      }
      s.solvePrevVar = null;
      s.solveGuess1 = null;
      s.solveGuess2 = null;
      break;
    }
    default:
      break;
  }
}

// ======================== Normal Physical Keys Handler ========================

function handleNormalKey(s: CalculatorState, key: PhysicalKey, shifted: boolean): void {
  // Shifted math & utility functions
  if (shifted) {
    switch (key) {
      case 'RCL': {
        // SHIFT + RND: rounds calculator line to current display decimals
        const val = finalizeCurrentValue(s);
        const rounded =
          s.displayMode.type === 'FIX' ? hpRoundFixed(val, s.displayMode.digits) : toHP12(val);
        s.stack[0] = rounded;
        s.algCurrentResultLabel = null;
        return;
      }
      case 'DIV': // 1/x
        applyUnaryMath(s, (x) => {
          if (x === 0) throw new Error('ERROR: ÷0');
          return 1 / x;
        }, '1/X');
        return;
      case 'SUB': // √x
        applyUnaryMath(s, (x) => {
          if (x < 0) throw new Error('ERROR: SQRT(NEG)');
          return Math.sqrt(x);
        }, 'SQRT');
        return;
      case 'ADD': // x²
        applyUnaryMath(s, (x) => x * x, 'X^2');
        return;
      case 'MUL': // y^x
        handleBinaryOperatorKey(s, '^');
        return;
      case 'CHS': // E (scientific notation exponent)
        handleExponentKey(s);
        return;
      case 'LPAREN': // R↓
        rollStackDown(s);
        return;
      case 'RPAREN': // x<>y
        swapXY(s);
        return;
      case 'EQ': // LAST
        handleLastKey(s);
        return;
      case 'UP': // Top of list
        if (s.menu === 'CFLO') {
          s.cfloIndex = 0;
          s.cfloAtTimesPrompt = false;
        } else if (s.menu === 'SUM') {
          s.sumIndex = 1;
        } else if (s.menu === 'SOLVE') {
          s.solveIndex = -1;
        }
        return;
      case 'DOWN': // Bottom of list
        if (s.menu === 'CFLO') {
          s.cfloIndex = s.cfloCurrent.initial === null ? 0 : s.cfloCurrent.flows.length + 1;
          s.cfloAtTimesPrompt = false;
        } else if (s.menu === 'SUM') {
          s.sumIndex = s.sumCurrent.items.length + 1;
        } else if (s.menu === 'SOLVE') {
          s.solveIndex = s.solveEquations.length;
        }
        return;
    }
    return;
  }

  // Unshifted keys
  if ((key >= '0' && key <= '9') || key === 'DOT') {
    handleDigitOrDot(s, key === 'DOT' ? '.' : key);
    return;
  }

  switch (key) {
    case 'ADD':
      handleBinaryOperatorKey(s, '+');
      return;
    case 'SUB':
      if (s.entering && s.entryBuffer.endsWith('E')) {
        s.entryBuffer += '-';
        return;
      }
      handleBinaryOperatorKey(s, '-');
      return;
    case 'MUL':
      handleBinaryOperatorKey(s, '*');
      return;
    case 'DIV':
      handleBinaryOperatorKey(s, '/');
      return;
    case 'PCT':
      handlePercentKey(s);
      return;
    case 'CHS':
      handleChsKey(s);
      return;
    case 'LPAREN':
      if (s.entryMode === 'RPN') {
        rollStackDown(s);
      } else {
        handleOpenParen(s);
      }
      return;
    case 'RPAREN':
      if (s.entryMode === 'RPN') {
        swapXY(s);
      } else {
        handleCloseParen(s);
      }
      return;
    case 'EQ':
      if (s.entryMode === 'RPN') {
        handleRpnEnter(s);
      } else {
        evaluateAlgEquals(s, true);
      }
      return;
    case 'INPUT':
      handleInputKey(s);
      return;
    case 'BACK':
      handleBackspaceKey(s);
      return;
    case 'CLR':
      handleClearKey(s);
      return;
    case 'STO':
      s.pendingOp = { type: 'STO' };
      return;
    case 'RCL':
      s.pendingOp = { type: 'RCL' };
      return;
    case 'EXIT':
      if (s.entering || hasPendingAlgExpression(s)) {
        // In CFLO/SUM list entry, EXIT restores menu cleanly
        if (s.menu === 'CFLO' || s.menu === 'SUM') {
          s.entering = false;
          s.entryBuffer = '';
          resetAlgState(s);
          s.cfloAtTimesPrompt = false;
          return;
        }
      }
      if (s.menu === 'CFLO' && s.cfloAtTimesPrompt) {
        s.cfloAtTimesPrompt = false;
        return;
      }
      exitOverlayOrMenu(s);
      return;
    case 'UP':
      handleUpKey(s);
      return;
    case 'DOWN':
      handleDownKey(s);
      return;
  }
}

function handleDigitOrDot(s: CalculatorState, ch: string): void {
  s.algCurrentResultLabel = null;
  if (!s.entering) {
    if (s.entryMode === 'RPN') {
      rpnLiftIfEnabled(s);
    } else if (s.algResultJustComputed && !hasPendingAlgExpression(s)) {
      s.algResultJustComputed = false;
    }
    s.entering = true;
    s.entryBuffer = ch === '.' ? '0.' : ch;
    return;
  }

  if (ch === '.') {
    if (s.entryBuffer.includes('.') || s.entryBuffer.includes('E')) return;
    s.entryBuffer += '.';
    return;
  }
  if (s.entryBuffer === '0') {
    s.entryBuffer = ch;
  } else if (s.entryBuffer === '-0') {
    s.entryBuffer = `-${ch}`;
  } else if (s.entryBuffer.length < 18) {
    s.entryBuffer += ch;
  }
}

function handleExponentKey(s: CalculatorState): void {
  s.algCurrentResultLabel = null;
  if (!s.entering) {
    if (s.entryMode === 'RPN') rpnLiftIfEnabled(s);
    s.entering = true;
    s.entryBuffer = '1E';
    return;
  }
  if (!s.entryBuffer.includes('E')) {
    s.entryBuffer += 'E';
  }
}

function handleChsKey(s: CalculatorState): void {
  if (s.entering) {
    // Manual p. 47: +/- changes sign of the ENTIRE number, not the exponent!
    if (s.entryBuffer.startsWith('-')) {
      s.entryBuffer = s.entryBuffer.slice(1);
    } else {
      s.entryBuffer = `-${s.entryBuffer}`;
    }
    return;
  }
  s.stack[0] = -(s.stack[0] ?? 0);
  if (Object.is(s.stack[0], -0)) s.stack[0] = 0;
  s.algCurrentResultLabel = null;
  if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) {
    const prefix = rebuildAlgDisplay(s);
    s.algDisplayExpr = `${prefix}${fmt(s, s.stack[0])}`;
  }
}

function handleBackspaceKey(s: CalculatorState): void {
  if (s.entering) {
    if (s.entryBuffer.length <= 1 || s.entryBuffer === '-0') {
      s.entering = false;
      s.entryBuffer = '';
      s.stack[0] = 0;
      if (s.entryMode === 'RPN') s.stackLiftEnabled = false;
    } else {
      s.entryBuffer = s.entryBuffer.slice(0, -1);
      if (s.entryBuffer === '-') {
        s.entering = false;
        s.entryBuffer = '';
        s.stack[0] = 0;
      }
    }
    return;
  }
  // Not entering -> clears current number (and disables RPN stack lift per Manual p. 272)
  s.stack[0] = 0;
  s.algCurrentResultLabel = null;
  s.algDisplayExpr = '';
  if (s.entryMode === 'RPN') {
    s.stackLiftEnabled = false;
  } else {
    resetAlgState(s);
  }
}

function handleClearKey(s: CalculatorState): void {
  s.entering = false;
  s.entryBuffer = '';
  s.stack[0] = 0;
  s.algCurrentResultLabel = null;
  s.algResultJustComputed = false;
  resetAlgState(s);
  if (s.entryMode === 'RPN') {
    s.stackLiftEnabled = false;
  }
}

function handleBinaryOperatorKey(s: CalculatorState, op: '+' | '-' | '*' | '/' | '^'): void {
  if (s.entryMode === 'RPN') {
    const x = commitEntryToX(s);
    const y = s.stack[1] ?? 0;
    s.lastX = x;
    const res = applyBinaryOp(y, op, x);
    const checked = checkNumberRange(res);
    if (checked.warning) setStatus(s, checked.warning);
    // Drop stack: X = res, Y = Z, Z = T, T stays T if length == 4
    if (s.stack.length <= 1) {
      s.stack = [checked.value];
    } else if (s.stack.length < 4) {
      s.stack.splice(0, 2, checked.value);
    } else {
      const t = s.stack[3];
      s.stack = [checked.value, s.stack[2], t, t];
    }
    s.stackLiftEnabled = true;
    s.algCurrentResultLabel = null;
    s.algResultJustComputed = true;
    traceKey(s, opSymbol(op), checked.value);
    return;
  }

  // ALG Mode: left-to-right chain calculation (Manual p. 21, 38-39)
  const frame = s.algFrames[s.algFrames.length - 1];
  const hasNewOperand = s.entering || s.algDisplayExpr.length > 0;
  const operand = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
  s.entering = false;
  s.entryBuffer = '';
  s.algCurrentResultLabel = null;
  s.algResultJustComputed = false;

  if (frame.acc === null) {
    frame.acc = operand;
    frame.op = op;
  } else if (frame.op !== null && hasNewOperand) {
    const intermediate = applyBinaryOp(frame.acc, frame.op, operand);
    const checked = checkNumberRange(intermediate);
    if (checked.warning) setStatus(s, checked.warning);
    frame.acc = checked.value;
    frame.op = op;
    s.stack[0] = checked.value;
  } else {
    // Replace pending operator
    frame.op = op;
  }
  s.algDisplayExpr = '';
  traceKey(s, opSymbol(op), frame.acc ?? undefined);
}

function handleOpenParen(s: CalculatorState): void {
  const frame = s.algFrames[s.algFrames.length - 1];
  if (s.entering) {
    frame.acc = parseEntryBuffer(s.entryBuffer);
    s.entering = false;
    s.entryBuffer = '';
  }
  s.algFrames.push({ acc: null, op: null, exprPrefix: '' });
  s.algDisplayExpr = '';
  s.algCurrentResultLabel = null;
}

function handleCloseParen(s: CalculatorState): void {
  if (s.algFrames.length <= 1) return;
  let val = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
  s.entering = false;
  s.entryBuffer = '';

  const inner = s.algFrames.pop()!;
  if (inner.acc !== null && inner.op !== null) {
    val = applyBinaryOp(inner.acc, inner.op, val);
  }
  const checked = checkNumberRange(val);
  if (checked.warning) setStatus(s, checked.warning);
  s.stack[0] = checked.value;
  const prefix = rebuildAlgDisplay(s);
  s.algDisplayExpr = `${prefix}${fmt(s, checked.value)}`;
}

function handlePercentKey(s: CalculatorState): void {
  if (s.entryMode === 'RPN') {
    // Manual p. 265: 200 ENTER 27 % -> 54.00 (Y remains 200!)
    const x = commitEntryToX(s);
    const y = s.stack[1] ?? 0;
    s.lastX = x;
    const res = checkNumberRange((y * x) / 100);
    s.stack[0] = res.value;
    s.stackLiftEnabled = true;
    s.algCurrentResultLabel = null;
    s.algResultJustComputed = true;
    return;
  }

  // ALG Mode (Manual p. 40):
  // If preceded by + or -, computes acc * (x / 100); otherwise divides x by 100
  const x = s.entering ? parseEntryBuffer(s.entryBuffer) : (s.stack[0] ?? 0);
  s.entering = false;
  s.entryBuffer = '';
  const frame = s.algFrames[s.algFrames.length - 1];
  let pctVal: number;
  if (frame.acc !== null && (frame.op === '+' || frame.op === '-')) {
    pctVal = checkNumberRange((frame.acc * x) / 100).value;
  } else {
    pctVal = checkNumberRange(x / 100).value;
  }
  s.stack[0] = pctVal;
  s.algCurrentResultLabel = null;
  if (hasPendingAlgExpression(s)) {
    const prefix = rebuildAlgDisplay(s);
    s.algDisplayExpr = `${prefix}${fmt(s, pctVal)}`;
  } else {
    s.algResultJustComputed = true;
  }
}

function handleRpnEnter(s: CalculatorState): void {
  const x = commitEntryToX(s);
  s.stack.unshift(x);
  if (s.stack.length > 4) s.stack.length = 4;
  s.stackLiftEnabled = false;
  s.algCurrentResultLabel = null;
  s.algResultJustComputed = false;
}

function rollStackDown(s: CalculatorState): void {
  if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) return;
  if (s.entering) commitEntryToX(s);
  if (s.stack.length <= 1) return;
  const x = s.stack.shift()!;
  s.stack.push(x);
  s.algCurrentResultLabel = null;
  if (s.entryMode === 'RPN') s.stackLiftEnabled = true;
}

function rollStackUp(s: CalculatorState): void {
  if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) return;
  if (s.entering) commitEntryToX(s);
  if (s.stack.length <= 1) return;
  const t = s.stack.pop()!;
  s.stack.unshift(t);
  s.algCurrentResultLabel = null;
  if (s.entryMode === 'RPN') s.stackLiftEnabled = true;
}

function swapXY(s: CalculatorState): void {
  if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) return;
  if (s.entering) commitEntryToX(s);
  if (s.stack.length < 2) s.stack.push(0);
  const tmp = s.stack[0];
  s.stack[0] = s.stack[1];
  s.stack[1] = tmp;
  s.algCurrentResultLabel = null;
  if (s.entryMode === 'RPN') s.stackLiftEnabled = true;
}

function handleLastKey(s: CalculatorState): void {
  if (s.entryMode === 'RPN') {
    if (s.entering) {
      commitEntryToX(s);
      s.stackLiftEnabled = true;
    }
    rpnLiftIfEnabled(s);
    s.stack[0] = s.lastX;
    s.stackLiftEnabled = true;
    s.algCurrentResultLabel = null;
  } else {
    // Manual p. 44: copies the number just above the calculator line in history stack (stack[1])
    const prev = s.stack[1] ?? s.lastX;
    s.entering = false;
    s.entryBuffer = '';
    s.stack[0] = prev;
    s.algCurrentResultLabel = null;
    if (hasPendingAlgExpression(s)) {
      const prefix = rebuildAlgDisplay(s);
      s.algDisplayExpr = `${prefix}${fmt(s, prev)}`;
    }
  }
}

function handleUpKey(s: CalculatorState): void {
  if (s.menu === 'CFLO') {
    s.entering = false;
    s.entryBuffer = '';
    if (s.cfloAtTimesPrompt) {
      s.cfloAtTimesPrompt = false;
    } else if (s.cfloIndex > 0) {
      s.cfloIndex--;
      if (s.cfloIndex > 0 && s.cfloPromptTimes) {
        s.cfloAtTimesPrompt = true;
      }
    }
    return;
  }
  if (s.menu === 'SUM') {
    s.entering = false;
    s.entryBuffer = '';
    if (s.sumIndex > 1) s.sumIndex--;
    return;
  }
  if (s.menu === 'SOLVE') {
    if (s.solveEquations.length > 0 && s.solveIndex > -1) {
      s.solveIndex--;
    }
    return;
  }
  rollStackUp(s);
}

function handleDownKey(s: CalculatorState): void {
  // DEPRC: ▼ displays RDV after DB, SOYD, or SL (Manual p. 115, 117)
  if ((s.menu === 'DEPRC' || s.menu === 'DEPRC_2') && s.deprc.lastRdv !== null) {
    showVarResult(s, 'RDV', s.deprc.lastRdv);
    return;
  }
  if (s.menu === 'CFLO') {
    s.entering = false;
    s.entryBuffer = '';
    if (s.cfloIndex === 0) {
      if (s.cfloCurrent.initial !== null) s.cfloIndex = 1;
    } else if (s.cfloIndex <= s.cfloCurrent.flows.length) {
      const entry = s.cfloCurrent.flows[s.cfloIndex - 1];
      if (!s.cfloAtTimesPrompt && (s.cfloPromptTimes || entry.times !== 1)) {
        s.cfloAtTimesPrompt = true;
      } else {
        s.cfloAtTimesPrompt = false;
        s.cfloIndex++;
      }
    }
    return;
  }
  if (s.menu === 'SUM') {
    s.entering = false;
    s.entryBuffer = '';
    if (s.sumIndex <= s.sumCurrent.items.length) {
      s.sumIndex++;
    }
    return;
  }
  if (s.menu === 'SOLVE') {
    if (s.solveEquations.length > 0 && s.solveIndex < s.solveEquations.length) {
      s.solveIndex++;
    }
    return;
  }
  rollStackDown(s);
}

function handleInputKey(s: CalculatorState): void {
  // In CFLO list: store cash flow or #TIMES
  if (s.menu === 'CFLO') {
    const list = s.cfloCurrent;
    const hasValue = s.entering || hasPendingAlgExpression(s) || s.algResultJustComputed;

    if (s.cfloAtTimesPrompt) {
      const entry = list.flows[s.cfloIndex - 1];
      let tVal = entry.times;
      if (hasValue) {
        tVal = Math.round(finalizeCurrentValue(s));
        if (tVal < 1 || tVal > 999) throw new Error('INVALID INPUT');
        entry.times = tVal;
      }
      s.cfloAtTimesPrompt = false;
      s.cfloIndex++;
      s.algResultJustComputed = false;
      setStatus(s, `FLOW(${s.cfloIndex})=?`, fmt(s, tVal));
      return;
    }

    if (!hasValue) {
      // Pressing INPUT without a value shows calculator line or retains current
      return;
    }

    const val = finalizeCurrentValue(s);
    s.algResultJustComputed = false;

    if (s.cfloIndex === 0) {
      list.initial = val;
      s.cfloIndex = 1;
      s.cfloAtTimesPrompt = false;
      setStatus(s, 'FLOW(1)=?', fmt(s, val));
    } else if (s.cfloIndex <= list.flows.length) {
      list.flows[s.cfloIndex - 1].amount = val;
      if (s.cfloPromptTimes) {
        s.cfloAtTimesPrompt = true;
      } else {
        s.cfloIndex++;
      }
    } else {
      list.flows.push({ amount: val, times: 1 });
      if (s.cfloPromptTimes) {
        s.cfloAtTimesPrompt = true;
      } else {
        s.cfloIndex = list.flows.length + 1;
        setStatus(s, `FLOW(${s.cfloIndex})=?`, fmt(s, val));
      }
    }
    return;
  }

  // In SUM list: store item and show running total (Manual p. 123-125)
  if (s.menu === 'SUM') {
    const hasValue = s.entering || hasPendingAlgExpression(s) || s.algResultJustComputed;
    if (!hasValue) return;
    const val = finalizeCurrentValue(s);
    s.algResultJustComputed = false;

    if (s.sumIndex <= s.sumCurrent.items.length) {
      s.sumCurrent.items[s.sumIndex - 1] = val;
      s.sumIndex++;
    } else {
      s.sumCurrent.items.push(val);
      s.sumIndex = s.sumCurrent.items.length + 1;
    }
    const running = sumTotal(s.sumCurrent.items);
    s.stack[0] = running;
    setStatus(s, `ITEM(${s.sumIndex})=?`, `TOTAL=${fmt(s, running)}`);
    return;
  }

  // Outside lists: in RPN mode, INPUT acts as ENTER (Manual p. 264)
  if (s.entryMode === 'RPN') {
    handleRpnEnter(s);
  }
}

// ======================== Soft Menu Key Handler ========================

function handleSoftKey(s: CalculatorState, idx: number, shifted: boolean): void {
  const softKeys = getSoftKeys(s);
  const sk = softKeys[idx];
  if (!sk || sk.action === 'NONE') return;

  const { action, payload } = sk;

  // Navigation actions
  if (action === 'MENU' && payload) {
    const target = payload as MenuId;
    pushMenu(s, target);
    s.algCurrentResultLabel = null;
    s.algResultJustComputed = false;

    if (target === 'TVM') {
      setStatus(s, `${s.tvm.pYr} P/YR  ${s.tvm.beginMode ? 'BEGIN' : 'END'} MODE`);
    } else if (target === 'AMRT') {
      setStatus(s, 'KEY #PMTS; PRESS {#P}');
    } else if (target === 'AMRT_TABLE') {
      setStatus(s, 'PRINT AMORT TABLE');
    } else if (target === 'ICNV') {
      setStatus(s, 'SELECT COMPOUNDING');
    } else if (target === 'ICNV_PER') {
      setStatus(s, 'COMPOUNDING P TIMES/YR');
    } else if (target === 'ICNV_CONT') {
      setStatus(s, 'CONTINUOUS COMPOUNDING');
    } else if (target === 'BOND') {
      setStatus(
        s,
        `${s.bond.calendar === '360' ? '30/360' : 'A/A'} ${s.bond.period === 'SEMI' ? 'SEMIANNUAL' : 'ANNUAL'}`
      );
    } else if (target === 'BOND_TYPE') {
      setStatus(
        s,
        `${s.bond.calendar === '360' ? '30/360' : 'A/A'} ${s.bond.period === 'SEMI' ? 'SEMIANNUAL' : 'ANNUAL'}`
      );
    } else if (target === 'CFLO') {
      s.cfloIndex = s.cfloCurrent.initial === null ? 0 : s.cfloCurrent.flows.length + 1;
      s.cfloAtTimesPrompt = false;
    } else if (target === 'SUM') {
      s.sumIndex = s.sumCurrent.items.length + 1;
    } else if (target === 'CURRX') {
      setStatus(s, formatCurrxRateBanner(s, s.currx.curr1, s.currx.curr2, s.currx.rate));
    } else if (target === 'TIME_APPT_RPT') {
      const a = s.time.appointments[s.time.selectedAppt - 1];
      setStatus(s, a.repeatUnit === 'NONE' ? 'RPT=NONE' : `RPT=${a.repeatValue} ${a.repeatUnit}(S)`);
    }
    return;
  }

  if (action === 'REPLACE_MENU' && payload) {
    goMenuReplace(s, payload as MenuId);
    return;
  }

  // ================= TVM =================
  if (action === 'TVM_VAR' && payload) {
    const field = payload as 'n' | 'iYr' | 'pv' | 'pmt' | 'fv';
    const labels = { n: 'N', iYr: 'I%YR', pv: 'PV', pmt: 'PMT', fv: 'FV' };

    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.tvm[field]);
      return;
    }

    // Special shortcut: SHIFT + N multiplies displayed number by P/YR and stores in N (Manual p. 63)
    if (shifted && field === 'n') {
      const val = finalizeCurrentValue(s);
      s.tvm.n = toHP12(val * s.tvm.pYr);
      showVarResult(s, 'N', s.tvm.n);
      return;
    }

    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      s.tvm[field] = applyVariableStoreOrArith(s, s.tvm[field], val);
      showVarResult(s, labels[field], s.tvm[field]);
    } else {
      let computed: number;
      if (field === 'n') computed = solveTvmN(s.tvm);
      else if (field === 'iYr') computed = solveTvmIYr(s.tvm);
      else if (field === 'pv') computed = solveTvmPV(s.tvm);
      else if (field === 'pmt') computed = solveTvmPMT(s.tvm);
      else computed = solveTvmFV(s.tvm);
      s.tvm[field] = computed;
      showVarResult(s, labels[field], computed, true);
    }
    return;
  }

  if (action === 'TVM_PYR') {
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.tvm.pYr);
      return;
    }
    const val = Math.round(finalizeCurrentValue(s));
    if (val < 1 || val > 999) throw new Error('INVALID INPUT');
    s.tvm.pYr = val;
    setStatus(s, `${s.tvm.pYr} P/YR  ${s.tvm.beginMode ? 'BEGIN' : 'END'} MODE`);
    return;
  }

  if (action === 'TVM_BEG') {
    s.tvm.beginMode = true;
    setStatus(s, `${s.tvm.pYr} P/YR  BEGIN MODE`);
    return;
  }

  if (action === 'TVM_END') {
    s.tvm.beginMode = false;
    setStatus(s, `${s.tvm.pYr} P/YR  END MODE`);
    return;
  }

  // ================= AMRT =================
  if (action === 'AMRT_P') {
    const count = Math.round(finalizeCurrentValue(s));
    const prevEnd = s.tvm.amrtInitialized ? s.tvm.amrtEnd : 0;
    const prevBal = s.tvm.amrtInitialized ? s.tvm.amrtBal : s.tvm.pv;
    const res = computeAmortization(s.tvm, count, s.displayMode, prevEnd, prevBal);
    s.tvm.amrtCount = count;
    s.tvm.amrtStart = res.start;
    s.tvm.amrtEnd = res.end;
    s.tvm.amrtInt = res.interest;
    s.tvm.amrtPrin = res.principal;
    s.tvm.amrtBal = res.balance;
    s.tvm.amrtInitialized = true;
    setStatus(s, `#P=${count} PMTS: ${res.start}-${res.end}`);
    return;
  }

  if (action === 'AMRT_NEXT') {
    const count = s.tvm.amrtCount || 12;
    const prevEnd = s.tvm.amrtInitialized ? s.tvm.amrtEnd : 0;
    const prevBal = s.tvm.amrtInitialized ? s.tvm.amrtBal : s.tvm.pv;
    const res = computeAmortization(s.tvm, count, s.displayMode, prevEnd, prevBal);
    s.tvm.amrtStart = res.start;
    s.tvm.amrtEnd = res.end;
    s.tvm.amrtInt = res.interest;
    s.tvm.amrtPrin = res.principal;
    s.tvm.amrtBal = res.balance;
    s.tvm.amrtInitialized = true;
    setStatus(s, `#P=${count} PMTS: ${res.start}-${res.end}`);
    return;
  }

  if (action === 'AMRT_INT') {
    showVarResult(s, 'INTEREST', s.tvm.amrtInt);
    return;
  }
  if (action === 'AMRT_PRIN') {
    showVarResult(s, 'PRINCIPAL', s.tvm.amrtPrin);
    return;
  }
  if (action === 'AMRT_BAL') {
    showVarResult(s, 'BALANCE', s.tvm.amrtBal);
    return;
  }

  if (action === 'AMRT_T_FIRST') {
    s.tvm.tableFirst = Math.max(1, Math.round(finalizeCurrentValue(s)));
    showVarResult(s, 'FIRST', s.tvm.tableFirst);
    return;
  }
  if (action === 'AMRT_T_LAST') {
    s.tvm.tableLast = Math.max(1, Math.round(finalizeCurrentValue(s)));
    showVarResult(s, 'LAST', s.tvm.tableLast);
    return;
  }
  if (action === 'AMRT_T_INCR') {
    s.tvm.tableIncr = Math.max(1, Math.round(finalizeCurrentValue(s)));
    showVarResult(s, 'INCR', s.tvm.tableIncr);
    return;
  }
  if (action === 'AMRT_T_GO') {
    appendPrint(s, `I%YR=      ${fmt(s, s.tvm.iYr)}`);
    appendPrint(s, `PV=        ${fmt(s, s.tvm.pv)}`);
    appendPrint(s, `PMT=       ${fmt(s, s.tvm.pmt)}`);
    appendPrint(s, `FV=        ${fmt(s, s.tvm.fv)}`);
    appendPrint(s, `P/YR=      ${fmt(s, s.tvm.pYr)}`);
    appendPrint(s, s.tvm.beginMode ? 'BEGIN MODE' : 'END MODE');
    appendPrint(s, '');

    let curEnd = 0;
    let curBal = s.tvm.pv;
    if (s.tvm.tableFirst > 1) {
      const pre = computeAmortization(s.tvm, s.tvm.tableFirst - 1, s.displayMode, 0, s.tvm.pv);
      curEnd = pre.end;
      curBal = pre.balance;
    }
    while (curEnd < s.tvm.tableLast) {
      const step = Math.min(s.tvm.tableIncr, s.tvm.tableLast - curEnd);
      const r = computeAmortization(s.tvm, step, s.displayMode, curEnd, curBal);
      appendPrint(s, `PMTS:${r.start}-${r.end}`);
      appendPrint(s, `INTEREST=  ${fmt(s, r.interest)}`);
      appendPrint(s, `PRINCIPAL= ${fmt(s, r.principal)}`);
      appendPrint(s, `BALANCE=   ${fmt(s, r.balance)}`);
      appendPrint(s, '');
      curEnd = r.end;
      curBal = r.balance;
    }
    s.printingAnnunciator = true;
    setStatus(s, 'AMORT TABLE PRINTED');
    return;
  }

  // ================= ICNV =================
  if (action === 'ICNV_P') {
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.icnv.p);
      return;
    }
    const val = finalizeCurrentValue(s);
    if (val <= 0) throw new Error('INVALID INPUT');
    s.icnv.p = applyVariableStoreOrArith(s, s.icnv.p, val);
    showVarResult(s, 'P', s.icnv.p);
    return;
  }
  if (action === 'ICNV_NOM') {
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.icnv.nom);
      return;
    }
    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      s.icnv.nom = applyVariableStoreOrArith(s, s.icnv.nom, val);
      showVarResult(s, 'NOM%', s.icnv.nom);
    } else {
      const res = payload === 'PER' ? icnvPerNom(s.icnv) : icnvContNom(s.icnv);
      s.icnv.nom = res;
      showVarResult(s, 'NOM%', res, true);
    }
    return;
  }
  if (action === 'ICNV_EFF') {
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.icnv.eff);
      return;
    }
    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      s.icnv.eff = applyVariableStoreOrArith(s, s.icnv.eff, val);
      showVarResult(s, 'EFF%', s.icnv.eff);
    } else {
      const res = payload === 'PER' ? icnvPerEff(s.icnv) : icnvContEff(s.icnv);
      s.icnv.eff = res;
      showVarResult(s, 'EFF%', res, true);
    }
    return;
  }

  // ================= CFLO =================
  if (action === 'CFLO_OPEN_CALC') {
    pushMenu(s, 'CFLO_CALC');
    setStatus(s, 'NPV, NUS, NFV NEED I%');
    return;
  }
  if (action === 'CFLO_TOGGLE_T') {
    s.cfloPromptTimes = !s.cfloPromptTimes;
    setStatus(s, '#TIMES PROMPTING:', s.cfloPromptTimes ? 'ON' : 'OFF');
    return;
  }
  if (action === 'CFLO_INSR') {
    if (s.cfloIndex >= 1 && s.cfloIndex <= s.cfloCurrent.flows.length) {
      s.cfloCurrent.flows.splice(s.cfloIndex - 1, 0, { amount: 0, times: 1 });
      s.cfloAtTimesPrompt = false;
    }
    return;
  }
  if (action === 'CFLO_DELET') {
    if (s.cfloIndex >= 1 && s.cfloIndex <= s.cfloCurrent.flows.length) {
      s.cfloCurrent.flows.splice(s.cfloIndex - 1, 1);
      s.cfloAtTimesPrompt = false;
    }
    return;
  }
  if (action === 'CFLO_NAME') {
    startAlpha(s, 'CFLO_NAME', s.cfloCurrent.name, 'TYPE A NAME; [INPUT]');
    return;
  }
  if (action === 'CFLO_OPEN_GET') {
    const isEmpty = s.cfloCurrent.initial === null && s.cfloCurrent.flows.length === 0;
    if (!isEmpty && !s.cfloCurrent.name) {
      setError(s, 'CURRENT LIST UNNAMED;', 'NAME OR CLEAR THE LIST');
      return;
    }
    s.cfloGetPage = 0;
    pushMenu(s, 'CFLO_GET');
    return;
  }
  if (action === 'CFLO_GET_NEW') {
    if (s.cfloCurrent.name) {
      s.cfloSaved = s.cfloSaved.filter((l) => l.name !== s.cfloCurrent.name);
      s.cfloSaved.push(s.cfloCurrent);
    }
    s.cfloCurrent = { name: '', initial: null, flows: [] };
    s.cfloIndex = 0;
    s.cfloPromptTimes = true;
    s.cfloAtTimesPrompt = false;
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'CFLO_GET_LIST' && payload) {
    if (s.cfloCurrent.name) {
      s.cfloSaved = s.cfloSaved.filter((l) => l.name !== s.cfloCurrent.name);
      s.cfloSaved.push(s.cfloCurrent);
    }
    const targetIdx = s.cfloSaved.findIndex((l) => l.name === payload);
    if (targetIdx >= 0) {
      s.cfloCurrent = s.cfloSaved.splice(targetIdx, 1)[0];
      s.cfloIndex = s.cfloCurrent.initial === null ? 0 : s.cfloCurrent.flows.length + 1;
      s.cfloPromptTimes = true;
      s.cfloAtTimesPrompt = false;
    }
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'CFLO_GET_MORE') {
    s.cfloGetPage++;
    return;
  }
  if (action === 'CFLO_CLR_YES') {
    s.cfloCurrent.initial = null;
    s.cfloCurrent.flows = [];
    s.cfloIndex = 0;
    s.cfloPromptTimes = true;
    s.cfloAtTimesPrompt = false;
    if (s.cfloCurrent.name) {
      goMenuReplace(s, 'CFLO_CONFIRM_CLR_NAME');
      setStatus(s, 'ALSO CLEAR LIST NAME?');
    } else {
      exitOverlayOrMenu(s);
    }
    return;
  }
  if (action === 'CFLO_CLR_NO') {
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'CFLO_CLR_NAME_YES') {
    s.cfloCurrent.name = '';
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'CFLO_CLR_NAME_NO') {
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'CFLO_TOTAL') {
    showVarResult(s, 'TOTAL', cfloTotal(s.cfloCurrent), true);
    return;
  }
  if (action === 'CFLO_I') {
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.cfloI);
      return;
    }
    const val = finalizeCurrentValue(s);
    s.cfloI = applyVariableStoreOrArith(s, s.cfloI, val);
    showVarResult(s, 'I%', s.cfloI);
    return;
  }
  if (action === 'CFLO_NPV') {
    showVarResult(s, 'NPV', cfloNpv(s.cfloCurrent, s.cfloI), true);
    return;
  }
  if (action === 'CFLO_NUS') {
    showVarResult(s, 'NUS', cfloNus(s.cfloCurrent, s.cfloI), true);
    return;
  }
  if (action === 'CFLO_NFV') {
    showVarResult(s, 'NFV', cfloNfv(s.cfloCurrent, s.cfloI), true);
    return;
  }
  if (action === 'CFLO_IRR') {
    let guess: number | null = null;
    if (s.pendingOp?.type === 'STO') {
      s.pendingOp = null;
      guess = finalizeCurrentValue(s);
      s.cfloIrrGuess = guess;
    }
    const out = cfloIrr(s.cfloCurrent, guess);
    if (out.status === 'FOUND' && out.value !== null) {
      showVarResult(s, 'IRR%', out.value, true);
    } else if (out.status === 'MANY_OR_NO') {
      setError(s, 'MANY/NO SOLUTIONS; KEY', 'IN GUESS; [STO] {IRR%}');
    } else if (out.status === 'POS_EXISTS') {
      setError(s, 'IRR%>0 EXISTS; KEY', 'IN GUESS; [STO] {IRR%}');
    } else {
      setError(s, 'NO SOLUTION');
    }
    return;
  }

  // ================= BOND =================
  if (action === 'BOND_SET_360') {
    s.bond.calendar = '360';
    setStatus(s, `30/360 ${s.bond.period === 'SEMI' ? 'SEMIANNUAL' : 'ANNUAL'}`);
    return;
  }
  if (action === 'BOND_SET_AA') {
    s.bond.calendar = 'AA';
    setStatus(s, `A/A ${s.bond.period === 'SEMI' ? 'SEMIANNUAL' : 'ANNUAL'}`);
    return;
  }
  if (action === 'BOND_SET_SEMI') {
    s.bond.period = 'SEMI';
    setStatus(s, `${s.bond.calendar === '360' ? '30/360' : 'A/A'} SEMIANNUAL`);
    return;
  }
  if (action === 'BOND_SET_ANN') {
    s.bond.period = 'ANN';
    setStatus(s, `${s.bond.calendar === '360' ? '30/360' : 'A/A'} ANNUAL`);
    return;
  }
  if (action === 'BOND_SETT') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bond.sett); return; }
    const val = finalizeCurrentValue(s);
    const parsed = parseHPDateNumber(val, s.time.dateFormat, getCurrentTime(s).getFullYear());
    s.bond.sett = formatHPDateNumber(parsed, s.time.dateFormat);
    setStatus(s, 'SETT=', formatHPDateDisplay(parsed, s.time.dateFormat));
    return;
  }
  if (action === 'BOND_MAT') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bond.mat); return; }
    const val = finalizeCurrentValue(s);
    const parsed = parseHPDateNumber(val, s.time.dateFormat, getCurrentTime(s).getFullYear());
    s.bond.mat = formatHPDateNumber(parsed, s.time.dateFormat);
    setStatus(s, 'MAT=', formatHPDateDisplay(parsed, s.time.dateFormat));
    return;
  }
  if (action === 'BOND_CPN') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bond.cpn); return; }
    const val = finalizeCurrentValue(s);
    s.bond.cpn = applyVariableStoreOrArith(s, s.bond.cpn, val);
    showVarResult(s, 'CPN%', s.bond.cpn);
    return;
  }
  if (action === 'BOND_CALL') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bond.call); return; }
    const val = finalizeCurrentValue(s);
    s.bond.call = applyVariableStoreOrArith(s, s.bond.call, val);
    showVarResult(s, 'CALL', s.bond.call);
    return;
  }
  if (action === 'BOND_YLD') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bond.yld); return; }
    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      s.bond.yld = applyVariableStoreOrArith(s, s.bond.yld, val);
      showVarResult(s, 'YLD%', s.bond.yld);
    } else {
      const yld = bondYieldFromPrice(s.bond, s.bond.price, s.time.dateFormat);
      s.bond.yld = yld;
      showVarResult(s, 'YLD%', yld, true);
    }
    return;
  }
  if (action === 'BOND_PRICE') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bond.price); return; }
    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      s.bond.price = applyVariableStoreOrArith(s, s.bond.price, val);
      showVarResult(s, 'PRICE', s.bond.price);
    } else {
      const price = bondPriceFromYield(s.bond, s.bond.yld, s.time.dateFormat);
      s.bond.price = price;
      showVarResult(s, 'PRICE', price, true);
    }
    return;
  }
  if (action === 'BOND_ACCRU') {
    const acc = bondAccruedInterest(s.bond, s.time.dateFormat);
    s.bond.accru = acc;
    if (s.entryMode === 'ALG' && hasPendingAlgExpression(s)) {
      s.stack[0] = acc;
      const prefix = rebuildAlgDisplay(s);
      s.algDisplayExpr = `${prefix}${fmt(s, acc)}`;
      s.algCurrentResultLabel = null;
    } else {
      showVarResult(s, 'ACCRU', acc, true);
    }
    return;
  }

  // ================= DEPRC =================
  if (action === 'DEPRC_BASIS') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.deprc.basis); return; }
    s.deprc.basis = applyVariableStoreOrArith(s, s.deprc.basis, finalizeCurrentValue(s));
    showVarResult(s, 'BASIS', s.deprc.basis);
    return;
  }
  if (action === 'DEPRC_SALV') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.deprc.salv); return; }
    s.deprc.salv = applyVariableStoreOrArith(s, s.deprc.salv, finalizeCurrentValue(s));
    showVarResult(s, 'SALV', s.deprc.salv);
    return;
  }
  if (action === 'DEPRC_LIFE') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.deprc.life); return; }
    s.deprc.life = applyVariableStoreOrArith(s, s.deprc.life, finalizeCurrentValue(s));
    showVarResult(s, 'LIFE', s.deprc.life);
    return;
  }
  if (action === 'DEPRC_ACRSPCT') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.deprc.acrsPct); return; }
    s.deprc.acrsPct = applyVariableStoreOrArith(s, s.deprc.acrsPct, finalizeCurrentValue(s));
    showVarResult(s, 'ACRS%', s.deprc.acrsPct);
    return;
  }
  if (action === 'DEPRC_ACRS') {
    const val = deprcACRS(s.deprc);
    s.deprc.lastRdv = null;
    showVarResult(s, 'ACRS', val, true);
    return;
  }
  if (action === 'DEPRC_YR') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.deprc.yr); return; }
    s.deprc.yr = applyVariableStoreOrArith(s, s.deprc.yr, finalizeCurrentValue(s));
    showVarResult(s, 'YR#', s.deprc.yr);
    return;
  }
  if (action === 'DEPRC_FACT') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.deprc.factPct); return; }
    s.deprc.factPct = applyVariableStoreOrArith(s, s.deprc.factPct, finalizeCurrentValue(s));
    showVarResult(s, 'FACT%', s.deprc.factPct);
    return;
  }
  if (action === 'DEPRC_DB') {
    const r = deprcDB(s.deprc, s.displayMode);
    s.deprc.lastRdv = r.rdv;
    showVarResult(s, 'DB', r.depreciation, true);
    return;
  }
  if (action === 'DEPRC_SOYD') {
    const r = deprcSOYD(s.deprc, s.displayMode);
    s.deprc.lastRdv = r.rdv;
    showVarResult(s, 'SOYD', r.depreciation, true);
    return;
  }
  if (action === 'DEPRC_SL') {
    const r = deprcSL(s.deprc, s.displayMode);
    s.deprc.lastRdv = r.rdv;
    showVarResult(s, 'SL', r.depreciation, true);
    return;
  }

  // ================= BUS =================
  if (action === 'BUS_OLD') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.oldVal); return; }
    if (shouldStoreVariable(s)) {
      s.bus.oldVal = applyVariableStoreOrArith(s, s.bus.oldVal, finalizeCurrentValue(s));
      showVarResult(s, 'OLD', s.bus.oldVal);
    } else {
      s.bus.oldVal = calcBusOld(s.bus);
      showVarResult(s, 'OLD', s.bus.oldVal, true);
    }
    return;
  }
  if (action === 'BUS_NEW') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.newVal); return; }
    if (shouldStoreVariable(s)) {
      s.bus.newVal = applyVariableStoreOrArith(s, s.bus.newVal, finalizeCurrentValue(s));
      showVarResult(s, 'NEW', s.bus.newVal);
    } else {
      s.bus.newVal = calcBusNew(s.bus);
      showVarResult(s, 'NEW', s.bus.newVal, true);
    }
    return;
  }
  if (action === 'BUS_PCTCHG') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.pctChg); return; }
    if (shouldStoreVariable(s)) {
      s.bus.pctChg = applyVariableStoreOrArith(s, s.bus.pctChg, finalizeCurrentValue(s));
      showVarResult(s, '%CHANGE', s.bus.pctChg);
    } else {
      s.bus.pctChg = calcBusPctChg(s.bus);
      showVarResult(s, '%CHANGE', s.bus.pctChg, true);
    }
    return;
  }
  if (action === 'BUS_TOTAL') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.total); return; }
    if (shouldStoreVariable(s)) {
      s.bus.total = applyVariableStoreOrArith(s, s.bus.total, finalizeCurrentValue(s));
      showVarResult(s, 'TOTAL', s.bus.total);
    } else {
      s.bus.total = calcBusTotal(s.bus);
      showVarResult(s, 'TOTAL', s.bus.total, true);
    }
    return;
  }
  if (action === 'BUS_PART') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.part); return; }
    if (shouldStoreVariable(s)) {
      s.bus.part = applyVariableStoreOrArith(s, s.bus.part, finalizeCurrentValue(s));
      showVarResult(s, 'PART', s.bus.part);
    } else {
      s.bus.part = calcBusPart(s.bus);
      showVarResult(s, 'PART', s.bus.part, true);
    }
    return;
  }
  if (action === 'BUS_PCTT') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.pctTotl); return; }
    if (shouldStoreVariable(s)) {
      s.bus.pctTotl = applyVariableStoreOrArith(s, s.bus.pctTotl, finalizeCurrentValue(s));
      showVarResult(s, '%TOTAL', s.bus.pctTotl);
    } else {
      s.bus.pctTotl = calcBusPctTotl(s.bus);
      showVarResult(s, '%TOTAL', s.bus.pctTotl, true);
    }
    return;
  }
  if (action === 'BUS_COST') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.cost); return; }
    if (shouldStoreVariable(s)) {
      s.bus.cost = applyVariableStoreOrArith(s, s.bus.cost, finalizeCurrentValue(s));
      showVarResult(s, 'COST', s.bus.cost);
    } else {
      s.bus.cost = payload === 'MUC' ? calcBusCostFromMuC(s.bus) : calcBusCostFromMuP(s.bus);
      showVarResult(s, 'COST', s.bus.cost, true);
    }
    return;
  }
  if (action === 'BUS_PRICE') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.price); return; }
    if (shouldStoreVariable(s)) {
      s.bus.price = applyVariableStoreOrArith(s, s.bus.price, finalizeCurrentValue(s));
      showVarResult(s, 'PRICE', s.bus.price);
    } else {
      s.bus.price = payload === 'MUC' ? calcBusPriceFromMuC(s.bus) : calcBusPriceFromMuP(s.bus);
      showVarResult(s, 'PRICE', s.bus.price, true);
    }
    return;
  }
  if (action === 'BUS_MUC') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.muC); return; }
    if (shouldStoreVariable(s)) {
      s.bus.muC = applyVariableStoreOrArith(s, s.bus.muC, finalizeCurrentValue(s));
      showVarResult(s, 'MARKUP%C', s.bus.muC);
    } else {
      s.bus.muC = calcBusMuC(s.bus);
      showVarResult(s, 'MARKUP%C', s.bus.muC, true);
    }
    return;
  }
  if (action === 'BUS_MUP') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.bus.muP); return; }
    if (shouldStoreVariable(s)) {
      s.bus.muP = applyVariableStoreOrArith(s, s.bus.muP, finalizeCurrentValue(s));
      showVarResult(s, 'MARKUP%P', s.bus.muP);
    } else {
      s.bus.muP = calcBusMuP(s.bus);
      showVarResult(s, 'MARKUP%P', s.bus.muP, true);
    }
    return;
  }

  // ================= SUM & FRCST =================
  if (action === 'SUM_INSR') {
    if (s.sumIndex >= 1 && s.sumIndex <= s.sumCurrent.items.length) {
      s.sumCurrent.items.splice(s.sumIndex - 1, 0, 0);
    }
    return;
  }
  if (action === 'SUM_DELET') {
    if (s.sumIndex >= 1 && s.sumIndex <= s.sumCurrent.items.length) {
      s.sumCurrent.items.splice(s.sumIndex - 1, 1);
    }
    return;
  }
  if (action === 'SUM_NAME') {
    startAlpha(s, 'SUM_NAME', s.sumCurrent.name, 'TYPE A NAME; [INPUT]');
    return;
  }
  if (action === 'SUM_OPEN_GET') {
    if (s.sumCurrent.items.length > 0 && !s.sumCurrent.name) {
      setError(s, 'CURRENT LIST UNNAMED;', 'NAME OR CLEAR THE LIST');
      return;
    }
    s.sumGetPage = 0;
    pushMenu(s, 'SUM_GET');
    return;
  }
  if (action === 'SUM_GET_NEW') {
    if (s.sumCurrent.name) {
      s.sumSaved = s.sumSaved.filter((l) => l.name !== s.sumCurrent.name);
      s.sumSaved.push(s.sumCurrent);
    }
    s.sumCurrent = { name: '', items: [] };
    s.sumIndex = 1;
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SUM_GET_LIST' && payload) {
    if (s.sumCurrent.name) {
      s.sumSaved = s.sumSaved.filter((l) => l.name !== s.sumCurrent.name);
      s.sumSaved.push(s.sumCurrent);
    }
    const idxSaved = s.sumSaved.findIndex((l) => l.name === payload);
    if (idxSaved >= 0) {
      s.sumCurrent = s.sumSaved.splice(idxSaved, 1)[0];
      s.sumIndex = s.sumCurrent.items.length + 1;
    }
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SUM_GET_MORE') {
    s.sumGetPage++;
    return;
  }
  if (action === 'SUM_CLR_YES') {
    s.sumCurrent.items = [];
    s.sumIndex = 1;
    if (s.sumCurrent.name) {
      goMenuReplace(s, 'SUM_CONFIRM_CLR_NAME');
      setStatus(s, 'ALSO CLEAR LIST NAME?');
    } else {
      exitOverlayOrMenu(s);
    }
    return;
  }
  if (action === 'SUM_CLR_NO') { exitOverlayOrMenu(s); return; }
  if (action === 'SUM_CLR_NAME_YES') { s.sumCurrent.name = ''; exitOverlayOrMenu(s); return; }
  if (action === 'SUM_CLR_NAME_NO') { exitOverlayOrMenu(s); return; }

  if (action === 'SUM_TOTAL') { showVarResult(s, 'TOTAL', sumTotal(s.sumCurrent.items), true); return; }
  if (action === 'SUM_MEAN') { showVarResult(s, 'MEAN', sumMean(s.sumCurrent.items), true); return; }
  if (action === 'SUM_MEDN') { showVarResult(s, 'MEDIAN', sumMedian(s.sumCurrent.items), true); return; }
  if (action === 'SUM_STDEV') { showVarResult(s, 'STDEV', sumStdev(s.sumCurrent.items), true); return; }
  if (action === 'SUM_RANG') { showVarResult(s, 'RANGE', sumRange(s.sumCurrent.items), true); return; }
  if (action === 'SUM_MIN') { showVarResult(s, 'MIN', sumMin(s.sumCurrent.items), true); return; }
  if (action === 'SUM_MAX') { showVarResult(s, 'MAX', sumMax(s.sumCurrent.items), true); return; }
  if (action === 'SUM_SORT') {
    if (s.sumCurrent.items.length === 0) throw new Error('EMPTY LIST');
    s.sumCurrent.items.sort((a, b) => a - b);
    setStatus(s, 'LIST SORTED');
    return;
  }
  if (action === 'SUM_OPEN_FRCST') {
    s.sumGetPage = 0;
    pushMenu(s, 'SUM_FRCST_SEL_X');
    setStatus(s, 'SELECT X VARIABLE');
    return;
  }
  if (action === 'FRCST_PICK_X' && payload) {
    s.frcst.xListKey = payload;
    s.sumGetPage = 0;
    goMenuReplace(s, 'SUM_FRCST_SEL_Y');
    setStatus(s, 'SELECT Y VARIABLE');
    return;
  }
  if (action === 'FRCST_PICK_Y' && payload) {
    s.frcst.yListKey = payload;
    goMenuReplace(s, 'SUM_FRCST');
    const modelNames: Record<CurveModel, string> = {
      LIN: 'LINEAR',
      LOG: 'LOGARITHMIC',
      EXP: 'EXPONENTIAL',
      PWR: 'POWER',
    };
    setStatus(s, modelNames[s.frcst.model]);
    return;
  }
  if (action === 'FRCST_SET_MODL' && payload) {
    s.frcst.model = payload as CurveModel;
    exitOverlayOrMenu(s);
    const modelNames: Record<CurveModel, string> = {
      LIN: 'LINEAR',
      LOG: 'LOGARITHMIC',
      EXP: 'EXPONENTIAL',
      PWR: 'POWER',
    };
    setStatus(s, modelNames[s.frcst.model]);
    return;
  }
  if (action === 'FRCST_X') {
    const xs = getSumItemsByKey(s, s.frcst.xListKey);
    const ys = getSumItemsByKey(s, s.frcst.yListKey);
    const label = getSumFullNameByKey(s, s.frcst.xListKey);
    if (shouldStoreVariable(s)) {
      s.frcst.xVal = finalizeCurrentValue(s);
      showVarResult(s, label, s.frcst.xVal);
    } else {
      s.frcst.xVal = forecastX(xs, ys, s.frcst.model, s.frcst.yVal);
      showVarResult(s, label, s.frcst.xVal, true);
    }
    return;
  }
  if (action === 'FRCST_Y') {
    const xs = getSumItemsByKey(s, s.frcst.xListKey);
    const ys = getSumItemsByKey(s, s.frcst.yListKey);
    const label = getSumFullNameByKey(s, s.frcst.yListKey);
    if (shouldStoreVariable(s)) {
      s.frcst.yVal = finalizeCurrentValue(s);
      showVarResult(s, label, s.frcst.yVal);
    } else {
      s.frcst.yVal = forecastY(xs, ys, s.frcst.model, s.frcst.xVal);
      showVarResult(s, label, s.frcst.yVal, true);
    }
    return;
  }
  if (action === 'FRCST_CORR' || action === 'FRCST_M' || action === 'FRCST_B') {
    const xs = getSumItemsByKey(s, s.frcst.xListKey);
    const ys = getSumItemsByKey(s, s.frcst.yListKey);
    const reg = computeRegression(xs, ys, s.frcst.model);
    if (action === 'FRCST_CORR') showVarResult(s, 'CORR', reg.corr, true);
    else if (action === 'FRCST_M') showVarResult(s, 'M', reg.m, true);
    else showVarResult(s, 'B', reg.b, true);
    return;
  }
  if (action === 'FRCST_WMN') {
    const xs = getSumItemsByKey(s, s.frcst.xListKey);
    const ys = getSumItemsByKey(s, s.frcst.yListKey);
    showVarResult(s, 'W.MN', weightedMean(xs, ys), true);
    return;
  }
  if (action === 'FRCST_GSD') {
    const xs = getSumItemsByKey(s, s.frcst.xListKey);
    const ys = getSumItemsByKey(s, s.frcst.yListKey);
    showVarResult(s, 'G.SD', groupedStdev(xs, ys), true);
    return;
  }
  if (
    action === 'FRCST_SIZE' ||
    action === 'FRCST_SUMX' ||
    action === 'FRCST_SUMY' ||
    action === 'FRCST_SUMX2' ||
    action === 'FRCST_SUMY2' ||
    action === 'FRCST_SUMXY'
  ) {
    const xs = getSumItemsByKey(s, s.frcst.xListKey);
    const ys = getSumItemsByKey(s, s.frcst.yListKey);
    const st = summationStats(xs, ys);
    const map: Record<string, [string, number]> = {
      FRCST_SIZE: ['SIZE', st.size],
      FRCST_SUMX: ['ΣX', st.sumX],
      FRCST_SUMY: ['ΣY', st.sumY],
      FRCST_SUMX2: ['ΣX2', st.sumX2],
      FRCST_SUMY2: ['ΣY2', st.sumY2],
      FRCST_SUMXY: ['ΣXY', st.sumXY],
    };
    const [lbl, val] = map[action];
    showVarResult(s, lbl, val, true);
    return;
  }

  // ================= TIME =================
  if (action === 'TIME_TODAY') {
    const now = getCurrentTime(s);
    const d = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
    const num = formatHPDateNumber(d, s.time.dateFormat);
    s.stack[0] = num;
    s.algResultJustComputed = true;
    s.algCurrentResultLabel = null;
    setStatus(s, formatHPDateDisplay(d, s.time.dateFormat));
    return;
  }
  if (action === 'TIME_DATE1' || action === 'TIME_DATE2') {
    const isD1 = action === 'TIME_DATE1';
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, isD1 ? s.time.date1 : s.time.date2);
      return;
    }
    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      const parsed = parseHPDateNumber(val, s.time.dateFormat, getCurrentTime(s).getFullYear());
      const num = formatHPDateNumber(parsed, s.time.dateFormat);
      if (isD1) s.time.date1 = num;
      else s.time.date2 = num;
      s.algResultJustComputed = false;
      setStatus(s, isD1 ? 'DATE1=' : 'DATE2=', formatHPDateDisplay(parsed, s.time.dateFormat));
    } else {
      // Calculate DATE2 = DATE1 + DAYS (or DATE1 = DATE2 - DAYS)
      const base = parseHPDateNumber(
        isD1 ? s.time.date2 : s.time.date1,
        s.time.dateFormat,
        getCurrentTime(s).getFullYear()
      );
      const res = addDays(base, isD1 ? -s.time.days : s.time.days);
      const num = formatHPDateNumber(res, s.time.dateFormat);
      if (isD1) s.time.date1 = num;
      else s.time.date2 = num;
      s.stack[0] = num;
      s.algResultJustComputed = false;
      setStatus(s, isD1 ? 'DATE1=' : 'DATE2=', formatHPDateDisplay(res, s.time.dateFormat));
    }
    return;
  }
  if (action === 'TIME_DAYS') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.time.days); return; }
    if (shouldStoreVariable(s)) {
      s.time.days = Math.round(finalizeCurrentValue(s));
      showVarResult(s, 'ACTUAL DAYS', s.time.days);
    } else {
      const d1 = parseHPDateNumber(s.time.date1, s.time.dateFormat);
      const d2 = parseHPDateNumber(s.time.date2, s.time.dateFormat);
      s.time.days = actualDaysBetween(d1, d2);
      showVarResult(s, 'ACTUAL DAYS', s.time.days, true);
    }
    return;
  }
  if (action === 'TIME_360D') {
    const d1 = parseHPDateNumber(s.time.date1, s.time.dateFormat);
    const d2 = parseHPDateNumber(s.time.date2, s.time.dateFormat);
    showVarResult(s, '360 DAYS', days360Between(d1, d2), true);
    return;
  }
  if (action === 'TIME_365D') {
    const d1 = parseHPDateNumber(s.time.date1, s.time.dateFormat);
    const d2 = parseHPDateNumber(s.time.date2, s.time.dateFormat);
    showVarResult(s, '365 DAYS', days365Between(d1, d2), true);
    return;
  }
  if (action === 'TIME_SET_MD') {
    s.time.dateFormat = s.time.dateFormat === 'MDY' ? 'DMY' : 'MDY';
    setStatus(s, s.time.dateFormat === 'MDY' ? 'MM/DD/YYYY FORMAT' : 'DD.MM.YYYY FORMAT');
    return;
  }
  if (action === 'TIME_SET_1224') {
    s.time.timeFormat = s.time.timeFormat === '12' ? '24' : '12';
    setStatus(s, s.time.timeFormat === '12' ? '12-HOUR CLOCK' : '24-HOUR CLOCK');
    return;
  }
  if (action === 'TIME_SET_HELP') {
    setStatus(
      s,
      s.time.dateFormat === 'MDY' ? 'DATE: MM.DDYYYY' : 'DATE: DD.MMYYYY',
      'TIME: HH.MMSS'
    );
    return;
  }
  if (action === 'TIME_SET_DATE') {
    const val = finalizeCurrentValue(s);
    const parsed = parseHPDateNumber(val, s.time.dateFormat, getCurrentTime(s).getFullYear());
    const cur = getCurrentTime(s);
    const target = new Date(
      parsed.year,
      parsed.month - 1,
      parsed.day,
      cur.getHours(),
      cur.getMinutes(),
      cur.getSeconds()
    );
    s.time.offsetMs = target.getTime() - Date.now();
    setStatus(s, formatHPDateDisplay(parsed, s.time.dateFormat, true));
    return;
  }
  if (action === 'TIME_SET_TIME') {
    const val = finalizeCurrentValue(s);
    const hh = Math.trunc(val);
    const frac = Math.round((val - hh) * 10000);
    const mm = Math.floor(frac / 100);
    const ss = frac % 100;
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59 || ss < 0 || ss > 59) {
      throw new Error('INVALID INPUT');
    }
    const cur = getCurrentTime(s);
    cur.setHours(hh, mm, ss);
    s.time.offsetMs = cur.getTime() - Date.now();
    return;
  }
  if (action === 'TIME_SET_APM') {
    if (s.time.timeFormat === '12') {
      const cur = getCurrentTime(s);
      const hr = cur.getHours();
      cur.setHours(hr >= 12 ? hr - 12 : hr + 12);
      s.time.offsetMs = cur.getTime() - Date.now();
    }
    return;
  }
  if (action === 'TIME_ADJ' && payload) {
    s.time.offsetMs += parseInt(payload, 10);
    return;
  }
  if (action === 'APPT_OPEN' && payload) {
    s.time.selectedAppt = parseInt(payload, 10);
    const a = s.time.appointments[s.time.selectedAppt - 1];
    a.pastDue = false;
    pushMenu(s, 'TIME_APPT_EDIT');
    return;
  }
  if (action === 'APPT_DATE') {
    const val = finalizeCurrentValue(s);
    const parsed = parseHPDateNumber(val, s.time.dateFormat, getCurrentTime(s).getFullYear());
    const a = s.time.appointments[s.time.selectedAppt - 1];
    a.year = parsed.year;
    a.month = parsed.month;
    a.day = parsed.day;
    a.set = true;
    return;
  }
  if (action === 'APPT_TIME') {
    const val = finalizeCurrentValue(s);
    const hh = Math.trunc(val);
    const mm = Math.round((val - hh) * 100);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) throw new Error('INVALID INPUT');
    const a = s.time.appointments[s.time.selectedAppt - 1];
    a.hour = hh;
    a.minute = mm;
    if (!a.set || a.year === 0) {
      const now = getCurrentTime(s);
      a.year = now.getFullYear();
      a.month = now.getMonth() + 1;
      a.day = now.getDate();
    }
    a.set = true;
    return;
  }
  if (action === 'APPT_APM') {
    const a = s.time.appointments[s.time.selectedAppt - 1];
    if (a.set) a.hour = a.hour >= 12 ? a.hour - 12 : a.hour + 12;
    return;
  }
  if (action === 'APPT_MSG') {
    const a = s.time.appointments[s.time.selectedAppt - 1];
    startAlpha(s, 'APPT_MSG', a.message, 'TYPE MESSAGE; [INPUT]');
    return;
  }
  if (action === 'APPT_RPT_SET' && payload) {
    const a = s.time.appointments[s.time.selectedAppt - 1];
    if (payload === 'NONE') {
      a.repeatUnit = 'NONE';
      a.repeatValue = 0;
    } else {
      const val = Math.round(finalizeCurrentValue(s));
      if (val < 1) throw new Error('INVALID INPUT');
      a.repeatUnit = payload as Appointment['repeatUnit'];
      a.repeatValue = val;
    }
    exitOverlayOrMenu(s);
    setStatus(s, a.repeatUnit === 'NONE' ? 'RPT=NONE' : `RPT=${a.repeatValue} ${a.repeatUnit}(S)`);
    return;
  }
  if (action === 'APPT_CLR_ALL_YES') {
    s.time.appointments = createDefaultAppointments();
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'APPT_CLR_ALL_NO') {
    exitOverlayOrMenu(s);
    return;
  }

  // ================= SOLVE =================
  if (action === 'SOLVE_NEW') {
    if (s.solveIndex < 0) s.solveIndex = 0;
    startAlpha(s, 'SOLVE_NEW', '', 'TYPE EQUATION; [INPUT]');
    return;
  }
  if (action === 'SOLVE_EDIT') {
    const eq = s.solveEquations[s.solveIndex];
    if (!eq) return;
    startAlpha(s, 'SOLVE_EDIT', eq.text, 'EDIT EQUATION; [INPUT]', true);
    return;
  }
  if (action === 'SOLVE_DELET') {
    const eq = s.solveEquations[s.solveIndex];
    if (!eq) return;
    if (eq.variables.length > 0) {
      pushMenu(s, 'SOLVE_DELET_VARS');
      setStatus(s, 'DELETE THE VARIABLES?');
    } else {
      pushMenu(s, 'SOLVE_DELET_EQ');
      setStatus(s, 'DELETE THE EQUATION?');
    }
    return;
  }
  if (action === 'SOLVE_DELET_VARS_YES') {
    const eq = s.solveEquations[s.solveIndex];
    if (eq) {
      for (const v of eq.variables) delete s.solveVars[v];
      eq.variables = [];
      eq.verified = false;
    }
    goMenuReplace(s, 'SOLVE_DELET_EQ');
    setStatus(s, 'DELETE THE EQUATION?');
    return;
  }
  if (action === 'SOLVE_DELET_VARS_NO') {
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SOLVE_DELET_EQ_YES') {
    s.solveEquations.splice(s.solveIndex, 1);
    if (s.solveIndex >= s.solveEquations.length) {
      s.solveIndex = Math.max(0, s.solveEquations.length - 1);
    }
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SOLVE_DELET_EQ_NO') {
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SOLVE_CLR_ALL_VARS_YES') {
    s.solveVars = {};
    for (const eq of s.solveEquations) {
      eq.verified = false;
      eq.variables = [];
    }
    goMenuReplace(s, 'SOLVE_CLR_ALL_EQS');
    setStatus(s, 'DELETE ALL EQUATIONS?');
    return;
  }
  if (action === 'SOLVE_CLR_ALL_VARS_NO') {
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SOLVE_CLR_ALL_EQS_YES') {
    s.solveEquations = [];
    s.solveIndex = 0;
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SOLVE_CLR_ALL_EQS_NO') {
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'SOLVE_CALC') {
    const eq = s.solveEquations[s.solveIndex];
    if (!eq) return;
    try {
      const parsed = parseSolverEquation(eq.text);
      eq.verified = true;
      eq.variables = parsed.variables;
      for (const v of parsed.variables) {
        if (!(v in s.solveVars)) s.solveVars[v] = 0;
      }
      s.solveCalcPage = 0;
      s.solvePrevVar = null;
      s.solveGuess1 = null;
      s.solveGuess2 = null;
      s.solveLastLeftRight = null;
      pushMenu(s, 'SOLVE_CALC');
    } catch {
      setError(s, 'INVALID EQUATION');
      startAlpha(s, 'SOLVE_EDIT', eq.text, 'INVALID EQUATION', true);
    }
    return;
  }
  if (action === 'SOLVE_CALC_MORE') {
    s.solveCalcPage++;
    return;
  }
  if (action === 'SOLVE_VAR' && payload) {
    const varName = payload;
    if (s.pendingOp?.type === 'RCL') {
      recallVarToLine(s, s.solveVars[varName] ?? 0);
      return;
    }

    if (shouldStoreVariable(s)) {
      const val = finalizeCurrentValue(s);
      const newVal = applyVariableStoreOrArith(s, s.solveVars[varName] ?? 0, val);
      // Track 1- or 2-guess entry (Manual p. 181-182)
      if (s.solvePrevVar === varName) {
        s.solveGuess2 = newVal;
      } else {
        s.solvePrevVar = varName;
        s.solveGuess1 = newVal;
        s.solveGuess2 = null;
      }
      s.solveVars[varName] = newVal;
      showVarResult(s, varName, newVal);
    } else {
      // Solve for varName!
      const eq = s.solveEquations[s.solveIndex];
      if (!eq) return;
      const parsed = parseSolverEquation(eq.text);
      const g1 = s.solvePrevVar === varName ? s.solveGuess1 : null;
      const g2 = s.solvePrevVar === varName ? s.solveGuess2 : null;
      const outcome = solveEquationFor(
        parsed,
        varName,
        {
          vars: s.solveVars,
          cfloLists: allCfloLists(s),
          sumLists: allSumLists(s),
          dateFormat: s.time.dateFormat,
          nowMs: getCurrentTime(s).getTime(),
        },
        g1,
        g2
      );
      s.solvePrevVar = null;
      s.solveGuess1 = null;
      s.solveGuess2 = null;

      if (outcome.status === 'FOUND') {
        s.solveVars[varName] = outcome.value;
        s.solveLastLeftRight = { left: outcome.left, right: outcome.right, varName };
        showVarResult(s, varName, outcome.value, true);
      } else if (outcome.status === 'UNEQUAL') {
        s.solveVars[varName] = outcome.value;
        s.stack[0] = outcome.value;
        setStatus(
          s,
          `LEFT :${fmt(s, outcome.left, true)}`,
          `RIGHT:${fmt(s, outcome.right, true)}`
        );
      } else if (outcome.status === 'BAD_GUESSES') {
        setError(s, 'BAD GUESSES:', 'PRESS [CLR] TO VIEW');
      } else {
        setError(s, 'SOLUTION NOT FOUND');
      }
    }
    return;
  }

  // ================= CURRX =================
  if (action === 'CURRX_C1') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.currx.val1); return; }
    if (shouldStoreVariable(s)) {
      s.currx.val1 = applyVariableStoreOrArith(s, s.currx.val1, finalizeCurrentValue(s));
      showVarResult(s, s.currx.curr1, s.currx.val1);
    } else {
      s.currx.val1 = currxCalcCurr1(s.currx);
      showVarResult(s, s.currx.curr1, s.currx.val1, true);
    }
    return;
  }
  if (action === 'CURRX_C2') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.currx.val2); return; }
    if (shouldStoreVariable(s)) {
      s.currx.val2 = applyVariableStoreOrArith(s, s.currx.val2, finalizeCurrentValue(s));
      showVarResult(s, s.currx.curr2, s.currx.val2);
    } else {
      s.currx.val2 = currxCalcCurr2(s.currx);
      showVarResult(s, s.currx.curr2, s.currx.val2, true);
    }
    return;
  }
  if (action === 'CURRX_RATE') {
    if (s.pendingOp?.type === 'RCL') { recallVarToLine(s, s.currx.rate); return; }
    if (shouldStoreVariable(s)) {
      s.currx.rate = applyVariableStoreOrArith(s, s.currx.rate, finalizeCurrentValue(s));
      s.currx.rateManual = true;
      showVarResult(s, 'RATE', s.currx.rate);
    } else {
      s.currx.rate = currxCalcRate(s.currx);
      s.currx.rateManual = true;
      showVarResult(s, 'RATE', s.currx.rate, true);
    }
    return;
  }
  if (action === 'CURRX_OPEN_SELCT') {
    s.currx.selectStep = 1;
    s.currx.selectPage = 0;
    pushMenu(s, 'CURRX_SELCT');
    setStatus(s, 'SELECT CURRENCY 1');
    return;
  }
  if (action === 'CURRX_SELCT_MORE') {
    s.currx.selectPage++;
    return;
  }
  if (action === 'CURRX_PICK' && payload) {
    if (s.currx.selectStep === 1) {
      s.currx.pendingCurr1 = payload;
      s.currx.selectStep = 2;
      s.currx.selectPage = 0;
      setStatus(s, 'SELECT CURRENCY 2');
    } else {
      s.currx.curr1 = s.currx.pendingCurr1;
      s.currx.curr2 = payload;
      s.currx.rate = 1;
      s.currx.rateManual = false;
      s.currx.val1 = 0;
      s.currx.val2 = 0;
      exitOverlayOrMenu(s);
      setStatus(s, 'ENTER A RATE');
    }
    return;
  }
  if (action === 'CURRX_STO_SLOT' && payload) {
    const slotIdx = parseInt(payload, 10);
    s.currx.slots[slotIdx] = {
      curr1: s.currx.curr1,
      curr2: s.currx.curr2,
      rate: s.currx.rate,
    };
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'CURRX_RCL_SLOT' && payload) {
    const slotIdx = parseInt(payload, 10);
    const slot = s.currx.slots[slotIdx];
    if (slot) {
      s.currx.curr1 = slot.curr1;
      s.currx.curr2 = slot.curr2;
      s.currx.rate = slot.rate;
      s.currx.rateManual = true;
      exitOverlayOrMenu(s);
      setStatus(s, formatCurrxRateBanner(s, slot.curr1, slot.curr2, slot.rate));
    }
    return;
  }

  // ================= DSP =================
  if (action === 'DSP_FIX') {
    s.entering = false;
    s.entryBuffer = '';
    goMenuReplace(s, 'DSP_FIX_PROMPT');
    return;
  }
  if (action === 'DSP_ALL') {
    s.displayMode = { type: 'ALL' };
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'DSP_DOT') {
    s.decimalPoint = '.';
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'DSP_COMMA') {
    s.decimalPoint = ',';
    exitOverlayOrMenu(s);
    return;
  }

  // ================= MATH =================
  if (action.startsWith('MATH_')) {
    // If called inside ALPHA editor, act as a typing aid! (Manual p. 168)
    if (s.alpha?.active) {
      const aidMap: Record<string, string> = {
        MATH_LOG: 'LOG(',
        MATH_ALOG: 'ALOG(',
        MATH_LN: 'LN(',
        MATH_EXP: 'EXP(',
        MATH_FACT: 'FACT(',
        MATH_PI: 'PI',
      };
      alphaInsert(s, aidMap[action] ?? '');
      exitOverlayOrMenu(s);
      return;
    }

    switch (action) {
      case 'MATH_LOG':
        applyUnaryMath(s, (x) => {
          if (x < 0) throw new Error('ERROR: LOGARITHM(NEG)');
          if (x === 0) throw new Error('ERROR: LOGARITHM(0)');
          return Math.log10(x);
        }, 'LOG');
        return;
      case 'MATH_ALOG':
        applyUnaryMath(s, (x) => Math.pow(10, x), '10^X');
        return;
      case 'MATH_LN':
        applyUnaryMath(s, (x) => {
          if (x < 0) throw new Error('ERROR: LOGARITHM(NEG)');
          if (x === 0) throw new Error('ERROR: LOGARITHM(0)');
          return Math.log(x);
        }, 'LN');
        return;
      case 'MATH_EXP':
        applyUnaryMath(s, (x) => Math.exp(x), 'EXP');
        return;
      case 'MATH_FACT':
        applyUnaryMath(s, (x) => {
          if (!Number.isInteger(x) || x < 0) throw new Error('N! N<0 OR N NONINTEGER');
          if (x > 170) throw new Error('ERROR: OVERFLOW');
          let f = 1;
          for (let i = 2; i <= x; i++) f *= i;
          return f;
        }, 'N!');
        return;
      case 'MATH_PI': {
        const pi = 3.14159265359;
        if (s.entryMode === 'RPN') {
          if (s.entering) {
            commitEntryToX(s);
            s.stackLiftEnabled = true;
          }
          rpnLiftIfEnabled(s);
          s.stack[0] = pi;
          s.stackLiftEnabled = true;
        } else {
          s.entering = false;
          s.entryBuffer = '';
          s.stack[0] = pi;
          if (hasPendingAlgExpression(s)) {
            const prefix = rebuildAlgDisplay(s);
            s.algDisplayExpr = `${prefix}${fmt(s, pi)}`;
          }
        }
        s.algCurrentResultLabel = null;
        return;
      }
    }
  }

  // ================= MODES =================
  if (action === 'MODES_BEEP') {
    s.beeperMode = s.beeperMode === 'ON' ? 'APPT' : s.beeperMode === 'APPT' ? 'OFF' : 'ON';
    setStatus(
      s,
      s.beeperMode === 'ON'
        ? 'BEEPER ON'
        : s.beeperMode === 'APPT'
          ? 'BEEPER ON: APPTS ONLY'
          : 'BEEPER OFF'
    );
    return;
  }
  if (action === 'MODES_PRNT') {
    s.printerAcAdapter = !s.printerAcAdapter;
    setStatus(s, s.printerAcAdapter ? 'PRINTER: AC ADAPTER' : 'PRINTER: NO AC ADAPTER');
    return;
  }
  if (action === 'MODES_DBL') {
    s.printerDoubleSpace = !s.printerDoubleSpace;
    setStatus(s, s.printerDoubleSpace ? 'DOUBLE SPACE ON' : 'DOUBLE SPACE OFF');
    return;
  }
  if (action === 'MODES_ALG') {
    s.entryMode = 'ALG';
    resetAlgState(s);
    exitOverlayOrMenu(s);
    setStatus(s, 'ALGEBRAIC MODE');
    return;
  }
  if (action === 'MODES_RPN') {
    s.entryMode = 'RPN';
    resetAlgState(s);
    s.stackLiftEnabled = true;
    exitOverlayOrMenu(s);
    setStatus(s, 'RPN MODE');
    return;
  }
  if (action === 'MODES_LANG' && payload) {
    s.language = payload as CalculatorState['language'];
    exitOverlayOrMenu(s);
    setStatus(s, `LANGUAGE: ${payload}`);
    return;
  }

  // ================= PRINTER =================
  if (action === 'PRT_TRACE') {
    s.printerTrace = !s.printerTrace;
    setStatus(s, s.printerTrace ? 'PRINT MODE: TRACE ON' : 'PRINT MODE: TRACE OFF');
    return;
  }
  if (action === 'PRT_MSG') {
    startAlpha(s, 'PRINT_MSG', '', 'TYPE MSG; [INPUT]');
    return;
  }
  if (action === 'PRT_TIME') {
    const now = getCurrentTime(s);
    const d = { year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() };
    appendPrint(s, `${formatHPDateDisplay(d, s.time.dateFormat)} ${now.toTimeString().slice(0, 8)}`);
    s.printingAnnunciator = true;
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'PRT_STK') {
    appendPrint(s, '--- STACK ---');
    const names = ['X', 'Y', 'Z', 'T'];
    for (let i = s.stack.length - 1; i >= 0; i--) {
      appendPrint(s, `${names[i] ?? i}= ${fmt(s, s.stack[i]).padStart(16)}`);
    }
    s.printingAnnunciator = true;
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'PRT_REGS') {
    appendPrint(s, '--- REGISTERS ---');
    for (let i = 0; i < 10; i++) {
      appendPrint(s, `R${i}= ${fmt(s, s.registers[i]).padStart(16)}`);
    }
    s.printingAnnunciator = true;
    exitOverlayOrMenu(s);
    return;
  }
  if (action === 'PRT_LIST') {
    printCurrentMenuList(s);
    s.printingAnnunciator = true;
    exitOverlayOrMenu(s);
    return;
  }
}

function printCurrentMenuList(s: CalculatorState): void {
  const m = s.overlayReturnMenu ?? s.menu;
  if (m === 'TVM' || m === 'TVM_OTHER') {
    appendPrint(s, `N=         ${fmt(s, s.tvm.n)}`);
    appendPrint(s, `I%YR=      ${fmt(s, s.tvm.iYr)}`);
    appendPrint(s, `PV=        ${fmt(s, s.tvm.pv)}`);
    appendPrint(s, `PMT=       ${fmt(s, s.tvm.pmt)}`);
    appendPrint(s, `FV=        ${fmt(s, s.tvm.fv)}`);
    appendPrint(s, `P/YR=      ${fmt(s, s.tvm.pYr)}`);
    appendPrint(s, s.tvm.beginMode ? 'BEGIN MODE' : 'END MODE');
  } else if (m === 'SUM' || m === 'SUM_CALC' || m === 'SUM_CALC_2') {
    appendPrint(s, `NAME: ${s.sumCurrent.name || '*CURR'}`);
    appendPrint(s, 'ITEM#            VALUE');
    s.sumCurrent.items.forEach((v, i) => {
      appendPrint(s, `${String(i + 1).padEnd(6)}= ${fmt(s, v).padStart(14)}`);
    });
    if (s.sumCurrent.items.length > 0) {
      appendPrint(s, `TOTAL=  ${fmt(s, sumTotal(s.sumCurrent.items)).padStart(14)}`);
    }
  } else if (m === 'CFLO' || m === 'CFLO_CALC') {
    appendPrint(s, `NAME: ${s.cfloCurrent.name || '*CURR'}`);
    appendPrint(s, `FLOW(0)= ${fmt(s, s.cfloCurrent.initial ?? 0).padStart(13)}`);
    s.cfloCurrent.flows.forEach((f, i) => {
      appendPrint(s, `FLOW(${i + 1})= ${fmt(s, f.amount).padStart(12)} x${f.times}`);
    });
  } else if (m === 'SOLVE') {
    appendPrint(s, '--- SOLVER LIST ---');
    s.solveEquations.forEach((eq) => appendPrint(s, eq.text));
  } else if (m === 'SOLVE_CALC') {
    const eq = s.solveEquations[s.solveIndex];
    if (eq) {
      appendPrint(s, eq.text);
      for (const v of eq.variables) {
        appendPrint(s, `${v.padEnd(10)}= ${fmt(s, s.solveVars[v] ?? 0).padStart(10)}`);
      }
    }
  } else if (m === 'TIME_APPT' || m === 'TIME_APPT_2') {
    s.time.appointments.forEach((a) => {
      if (a.set) {
        appendPrint(s, `${a.id}: ${a.month}/${a.day}/${a.year} ${a.hour}:${String(a.minute).padStart(2, '0')}`);
        if (a.message) appendPrint(s, `   ${a.message}`);
        appendPrint(s, `   RPT=${a.repeatUnit === 'NONE' ? 'NONE' : `${a.repeatValue} ${a.repeatUnit}`}`);
      }
    });
  } else {
    appendPrint(s, `DISPLAY: ${fmt(s, s.stack[0] ?? 0)}`);
  }
}

// ======================== Helper APIs for Smart Mobile UI ========================

/**
 * Add or update a Solver equation directly from the smart mobile Solver helper,
 * verify it immediately, and optionally open its CALC menu.
 */
export function upsertSolverEquation(
  prevState: CalculatorState,
  text: string,
  editId?: string,
  openCalc = true
): { state: CalculatorState; error?: string } {
  const s = cloneState(prevState);
  const cleaned = text.trim();
  if (!cleaned) return { state: s, error: 'Equation cannot be empty.' };

  try {
    const parsed = parseSolverEquation(cleaned);
    if (editId) {
      const idx = s.solveEquations.findIndex((e) => e.id === editId);
      if (idx >= 0) {
        s.solveEquations[idx] = {
          ...s.solveEquations[idx],
          text: cleaned,
          verified: true,
          variables: parsed.variables,
        };
        s.solveIndex = idx;
      }
    } else {
      const eq: SolverEquation = {
        id: `eq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        text: cleaned,
        verified: true,
        variables: parsed.variables,
      };
      s.solveEquations.push(eq);
      s.solveIndex = s.solveEquations.length - 1;
    }

    for (const v of parsed.variables) {
      if (!(v in s.solveVars)) s.solveVars[v] = 0;
    }

    s.alpha = null;
    s.overlayReturnMenu = null;
    clearMessage(s);

    if (openCalc) {
      s.menuHistory = ['MAIN', 'SOLVE'];
      s.menu = 'SOLVE_CALC';
      s.solveCalcPage = 0;
      s.solvePrevVar = null;
      s.solveGuess1 = null;
      s.solveGuess2 = null;
    } else {
      s.menuHistory = ['MAIN'];
      s.menu = 'SOLVE';
    }
    return { state: s };
  } catch (e) {
    return {
      state: s,
      error: e instanceof Error ? e.message : 'INVALID EQUATION',
    };
  }
}

export function deleteSolverEquationById(
  prevState: CalculatorState,
  id: string
): CalculatorState {
  const s = cloneState(prevState);
  const idx = s.solveEquations.findIndex((e) => e.id === id);
  if (idx >= 0) {
    s.solveEquations.splice(idx, 1);
    s.solveIndex = Math.max(0, Math.min(s.solveIndex, s.solveEquations.length - 1));
    if (s.menu === 'SOLVE_CALC') {
      s.menu = 'SOLVE';
    }
  }
  return s;
}

export function selectSolverEquation(
  prevState: CalculatorState,
  id: string,
  openCalc = true
): CalculatorState {
  const s = cloneState(prevState);
  const idx = s.solveEquations.findIndex((e) => e.id === id);
  if (idx < 0) return s;
  s.solveIndex = idx;
  const eq = s.solveEquations[idx];
  try {
    const parsed = parseSolverEquation(eq.text);
    eq.verified = true;
    eq.variables = parsed.variables;
    for (const v of parsed.variables) {
      if (!(v in s.solveVars)) s.solveVars[v] = 0;
    }
    s.alpha = null;
    s.overlayReturnMenu = null;
    clearMessage(s);
    if (openCalc) {
      s.menuHistory = ['MAIN', 'SOLVE'];
      s.menu = 'SOLVE_CALC';
      s.solveCalcPage = 0;
    } else {
      s.menuHistory = ['MAIN'];
      s.menu = 'SOLVE';
    }
  } catch {
    setError(s, 'INVALID EQUATION');
  }
  return s;
}

export function clearPrinterTape(prevState: CalculatorState): CalculatorState {
  const s = cloneState(prevState);
  s.printerTape = [];
  return s;
}

export function setShowAllHold(prevState: CalculatorState, active: boolean): CalculatorState {
  const s = cloneState(prevState);
  s.showingAll = active;
  return s;
}

function formatCurrxRateBanner(
  s: CalculatorState,
  curr1: string,
  curr2: string,
  rate: number
): string {
  const abs = Math.abs(rate);
  let formatted: string;
  if (abs > 0 && abs < 0.05) {
    // Keep small cross-rates (e.g. JPY/KRW/IDR -> USD) legible even in FIX 2
    const digits = abs < 0.001 ? 6 : 4;
    formatted = formatHPNumber(rate, { type: 'FIX', digits }, s.decimalPoint);
  } else if (s.displayMode.type === 'FIX' && s.displayMode.digits < 4 && abs < 10) {
    formatted = formatHPNumber(rate, { type: 'FIX', digits: 4 }, s.decimalPoint);
  } else {
    formatted = fmt(s, rate);
  }
  return `1 ${curr1}=${formatted} ${curr2}`;
}

export function applyLiveCurrxRate(
  prevState: CalculatorState,
  rate: number,
  force = false
): CalculatorState {
  if (!Number.isFinite(rate) || rate <= 0) return prevState;
  if (!force && prevState.currx.rateManual) return prevState;
  const s = cloneState(prevState);
  s.currx.rate = rate;
  s.currx.rateManual = false;
  if (s.menu === 'CURRX' && !s.entering) {
    setStatus(s, formatCurrxRateBanner(s, s.currx.curr1, s.currx.curr2, rate));
  }
  return s;
}

export function migrateCurrxLegacyCodes(state: CalculatorState): CalculatorState {
  const c1 = normalizeCurrencyCode(state.currx.curr1);
  const c2 = normalizeCurrencyCode(state.currx.curr2);
  const p1 = normalizeCurrencyCode(state.currx.pendingCurr1);
  const slots = state.currx.slots.map((slot) =>
    slot
      ? {
          ...slot,
          curr1: normalizeCurrencyCode(slot.curr1),
          curr2: normalizeCurrencyCode(slot.curr2),
        }
      : null
  );
  return {
    ...state,
    currx: {
      ...state.currx,
      curr1: c1,
      curr2: c2,
      pendingCurr1: p1,
      slots,
    },
  };
}

export function eraseContinuousMemory(): CalculatorState {
  const fresh = createInitialState();
  setStatus(fresh, 'MEMORY LOST');
  return fresh;
}

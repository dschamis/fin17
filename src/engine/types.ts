export type EntryMode = 'ALG' | 'RPN';

export type DisplayMode =
  | { type: 'FIX'; digits: number }
  | { type: 'ALL' };

export type DecimalPoint = '.' | ',';
export type DateFormat = 'MDY' | 'DMY';
export type TimeFormat = '12' | '24';
export type BeeperMode = 'ON' | 'APPT' | 'OFF';
export type Language = 'ENGL' | 'DEUT' | 'ESPN' | 'FRAN' | 'ITAL' | 'PORT';
export type BondCalendar = '360' | 'AA';
export type BondPeriod = 'SEMI' | 'ANN';
export type CurveModel = 'LIN' | 'LOG' | 'EXP' | 'PWR';
export type RepeatUnit = 'NONE' | 'MIN' | 'HOUR' | 'DAY' | 'WEEK';

export interface SoftKey {
  label: string;
  action: string;
  payload?: string;
}

export interface CfloEntry {
  amount: number;
  times: number;
}

export interface CfloList {
  name: string; // '' if unnamed
  initial: number | null; // FLOW(0)
  flows: CfloEntry[]; // FLOW(1..k)
}

export interface SumList {
  name: string; // '' if unnamed
  items: number[]; // ITEM(1..n)
}

export interface Appointment {
  id: number; // 1..10
  set: boolean;
  pastDue: boolean;
  year: number;
  month: number;
  day: number;
  hour: number; // 0..23
  minute: number; // 0..59
  message: string;
  repeatUnit: RepeatUnit;
  repeatValue: number;
}

export interface SolverEquation {
  id: string;
  text: string;
  verified: boolean;
  variables: string[]; // ordered unique variable names appearing in the equation
}

export interface CurrencySlot {
  curr1: string;
  curr2: string;
  rate: number;
}

export interface PrinterLine {
  id: string;
  text: string;
  timestamp: number;
}

export interface TvmState {
  n: number;
  iYr: number;
  pv: number;
  pmt: number;
  fv: number;
  pYr: number;
  beginMode: boolean;
  // Amortization state
  amrtCount: number; // #P
  amrtStart: number; // current range start (1-based)
  amrtEnd: number;   // current range end
  amrtInt: number;
  amrtPrin: number;
  amrtBal: number;
  amrtInitialized: boolean;
  // Amortization print table params
  tableFirst: number;
  tableLast: number;
  tableIncr: number;
}

export interface IcnvState {
  nom: number;
  eff: number;
  p: number;
}

export interface BondState {
  calendar: BondCalendar;
  period: BondPeriod;
  sett: number; // HP date number
  mat: number;  // HP date number
  cpn: number;  // annual coupon %
  call: number; // call price per $100 (default 100)
  yld: number;  // annual yield %
  price: number;// price per $100
  accru: number;// accrued interest per $100
}

export interface DeprcState {
  basis: number;
  salv: number;
  life: number;
  acrsPct: number;
  yr: number;
  factPct: number;
  lastRdv: number | null;
}

export interface BusState {
  // %CHG
  oldVal: number;
  newVal: number;
  pctChg: number;
  // %TOTL
  total: number;
  part: number;
  pctTotl: number;
  // Shared COST & PRICE for MU%C and MU%P
  cost: number;
  price: number;
  muC: number;
  muP: number;
}

export interface CurrxState {
  curr1: string;
  curr2: string;
  val1: number;
  val2: number;
  rate: number;
  rateManual?: boolean;
  slots: (CurrencySlot | null)[]; // 6 slots
  selectStep: 1 | 2;
  selectPage: number;
  pendingCurr1: string;
}

export interface TimeState {
  offsetMs: number; // offset from system Date.now()
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  appointments: Appointment[];
  selectedAppt: number; // 1..10
  // Date arithmetic
  date1: number; // HP date number
  date2: number;
  days: number;
}

export interface FrcstState {
  xListKey: string; // '__CURR__' or named list name
  yListKey: string;
  model: CurveModel;
  xVal: number;
  yVal: number;
}

export type MenuId =
  | 'MAIN'
  | 'FIN'
  | 'TVM'
  | 'TVM_OTHER'
  | 'AMRT'
  | 'AMRT_TABLE'
  | 'ICNV'
  | 'ICNV_PER'
  | 'ICNV_CONT'
  | 'CFLO'
  | 'CFLO_CALC'
  | 'CFLO_GET'
  | 'CFLO_CONFIRM_CLR'
  | 'CFLO_CONFIRM_CLR_NAME'
  | 'BOND'
  | 'BOND_2'
  | 'BOND_TYPE'
  | 'DEPRC'
  | 'DEPRC_2'
  | 'BUS'
  | 'BUS_CHG'
  | 'BUS_TOTL'
  | 'BUS_MUC'
  | 'BUS_MUP'
  | 'SUM'
  | 'SUM_CALC'
  | 'SUM_CALC_2'
  | 'SUM_GET'
  | 'SUM_FRCST_SEL_X'
  | 'SUM_FRCST_SEL_Y'
  | 'SUM_FRCST'
  | 'SUM_FRCST_2'
  | 'SUM_FRCST_3'
  | 'SUM_FRCST_MODL'
  | 'SUM_CONFIRM_CLR'
  | 'SUM_CONFIRM_CLR_NAME'
  | 'TIME'
  | 'TIME_CALC'
  | 'TIME_SET'
  | 'TIME_ADJST'
  | 'TIME_APPT'
  | 'TIME_APPT_2'
  | 'TIME_APPT_EDIT'
  | 'TIME_APPT_RPT'
  | 'TIME_APPT_CONFIRM_CLR'
  | 'SOLVE'
  | 'SOLVE_CALC'
  | 'SOLVE_DELET_VARS'
  | 'SOLVE_DELET_EQ'
  | 'SOLVE_CLR_ALL_VARS'
  | 'SOLVE_CLR_ALL_EQS'
  | 'CURRX'
  | 'CURRX_SELCT'
  | 'CURRX_STO'
  | 'CURRX_RCL'
  | 'DSP'
  | 'DSP_FIX_PROMPT'
  | 'MATH'
  | 'MODES'
  | 'MODES_INTL'
  | 'PRINTER';

export type PendingOp =
  | null
  | { type: 'STO'; arith?: '+' | '-' | '*' | '/' | '^' }
  | { type: 'RCL' };

export interface AlphaSession {
  active: boolean;
  mode: 'ALPHA' | 'ALPHA_SUB' | 'ALPHA_OTHER' | 'ALPHA_EDIT';
  subGroup: number; // 0..5 for ABCDE..WXYZ
  otherPage: number; // 0..3
  buffer: string;
  cursor: number; // 0..buffer.length
  target:
    | 'SOLVE_NEW'
    | 'SOLVE_EDIT'
    | 'CFLO_NAME'
    | 'SUM_NAME'
    | 'APPT_MSG'
    | 'PRINT_MSG';
  prompt: string;
}

export interface AlgFrame {
  acc: number | null;
  op: '+' | '-' | '*' | '/' | '^' | null;
  exprPrefix: string;
}

export interface CalculatorState {
  isOn: boolean;
  contrast: number; // 1..10
  shiftActive: boolean;

  // Modes & display settings
  entryMode: EntryMode;
  displayMode: DisplayMode;
  decimalPoint: DecimalPoint;
  beeperMode: BeeperMode;
  language: Language;
  printerAcAdapter: boolean;
  printerDoubleSpace: boolean;
  printerTrace: boolean;

  // Stack & arithmetic (4-level RPN / History stack: index 0 = X, 1 = Y, 2 = Z, 3 = T)
  stack: number[];
  lastX: number;
  stackLiftEnabled: boolean;

  // Number entry buffer
  entering: boolean;
  entryBuffer: string;
  showingAll: boolean;

  // Algebraic expression engine
  algFrames: AlgFrame[];
  algDisplayExpr: string;
  algResultJustComputed: boolean;
  algCurrentResultLabel: string | null; // e.g., "PMT=-186.89" or "COST=4.10"

  // Registers 0-9
  registers: number[];
  pendingOp: PendingOp;

  // Navigation & overlays
  menu: MenuId;
  menuHistory: MenuId[];
  overlayReturnMenu: MenuId | null;

  // Status / message line (overlays calculator line until cleared or next key)
  message: string | null;
  messageLine2: string | null;
  isError: boolean;
  beepCount: number; // incremented whenever calculator should emit a beep

  // Built-in applications
  tvm: TvmState;
  icnv: IcnvState;
  bond: BondState;
  deprc: DeprcState;
  bus: BusState;
  currx: CurrxState;
  time: TimeState;

  // CFLO
  cfloCurrent: CfloList;
  cfloSaved: CfloList[];
  cfloIndex: number; // 0 = FLOW(0), 1..n = FLOW(i), n+1 = end prompt
  cfloPromptTimes: boolean; // #T? setting
  cfloAtTimesPrompt: boolean; // currently viewing/editing #TIMES(i)
  cfloI: number; // periodic I%
  cfloIrrGuess: number | null;
  cfloGetPage: number;

  // SUM
  sumCurrent: SumList;
  sumSaved: SumList[];
  sumIndex: number; // 1..n = ITEM(i), n+1 = end prompt
  sumGetPage: number;
  frcst: FrcstState;

  // SOLVE
  solveEquations: SolverEquation[];
  solveIndex: number; // -1 = TOP, 0..n-1 = equation, n = BOTTOM
  solveVars: Record<string, number>;
  solvePrevVar: string | null; // for 1- or 2-guess entry
  solveGuess1: number | null;
  solveGuess2: number | null;
  solveCalcPage: number;
  solveLastLeftRight: { left: number; right: number; varName: string } | null;

  // ALPHA text editor
  alpha: AlphaSession | null;

  // Virtual HP 82240 IR Printer Tape
  printerTape: PrinterLine[];
  printingAnnunciator: boolean;
}

export interface LcdView {
  line1: string;
  line2: string | null; // null when soft keys occupy line 2
  softKeys: SoftKey[];
  showCursor: boolean;
  cursorPos?: number;
  annunciators: {
    shift: boolean;
    printer: boolean;
    alarm: boolean;
    battery: boolean;
    rpn: boolean;
  };
}

export type PhysicalKey =
  | 'M0' | 'M1' | 'M2' | 'M3' | 'M4' | 'M5'
  | 'STO' | 'RCL' | 'PCT' | 'DSP' | 'PRT' | 'EXIT'
  | 'INPUT' | 'CHS' | 'LPAREN' | 'RPAREN' | 'BACK'
  | 'UP' | '7' | '8' | '9' | 'DIV'
  | 'DOWN' | '4' | '5' | '6' | 'MUL'
  | 'SHIFT' | '1' | '2' | '3' | 'SUB'
  | 'CLR' | '0' | 'DOT' | 'EQ' | 'ADD';

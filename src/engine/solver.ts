import { hpRoundFixed, hpTruncFixed, toHP12 } from './decimal';
import {
  actualDaysBetween,
  addDays,
  days360Between,
  days365Between,
  formatHPDateNumber,
  parseHPDateNumber,
} from './dates';
import { brentRoot, spfv, sppv, usfv, uspv } from './finance';
import type { CfloList, DateFormat, SumList } from './types';

// ======================== AST & Token Types ========================

type TokenType =
  | 'NUMBER'
  | 'IDENT'
  | 'OP'
  | 'REL'
  | 'LOGIC'
  | 'LPAREN'
  | 'RPAREN'
  | 'COLON'
  | 'EOF';

interface Token {
  type: TokenType;
  value: string;
  pos: number;
}

type AstNode =
  | { kind: 'number'; value: number }
  | { kind: 'var'; name: string }
  | { kind: 'unary'; op: '+' | '-' | 'NOT'; arg: AstNode }
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^'; left: AstNode; right: AstNode }
  | { kind: 'rel'; op: '=' | '<' | '>' | '<=' | '>=' | '<>'; left: AstNode; right: AstNode }
  | { kind: 'logic'; op: 'AND' | 'OR' | 'XOR'; left: AstNode; right: AstNode }
  | { kind: 'call'; name: string; args: AstNode[] };

export interface ParsedEquation {
  label: string | null;
  left: AstNode;
  right: AstNode;
  variables: string[]; // ordered unique menu variables
}

export interface SolverContext {
  vars: Record<string, number>;
  solvingFor: string | null;
  cfloLists: CfloList[];
  sumLists: SumList[];
  dateFormat: DateFormat;
  nowMs: number;
}

export interface SolveOutcome {
  value: number;
  left: number;
  right: number;
  status: 'FOUND' | 'UNEQUAL' | 'BAD_GUESSES' | 'NOT_FOUND';
}

const RESERVED_CONSTANTS = new Set(['PI', 'CDATE', 'CTIME']);
const LOGIC_WORDS = new Set(['AND', 'OR', 'XOR', 'NOT']);
const BUILTIN_FUNCTIONS = new Set([
  'ABS', 'ALOG', 'DATE', 'DDAYS', 'EXP', 'EXPM1', 'FACT', 'FLOW', 'FP',
  'G', 'HMS', 'HRS', 'IDIV', 'IF', 'INT', 'INV', 'IP', 'ITEM', 'L',
  'LN', 'LNP1', 'LOG', 'MAX', 'MIN', 'MOD', 'RND', 'S', 'SGN',
  'Σ', 'SIGMA', 'SIZEC', 'SIZES', 'SPFV', 'SPPV', 'SQ', 'SQRT',
  '#T', 'TRN', 'USFV', 'USPV',
]);

// ======================== Helpers ========================

function hmsToHrs(hms: number): number {
  const sign = hms < 0 ? -1 : 1;
  const abs = Math.abs(hms);
  const h = Math.floor(abs + 1e-12);
  const rem = (abs - h) * 100;
  const m = Math.floor(rem + 1e-10);
  const s = (rem - m) * 100;
  return sign * (h + m / 60 + s / 3600);
}

function hrsToHms(hrs: number): number {
  const sign = hrs < 0 ? -1 : 1;
  const totalSec = Math.abs(hrs) * 3600;
  const h = Math.floor(totalSec / 3600 + 1e-12);
  const remSec = totalSec - h * 3600;
  const m = Math.floor(remSec / 60 + 1e-10);
  const s = remSec - m * 60;
  return sign * (h + m / 100 + s / 10000);
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new Error('N! N<0 OR N NONINTEGER');
  if (n > 170) throw new Error('ERROR: OVERFLOW');
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

// ======================== Strip Optional Equation Label ========================

function stripEquationLabel(raw: string): { label: string | null; body: string; offset: number } {
  const trimmed = raw.trim();
  let depth = 0;
  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    else if (ch === ':' && depth === 0) {
      const candidate = trimmed.slice(0, i).trim();
      // Label cannot contain operators or spaces or be empty
      if (candidate.length > 0 && !/[+\-*×÷^()<>=:\s]/.test(candidate)) {
        return { label: candidate, body: trimmed.slice(i + 1), offset: i + 1 };
      }
    }
  }
  return { label: null, body: trimmed, offset: 0 };
}

// ======================== Lexer ========================

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  const hasDivSymbol = input.includes('÷');
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'LPAREN', value: '(', pos: i++ });
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'RPAREN', value: ')', pos: i++ });
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'COLON', value: ':', pos: i++ });
      continue;
    }

    // Relational operators
    if (ch === '<') {
      if (input[i + 1] === '=') {
        tokens.push({ type: 'REL', value: '<=', pos: i });
        i += 2;
      } else if (input[i + 1] === '>') {
        tokens.push({ type: 'REL', value: '<>', pos: i });
        i += 2;
      } else {
        tokens.push({ type: 'REL', value: '<', pos: i++ });
      }
      continue;
    }
    if (ch === '>') {
      if (input[i + 1] === '=') {
        tokens.push({ type: 'REL', value: '>=', pos: i });
        i += 2;
      } else {
        tokens.push({ type: 'REL', value: '>', pos: i++ });
      }
      continue;
    }
    if (ch === '=') {
      tokens.push({ type: 'REL', value: '=', pos: i++ });
      continue;
    }

    // Arithmetic operators
    if (ch === '+' || ch === '-' || ch === '^') {
      tokens.push({ type: 'OP', value: ch, pos: i++ });
      continue;
    }
    if (ch === '×' || ch === '*') {
      tokens.push({ type: 'OP', value: '*', pos: i++ });
      continue;
    }
    if (ch === '÷') {
      tokens.push({ type: 'OP', value: '/', pos: i++ });
      continue;
    }
    // ASCII '/': treat as division when not inside an identifier (or when ÷ isn't used)
    if (ch === '/') {
      tokens.push({ type: 'OP', value: '/', pos: i++ });
      continue;
    }

    // Numbers: digits or leading decimal point followed by digit
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      const start = i;
      while (i < input.length && /[0-9]/.test(input[i])) i++;
      if (i < input.length && input[i] === '.') {
        i++;
        while (i < input.length && /[0-9]/.test(input[i])) i++;
      }
      // Scientific notation e.g. 1E-5 or 2.5E10
      if (
        i < input.length &&
        (input[i] === 'E' || input[i] === 'e') &&
        (/[0-9]/.test(input[i + 1] ?? '') ||
          ((input[i + 1] === '+' || input[i + 1] === '-') && /[0-9]/.test(input[i + 2] ?? '')))
      ) {
        i++;
        if (input[i] === '+' || input[i] === '-') i++;
        while (i < input.length && /[0-9]/.test(input[i])) i++;
      }
      tokens.push({ type: 'NUMBER', value: input.slice(start, i), pos: start });
      continue;
    }

    // Summation symbol Σ
    if (ch === 'Σ') {
      tokens.push({ type: 'IDENT', value: 'Σ', pos: i++ });
      continue;
    }

    // Identifiers (variables or function names)
    // Manual p. 166: up to 10 chars (or longer for functions/names), cannot contain + - × ÷ ^ ( ) < > = : space
    // Special rule for '/': if ÷ is used in the equation OR '/' sits directly between letters (like P/YD), allow '/' inside identifier!
    const isIdentChar = (c: string, idx: number): boolean => {
      if (!c) return false;
      if (/[+\-*×÷^()<>=:\s]/.test(c)) return false;
      if (c === '/') {
        if (hasDivSymbol) return true;
        // Allow letter/letter like P/YD if followed by letter and no spaces around '/'
        const prev = input[idx - 1] ?? '';
        const next = input[idx + 1] ?? '';
        return /[A-Za-z]/.test(prev) && /[A-Za-z]/.test(next);
      }
      return true;
    };

    if (isIdentChar(ch, i)) {
      const start = i;
      while (i < input.length && isIdentChar(input[i], i)) i++;
      const word = input.slice(start, i).toUpperCase();
      if (LOGIC_WORDS.has(word)) {
        tokens.push({ type: 'LOGIC', value: word, pos: start });
      } else {
        tokens.push({ type: 'IDENT', value: word, pos: start });
      }
      continue;
    }

    throw new SyntaxError(`Unexpected character '${ch}' at ${i}`);
  }

  tokens.push({ type: 'EOF', value: '', pos: input.length });
  return tokens;
}

// ======================== Recursive Descent Parser ========================

class Parser {
  private tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private next(): Token {
    return this.tokens[this.pos++];
  }

  private expect(type: TokenType, value?: string): Token {
    const t = this.peek();
    if (t.type !== type || (value !== undefined && t.value !== value)) {
      throw new SyntaxError(`INVALID EQUATION at ${t.pos}`);
    }
    return this.next();
  }

  // Top-level equation: expr = expr  OR  expr (implicitly = 0)
  parseEquation(): { left: AstNode; right: AstNode } {
    const left = this.parseAddSub();
    if (this.peek().type === 'REL' && this.peek().value === '=') {
      this.next();
      const right = this.parseAddSub();
      this.expect('EOF');
      return { left, right };
    }
    this.expect('EOF');
    return { left, right: { kind: 'number', value: 0 } };
  }

  // Conditional expression inside IF(...)
  parseCondition(): AstNode {
    return this.parseOrXor();
  }

  private parseOrXor(): AstNode {
    let node = this.parseAnd();
    while (this.peek().type === 'LOGIC' && (this.peek().value === 'OR' || this.peek().value === 'XOR')) {
      const op = this.next().value as 'OR' | 'XOR';
      const right = this.parseAnd();
      node = { kind: 'logic', op, left: node, right };
    }
    return node;
  }

  private parseAnd(): AstNode {
    let node = this.parseNot();
    while (this.peek().type === 'LOGIC' && this.peek().value === 'AND') {
      this.next();
      const right = this.parseNot();
      node = { kind: 'logic', op: 'AND', left: node, right };
    }
    return node;
  }

  private parseNot(): AstNode {
    if (this.peek().type === 'LOGIC' && this.peek().value === 'NOT') {
      this.next();
      const arg = this.parseNot();
      return { kind: 'unary', op: 'NOT', arg };
    }
    return this.parseRel();
  }

  private parseRel(): AstNode {
    // Allow parenthesized logical expressions like (A>0 AND B>0)
    if (this.peek().type === 'LPAREN') {
      const savedPos = this.pos;
      try {
        this.next();
        const inner = this.parseOrXor();
        if (this.peek().type === 'RPAREN') {
          this.next();
          // If followed by arithmetic or relational op, backtrack and parse as arithmetic
          if (this.peek().type !== 'OP' && this.peek().type !== 'REL') {
            return inner;
          }
        }
      } catch {
        // backtrack
      }
      this.pos = savedPos;
    }

    const left = this.parseAddSub();
    if (this.peek().type === 'REL') {
      const op = this.next().value as '=' | '<' | '>' | '<=' | '>=' | '<>';
      const right = this.parseAddSub();
      return { kind: 'rel', op, left, right };
    }
    return left;
  }

  private parseAddSub(): AstNode {
    let node = this.parseMulDiv();
    while (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value as '+' | '-';
      const right = this.parseMulDiv();
      node = { kind: 'binary', op, left: node, right };
    }
    return node;
  }

  private parseMulDiv(): AstNode {
    let node = this.parseUnary();
    while (this.peek().type === 'OP' && (this.peek().value === '*' || this.peek().value === '/')) {
      const op = this.next().value as '*' | '/';
      const right = this.parseUnary();
      node = { kind: 'binary', op, left: node, right };
    }
    return node;
  }

  private parseUnary(): AstNode {
    if (this.peek().type === 'OP' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value as '+' | '-';
      const arg = this.parseUnary();
      return { kind: 'unary', op, arg };
    }
    return this.parsePower();
  }

  private parsePower(): AstNode {
    let node = this.parsePrimary();
    while (this.peek().type === 'OP' && this.peek().value === '^') {
      this.next();
      const right = this.parseUnary();
      node = { kind: 'binary', op: '^', left: node, right };
    }
    return node;
  }

  private parsePrimary(): AstNode {
    const t = this.peek();

    if (t.type === 'NUMBER') {
      this.next();
      const val = parseFloat(t.value);
      if (Number.isNaN(val)) throw new SyntaxError(`INVALID EQUATION at ${t.pos}`);
      return { kind: 'number', value: val };
    }

    if (t.type === 'LPAREN') {
      this.next();
      const expr = this.parseAddSub();
      this.expect('RPAREN');
      return expr;
    }

    if (t.type === 'IDENT') {
      this.next();
      const name = t.value;
      if (this.peek().type === 'LPAREN') {
        if (!BUILTIN_FUNCTIONS.has(name)) {
          throw new SyntaxError(`Unknown function ${name} at ${t.pos}`);
        }
        this.next(); // consume '('
        const args: AstNode[] = [];
        if (name === 'IF') {
          // IF(cond : expr1 : expr2)
          args.push(this.parseCondition());
          this.expect('COLON');
          args.push(this.parseAddSub());
          this.expect('COLON');
          args.push(this.parseAddSub());
          this.expect('RPAREN');
          return { kind: 'call', name, args };
        }
        if (this.peek().type !== 'RPAREN') {
          args.push(this.parseAddSub());
          while (this.peek().type === 'COLON') {
            this.next();
            args.push(this.parseAddSub());
          }
        }
        this.expect('RPAREN');
        validateFunctionArity(name, args);
        return { kind: 'call', name, args };
      }

      if (!RESERVED_CONSTANTS.has(name) && name.length > 10) {
        throw new SyntaxError(`Variable name too long: ${name}`);
      }
      return { kind: 'var', name };
    }

    throw new SyntaxError(`INVALID EQUATION at ${t.pos}`);
  }
}

function validateFunctionArity(name: string, args: AstNode[]): void {
  const arityMap: Record<string, number> = {
    ABS: 1, ALOG: 1, EXP: 1, EXPM1: 1, FACT: 1, FP: 1, G: 1, HMS: 1, HRS: 1,
    INT: 1, INV: 1, IP: 1, LN: 1, LNP1: 1, LOG: 1, S: 1, SGN: 1, SIZEC: 1,
    SIZES: 1, SQ: 1, SQRT: 1,
    DATE: 2, FLOW: 2, IDIV: 2, ITEM: 2, L: 2, MAX: 2, MIN: 2, MOD: 2,
    RND: 2, SPFV: 2, SPPV: 2, '#T': 2, TRN: 2, USFV: 2, USPV: 2,
    DDAYS: 3, IF: 3,
    'Σ': 5, SIGMA: 5,
  };
  const expected = arityMap[name];
  if (expected !== undefined && args.length !== expected) {
    throw new SyntaxError(`Function ${name} expects ${expected} arguments`);
  }
}

// ======================== Variable Extraction ========================

function collectVariables(left: AstNode, right: AstNode): string[] {
  const regularVars: string[] = [];
  const regularSet = new Set<string>();
  const boundCounters = new Set<string>();

  const walk = (node: AstNode, localBound: Set<string>) => {
    switch (node.kind) {
      case 'number':
        return;
      case 'var': {
        if (RESERVED_CONSTANTS.has(node.name)) return;
        if (localBound.has(node.name)) return;
        if (!regularSet.has(node.name)) {
          regularSet.add(node.name);
          regularVars.push(node.name);
        }
        return;
      }
      case 'unary':
        walk(node.arg, localBound);
        return;
      case 'binary':
      case 'rel':
      case 'logic':
        walk(node.left, localBound);
        walk(node.right, localBound);
        return;
      case 'call': {
        const fn = node.name;
        if (fn === 'L') {
          // L(varName : expr) -> varName is NOT added to menu unless used directly elsewhere
          walk(node.args[1], localBound);
          return;
        }
        if (fn === 'G') {
          // G(varName) -> varName is NOT added to menu unless used directly elsewhere
          return;
        }
        if (fn === 'S') {
          // S(varName) -> references a variable name (which should appear in menu if used)
          if (node.args[0].kind === 'var' && !regularSet.has(node.args[0].name)) {
            regularSet.add(node.args[0].name);
            regularVars.push(node.args[0].name);
          }
          return;
        }
        if (fn === 'SIZEC' || fn === 'SIZES') {
          // Argument is a list name, NOT a Solver variable
          return;
        }
        if (fn === 'FLOW' || fn === '#T' || fn === 'ITEM') {
          // Arg 0 is a list name, Arg 1 is an index expression
          walk(node.args[1], localBound);
          return;
        }
        if (fn === 'Σ' || fn === 'SIGMA') {
          // Σ(ctr : c1 : c2 : step : expr)
          const ctrNode = node.args[0];
          const nextBound = new Set(localBound);
          if (ctrNode.kind === 'var') {
            nextBound.add(ctrNode.name);
            boundCounters.add(ctrNode.name);
          }
          walk(node.args[1], localBound);
          walk(node.args[2], localBound);
          walk(node.args[3], localBound);
          walk(node.args[4], nextBound);
          return;
        }
        for (const a of node.args) walk(a, localBound);
      }
    }
  };

  walk(left, new Set());
  walk(right, new Set());
  return regularVars;
}

export function parseSolverEquation(text: string): ParsedEquation {
  const { label, body } = stripEquationLabel(text);
  if (!body.trim()) throw new SyntaxError('INVALID EQUATION');
  const tokens = tokenize(body);
  const parser = new Parser(tokens);
  const { left, right } = parser.parseEquation();
  const variables = collectVariables(left, right);
  return { label, left, right, variables };
}

// ======================== AST Evaluator ========================

function findCfloList(lists: CfloList[], name: string): CfloList | undefined {
  return lists.find((l) => l.name.toUpperCase() === name.toUpperCase());
}

function findSumList(lists: SumList[], name: string): SumList | undefined {
  return lists.find((l) => l.name.toUpperCase() === name.toUpperCase());
}

function evalNode(
  node: AstNode,
  ctx: SolverContext,
  locals: Record<string, number>
): number {
  switch (node.kind) {
    case 'number':
      return node.value;

    case 'var': {
      if (node.name === 'PI') return 3.14159265359;
      if (node.name === 'CDATE') {
        const d = new Date(ctx.nowMs);
        return formatHPDateNumber(
          { year: d.getFullYear(), month: d.getMonth() + 1, day: d.getDate() },
          ctx.dateFormat
        );
      }
      if (node.name === 'CTIME') {
        const d = new Date(ctx.nowMs);
        return d.getHours() + d.getMinutes() / 100 + d.getSeconds() / 10000;
      }
      if (node.name in locals) return locals[node.name];
      return ctx.vars[node.name] ?? 0;
    }

    case 'unary': {
      const v = evalNode(node.arg, ctx, locals);
      if (node.op === '+') return v;
      if (node.op === '-') return -v;
      return v === 0 ? 1 : 0; // NOT
    }

    case 'binary': {
      const l = evalNode(node.left, ctx, locals);
      const r = evalNode(node.right, ctx, locals);
      switch (node.op) {
        case '+':
          return l + r;
        case '-':
          return l - r;
        case '*':
          return l * r;
        case '/':
          if (r === 0) throw new Error(l === 0 ? 'ERROR: 0÷0' : 'ERROR: ÷0');
          return l / r;
        case '^':
          if (l === 0 && r === 0) throw new Error('ERROR: 0^0');
          if (l === 0 && r < 0) throw new Error('ERROR: 0^NEG');
          if (l < 0 && !Number.isInteger(r)) throw new Error('ERROR: NEG^NONINTEGER');
          return Math.pow(l, r);
      }
    }

    case 'rel': {
      const l = evalNode(node.left, ctx, locals);
      const r = evalNode(node.right, ctx, locals);
      switch (node.op) {
        case '=':
          return Math.abs(l - r) < 1e-12 ? 1 : 0;
        case '<>':
          return Math.abs(l - r) >= 1e-12 ? 1 : 0;
        case '<':
          return l < r ? 1 : 0;
        case '>':
          return l > r ? 1 : 0;
        case '<=':
          return l <= r ? 1 : 0;
        case '>=':
          return l >= r ? 1 : 0;
      }
    }

    case 'logic': {
      const l = evalNode(node.left, ctx, locals) !== 0;
      const r = evalNode(node.right, ctx, locals) !== 0;
      if (node.op === 'AND') return l && r ? 1 : 0;
      if (node.op === 'OR') return l || r ? 1 : 0;
      return l !== r ? 1 : 0; // XOR
    }

    case 'call': {
      const fn = node.name;
      const ev = (idx: number) => evalNode(node.args[idx], ctx, locals);

      switch (fn) {
        case 'ABS':
          return Math.abs(ev(0));
        case 'ALOG':
          return Math.pow(10, ev(0));
        case 'EXP':
          return Math.exp(ev(0));
        case 'EXPM1':
          return Math.expm1(ev(0));
        case 'FACT':
          return factorial(ev(0));
        case 'FP': {
          const x = ev(0);
          return x - Math.trunc(x);
        }
        case 'IP':
          return Math.trunc(ev(0));
        case 'INT':
          return Math.floor(ev(0));
        case 'INV': {
          const x = ev(0);
          if (x === 0) throw new Error('ERROR: ÷0');
          return 1 / x;
        }
        case 'LN': {
          const x = ev(0);
          if (x < 0) throw new Error('ERROR: LOGARITHM(NEG)');
          if (x === 0) throw new Error('ERROR: LOGARITHM(0)');
          return Math.log(x);
        }
        case 'LNP1': {
          const x = ev(0);
          if (1 + x <= 0) throw new Error('ERROR: LOGARITHM(NEG)');
          return Math.log1p(x);
        }
        case 'LOG': {
          const x = ev(0);
          if (x < 0) throw new Error('ERROR: LOGARITHM(NEG)');
          if (x === 0) throw new Error('ERROR: LOGARITHM(0)');
          return Math.log10(x);
        }
        case 'SQ': {
          const x = ev(0);
          return x * x;
        }
        case 'SQRT': {
          const x = ev(0);
          if (x < 0) throw new Error('ERROR: SQRT(NEG)');
          return Math.sqrt(x);
        }
        case 'SGN': {
          const x = ev(0);
          return x > 0 ? 1 : x < 0 ? -1 : 0;
        }
        case 'HMS':
          return hrsToHms(ev(0));
        case 'HRS':
          return hmsToHrs(ev(0));
        case 'MAX':
          return Math.max(ev(0), ev(1));
        case 'MIN':
          return Math.min(ev(0), ev(1));
        case 'IDIV': {
          const x = ev(0);
          const y = ev(1);
          if (y === 0) throw new Error('ERROR: ÷0');
          return Math.trunc(x / y);
        }
        case 'MOD': {
          const x = ev(0);
          const y = ev(1);
          if (y === 0) throw new Error('ERROR: ÷0');
          return x - y * Math.floor(x / y);
        }
        case 'RND': {
          const x = ev(0);
          const y = Math.trunc(ev(1));
          return hpRoundFixed(x, y);
        }
        case 'TRN': {
          const x = ev(0);
          const y = Math.trunc(ev(1));
          return hpTruncFixed(x, y);
        }
        case 'SPFV':
          return spfv(ev(0), ev(1));
        case 'SPPV':
          return sppv(ev(0), ev(1));
        case 'USFV':
          return usfv(ev(0), ev(1));
        case 'USPV':
          return uspv(ev(0), ev(1));
        case 'DATE': {
          const d1 = parseHPDateNumber(ev(0), ctx.dateFormat);
          const n = ev(1);
          return formatHPDateNumber(addDays(d1, n), ctx.dateFormat);
        }
        case 'DDAYS': {
          const d1 = parseHPDateNumber(ev(0), ctx.dateFormat);
          const d2 = parseHPDateNumber(ev(1), ctx.dateFormat);
          const cal = Math.round(ev(2));
          if (cal === 1) return actualDaysBetween(d1, d2);
          if (cal === 2) return days365Between(d1, d2);
          if (cal === 3) return days360Between(d1, d2);
          throw new Error('INVALID INPUT');
        }
        case 'IF': {
          const cond = ev(0);
          return cond !== 0 ? ev(1) : ev(2);
        }
        case 'S': {
          const arg = node.args[0];
          if (arg.kind !== 'var') throw new Error('INVALID EQUATION');
          return ctx.solvingFor !== null && arg.name === ctx.solvingFor ? 1 : 0;
        }
        case 'L': {
          const varArg = node.args[0];
          if (varArg.kind !== 'var') throw new Error('INVALID EQUATION');
          const val = ev(1);
          locals[varArg.name] = val;
          return val;
        }
        case 'G': {
          const varArg = node.args[0];
          if (varArg.kind !== 'var') throw new Error('INVALID EQUATION');
          if (varArg.name in locals) return locals[varArg.name];
          return ctx.vars[varArg.name] ?? 0;
        }
        case 'SIZEC': {
          const listArg = node.args[0];
          if (listArg.kind !== 'var') throw new Error('INVALID EQUATION');
          const list = findCfloList(ctx.cfloLists, listArg.name);
          if (!list) return 0;
          return list.flows.length;
        }
        case 'FLOW': {
          const listArg = node.args[0];
          if (listArg.kind !== 'var') throw new Error('INVALID EQUATION');
          const list = findCfloList(ctx.cfloLists, listArg.name);
          const idx = Math.round(ev(1));
          if (!list) return 0;
          if (idx === 0) return list.initial ?? 0;
          return list.flows[idx - 1]?.amount ?? 0;
        }
        case '#T': {
          const listArg = node.args[0];
          if (listArg.kind !== 'var') throw new Error('INVALID EQUATION');
          const list = findCfloList(ctx.cfloLists, listArg.name);
          const idx = Math.round(ev(1));
          if (!list || idx < 1) return 0;
          return list.flows[idx - 1]?.times ?? 0;
        }
        case 'SIZES': {
          const listArg = node.args[0];
          if (listArg.kind !== 'var') throw new Error('INVALID EQUATION');
          const list = findSumList(ctx.sumLists, listArg.name);
          if (!list) return 0;
          return list.items.length;
        }
        case 'ITEM': {
          const listArg = node.args[0];
          if (listArg.kind !== 'var') throw new Error('INVALID EQUATION');
          const list = findSumList(ctx.sumLists, listArg.name);
          const idx = Math.round(ev(1));
          if (!list || idx < 1 || idx > list.items.length) return 0;
          return list.items[idx - 1];
        }
        case 'Σ':
        case 'SIGMA': {
          const ctrNode = node.args[0];
          if (ctrNode.kind !== 'var') throw new Error('INVALID EQUATION');
          const c1 = ev(1);
          const c2 = ev(2);
          const step = ev(3);
          if (step === 0) throw new Error('INVALID INPUT');
          let sum = 0;
          let safety = 0;
          const prevVal = locals[ctrNode.name];
          const hadPrev = ctrNode.name in locals;
          for (
            let ctr = c1;
            step > 0 ? ctr <= c2 + 1e-12 : ctr >= c2 - 1e-12;
            ctr += step
          ) {
            if (++safety > 50_000) throw new Error('INTERRUPTED');
            locals[ctrNode.name] = ctr;
            sum += evalNode(node.args[4], ctx, locals);
          }
          if (hadPrev) locals[ctrNode.name] = prevVal;
          else delete locals[ctrNode.name];
          return sum;
        }
        default:
          throw new Error(`Unknown function: ${fn}`);
      }
    }
  }
}

// ======================== Direct Algebraic Isolation ========================

function countOccurrences(node: AstNode, target: string): number {
  switch (node.kind) {
    case 'number':
      return 0;
    case 'var':
      return node.name === target ? 1 : 0;
    case 'unary':
      return countOccurrences(node.arg, target);
    case 'binary':
    case 'rel':
    case 'logic':
      return countOccurrences(node.left, target) + countOccurrences(node.right, target);
    case 'call':
      if (node.name === 'S') return 0; // S(target) does not count as an occurrence
      if (node.name === 'L' || node.name === 'G') return 99; // force iterative if local vars involved
      if (node.name === 'IF') {
        const condCount = countOccurrences(node.args[0], target);
        if (condCount > 0) return 99; // variable in condition -> iterative
        return Math.max(
          countOccurrences(node.args[1], target),
          countOccurrences(node.args[2], target)
        );
      }
      return node.args.reduce((sum, a) => sum + countOccurrences(a, target), 0);
  }
}

/**
 * Attempt to directly isolate `target` in `expr = targetVal`.
 * Returns the solved number or null if isolation is not possible.
 */
function tryDirectIsolate(
  expr: AstNode,
  target: string,
  targetVal: number,
  ctx: SolverContext
): number | null {
  if (!Number.isFinite(targetVal)) return null;

  if (expr.kind === 'var' && expr.name === target) {
    return targetVal;
  }

  if (expr.kind === 'unary') {
    if (expr.op === '+') return tryDirectIsolate(expr.arg, target, targetVal, ctx);
    if (expr.op === '-') return tryDirectIsolate(expr.arg, target, -targetVal, ctx);
    return null;
  }

  if (expr.kind === 'binary') {
    const leftCount = countOccurrences(expr.left, target);
    const rightCount = countOccurrences(expr.right, target);
    if (leftCount === 1 && rightCount === 0) {
      const r = evalNode(expr.right, ctx, {});
      switch (expr.op) {
        case '+':
          return tryDirectIsolate(expr.left, target, targetVal - r, ctx);
        case '-':
          return tryDirectIsolate(expr.left, target, targetVal + r, ctx);
        case '*':
          if (r === 0) return null;
          return tryDirectIsolate(expr.left, target, targetVal / r, ctx);
        case '/':
          return tryDirectIsolate(expr.left, target, targetVal * r, ctx);
        case '^': {
          if (r === 0) return null;
          if (targetVal < 0 && !Number.isInteger(1 / r)) return null;
          const base = targetVal < 0 ? -Math.pow(-targetVal, 1 / r) : Math.pow(targetVal, 1 / r);
          return tryDirectIsolate(expr.left, target, base, ctx);
        }
      }
    } else if (leftCount === 0 && rightCount === 1) {
      const l = evalNode(expr.left, ctx, {});
      switch (expr.op) {
        case '+':
          return tryDirectIsolate(expr.right, target, targetVal - l, ctx);
        case '-':
          return tryDirectIsolate(expr.right, target, l - targetVal, ctx);
        case '*':
          if (l === 0) return null;
          return tryDirectIsolate(expr.right, target, targetVal / l, ctx);
        case '/':
          if (targetVal === 0) return null;
          return tryDirectIsolate(expr.right, target, l / targetVal, ctx);
        case '^':
          // Variable in exponent -> fall back to iterative (or log if positive)
          return null;
      }
    }
    return null;
  }

  if (expr.kind === 'call') {
    const fn = expr.name;
    if (fn === 'IF') {
      const cond = evalNode(expr.args[0], ctx, {});
      const branch = cond !== 0 ? expr.args[1] : expr.args[2];
      return tryDirectIsolate(branch, target, targetVal, ctx);
    }
    if (fn === 'INV') {
      if (targetVal === 0) return null;
      return tryDirectIsolate(expr.args[0], target, 1 / targetVal, ctx);
    }
    if (fn === 'SQ') {
      if (targetVal < 0) return null;
      return tryDirectIsolate(expr.args[0], target, Math.sqrt(targetVal), ctx);
    }
    if (fn === 'SQRT') {
      if (targetVal < 0) return null;
      return tryDirectIsolate(expr.args[0], target, targetVal * targetVal, ctx);
    }
    if (fn === 'EXP') {
      if (targetVal <= 0) return null;
      return tryDirectIsolate(expr.args[0], target, Math.log(targetVal), ctx);
    }
    if (fn === 'EXPM1') {
      if (targetVal <= -1) return null;
      return tryDirectIsolate(expr.args[0], target, Math.log1p(targetVal), ctx);
    }
    if (fn === 'LN') {
      return tryDirectIsolate(expr.args[0], target, Math.exp(targetVal), ctx);
    }
    if (fn === 'LNP1') {
      return tryDirectIsolate(expr.args[0], target, Math.expm1(targetVal), ctx);
    }
    if (fn === 'LOG') {
      return tryDirectIsolate(expr.args[0], target, Math.pow(10, targetVal), ctx);
    }
    if (fn === 'ALOG') {
      if (targetVal <= 0) return null;
      return tryDirectIsolate(expr.args[0], target, Math.log10(targetVal), ctx);
    }
    return null;
  }

  return null;
}

// ======================== Main Solver Entry Point ========================

export function solveEquationFor(
  parsed: ParsedEquation,
  varName: string,
  baseCtx: Omit<SolverContext, 'solvingFor'>,
  guess1: number | null = null,
  guess2: number | null = null
): SolveOutcome {
  const ctx: SolverContext = {
    ...baseCtx,
    vars: { ...baseCtx.vars },
    solvingFor: varName,
  };

  // Helper to evaluate LEFT and RIGHT for a candidate x
  const evalLR = (x: number): { left: number; right: number; diff: number } | null => {
    try {
      ctx.vars[varName] = x;
      const locals: Record<string, number> = {};
      const l = evalNode(parsed.left, ctx, locals);
      const r = evalNode(parsed.right, ctx, locals);
      if (!Number.isFinite(l) || !Number.isFinite(r)) return null;
      return { left: l, right: r, diff: l - r };
    } catch {
      return null;
    }
  };

  // 1. Try Direct Algebraic Isolation first (Appendix B, p. 240-241)
  const leftOcc = countOccurrences(parsed.left, varName);
  const rightOcc = countOccurrences(parsed.right, varName);

  if (leftOcc === 1 && rightOcc === 0) {
    try {
      const rightVal = evalNode(parsed.right, ctx, {});
      const direct = tryDirectIsolate(parsed.left, varName, rightVal, ctx);
      if (direct !== null && Number.isFinite(direct)) {
        const check = evalLR(direct);
        if (check) {
          return {
            value: toHP12(direct),
            left: toHP12(check.left),
            right: toHP12(check.right),
            status: 'FOUND',
          };
        }
      }
    } catch {
      // fall through to iterative or NOT_FOUND
    }
  } else if (rightOcc === 1 && leftOcc === 0) {
    try {
      const leftVal = evalNode(parsed.left, ctx, {});
      const direct = tryDirectIsolate(parsed.right, varName, leftVal, ctx);
      if (direct !== null && Number.isFinite(direct)) {
        const check = evalLR(direct);
        if (check) {
          return {
            value: toHP12(direct),
            left: toHP12(check.left),
            right: toHP12(check.right),
            status: 'FOUND',
          };
        }
      }
    } catch {
      // fall through
    }
  }

  // 2. Iterative Root-Finding (Appendix B, p. 242-246)
  const f = (x: number): number => {
    const res = evalLR(x);
    return res ? res.diff : NaN;
  };

  // Try secant / Brent with user guesses first if supplied
  const tryPair = (a: number, b: number): number | null => {
    const fa = f(a);
    const fb = f(b);
    if (Number.isFinite(fa) && Math.abs(fa) < 1e-13) return a;
    if (Number.isFinite(fb) && Math.abs(fb) < 1e-13) return b;
    if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb < 0) {
      return brentRoot(f, a, b, 1e-13, 200);
    }
    // Secant iteration from (a, b)
    if (Number.isFinite(fa) && Number.isFinite(fb)) {
      let x0 = a;
      let x1 = b;
      let y0 = fa;
      let y1 = fb;
      for (let iter = 0; iter < 120; iter++) {
        if (Math.abs(y1) < 1e-11) return x1;
        const denom = y1 - y0;
        if (!Number.isFinite(denom) || Math.abs(denom) < 1e-18) break;
        const step = (y1 * (x1 - x0)) / denom;
        if (!Number.isFinite(step)) break;
        const x2 = x1 - step;
        const y2 = f(x2);
        if (!Number.isFinite(y2)) break;
        // If we found a sign change, hand off to Brent for guaranteed convergence!
        if (y1 * y2 < 0) {
          const lo = Math.min(x1, x2);
          const hi = Math.max(x1, x2);
          const brent = brentRoot(f, lo, hi, 1e-13, 200);
          if (brent !== null) return brent;
        }
        x0 = x1;
        y0 = y1;
        x1 = x2;
        y1 = y2;
        if (Math.abs(x1 - x0) <= 1e-12 * (1 + Math.abs(x1)) && Math.abs(y1) < 1e-7) {
          return x1;
        }
      }
    }
    return null;
  };

  const candidates: [number, number][] = [];
  if (guess1 !== null && guess2 !== null) {
    candidates.push([guess1, guess2]);
  } else if (guess1 !== null) {
    const g2 = guess1 === 0 ? 1 : guess1 * 1.1;
    candidates.push([guess1, g2]);
  }

  // Standard multi-scale search seeds
  const stored = baseCtx.vars[varName] ?? 0;
  candidates.push([stored, stored === 0 ? 1 : stored * 1.1 + 0.5]);
  candidates.push([0, 1]);
  candidates.push([1, 10]);
  candidates.push([-1, -10]);
  candidates.push([0.1, 5]);
  candidates.push([10, 100]);
  candidates.push([100, 1000]);

  for (const [g1, g2] of candidates) {
    const r = tryPair(g1, g2);
    if (r !== null && Number.isFinite(r)) {
      const check = evalLR(r);
      if (check) {
        const tol = 1e-7 * (1 + Math.abs(check.left) + Math.abs(check.right));
        return {
          value: toHP12(r),
          left: toHP12(check.left),
          right: toHP12(check.right),
          status: Math.abs(check.diff) <= tol ? 'FOUND' : 'UNEQUAL',
        };
      }
    }
  }

  // Broad bracket scan across positive & negative magnitudes
  const scanPoints = [
    -1e6, -1e4, -1000, -100, -50, -20, -10, -5, -2, -1, -0.5, -0.1, -0.01,
    0, 0.01, 0.1, 0.5, 1, 2, 5, 10, 20, 50, 100, 500, 1000, 1e4, 1e6,
  ];
  for (let i = 0; i < scanPoints.length - 1; i++) {
    const a = scanPoints[i];
    const b = scanPoints[i + 1];
    const fa = f(a);
    const fb = f(b);
    if (!Number.isFinite(fa) || !Number.isFinite(fb)) continue;
    if (Math.abs(fa) < 1e-12) {
      const check = evalLR(a)!;
      return { value: toHP12(a), left: toHP12(check.left), right: toHP12(check.right), status: 'FOUND' };
    }
    if (fa * fb < 0) {
      const r = brentRoot(f, a, b, 1e-13, 200);
      if (r !== null) {
        const check = evalLR(r);
        if (check) {
          return {
            value: toHP12(r),
            left: toHP12(check.left),
            right: toHP12(check.right),
            status: 'FOUND',
          };
        }
      }
    }
  }

  return { value: stored, left: 0, right: 0, status: 'NOT_FOUND' };
}

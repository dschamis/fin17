import React from 'react';
import type { EntryMode, PhysicalKey } from '../engine/types';

interface KeypadProps {
  shiftActive: boolean;
  entryMode: EntryMode;
  onKey: (key: PhysicalKey) => void;
  onShowHoldStart: () => void;
  onShowHoldEnd: () => void;
}

interface KeyDef {
  id: PhysicalKey;
  primary: string;
  shifted?: string;
  below?: string;
  variant?: 'soft' | 'func' | 'nav' | 'num' | 'op' | 'shift' | 'clr' | 'eq';
  span?: 2;
}

const ROW_SOFT: KeyDef[] = [
  { id: 'M0', primary: '▲', variant: 'soft' },
  { id: 'M1', primary: '▲', variant: 'soft' },
  { id: 'M2', primary: '▲', variant: 'soft' },
  { id: 'M3', primary: '▲', variant: 'soft' },
  { id: 'M4', primary: '▲', variant: 'soft' },
  { id: 'M5', primary: '▲', variant: 'soft' },
];

const ROW_FUNC: KeyDef[] = [
  { id: 'STO', primary: 'STO', variant: 'func' },
  { id: 'RCL', primary: 'RCL', shifted: 'RND', variant: 'func' },
  { id: 'PCT', primary: '%', shifted: 'MATH', variant: 'func' },
  { id: 'DSP', primary: 'DSP', shifted: 'MODES', variant: 'func' },
  { id: 'PRT', primary: 'PRT', shifted: 'PRINTER', variant: 'func' },
  { id: 'EXIT', primary: 'EXIT', shifted: 'MAIN', variant: 'func' },
];

const ROW_INPUT: KeyDef[] = [
  { id: 'INPUT', primary: 'INPUT', shifted: 'CLR DATA', variant: 'func', span: 2 },
  { id: 'CHS', primary: '+/−', shifted: 'E', variant: 'func' },
  { id: 'LPAREN', primary: '(', shifted: 'R↓', variant: 'func' },
  { id: 'RPAREN', primary: ')', shifted: 'x≷y', variant: 'func' },
  { id: 'BACK', primary: '⌫', variant: 'func' },
];

const ROWS_LOWER: KeyDef[][] = [
  [
    { id: 'UP', primary: '▲', shifted: '▲', variant: 'nav' },
    { id: '7', primary: '7', variant: 'num' },
    { id: '8', primary: '8', variant: 'num' },
    { id: '9', primary: '9', variant: 'num' },
    { id: 'DIV', primary: '÷', shifted: '1/x', variant: 'op' },
  ],
  [
    { id: 'DOWN', primary: '▼', shifted: '▼', variant: 'nav' },
    { id: '4', primary: '4', variant: 'num' },
    { id: '5', primary: '5', variant: 'num' },
    { id: '6', primary: '6', variant: 'num' },
    { id: 'MUL', primary: '×', shifted: 'yˣ', variant: 'op' },
  ],
  [
    { id: 'SHIFT', primary: '', variant: 'shift' },
    { id: '1', primary: '1', variant: 'num' },
    { id: '2', primary: '2', variant: 'num' },
    { id: '3', primary: '3', variant: 'num' },
    { id: 'SUB', primary: '−', shifted: '√x', variant: 'op' },
  ],
  [
    { id: 'CLR', primary: 'CLR', shifted: 'OFF', below: 'ON', variant: 'clr' },
    { id: '0', primary: '0', shifted: 'MEM', variant: 'num' },
    { id: 'DOT', primary: '.', shifted: 'SHOW', variant: 'num' },
    { id: 'EQ', primary: '=', shifted: 'LAST', below: 'ENTER', variant: 'eq' },
    { id: 'ADD', primary: '+', shifted: 'x²', variant: 'op' },
  ],
];

export const Keypad: React.FC<KeypadProps> = ({
  shiftActive,
  entryMode,
  onKey,
  onShowHoldStart,
  onShowHoldEnd,
}) => {
  const renderKey = (k: KeyDef) => {
    const isShiftBtn = k.id === 'SHIFT';
    const isShowKey = k.id === 'DOT' && shiftActive;
    const isRpnHighlight =
      entryMode === 'RPN' && (k.id === 'LPAREN' || k.id === 'RPAREN' || k.id === 'EQ');

    const handlePointerDown = () => {
      if (isShowKey) {
        onShowHoldStart();
      }
    };

    const handlePointerUp = () => {
      if (isShowKey) {
        onShowHoldEnd();
      }
    };

    return (
      <div key={k.id} className={`key-slot ${k.span === 2 ? 'key-slot-span2' : ''}`}>
        {k.shifted && (
          <span
            className={`key-shifted-label ${shiftActive ? 'shift-lit' : ''} ${
              isRpnHighlight && (k.id === 'LPAREN' || k.id === 'RPAREN') ? 'rpn-direct' : ''
            }`}
          >
            {k.shifted}
          </span>
        )}
        <button
          type="button"
          className={`hp-key hp-key-${k.variant ?? 'func'} ${
            isShiftBtn && shiftActive ? 'shift-engaged' : ''
          }`}
          onClick={() => {
            if (!isShowKey) onKey(k.id);
          }}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          aria-label={k.id === 'SHIFT' ? 'Shift' : k.primary || k.id}
        >
          {isShiftBtn ? (
            <span className="shift-emblem" />
          ) : (
            <span className="key-primary">{k.primary}</span>
          )}
        </button>
        {k.below && (
          <span
            className={`key-below-label ${
              entryMode === 'RPN' && k.id === 'EQ' ? 'rpn-enter-lit' : ''
            }`}
          >
            {k.below}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="keypad-container">
      {/* Row 1: 6 Soft Menu Keys */}
      <div className="key-row key-row-6 key-row-soft">
        {ROW_SOFT.map(renderKey)}
      </div>

      {/* Row 2: 6 Function Keys */}
      <div className="key-row key-row-6 key-row-func">
        {ROW_FUNC.map(renderKey)}
      </div>

      {/* Row 3: Double-wide INPUT + 4 function keys aligned to the 6-column grid */}
      <div className="key-row key-row-6 key-row-input">
        {ROW_INPUT.map(renderKey)}
      </div>

      {/* Rows 4-7: 5-column numeric & operator keypad */}
      {ROWS_LOWER.map((row, idx) => (
        <div key={idx} className="key-row key-row-5">
          {row.map(renderKey)}
        </div>
      ))}
    </div>
  );
};

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Printer, Settings } from 'lucide-react';
import {
  applyLiveCurrxRate,
  clearPrinterTape,
  createInitialState,
  deleteSolverEquationById,
  eraseContinuousMemory,
  getLcdView,
  migrateCurrxLegacyCodes,
  pressKey,
  selectSolverEquation,
  setShowAllHold,
  upsertSolverEquation,
} from '../engine/calculator';
import { formatHPNumber } from '../engine/decimal';
import {
  computeCrossRate,
  fetchLiveFxRates,
  isFxCacheStale,
  loadFxCache,
  type FxRatesCache,
} from '../engine/fxRates';
import type { CalculatorState, PhysicalKey } from '../engine/types';
import { LcdDisplay } from './LcdDisplay';
import { Keypad } from './Keypad';
import { PrinterDrawer } from './PrinterDrawer';
import { SolverHelperModal } from './SolverHelperModal';
import { QuickRefModal, type UiPreferences } from './QuickRefModal';
import { playKeyClick, playPiezoBeep, triggerHaptic } from './sound';

const STORAGE_KEY = 'fin17_continuous_memory_v1';
const PREFS_KEY = 'fin17_ui_prefs_v1';

function loadSavedState(): CalculatorState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<CalculatorState>;
    return migrateCurrxLegacyCodes({
      ...createInitialState(),
      ...parsed,
      showingAll: false,
      shiftActive: false,
      pendingOp: null,
    });
  } catch {
    return createInitialState();
  }
}

function loadPrefs(): UiPreferences {
  const defaults: UiPreferences = {
    keyClick: true,
    haptics: true,
    showStackPeek: false,
    liveFxRates: true,
  };
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    return { ...defaults, ...JSON.parse(raw) };
  } catch {
    return defaults;
  }
}

export const Calculator: React.FC = () => {
  const [state, setState] = useState<CalculatorState>(loadSavedState);
  const [prefs, setPrefs] = useState<UiPreferences>(loadPrefs);
  const [printerOpen, setPrinterOpen] = useState(false);
  const [solverOpen, setSolverOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fxCache, setFxCache] = useState<FxRatesCache | null>(loadFxCache);
  const [fxLoading, setFxLoading] = useState(false);
  const [fxError, setFxError] = useState<string | null>(null);
  const fxInFlightRef = useRef(false);
  const [, setClockTick] = useState(0);
  const prevBeepCount = useRef(state.beepCount);

  // Persist Continuous Memory automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Persist UI preferences
  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  // Emit error/alarm piezo beep when engine increments beepCount
  useEffect(() => {
    if (state.beepCount > prevBeepCount.current) {
      playPiezoBeep();
      if (prefs.haptics) triggerHaptic(true);
    }
    prevBeepCount.current = state.beepCount;
  }, [state.beepCount, prefs.haptics]);

  // Tick every second when viewing the TIME clock menu
  useEffect(() => {
    if (state.menu !== 'TIME' && state.menu !== 'TIME_SET' && state.menu !== 'TIME_ADJST') return;
    const id = window.setInterval(() => setClockTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, [state.menu]);

  // Fetch prevailing exchange rates on demand (or when cache is stale)
  const refreshFxRates = useCallback(async (forceApply = false) => {
    if (fxInFlightRef.current) return;
    fxInFlightRef.current = true;
    setFxLoading(true);
    setFxError(null);
    try {
      const fresh = await fetchLiveFxRates();
      setFxCache(fresh);
      setState((prev) => {
        const rate = computeCrossRate(prev.currx.curr1, prev.currx.curr2, fresh.rates);
        if (rate === null) return prev;
        return applyLiveCurrxRate(prev, rate, forceApply);
      });
    } catch {
      setFxError('Could not reach FX rate service.');
    } finally {
      fxInFlightRef.current = false;
      setFxLoading(false);
    }
  }, []);

  // Automatically populate live CURRX rate when entering CURRX or selecting a new pair
  useEffect(() => {
    if (!prefs.liveFxRates) return;
    if (state.menu !== 'CURRX') return;

    if (fxCache && !state.currx.rateManual) {
      const cross = computeCrossRate(state.currx.curr1, state.currx.curr2, fxCache.rates);
      if (cross !== null && Math.abs(state.currx.rate - cross) > 1e-12) {
        setState((prev) => applyLiveCurrxRate(prev, cross, false));
      }
    }

    if (isFxCacheStale(fxCache)) {
      void refreshFxRates(false);
    }
  }, [
    prefs.liveFxRates,
    state.menu,
    state.currx.curr1,
    state.currx.curr2,
    state.currx.rate,
    state.currx.rateManual,
    fxCache,
    refreshFxRates,
  ]);

  const handleKey = useCallback(
    (key: PhysicalKey) => {
      if (prefs.keyClick) playKeyClick();
      if (prefs.haptics) triggerHaptic(false);
      setState((prev) => pressKey(prev, key));
    },
    [prefs.keyClick, prefs.haptics]
  );

  const handleShowHoldStart = useCallback(() => {
    if (prefs.keyClick) playKeyClick();
    setState((prev) => ({ ...setShowAllHold(prev, true), shiftActive: false }));
  }, [prefs.keyClick]);

  const handleShowHoldEnd = useCallback(() => {
    setState((prev) => (prev.showingAll ? setShowAllHold(prev, false) : prev));
  }, []);

  // Desktop physical keyboard bindings (disabled while a modal is open)
  useEffect(() => {
    if (solverOpen || printerOpen || settingsOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const keyMap: Record<string, PhysicalKey> = {
        '0': '0', '1': '1', '2': '2', '3': '3', '4': '4',
        '5': '5', '6': '6', '7': '7', '8': '8', '9': '9',
        '.': 'DOT', ',': 'DOT',
        '+': 'ADD', '-': 'SUB', '*': 'MUL', '/': 'DIV',
        '=': 'EQ', Enter: 'EQ',
        '(': 'LPAREN', ')': 'RPAREN', '%': 'PCT',
        Backspace: 'BACK', Delete: 'CLR', Escape: 'EXIT',
        ArrowUp: 'UP', ArrowDown: 'DOWN',
        F1: 'M0', F2: 'M1', F3: 'M2', F4: 'M3', F5: 'M4', F6: 'M5',
      };
      const mapped = keyMap[e.key];
      if (mapped) {
        e.preventDefault();
        handleKey(mapped);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKey, solverOpen, printerOpen, settingsOpen]);

  const lcdView = getLcdView(state);

  const handleSaveSolverEq = (text: string, editId?: string, openCalc = true) => {
    let errMsg: string | undefined;
    setState((prev) => {
      const res = upsertSolverEquation(prev, text, editId, openCalc);
      errMsg = res.error;
      return res.state;
    });
    return errMsg;
  };

  return (
    <div className="app-shell">
      <div className="calc-chassis" role="application" aria-label="Fin17 Financial Calculator">
        {/* Subtle top smart-helper strip */}
        <div className="helper-strip">
          <div className="mode-pill-group">
            <button
              type="button"
              className={`mode-chip ${state.entryMode === 'RPN' ? 'mode-chip-rpn' : ''}`}
              onClick={() =>
                setState((prev) => ({
                  ...prev,
                  entryMode: prev.entryMode === 'ALG' ? 'RPN' : 'ALG',
                  message: prev.entryMode === 'ALG' ? 'RPN MODE' : 'ALGEBRAIC MODE',
                  messageLine2: null,
                  isError: false,
                }))
              }
              title="Tap to toggle ALG / RPN mode"
            >
              {state.entryMode}
            </button>
            <span className="dsp-chip">
              {state.displayMode.type === 'ALL' ? 'ALL' : `FIX ${state.displayMode.digits}`}
            </span>
          </div>

          <div className="helper-actions">
            <button
              type="button"
              className="helper-btn"
              onClick={() => setSolverOpen(true)}
              title="Equation Solver Keyboard & Built-in Presets"
            >
              <span className="fx-mini">ƒ(x)</span>
              <span>Solver</span>
            </button>
            <button
              type="button"
              className="helper-btn"
              onClick={() => setPrinterOpen(true)}
              title="Virtual Printer Paper Tape"
            >
              <Printer size={13} />
              <span>Tape</span>
              {state.printerTape.length > 0 && (
                <span className="tape-count">{state.printerTape.length}</span>
              )}
            </button>
            <button
              type="button"
              className="helper-btn helper-btn-icon"
              onClick={() => setSettingsOpen(true)}
              title="Settings & Quick Reference"
              aria-label="Settings"
            >
              <Settings size={14} />
            </button>
          </div>
        </div>

        {/* Authentic Two-Line Dot-Matrix LCD */}
        <LcdDisplay
          view={lcdView}
          isOn={state.isOn}
          contrast={state.contrast}
          onSoftKeyTap={handleKey}
        />

        {/* Optional live RPN / History Stack Peek */}
        {prefs.showStackPeek && state.isOn && (
          <div className="stack-peek-bar">
            {['T', 'Z', 'Y', 'X'].map((lbl, idx) => {
              const stackIdx = 3 - idx;
              const val = state.stack[stackIdx];
              return (
                <div key={lbl} className="stack-cell">
                  <span className="stack-lbl">{lbl}:</span>
                  <span className="stack-val">
                    {val !== undefined
                      ? formatHPNumber(val, state.displayMode, state.decimalPoint)
                      : '—'}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {/* 37-Key Financial Calculator Keypad */}
        <Keypad
          shiftActive={state.shiftActive}
          entryMode={state.entryMode}
          onKey={handleKey}
          onShowHoldStart={handleShowHoldStart}
          onShowHoldEnd={handleShowHoldEnd}
        />
      </div>

      {/* Smart Mobile Helpers */}
      <PrinterDrawer
        open={printerOpen}
        lines={state.printerTape}
        traceOn={state.printerTrace}
        onClose={() => setPrinterOpen(false)}
        onClear={() => setState((prev) => clearPrinterTape(prev))}
      />

      <SolverHelperModal
        open={solverOpen}
        equations={state.solveEquations}
        activeIndex={state.solveIndex}
        onClose={() => setSolverOpen(false)}
        onSaveEquation={handleSaveSolverEq}
        onSelectEquation={(id) => setState((prev) => selectSolverEquation(prev, id, true))}
        onDeleteEquation={(id) => setState((prev) => deleteSolverEquationById(prev, id))}
      />

      <QuickRefModal
        open={settingsOpen}
        prefs={prefs}
        contrast={state.contrast}
        entryMode={state.entryMode}
        fxCache={fxCache}
        fxLoading={fxLoading}
        fxError={fxError}
        onUpdatePrefs={(next) => {
          const turningOn = !prefs.liveFxRates && next.liveFxRates;
          setPrefs(next);
          if (turningOn) {
            if (isFxCacheStale(fxCache)) {
              void refreshFxRates(true);
            } else if (fxCache) {
              const rate = computeCrossRate(state.currx.curr1, state.currx.curr2, fxCache.rates);
              if (rate !== null) {
                setState((prev) => applyLiveCurrxRate(prev, rate, true));
              }
            }
          }
        }}
        onRefreshFx={() => void refreshFxRates(true)}
        onContrastChange={(contrast) => setState((prev) => ({ ...prev, contrast }))}
        onResetMemory={() => setState(eraseContinuousMemory())}
        onClose={() => setSettingsOpen(false)}
      />
    </div>
  );
};

import React from 'react';
import {
  X,
  RotateCcw,
  Volume2,
  VolumeX,
  Vibrate,
  Layers,
  Globe,
  RefreshCw,
} from 'lucide-react';
import type { EntryMode } from '../engine/types';
import type { FxRatesCache } from '../engine/fxRates';

export interface UiPreferences {
  keyClick: boolean;
  haptics: boolean;
  showStackPeek: boolean;
  liveFxRates: boolean;
}

interface QuickRefModalProps {
  open: boolean;
  prefs: UiPreferences;
  contrast: number;
  entryMode: EntryMode;
  fxCache: FxRatesCache | null;
  fxLoading: boolean;
  fxError: string | null;
  onUpdatePrefs: (next: UiPreferences) => void;
  onRefreshFx: () => void;
  onContrastChange: (val: number) => void;
  onResetMemory: () => void;
  onClose: () => void;
}

function formatUpdatedTime(ts: number): string {
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const QuickRefModal: React.FC<QuickRefModalProps> = ({
  open,
  prefs,
  contrast,
  entryMode,
  fxCache,
  fxLoading,
  fxError,
  onUpdatePrefs,
  onRefreshFx,
  onContrastChange,
  onResetMemory,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet settings-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <span>Settings & Quick Reference</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="settings-body">
          <div className="section-label">Tactile & Display</div>

          <label className="setting-row">
            <span className="setting-label">
              {prefs.keyClick ? <Volume2 size={16} /> : <VolumeX size={16} />}
              Tactile Key Click Sound
            </span>
            <input
              type="checkbox"
              checked={prefs.keyClick}
              onChange={(e) => onUpdatePrefs({ ...prefs, keyClick: e.target.checked })}
            />
          </label>

          <label className="setting-row">
            <span className="setting-label">
              <Vibrate size={16} />
              Haptic Vibration (Android)
            </span>
            <input
              type="checkbox"
              checked={prefs.haptics}
              onChange={(e) => onUpdatePrefs({ ...prefs, haptics: e.target.checked })}
            />
          </label>

          <label className="setting-row">
            <span className="setting-label">
              <Layers size={16} />
              Show Live Stack Strip ({entryMode === 'RPN' ? 'X/Y/Z/T' : 'History'})
            </span>
            <input
              type="checkbox"
              checked={prefs.showStackPeek}
              onChange={(e) => onUpdatePrefs({ ...prefs, showStackPeek: e.target.checked })}
            />
          </label>

          <div className="setting-row">
            <span className="setting-label">LCD Contrast ({contrast}/10)</span>
            <input
              type="range"
              min={1}
              max={10}
              value={contrast}
              onChange={(e) => onContrastChange(parseInt(e.target.value, 10))}
            />
          </div>

          <div className="section-label" style={{ marginTop: 10 }}>
            Currency Exchange (CURRX)
          </div>

          <label className="setting-row">
            <span className="setting-label">
              <Globe size={16} />
              Live Exchange Rates (Internet)
            </span>
            <input
              type="checkbox"
              checked={prefs.liveFxRates}
              onChange={(e) => onUpdatePrefs({ ...prefs, liveFxRates: e.target.checked })}
            />
          </label>

          {prefs.liveFxRates ? (
            <div className="fx-status-box">
              <div className="fx-status-row">
                <div className="fx-meta">
                  {fxLoading
                    ? 'Fetching latest exchange rates…'
                    : fxCache
                    ? `Updated ${formatUpdatedTime(fxCache.fetchedAt)} · ${fxCache.source}`
                    : 'Rates will fetch automatically when you open CURRX'}
                </div>
                <button
                  type="button"
                  className="btn-mini"
                  disabled={fxLoading}
                  onClick={onRefreshFx}
                >
                  <RefreshCw size={12} className={fxLoading ? 'spin' : ''} />
                  <span>{fxLoading ? 'Updating' : 'Refresh'}</span>
                </button>
              </div>
              {fxError && (
                <div className="fx-error">
                  {fxError}
                  {fxCache ? ' (Using last saved rates)' : ''}
                </div>
              )}
              <div className="fx-hint">
                Auto-fills <code>RATE</code> when picking ISO currencies. Typing a number +{' '}
                <code>RATE</code> always overrides manually; <code>CURR1</code>/<code>CURR2</code>{' '}
                stay manual.
              </div>
            </div>
          ) : (
            <div className="fx-hint" style={{ padding: '0 4px' }}>
              Offline classic mode: zero network requests. Enter exchange rates manually in{' '}
              <code>CURRX</code>.
            </div>
          )}

          <div className="section-label" style={{ marginTop: 14 }}>
            Fin17 Quick Tips
          </div>
          <ul className="tips-list">
            <li>
              <strong>Switch ALG / RPN:</strong> Press <code>■ MODES</code> (Shift + DSP), then{' '}
              <code>ALG</code> or <code>RPN</code>.
            </li>
            <li>
              <strong>Decimal Places:</strong> Press <code>DSP</code> → <code>FIX</code> → digits →{' '}
              <code>INPUT</code>, or <code>ALL</code>.
            </li>
            <li>
              <strong>TVM Shortcut:</strong> Enter years, then press <code>■ N</code> to multiply by{' '}
              <code>P/YR</code> automatically.
            </li>
            <li>
              <strong>Clear Menu Variables:</strong> Press <code>■ CLR DATA</code> (Shift + INPUT).
            </li>
            <li>
              <strong>Full Precision Peek:</strong> Press <code>■</code> then hold <code>SHOW</code>{' '}
              (<code>.</code> key).
            </li>
            <li>
              <strong>Desktop Keyboard:</strong> Numbers, <code>+ - * / ( ) % Enter</code>,{' '}
              <code>Esc</code>=EXIT, <code>F1–F6</code>=Soft menu keys.
            </li>
          </ul>

          <div className="about-box">
            <strong>Fin17 v1.3</strong> — Independent clean-room financial calculator (no ROM
            required). Supports ALG &amp; RPN, TVM, Amortization, Cash Flows, Bonds, Depreciation,
            Statistics, Time/Date, Live FX Rates, and a full Equation Solver. Not affiliated with
            or endorsed by HP Inc.
          </div>

          <div className="danger-zone">
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                onResetMemory();
                onClose();
              }}
            >
              <RotateCcw size={15} />
              <span>Erase Continuous Memory (Reset All)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

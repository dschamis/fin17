import React, { useState } from 'react';
import { X, Plus, Trash2, Play, BookOpen } from 'lucide-react';
import type { SolverEquation } from '../engine/types';

interface SolverHelperModalProps {
  open: boolean;
  equations: SolverEquation[];
  activeIndex: number;
  onClose: () => void;
  onSaveEquation: (text: string, editId?: string, openCalc?: boolean) => string | undefined;
  onSelectEquation: (id: string) => void;
  onDeleteEquation: (id: string) => void;
}

const MANUAL_PRESETS: { title: string; eq: string; desc: string }[] = [
  {
    title: 'Carpet Cost (Ch. 1)',
    eq: 'RUG:P/YD×L×W÷9=COST',
    desc: 'Price per sq yd, Length (ft), Width (ft) → Total Cost',
  },
  {
    title: 'Sales Forecast (Ch. 12)',
    eq: 'FORE:NEXT=OLD+(A%+B%+C%)÷100×OLD',
    desc: 'Adjust old forecast by three percentage factors',
  },
  {
    title: 'Return on Equity (Ch. 12)',
    eq: 'ROE=(ASSET×%ERN÷100-DEBT×%INT÷100-TAX)÷EQTY×100',
    desc: 'Operating return on common equity (%)',
  },
  {
    title: 'Odd First Period Loan (Ch. 14)',
    eq: 'ODD:PV×(I%÷100×FP(DAYS÷30)+1)=-IF(DAYS<30:(1+I%÷100)×PMT:PMT)×USPV(I%:N)-FV×SPPV(I%:N)',
    desc: 'Loan with 0–59 days until first payment',
  },
  {
    title: 'Canadian Mortgage (Ch. 14)',
    eq: 'CAN:PV=-PMT×USPV(((1+I%YR÷200)^(1÷6)-1)×100:N)-FV×SPPV(((1+I%YR÷200)^(1÷6)-1)×100:N)',
    desc: 'Semi-annual compounding with monthly payments',
  },
  {
    title: 'Lease w/ Advance Pmts (Ch. 14)',
    eq: 'ADV:PMT=(-PV-FV×SPPV(I%YR÷12:N))÷(USPV(I%YR÷12:N-#ADV)+#ADV)',
    desc: 'Monthly lease with #ADV payments at closing',
  },
  {
    title: 'Simple Interest w/ Dates (Ch. 14)',
    eq: 'DEBT=LOAN+LOAN×I%÷100×DDAYS(DATE1:DATE2:1)÷365',
    desc: 'Actual-calendar simple interest between two dates',
  },
  {
    title: 'Discounted Note Price (Ch. 14)',
    eq: 'NOTE:PRICE=RV-(DISC×RV×DDAYS(SETT:MAT:1)÷36000)',
    desc: 'U.S. T-Bill / discounted note price per $100',
  },
  {
    title: 'Unit Conversions (Ch. 12)',
    eq: 'IF(S(KG) OR S(LB):KG×2.21-LB:M×3.28-FT)',
    desc: 'Combined KG↔LB and M↔FT menu using S()',
  },
  {
    title: 'Break-Even Profit (Ch. 12)',
    eq: 'PROFIT=PRICE×QTY-VARCOST×QTY-FIXCOST',
    desc: 'Price, Quantity, Variable & Fixed Costs',
  },
];

const QUICK_TOKENS = ['×', '÷', '^', '=', ':', '(', ')', 'IF(', 'Σ(', 'USPV(', 'SPPV(', 'DDAYS(', 'SQRT(', 'S('];

export const SolverHelperModal: React.FC<SolverHelperModalProps> = ({
  open,
  equations,
  activeIndex,
  onClose,
  onSaveEquation,
  onSelectEquation,
  onDeleteEquation,
}) => {
  const [draft, setDraft] = useState('');
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [showPresets, setShowPresets] = useState(false);

  if (!open) return null;

  const handleSave = (openCalc: boolean) => {
    const err = onSaveEquation(draft, editingId, openCalc);
    if (err) {
      setError(err);
    } else {
      setError(null);
      setDraft('');
      setEditingId(undefined);
      if (openCalc) onClose();
    }
  };

  const handleInsertToken = (tok: string) => {
    setDraft((prev) => prev + tok);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet solver-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="fx-icon">ƒ(x)</span>
            <span>Equation Solver Studio</span>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="solver-body">
          <p className="helper-note">
            Type equations with your keyboard using classic SOLVE syntax. Use <code>:</code> to
            separate function args or add an optional <code>NAME:</code> prefix.
          </p>

          <textarea
            className="solver-textarea"
            rows={3}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            placeholder="e.g. RUG:P/YD×L×W÷9=COST"
            spellCheck={false}
          />

          <div className="token-strip">
            {QUICK_TOKENS.map((t) => (
              <button
                key={t}
                type="button"
                className="token-pill"
                onClick={() => handleInsertToken(t)}
              >
                {t}
              </button>
            ))}
          </div>

          {error && <div className="error-banner">{error}</div>}

          <div className="solver-actions">
            <button
              type="button"
              className="btn-primary"
              onClick={() => handleSave(true)}
              disabled={!draft.trim()}
            >
              <Play size={14} />
              <span>{editingId ? 'Update & CALC' : 'Add & CALC'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowPresets((v) => !v)}
            >
              <BookOpen size={14} />
              <span>{showPresets ? 'Hide Formula Presets' : 'Formula Presets'}</span>
            </button>
            {editingId && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setEditingId(undefined);
                  setDraft('');
                  setError(null);
                }}
              >
                Cancel Edit
              </button>
            )}
          </div>

          {showPresets && (
            <div className="preset-list">
              <div className="section-label">Built-in Formula Presets</div>
              {MANUAL_PRESETS.map((p) => (
                <div key={p.title} className="preset-card">
                  <div className="preset-info">
                    <div className="preset-title">{p.title}</div>
                    <div className="preset-eq">{p.eq}</div>
                    <div className="preset-desc">{p.desc}</div>
                  </div>
                  <button
                    type="button"
                    className="btn-mini"
                    onClick={() => {
                      const err = onSaveEquation(p.eq, undefined, true);
                      if (!err) onClose();
                      else setError(err);
                    }}
                  >
                    <Plus size={14} /> Load
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="saved-eq-section">
            <div className="section-label">Stored Equations ({equations.length})</div>
            {equations.length === 0 ? (
              <div className="empty-sub">No equations stored yet. Add one above or load a preset!</div>
            ) : (
              equations.map((eq, idx) => (
                <div
                  key={eq.id}
                  className={`saved-eq-row ${idx === activeIndex ? 'saved-eq-active' : ''}`}
                >
                  <button
                    type="button"
                    className="saved-eq-text"
                    onClick={() => {
                      onSelectEquation(eq.id);
                      onClose();
                    }}
                  >
                    {eq.text}
                  </button>
                  <div className="saved-eq-btns">
                    <button
                      type="button"
                      className="btn-mini"
                      onClick={() => {
                        setEditingId(eq.id);
                        setDraft(eq.text);
                        setError(null);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-mini btn-mini-danger"
                      onClick={() => onDeleteEquation(eq.id)}
                      aria-label="Delete equation"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

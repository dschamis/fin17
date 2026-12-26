import React from 'react';
import type { LcdView, PhysicalKey } from '../engine/types';

interface LcdDisplayProps {
  view: LcdView;
  isOn: boolean;
  contrast: number;
  onSoftKeyTap: (key: PhysicalKey) => void;
}

export const LcdDisplay: React.FC<LcdDisplayProps> = ({
  view,
  isOn,
  contrast,
  onSoftKeyTap,
}) => {
  const inkOpacity = isOn ? Math.min(1, 0.55 + contrast * 0.05) : 0;
  const line1Len = (view.line1 || '').length + (view.showCursor ? 1 : 0);
  const line1SizeClass =
    line1Len <= 13 ? 'lcd-size-xl' : line1Len <= 17 ? 'lcd-size-lg' : 'lcd-size-md';

  return (
    <div className="lcd-bezel">
      <div className="lcd-header-bar">
        <div className="lcd-brand">
          <span className="fin17-badge">17</span>
          <div className="hp-model-text">
            <span className="hp-model-name">Fin17</span>
            <span className="hp-model-sub">financial calculator</span>
          </div>
        </div>
        <div className="ir-window" title="Virtual Thermal Printer Port" />
      </div>

      <div className={`lcd-screen ${isOn ? 'lcd-on' : 'lcd-off'}`}>
        {/* Annunciator Row */}
        <div className="lcd-annunciators" style={{ opacity: inkOpacity }}>
          <span className={`ann ${view.annunciators.shift ? 'ann-active' : ''}`} title="Shift active">
            ↱
          </span>
          <span className={`ann ${view.annunciators.printer ? 'ann-active' : ''}`} title="Printer active">
            ⎙
          </span>
          <span className={`ann ${view.annunciators.alarm ? 'ann-active' : ''}`} title="Alarm">
            ((•))
          </span>
          <span className={`ann ann-rpn ${view.annunciators.rpn ? 'ann-active' : ''}`} title="RPN Mode">
            RPN
          </span>
          <span className={`ann ${view.annunciators.battery ? 'ann-active' : ''}`} title="Battery">
            ▭
          </span>
        </div>

        {/* Main Calculator / Message Line 1 */}
        <div className={`lcd-line1 ${line1SizeClass}`} style={{ opacity: inkOpacity }}>
          <span className="lcd-text">{view.line1 || '\u00A0'}</span>
          {view.showCursor && <span className="lcd-cursor">█</span>}
        </div>

        {/* Line 2: Either message line 2 OR 6 inverted soft-key tabs */}
        <div className="lcd-line2" style={{ opacity: inkOpacity }}>
          {view.line2 !== null ? (
            <div className="lcd-line2-text">{view.line2}</div>
          ) : (
            <div className="lcd-softkeys">
              {[0, 1, 2, 3, 4, 5].map((i) => {
                const sk = view.softKeys[i];
                const hasLabel = Boolean(sk && sk.label);
                return (
                  <button
                    key={i}
                    type="button"
                    disabled={!hasLabel}
                    className={`lcd-tab ${hasLabel ? 'lcd-tab-filled' : 'lcd-tab-empty'}`}
                    onClick={() => hasLabel && onSoftKeyTap(`M${i}` as PhysicalKey)}
                    aria-label={hasLabel ? `Menu ${sk.label}` : undefined}
                  >
                    {sk?.label ?? ''}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

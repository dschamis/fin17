import React, { useState } from 'react';
import { Copy, Check, Trash2, X, Printer } from 'lucide-react';
import type { PrinterLine } from '../engine/types';

interface PrinterDrawerProps {
  open: boolean;
  lines: PrinterLine[];
  traceOn: boolean;
  onClose: () => void;
  onClear: () => void;
}

export const PrinterDrawer: React.FC<PrinterDrawerProps> = ({
  open,
  lines,
  traceOn,
  onClose,
  onClear,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    const text = lines.map((l) => l.text).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet printer-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <div className="modal-title-group">
            <Printer size={18} />
            <span>Virtual Paper Tape</span>
            {traceOn && <span className="pill-badge">TRACE ON</span>}
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="printer-paper">
          {lines.length === 0 ? (
            <div className="printer-empty">
              No printed output yet.
              <br />
              Press <strong>PRT</strong> to print the display,{' '}
              <strong>■ PRINTER</strong> for LIST/STK/REGS/TRACE, or{' '}
              <strong>FIN → TVM → OTHER → AMRT → TABLE → GO</strong> for an amortization schedule.
            </div>
          ) : (
            <pre className="printer-pre">{lines.map((l) => l.text).join('\n')}</pre>
          )}
        </div>

        <div className="modal-footer">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleCopy}
            disabled={lines.length === 0}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? 'Copied' : 'Copy Tape'}</span>
          </button>
          <button
            type="button"
            className="btn-danger"
            onClick={onClear}
            disabled={lines.length === 0}
          >
            <Trash2 size={15} />
            <span>Clear Tape</span>
          </button>
        </div>
      </div>
    </div>
  );
};

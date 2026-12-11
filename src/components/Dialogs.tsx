import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Undo2, X } from 'lucide-react';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastItem {
  id: string;
  message: string;
  kind?: 'ok' | 'err' | 'info';
  action?: ToastAction;
  durationMs?: number;
}

export const ToastContainer: React.FC<{ toasts: ToastItem[]; onDismiss: (id: string) => void }> = ({
  toasts,
  onDismiss
}) => {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || toasts.length === 0) return;
    const timers = toasts.map(t =>
      window.setTimeout(() => {
        onDismiss(t.id);
      }, t.durationMs ?? (t.action ? 5500 : 4200))
    );
    return () => {
      timers.forEach(id => window.clearTimeout(id));
    };
  }, [toasts, paused, onDismiss]);

  if (!toasts.length) return null;

  const visible = toasts.slice(-3);

  return (
    <div
      className="no-print toast-stack"
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {visible.map((t, idx) => {
        const depth = visible.length - 1 - idx;
        return (
          <div
            key={t.id}
            data-depth={depth}
            className="toast-card px-4 py-3 rounded-xl shadow-lg border flex items-center gap-2.5 text-xs font-medium"
            style={{
              backgroundColor:
                t.kind === 'err' ? 'var(--danger)' : t.kind === 'ok' ? 'var(--brand-2)' : 'var(--paper-1)',
              color: t.kind === 'err' || t.kind === 'ok' ? '#F3F8F1' : 'var(--ink-0)',
              borderColor: t.kind === 'err' ? 'var(--danger)' : 'var(--gold)'
            }}
          >
            {t.kind === 'err' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#D4A017]" />
            )}
            <span className="flex-1 leading-snug">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action?.onClick();
                  onDismiss(t.id);
                }}
                className="px-2 py-1 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 border cursor-pointer shrink-0 transition-opacity hover:opacity-90"
                style={{
                  backgroundColor:
                    t.kind === 'err' || t.kind === 'ok' ? 'rgba(255,255,255,0.16)' : 'var(--brand-soft)',
                  borderColor:
                    t.kind === 'err' || t.kind === 'ok' ? 'rgba(243,248,241,0.35)' : 'var(--brand)',
                  color: t.kind === 'err' || t.kind === 'ok' ? '#F3F8F1' : 'var(--brand-text)'
                }}
              >
                <Undo2 className="w-3 h-3" />
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              aria-label="Fechar aviso"
              className="opacity-75 hover:opacity-100 cursor-pointer p-0.5 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  inputPlaceholder?: string;
  requireInput?: boolean;
  onConfirm: (inputValue?: string) => void;
  onCancel: () => void;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  danger = false,
  inputPlaceholder,
  requireInput = false,
  onConfirm,
  onCancel
}) => {
  const [val, setVal] = useState('');

  useEffect(() => {
    if (open) setVal('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onCancel]);

  if (!open) return null;

  const canConfirm = !requireInput || Boolean(val.trim());

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 modal-backdrop-enter"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dlg-title"
      onClick={e => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border p-5 shadow-xl space-y-4 modal-panel-enter"
        style={{
          backgroundColor: 'var(--paper-1)',
          borderColor: 'var(--line-1)'
        }}
      >
        <div className="flex items-start justify-between gap-2">
          <h3 id="confirm-dlg-title" className="text-base font-semibold m-0">
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar janela"
            className="btn btn-sm p-1 border-transparent bg-transparent"
            style={{ color: 'var(--ink-2)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs m-0" style={{ color: 'var(--ink-2)' }}>
          {message}
        </p>
        {inputPlaceholder && (
          <input
            type="text"
            value={val}
            onChange={e => setVal(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter' && canConfirm) {
                e.preventDefault();
                onConfirm(val.trim());
              }
            }}
            placeholder={inputPlaceholder}
            className="ssn-input w-full px-3 py-2 text-xs"
            autoFocus
          />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onCancel} className="btn">
            Cancelar
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => onConfirm(inputPlaceholder ? val.trim() : undefined)}
            className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};


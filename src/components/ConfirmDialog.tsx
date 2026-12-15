import { useEffect } from 'react';
import { AlertTriangle } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Sim, excluir',
  cancelLabel = 'Não, manter',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  const isDanger = tone === 'danger';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-desc"
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
      style={{
        backgroundColor: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(3px)',
      }}
      onClick={onCancel}
    >
      <div
        className="app-surface-lift w-full max-w-md rounded-3xl p-6"
        style={{
          boxShadow: '0 20px 50px rgba(15, 23, 42, 0.28)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3.5">
          <div
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
            style={{
              backgroundColor: isDanger ? 'var(--danger-soft)' : 'var(--warning-soft)',
              border: `1px solid ${isDanger ? 'var(--danger-border)' : 'var(--warning-border)'}`,
              color: isDanger ? 'var(--danger)' : 'var(--warning)',
            }}
          >
            <AlertTriangle size={24} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="confirm-dialog-title"
              className="text-lg font-extrabold leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              {title}
            </h2>
            <p
              id="confirm-dialog-desc"
              className="mt-1.5 text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onCancel}
            className="app-btn-secondary flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-base font-bold whitespace-nowrap"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-base font-bold transition-opacity hover:opacity-90 whitespace-nowrap"
            style={{
              backgroundColor: isDanger ? 'var(--danger)' : 'var(--warning)',
              color: '#ffffff',
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

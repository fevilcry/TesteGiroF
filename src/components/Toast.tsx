import { CheckCircle2, AlertTriangle, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  text: string;
  tone?: 'success' | 'error' | 'info';
}

interface ToastProps {
  toast: ToastMessage | null;
}

export function Toast({ toast }: ToastProps) {
  if (!toast) return null;

  const tone = toast.tone || 'success';
  const Icon =
    tone === 'error' ? AlertTriangle : tone === 'info' ? Info : CheckCircle2;

  const bg =
    tone === 'success'
      ? 'var(--success)'
      : tone === 'error'
        ? 'var(--danger)'
        : 'var(--bg-surface)';
  const fg =
    tone === 'success'
      ? 'var(--success-fg)'
      : tone === 'error'
        ? '#ffffff'
        : 'var(--text-primary)';
  const border =
    tone === 'success'
      ? 'var(--success)'
      : tone === 'error'
        ? 'var(--danger)'
        : 'var(--info-border)';

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed bottom-20 left-0 right-0 z-50 flex justify-center px-4"
    >
      <div
        className="flex max-w-md items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-bold shadow-lg"
        style={{
          backgroundColor: bg,
          border: `1px solid ${border}`,
          color: fg,
        }}
      >
        <Icon
          size={20}
          style={{ color: tone === 'info' ? 'var(--info)' : fg }}
          className="shrink-0"
          aria-hidden="true"
        />
        <span>{toast.text}</span>
      </div>
    </div>
  );
}

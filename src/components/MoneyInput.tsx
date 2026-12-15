import { useRef } from 'react';
import { AlertTriangle, Minus, Plus, X } from 'lucide-react';
import { parseCurrencyInput } from '../utils/format';

export type MoneyInputTone = 'positive' | 'expense' | 'bill';

interface MoneyInputProps {
  id: string;
  label: string;
  hint?: string;
  value: string;
  onChange: (nextRaw: string, nextNumber: number) => void;
  onBlur?: () => void;
  placeholder?: string;
  required?: boolean;
  error?: string | null;
  tone?: MoneyInputTone;
  quickIncrements: number[];
  stepDecrement?: number;
  allowZeroOnClear?: boolean;
}

export function formatMoneyForInput(value: number, allowZero = false): string {
  const safe = Number.isFinite(value) ? Math.max(0, Math.round(value * 100) / 100) : 0;
  if (safe === 0) return allowZero ? '0' : '';
  if (Number.isInteger(safe)) return String(safe);
  return safe.toFixed(2).replace('.', ',');
}

const TONE_STYLES: Record<
  MoneyInputTone,
  { bg: string; border: string; color: string }
> = {
  positive: {
    bg: 'var(--accent-soft)',
    border: 'var(--accent-border)',
    color: 'var(--accent)',
  },
  expense: {
    bg: 'var(--warning-soft)',
    border: 'var(--warning-border)',
    color: 'var(--warning)',
  },
  bill: {
    bg: 'var(--info-soft)',
    border: 'var(--info-border)',
    color: 'var(--info)',
  },
};

export function MoneyInput({
  id,
  label,
  hint,
  value,
  onChange,
  onBlur,
  placeholder = '0,00',
  required = false,
  error = null,
  tone = 'positive',
  quickIncrements,
  stepDecrement = 10,
  allowZeroOnClear = false,
}: MoneyInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const numericValue = Math.max(0, parseCurrencyInput(value));
  const hasContent = value.trim().length > 0;
  const palette = TONE_STYLES[tone];
  const fineStep = stepDecrement > 0 ? stepDecrement : 10;

  const handleRawChange = (raw: string) => {
    const sanitized = raw.replace(/[^\d.,\s]/g, '');
    const parsed = Math.max(0, parseCurrencyInput(sanitized));
    onChange(sanitized, parsed);
  };

  const applyDelta = (delta: number) => {
    const next = Math.max(0, Math.round((numericValue + delta) * 100) / 100);
    onChange(formatMoneyForInput(next, allowZeroOnClear), next);
  };

  const handleClear = () => {
    onChange('', 0);
    inputRef.current?.focus();
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="text-sm font-bold leading-snug"
          style={{ color: 'var(--text-primary)' }}
        >
          {label}
          {required && (
            <span className="ml-1" style={{ color: 'var(--danger)' }} aria-hidden="true">
              *
            </span>
          )}
        </label>
        <button
          type="button"
          onClick={handleClear}
          disabled={!hasContent}
          aria-label={`Limpar valor de ${label}`}
          title="Limpar valor"
          className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-xs font-extrabold transition-all active:scale-[0.97] whitespace-nowrap disabled:opacity-50"
          style={
            hasContent
              ? {
                  backgroundColor: 'var(--danger-soft)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger)',
                }
              : {
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-muted)',
                }
          }
        >
          <X size={13} strokeWidth={2.6} aria-hidden="true" />
          <span>Limpar</span>
        </button>
      </div>

      {hint && (
        <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
          {hint}
        </p>
      )}

      {/* Large high-contrast R$ numeric input flanked by thumb-friendly - and + buttons */}
      <div className="mt-2 flex items-stretch gap-2">
        <button
          type="button"
          onClick={() => applyDelta(-fineStep)}
          disabled={numericValue <= 0}
          aria-label={`Diminuir ${fineStep} reais em ${label}`}
          title={`Diminuir R$ ${fineStep}`}
          className="flex min-h-[56px] min-w-[52px] shrink-0 items-center justify-center rounded-2xl transition-opacity active:scale-[0.97] disabled:opacity-40"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          <Minus size={20} strokeWidth={2.5} aria-hidden="true" />
        </button>

        <div className="relative flex-1 min-w-0">
          <span
            aria-hidden="true"
            className="font-money pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-base font-extrabold"
            style={{ color: palette.color }}
          >
            R$
          </span>
          <input
            ref={inputRef}
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            required={required}
            aria-required={required || undefined}
            aria-invalid={Boolean(error)}
            placeholder={placeholder}
            value={value}
            onChange={(e) => handleRawChange(e.target.value)}
            onBlur={onBlur}
            style={error ? { borderColor: 'var(--danger)' } : undefined}
            className="app-input font-money min-h-[56px] w-full rounded-2xl pl-11 pr-3 text-lg sm:text-xl font-extrabold"
          />
        </div>

        <button
          type="button"
          onClick={() => applyDelta(fineStep)}
          aria-label={`Somar ${fineStep} reais em ${label}`}
          title={`Somar R$ ${fineStep}`}
          className="flex min-h-[56px] min-w-[52px] shrink-0 items-center justify-center rounded-2xl transition-opacity active:scale-[0.97]"
          style={{
            backgroundColor: palette.bg,
            border: `1px solid ${palette.border}`,
            color: palette.color,
          }}
        >
          <Plus size={20} strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>

      {/* Quick shortcut value buttons */}
      <div
        className={`mt-2.5 grid gap-2 ${
          quickIncrements.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
        }`}
      >
        {quickIncrements.map((inc) => (
          <button
            key={inc}
            type="button"
            onClick={() => applyDelta(inc)}
            aria-label={`Somar ${inc} reais em ${label}`}
            className="font-money flex min-h-[48px] items-center justify-center gap-0.5 rounded-xl px-1.5 text-sm font-extrabold transition-opacity hover:opacity-85 active:scale-[0.98] whitespace-nowrap"
            style={{
              backgroundColor: palette.bg,
              border: `1px solid ${palette.border}`,
              color: palette.color,
            }}
          >
            <Plus size={14} aria-hidden="true" className="shrink-0" />
            <span>{inc}</span>
          </button>
        ))}
      </div>
      {error && (
        <p
          role="alert"
          className="mt-2 flex items-start gap-1.5 text-xs font-bold sm:text-sm"
          style={{ color: 'var(--danger)' }}
        >
          <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

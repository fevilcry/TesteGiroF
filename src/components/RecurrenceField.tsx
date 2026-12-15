import { Repeat } from 'lucide-react';
import type { RecurrenceFrequency, RecurrenceRule } from '../types/app';
import { RECURRENCE_OPTIONS } from '../utils/recurrence';

type EndMode = 'always' | 'count' | 'date';

interface RecurrenceFieldProps {
  idPrefix: string;
  label?: string;
  hint?: string;
  value?: RecurrenceRule;
  onChange: (next?: RecurrenceRule) => void;
}

const QUICK_COUNTS = [3, 6, 12];

export function RecurrenceField({
  idPrefix,
  label = 'Repetir automaticamente?',
  hint = 'Use para ganhos fixos, aluguel de veículo, internet ou gastos que se repetem.',
  value,
  onChange,
}: RecurrenceFieldProps) {
  const frequency: RecurrenceFrequency =
    value && value.active ? value.frequency : 'none';

  const endMode: EndMode = value?.endDate
    ? 'date'
    : typeof value?.occurrences === 'number' && value.occurrences > 0
      ? 'count'
      : 'always';

  const handleSelectFrequency = (nextFreq: RecurrenceFrequency) => {
    if (nextFreq === 'none') {
      onChange(undefined);
      return;
    }
    onChange({
      frequency: nextFreq,
      active: true,
      occurrences: value?.occurrences,
      endDate: value?.endDate,
      seriesId: value?.seriesId,
    });
  };

  const handleSelectEndMode = (nextMode: EndMode) => {
    if (frequency === 'none') return;
    if (nextMode === 'always') {
      onChange({
        frequency,
        active: true,
        seriesId: value?.seriesId,
      });
    } else if (nextMode === 'count') {
      onChange({
        frequency,
        active: true,
        occurrences: value?.occurrences && value.occurrences > 0 ? value.occurrences : 6,
        seriesId: value?.seriesId,
      });
    } else {
      onChange({
        frequency,
        active: true,
        endDate: value?.endDate || '',
        seriesId: value?.seriesId,
      });
    }
  };

  const handleCountChange = (nextCount: number) => {
    if (frequency === 'none') return;
    const clamped = Math.max(1, Math.min(120, Math.round(nextCount)));
    onChange({
      frequency,
      active: true,
      occurrences: clamped,
      seriesId: value?.seriesId,
    });
  };

  const handleEndDateChange = (nextDate: string) => {
    if (frequency === 'none') return;
    onChange({
      frequency,
      active: true,
      endDate: nextDate || undefined,
      seriesId: value?.seriesId,
    });
  };

  return (
    <div
      className="rounded-2xl p-4"
      style={{
        backgroundColor: 'var(--bg-surface-elevated)',
        border: '1px solid var(--border-subtle)',
      }}
    >
      <div className="flex items-center gap-2">
        <Repeat
          size={17}
          style={{ color: frequency !== 'none' ? 'var(--info)' : 'var(--text-muted)' }}
          aria-hidden="true"
        />
        <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
          {label}
        </span>
      </div>
      <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
        {hint}
      </p>

      {/* Frequency selector: 4 clean big buttons */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {RECURRENCE_OPTIONS.map((opt) => {
          const active = frequency === opt.value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => handleSelectFrequency(opt.value)}
              className="flex min-h-[46px] items-center justify-center rounded-xl px-2.5 text-xs font-bold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: active
                  ? opt.value === 'none'
                    ? 'var(--bg-surface)'
                    : 'var(--info)'
                  : 'var(--bg-surface)',
                color: active
                  ? opt.value === 'none'
                    ? 'var(--text-primary)'
                    : '#ffffff'
                  : 'var(--text-secondary)',
                border: active
                  ? opt.value === 'none'
                    ? '2px solid var(--border-strong)'
                    : '2px solid var(--info)'
                  : '1px solid var(--border-subtle)',
              }}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Optional end condition when recurring */}
      {frequency !== 'none' && (
        <div
          className="mt-3.5 space-y-3 pt-3.5"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <div>
            <span
              className="block text-xs font-bold"
              style={{ color: 'var(--text-secondary)' }}
            >
              Até quando repetir?
            </span>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'always', label: 'Sempre' },
                  { id: 'count', label: 'Por vezes' },
                  { id: 'date', label: 'Até data' },
                ] as { id: EndMode; label: string }[]
              ).map((mode) => {
                const active = endMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleSelectEndMode(mode.id)}
                    className="flex min-h-[44px] items-center justify-center rounded-xl px-2 text-xs font-bold transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--info-soft)' : 'var(--bg-surface)',
                      color: active ? 'var(--info)' : 'var(--text-secondary)',
                      border: `1px solid ${active ? 'var(--info)' : 'var(--border-subtle)'}`,
                    }}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          {endMode === 'count' && (
            <div className="flex flex-wrap items-center gap-2">
              {QUICK_COUNTS.map((cnt) => {
                const active = value?.occurrences === cnt;
                return (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => handleCountChange(cnt)}
                    className="font-money flex min-h-[44px] min-w-[54px] items-center justify-center rounded-xl px-3 text-sm font-bold whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--info)' : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--text-primary)',
                      border: `1px solid ${active ? 'var(--info)' : 'var(--border-strong)'}`,
                    }}
                  >
                    {cnt}x
                  </button>
                );
              })}
              <div className="flex items-center gap-2">
                <label
                  htmlFor={`${idPrefix}-count`}
                  className="text-xs font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Outro:
                </label>
                <input
                  id={`${idPrefix}-count`}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={120}
                  value={value?.occurrences ?? 6}
                  onChange={(e) => handleCountChange(Number(e.target.value) || 1)}
                  className="app-input font-money min-h-[44px] w-20 rounded-xl px-3 text-center text-sm font-bold"
                />
              </div>
            </div>
          )}

          {endMode === 'date' && (
            <div>
              <label
                htmlFor={`${idPrefix}-end-date`}
                className="block text-xs font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Data final da repetição
              </label>
              <input
                id={`${idPrefix}-end-date`}
                type="date"
                value={value?.endDate ?? ''}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className="app-input mt-1.5 min-h-[48px] w-full rounded-xl px-3.5 text-sm font-semibold"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

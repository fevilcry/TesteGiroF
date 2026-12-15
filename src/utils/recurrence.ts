import type { RecurrenceFrequency, RecurrenceRule } from '../types/app';
import { addDays, formatDateBR, parseISODate, toISODate } from './format';

export const RECURRENCE_OPTIONS: {
  value: RecurrenceFrequency;
  label: string;
  shortLabel: string;
}[] = [
  { value: 'none', label: 'Não repete', shortLabel: 'Único' },
  { value: 'weekly', label: 'Semanal', shortLabel: 'Semanal' },
  { value: 'biweekly', label: 'Quinzenal', shortLabel: 'Quinzenal' },
  { value: 'monthly', label: 'Mensal', shortLabel: 'Mensal' },
];

export const RECURRENCE_LABELS: Record<RecurrenceFrequency, string> = {
  none: 'Não repete',
  weekly: 'Semanal',
  biweekly: 'Quinzenal',
  monthly: 'Mensal',
};

/**
 * Adds 1 calendar month while clamping end-of-month safely (e.g. Jan 31 -> Feb 28/29).
 */
export function addOneMonthSafe(iso: string): string {
  const date = parseISODate(iso);
  const year = date.getFullYear();
  const month = date.getMonth();
  const day = date.getDate();

  const targetMonthIndex = month + 1;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = targetMonthIndex % 12;
  const lastDayOfTargetMonth = new Date(targetYear, normalizedMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, lastDayOfTargetMonth);

  return toISODate(new Date(targetYear, normalizedMonth, clampedDay));
}

export function getNextRecurrenceDate(
  isoDate: string,
  frequency: RecurrenceFrequency
): string {
  if (frequency === 'weekly') return addDays(isoDate, 7);
  if (frequency === 'biweekly') return addDays(isoDate, 14);
  if (frequency === 'monthly') return addOneMonthSafe(isoDate);
  return isoDate;
}

export function getNextRecurrenceStep(
  isoDate: string,
  rule?: RecurrenceRule
): {
  canRepeat: boolean;
  nextDate: string;
  nextRule?: RecurrenceRule;
} {
  if (!rule || !rule.active || rule.frequency === 'none') {
    return { canRepeat: false, nextDate: isoDate };
  }

  const nextDate = getNextRecurrenceDate(isoDate, rule.frequency);

  if (typeof rule.occurrences === 'number' && rule.occurrences <= 1) {
    return { canRepeat: false, nextDate };
  }

  if (rule.endDate && nextDate > rule.endDate) {
    return { canRepeat: false, nextDate };
  }

  const nextRemaining =
    typeof rule.occurrences === 'number' ? Math.max(1, rule.occurrences - 1) : undefined;

  return {
    canRepeat: true,
    nextDate,
    nextRule: {
      ...rule,
      active: true,
      occurrences: nextRemaining,
    },
  };
}

export function isRecurringActive(rule?: RecurrenceRule): boolean {
  return Boolean(rule && rule.frequency !== 'none' && rule.active);
}

export function isRecurringEnded(rule?: RecurrenceRule): boolean {
  return Boolean(rule && rule.frequency !== 'none' && !rule.active);
}

export function formatRecurrenceSummary(rule?: RecurrenceRule): string {
  if (!rule || rule.frequency === 'none') return '';
  if (!rule.active) {
    return `Recorrência ${RECURRENCE_LABELS[rule.frequency].toLowerCase()} encerrada`;
  }
  const parts: string[] = [`Repete: ${RECURRENCE_LABELS[rule.frequency]}`];
  if (typeof rule.occurrences === 'number' && rule.occurrences > 0) {
    parts.push(`${rule.occurrences}x`);
  }
  if (rule.endDate) {
    parts.push(`até ${formatDateBR(rule.endDate)}`);
  }
  return parts.join(' · ');
}

export function sanitizeRecurrenceRule(raw: unknown): RecurrenceRule | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const obj = raw as Record<string, unknown>;
  const validFreq = new Set<RecurrenceFrequency>(['none', 'weekly', 'biweekly', 'monthly']);
  const frequency = validFreq.has(obj.frequency as RecurrenceFrequency)
    ? (obj.frequency as RecurrenceFrequency)
    : 'none';
  if (frequency === 'none') return undefined;

  const occurrences =
    typeof obj.occurrences === 'number' && Number.isFinite(obj.occurrences) && obj.occurrences >= 1
      ? Math.min(120, Math.round(obj.occurrences))
      : undefined;

  const endDate =
    typeof obj.endDate === 'string' && obj.endDate.length >= 10
      ? obj.endDate.slice(0, 10)
      : undefined;

  return {
    frequency,
    active: obj.active !== false,
    occurrences,
    endDate,
    seriesId: typeof obj.seriesId === 'string' ? obj.seriesId : undefined,
  };
}

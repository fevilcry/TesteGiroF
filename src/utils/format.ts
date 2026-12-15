import type { ExpenseCategory, Weekday } from '../types/app';

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const brlCompactFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export function formatBRL(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return brlFormatter.format(safe);
}

export function formatBRLCompact(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return brlCompactFormatter.format(safe);
}

export function parseCurrencyInput(raw: string): number {
  const cleaned = raw.trim().replace(/[R$\s]/g, '');
  if (!cleaned) return 0;
  // Support both "1234,56" and "1234.56" as well as "1.234,56"
  if (cleaned.includes(',') && cleaned.includes('.')) {
    const normalized = cleaned.replace(/\./g, '').replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  if (cleaned.includes(',')) {
    const normalized = cleaned.replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function getTodayISO(): string {
  const now = new Date();
  return toISODate(now);
}

export function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return 'Bom dia';
  if (hour >= 12 && hour < 18) return 'Boa tarde';
  return 'Boa noite';
}

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

export function diffDays(fromIso: string, toIso: string): number {
  const a = parseISODate(fromIso);
  const b = parseISODate(toIso);
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
  return Math.round((utcB - utcA) / 86400000);
}

export function formatDateBR(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

export function formatShortDateBR(iso: string): string {
  if (!iso) return '—';
  const [, m, d] = iso.split('-');
  if (!m || !d) return iso;
  return `${d}/${m}`;
}

export function formatMonthYearBR(iso: string): string {
  const d = parseISODate(iso);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(d);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function isSameMonth(isoA: string, isoB: string): boolean {
  return isoA.slice(0, 7) === isoB.slice(0, 7);
}

export function getEndOfMonthISO(iso: string): string {
  const d = parseISODate(iso);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  return toISODate(end);
}

export function shiftMonth(iso: string, deltaMonths: number): string {
  const d = parseISODate(iso);
  const shifted = new Date(d.getFullYear(), d.getMonth() + deltaMonths, 1);
  return toISODate(shifted);
}

export function getWeekRangeMondayToSunday(iso: string): { start: string; end: string } {
  const d = parseISODate(iso);
  const day = d.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() + diffToMonday);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  return {
    start: toISODate(monday),
    end: toISODate(sunday),
  };
}

export function countWorkingDays(
  fromIso: string, toIso: string, weeklyDaysOff: Weekday[], daysOffDates: string[]
): number {
  if (toIso < fromIso) return 0;
  let count = 0;
  const totalSpan = diffDays(fromIso, toIso);
  const start = parseISODate(fromIso);
  const weekly = new Set<number>(weeklyDaysOff);
  const dates = new Set(daysOffDates);
  for (let i = 0; i <= totalSpan; i++) {
    const current = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    if (!weekly.has(current.getDay()) && !dates.has(toISODate(current))) {
      count += 1;
    }
  }
  return count;
}

export function calculateShiftHours(start: string, end: string): number {
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(sm) || !Number.isFinite(eh) || !Number.isFinite(em)) {
    return 8;
  }
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (startMins === endMins) return 8;
  const diff = endMins > startMins ? endMins - startMins : 1440 - startMins + endMins;
  return Math.max(0.5, Number((diff / 60).toFixed(2)));
}

export function formatHoursBR(hours: number): string {
  const whole = Math.floor(hours);
  const mins = Math.round((hours - whole) * 60);
  if (mins === 0) return `${whole}h`;
  return `${whole}h${String(mins).padStart(2, '0')}`;
}

export const DAY_OFF_OPTIONS: { value: Weekday; label: string }[] = [
  { value: 0, label: 'Domingo' },
  { value: 1, label: 'Segunda-feira' },
  { value: 2, label: 'Terça-feira' },
  { value: 3, label: 'Quarta-feira' },
  { value: 4, label: 'Quinta-feira' },
  { value: 5, label: 'Sexta-feira' },
  { value: 6, label: 'Sábado' },
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Estoque e insumos',
  'Ferramentas e serviços',
  'Taxas e comissões',
  'Gasto de trabalho',
  'Combustível',
  'Alimentação',
  'Manutenção Moto/Carro',
  'Assinaturas',
  'Lazer',
  'Pessoal',
  'Outros',
];

export function generateId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

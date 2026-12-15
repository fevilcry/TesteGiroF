import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  Flame,
  Info,
  ListChecks,
  Pencil,
  PieChart,
  Plus,
  Receipt,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Upload,
  Wallet,
} from 'lucide-react';
import type {
  AdviceItem,
  AppData,
  ExtraExpense,
  FinancialSummary,
  LaunchSubTab,
  OverviewSubTab,
  RodizioStatus,
  ScheduleItem,
  SettingsSubTab,
  TabId,
  UserSubTab,
} from '../types/app';
import {
  addDays,
  diffDays,
  formatBRL,
  getTimeGreeting,
  formatDateBR,
  formatHoursBR,
  formatMonthYearBR,
  formatShortDateBR,
  getWeekRangeMondayToSunday,
  isSameMonth,
  shiftMonth,
} from '../utils/format';
import { formatPlatformsList } from '../utils/platforms';
import { getCountedDeliveries } from '../utils/deliveryTotals';
import { usesVehicleTools, WORK_AREAS } from '../utils/workAreas';
import { formatRecurrenceSummary, isRecurringActive } from '../utils/recurrence';
import { VEHICLE_LABELS } from '../utils/rodizio';
import { DailyGoalWidget } from './DailyGoalWidget';
import { EditBalanceModal } from './EditBalanceModal';
import { FinanceRingChart, type DailyBarPoint, type RingSegment } from './FinanceRingChart';
import { PageHeaderBand } from './PageHeaderBand';
import { EXPENSE_CATEGORY_META, QuickExpenseSheet } from './QuickExpenseSheet';
import { ReportsSection } from './ReportsSection';
import { RodizioHeaderNotice } from './RodizioHeaderNotice';
import { VehicleIcon } from './VehicleIcon';
import { VerbaBrand } from './VerbaBrand';

interface OverviewTabProps {
  data: AppData;
  summary: FinancialSummary;
  advice: AdviceItem[];
  rodizio: RodizioStatus;
  subTab: OverviewSubTab;
  isEmptyState: boolean;
  onChangeSubTab: (subTab: OverviewSubTab) => void;
  onNavigate: (
    tab: TabId,
    subTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab
  ) => void;
  onStartGuidedTour: () => void;
  onQuickMarkBillPaid: (billId: string) => void;
  onSaveExtra: (entry: ExtraExpense, isEdit: boolean) => void;
  onUpdateCurrentBalance: (newBalance: number) => void;
  onClearSimulatedDate: () => void;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

type PeriodMode = 'week' | 'month';
type RingMetric = 'net' | 'gross' | 'balance';

export function OverviewTab({
  data,
  summary,
  advice,
  rodizio,
  subTab,
  isEmptyState,
  onChangeSubTab,
  onNavigate,
  onStartGuidedTour,
  onQuickMarkBillPaid,
  onSaveExtra,
  onUpdateCurrentBalance,
  onClearSimulatedDate,
  onNotify,
}: OverviewTabProps) {
  const { profile, deliveries, extraExpenses, fixedBills } = data;
  const greeting = getTimeGreeting();
  const displayName = profile.name.trim()
    ? profile.name.trim().split(' ')[0]
    : 'Boas-vindas';
  const area = WORK_AREAS[profile.workArea ?? 'road'];
  const vehicleTools = usesVehicleTools(profile);
  const vehicleLabel = VEHICLE_LABELS[profile.vehicle];
  const platformsLabel = formatPlatformsList(profile.platforms);

  const [periodMode, setPeriodMode] = useState<PeriodMode>('week');
  const [periodOffset, setPeriodOffset] = useState<number>(0);
  const [ringMetric, setRingMetric] = useState<RingMetric>('net');
  const [showDailyChart, setShowDailyChart] = useState<boolean>(false);
  const [paidFeedback, setPaidFeedback] = useState<string | null>(null);
  const [editBalanceOpen, setEditBalanceOpen] = useState<boolean>(false);
  const [quickExpenseOpen, setQuickExpenseOpen] = useState<boolean>(false);

  const handleMarkPaidWithFeedback = (billId: string, billName: string, isRec: boolean) => {
    onQuickMarkBillPaid(billId);
    const msg = isRec
      ? `Conta "${billName}" marcada como paga e próxima repetição agendada!`
      : `Conta "${billName}" marcada como paga!`;
    setPaidFeedback(msg);
    window.setTimeout(() => {
      setPaidFeedback((curr) => (curr === msg ? null : curr));
    }, 4000);
  };

  const handleChangePeriodMode = (mode: PeriodMode) => {
    setPeriodMode(mode);
    setPeriodOffset(0);
  };

  const periodStats = useMemo(() => {
    const ref = summary.referenceDate;
    let label = '';
    let rangeSubtitle = '';
    const counted = getCountedDeliveries(deliveries);
    let filteredDeliveries = counted;
    let filteredExtras = extraExpenses;

    if (periodMode === 'week') {
      const targetAnchor = addDays(ref, periodOffset * 7);
      const { start, end } = getWeekRangeMondayToSunday(targetAnchor);
      label =
        periodOffset === 0
          ? 'Esta semana'
          : periodOffset === -1
            ? 'Semana passada'
            : `${formatShortDateBR(start)} – ${formatShortDateBR(end)}`;
      rangeSubtitle = `${formatShortDateBR(start)} a ${formatShortDateBR(end)}`;
      filteredDeliveries = counted.filter((d) => d.date >= start && d.date <= end);
      filteredExtras = extraExpenses.filter((e) => e.date >= start && e.date <= end);
    } else {
      const targetMonthIso = shiftMonth(ref, periodOffset);
      label =
        periodOffset === 0 ? 'Este mês' : formatMonthYearBR(targetMonthIso);
      rangeSubtitle = formatMonthYearBR(targetMonthIso);
      filteredDeliveries = counted.filter((d) => isSameMonth(d.date, targetMonthIso));
      filteredExtras = extraExpenses.filter((e) => isSameMonth(e.date, targetMonthIso));
    }

    const gross = filteredDeliveries.reduce((acc, d) => acc + d.gross, 0);
    const workExpenses = filteredExtras.filter((e) => e.category === 'Gasto de trabalho');
    const streetCosts = filteredDeliveries.reduce((acc, d) => acc + d.dailyExpense, 0)
      + workExpenses.reduce((acc, e) => acc + e.amount, 0);
    const net = gross - streetCosts;
    const extras = filteredExtras.filter((e) => e.category !== 'Gasto de trabalho')
      .reduce((acc, e) => acc + e.amount, 0);
    const daysWorked = new Set(filteredDeliveries.filter((d) => d.gross > 0).map((d) => d.date)).size;
    const avgNetPerDay = daysWorked > 0 ? net / daysWorked : 0;

    const byDate = new Map<string, DailyBarPoint>();
    for (const d of filteredDeliveries) {
      const existing = byDate.get(d.date);
      const entryNet = d.gross - d.dailyExpense;
      if (existing) {
        existing.gross += d.gross;
        existing.net += entryNet;
      } else {
        byDate.set(d.date, { date: d.date, gross: d.gross, net: entryNet });
      }
    }
    for (const expense of workExpenses) {
      const daily = byDate.get(expense.date) ?? { date: expense.date, gross: 0, net: 0 };
      daily.net -= expense.amount;
      byDate.set(expense.date, daily);
    }
    const dailyPoints = Array.from(byDate.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    );

    return {
      label,
      rangeSubtitle,
      gross,
      streetCosts,
      net,
      extras,
      daysWorked,
      avgNetPerDay,
      dailyPoints,
    };
  }, [deliveries, extraExpenses, periodMode, periodOffset, summary.referenceDate]);

  const ringSegments: RingSegment[] = useMemo(() => {
    if (ringMetric === 'balance') {
      return [
        {
          id: 'cash',
          label: 'O que sobra',
          value: Math.max(0, summary.projectedFreeBalance),
          color: 'var(--success)',
        },
        {
          id: 'pending',
          label: 'Contas a pagar',
          value: Math.max(0, summary.pendingMonthAndOverdueTotal),
          color: summary.overdueBillsCount > 0 ? 'var(--danger)' : 'var(--info)',
        },
      ];
    }
    return [
      {
        id: 'net',
        label: 'O que sobrou',
        value: Math.max(0, periodStats.net),
        color: 'var(--success)',
      },
      {
        id: 'street',
        label: 'Gasto',
        value: Math.max(0, periodStats.streetCosts),
        color: 'var(--warning-accent)',
      },
      {
        id: 'extras',
        label: 'Gastos extras',
        value: Math.max(0, periodStats.extras),
        color: 'var(--info)',
      },
    ];
  }, [periodStats, ringMetric, summary]);

  const ringCenterConfig =
    ringMetric === 'gross'
      ? {
          label: 'Ganhos',
          value: periodStats.gross,
          color: 'var(--text-primary)',
        }
      : ringMetric === 'balance'
        ? {
            label: 'Dinheiro na mão',
            value: summary.currentBalance,
            color:
              summary.currentBalance < 0 ? 'var(--danger)' : 'var(--success)',
          }
        : {
            label: 'Lucro que sobrou',
            value: periodStats.net,
            color: periodStats.net < 0 ? 'var(--danger)' : 'var(--success)',
          };

  const cycleRingMetric = () => {
    setRingMetric((prev) =>
      prev === 'net' ? 'gross' : prev === 'gross' ? 'balance' : 'net'
    );
  };

  const nextMetricLabel =
    ringMetric === 'net'
      ? 'Ver total bruto'
      : ringMetric === 'gross'
        ? 'Ver na mão'
        : 'Ver lucro';

  const scheduleGroups = useMemo(() => {
    const overdue: ScheduleItem[] = [];
    const upcoming: ScheduleItem[] = [];
    const future: ScheduleItem[] = [];

    for (const item of summary.schedule) {
      if (item.isOverdue) {
        overdue.push(item);
      } else {
        const daysAway = diffDays(summary.referenceDate, item.bill.dueDate);
        if (daysAway <= 7) {
          upcoming.push(item);
        } else {
          future.push(item);
        }
      }
    }

    return [
      {
        id: 'overdue',
        title: 'Em atraso',
        items: overdue,
        total: overdue.reduce((acc, i) => acc + i.bill.amount, 0),
        bg: 'var(--danger-soft)',
        border: 'var(--danger-border)',
        textColor: 'var(--danger)',
      },
      {
        id: 'upcoming',
        title: 'Próximos 7 dias',
        items: upcoming,
        total: upcoming.reduce((acc, i) => acc + i.bill.amount, 0),
        bg: 'var(--warning-soft)',
        border: 'var(--warning-border)',
        textColor: 'var(--warning)',
      },
      {
        id: 'future',
        title: 'Contas planejadas',
        items: future,
        total: future.reduce((acc, i) => acc + i.bill.amount, 0),
        bg: 'var(--info-soft)',
        border: 'var(--info-border)',
        textColor: 'var(--info)',
      },
    ].filter((g) => g.items.length > 0);
  }, [summary.referenceDate, summary.schedule]);

  const subTabs: {
    id: OverviewSubTab;
    label: string;
    count?: number;
    Icon: typeof ListChecks;
  }[] = [
    { id: 'summary', label: 'Resumo', Icon: ListChecks },
    { id: 'reports', label: 'Relatórios', Icon: PieChart },
    { id: 'goals', label: 'Metas', count: summary.schedule.length, Icon: Target },
  ];

  const showRodizioInfo = rodizio.applies || rodizio.needsPlate;
  const hasTopOverdueAlert = summary.overdueBillsCount > 0;

  // Recent chronological activity across expenses, gains, and paid bills
  const recentActivity = useMemo(() => {
    type ActivityRow = {
      id: string;
      date: string;
      title: string;
      subtitle: string;
      amount: number;
      kind: 'expense' | 'income' | 'bill';
      category?: ExtraExpense['category'];
      targetSubTab: LaunchSubTab;
    };

    const items: ActivityRow[] = [];

    for (const exp of extraExpenses) {
      items.push({
        id: `exp-${exp.id}`,
        date: exp.date,
        title: exp.description || exp.category,
        subtitle: exp.category,
        amount: -exp.amount,
        kind: 'expense',
        category: exp.category,
        targetSubTab: 'extras',
      });
    }

    for (const del of getCountedDeliveries(deliveries)) {
      if (del.gross > 0) {
        items.push({
          id: `del-${del.id}`,
          date: del.date,
          title: del.notes?.trim() || (del.isDayTotal ? 'Total do dia' : 'Ganho registrado'),
          subtitle: del.dailyExpense > 0 ? `Gasto do dia ${formatBRL(del.dailyExpense)}` : 'Entrada',
          amount: del.gross,
          kind: 'income',
          targetSubTab: 'deliveries',
        });
      }
    }

    for (const bill of fixedBills) {
      if (bill.status === 'paid') {
        items.push({
          id: `bill-${bill.id}`,
          date: bill.paidDate || bill.dueDate,
          title: bill.name,
          subtitle: 'Conta paga',
          amount: -bill.amount,
          kind: 'bill',
          targetSubTab: 'bills',
        });
      }
    }

    return items
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 6);
  }, [deliveries, extraExpenses, fixedBills]);

  const monthOutflows = summary.monthDailyExpenses + summary.monthExtrasTotal;
  const budgetCapacity = Math.max(
    1,
    summary.currentBalance + monthOutflows,
    summary.monthGross
  );
  const verbaAvailablePct = Math.max(
    0,
    Math.min(100, Math.round((Math.max(0, summary.currentBalance) / budgetCapacity) * 100))
  );
  const rhythmStatus =
    summary.currentBalance < 0
      ? { label: 'No vermelho', color: '#f87171' }
      : summary.overdueBillsCount > 0
        ? { label: 'Atenção às contas', color: '#fbbf24' }
        : summary.projectedFreeBalance >= summary.monthlySavingsGoal
          ? { label: 'No ritmo certo', color: '#00dc82' }
          : { label: 'Foco na meta', color: '#00dc82' };

  return (
    <div className="pb-4">
      {/* Sleek Verba Obsidian Header Band with authentic Verba wordmark + 1-tap Add Expense action */}
      <PageHeaderBand
        kicker={greeting}
        title={`Olá, ${displayName}`}
        action={
          <button
            type="button"
            data-tour="quick-earn-btn"
            onClick={() => setQuickExpenseOpen(true)}
            className="app-hero-btn inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl px-3.5 text-xs font-extrabold sm:min-h-[44px] sm:px-4 sm:text-sm whitespace-nowrap"
          >
            <Plus size={17} strokeWidth={2.8} aria-hidden="true" />
            <span>Novo gasto</span>
          </button>
        }
        belowContent={vehicleTools && (
          <RodizioHeaderNotice
            rodizio={rodizio}
            onClick={() => onNavigate('user', 'profile')}
          />
        )}
      />

      {/* Main Content Container overlapping the vibrant green header */}
      <div className="mx-auto -mt-11 w-full max-w-5xl space-y-4 px-4 sm:-mt-14 sm:space-y-5 sm:px-6">
        {/* Priority Top Alert Card — Overdue Bills (Reference-inspired crisp white alert card) */}
        {hasTopOverdueAlert && (
          <button
            type="button"
            onClick={() => onChangeSubTab('goals')}
            role="alert"
            className="app-surface-lift flex w-full items-center gap-3.5 rounded-[22px] p-4 text-left transition-transform active:scale-[0.99] sm:p-5"
          >
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--danger-soft)',
                color: 'var(--danger)',
              }}
            >
              <AlertTriangle size={21} />
            </span>
            <div className="min-w-0 flex-1">
              <p
                className="text-sm font-bold leading-snug sm:text-base"
                style={{ color: 'var(--text-primary)' }}
              >
                Contas atrasadas
              </p>
              <p
                className="mt-0.5 text-xs leading-relaxed sm:text-sm"
                style={{ color: 'var(--text-muted)' }}
              >
                Você tem{' '}
                <strong style={{ color: 'var(--danger)' }}>
                  {summary.overdueBillsCount}{' '}
                  {summary.overdueBillsCount === 1 ? 'conta atrasada' : 'contas atrasadas'}
                </strong>{' '}
                ({formatBRL(summary.overdueBillsTotal)})
              </p>
            </div>
            <ChevronRight
              size={20}
              className="shrink-0"
              style={{ color: 'var(--accent)' }}
              aria-hidden="true"
            />
          </button>
        )}

        {/* Active Simulated Date Notice (only if set) */}
        {profile.simulatedDate && (
          <div
            className="app-surface flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-4 py-3 text-xs sm:text-sm"
            style={{ color: 'var(--text-primary)' }}
          >
            <div className="flex items-center gap-2">
              <CalendarClock
                size={17}
                style={{ color: 'var(--warning)' }}
                className="shrink-0"
                aria-hidden="true"
              />
              <span>
                Simulando data:{' '}
                <strong className="font-money">{formatDateBR(profile.simulatedDate)}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={onClearSimulatedDate}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-3 py-1 text-xs font-bold whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              Voltar para hoje
            </button>
          </div>
        )}

        {/* Instant Green Paid Confirmation Banner */}
        {paidFeedback && (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-[20px] px-4 py-3.5 text-sm font-bold"
            style={{
              backgroundColor: 'var(--success-soft)',
              border: '1px solid var(--success-border)',
              color: 'var(--success)',
            }}
          >
            <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
            <span>{paidFeedback}</span>
          </div>
        )}

        {/* Clean White Sub-tab Switcher (Resumo | Relatórios | Metas) */}
        <div
          role="tablist"
          data-tour="overview-subtabs"
          aria-label="Seções da Visão Geral"
          className="app-surface-lift grid grid-cols-3 gap-1.5 rounded-[20px] p-1.5"
        >
          {subTabs.map(({ id, label, count, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSubTab(id)}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl px-2 py-2 text-xs font-bold transition-colors duration-150 sm:px-3 sm:text-sm whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={16} className="hidden sm:inline shrink-0" aria-hidden="true" />
                <span>
                  {label}
                  {typeof count === 'number' && count > 0 ? ` (${count})` : ''}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean Initial Onboarding Banner (only when completely empty) */}
        {isEmptyState && (
          <section className="app-surface rounded-[22px] p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-lg space-y-1">
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Tudo zerado para você começar
                </h2>
                <p className="text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Anote seus ganhos de hoje e suas contas do mês. Se quiser, abra o guia passo a passo para ver onde preencher sem alterar seus dados.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('launch', 'deliveries')}
                  className="app-btn-primary min-h-[48px] rounded-2xl px-4 py-2 text-sm whitespace-nowrap shrink-0"
                >
                  Anotar primeiro ganho
                </button>
                <button
                  type="button"
                  onClick={onStartGuidedTour}
                  className="app-btn-outline-accent inline-flex min-h-[48px] items-center gap-1.5 rounded-2xl px-4 py-2 text-sm whitespace-nowrap shrink-0"
                >
                  <Sparkles size={16} aria-hidden="true" />
                  Ver guia passo a passo
                </button>
              </div>
            </div>
          </section>
        )}

        {/* ================= SUB-TAB 1: RESUMO DO DIA ================= */}
        {subTab === 'summary' && (
          <motion.div
            key="overview-summary"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-4 sm:space-y-5"
          >
            {/* Primary Focal Anchor: Verba disponível + Progress Rhythm + 1-Tap Actions */}
            <section
              data-tour="edit-balance-card"
              aria-label="Verba disponível"
              className="verba-budget-card rounded-[26px] p-5 sm:p-6"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs font-semibold sm:text-sm">
                    <span style={{ color: 'var(--verba-card-muted)' }}>Verba disponível</span>
                    <span aria-hidden="true" style={{ color: 'var(--verba-card-muted)' }}>·</span>
                    <span className="font-bold" style={{ color: rhythmStatus.color }}>
                      {rhythmStatus.label}
                    </span>
                  </div>
                  <p
                    className="font-money mt-1.5 text-3xl font-extrabold tracking-tight sm:text-4xl"
                    style={{
                      color:
                        summary.currentBalance < 0 ? '#f87171' : 'var(--verba-card-fg)',
                    }}
                  >
                    {formatBRL(summary.currentBalance)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditBalanceOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-colors hover:bg-white/15 whitespace-nowrap"
                    style={{
                      backgroundColor: 'rgba(255, 255, 255, 0.09)',
                      color: 'var(--verba-card-fg)',
                      border: '1px solid rgba(255, 255, 255, 0.14)',
                    }}
                  >
                    <Pencil size={13} aria-hidden="true" />
                    <span>Ajustar</span>
                  </button>
                  <VerbaBrand variant="icon" surface="dark" size="sm" className="hidden sm:inline-flex" />
                </div>
              </div>

              {/* Simple, high-contrast spending rhythm progress bar */}
              <div className="mt-5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span style={{ color: 'var(--verba-card-muted)' }}>
                    Livre após contas:{' '}
                    <strong
                      className="font-money font-bold"
                      style={{
                        color:
                          summary.projectedFreeBalance < 0 ? '#f87171' : '#00dc82',
                      }}
                    >
                      {formatBRL(summary.projectedFreeBalance)}
                    </strong>
                  </span>
                  <span style={{ color: 'var(--verba-card-muted)' }}>
                    Gastos no mês:{' '}
                    <strong className="font-money font-bold text-white">
                      {formatBRL(monthOutflows)}
                    </strong>
                  </span>
                </div>
                <div
                  className="mt-2 h-2.5 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--verba-card-track)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.max(summary.currentBalance > 0 ? 6 : 0, verbaAvailablePct)}%`,
                      backgroundColor:
                        summary.currentBalance < 0 ? '#f87171' : '#00dc82',
                    }}
                  />
                </div>
                {summary.monthlySavingsGoal > 0 && (
                  <p className="mt-2 text-xs" style={{ color: 'var(--verba-card-muted)' }}>
                    Meta mensal: {formatBRL(Math.min(summary.monthlySavingsGoal, Math.max(0, summary.projectedFreeBalance)))} de{' '}
                    <span className="font-money font-semibold text-white">
                      {formatBRL(summary.monthlySavingsGoal)}
                    </span>
                  </p>
                )}
              </div>

              {/* 1-Tap Prominent Actions */}
              <div className="mt-5 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setQuickExpenseOpen(true)}
                  className="verba-btn-mint flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-3.5 text-sm whitespace-nowrap"
                >
                  <Plus size={18} strokeWidth={2.7} aria-hidden="true" />
                  <span>Adicionar gasto</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('launch', 'deliveries')}
                  className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-3.5 text-sm font-bold transition-colors hover:bg-white/15 active:scale-[0.98] whitespace-nowrap"
                  style={{
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#ffffff',
                    border: '1px solid rgba(255, 255, 255, 0.16)',
                  }}
                >
                  <TrendingUp size={17} strokeWidth={2.3} aria-hidden="true" />
                  <span>Anotar ganho</span>
                </button>
              </div>
            </section>

            {(profile.showWidgetOnHome || summary.monthlySavingsGoal > 0) && (
              <DailyGoalWidget
                summary={summary}
                rodizio={rodizio}
                variant="inline"
                onOpenWidgetConfig={() => onNavigate('settings', 'screen')}
              />
            )}

            {summary.nextUrgentItem && (
              <section className="app-surface rounded-[22px] p-5 sm:p-6">
                <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <p
                      className="text-xs font-bold"
                      style={{
                        color: summary.nextUrgentItem.isOverdue
                          ? 'var(--danger)'
                          : 'var(--info)',
                      }}
                    >
                      {summary.nextUrgentItem.isOverdue
                        ? 'Conta atrasada · pagar primeiro'
                        : 'Próxima conta a vencer'}
                    </p>
                    <h2
                      className="text-base font-bold sm:text-lg"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {summary.nextUrgentItem.bill.name}
                    </h2>
                    <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                      <strong
                        className="font-money text-sm sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {formatBRL(summary.nextUrgentItem.bill.amount)}
                      </strong>{' '}
                      · Vence em {formatDateBR(summary.nextUrgentItem.bill.dueDate)}
                      {isRecurringActive(summary.nextUrgentItem.bill.recurrence)
                        ? ` · ${formatRecurrenceSummary(summary.nextUrgentItem.bill.recurrence)}`
                        : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleMarkPaidWithFeedback(
                        summary.nextUrgentItem!.bill.id,
                        summary.nextUrgentItem!.bill.name,
                        isRecurringActive(summary.nextUrgentItem!.bill.recurrence)
                      )
                    }
                    className="app-btn-primary inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-sm whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 size={18} aria-hidden="true" />
                    Marcar como pago
                  </button>
                </div>
              </section>
            )}

            {/* Recent Activity & Smart Insights 2-column strip */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start sm:gap-5">
              {/* Chronological Recent Activity */}
              <section className="app-surface rounded-[22px] p-5 sm:p-6 lg:col-span-6">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2
                      className="text-base font-bold sm:text-lg"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Atividade recente
                    </h2>
                    <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                      Últimas entradas, gastos e contas pagas.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('launch', 'extras')}
                    className="inline-flex min-h-[40px] items-center gap-1 text-xs font-bold hover:underline whitespace-nowrap shrink-0"
                    style={{ color: 'var(--accent)' }}
                  >
                    <span>Ver tudo</span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </button>
                </div>

                {recentActivity.length === 0 ? (
                  <div
                    className="mt-4 rounded-2xl px-4 py-7 text-center"
                    style={{
                      backgroundColor: 'var(--bg-surface-elevated)',
                      border: '1px dashed var(--border-strong)',
                    }}
                  >
                    <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      Nenhuma movimentação ainda
                    </p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                      Toque em Adicionar gasto para registrar seu primeiro lançamento em segundos.
                    </p>
                  </div>
                ) : (
                  <div
                    className="mt-3 divide-y"
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {recentActivity.map((item) => {
                      const CatIcon =
                        item.kind === 'income'
                          ? TrendingUp
                          : item.kind === 'bill'
                            ? Receipt
                            : item.category
                              ? EXPENSE_CATEGORY_META[item.category].Icon
                              : Wallet;
                      const iconBg =
                        item.kind === 'income'
                          ? 'var(--success-soft)'
                          : item.kind === 'bill'
                            ? 'var(--info-soft)'
                            : 'var(--warning-soft)';
                      const iconColor =
                        item.kind === 'income'
                          ? 'var(--success)'
                          : item.kind === 'bill'
                            ? 'var(--info)'
                            : 'var(--warning)';

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => onNavigate('launch', item.targetSubTab)}
                          className="flex min-h-[60px] w-full items-center gap-3 py-3 text-left transition-opacity hover:opacity-80"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span
                            aria-hidden="true"
                            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                            style={{ backgroundColor: iconBg, color: iconColor }}
                          >
                            <CatIcon size={18} strokeWidth={2.2} />
                          </span>
                          <div className="min-w-0 flex-1">
                            <span
                              className="block truncate text-sm font-bold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.title}
                            </span>
                            <span
                              className="block truncate text-xs"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {item.subtitle} · {formatShortDateBR(item.date)}
                            </span>
                          </div>
                          <span
                            className="font-money shrink-0 text-sm font-extrabold"
                            style={{
                              color:
                                item.amount >= 0
                                  ? 'var(--success)'
                                  : 'var(--text-primary)',
                            }}
                          >
                            {item.amount >= 0 ? `+${formatBRL(item.amount)}` : formatBRL(item.amount)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Smart Insights & Rhythm Card */}
              <section className="app-surface rounded-[22px] p-5 sm:p-6 lg:col-span-6">
                <div className="flex items-center gap-2">
                  <Compass size={19} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                  <h2
                    className="text-base font-bold sm:text-lg"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Ritmo e insights
                  </h2>
                </div>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Resumo rápido calculado com os seus números reais.
                </p>

                <div
                  className="mt-3 divide-y"
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {advice.slice(0, 3).map((item) => {
                    const Icon =
                      item.tone === 'danger'
                        ? ShieldAlert
                        : item.tone === 'warning'
                          ? AlertTriangle
                          : item.tone === 'success'
                            ? CheckCircle2
                            : Info;
                    const toneColor =
                      item.tone === 'danger'
                        ? 'var(--danger)'
                        : item.tone === 'warning'
                          ? 'var(--warning)'
                          : item.tone === 'success'
                            ? 'var(--success)'
                            : 'var(--info)';

                    return (
                      <article
                        key={item.id}
                        className="py-3.5 last:pb-0"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-start gap-3">
                          <Icon
                            size={19}
                            className="mt-0.5 shrink-0"
                            style={{ color: toneColor }}
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <h3
                              className="text-sm font-bold leading-snug"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.title}
                            </h3>
                            <p
                              className="mt-1 text-xs leading-relaxed sm:text-sm"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {item.body}
                            </p>
                            {item.actionLabel && item.actionTab && (
                              <button
                                type="button"
                                onClick={() => onNavigate(item.actionTab!, item.actionSubTab)}
                                className="mt-1.5 inline-flex min-h-[38px] items-center gap-1 text-xs sm:text-sm font-bold whitespace-nowrap hover:underline"
                                style={{ color: toneColor }}
                              >
                                {item.actionLabel}
                                <ArrowRight size={14} aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            </div>

            {/* Monthly Breakdown */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start sm:gap-5">
              <section className="app-surface rounded-[22px] p-5 sm:p-6 lg:col-span-12">
                <div>
                  <span
                    className="block text-xs font-semibold sm:text-sm"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Ganhos no mês
                  </span>
                  <p
                    className="font-money mt-1 text-2xl font-extrabold sm:text-3xl"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {formatBRL(summary.monthGross)}
                  </p>
                </div>

                <div
                  className="mt-4 pt-4"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <h2
                    className="text-sm font-bold sm:text-base"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Resumo do seu mês
                  </h2>

                  <div
                    className="mt-2 divide-y"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {/* Row 1: Lucro limpo no mês */}
                    <button
                      type="button"
                      onClick={() => onNavigate('launch', 'deliveries')}
                      className="flex min-h-[64px] w-full items-center gap-3.5 py-3 text-left transition-opacity hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: 'var(--success-soft)',
                          color: 'var(--success)',
                        }}
                      >
                        <TrendingUp size={19} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span
                          className="block text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Lucro limpo no mês
                        </span>
                        <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                          {summary.monthDeliveriesCount}{' '}
                          {summary.monthDeliveriesCount === 1 ? 'dia anotado' : 'dias anotados'}
                        </span>
                      </div>
                      <span
                        className="font-money text-sm font-extrabold sm:text-base shrink-0"
                        style={{ color: 'var(--success)' }}
                      >
                        {formatBRL(summary.monthNet)}
                      </span>
                      <ChevronRight
                        size={17}
                        className="shrink-0"
                        style={{ color: 'var(--accent)' }}
                        aria-hidden="true"
                      />
                    </button>

                    {/* Row 2: Gastos do dia e extras */}
                    <button
                      type="button"
                      onClick={() => onNavigate('launch', 'extras')}
                      className="flex min-h-[64px] w-full items-center gap-3.5 py-3 text-left transition-opacity hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: 'var(--warning-soft)',
                          color: 'var(--warning)',
                        }}
                      >
                        <Flame size={19} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span
                          className="block text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Gasto do dia e extras
                        </span>
                        <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                          Combustível, comida e gastos extras
                        </span>
                      </div>
                      <span
                        className="font-money text-sm font-extrabold sm:text-base shrink-0"
                        style={{ color: 'var(--warning)' }}
                      >
                        {formatBRL(summary.monthDailyExpenses + summary.monthExtrasTotal)}
                      </span>
                      <ChevronRight
                        size={17}
                        className="shrink-0"
                        style={{ color: 'var(--accent)' }}
                        aria-hidden="true"
                      />
                    </button>

                    {/* Row 3: Contas a pagar */}
                    <button
                      type="button"
                      onClick={() => onNavigate('launch', 'bills')}
                      className="flex min-h-[64px] w-full items-center gap-3.5 py-3 text-left transition-opacity hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor:
                            summary.overdueBillsCount > 0
                              ? 'var(--danger-soft)'
                              : 'var(--info-soft)',
                          color:
                            summary.overdueBillsCount > 0 ? 'var(--danger)' : 'var(--info)',
                        }}
                      >
                        <Receipt size={19} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <span
                          className="block text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Contas a pagar
                        </span>
                        <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
                          {summary.overdueBillsCount > 0
                            ? `${summary.overdueBillsCount} atrasada(s) · prioridade`
                            : `${summary.pendingBillsCount} conta(s) planejada(s)`}
                        </span>
                      </div>
                      <span
                        className="font-money text-sm font-extrabold sm:text-base shrink-0"
                        style={{
                          color:
                            summary.overdueBillsCount > 0 ? 'var(--danger)' : 'var(--info)',
                        }}
                      >
                        {formatBRL(summary.pendingBillsTotal)}
                      </span>
                      <ChevronRight
                        size={17}
                        className="shrink-0"
                        style={{ color: 'var(--accent)' }}
                        aria-hidden="true"
                      />
                    </button>

                    {/* Row 4: Seu trabalho (Veículo e Aplicativos) */}
                    <button
                      type="button"
                      onClick={() => onNavigate('user', 'profile')}
                      className="flex min-h-[64px] w-full items-center gap-3.5 py-3 text-left transition-opacity hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: 'var(--bg-surface-elevated)',
                          color: 'var(--info)',
                        }}
                      >
                        {vehicleTools ? <VehicleIcon vehicle={profile.vehicle} size={19} /> : <Wallet size={19} />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <span
                          className="block text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {vehicleTools ? vehicleLabel : area.label}
                          {vehicleTools && profile.stateUF ? ` · ${profile.stateUF}` : ''}
                          {vehicleTools && profile.vehicle !== 'bicicleta' && profile.plateEnding
                            ? ` · Final ${profile.plateEnding}`
                            : ''}
                        </span>
                        <span className="block truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                          {vehicleTools ? (platformsLabel || 'Aplicativos de trabalho') : area.detail}
                          {showRodizioInfo && rodizio.applies
                            ? ` · ${rodizio.rodizioDayLabel}`
                            : ''}
                        </span>
                      </div>
                      <ChevronRight
                        size={17}
                        className="shrink-0"
                        style={{ color: 'var(--accent)' }}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  {/* Clean Green-Outlined Bottom Action (Reference-style) */}
                  <button
                    type="button"
                    onClick={() => onChangeSubTab('goals')}
                    className="app-btn-outline-accent mt-4 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm whitespace-nowrap"
                  >
                    <span>Gerenciar contas e metas</span>
                  </button>
                </div>
              </section>
            </div>

            {/* 4. Period Overview (Semana / Mês Ring Chart + Box Breakdown) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start sm:gap-5">
              <section className="app-surface rounded-[22px] p-5 sm:p-6 lg:col-span-7">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPeriodOffset((p) => p - 1)}
                      aria-label="Período anterior"
                      className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-surface-elevated)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <ChevronLeft size={19} aria-hidden="true" />
                    </button>
                    <div className="px-1">
                      <p
                        className="text-sm font-bold sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {periodStats.label}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {periodStats.rangeSubtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPeriodOffset((p) => p + 1)}
                      aria-label="Próximo período"
                      className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                      style={{
                        backgroundColor: 'var(--bg-surface-elevated)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <ChevronRight size={19} aria-hidden="true" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div
                      className="flex items-center rounded-xl p-0.5"
                      style={{
                        backgroundColor: 'var(--bg-surface-elevated)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => handleChangePeriodMode('week')}
                        className="min-h-[36px] rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor:
                            periodMode === 'week' ? 'var(--accent)' : 'transparent',
                          color:
                            periodMode === 'week'
                              ? 'var(--accent-fg)'
                              : 'var(--text-secondary)',
                        }}
                      >
                        Semana
                      </button>
                      <button
                        type="button"
                        onClick={() => handleChangePeriodMode('month')}
                        className="min-h-[36px] rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor:
                            periodMode === 'month' ? 'var(--accent)' : 'transparent',
                          color:
                            periodMode === 'month'
                              ? 'var(--accent-fg)'
                              : 'var(--text-secondary)',
                        }}
                      >
                        Mês
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={cycleRingMetric}
                      className="app-btn-secondary min-h-[38px] rounded-xl px-3 text-xs whitespace-nowrap shrink-0"
                    >
                      {nextMetricLabel}
                    </button>
                  </div>
                </div>

                <div className="mt-3">
                  <FinanceRingChart
                    centerLabel={ringCenterConfig.label}
                    centerValue={ringCenterConfig.value}
                    centerValueColor={ringCenterConfig.color}
                    segments={ringSegments}
                    showDailyChart={showDailyChart}
                    onToggleDailyChart={() => setShowDailyChart((v) => !v)}
                    dailyPoints={periodStats.dailyPoints}
                    dailyGoalReference={summary.todayGrossGoalForMonth}
                  />
                </div>

                <div
                  className="mt-4 grid grid-cols-2 gap-4 pt-4 text-center"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <div>
                    <span className="block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Dias trabalhados
                    </span>
                    <span
                      className="font-money mt-0.5 block text-xl font-extrabold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {periodStats.daysWorked}
                    </span>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Média que sobra/dia
                    </span>
                    <span
                      className="font-money mt-0.5 block text-xl font-extrabold"
                      style={{
                        color:
                          periodStats.avgNetPerDay > 0
                            ? 'var(--success)'
                            : 'var(--text-primary)',
                      }}
                    >
                      {formatBRL(periodStats.avgNetPerDay)}
                    </span>
                  </div>
                </div>
              </section>

              {/* Simple Cash Composition Card */}
              <section className="app-surface rounded-[22px] p-5 sm:p-6 lg:col-span-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wallet size={18} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                    <h2
                      className="text-base font-bold sm:text-lg"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      Composição do caixa
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditBalanceOpen(true)}
                    className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold hover:underline whitespace-nowrap"
                    style={{ color: 'var(--accent)' }}
                  >
                    <Pencil size={13} aria-hidden="true" />
                    <span>Editar saldo</span>
                  </button>
                </div>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Entradas e saídas desde {formatShortDateBR(profile.initialBalanceDate)}.
                </p>
                <div
                  className="mt-3 divide-y text-sm"
                  style={{
                    borderTop: '1px solid var(--border-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between py-2.5">
                    <span style={{ color: 'var(--text-secondary)' }}>Base / ajuste inicial</span>
                    <span className="font-money font-bold" style={{ color: 'var(--text-primary)' }}>
                      {formatBRL(profile.initialBalance)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span style={{ color: 'var(--text-secondary)' }}>Lucro dos ganhos</span>
                    <span className="font-money font-bold" style={{ color: 'var(--success)' }}>
                      +{formatBRL(summary.deliveriesNetSinceBase)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span style={{ color: 'var(--text-secondary)' }}>Contas já pagas</span>
                    <span className="font-money font-bold" style={{ color: 'var(--info)' }}>
                      −{formatBRL(summary.paidBillsSinceBase)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2.5">
                    <span style={{ color: 'var(--text-secondary)' }}>Gastos extras</span>
                    <span className="font-money font-bold" style={{ color: 'var(--warning)' }}>
                      −{formatBRL(summary.extrasSinceBase)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-3">
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      Dinheiro na mão
                    </span>
                    <span
                      className="font-money text-base font-extrabold"
                      style={{
                        color:
                          summary.currentBalance < 0 ? 'var(--danger)' : 'var(--success)',
                      }}
                    >
                      {formatBRL(summary.currentBalance)}
                    </span>
                  </div>
                </div>

                {/* Quick shortcuts to Import Bank Statement & Reports */}
                <div
                  className="mt-4 grid grid-cols-2 gap-2 pt-4"
                  style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => onNavigate('launch', 'import')}
                    className="app-btn-secondary flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap"
                  >
                    <Upload size={14} aria-hidden="true" />
                    <span>Importar extrato</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSubTab('reports')}
                    className="app-btn-outline-accent flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap"
                  >
                    <PieChart size={14} aria-hidden="true" />
                    <span>Relatórios e exportar</span>
                  </button>
                </div>
              </section>
            </div>
          </motion.div>
        )}

        {/* ================= SUB-TAB 2: RELATÓRIOS & EXPORTAR ================= */}
        {subTab === 'reports' && (
          <ReportsSection
            data={data}
            summary={summary}
            onNavigate={onNavigate}
            onNotify={onNotify}
          />
        )}

        {/* ================= SUB-TAB 2: METAS E CONTAS ================= */}
        {subTab === 'goals' && (
          <motion.section
            key="overview-goals"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="app-surface rounded-[22px] p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2
                  className="text-lg font-bold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Metas de rua e contas a pagar
                </h2>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Turno de {formatHoursBR(summary.hoursPerDay)}/dia · Gasto diário{' '}
                  {summary.averageDailyExpenseSource === 'real' ? 'médio real' : 'padrão'} de{' '}
                  <strong className="font-money" style={{ color: 'var(--text-secondary)' }}>
                    {formatBRL(summary.averageDailyExpense)}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('launch', 'bills')}
                className="inline-flex min-h-[42px] items-center gap-1 text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                Nova conta fixa
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="app-surface-elevated mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
              <div>
                <p className="text-sm font-bold">Meta mensal</p>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {summary.monthlySavingsGoal > 0
                    ? `${formatBRL(summary.monthlySavingsGoal)} livres após as contas · Meta de hoje: ${formatBRL(summary.todayGrossGoalForMonth)}`
                    : 'Defina quanto quer ter livre no fim do mês para incluir na meta diária.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('user', 'profile')}
                className="app-btn-secondary rounded-xl px-3 py-2 text-xs font-bold"
              >
                {summary.monthlySavingsGoal > 0 ? 'Editar meta' : 'Definir meta'}
              </button>
            </div>

            {summary.schedule.length === 0 ? (
              <div
                className="mt-5 rounded-2xl px-4 py-8 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <CheckCircle2
                  size={28}
                  className="mx-auto"
                  style={{ color: 'var(--accent)' }}
                  aria-hidden="true"
                />
                <p
                  className="mt-2.5 text-sm font-bold sm:text-base"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Nenhuma conta pendente agora
                </p>
                <p className="mx-auto mt-1 max-w-md text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Cadastre suas contas do mês na aba Lançar para ver quanto precisa fazer por dia e por hora.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {summary.nextUrgentItem && (
                    <div
                      className="rounded-2xl p-4"
                      style={{
                        backgroundColor: summary.nextUrgentItem.isOverdue
                          ? 'var(--danger-soft)'
                          : 'var(--bg-surface-elevated)',
                        border: `1px solid ${
                          summary.nextUrgentItem.isOverdue
                            ? 'var(--danger-border)'
                            : 'var(--border-subtle)'
                        }`,
                      }}
                    >
                      <div className="flex items-center gap-2 text-xs font-bold">
                        <Clock
                          size={15}
                          style={{
                            color: summary.nextUrgentItem.isOverdue
                              ? 'var(--danger)'
                              : 'var(--info)',
                          }}
                          aria-hidden="true"
                        />
                        <span
                          style={{
                            color: summary.nextUrgentItem.isOverdue
                              ? 'var(--danger)'
                              : 'var(--text-muted)',
                          }}
                        >
                          Próxima conta urgente
                        </span>
                      </div>
                      <p
                        className="mt-1.5 truncate text-base font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {summary.nextUrgentItem.bill.name}
                      </p>
                      <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                        <strong className="font-money">
                          {formatBRL(summary.nextUrgentItem.bill.amount)}
                        </strong>{' '}
                        ·{' '}
                        {summary.nextUrgentItem.isOverdue
                          ? `Atrasada há ${summary.nextUrgentItem.daysOverdue}d`
                          : `Vence em ${formatShortDateBR(summary.nextUrgentItem.bill.dueDate)}`}
                      </p>
                    </div>
                  )}

                  <div
                    className="rounded-2xl p-4"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      border: '1px solid var(--accent-border)',
                    }}
                  >
                    <div className="flex items-center gap-2 text-xs font-bold">
                      <Target size={15} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                      <span style={{ color: 'var(--accent)' }}>
                        Meta mais apertada do mês
                      </span>
                    </div>
                    {summary.tightestGoalItem ? (
                      <>
                        <p
                          className="font-money mt-1.5 text-xl font-extrabold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {formatBRL(summary.tightestGoalItem.grossDailyGoal)}
                          <span
                            className="ml-1 font-sans text-xs font-medium"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            por dia (bruto)
                          </span>
                        </p>
                        <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                          Limpo{' '}
                          <strong className="font-money">
                            {formatBRL(summary.tightestGoalItem.netDailyGoal)}
                          </strong>
                          /dia ·{' '}
                          <strong className="font-money">
                            {formatBRL(summary.tightestGoalItem.hourlyGoal)}
                          </strong>
                          /h · até {formatShortDateBR(summary.tightestGoalItem.effectiveDeadline)}
                        </p>
                      </>
                    ) : (
                      <>
                        <p
                          className="mt-1.5 text-base font-bold"
                          style={{ color: 'var(--success)' }}
                        >
                          Todas as contas cobertas
                        </p>
                        <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                          O dinheiro que você já tem em mãos cobre as contas cadastradas.
                        </p>
                      </>
                    )}
                  </div>
                </div>

                {/* Urgency-Grouped Schedule Bands */}
                <div className="mt-6 space-y-5">
                  {scheduleGroups.map((group) => (
                    <div key={group.id}>
                      <div
                        className="flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold sm:text-sm"
                        style={{
                          backgroundColor: group.bg,
                          border: `1px solid ${group.border}`,
                          color: group.textColor,
                        }}
                      >
                        <span>
                          {group.title} · {group.items.length}{' '}
                          {group.items.length === 1 ? 'conta' : 'contas'}
                        </span>
                        <span className="font-money">{formatBRL(group.total)}</span>
                      </div>

                      <div
                        className="mt-1 divide-y"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {group.items.map((item) => {
                          const isTightest =
                            summary.tightestGoalItem?.bill.id === item.bill.id;
                          const isCovered = item.remainingToEarn <= 0;
                          const recSummary = formatRecurrenceSummary(item.bill.recurrence);

                          return (
                            <div
                              key={item.bill.id}
                              className="py-4 last:pb-1"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <div className="flex flex-wrap items-start justify-between gap-3">
                                <div className="min-w-0 flex-1">
                                  <div className="flex flex-wrap items-center gap-x-2">
                                    <h3
                                      className="text-sm font-bold sm:text-base"
                                      style={{ color: 'var(--text-primary)' }}
                                    >
                                      {item.bill.name}
                                    </h3>
                                    {isTightest && (
                                      <span
                                        className="text-xs font-bold"
                                        style={{ color: 'var(--accent)' }}
                                      >
                                        · Meta mais apertada
                                      </span>
                                    )}
                                  </div>
                                  <p
                                    className="mt-0.5 text-xs leading-relaxed"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Valor{' '}
                                    <strong
                                      className="font-money"
                                      style={{ color: 'var(--text-secondary)' }}
                                    >
                                      {formatBRL(item.bill.amount)}
                                    </strong>{' '}
                                    · Vence em {formatDateBR(item.bill.dueDate)}
                                    {item.isOverdue
                                      ? ` · Atrasada ${item.daysOverdue}d`
                                      : ''}
                                    {' · '}
                                    {item.workingDaysRemaining > 0
                                      ? `${item.workingDaysRemaining} ${
                                          item.workingDaysRemaining === 1
                                            ? 'dia de trabalho'
                                            : 'dias de trabalho'
                                        }`
                                      : 'Hoje (folga)'}
                                    {recSummary ? ` · ${recSummary}` : ''}
                                  </p>
                                </div>

                                <button
                                  type="button"
                                  onClick={() =>
                                    handleMarkPaidWithFeedback(
                                      item.bill.id,
                                      item.bill.name,
                                      isRecurringActive(item.bill.recurrence)
                                    )
                                  }
                                  className="app-btn-primary inline-flex min-h-[46px] items-center gap-1.5 rounded-xl px-4 py-2 text-sm whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 size={17} aria-hidden="true" />
                                  Marcar como pago
                                </button>
                              </div>

                              <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-5">
                                <div>
                                  <span
                                    className="block text-[11px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Total até aqui
                                  </span>
                                  <span
                                    className="font-money text-sm font-bold"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {formatBRL(item.cumulativeToPay)}
                                  </span>
                                </div>
                                <div>
                                  <span
                                    className="block text-[11px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Falta fazer
                                  </span>
                                  <span
                                    className="font-money text-sm font-bold"
                                    style={{
                                      color: isCovered ? 'var(--success)' : 'var(--warning)',
                                    }}
                                  >
                                    {isCovered ? 'Já coberto' : formatBRL(item.remainingToEarn)}
                                  </span>
                                </div>
                                <div>
                                  <span
                                    className="block text-[11px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Meta limpa/dia
                                  </span>
                                  <span
                                    className="font-money text-sm font-bold"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {formatBRL(item.netDailyGoal)}
                                  </span>
                                </div>
                                <div>
                                  <span
                                    className="block text-[11px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Meta total/dia
                                  </span>
                                  <span
                                    className="font-money text-sm font-bold"
                                    style={{
                                      color: isTightest
                                        ? 'var(--accent)'
                                        : 'var(--text-primary)',
                                    }}
                                  >
                                    {formatBRL(item.grossDailyGoal)}
                                  </span>
                                </div>
                                <div className="col-span-2 sm:col-span-1">
                                  <span
                                    className="block text-[11px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    Meta por hora
                                  </span>
                                  <span
                                    className="font-money text-sm font-bold"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    {formatBRL(item.hourlyGoal)}/h
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </motion.section>
        )}
      </div>

      <EditBalanceModal
        open={editBalanceOpen}
        currentBalance={summary.currentBalance}
        onConfirm={(nextBalance) => {
          onUpdateCurrentBalance(nextBalance);
          setEditBalanceOpen(false);
        }}
        onClose={() => setEditBalanceOpen(false)}
      />

      <QuickExpenseSheet
        open={quickExpenseOpen}
        referenceDate={summary.referenceDate}
        workArea={profile.workArea ?? 'road'}
        onSave={(entry) => {
          onSaveExtra(entry, false);
        }}
        onClose={() => setQuickExpenseOpen(false)}
      />
    </div>
  );
}

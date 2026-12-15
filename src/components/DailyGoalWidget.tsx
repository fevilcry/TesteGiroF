import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Plus,
  Smartphone,
} from 'lucide-react';
import type { FinancialSummary, RodizioStatus } from '../types/app';
import { formatBRL, formatDateBR, formatShortDateBR } from '../utils/format';
import { VerbaBrand } from './VerbaBrand';

interface DailyGoalWidgetProps {
  summary: FinancialSummary;
  rodizio: RodizioStatus;
  variant?: 'inline' | 'preview' | 'standalone';
  onQuickLaunch?: () => void;
  onOpenWidgetConfig?: () => void;
  onExitStandalone?: () => void;
}

export function DailyGoalWidget({
  summary,
  rodizio,
  variant = 'inline',
  onQuickLaunch,
  onOpenWidgetConfig,
  onExitStandalone,
}: DailyGoalWidgetProps) {
  const goal = summary.todayGrossGoalForMonth;
  const earned = summary.todayGrossEarned;
  const netToday = summary.todayNetEarned;
  const remaining = summary.todayRemainingGrossForMonth;
  const isGoalReached = goal <= 0 || remaining <= 0;
  const progressPct = summary.todayProgressPct;
  const hasMonthlyGoal = summary.monthlySavingsGoal > 0;

  const urgentTighter =
    !summary.isDayOff &&
    summary.tightestGoalItem &&
    summary.tightestGoalItem.grossDailyGoal > goal + 1
      ? summary.tightestGoalItem
      : null;

  const isStandalone = variant === 'standalone';
  const isPreview = variant === 'preview';

  return (
    <section
      aria-label="Meta de hoje"
      className={
        isStandalone
          ? 'app-surface-lift mx-auto w-full max-w-md rounded-3xl p-6'
          : 'app-surface-lift rounded-3xl p-5 sm:p-6'
      }
    >
      {/* Top row: quiet short label + discreet shortcut */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {isStandalone && <VerbaBrand variant="icon" surface="auto" size="sm" />}
          <span
            className="text-xs font-semibold sm:text-sm truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            Meta de hoje · {formatShortDateBR(summary.referenceDate)}
          </span>
        </div>

        {variant === 'inline' && onOpenWidgetConfig && (
          <button
            type="button"
            onClick={onOpenWidgetConfig}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl px-2.5 text-xs font-bold transition-colors hover:opacity-80 whitespace-nowrap shrink-0"
            style={{ color: 'var(--accent)' }}
          >
            <Smartphone size={14} aria-hidden="true" />
            <span>Atalho</span>
            <ChevronRight size={15} aria-hidden="true" />
          </button>
        )}

        {isPreview && (
          <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Prévia do widget
          </span>
        )}
      </div>

      {/* Main Crisp Large Value */}
      <div className="mt-2">
        {isGoalReached ? (
          <>
            <div className="flex items-center gap-2.5">
              <CheckCircle2
                size={25}
                style={{ color: 'var(--success)' }}
                aria-hidden="true"
                className="shrink-0"
              />
              <p
                className="text-xl font-extrabold tracking-tight sm:text-2xl"
                style={{ color: 'var(--success)' }}
              >
                {summary.isDayOff ? 'Folga programada' : goal <= 0
                  ? (hasMonthlyGoal ? 'Meta mensal coberta!' : 'Contas do mês já garantidas!')
                  : 'Meta de hoje batida!'}
              </p>
            </div>
            <p className="mt-1 text-xs leading-relaxed sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              {summary.isDayOff ? 'Sua meta foi distribuída pelos dias de trabalho.' : goal <= 0
                ? (hasMonthlyGoal
                    ? 'Seu saldo cobre as contas do mês e o valor que você quer guardar.'
                    : 'O dinheiro que você já tem em mãos cobre as contas deste mês.')
                : `Você já fez ${formatBRL(earned)} hoje (a meta era ${formatBRL(goal)}).`}
            </p>
          </>
        ) : (
          <>
            <p
              className="font-money text-3xl font-extrabold tracking-tight sm:text-4xl"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatBRL(goal)}
            </p>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              Média de{' '}
              <strong className="font-money" style={{ color: 'var(--text-secondary)' }}>
                {formatBRL(summary.todayHourlyGoalForMonth)}/hora
              </strong>{' '}
              · {summary.workingDaysLeftInMonth}{' '}
              {summary.workingDaysLeftInMonth === 1 ? 'dia de trabalho' : 'dias de trabalho'} no mês
            </p>
          </>
        )}
      </div>

      {hasMonthlyGoal && (
        <p className="mt-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Meta mensal · {formatBRL(summary.monthlySavingsGoal)} livres após as contas
        </p>
      )}

      {/* Clean Progress Bar */}
      {goal > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs sm:text-sm">
            <span style={{ color: 'var(--text-muted)' }}>
              Andamento:{' '}
              <strong className="font-money" style={{ color: 'var(--text-primary)' }}>
                {progressPct}%
              </strong>
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              {remaining > 0 ? (
                <>
                  Falta fazer hoje:{' '}
                  <strong className="font-money" style={{ color: 'var(--accent)' }}>
                    {formatBRL(remaining)}
                  </strong>
                </>
              ) : (
                <strong style={{ color: 'var(--success)' }}>Meta batida!</strong>
              )}
            </span>
          </div>
          <div
            className="mt-2 h-2.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${progressPct}%`,
                backgroundColor: 'var(--brand-mint)',
              }}
            />
          </div>
        </div>
      )}

      {/* Clean Hairline Divider + Today's Two Numbers */}
      <div
        className="mt-4 grid grid-cols-2 gap-4 pt-4"
        style={{ borderTop: '1px solid var(--border-subtle)' }}
      >
        <div>
          <span className="block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Ganhos hoje
          </span>
          <span
            className="font-money mt-0.5 block text-lg font-extrabold sm:text-xl"
            style={{ color: 'var(--text-primary)' }}
          >
            {formatBRL(earned)}
          </span>
        </div>
        <div>
          <span className="block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Sobrou limpo hoje
          </span>
          <span
            className="font-money mt-0.5 block text-lg font-extrabold sm:text-xl"
            style={{
              color:
                netToday < 0
                  ? 'var(--danger)'
                  : netToday > 0
                    ? 'var(--success)'
                    : 'var(--text-primary)',
            }}
          >
            {formatBRL(netToday)}
          </span>
        </div>
      </div>

      {/* Optional Urgent Earlier-Bill Note (Warm Amber) */}
      {urgentTighter && !isGoalReached && (
        <p
          className="mt-3 pt-3 text-xs sm:text-sm"
          style={{
            borderTop: '1px solid var(--border-subtle)',
            color: 'var(--warning)',
          }}
        >
          Atenção: a conta <strong>{urgentTighter.bill.name}</strong> (até{' '}
          {formatShortDateBR(urgentTighter.effectiveDeadline)}) pede{' '}
          <strong className="font-money">{formatBRL(urgentTighter.grossDailyGoal)}/dia</strong>.
        </p>
      )}

      {/* Rodízio reminder inside standalone widget */}
      {isStandalone && rodizio.isToday && (
        <div
          className="mt-4 flex items-center gap-2 rounded-xl px-3.5 py-3 text-xs sm:text-sm font-bold"
          style={{
            backgroundColor: 'var(--danger-soft)',
            border: '1px solid var(--danger-border)',
            color: 'var(--danger)',
          }}
        >
          <AlertOctagon size={18} className="shrink-0" aria-hidden="true" />
          <span>{rodizio.headline}</span>
        </div>
      )}

      {/* Standalone Widget Actions */}
      {isStandalone && (
        <div className="mt-5 grid grid-cols-1 gap-3">
          {onQuickLaunch && (
            <button
              type="button"
              onClick={onQuickLaunch}
              className="app-btn-primary flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base whitespace-nowrap"
            >
              <Plus size={20} aria-hidden="true" />
              Anotar Ganho
            </button>
          )}
          {onExitStandalone && (
            <button
              type="button"
              onClick={onExitStandalone}
              className="app-btn-outline-accent flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm whitespace-nowrap"
            >
              <ArrowUpRight size={18} aria-hidden="true" />
              Abrir aplicativo completo
            </button>
          )}
          <p className="mt-1 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Atualizado para {formatDateBR(summary.referenceDate)}
          </p>
        </div>
      )}
    </section>
  );
}

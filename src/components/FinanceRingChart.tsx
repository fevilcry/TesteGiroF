import { BarChart3 } from 'lucide-react';
import { formatBRL, formatShortDateBR } from '../utils/format';

export interface RingSegment {
  id: string;
  label: string;
  value: number;
  color: string;
}

export interface DailyBarPoint {
  date: string;
  net: number;
  gross: number;
}

interface FinanceRingChartProps {
  centerLabel: string;
  centerValue: number;
  centerValueColor?: string;
  segments: RingSegment[];
  showDailyChart: boolean;
  onToggleDailyChart: () => void;
  dailyPoints: DailyBarPoint[];
  dailyGoalReference?: number;
}

export function FinanceRingChart({
  centerLabel,
  centerValue,
  centerValueColor,
  segments,
  showDailyChart,
  onToggleDailyChart,
  dailyPoints,
  dailyGoalReference = 0,
}: FinanceRingChartProps) {
  const size = 212;
  const strokeWidth = 18;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const positiveSegments = segments.filter((s) => s.value > 0);
  const totalValue = positiveSegments.reduce((acc, s) => acc + s.value, 0);

  // Build SVG stroke-dasharray / stroke-dashoffset slices
  let cumulativeFraction = 0;
  const arcs = positiveSegments.map((seg) => {
    const fraction = totalValue > 0 ? seg.value / totalValue : 0;
    const gap = positiveSegments.length > 1 ? 6 : 0;
    const dashLength = Math.max(0, fraction * circumference - gap);
    const offset = -cumulativeFraction * circumference;
    cumulativeFraction += fraction;
    return {
      ...seg,
      fraction,
      dashLength,
      offset,
    };
  });

  const maxDailyGross = Math.max(
    1,
    dailyGoalReference,
    ...dailyPoints.map((p) => Math.max(p.gross, Math.abs(p.net)))
  );

  return (
    <div className="flex flex-col items-center">
      {/* SVG Multi-Segment Ring */}
      <div className="relative flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          role="img"
          aria-label={`${centerLabel}: ${formatBRL(centerValue)}`}
        >
          {/* Base Track */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={strokeWidth}
          />
          {arcs.map((arc) => (
            <circle
              key={arc.id}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${arc.dashLength} ${circumference}`}
              strokeDashoffset={arc.offset}
              style={{
                transition:
                  'stroke-dasharray 320ms cubic-bezier(0.16, 1, 0.3, 1), stroke-dashoffset 320ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
            />
          ))}
        </svg>

        {/* Center Readout */}
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span
            className="text-xs font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            {centerLabel}
          </span>
          <span
            className="font-money mt-1 text-2xl font-bold tracking-tight"
            style={{ color: centerValueColor || 'var(--text-primary)' }}
          >
            {formatBRL(centerValue)}
          </span>
          <button
            type="button"
            onClick={onToggleDailyChart}
            className="mt-2.5 inline-flex min-h-[30px] items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap"
            style={{
              backgroundColor: showDailyChart
                ? 'var(--accent-soft)'
                : 'var(--bg-surface-elevated)',
              border: `1px solid ${
                showDailyChart ? 'var(--accent-border)' : 'var(--border-subtle)'
              }`,
              color: showDailyChart ? 'var(--accent)' : 'var(--text-secondary)',
            }}
          >
            <BarChart3 size={12} aria-hidden="true" />
            {showDailyChart ? 'Ocultar gráfico' : 'Ver gráfico'}
          </button>
        </div>
      </div>

      {/* Clean Unboxed Legend */}
      {positiveSegments.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs">
          {arcs.map((arc) => (
            <span
              key={arc.id}
              className="inline-flex items-center gap-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: arc.color }}
              />
              <span>
                {arc.label}{' '}
                <strong className="font-money" style={{ color: 'var(--text-primary)' }}>
                  {Math.round(arc.fraction * 100)}%
                </strong>
              </span>
            </span>
          ))}
        </div>
      )}

      {/* Expandable Daily Bar Chart */}
      {showDailyChart && (
        <div
          className="mt-5 w-full rounded-xl p-4"
          style={{
            backgroundColor: 'var(--bg-surface-elevated)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
              Evolução diária no período
            </span>
            {dailyGoalReference > 0 && (
              <span style={{ color: 'var(--text-muted)' }}>
                Meta bruta:{' '}
                <strong className="font-money" style={{ color: 'var(--accent)' }}>
                  {formatBRL(dailyGoalReference)}
                </strong>
              </span>
            )}
          </div>

          {dailyPoints.length === 0 ? (
            <p className="py-5 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Sem corridas anotadas neste período ainda.
            </p>
          ) : (
            <div className="mt-4 flex h-32 items-end gap-2 overflow-x-auto pb-1">
              {dailyPoints.map((pt) => {
                const grossPct = Math.max(8, Math.round((pt.gross / maxDailyGross) * 100));
                const netPct = Math.max(
                  4,
                  Math.round((Math.max(0, pt.net) / maxDailyGross) * 100)
                );
                return (
                  <div
                    key={pt.date}
                    className="flex min-w-[44px] flex-1 flex-col items-center gap-1.5"
                  >
                    <span
                      className="font-money text-[10px] font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {Math.round(pt.net)}
                    </span>
                    <div className="relative flex h-20 w-full max-w-[30px] items-end justify-center overflow-hidden rounded-t-md">
                      {/* Gross translucent bar behind */}
                      <div
                        className="absolute bottom-0 w-full rounded-t-md"
                        style={{
                          height: `${grossPct}%`,
                          backgroundColor: 'var(--border-strong)',
                          opacity: 0.45,
                        }}
                      />
                      {/* Net solid accent bar in front */}
                      <div
                        className="relative w-full rounded-t-md transition-all duration-200"
                        style={{
                          height: `${netPct}%`,
                          backgroundColor:
                            pt.net < 0 ? 'var(--danger)' : 'var(--accent)',
                        }}
                      />
                    </div>
                    <span
                      className="font-money text-[10px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {formatShortDateBR(pt.date)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

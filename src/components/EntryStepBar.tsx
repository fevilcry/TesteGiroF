import { Check } from 'lucide-react';

interface EntryStepBarProps {
  currentStep: 1 | 2 | 3;
  variant?: 'on-hero' | 'on-canvas';
}

const STEPS: { step: 1 | 2 | 3; label: string }[] = [
  { step: 1, label: 'Início' },
  { step: 2, label: 'Código' },
  { step: 3, label: 'Perfil' },
];

export function EntryStepBar({
  currentStep,
  variant = 'on-hero',
}: EntryStepBarProps) {
  const onHero = variant === 'on-hero';

  return (
    <nav
      aria-label="Etapas para liberar o aplicativo"
      className="flex w-full items-center justify-between gap-1.5 sm:gap-2"
    >
      {STEPS.map((item, idx) => {
        const done = item.step < currentStep;
        const active = item.step === currentStep;

        const circleBg = onHero
          ? done || active
            ? '#00dc82'
            : 'rgba(255,255,255,0.14)'
          : done || active
            ? 'var(--accent)'
            : 'var(--bg-surface-elevated)';

        const circleColor = onHero
          ? done || active
            ? '#04150c'
            : 'rgba(255,255,255,0.78)'
          : done || active
            ? 'var(--accent-fg)'
            : 'var(--text-muted)';

        const labelColor = onHero
          ? active || done
            ? '#ffffff'
            : 'rgba(255,255,255,0.64)'
          : active
            ? 'var(--text-primary)'
            : done
              ? 'var(--accent)'
              : 'var(--text-muted)';

        const lineColor = onHero
          ? done
            ? '#00dc82'
            : 'rgba(255,255,255,0.22)'
          : done
            ? 'var(--accent)'
            : 'var(--border-strong)';

        return (
          <div
            key={item.step}
            className={`flex items-center ${idx < STEPS.length - 1 ? 'flex-1' : 'shrink-0'}`}
          >
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <span
                aria-hidden="true"
                className="font-money flex h-6 w-6 sm:h-7 sm:w-7 items-center justify-center rounded-full text-xs font-extrabold transition-colors"
                style={{
                  backgroundColor: circleBg,
                  color: circleColor,
                  border:
                    !onHero && !done && !active
                      ? '1px solid var(--border-strong)'
                      : undefined,
                }}
              >
                {done ? <Check size={13} strokeWidth={3} /> : item.step}
              </span>
              <span
                className={`text-xs sm:text-sm whitespace-nowrap ${
                  active ? 'font-extrabold' : 'font-semibold'
                }`}
                style={{ color: labelColor }}
              >
                {item.label}
              </span>
            </div>

            {idx < STEPS.length - 1 && (
              <div
                aria-hidden="true"
                className="mx-2 h-[2px] min-w-[14px] flex-1 rounded-full transition-colors"
                style={{ backgroundColor: lineColor }}
              />
            )}
          </div>
        );
      })}
    </nav>
  );
}

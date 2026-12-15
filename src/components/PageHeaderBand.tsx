import type { ReactNode } from 'react';
import { VerbaBrand } from './VerbaBrand';

interface PageHeaderBandProps {
  kicker: string;
  title: string;
  action?: ReactNode;
  belowContent?: ReactNode;
  wrapTitle?: boolean;
  showBrand?: boolean;
}

export function PageHeaderBand({
  kicker,
  title,
  action,
  belowContent,
  wrapTitle = false,
  showBrand = true,
}: PageHeaderBandProps) {
  return (
    <header className="app-hero-header w-full rounded-b-[30px] pb-16 pt-5 sm:pb-20 sm:pt-7">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6">
        {showBrand && (
          <div className="mb-4 flex items-center justify-between gap-4">
            <VerbaBrand variant="wordmark" surface="dark" size="sm" />
            {action && <div className="shrink-0">{action}</div>}
          </div>
        )}

        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p
              className="text-xs font-semibold leading-tight sm:text-sm"
              style={{ color: 'var(--hero-fg-muted)' }}
            >
              {kicker}
            </p>
            <h1
              className={
                wrapTitle
                  ? 'mt-1 text-xl font-extrabold leading-snug tracking-tight sm:text-3xl'
                  : 'mt-0.5 truncate text-2xl font-extrabold tracking-tight sm:text-3xl'
              }
              style={{ color: 'var(--hero-fg)' }}
            >
              {title}
            </h1>
          </div>

          {!showBrand && action && <div className="shrink-0">{action}</div>}
        </div>

        {belowContent && <div className="mt-4">{belowContent}</div>}
      </div>
    </header>
  );
}

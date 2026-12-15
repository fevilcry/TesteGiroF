import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Info,
} from 'lucide-react';
import type { RodizioStatus } from '../types/app';

interface RodizioHeaderNoticeProps {
  rodizio: RodizioStatus;
  onClick: () => void;
}

export function RodizioHeaderNotice({
  rodizio,
  onClick,
}: RodizioHeaderNoticeProps) {
  const Icon =
    rodizio.tone === 'today'
      ? AlertOctagon
      : rodizio.tone === 'soon'
        ? AlertTriangle
        : rodizio.tone === 'setup'
          ? Info
          : CheckCircle2;

  return (
    <button
      type="button"
      onClick={onClick}
      data-tone={rodizio.tone}
      role={rodizio.tone === 'today' ? 'alert' : 'status'}
      className="app-rodizio-banner flex min-h-[58px] w-full items-center gap-3 rounded-2xl px-3.5 py-3 text-left sm:px-4"
    >
      <span
        aria-hidden="true"
        className="rodizio-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
      >
        <Icon size={20} strokeWidth={2.2} />
      </span>

      <div className="min-w-0 flex-1">
        <p className="text-sm font-extrabold leading-snug sm:text-base">
          {rodizio.bannerTitle}
        </p>
        <p className="rodizio-sub mt-0.5 text-xs font-medium leading-snug sm:text-sm">
          {rodizio.bannerSubtitle}
        </p>
      </div>

      <ChevronRight
        size={19}
        className="shrink-0 opacity-80"
        aria-hidden="true"
      />
    </button>
  );
}

import {
  CircleHelp,
  Home,
  Plus,
  Settings,
  UserRound,
} from 'lucide-react';
import type { TabId } from '../types/app';

interface BottomNavProps {
  activeTab: TabId;
  onChangeTab: (tab: TabId) => void;
}

const NAV_ITEMS: {
  id: TabId;
  label: string;
  Icon: typeof Home;
}[] = [
  { id: 'overview', label: 'Início', Icon: Home },
  { id: 'launch', label: 'Lançar', Icon: Plus },
  { id: 'user', label: 'Perfil', Icon: UserRound },
  { id: 'settings', label: 'Ajustes', Icon: Settings },
  { id: 'help', label: 'Ajuda', Icon: CircleHelp },
];

export function BottomNav({ activeTab, onChangeTab }: BottomNavProps) {
  return (
    <nav
      data-tour="bottom-nav"
      aria-label="Navegação principal"
      className="app-bottom-nav fixed bottom-0 left-0 right-0 z-40 pb-safe"
      style={{
        backgroundColor: 'var(--bg-nav)',
        borderTop: '1px solid var(--border-subtle)',
        boxShadow: 'var(--shadow-nav)',
      }}
    >
      <div className="mx-auto grid h-[64px] max-w-3xl grid-cols-5 items-stretch px-2">
        {NAV_ITEMS.map(({ id, label, Icon }) => {
          const isActive = activeTab === id;
          const isLaunch = id === 'launch';
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex min-h-[48px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 transition-colors duration-150 whitespace-nowrap"
              style={{
                color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-b-full"
                  style={{ backgroundColor: 'var(--brand-mint)' }}
                />
              )}

              {isLaunch ? (
                <span
                  aria-hidden="true"
                  className="flex h-7 w-7 items-center justify-center rounded-xl transition-transform active:scale-95"
                  style={{
                    backgroundColor: isActive ? 'var(--brand-mint)' : 'var(--accent-soft)',
                    color: isActive ? 'var(--brand-mint-fg)' : 'var(--accent)',
                  }}
                >
                  <Icon size={18} strokeWidth={2.7} />
                </span>
              ) : (
                <Icon
                  size={21}
                  strokeWidth={isActive ? 2.4 : 1.85}
                  style={{ color: isActive ? 'var(--accent)' : 'currentColor' }}
                  aria-hidden="true"
                />
              )}

              <span
                className="max-w-full truncate text-[10px] sm:text-[11px] leading-none tracking-tight whitespace-nowrap"
                style={{ fontWeight: isActive ? 700 : 500 }}
              >
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  HelpSubTab,
  LaunchSubTab,
  OverviewSubTab,
  SettingsSubTab,
  TabId,
  UserSubTab,
} from '../types/app';

interface TourStep {
  id: string;
  tab: TabId;
  subTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab | HelpSubTab;
  target: string;
  title: string;
  description: string;
  tip: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'quick-earn',
    tab: 'overview',
    subTab: 'summary',
    target: 'quick-earn-btn',
    title: 'Anote seus ganhos por aqui',
    description:
      'Use “Anotar Ganho” para somar um pagamento ou registrar o total de um dia. Combustível e alimentação do turno ficam em Lançar → Gastos.',
    tip: 'Leva menos de 10 segundos e atualiza seu saldo na hora.',
  },
  {
    id: 'edit-balance',
    tab: 'overview',
    subTab: 'summary',
    target: 'edit-balance-card',
    title: 'Acerte seu saldo quando quiser',
    description:
      'Em "Dinheiro na mão" você vê o saldo atual. Se precisar ajustar com o valor real do bolso ou da conta, toque em "Editar saldo".',
    tip: 'Seus lançamentos anteriores continuam preservados.',
  },
  {
    id: 'launch-earn',
    tab: 'launch',
    subTab: 'deliveries',
    target: 'launch-earn-values',
    title: 'Preencha o valor com 1 toque',
    description:
      'Digite o valor ou use os botões rápidos (+20, +50, +100). Se digitar errado, toque na caixa "Limpar" ao lado do título para apagar na hora.',
    tip: 'Abra a aba Gastos para lançar os custos do trabalho.',
  },
  {
    id: 'launch-bills',
    tab: 'launch',
    subTab: 'bills',
    target: 'launch-bills-form',
    title: 'Cadastre suas contas fixas',
    description:
      'Coloque aluguel, parcela, seguro ou internet com o vencimento. O app divide tudo automaticamente para calcular sua meta diária.',
    tip: 'Quando pagar a conta, basta marcar como paga em 1 toque.',
  },
  {
    id: 'overview-subtabs',
    tab: 'overview',
    subTab: 'summary',
    target: 'overview-subtabs',
    title: 'Acompanhe Relatórios e Metas',
    description:
      'Use essas abas para alternar entre o Resumo do dia, os Relatórios com gráfico por categoria e as Metas para pagar tudo no prazo.',
    tip: 'Veja quanto falta para atingir a meta de hoje.',
  },
  {
    id: 'bottom-nav',
    tab: 'overview',
    subTab: 'summary',
    target: 'bottom-nav',
    title: 'Tudo pronto para rodar tranquilo!',
    description:
      'Use o menu aqui embaixo para ir direto para Visão Geral, Lançar, Usuário, Configurações ou Ajuda quando precisar.',
    tip: 'Nenhum dado do seu perfil foi alterado durante este guia.',
  },
];

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface GuidedTourOverlayProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (
    tab: TabId,
    subTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab | HelpSubTab
  ) => void;
}

export function GuidedTourOverlay({
  open,
  onClose,
  onNavigate,
}: GuidedTourOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);

  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  // Reset to step 0 whenever opened
  useEffect(() => {
    if (open) {
      setStepIndex(0);
    }
  }, [open]);

  // Navigate to the target tab/subtab & measure highlighted element
  useEffect(() => {
    if (!open) return;

    onNavigate(step.tab, step.subTab);

    let frame = 0;
    let centered = false;
    let observer: MutationObserver | undefined;
    const measureTarget = () => {
      frame = 0;
      const el = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
      if (!el) {
        setSpotlight(null);
        return;
      }

      if (!centered && step.target !== 'bottom-nav') {
        el.scrollIntoView({
          behavior: 'instant',
          block: 'center',
          inline: 'nearest',
        });
      }
      centered = true;
      observer?.disconnect();

      const rect = el.getBoundingClientRect();
      const pad = step.target === 'bottom-nav' ? 4 : 8;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      const left = Math.max(6, rect.left - pad);
      const top = Math.max(6, rect.top - pad);
      const maxW = vw - left - 6;
      const maxH = Math.min(vh * 0.48, vh - top - 6);

      const next = {
        top: Math.round(top),
        left: Math.round(left),
        width: Math.round(Math.max(48, Math.min(rect.width + pad * 2, maxW))),
        height: Math.round(Math.max(44, Math.min(rect.height + pad * 2, maxH))),
      };
      setSpotlight((previous) => {
        if (previous && previous.top === next.top && previous.left === next.left &&
          previous.width === next.width && previous.height === next.height) return previous;
        return next;
      });
    };

    const handleViewportChange = () => {
      if (!frame) frame = window.requestAnimationFrame(measureTarget);
    };
    observer = new MutationObserver(handleViewportChange);
    const main = document.querySelector('main');
    if (main) observer.observe(main, { childList: true, subtree: true });
    setSpotlight(null);
    handleViewportChange();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, { passive: true });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        if (stepIndex < TOUR_STEPS.length - 1) {
          setStepIndex((i) => i + 1);
        } else {
          onClose();
        }
      } else if (e.key === 'ArrowLeft' && stepIndex > 0) {
        setStepIndex((i) => i - 1);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange);
      window.removeEventListener('keydown', handleKeyDown);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stepIndex]);

  if (!open) return null;

  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const placeCardAbove =
    spotlight !== null &&
    (step.target === 'bottom-nav' ||
      (vh - (spotlight.top + spotlight.height) < 250 && spotlight.top > 250));
  const placeCardBelow =
    spotlight !== null && !placeCardAbove && vh - (spotlight.top + spotlight.height) >= 235;

  const cardPositionStyle = placeCardAbove
    ? {
        bottom: `${Math.max(16, vh - spotlight.top + 14)}px`,
      }
    : placeCardBelow
      ? {
          top: `${Math.min(vh - 250, spotlight.top + spotlight.height + 14)}px`,
        }
      : {
          bottom: '16px',
        };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Guia passo a passo: ${step.title}`}
      className="fixed inset-0 z-[80]"
    >
      {/* Click shield over background so user doesn't trigger unintended actions while reading */}
      <div
        className="fixed inset-0"
        style={{
          backgroundColor: 'rgba(8, 16, 12, 0.74)',
          clipPath: spotlight ? `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0,
            ${spotlight.left}px ${spotlight.top}px,
            ${spotlight.left + spotlight.width}px ${spotlight.top}px,
            ${spotlight.left + spotlight.width}px ${spotlight.top + spotlight.height}px,
            ${spotlight.left}px ${spotlight.top + spotlight.height}px,
            ${spotlight.left}px ${spotlight.top}px)` : undefined,
        }}
        aria-hidden="true"
      />

      {/* Animated Spotlight Cutout illuminating ONLY the target element */}
      {spotlight && (
        <div
          aria-hidden="true"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height,
            outline: '2px solid #16c754',
          }}
          className="pointer-events-none fixed rounded-[20px]"
        />
      )}

      {/* Floating Coach-Mark Instruction Card */}
        <div
          key={step.id}
          className="fixed left-1/2 z-[82] w-[calc(100%-24px)] max-w-md -translate-x-1/2 rounded-[24px] p-4 sm:p-5"
          style={{
            ...cardPositionStyle,
            backgroundColor: 'var(--bg-surface)',
            border: '1.5px solid var(--accent-border)',
            boxShadow: '0 18px 42px rgba(0, 0, 0, 0.36)',
            color: 'var(--text-primary)',
          }}
        >
          {/* Top row: step progress + close */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="flex h-7 w-7 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                <Sparkles size={15} aria-hidden="true" />
              </span>
              <span
                className="font-money text-xs font-extrabold uppercase tracking-wide"
                style={{ color: 'var(--accent)' }}
              >
                Passo {stepIndex + 1} de {TOUR_STEPS.length}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar guia passo a passo"
              className="inline-flex min-h-[34px] items-center gap-1 rounded-xl px-2.5 text-xs font-bold transition-opacity hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                color: 'var(--text-secondary)',
              }}
            >
              <X size={14} aria-hidden="true" />
              <span>Fechar</span>
            </button>
          </div>

          {/* Progress Bar */}
          <div
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>

          {/* Step Content */}
          <h3
            className="mt-3.5 text-base sm:text-lg font-extrabold leading-snug"
            style={{ color: 'var(--text-primary)' }}
          >
            {step.title}
          </h3>
          <p
            className="mt-1 text-xs sm:text-sm leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {step.description}
          </p>

          <p
            className="mt-2.5 rounded-xl px-3 py-2 text-xs font-semibold leading-snug"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            Dica: {step.tip}
          </p>

          {/* Navigation Buttons */}
          <div className="mt-4 flex items-center gap-2.5">
            {!isFirst && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="app-btn-secondary inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold whitespace-nowrap"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Voltar</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLast) {
                  onClose();
                } else {
                  setStepIndex((i) => i + 1);
                }
              }}
              className="app-btn-primary inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-extrabold whitespace-nowrap"
            >
              {isLast ? (
                <>
                  <CheckCircle2 size={17} aria-hidden="true" />
                  <span>Concluir guia</span>
                </>
              ) : (
                <>
                  <span>Próximo passo</span>
                  <ArrowRight size={17} aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </div>
    </div>
  );
}

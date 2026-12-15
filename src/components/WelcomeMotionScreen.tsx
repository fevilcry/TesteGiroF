import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Bike,
  BriefcaseBusiness,
  Check,
  CheckCircle2,
  Fuel,
  ShieldCheck,
  Store,
  Wallet,
} from 'lucide-react';
import { EntryStepBar } from './EntryStepBar';
import { VerbaBrand } from './VerbaBrand';
import { formatBRL } from '../utils/format';
import { PIX_PLANS } from '../utils/pix';

interface WelcomeMotionScreenProps {
  onContinueToCode: () => void;
}

interface SlideItem {
  id: number;
  kicker: string;
  title: string;
  description: string;
  highlights: string[];
}

const SLIDES: SlideItem[] = [
  {
    id: 0,
    kicker: 'Seu caixa em ordem',
    title: 'Controle rápido do que entra, sai e sobra',
    description:
      'Anote seus ganhos e o gasto do dia em poucos toques para ver na hora quanto realmente sobra livre no bolso.',
    highlights: [
      'Receitas e despesas em lançamentos separados',
      'Saldo real atualizado sem planilhas difíceis',
    ],
  },
  {
    id: 1,
    kicker: 'Contas em dia, giro protegido',
    title: 'Metas diárias inteligentes para pagar contas',
    description:
      'Calcule quanto precisa receber para cobrir os custos do trabalho e pagar suas contas.',
    highlights: [
      'Meta do dia calculada pelos seus dias de trabalho',
      'Aviso claro de contas próximas ou atrasadas',
    ],
  },
  {
    id: 2,
    kicker: 'Seu trabalho, seu jeito',
    title: 'Um caixa para diferentes rotinas',
    description:
      'Escolha o perfil de entregas, serviços ou comércio. Ajuste os recursos de veículo quando fizerem parte do seu trabalho.',
    highlights: [
      'Categorias e exemplos ajustados ao seu ramo',
      'Revisão do caixa mesmo sem conexão',
    ],
  },
  {
    id: 3,
    kicker: 'Planos simples e transparentes',
    title: 'Teste 14 dias grátis e escolha seu plano',
    description:
      'Experimente todos os recursos antes de assinar. Sem cartão de crédito e sem cobrança automática.',
    highlights: [
      '14 dias grátis para testar no seu dia a dia',
      'Plano Mensal ou Anual com economia no ano',
    ],
  },
];

const EASE_SMOOTH: [number, number, number, number] = [0.16, 1, 0.3, 1];

function SlideVisualCashflow() {
  return (
    <div className="relative mx-auto w-full max-w-[350px] select-none">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: EASE_SMOOTH }}
        className="app-surface-lift relative rounded-[22px] p-3.5 sm:rounded-[26px] sm:p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-xl sm:rounded-2xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <Wallet size={17} strokeWidth={2.3} />
            </span>
            <div>
              <p className="text-[11px] font-semibold leading-none" style={{ color: 'var(--text-muted)' }}>
                Resumo do turno
              </p>
              <p className="mt-0.5 text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Resumo de hoje
              </p>
            </div>
          </div>
          <span
            className="font-money text-[11px] sm:text-xs font-bold"
            style={{ color: 'var(--accent)' }}
          >
            +80% líquido
          </span>
        </div>

        <div className="mt-2.5 sm:mt-4 grid grid-cols-2 gap-2 sm:gap-2.5">
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, delay: 0.12, ease: EASE_SMOOTH }}
            className="rounded-xl sm:rounded-2xl p-2.5 sm:p-3"
            style={{
              backgroundColor: 'var(--success-soft)',
              border: '1px solid var(--success-border)',
            }}
          >
            <p className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
              Ganhos
            </p>
            <p
              className="font-money mt-0.5 text-base sm:text-lg font-extrabold"
              style={{ color: 'var(--success)' }}
            >
              R$ 280,00
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, delay: 0.18, ease: EASE_SMOOTH }}
            className="rounded-xl sm:rounded-2xl p-2.5 sm:p-3"
            style={{
              backgroundColor: 'var(--warning-soft)',
              border: '1px solid var(--warning-border)',
            }}
          >
            <p className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
              Gasto
            </p>
            <p
              className="font-money mt-0.5 text-base sm:text-lg font-extrabold"
              style={{ color: 'var(--warning)' }}
            >
              - R$ 55,00
            </p>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.26, ease: EASE_SMOOTH }}
          className="mt-2.5 sm:mt-3.5 rounded-xl sm:rounded-2xl px-3.5 py-2.5 sm:p-4"
          style={{
            background:
              'linear-gradient(135deg, var(--hero-bg-start) 0%, var(--hero-bg-end) 100%)',
            color: 'var(--hero-fg)',
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-xs font-bold" style={{ color: 'var(--hero-fg-muted)' }}>
              Verba disponível hoje
            </span>
            <span className="font-money text-xl sm:text-2xl font-extrabold">R$ 225,00</span>
          </div>

          <div
            className="mt-2 sm:mt-3 h-1.5 sm:h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'rgba(255,255,255,0.18)' }}
          >
            <motion.div
              className="h-full origin-left rounded-full"
              style={{ backgroundColor: '#00dc82' }}
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 0.8 }}
              transition={{ duration: 0.6, delay: 0.36, ease: EASE_SMOOTH }}
            />
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

function SlideVisualSmartGoals() {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const targetOffset = circumference * (1 - 0.78);

  return (
    <div className="relative mx-auto w-full max-w-[350px] select-none">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: EASE_SMOOTH }}
        className="app-surface-lift rounded-[22px] p-3.5 sm:rounded-[26px] sm:p-5"
      >
        <div className="flex items-center gap-3.5">
          <div className="relative flex h-[96px] w-[96px] sm:h-[112px] sm:w-[112px] shrink-0 items-center justify-center">
            <svg
              width="96"
              height="96"
              viewBox="0 0 96 96"
              aria-hidden="true"
              className="h-full w-full -rotate-90"
            >
              <circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="var(--border-subtle)"
                strokeWidth="10"
              />
              <motion.circle
                cx="48"
                cy="48"
                r={radius}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: targetOffset }}
                transition={{ duration: 0.75, delay: 0.14, ease: EASE_SMOOTH }}
              />
            </svg>
            <motion.div
              initial={{ opacity: 0, scale: 0.85 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.32, delay: 0.22, ease: EASE_SMOOTH }}
              className="absolute inset-0 flex flex-col items-center justify-center text-center"
            >
              <span
                className="font-money text-lg sm:text-xl font-extrabold"
                style={{ color: 'var(--accent)' }}
              >
                78%
              </span>
              <span className="text-[10px] font-bold" style={{ color: 'var(--text-muted)' }}>
                da meta
              </span>
            </motion.div>
          </div>

          <motion.div
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.32, delay: 0.18, ease: EASE_SMOOTH }}
            className="min-w-0 flex-1"
          >
            <p className="text-[11px] sm:text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
              Meta bruta de hoje
            </p>
            <p
              className="font-money mt-0.5 text-xl sm:text-2xl font-extrabold"
              style={{ color: 'var(--text-primary)' }}
            >
              R$ 195,00
            </p>
            <p className="mt-0.5 text-[11px] sm:text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
              Inclui o custo estimado do trabalho.
            </p>
          </motion.div>
        </div>

        <div className="mt-3 space-y-1.5 sm:space-y-2">
          {[
            {
              icon: Fuel,
              label: 'Reserva para despesas',
              value: 'Protegida',
              toneBg: 'var(--warning-soft)',
              toneFg: 'var(--warning)',
              delay: 0.26,
            },
            {
              icon: CheckCircle2,
              label: 'Parcela e contas do mês',
              value: 'No prazo',
              toneBg: 'var(--success-soft)',
              toneFg: 'var(--success)',
              delay: 0.34,
            },
          ].map((row) => {
            const RowIcon = row.icon;
            return (
              <motion.div
                key={row.label}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: row.delay, ease: EASE_SMOOTH }}
                className="flex items-center justify-between gap-2 rounded-xl sm:rounded-2xl px-3 py-2"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: row.toneBg, color: row.toneFg }}
                  >
                    <RowIcon size={14} />
                  </span>
                  <span
                    className="truncate text-xs font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {row.label}
                  </span>
                </div>
                <span
                  className="text-xs font-extrabold whitespace-nowrap"
                  style={{ color: row.toneFg }}
                >
                  {row.value}
                </span>
              </motion.div>
            );
          })}
        </div>
      </motion.div>
    </div>
  );
}

function SlideVisualWorkAreas() {
  const workAreas = [
    { label: 'Entregas', Icon: Bike, delay: 0.08 },
    { label: 'Serviços', Icon: BriefcaseBusiness, delay: 0.14 },
    { label: 'Comércio', Icon: Store, delay: 0.2 },
  ];

  return (
    <div className="relative mx-auto w-full max-w-[350px] select-none">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: EASE_SMOOTH }}
        className="app-surface-lift rounded-[22px] p-3.5 sm:rounded-[26px] sm:p-5"
      >
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {workAreas.map(({ label, Icon, delay }, index) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.32, delay, ease: EASE_SMOOTH }}
              className={`flex flex-col items-center justify-center gap-1 rounded-xl sm:rounded-2xl px-1 py-2.5 sm:py-3 text-center ${
                index === 0 ? 'mg-float-slow' : ''
              }`}
              style={{
                backgroundColor:
                  index === 0 ? 'var(--accent)' : 'var(--bg-surface-elevated)',
                color: index === 0 ? 'var(--accent-fg)' : 'var(--text-primary)',
                border: `1px solid ${
                  index === 0 ? 'var(--accent)' : 'var(--border-subtle)'
                }`,
              }}
            >
              <Icon size={18} strokeWidth={2.2} />
              <span className="text-[10px] sm:text-[11px] font-extrabold">{label}</span>
            </motion.div>
          ))}
        </div>

        <div
          aria-hidden="true"
          className="relative mt-3 h-2.5 overflow-hidden rounded-full"
          style={{ backgroundColor: 'var(--bg-surface-elevated)' }}
        >
          <svg
            width="420"
            height="10"
            viewBox="0 0 420 10"
            className="mg-road-dash h-full w-[420px]"
          >
            <line
              x1="0"
              y1="5"
              x2="420"
              y2="5"
              stroke="var(--accent)"
              strokeOpacity="0.55"
              strokeWidth="3"
              strokeDasharray="18 26"
              strokeLinecap="round"
            />
          </svg>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.36, delay: 0.3, ease: EASE_SMOOTH }}
          className="mt-3 flex items-center gap-2.5 rounded-xl sm:rounded-2xl p-3"
          style={{
            backgroundColor: 'var(--success-soft)',
            border: '1px solid var(--success-border)',
          }}
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            <ShieldCheck size={18} strokeWidth={2.4} />
          </span>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Placa final 4 · Livre do rodízio hoje
            </p>
            <p className="text-[11px] sm:text-xs leading-snug" style={{ color: 'var(--text-secondary)' }}>
              Ative os avisos no perfil se você usa veículo.
            </p>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
}

function SlideVisualPlans() {
  return (
    <div className="relative mx-auto w-full max-w-[350px] select-none">
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.36, ease: EASE_SMOOTH }}
        className="app-surface-lift space-y-2.5 rounded-[22px] p-3.5 sm:rounded-[26px] sm:p-5"
      >
        {PIX_PLANS.map((plan, index) => {
          const isHighlight = plan.tier === 'annual';
          return (
            <motion.div
              key={plan.tier}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.08 + index * 0.1, ease: EASE_SMOOTH }}
              className="flex items-center justify-between gap-2.5 rounded-2xl p-3 sm:p-3.5"
              style={{
                backgroundColor: isHighlight ? 'var(--accent-soft)' : 'var(--bg-input)',
                border: `1.5px solid ${isHighlight ? 'var(--accent)' : 'var(--border-subtle)'}`,
              }}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span
                    className="text-xs sm:text-sm font-extrabold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {plan.name}
                  </span>
                  {plan.highlight && (
                    <span
                      className="text-[11px] font-extrabold"
                      style={{ color: 'var(--accent)' }}
                    >
                      · {plan.highlight}
                    </span>
                  )}
                </div>
                <p
                  className="mt-0.5 text-[11px] sm:text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {plan.subtitle}
                </p>
                {plan.savingsText && (
                  <p
                    className="mt-1 text-[11px] sm:text-xs font-bold leading-snug"
                    style={{ color: 'var(--accent)' }}
                  >
                    {plan.savingsText}
                  </p>
                )}
              </div>
              <div className="shrink-0 text-right">
                <span
                  className="font-money block text-sm sm:text-base font-extrabold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatBRL(plan.price)}
                </span>
                <span
                  className="block text-[10px] sm:text-[11px] font-semibold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {plan.days === 365 ? 'por ano' : 'por mês'}
                </span>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}

export function WelcomeMotionScreen({
  onContinueToCode,
}: WelcomeMotionScreenProps) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const touchStartXRef = useRef<number | null>(null);

  const currentSlide = SLIDES[slideIndex];
  const isLastSlide = slideIndex === SLIDES.length - 1;

  const goToSlide = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= SLIDES.length || nextIdx === slideIndex) return;
    setDirection(nextIdx > slideIndex ? 1 : -1);
    setSlideIndex(nextIdx);
  };

  const handlePrimaryAction = () => {
    if (isLastSlide) {
      onContinueToCode();
    } else {
      goToSlide(slideIndex + 1);
    }
  };

  const handleTouchStart = (clientX: number) => {
    touchStartXRef.current = clientX;
  };

  const handleTouchEnd = (clientX: number) => {
    if (touchStartXRef.current === null) return;
    const deltaX = clientX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < 42) return;
    if (deltaX < 0 && slideIndex < SLIDES.length - 1) {
      goToSlide(slideIndex + 1);
    } else if (deltaX > 0 && slideIndex > 0) {
      goToSlide(slideIndex - 1);
    }
  };

  return (
    <div
      className="flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden transition-colors duration-150"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {/* Compact green top band */}
      <header className="app-hero-header shrink-0 rounded-b-[24px] px-4 pb-3.5 pt-2.5 sm:rounded-b-[32px] sm:px-6 sm:pb-5 sm:pt-4">
        <div className="mx-auto w-full max-w-5xl space-y-2 sm:space-y-3">
          <div className="flex items-center justify-between gap-3">
            <VerbaBrand variant="wordmark" surface="dark" size="sm" />
            <button
              type="button"
              onClick={onContinueToCode}
              className="flex min-h-[40px] items-center px-1 text-xs font-bold sm:text-sm whitespace-nowrap transition-opacity hover:opacity-80"
              style={{ color: '#00dc82' }}
            >
              Ir para o código
            </button>
          </div>

          <EntryStepBar currentStep={1} variant="on-hero" />
        </div>
      </header>

      {/* Single-viewport non-scrolling stage */}
      <main
        className="mx-auto flex w-full max-w-5xl flex-1 min-h-0 flex-col justify-between px-4 pb-4 pt-3 sm:px-6 sm:pb-6 sm:pt-5 lg:justify-center"
        onTouchStart={(e) => handleTouchStart(e.touches[0].clientX)}
        onTouchEnd={(e) => handleTouchEnd(e.changedTouches[0].clientX)}
      >
        <div className="flex flex-1 min-h-0 flex-col justify-evenly gap-3 lg:grid lg:flex-none lg:grid-cols-12 lg:items-center lg:gap-10">
          {/* Motion Graphics Stage */}
          <div className="shrink-0 lg:col-span-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`visual-${currentSlide.id}`}
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.24, ease: EASE_SMOOTH }}
              >
                {currentSlide.id === 0 && <SlideVisualCashflow />}
                {currentSlide.id === 1 && <SlideVisualSmartGoals />}
                {currentSlide.id === 2 && <SlideVisualWorkAreas />}
                {currentSlide.id === 3 && <SlideVisualPlans />}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Copy + Desktop Highlights + Controls */}
          <div className="flex flex-col justify-between lg:col-span-6">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`copy-${currentSlide.id}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
                className="space-y-1.5 sm:space-y-3"
              >
                <p
                  className="text-xs font-bold sm:text-sm"
                  style={{ color: 'var(--accent)' }}
                >
                  {currentSlide.kicker}
                </p>

                <h1
                  className="font-display text-xl font-extrabold leading-tight sm:text-3xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {currentSlide.title}
                </h1>

                <p
                  className="text-sm leading-snug sm:text-base sm:leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {currentSlide.description}
                </p>

                <ul className="hidden space-y-2 pt-1 sm:block">
                  {currentSlide.highlights.map((text) => (
                    <li key={text} className="flex items-start gap-2.5">
                      <span
                        aria-hidden="true"
                        className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <Check size={13} strokeWidth={3} />
                      </span>
                      <span
                        className="text-sm font-semibold leading-snug sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {text}
                      </span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            </AnimatePresence>

            {/* Desktop inline controls */}
            <div className="mt-6 hidden space-y-4 lg:block">
              <div
                className="flex items-center justify-between gap-4"
                role="tablist"
                aria-label="Slides de apresentação"
              >
                <div className="flex items-center gap-2">
                  {SLIDES.map((s, idx) => {
                    const active = idx === slideIndex;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={`Slide ${idx + 1} de ${SLIDES.length}`}
                        onClick={() => goToSlide(idx)}
                        className="flex min-h-[44px] items-center justify-center px-1"
                      >
                        <span
                          className="block h-2.5 rounded-full transition-all duration-200"
                          style={{
                            width: active ? '36px' : '12px',
                            backgroundColor: active
                              ? 'var(--accent)'
                              : 'var(--border-strong)',
                          }}
                        />
                      </button>
                    );
                  })}
                </div>

                <span
                  className="font-money text-xs font-bold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {slideIndex + 1} de {SLIDES.length}
                </span>
              </div>

              <div className="flex items-center gap-3">
                {slideIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => goToSlide(slideIndex - 1)}
                    className="app-btn-secondary flex min-h-[56px] items-center justify-center gap-1.5 rounded-2xl px-5 text-base font-bold whitespace-nowrap"
                  >
                    <ArrowLeft size={18} aria-hidden="true" />
                    Voltar
                  </button>
                )}

                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  className="app-btn-primary flex min-h-[56px] flex-1 items-center justify-center gap-2.5 rounded-2xl px-6 text-base font-extrabold sm:text-lg whitespace-nowrap"
                >
                  <span>{isLastSlide ? 'Começar agora' : 'Avançar'}</span>
                  <ArrowRight size={20} strokeWidth={2.5} aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Bottom Thumb-Zone Controls — always visible without scrolling */}
        <div className="shrink-0 space-y-2 pt-2 pb-safe lg:hidden">
          <div
            className="flex items-center justify-between gap-4"
            role="tablist"
            aria-label="Slides de apresentação"
          >
            <div className="flex items-center gap-1.5">
              {SLIDES.map((s, idx) => {
                const active = idx === slideIndex;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-label={`Slide ${idx + 1} de ${SLIDES.length}`}
                    onClick={() => goToSlide(idx)}
                    className="flex min-h-[36px] items-center justify-center px-1"
                  >
                    <span
                      className="block h-2 rounded-full transition-all duration-200"
                      style={{
                        width: active ? '32px' : '10px',
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--border-strong)',
                      }}
                    />
                  </button>
                );
              })}
            </div>

            <span
              className="font-money text-xs font-bold"
              style={{ color: 'var(--text-muted)' }}
            >
              {slideIndex + 1} de {SLIDES.length}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {slideIndex > 0 && (
              <button
                type="button"
                onClick={() => goToSlide(slideIndex - 1)}
                className="app-btn-secondary flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-bold whitespace-nowrap"
              >
                <ArrowLeft size={17} aria-hidden="true" />
                Voltar
              </button>
            )}

            <button
              type="button"
              onClick={handlePrimaryAction}
              className="app-btn-primary flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold whitespace-nowrap"
            >
              <span>{isLastSlide ? 'Começar agora' : 'Avançar'}</span>
              <ArrowRight size={19} strokeWidth={2.5} aria-hidden="true" />
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

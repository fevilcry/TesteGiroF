import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Compass,
  Search,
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
import { PageHeaderBand } from './PageHeaderBand';

interface HelpTabProps {
  subTab: HelpSubTab;
  onChangeSubTab: (subTab: HelpSubTab) => void;
  onNavigate: (
    tab: TabId,
    subTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab | HelpSubTab
  ) => void;
  onStartGuidedTour: () => void;
}

const HELP_SUB_TABS: {
  id: HelpSubTab;
  label: string;
  Icon: typeof Compass;
}[] = [
  { id: 'start', label: 'Como usar', Icon: Compass },
  { id: 'glossary', label: 'Glossário', Icon: BookOpen },
];

type GlossaryCategory = 'all' | 'money' | 'goals' | 'app';

interface GlossaryEntry {
  id: string;
  term: string;
  aka?: string;
  category: Exclude<GlossaryCategory, 'all'>;
  categoryLabel: string;
  meaning: string;
  example: string;
  actionLabel?: string;
  actionTab?: TabId;
  actionSubTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab;
}

const GLOSSARY_FILTERS: { id: GlossaryCategory; label: string }[] = [
  { id: 'all', label: 'Todas' },
  { id: 'money', label: 'Dinheiro' },
  { id: 'goals', label: 'Metas' },
  { id: 'app', label: 'Aplicativo' },
];

const GLOSSARY_ITEMS: GlossaryEntry[] = [
  {
    id: 'bruto',
    term: 'Ganho Bruto (Total de ganhos)',
    aka: 'Total do dia',
    category: 'money',
    categoryLabel: 'Dinheiro',
    meaning:
      'É o total de ganhos no seu dia de trabalho antes de descontar os custos do trabalho.',
    example:
      'Exemplo: Você recebeu R$ 240 em vendas ou serviços e gastou R$ 50 para trabalhar. O ganho bruto foi R$ 240.',
    actionLabel: 'Anotar ganho',
    actionTab: 'launch',
    actionSubTab: 'deliveries',
  },
  {
    id: 'liquido',
    term: 'Lucro Líquido (O que sobrou)',
    aka: 'Dinheiro limpo',
    category: 'money',
    categoryLabel: 'Dinheiro',
    meaning:
      'É o dinheiro que realmente sobrou livre para você depois de tirar os custos do dia.',
    example:
      'Exemplo: Ganhos de R$ 240 e R$ 50 em custos. O que sobrou limpo foi R$ 190.',
    actionLabel: 'Ver resumo',
    actionTab: 'overview',
    actionSubTab: 'summary',
  },
  {
    id: 'dinheiro-na-mao',
    term: 'Dinheiro na Mão',
    aka: 'Saldo atual',
    category: 'money',
    categoryLabel: 'Dinheiro',
    meaning:
      'É quanto você tem disponível agora. O app soma o que você começou com o lucro dos ganhos e desconta contas pagas e gastos extras.',
    example:
      'Exemplo: Começou com R$ 100, sobrou R$ 300 na semana e pagou R$ 120 de luz. Dinheiro na mão: R$ 280.',
    actionLabel: 'Ver na Visão Geral',
    actionTab: 'overview',
    actionSubTab: 'summary',
  },
  {
    id: 'saldo-livre',
    term: 'O que sobra no mês',
    aka: 'Saldo livre projetado',
    category: 'money',
    categoryLabel: 'Dinheiro',
    meaning:
      'Mostra quanto sobra (ou falta) se você pagar hoje todas as contas fixas pendentes deste mês.',
    example:
      'Exemplo: Tem R$ 400 na mão e R$ 650 de contas para vencer. Falta fazer R$ 250 limpos para fechar o mês tranquilo.',
  },
  {
    id: 'recorrente',
    term: 'Lançamento Recorrente (Repetição)',
    aka: 'Semanal, Quinzenal ou Mensal',
    category: 'money',
    categoryLabel: 'Dinheiro',
    meaning:
      'Serve para contas, gastos ou ganhos que se repetem sempre (como aluguel semanal do veículo, internet mensal ou entrega fixa particular).',
    example:
      'Exemplo: Marque "Seguro" como Mensal. Quando tocar em "Marcar como pago", a próxima conta do mês seguinte já aparece pronta. Se quiser parar, toque em "Encerrar repetição".',
    actionLabel: 'Ver Contas Fixas',
    actionTab: 'launch',
    actionSubTab: 'bills',
  },
  {
    id: 'meta-dia',
    term: 'Meta de Hoje',
    aka: 'Meta bruta por dia',
    category: 'goals',
    categoryLabel: 'Metas',
    meaning:
      'É quanto você precisa receber hoje para pagar as contas do mês em dia e ainda cobrir o gasto diário.',
    example:
      'Exemplo: Precisa sobrar R$ 120 por dia e você tem R$ 50 de custos. Sua meta de hoje é R$ 170.',
    actionLabel: 'Ver metas',
    actionTab: 'overview',
    actionSubTab: 'goals',
  },
  {
    id: 'gasto-medio-diario',
    term: 'Gasto Médio do Dia',
    category: 'goals',
    categoryLabel: 'Metas',
    meaning:
      'É quanto você costuma gastar por dia de trabalho para operar. Use esse valor como atalho em Gastos.',
    example:
      'Exemplo: Se você deixou R$ 50 como padrão, basta tocar em "Usar gasto padrão" sem precisar digitar todo dia.',
    actionLabel: 'Ajustar na Rotina',
    actionTab: 'user',
    actionSubTab: 'routine',
  },
  {
    id: 'veiculo-apps',
    term: 'Veículo e Aplicativos',
    category: 'app',
    categoryLabel: 'Aplicativo',
    meaning:
      'Você escolhe se trabalha de Carro, Moto, Bike ou Caminhão e marca um ou vários aplicativos (Uber, 99, iFood, Rappi, Keeta, inDrive, Lalamove ou Particular).',
    example:
      'Exemplo: Quem trabalha de Moto pode marcar iFood, Rappi e Particular ao mesmo tempo.',
    actionLabel: 'Escolher veículo e apps',
    actionTab: 'user',
    actionSubTab: 'profile',
  },
  {
    id: 'rodizio',
    term: 'Aviso de Rodízio (Final da Placa)',
    category: 'app',
    categoryLabel: 'Aplicativo',
    meaning:
      'Em estados/cidades com rodízio (como São Paulo para Carro e Caminhão), o app avisa automaticamente no dia certo pelo último número da placa.',
    example:
      'Exemplo: Estado SP com carro placa final 3 avisa toda terça-feira. Quem trabalha de Bike não vê avisos de placa.',
    actionLabel: 'Ver no Perfil',
    actionTab: 'user',
    actionSubTab: 'profile',
  },
  {
    id: 'letra-maior',
    term: 'Letra Maior',
    category: 'app',
    categoryLabel: 'Aplicativo',
    meaning:
      'Aumenta textos, números em R$ e botões em todas as telas do aplicativo para deixar a leitura bem confortável.',
    example:
      'Exemplo: Ative "Letra Maior" em Configurações → Tela e Widget sempre que quiser tudo bem grande na tela.',
    actionLabel: 'Abrir Configurações',
    actionTab: 'settings',
    actionSubTab: 'screen',
  },
  {
    id: 'widget',
    term: 'Widget e Arquivo .apk (Android)',
    category: 'app',
    categoryLabel: 'Aplicativo',
    meaning:
      'O Widget cria um atalho direto na tela inicial do celular Android mostrando sua meta de hoje. O arquivo .apk é o instalador direto para Android.',
    example:
      'Exemplo: Antes de começar o turno de manhã, toque no atalho e veja na hora quanto precisa fazer hoje.',
    actionLabel: 'Ver na Tela e Widget',
    actionTab: 'settings',
    actionSubTab: 'screen',
  },
  {
    id: 'backup-json',
    term: 'Backup (Cópia de Segurança)',
    category: 'app',
    categoryLabel: 'Aplicativo',
    meaning:
      'Guarda uma cópia de todas as suas anotações em um arquivo. Como tudo fica salvo no celular, o backup protege seus dados se trocar de aparelho.',
    example:
      'Exemplo: Uma vez por mês, toque em "Salvar cópia" em Configurações → Backup e envie para você mesmo no WhatsApp.',
    actionLabel: 'Ir para Backup',
    actionTab: 'settings',
    actionSubTab: 'backup',
  },
];

const QUICK_FAQ: { id: string; question: string; answer: string }[] = [
  {
    id: 'faq-keyboard',
    question: 'Tenho dificuldade para digitar vírgula no celular. Como fazer?',
    answer:
      'Você não precisa digitar vírgula! Use os botões grandes (− e + ao lado do campo, ou +20, +50, +100, +200 abaixo) para ajustar o valor com toques simples.',
  },
  {
    id: 'faq-recurrence',
    question: 'Como funcionam os gastos e contas que se repetem todo mês ou semana?',
    answer:
      'Ao anotar um ganho, gasto extra ou conta fixa, escolha Semanal, Quinzenal ou Mensal. Quando pagar uma conta fixa recorrente, a próxima já é criada automaticamente. Para parar a repetição sem apagar o histórico, toque em "Encerrar repetição".',
  },
  {
    id: 'faq-forgot',
    question: 'Esqueci de anotar o trabalho de ontem. Posso anotar hoje?',
    answer:
      'Sim! Vá em Lançar → Ganhos, toque em "Ontem" perto da data e anote o valor normalmente. O aplicativo atualiza tudo sozinho.',
  },
  {
    id: 'faq-mix',
    question: 'Onde anoto combustível e alimentação do turno?',
    answer:
      'Abra Lançar → Gastos e selecione Gasto de trabalho. O valor é descontado do ganho líquido da data. Para manutenção, despesas pessoais e outros gastos, escolha a categoria correspondente.',
  },
  {
    id: 'faq-internet',
    question: 'Funciona sem internet? E se eu apagar algo sem querer?',
    answer:
      'Funciona normalmente sem internet — tudo fica salvo no seu celular. E antes de excluir qualquer anotação, o aplicativo sempre pede confirmação para evitar toques acidentais.',
  },
];

export function HelpTab({
  subTab,
  onChangeSubTab,
  onNavigate,
  onStartGuidedTour,
}: HelpTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [glossaryCategory, setGlossaryCategory] = useState<GlossaryCategory>('all');
  const [openFaqId, setOpenFaqId] = useState<string>('faq-keyboard');

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredGlossary = useMemo(() => {
    return GLOSSARY_ITEMS.filter((item) => {
      const matchesCategory =
        glossaryCategory === 'all' || item.category === glossaryCategory;
      if (!matchesCategory) return false;
      if (!normalizedQuery) return true;
      const haystack = `${item.term} ${item.aka ?? ''} ${item.meaning} ${item.example}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [glossaryCategory, normalizedQuery]);

  return (
    <div className="pb-4">
      <PageHeaderBand
        kicker="Passo a passo e dicionário simples"
        title="Ajuda"
      />

      <div className="mx-auto -mt-11 w-full max-w-5xl space-y-5 px-4 sm:-mt-14 sm:px-6">
        {/* 2 Clean, Spacious Sub-tabs overlapping the green header */}
        <div
          role="tablist"
          aria-label="Seções de ajuda"
          className="app-surface-lift grid grid-cols-2 gap-1.5 rounded-[20px] p-1.5"
        >
          {HELP_SUB_TABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onChangeSubTab(id)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3 text-sm font-bold transition-all whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={17} aria-hidden="true" className="shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

      {/* ==================== SUB-TAB 1: COMO USAR ==================== */}
      {subTab === 'start' && (
        <motion.div
          key="help-start"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-6"
        >
          {/* 4-step Quick Start */}
          <section className="app-surface rounded-3xl p-5 sm:p-6">
            <div className="space-y-1">
              <h2
                className="font-display text-lg font-bold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                Passo a passo fácil
              </h2>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Faça nessa ordem no primeiro dia. Depois, basta anotar seus ganhos ao parar de rodar.
              </p>
            </div>

            <ol className="mt-5 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {[
                {
                  num: '1',
                  title: 'Escolha seu ramo de atuação',
                  desc: 'Escolha entregas, serviços ou comércio. Se você usa veículo, ative a opção no perfil para configurar os avisos de rodízio.',
                  cta: 'Abrir Usuário',
                  tab: 'user' as TabId,
                  targetSub: 'profile' as UserSubTab,
                },
                {
                  num: '2',
                  title: 'Anote suas Contas Fixas do mês',
                  desc: 'Cadastre aluguel, seguro, luz ou outra conta recorrente. Você pode marcar como Mensal ou Semanal para não cadastrar de novo.',
                  cta: 'Contas Fixas',
                  tab: 'launch' as TabId,
                  targetSub: 'bills' as LaunchSubTab,
                },
                {
                  num: '3',
                  title: 'Anote o que ganhou no fim do dia',
                  desc: 'Use os botões rápidos (− / + ou +20, +50, +100) para colocar seus ganhos e toque em "Usar gasto padrão".',
                  cta: 'Anotar Ganho',
                  tab: 'launch' as TabId,
                  targetSub: 'deliveries' as LaunchSubTab,
                },
                {
                  num: '4',
                  title: 'Veja sua Meta de Hoje antes de sair',
                  desc: 'Na Visão Geral você vê na hora quanto precisa fazer hoje, quanto tem na mão e dicas práticas para o mês fechar no verde.',
                  cta: 'Ver Visão Geral',
                  tab: 'overview' as TabId,
                  targetSub: 'summary' as OverviewSubTab,
                },
              ].map((step) => (
                <li
                  key={step.num}
                  className="flex flex-col gap-3.5 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-start gap-3.5">
                    <span
                      className="font-money mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        color: 'var(--accent)',
                      }}
                    >
                      {step.num}
                    </span>
                    <div className="space-y-0.5">
                      <h3
                        className="text-sm font-bold sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {step.title}
                      </h3>
                      <p
                        className="text-sm leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {step.desc}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(step.tab, step.targetSub)}
                    className="app-btn-secondary inline-flex min-h-[46px] shrink-0 items-center justify-center gap-1.5 self-start rounded-xl px-4 text-sm font-bold whitespace-nowrap sm:self-center"
                  >
                    <span>{step.cta}</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
          </section>

          {/* Non-destructive Interactive Step-by-Step Tour Banner */}
          <section
            className="flex flex-col gap-3.5 rounded-3xl p-5 sm:flex-row sm:items-center sm:justify-between"
            style={{
              backgroundColor: 'var(--accent-soft)',
              border: '1px solid var(--accent-border)',
            }}
          >
            <div className="space-y-1">
              <h3
                className="text-base font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Quer ver onde preencher passo a passo?
              </h3>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                O guia destaca cada botão na tela com dicas rápidas, sem apagar nem alterar nada do que você já cadastrou.
              </p>
            </div>
            <button
              type="button"
              onClick={onStartGuidedTour}
              className="app-btn-primary inline-flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-bold whitespace-nowrap"
            >
              <Sparkles size={17} aria-hidden="true" />
              <span>Iniciar guia passo a passo</span>
            </button>
          </section>

          {/* Practical Everyday Questions (FAQ) */}
          <section className="app-surface rounded-3xl p-5 sm:p-6">
            <h2
              className="font-display text-lg font-bold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Dúvidas comuns
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Toque na pergunta para ver a resposta curta.
            </p>

            <div className="mt-4 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {QUICK_FAQ.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <div
                    key={faq.id}
                    className="py-1"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? '' : faq.id)}
                      aria-expanded={isOpen}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 py-3 text-left"
                    >
                      <span
                        className="text-sm font-bold sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {faq.question}
                      </span>
                      <ChevronDown
                        size={19}
                        aria-hidden="true"
                        className="shrink-0 transition-transform duration-150"
                        style={{
                          color: 'var(--text-muted)',
                          transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        }}
                      />
                    </button>
                    {isOpen && (
                      <p
                        className="pb-3.5 pr-4 text-sm leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {faq.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </motion.div>
      )}

      {/* ==================== SUB-TAB 2: GLOSSÁRIO ==================== */}
      {subTab === 'glossary' && (
        <motion.div
          key="help-glossary"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="space-y-5"
        >
          {/* Search & Category Filter */}
          <section className="app-surface space-y-4 rounded-3xl p-5 sm:p-6">
            <div className="space-y-1">
              <h2
                className="font-display text-lg font-bold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                Dicionário do aplicativo
              </h2>
              <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                Viu alguma palavra diferente? Busque aqui para ver a explicação simples.
              </p>
            </div>

            <div className="relative">
              <Search
                size={19}
                aria-hidden="true"
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar palavra... ex: recorrente, bruto, rodízio, backup"
                aria-label="Buscar palavra no glossário"
                className="app-input min-h-[52px] w-full rounded-2xl pl-11 pr-12 text-base"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Limpar busca"
                  className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-xl"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={18} aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              role="group"
              aria-label="Filtrar termos por assunto"
              className="grid grid-cols-4 gap-1.5 rounded-2xl p-1"
              style={{ backgroundColor: 'var(--bg-surface-2)' }}
            >
              {GLOSSARY_FILTERS.map((f) => {
                const active = glossaryCategory === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setGlossaryCategory(f.id)}
                    className="min-h-[44px] rounded-xl px-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--accent)' : 'var(--text-secondary)',
                      boxShadow: active ? 'var(--shadow-card)' : 'none',
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </section>

          {filteredGlossary.length === 0 ? (
            <section className="app-surface rounded-3xl p-6 text-center">
              <p className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Nenhuma palavra encontrada para &ldquo;{searchQuery}&rdquo;.
              </p>
              <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Tente buscar por recorrente, bruto, líquido, meta ou backup.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setGlossaryCategory('all');
                }}
                className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-xl px-5 text-sm font-bold whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent)',
                }}
              >
                Mostrar todas as palavras
              </button>
            </section>
          ) : (
            <section className="app-surface rounded-3xl p-5 sm:p-6">
              <p className="mb-3 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                Mostrando <span className="font-money font-bold">{filteredGlossary.length}</span>{' '}
                {filteredGlossary.length === 1 ? 'termo explicado' : 'termos explicados'}
              </p>

              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredGlossary.map((entry) => (
                  <article
                    key={entry.id}
                    className="space-y-2.5 py-5 first:pt-1 last:pb-1"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                      <h3
                        className="text-base font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {entry.term}
                      </h3>
                      <span
                        className="text-xs font-semibold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {entry.aka ? `${entry.aka} · ${entry.categoryLabel}` : entry.categoryLabel}
                      </span>
                    </div>

                    <p
                      className="text-sm leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {entry.meaning}
                    </p>

                    <p
                      className="rounded-2xl px-4 py-3 text-sm leading-relaxed"
                      style={{
                        backgroundColor: 'var(--bg-surface-2)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {entry.example}
                    </p>

                    {entry.actionLabel && entry.actionTab && (
                      <button
                        type="button"
                        onClick={() => onNavigate(entry.actionTab!, entry.actionSubTab)}
                        className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-bold whitespace-nowrap hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        <span>{entry.actionLabel}</span>
                        <ArrowRight size={15} aria-hidden="true" />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            </section>
          )}
        </motion.div>
      )}
      </div>
    </div>
  );
}

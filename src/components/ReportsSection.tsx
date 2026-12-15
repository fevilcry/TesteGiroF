import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Fuel,
  Image as ImageIcon,
  PartyPopper,
  Receipt,
  Share2,
  Smartphone,
  Sparkles,
  Tag,
  TrendingUp,
  Upload,
  User,
  Utensils,
  Wrench,
} from 'lucide-react';
import type {
  AppData,
  FinancialSummary,
  LaunchSubTab,
  OverviewSubTab,
  SettingsSubTab,
  TabId,
  UserSubTab,
} from '../types/app';
import {
  buildPeriodReportSnapshot,
  downloadSpreadsheetCSV,
  downloadTextReport,
  generateAIReadyTextReport,
  renderSummaryImageDataUrl,
  shareOrDownloadSummaryImage,
  type CategoryBreakdownItem,
  type ExportScope,
} from '../utils/exportData';
import { formatBRL, parseISODate, shiftMonth } from '../utils/format';
import { OFFLINE_MESSAGES } from '../utils/network';

interface ReportsSectionProps {
  data: AppData;
  summary: FinancialSummary;
  onNavigate: (
    tab: TabId,
    subTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab
  ) => void;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

type ReportInnerTab = 'categories' | 'balance' | 'export';
type CategoryDirection = 'expenses' | 'incomes';

function formatShortMonthLabel(iso: string): string {
  const d = parseISODate(iso);
  const raw = new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(d);
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function getCategoryIcon(label: string) {
  switch (label) {
    case 'Gasto':
    case 'Combustível':
      return Fuel;
    case 'Contas Fixas':
      return Receipt;
    case 'Alimentação':
      return Utensils;
    case 'Manutenção Moto/Carro':
      return Wrench;
    case 'Assinaturas':
      return Smartphone;
    case 'Lazer':
      return PartyPopper;
    case 'Pessoal':
      return User;
    default:
      return Tag;
  }
}

function CategoryDonutChart({
  items,
  total,
  centerLabel,
}: {
  items: CategoryBreakdownItem[];
  total: number;
  centerLabel: string;
}) {
  const size = 210;
  const strokeWidth = 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const positive = items.filter((i) => i.amount > 0);
  let cumulative = 0;

  const slices = positive.map((item) => {
    const fraction = total > 0 ? item.amount / total : 0;
    const gap = positive.length > 1 ? 4 : 0;
    const dashLength = Math.max(2, fraction * circumference - gap);
    const offset = -cumulative * circumference;
    cumulative += fraction;
    return {
      ...item,
      dashLength,
      offset,
    };
  });

  return (
    <div className="relative mx-auto flex items-center justify-center py-2">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        role="img"
        aria-label={`${centerLabel}: ${formatBRL(total)}`}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-subtle)"
          strokeWidth={strokeWidth}
        />
        {slices.map((s) => (
          <circle
            key={s.id}
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={s.color}
            strokeWidth={strokeWidth}
            strokeDasharray={`${s.dashLength} ${circumference}`}
            strokeDashoffset={s.offset}
            style={{
              transition:
                'stroke-dasharray 300ms cubic-bezier(0.16, 1, 0.3, 1), stroke-dashoffset 300ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          />
        ))}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          {centerLabel}
        </span>
        <span
          className="font-money mt-0.5 text-xl font-extrabold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          {formatBRL(total)}
        </span>
      </div>
    </div>
  );
}

export function ReportsSection({
  data,
  summary,
  onNavigate,
  onNotify,
}: ReportsSectionProps) {
  const [monthOffset, setMonthOffset] = useState(0);
  const [innerTab, setInnerTab] = useState<ReportInnerTab>('categories');
  const [direction, setDirection] = useState<CategoryDirection>('expenses');
  const [exportScope, setExportScope] = useState<ExportScope>('month');
  const [includeAIPrompt, setIncludeAIPrompt] = useState(true);
  const [copiedText, setCopiedText] = useState(false);
  const [showTextPreview, setShowTextPreview] = useState(false);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);

  const currentMonthIso = useMemo(
    () => shiftMonth(summary.referenceDate, monthOffset),
    [summary.referenceDate, monthOffset]
  );
  const prevMonthIso = useMemo(
    () => shiftMonth(summary.referenceDate, monthOffset - 1),
    [summary.referenceDate, monthOffset]
  );
  const nextMonthIso = useMemo(
    () => shiftMonth(summary.referenceDate, monthOffset + 1),
    [summary.referenceDate, monthOffset]
  );

  const monthSnapshot = useMemo(
    () => buildPeriodReportSnapshot(data, currentMonthIso, 'month'),
    [data, currentMonthIso]
  );

  const exportSnapshot = useMemo(
    () => buildPeriodReportSnapshot(data, currentMonthIso, exportScope),
    [data, currentMonthIso, exportScope]
  );

  const exportText = useMemo(
    () => generateAIReadyTextReport(data, summary, exportSnapshot, includeAIPrompt),
    [data, summary, exportSnapshot, includeAIPrompt]
  );

  const currentYear = currentMonthIso.slice(0, 4);
  const refYear = summary.referenceDate.slice(0, 4);

  const activeCategoryItems =
    direction === 'expenses'
      ? monthSnapshot.expenseCategories
      : monthSnapshot.incomeSources;
  const activeCategoryTotal =
    direction === 'expenses'
      ? monthSnapshot.totalOutflows
      : monthSnapshot.totalGross;

  const handleExportCSV = () => {
    downloadSpreadsheetCSV(data, summary, exportSnapshot);
    onNotify(`Planilha de ${exportSnapshot.scopeLabel} baixada!`, 'success');
  };

  const handleGenerateImage = async (action: 'preview' | 'download' | 'share') => {
    const dataUrl = renderSummaryImageDataUrl(data, summary, exportSnapshot);
    if (!dataUrl) {
      onNotify('Não foi possível gerar a imagem agora.', 'error');
      return;
    }
    setImagePreviewUrl(dataUrl);

    if (action === 'preview') return;

    const result = await shareOrDownloadSummaryImage(
      dataUrl,
      exportSnapshot.periodSlug,
      exportSnapshot.scopeLabel,
      action
    );
    if (result === 'downloaded-offline') {
      onNotify(OFFLINE_MESSAGES.shareOnline, 'info');
    } else {
      onNotify(
        result === 'shared'
          ? 'Foto resumo pronta para compartilhar!'
          : 'Foto resumo baixada no aparelho!',
        'success'
      );
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(exportText);
      setCopiedText(true);
      onNotify('Texto copiado! Agora é só colar no WhatsApp ou na sua IA.', 'success');
      window.setTimeout(() => setCopiedText(false), 2600);
    } catch {
      setShowTextPreview(true);
      onNotify('Toque no texto abaixo para selecionar e copiar.', 'info');
    }
  };

  const handleDownloadText = () => {
    downloadTextReport(exportText, exportSnapshot.periodSlug);
    onNotify('Resumo em texto (.txt) baixado!', 'success');
  };

  return (
    <motion.div
      key="overview-reports"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4 sm:space-y-5"
    >
      {/* Reference-style Clean Month Navigator + Underline Sub-Tabs Card */}
      <section className="app-surface rounded-[22px] overflow-hidden">
        {/* Month Strip: < Setembro   [ Outubro ]   Novembro > */}
        <div className="flex items-center justify-between gap-2 px-3 py-3.5 sm:px-5">
          <button
            type="button"
            onClick={() => {
              setMonthOffset((m) => m - 1);
              setImagePreviewUrl(null);
            }}
            aria-label={`Ver ${formatShortMonthLabel(prevMonthIso)}`}
            className="flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-semibold transition-opacity hover:opacity-80 sm:px-3 sm:text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            <ChevronLeft size={18} aria-hidden="true" />
            <span className="truncate max-w-[78px] sm:max-w-none">
              {formatShortMonthLabel(prevMonthIso)}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMonthOffset(0);
              setImagePreviewUrl(null);
            }}
            title="Voltar para o mês atual"
            className="min-h-[42px] rounded-full px-5 text-sm font-extrabold transition-colors sm:text-base whitespace-nowrap"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {formatShortMonthLabel(currentMonthIso)}
            {currentYear !== refYear ? ` ${currentYear}` : ''}
          </button>

          <button
            type="button"
            onClick={() => {
              setMonthOffset((m) => m + 1);
              setImagePreviewUrl(null);
            }}
            aria-label={`Ver ${formatShortMonthLabel(nextMonthIso)}`}
            className="flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-xs font-semibold transition-opacity hover:opacity-80 sm:px-3 sm:text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="truncate max-w-[78px] sm:max-w-none">
              {formatShortMonthLabel(nextMonthIso)}
            </span>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Clean Underline Tabs: Categorias | Balanço | Exportar */}
        <div
          role="tablist"
          aria-label="Tipo de relatório"
          className="grid grid-cols-3"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          {(
            [
              { id: 'categories', label: 'Categorias' },
              { id: 'balance', label: 'Balanço' },
              { id: 'export', label: 'Exportar' },
            ] as { id: ReportInnerTab; label: string }[]
          ).map((tab) => {
            const active = innerTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setInnerTab(tab.id)}
                className="relative flex min-h-[48px] items-center justify-center px-2 text-sm font-bold transition-colors whitespace-nowrap"
                style={{
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-4 right-4 h-[3px] rounded-t-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* ================= INNER TAB 1: CATEGORIAS (Reference Donut + Percentage List) ================= */}
      {innerTab === 'categories' && (
        <section className="app-surface rounded-[22px] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                {direction === 'expenses' ? 'Despesas' : 'Ganhos por aplicativo'}
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                {monthSnapshot.scopeLabel}
              </p>
            </div>

            <div
              className="flex items-center rounded-xl p-1"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setDirection('expenses')}
                className="min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor:
                    direction === 'expenses' ? 'var(--bg-surface)' : 'transparent',
                  color:
                    direction === 'expenses'
                      ? 'var(--text-primary)'
                      : 'var(--text-muted)',
                  boxShadow: direction === 'expenses' ? 'var(--shadow-card)' : 'none',
                }}
              >
                Despesas
              </button>
              <button
                type="button"
                onClick={() => setDirection('incomes')}
                className="min-h-[38px] rounded-lg px-3.5 text-xs font-bold transition-colors whitespace-nowrap"
                style={{
                  backgroundColor:
                    direction === 'incomes' ? 'var(--bg-surface)' : 'transparent',
                  color:
                    direction === 'incomes' ? 'var(--accent)' : 'var(--text-muted)',
                  boxShadow: direction === 'incomes' ? 'var(--shadow-card)' : 'none',
                }}
              >
                Ganhos
              </button>
            </div>
          </div>

          <div className="mt-4">
            <CategoryDonutChart
              items={activeCategoryItems}
              total={activeCategoryTotal}
              centerLabel={direction === 'expenses' ? 'Total despesas' : 'Total ganhos'}
            />
          </div>

          {activeCategoryItems.length === 0 ? (
            <div
              className="mt-5 rounded-2xl p-6 text-center"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px dashed var(--border-strong)',
              }}
            >
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Sem {direction === 'expenses' ? 'despesas' : 'ganhos'} em{' '}
                {monthSnapshot.scopeLabel}
              </p>
              <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                Anote manualmente ou importe seu extrato bancário para ver o gráfico por categoria.
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('launch', 'deliveries')}
                  className="app-btn-primary min-h-[44px] rounded-xl px-4 text-xs sm:text-sm font-bold whitespace-nowrap"
                >
                  Anotar lançamento
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('launch', 'import')}
                  className="app-btn-outline-accent inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-bold whitespace-nowrap"
                >
                  <Upload size={15} aria-hidden="true" />
                  Importar extrato
                </button>
              </div>
            </div>
          ) : (
            <div
              className="mt-5 divide-y"
              style={{
                borderTop: '1px solid var(--border-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {activeCategoryItems.map((cat) => {
                const Icon =
                  direction === 'incomes' ? TrendingUp : getCategoryIcon(cat.label);
                return (
                  <div
                    key={cat.id}
                    className="flex min-h-[68px] items-center gap-3.5 py-3"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white"
                      style={{ backgroundColor: cat.color }}
                    >
                      <Icon size={20} strokeWidth={2.2} />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-sm font-bold sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {cat.label}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {cat.count}{' '}
                        {cat.count === 1 ? 'lançamento' : 'lançamentos'}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p
                        className="font-money text-sm font-extrabold sm:text-base"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {formatBRL(cat.amount)}
                      </p>
                      <p
                        className="font-money text-xs font-semibold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {cat.pct.toFixed(1).replace('.', ',')}%
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Quick Bottom Actions */}
          <div
            className="mt-5 grid grid-cols-1 gap-2.5 pt-4 sm:grid-cols-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => onNavigate('launch', 'import')}
              className="app-btn-secondary flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold whitespace-nowrap"
            >
              <Upload size={17} aria-hidden="true" />
              <span>Importar extrato bancário</span>
            </button>
            <button
              type="button"
              onClick={() => setInnerTab('export')}
              className="app-btn-outline-accent flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold whitespace-nowrap"
            >
              <Download size={17} aria-hidden="true" />
              <span>Exportar ganhos e gastos</span>
            </button>
          </div>
        </section>
      )}

      {/* ================= INNER TAB 2: BALANÇO ================= */}
      {innerTab === 'balance' && (
        <section className="app-surface rounded-[22px] p-5 sm:p-6 space-y-5">
          <div>
            <h2
              className="text-base font-bold sm:text-lg"
              style={{ color: 'var(--text-primary)' }}
            >
              Balanço de {monthSnapshot.scopeLabel}
            </h2>
            <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              Comparativo direto entre todos os ganhos e tudo o que saiu no mês.
            </p>
          </div>

          {/* 3-Metric Strip */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div
              className="rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--success-soft)',
                border: '1px solid var(--success-border)',
              }}
            >
              <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Total de entradas
              </span>
              <span
                className="font-money mt-1 block text-xl font-extrabold"
                style={{ color: 'var(--success)' }}
              >
                {formatBRL(monthSnapshot.totalGross)}
              </span>
            </div>

            <div
              className="rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--warning-soft)',
                border: '1px solid var(--warning-border)',
              }}
            >
              <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Total de saídas
              </span>
              <span
                className="font-money mt-1 block text-xl font-extrabold"
                style={{ color: 'var(--warning)' }}
              >
                {formatBRL(monthSnapshot.totalOutflows)}
              </span>
            </div>

            <div
              className="rounded-2xl p-4"
              style={{
                backgroundColor:
                  monthSnapshot.netResult < 0
                    ? 'var(--danger-soft)'
                    : 'var(--bg-surface-elevated)',
                border: `1px solid ${
                  monthSnapshot.netResult < 0
                    ? 'var(--danger-border)'
                    : 'var(--border-subtle)'
                }`,
              }}
            >
              <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Resultado do mês
              </span>
              <span
                className="font-money mt-1 block text-xl font-extrabold"
                style={{
                  color:
                    monthSnapshot.netResult < 0 ? 'var(--danger)' : 'var(--success)',
                }}
              >
                {formatBRL(monthSnapshot.netResult)}
              </span>
            </div>
          </div>

          {/* Detailed breakdown lines */}
          <div
            className="divide-y text-sm"
            style={{
              borderTop: '1px solid var(--border-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between py-3">
              <span style={{ color: 'var(--text-secondary)' }}>
                Ganhos anotados ({monthSnapshot.deliveries.length})
              </span>
              <span className="font-money font-bold" style={{ color: 'var(--success)' }}>
                +{formatBRL(monthSnapshot.totalGross)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span style={{ color: 'var(--text-secondary)' }}>
                Gasto do dia
              </span>
              <span className="font-money font-bold" style={{ color: 'var(--warning)' }}>
                −{formatBRL(monthSnapshot.totalStreetExpenses)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span style={{ color: 'var(--text-secondary)' }}>
                Gastos extras ({monthSnapshot.extras.length})
              </span>
              <span className="font-money font-bold" style={{ color: 'var(--warning)' }}>
                −{formatBRL(monthSnapshot.totalExtras)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span style={{ color: 'var(--text-secondary)' }}>
                Contas fixas pagas ({monthSnapshot.paidBills.length})
              </span>
              <span className="font-money font-bold" style={{ color: 'var(--info)' }}>
                −{formatBRL(monthSnapshot.totalPaidBills)}
              </span>
            </div>
          </div>
        </section>
      )}

      {/* ================= INNER TAB 3: EXPORTAR (Planilha, Foto ou Texto) ================= */}
      {innerTab === 'export' && (
        <div className="space-y-4">
          {/* Scope Selector */}
          <section className="app-surface rounded-[22px] p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Exportar ganhos e gastos
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Escolha o período e o formato que preferir: Planilha, Foto ou Texto.
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-1 rounded-xl p-1 shrink-0"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportScope('month');
                    setImagePreviewUrl(null);
                  }}
                  className="min-h-[40px] rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors"
                  style={{
                    backgroundColor:
                      exportScope === 'month' ? 'var(--accent)' : 'transparent',
                    color:
                      exportScope === 'month'
                        ? 'var(--accent-fg)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {formatShortMonthLabel(currentMonthIso)}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setExportScope('all');
                    setImagePreviewUrl(null);
                  }}
                  className="min-h-[40px] rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors"
                  style={{
                    backgroundColor:
                      exportScope === 'all' ? 'var(--accent)' : 'transparent',
                    color:
                      exportScope === 'all'
                        ? 'var(--accent-fg)'
                        : 'var(--text-secondary)',
                  }}
                >
                  Tudo (Geral)
                </button>
              </div>
            </div>

            <div
              className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span>
                Período: <strong style={{ color: 'var(--text-primary)' }}>{exportSnapshot.scopeLabel}</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Entradas:{' '}
                <strong className="font-money" style={{ color: 'var(--success)' }}>
                  {formatBRL(exportSnapshot.totalGross)}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Saídas:{' '}
                <strong className="font-money" style={{ color: 'var(--warning)' }}>
                  {formatBRL(exportSnapshot.totalOutflows)}
                </strong>
              </span>
            </div>
          </section>

          {/* 3 Export Format Cards */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* 1. Planilha CSV/Excel */}
            <section className="app-surface flex flex-col justify-between rounded-[22px] p-5">
              <div>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: 'var(--success-soft)',
                      color: 'var(--success)',
                    }}
                  >
                    <FileSpreadsheet size={21} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      Planilha (Excel / CSV)
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Abre direto no Excel ou Planilhas Google
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Lista completa com data, tipo, descrição, categoria, entrada, saída e lucro líquido já formatados em R$.
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportCSV}
                className="app-btn-primary mt-5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold whitespace-nowrap"
              >
                <Download size={17} aria-hidden="true" />
                <span>Baixar planilha (.csv)</span>
              </button>
            </section>

            {/* 2. Foto Resumo (PNG) */}
            <section className="app-surface flex flex-col justify-between rounded-[22px] p-5">
              <div>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: 'var(--info-soft)',
                      color: 'var(--info)',
                    }}
                  >
                    <ImageIcon size={21} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      Foto resumo (Imagem)
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Cartão visual pronto para salvar ou enviar
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Gera uma imagem limpa com seu saldo, ganhos, saídas, gráfico de rosca e principais categorias.
                </p>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleGenerateImage('download')}
                  className="app-btn-primary flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-bold whitespace-nowrap"
                >
                  <Download size={16} aria-hidden="true" />
                  <span>Baixar foto</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleGenerateImage('share')}
                  className="app-btn-outline-accent flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-bold whitespace-nowrap"
                >
                  <Share2 size={16} aria-hidden="true" />
                  <span>Compartilhar</span>
                </button>
              </div>
            </section>

            {/* 3. Texto organizado para analisar ou colar em IA */}
            <section className="app-surface flex flex-col justify-between rounded-[22px] p-5">
              <div>
                <div className="flex items-center gap-3">
                  <span
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: 'var(--warning-soft)',
                      color: 'var(--warning)',
                    }}
                  >
                    <FileText size={21} />
                  </span>
                  <div>
                    <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      Texto pronto (para IA)
                    </h3>
                    <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      Copie e cole em qualquer IA ou WhatsApp
                    </p>
                  </div>
                </div>
                <p className="mt-3 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Resumo organizado com categorias e lançamentos pronto para pedir análise financeira e dicas de economia.
                </p>

                <label className="mt-3 flex min-h-[38px] cursor-pointer items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={includeAIPrompt}
                    onChange={(e) => setIncludeAIPrompt(e.target.checked)}
                    className="h-4 w-4 accent-[#0ea340]"
                  />
                  <span>Incluir pergunta pronta para pedir dicas à IA</span>
                </label>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyText}
                  className="app-btn-primary flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-bold whitespace-nowrap"
                >
                  {copiedText ? (
                    <>
                      <Check size={16} aria-hidden="true" />
                      <span>Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy size={16} aria-hidden="true" />
                      <span>Copiar texto</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadText}
                  className="app-btn-outline-accent flex min-h-[50px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-bold whitespace-nowrap"
                >
                  <Download size={16} aria-hidden="true" />
                  <span>Baixar .txt</span>
                </button>
              </div>
            </section>
          </div>

          {/* Optional Live Preview for Generated Image */}
          {imagePreviewUrl && (
            <section className="app-surface rounded-[22px] p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-bold sm:text-base" style={{ color: 'var(--text-primary)' }}>
                  Prévia da foto resumo gerada
                </h3>
                <button
                  type="button"
                  onClick={() => setImagePreviewUrl(null)}
                  className="min-h-[36px] text-xs font-bold hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Fechar prévia
                </button>
              </div>
              <div className="mt-3 flex justify-center">
                <img
                  src={imagePreviewUrl}
                  alt={`Resumo financeiro ${exportSnapshot.scopeLabel}`}
                  className="max-h-[460px] w-auto rounded-2xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                />
              </div>
            </section>
          )}

          {/* Expandable Text Preview */}
          <section className="app-surface rounded-[22px] p-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Sparkles size={17} style={{ color: 'var(--accent)' }} aria-hidden="true" />
                <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Ver prévia do texto para IA
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowTextPreview((v) => !v)}
                className="min-h-[38px] text-xs font-bold hover:underline whitespace-nowrap"
                style={{ color: 'var(--accent)' }}
              >
                {showTextPreview ? 'Ocultar texto' : 'Mostrar texto'}
              </button>
            </div>
            {showTextPreview && (
              <textarea
                readOnly
                rows={12}
                value={exportText}
                onFocus={(e) => e.target.select()}
                className="app-input mt-3 w-full rounded-2xl p-3.5 text-xs leading-relaxed font-mono"
              />
            )}
          </section>
        </div>
      )}
    </motion.div>
  );
}

import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Info,
  Loader2,
  Upload,
} from 'lucide-react';
import type {
  ExpenseCategory,
  VehicleType,
  WorkPlatform,
} from '../types/app';
import {
  parseBankStatement,
  type ImportedTransactionKind,
  type ParsedStatementItem,
} from '../utils/bankStatement';
import { EXPENSE_CATEGORIES, formatBRL, formatDateBR } from '../utils/format';
import { extractTextFromPdfFile } from '../utils/pdfStatement';
import { getPlatformsForVehicle } from '../utils/platforms';

interface BankImportFlowProps {
  vehicleTools?: boolean;
  referenceDate: string;
  vehicle: VehicleType;
  onConfirmImport: (items: ParsedStatementItem[]) => {
    incomesCount: number;
    expensesCount: number;
    billsCount: number;
  };
  onGoToReports: () => void;
}

type ImportStep = 'upload' | 'review' | 'done';
type ReviewFilter = 'all' | 'income' | 'expense' | 'transfers';

export function BankImportFlow({
  referenceDate,
  vehicle,
  vehicleTools = true,
  onConfirmImport,
  onGoToReports,
}: BankImportFlowProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [step, setStep] = useState<ImportStep>('upload');
  const [sourceLabel, setSourceLabel] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);
  const [items, setItems] = useState<ParsedStatementItem[]>([]);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [importResult, setImportResult] = useState<{
    incomesCount: number;
    expensesCount: number;
    billsCount: number;
  } | null>(null);
  const [readingFile, setReadingFile] = useState(false);

  const vehiclePlatforms = useMemo(() => getPlatformsForVehicle(vehicle), [vehicle]);

  const runParser = (raw: string, label: string) => {
    setParseError(null);
    const result = parseBankStatement(raw, referenceDate);
    if (result.items.length === 0) {
      setParseError(
        'Não encontramos lançamentos com data e valor nesse arquivo. Tente enviar um extrato PDF, CSV, OFX ou TXT exportado direto do aplicativo do banco.'
      );
      return;
    }
    setItems(result.items);
    setSourceLabel(label);
    setReviewFilter('all');
    setStep('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParseError(null);
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');

    if (isPdf) {
      setReadingFile(true);
      try {
        const extracted = await extractTextFromPdfFile(file);
        if (!extracted.trim()) {
          setParseError(
            'Não foi possível ler texto desse PDF (ele pode ser uma imagem escaneada). Exporte o extrato em PDF pesquisável, CSV ou OFX no app do banco.'
          );
          return;
        }
        runParser(extracted, file.name);
      } catch {
        setParseError(
          'Não foi possível abrir esse arquivo PDF. Confira se ele não está protegido por senha ou tente exportar em CSV/OFX.'
        );
      } finally {
        setReadingFile(false);
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        runParser(reader.result, file.name);
      }
    };
    reader.onerror = () => {
      setParseError('Não foi possível ler o arquivo selecionado.');
    };
    reader.readAsText(file);
  };

  const updateItem = (id: string, patch: Partial<ParsedStatementItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  };

  const stats = useMemo(() => {
    const selected = items.filter((i) => i.selected);
    const incomeTotal = selected
      .filter((i) => i.kind === 'income')
      .reduce((acc, i) => acc + i.amount, 0);
    const expenseTotal = selected
      .filter((i) => i.kind !== 'income')
      .reduce((acc, i) => acc + i.amount, 0);
    const transfersCount = items.filter((i) => i.isInternalTransfer).length;

    return {
      totalCount: items.length,
      selectedCount: selected.length,
      incomeTotal,
      expenseTotal,
      transfersCount,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    if (reviewFilter === 'income') return items.filter((i) => i.kind === 'income');
    if (reviewFilter === 'expense') return items.filter((i) => i.kind !== 'income');
    if (reviewFilter === 'transfers') return items.filter((i) => i.isInternalTransfer);
    return items;
  }, [items, reviewFilter]);

  const handleConfirm = () => {
    const selected = items.filter((i) => i.selected);
    if (selected.length === 0) return;
    const res = onConfirmImport(selected);
    setImportResult(res);
    setStep('done');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResetFlow = () => {
    setStep('upload');
    setItems([]);
    setSourceLabel('');
    setParseError(null);
    setImportResult(null);
  };

  return (
    <motion.div
      key={`bank-import-${step}`}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
      className="space-y-4 sm:space-y-5"
    >
      {/* Clean 3-Step Indicator (Zero-pill typography) */}
      <div className="app-surface flex flex-wrap items-center justify-between gap-2 rounded-[20px] px-4 py-3 text-xs sm:text-sm">
        <div className="flex items-center gap-2 font-bold">
          <span
            style={{
              color: step === 'upload' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            1. Enviar extrato
          </span>
          <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
            ·
          </span>
          <span
            style={{
              color: step === 'review' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            2. Conferir itens
          </span>
          <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
            ·
          </span>
          <span
            style={{
              color: step === 'done' ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            3. Salvo no caixa
          </span>
        </div>
        {sourceLabel && step === 'review' && (
          <span className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
            {sourceLabel}
          </span>
        )}
      </div>

      {/* ================= STEP 1: UPLOAD FILE ================= */}
      {step === 'upload' && (
        <div className="space-y-4">
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,.csv,.ofx,.qfx,.txt,application/pdf,text/csv,text/plain"
            onChange={(e) => { void handleFileChange(e); }}
            className="hidden"
          />

          {/* Main Reference-style Clean Step Card */}
          <section className="app-surface rounded-[22px] p-5 sm:p-6">
            <h2
              className="text-lg font-bold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Importar extrato do banco
            </h2>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              O aplicativo lê automaticamente o que é ganho e o que é gasto, sugere categorias e deixa você conferir tudo antes de salvar.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-3.5">
              {/* Upload File (PDF / CSV / OFX / TXT) */}
              <button
                type="button"
                disabled={readingFile}
                onClick={() => fileInputRef.current?.click()}
                className="flex min-h-[112px] items-start gap-3.5 rounded-2xl p-4 text-left transition-all active:scale-[0.99] disabled:opacity-70"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1.5px solid var(--accent)',
                }}
              >
                <span
                  aria-hidden="true"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-fg)',
                  }}
                >
                  {readingFile ? (
                    <Loader2 size={21} className="animate-spin" />
                  ) : (
                    <Upload size={21} />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold sm:text-base" style={{ color: 'var(--text-primary)' }}>
                    {readingFile ? 'Lendo arquivo do banco...' : 'Enviar arquivo do banco'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Aceita arquivos <strong>PDF</strong>, <strong>CSV</strong>, <strong>OFX</strong> ou <strong>TXT</strong> exportados do Nubank, Itaú, Inter, BB, Caixa, Bradesco, Santander e outros.
                  </p>
                </div>
              </button>
            </div>

            {parseError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-2xl p-3.5 text-xs sm:text-sm font-semibold"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  border: '1px solid var(--danger-border)',
                  color: 'var(--danger)',
                }}
              >
                <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{parseError}</span>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================= STEP 2: REVIEW & EDIT BEFORE SAVING ================= */}
      {step === 'review' && (
        <div className="space-y-4">
          {/* Top Review Summary Card */}
          <section className="app-surface rounded-[22px] p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Conferência antes de salvar
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Desmarque o que não quiser importar (como transferências para sua reserva) e ajuste categorias se precisar.
                </p>
              </div>
              <button
                type="button"
                onClick={handleResetFlow}
                className="app-btn-secondary inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap"
              >
                <ArrowLeft size={14} aria-hidden="true" />
                Trocar extrato
              </button>
            </div>

            {/* Live Totals Strip */}
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div
                className="rounded-2xl p-3.5"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  border: '1px solid var(--success-border)',
                }}
              >
                <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Entradas marcadas
                </span>
                <span className="font-money mt-0.5 block text-lg font-extrabold" style={{ color: 'var(--success)' }}>
                  +{formatBRL(stats.incomeTotal)}
                </span>
              </div>
              <div
                className="rounded-2xl p-3.5"
                style={{
                  backgroundColor: 'var(--warning-soft)',
                  border: '1px solid var(--warning-border)',
                }}
              >
                <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Saídas marcadas
                </span>
                <span className="font-money mt-0.5 block text-lg font-extrabold" style={{ color: 'var(--warning)' }}>
                  −{formatBRL(stats.expenseTotal)}
                </span>
              </div>
              <div
                className="rounded-2xl p-3.5"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Itens selecionados
                </span>
                <span className="font-money mt-0.5 block text-lg font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {stats.selectedCount} de {stats.totalCount}
                </span>
              </div>
            </div>

            {/* Notice if internal transfers were auto-unchecked */}
            {stats.transfersCount > 0 && (
              <div
                className="mt-3.5 flex items-start gap-2.5 rounded-2xl p-3.5 text-xs sm:text-sm"
                style={{
                  backgroundColor: 'var(--info-soft)',
                  border: '1px solid var(--info-border)',
                  color: 'var(--text-primary)',
                }}
              >
                <Info size={18} className="mt-0.5 shrink-0" style={{ color: 'var(--info)' }} aria-hidden="true" />
                <span>
                  Detectamos <strong>{stats.transfersCount}</strong>{' '}
                  {stats.transfersCount === 1
                    ? 'transferência interna ou reserva e deixamos desmarcada'
                    : 'transferências internas ou reservas e deixamos desmarcadas'}{' '}
                  para não bagunçar seu saldo. Você pode marcar se quiser incluir.
                </span>
              </div>
            )}

            {/* Filter Bar */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <div
                className="flex flex-wrap items-center gap-1 rounded-xl p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {(
                  [
                    { id: 'all', label: `Todos (${items.length})` },
                    {
                      id: 'income',
                      label: `Entradas (${items.filter((i) => i.kind === 'income').length})`,
                    },
                    {
                      id: 'expense',
                      label: `Saídas (${items.filter((i) => i.kind !== 'income').length})`,
                    },
                    ...(stats.transfersCount > 0
                      ? [
                          {
                            id: 'transfers' as ReviewFilter,
                            label: `Transferências (${stats.transfersCount})`,
                          },
                        ]
                      : []),
                  ] as { id: ReviewFilter; label: string }[]
                ).map((f) => {
                  const active = reviewFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setReviewFilter(f.id)}
                      className="min-h-[36px] rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'transparent',
                        color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 text-xs font-bold">
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) =>
                      prev.map((i) => ({ ...i, selected: !i.isInternalTransfer }))
                    )
                  }
                  className="min-h-[36px] hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  Marcar válidos
                </button>
                <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
                  ·
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setItems((prev) => prev.map((i) => ({ ...i, selected: false })))
                  }
                  className="min-h-[36px] hover:underline"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Desmarcar tudo
                </button>
              </div>
            </div>
          </section>

          {/* Item-by-Item Review List */}
          <section className="app-surface rounded-[22px] p-4 sm:p-5">
            <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {filteredItems.map((item) => {
                const isIncome = item.kind === 'income';
                return (
                  <div
                    key={item.id}
                    className="py-4 first:pt-1 last:pb-1 transition-opacity"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      opacity: item.selected ? 1 : 0.58,
                    }}
                  >
                    <div className="flex items-start gap-3">
                      {/* Large 44x44 Checkbox Button */}
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={item.selected}
                        aria-label={`Selecionar ${item.description}`}
                        onClick={() => updateItem(item.id, { selected: !item.selected })}
                        className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors"
                        style={{
                          backgroundColor: item.selected
                            ? 'var(--accent)'
                            : 'var(--bg-input)',
                          color: item.selected ? 'var(--accent-fg)' : 'var(--text-muted)',
                          border: `2px solid ${
                            item.selected ? 'var(--accent)' : 'var(--border-strong)'
                          }`,
                        }}
                      >
                        {item.selected && <Check size={19} strokeWidth={2.8} aria-hidden="true" />}
                      </button>

                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <div className="min-w-0">
                            <p
                              className="text-sm font-bold leading-snug sm:text-base"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.description}
                            </p>
                            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {formatDateBR(item.date)}
                              {item.isInternalTransfer && item.transferReason
                                ? ` · ${item.transferReason}`
                                : ''}
                            </p>
                          </div>

                          <span
                            className="font-money text-base font-extrabold shrink-0"
                            style={{
                              color: isIncome ? 'var(--success)' : 'var(--warning)',
                            }}
                          >
                            {isIncome ? '+' : '−'}
                            {formatBRL(item.amount)}
                          </span>
                        </div>

                        {/* Inline Type & Category/Platform Controls */}
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          <select
                            aria-label={`Tipo de lançamento para ${item.description}`}
                            value={item.kind}
                            onChange={(e) =>
                              updateItem(item.id, {
                                kind: e.target.value as ImportedTransactionKind,
                              })
                            }
                            className="app-input min-h-[44px] w-full rounded-xl px-3 text-xs sm:text-sm font-semibold"
                          >
                            <option value="income">Entrada / Ganho</option>
                            <option value="expense">Saída / Gasto</option>
                            <option value="fixed_bill">Conta Fixa (Paga)</option>
                          </select>

                          {item.kind === 'expense' ? (
                            <select
                              aria-label={`Categoria para ${item.description}`}
                              value={item.category}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  category: e.target.value as ExpenseCategory,
                                })
                              }
                              className="app-input min-h-[44px] w-full rounded-xl px-3 text-xs sm:text-sm font-semibold"
                            >
                              {EXPENSE_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          ) : item.kind === 'income' && vehicleTools ? (
                            <select
                              aria-label={`Aplicativo para ${item.description}`}
                              value={item.platform || ''}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  platform: (e.target.value || undefined) as
                                    | WorkPlatform
                                    | undefined,
                                })
                              }
                              className="app-input min-h-[44px] w-full rounded-xl px-3 text-xs sm:text-sm font-semibold"
                            >
                              <option value="">Sem app específico</option>
                              {vehiclePlatforms.map((plat) => (
                                <option key={plat} value={plat}>
                                  {plat}
                                </option>
                              ))}
                            </select>
                          ) : item.kind === 'income' ? null : (
                            <div
                              className="flex min-h-[44px] items-center rounded-xl px-3 text-xs font-semibold"
                              style={{
                                backgroundColor: 'var(--info-soft)',
                                color: 'var(--info)',
                              }}
                            >
                              Entra em Contas Fixas como paga
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Confirm Bar */}
          <section className="app-surface-lift rounded-[22px] p-4 sm:p-5">
            <button
              type="button"
              disabled={stats.selectedCount === 0}
              onClick={handleConfirm}
              className="app-btn-primary flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold disabled:opacity-50"
            >
              <CheckCircle2 size={20} aria-hidden="true" />
              <span>
                Confirmar e importar {stats.selectedCount}{' '}
                {stats.selectedCount === 1 ? 'lançamento' : 'lançamentos'}
              </span>
            </button>
          </section>
        </div>
      )}

      {/* ================= STEP 3: SUCCESS ================= */}
      {step === 'done' && importResult && (
        <section className="app-surface rounded-[22px] p-6 text-center space-y-4">
          <span
            aria-hidden="true"
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full"
            style={{
              backgroundColor: 'var(--success-soft)',
              color: 'var(--success)',
            }}
          >
            <CheckCircle2 size={30} />
          </span>

          <div>
            <h2 className="text-lg font-extrabold sm:text-xl" style={{ color: 'var(--text-primary)' }}>
              Extrato importado com sucesso!
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
              Seus lançamentos já entraram organizados no seu caixa e nos relatórios por categoria.
            </p>
          </div>

          <div className="mx-auto grid max-w-md grid-cols-3 gap-2.5 text-center">
            <div
              className="rounded-2xl p-3"
              style={{
                backgroundColor: 'var(--success-soft)',
                border: '1px solid var(--success-border)',
              }}
            >
              <span className="font-money block text-xl font-extrabold" style={{ color: 'var(--success)' }}>
                {importResult.incomesCount}
              </span>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Ganhos
              </span>
            </div>
            <div
              className="rounded-2xl p-3"
              style={{
                backgroundColor: 'var(--warning-soft)',
                border: '1px solid var(--warning-border)',
              }}
            >
              <span className="font-money block text-xl font-extrabold" style={{ color: 'var(--warning)' }}>
                {importResult.expensesCount}
              </span>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Gastos
              </span>
            </div>
            <div
              className="rounded-2xl p-3"
              style={{
                backgroundColor: 'var(--info-soft)',
                border: '1px solid var(--info-border)',
              }}
            >
              <span className="font-money block text-xl font-extrabold" style={{ color: 'var(--info)' }}>
                {importResult.billsCount}
              </span>
              <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Contas
              </span>
            </div>
          </div>

          <div className="mx-auto grid max-w-md grid-cols-1 gap-2.5 pt-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={onGoToReports}
              className="app-btn-primary min-h-[50px] rounded-2xl px-4 text-sm font-bold whitespace-nowrap"
            >
              Ver Relatórios por Categoria
            </button>
            <button
              type="button"
              onClick={handleResetFlow}
              className="app-btn-outline-accent min-h-[50px] rounded-2xl px-4 text-sm font-bold whitespace-nowrap"
            >
              Importar outro extrato
            </button>
          </div>
        </section>
      )}
    </motion.div>
  );
}

import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  PauseCircle,
  Pencil,
  Receipt,
  Repeat,
  Trash2,
  TrendingUp,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppData,
  BillStatus,
  DeliveryEntry,
  ExpenseCategory,
  ExtraExpense,
  FinancialSummary,
  FixedBill,
  LaunchSubTab,
  RecurrenceRule,
} from '../types/app';
import {
  addDays,
  diffDays,
  EXPENSE_CATEGORIES,
  formatBRL,
  formatDateBR,
  generateId,
  parseCurrencyInput,
} from '../utils/format';
import { formatPlatformsList } from '../utils/platforms';
import { getCountedDeliveries } from '../utils/deliveryTotals';
import { expenseCategoriesForArea, usesVehicleTools, WORK_AREAS } from '../utils/workAreas';
import {
  formatRecurrenceSummary,
  isRecurringActive,
} from '../utils/recurrence';
import type { ParsedStatementItem } from '../utils/bankStatement';
import { BankImportFlow } from './BankImportFlow';
import { ConfirmDialog } from './ConfirmDialog';
import { formatMoneyForInput, MoneyInput } from './MoneyInput';
import { PageHeaderBand } from './PageHeaderBand';
import { EXPENSE_CATEGORY_META } from './QuickExpenseSheet';
import { RecurrenceField } from './RecurrenceField';

interface LaunchTabProps {
  data: AppData;
  summary: FinancialSummary;
  subTab: LaunchSubTab;
  onChangeSubTab: (subTab: LaunchSubTab) => void;
  onSaveDelivery: (entry: DeliveryEntry, isEdit: boolean) => void;
  onDeleteDelivery: (id: string) => void;
  onRepeatDelivery: (id: string) => void;
  onEndDeliveryRecurrence: (id: string) => void;
  onSaveExtra: (entry: ExtraExpense, isEdit: boolean) => void;
  onDeleteExtra: (id: string) => void;
  onRepeatExtra: (id: string) => void;
  onEndExtraRecurrence: (id: string) => void;
  onSaveBill: (bill: FixedBill, isEdit: boolean) => void;
  onDeleteBill: (id: string) => void;
  onToggleBillStatus: (id: string) => void;
  onRepeatBill: (id: string) => void;
  onEndBillRecurrence: (id: string) => void;
  onImportBankTransactions: (items: ParsedStatementItem[]) => {
    incomesCount: number;
    expensesCount: number;
    billsCount: number;
  };
  onGoToReports: () => void;
}

const SUB_TABS: { id: LaunchSubTab; label: string; Icon: typeof TrendingUp }[] = [
  { id: 'deliveries', label: 'Ganhos', Icon: TrendingUp },
  { id: 'extras', label: 'Gastos', Icon: Wallet },
  { id: 'bills', label: 'Contas Fixas', Icon: Receipt },
  { id: 'import', label: 'Extrato', Icon: Upload },
];

const BILL_PRESETS_ROAD = [
  'Aluguel do veículo',
  'Parcela do veículo',
  'Seguro',
  'Aluguel',
  'Luz',
  'Água',
  'Internet',
  'Celular',
  'Cartão de crédito',
  'MEI / DAS',
];

const BILL_PRESETS_GENERAL = [
  'Aluguel',
  'Luz',
  'Água',
  'Internet',
  'Celular',
  'Cartão de crédito',
  'MEI / DAS',
  'Fornecedor',
  'Sistema / Assinatura',
  'Seguro',
];

type PendingAction =
  | { kind: 'delete'; type: 'delivery'; item: DeliveryEntry }
  | { kind: 'delete'; type: 'extra'; item: ExtraExpense }
  | { kind: 'delete'; type: 'bill'; item: FixedBill }
  | { kind: 'endRecurrence'; type: 'delivery'; item: DeliveryEntry }
  | { kind: 'endRecurrence'; type: 'extra'; item: ExtraExpense }
  | { kind: 'endRecurrence'; type: 'bill'; item: FixedBill }
  | null;

export function LaunchTab({
  data,
  summary,
  subTab,
  onChangeSubTab,
  onSaveDelivery,
  onDeleteDelivery,
  onRepeatDelivery,
  onEndDeliveryRecurrence,
  onSaveExtra,
  onDeleteExtra,
  onRepeatExtra,
  onEndExtraRecurrence,
  onSaveBill,
  onDeleteBill,
  onToggleBillStatus,
  onRepeatBill,
  onEndBillRecurrence,
  onImportBankTransactions,
  onGoToReports,
}: LaunchTabProps) {
  const refDate = summary.referenceDate;
  const workArea = data.profile.workArea ?? 'road';
  const workCopy = WORK_AREAS[workArea];
  const expenseCategories = expenseCategoriesForArea(workArea);
  const [savedFeedback, setSavedFeedback] = useState<{
    tab: LaunchSubTab;
    text: string;
  } | null>(null);

  const flashSavedFeedback = (tab: LaunchSubTab, text: string) => {
    setSavedFeedback({ tab, text });
    window.setTimeout(() => {
      setSavedFeedback((curr) => (curr?.text === text ? null : curr));
    }, 3800);
  };

  const [pendingAction, setPendingAction] = useState<PendingAction>(null);

  // --- Deliveries / Gains Form State ---
  const [editingDeliveryId, setEditingDeliveryId] = useState<string | null>(null);
  const [delDate, setDelDate] = useState(refDate);
  const [delGross, setDelGross] = useState('');
  const [gainMode, setGainMode] = useState<'increment' | 'total'>('increment');
  const [delRecurrence, setDelRecurrence] = useState<RecurrenceRule | undefined>(undefined);
  const [delNotes, setDelNotes] = useState('');

  // --- Extra Expenses Form State ---
  const [editingExtraId, setEditingExtraId] = useState<string | null>(null);
  const [extDate, setExtDate] = useState(refDate);
  const [extDescription, setExtDescription] = useState('');
  const [extCategory, setExtCategory] = useState<ExpenseCategory>(expenseCategories[0]);
  const [extAmount, setExtAmount] = useState('');
  const [extRecurrence, setExtRecurrence] = useState<RecurrenceRule | undefined>(undefined);
  const [extNotes, setExtNotes] = useState('');

  // --- Fixed Bills Form State ---
  const [editingBillId, setEditingBillId] = useState<string | null>(null);
  const [billName, setBillName] = useState('');
  const [billAmount, setBillAmount] = useState('');
  const [billDueDate, setBillDueDate] = useState(refDate);
  const [billStatus, setBillStatus] = useState<BillStatus>('pending');
  const [billRecurrence, setBillRecurrence] = useState<RecurrenceRule | undefined>(undefined);
  const [billNotes, setBillNotes] = useState('');
  const [billFilter, setBillFilter] = useState<'all' | 'pending' | 'paid'>('all');

  const parsedDelGross = parseCurrencyInput(delGross);
  const countedDeliveries = getCountedDeliveries(data.deliveries);
  const countedById = new Map(countedDeliveries.map((entry) => [entry.id, entry]));
  const editingDelivery = data.deliveries.find((entry) => entry.id === editingDeliveryId);
  const recordedGross = countedDeliveries
    .filter((entry) => entry.date === delDate)
    .reduce((total, entry) => total + entry.gross, 0);
  const previewEntry: DeliveryEntry = {
    id: editingDeliveryId ?? '',
    date: delDate,
    gross: parsedDelGross,
    dailyExpense: editingDelivery?.dailyExpense ?? 0,
    isDayTotal: gainMode === 'total',
  };
  const previewEntries = editingDeliveryId
    ? data.deliveries.map((entry) => entry.id === editingDeliveryId ? previewEntry : entry)
    : delGross.trim() ? [previewEntry, ...data.deliveries] : data.deliveries;
  const previewDelNet = getCountedDeliveries(previewEntries)
    .filter((entry) => entry.date === delDate)
    .reduce((total, entry) => total + entry.gross - entry.dailyExpense, 0)
    - data.extraExpenses.filter((entry) => entry.date === delDate && entry.category === 'Gasto de trabalho')
      .reduce((total, entry) => total + entry.amount, 0);

  const resetDeliveryForm = () => {
    setEditingDeliveryId(null);
    setDelDate(refDate);
    setDelGross('');
    setGainMode('increment');
    setDelRecurrence(undefined);
    setDelNotes('');
  };

  const handleDeliverySubmit = (e: FormEvent) => {
    e.preventDefault();
    const gross = parseCurrencyInput(delGross);
    if (!delGross.trim() || (gross <= 0 && gainMode === 'increment' && !editingDelivery?.dailyExpense)) return;

    const isEdit = Boolean(editingDeliveryId);
    const recurrenceRule =
      gainMode === 'increment' && delRecurrence && delRecurrence.frequency !== 'none'
        ? {
            ...delRecurrence,
            seriesId: delRecurrence.seriesId || generateId('rec'),
          }
        : undefined;

    const entry: DeliveryEntry = {
      id: editingDeliveryId || generateId('del'),
      date: delDate || refDate,
      gross: Math.max(0, gross),
      dailyExpense: editingDelivery?.dailyExpense ?? 0,
      platforms: editingDelivery?.platforms,
      isDayTotal: gainMode === 'total' || undefined,
      recurrence: recurrenceRule,
      notes: delNotes.trim(),
    };
    onSaveDelivery(entry, isEdit);
    flashSavedFeedback(
      'deliveries',
      isEdit
        ? 'Alterações salvas com sucesso!'
        : gainMode === 'total' ? 'Total do dia salvo!' : 'Ganho somado ao dia!'
    );
    resetDeliveryForm();
  };

  const startEditDelivery = (entry: DeliveryEntry) => {
    setEditingDeliveryId(entry.id);
    setDelDate(entry.date);
    setDelGross(formatMoneyForInput(entry.gross, true));
    setGainMode(entry.isDayTotal ? 'total' : 'increment');
    setDelRecurrence(entry.recurrence ? { ...entry.recurrence } : undefined);
    setDelNotes(entry.notes || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetExtraForm = () => {
    setEditingExtraId(null);
    setExtDate(refDate);
    setExtDescription('');
    setExtCategory(expenseCategories[0]);
    setExtAmount('');
    setExtRecurrence(undefined);
    setExtNotes('');
  };

  const handleExtraSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amount = parseCurrencyInput(extAmount);
    const description = extDescription.trim() || extCategory;
    if (!description || amount <= 0) return;

    const isEdit = Boolean(editingExtraId);
    const recurrenceRule =
      extRecurrence && extRecurrence.frequency !== 'none'
        ? {
            ...extRecurrence,
            seriesId: extRecurrence.seriesId || generateId('rec'),
          }
        : undefined;

    const entry: ExtraExpense = {
      id: editingExtraId || generateId('ext'),
      date: extDate || refDate,
      description,
      category: extCategory,
      amount: Math.max(0, amount),
      recurrence: recurrenceRule,
      notes: extNotes.trim(),
    };
    onSaveExtra(entry, isEdit);
    flashSavedFeedback(
      'extras',
      isEdit ? 'Gasto atualizado!' : `Gasto de ${formatBRL(amount)} salvo!`
    );
    resetExtraForm();
  };

  const startEditExtra = (entry: ExtraExpense) => {
    setEditingExtraId(entry.id);
    setExtDate(entry.date);
    setExtDescription(entry.description === entry.category ? '' : entry.description);
    setExtCategory(entry.category);
    setExtAmount(formatMoneyForInput(entry.amount));
    setExtRecurrence(entry.recurrence ? { ...entry.recurrence } : undefined);
    setExtNotes(entry.notes || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetBillForm = () => {
    setEditingBillId(null);
    setBillName('');
    setBillAmount('');
    setBillDueDate(refDate);
    setBillStatus('pending');
    setBillRecurrence(undefined);
    setBillNotes('');
  };

  const handleBillSubmit = (e: FormEvent) => {
    e.preventDefault();
    const amount = parseCurrencyInput(billAmount);
    if (!billName.trim() || amount <= 0) return;

    const existing = editingBillId
      ? data.fixedBills.find((b) => b.id === editingBillId)
      : undefined;

    const isEdit = Boolean(editingBillId);
    const recurrenceRule =
      billRecurrence && billRecurrence.frequency !== 'none'
        ? {
            ...billRecurrence,
            seriesId: billRecurrence.seriesId || generateId('rec'),
          }
        : undefined;

    const bill: FixedBill = {
      id: editingBillId || generateId('bill'),
      name: billName.trim(),
      amount: Math.max(0, amount),
      dueDate: billDueDate || refDate,
      status: billStatus,
      paidDate:
        billStatus === 'paid' ? existing?.paidDate || refDate : undefined,
      recurrence: recurrenceRule,
      notes: billNotes.trim(),
    };
    onSaveBill(bill, isEdit);
    flashSavedFeedback(
      'bills',
      isEdit ? 'Conta atualizada com sucesso!' : `Conta "${bill.name}" salva!`
    );
    resetBillForm();
  };

  const startEditBill = (bill: FixedBill) => {
    setEditingBillId(bill.id);
    setBillName(bill.name);
    setBillAmount(formatMoneyForInput(bill.amount));
    setBillDueDate(bill.dueDate);
    setBillStatus(bill.status);
    setBillRecurrence(bill.recurrence ? { ...bill.recurrence } : undefined);
    setBillNotes(bill.notes || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleBillWithFeedback = (bill: FixedBill) => {
    const markingPaid = bill.status !== 'paid';
    const recurring = isRecurringActive(bill.recurrence);
    onToggleBillStatus(bill.id);
    if (markingPaid) {
      flashSavedFeedback(
        'bills',
        recurring
          ? `Conta "${bill.name}" paga! A próxima repetição já foi criada.`
          : `Conta "${bill.name}" marcada como paga!`
      );
    }
  };

  const confirmPendingAction = () => {
    if (!pendingAction) return;
    if (pendingAction.kind === 'delete') {
      if (pendingAction.type === 'delivery') {
        onDeleteDelivery(pendingAction.item.id);
        if (editingDeliveryId === pendingAction.item.id) resetDeliveryForm();
      } else if (pendingAction.type === 'extra') {
        onDeleteExtra(pendingAction.item.id);
        if (editingExtraId === pendingAction.item.id) resetExtraForm();
      } else if (pendingAction.type === 'bill') {
        onDeleteBill(pendingAction.item.id);
        if (editingBillId === pendingAction.item.id) resetBillForm();
      }
    } else if (pendingAction.kind === 'endRecurrence') {
      if (pendingAction.type === 'delivery') {
        onEndDeliveryRecurrence(pendingAction.item.id);
        flashSavedFeedback('deliveries', 'Repetição encerrada. O histórico salvo foi mantido.');
      } else if (pendingAction.type === 'extra') {
        onEndExtraRecurrence(pendingAction.item.id);
        flashSavedFeedback('extras', 'Repetição encerrada. O histórico salvo foi mantido.');
      } else if (pendingAction.type === 'bill') {
        onEndBillRecurrence(pendingAction.item.id);
        flashSavedFeedback('bills', 'Repetição encerrada. A conta salva foi mantida.');
      }
    }
    setPendingAction(null);
  };

  const dialogCopy = (() => {
    if (!pendingAction) {
      return { title: '', description: '', confirmLabel: 'Confirmar', tone: 'danger' as const };
    }
    if (pendingAction.kind === 'endRecurrence') {
      const label =
        pendingAction.type === 'delivery'
          ? `o ganho do dia ${formatDateBR(pendingAction.item.date)}`
          : pendingAction.type === 'extra'
            ? `"${pendingAction.item.description}"`
            : `"${pendingAction.item.name}"`;
      return {
        title: 'Encerrar repetição?',
        description: `Você vai parar a repetição futura de ${label}. Todos os registros que já foram salvos continuam intactos no histórico.`,
        confirmLabel: 'Sim, encerrar',
        tone: 'warning' as const,
      };
    }
    if (pendingAction.type === 'delivery') {
      return {
        title: 'Excluir ganho anotado?',
        description: `Você vai apagar o ganho do dia ${formatDateBR(pendingAction.item.date)} (${formatBRL(pendingAction.item.gross)}). Essa ação não pode ser desfeita.`,
        confirmLabel: 'Sim, excluir',
        tone: 'danger' as const,
      };
    }
    if (pendingAction.type === 'extra') {
      return {
        title: 'Excluir gasto extra?',
        description: `Você vai apagar "${pendingAction.item.description}" no valor de ${formatBRL(pendingAction.item.amount)}. Essa ação não pode ser desfeita.`,
        confirmLabel: 'Sim, excluir',
        tone: 'danger' as const,
      };
    }
    return {
      title: 'Excluir conta fixa?',
      description: `Você vai apagar a conta "${pendingAction.item.name}" (${formatBRL(pendingAction.item.amount)}). Essa ação não pode ser desfeita.`,
      confirmLabel: 'Sim, excluir',
      tone: 'danger' as const,
    };
  })();

  const sortedDeliveries = [...data.deliveries].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const sortedExtras = [...data.extraExpenses].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
  const sortedBills = [...data.fixedBills]
    .filter((b) => (billFilter === 'all' ? true : b.status === billFilter))
    .sort((a, b) => {
      if (a.status !== b.status) return a.status === 'pending' ? -1 : 1;
      return a.dueDate.localeCompare(b.dueDate);
    });

  const activeExtraCategories = EXPENSE_CATEGORIES.filter(
    (cat) => (summary.monthExtrasByCategory[cat] || 0) > 0
  );

  return (
    <div className="pb-4">
      <PageHeaderBand
        kicker={`Hoje · ${formatDateBR(refDate)}`}
        title="Anotar no caixa"
      />

      <div className="mx-auto -mt-11 w-full max-w-5xl space-y-5 px-4 sm:-mt-14 sm:px-6">
        {/* 4 Clear Sub-tabs overlapping the green header (2x2 on phones, 4 cols on larger screens) */}
        <div
          role="tablist"
          aria-label="Tipo de lançamento"
          className="app-surface-lift grid grid-cols-2 gap-1.5 rounded-[20px] p-1.5 sm:grid-cols-4"
        >
          {SUB_TABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSubTab(id)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-2 py-2 text-xs font-bold transition-colors duration-150 sm:text-sm whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={16} className="hidden sm:inline shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

      {/* ================= SUB-TAB 1: GANHOS DO DIA ================= */}
      {subTab === 'deliveries' && (
        <motion.div
          key="launch-deliveries"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
        >
          {/* Form */}
          <form
            onSubmit={handleDeliverySubmit}
            className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {editingDeliveryId
                    ? (gainMode === 'total' ? 'Editar total do dia' : 'Editar ganho')
                    : 'Anotar Ganho do Dia'}
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Toque nos botões de valor ou digite seus ganhos no trabalho hoje.
                </p>
              </div>
              {editingDeliveryId && (
                <button
                  type="button"
                  onClick={resetDeliveryForm}
                  className="inline-flex min-h-[40px] items-center gap-1 text-xs font-bold hover:underline shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={16} aria-hidden="true" />
                  Cancelar
                </button>
              )}
            </div>

            {savedFeedback?.tab === 'deliveries' && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  border: '1px solid var(--success-border)',
                  color: 'var(--success)',
                }}
              >
                <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
                <span>{savedFeedback.text}</span>
              </div>
            )}

            <div className="mt-5 space-y-5">
              {/* Date + Quick Buttons */}
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="del-date"
                    className="text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Data do trabalho
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDelDate(refDate)}
                      className="min-h-[40px] px-2 text-xs sm:text-sm font-bold hover:underline whitespace-nowrap"
                      style={{ color: 'var(--accent)' }}
                    >
                      Hoje
                    </button>
                    <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
                      ·
                    </span>
                    <button
                      type="button"
                      onClick={() => setDelDate(addDays(refDate, -1))}
                      className="min-h-[40px] px-2 text-xs sm:text-sm font-bold hover:underline whitespace-nowrap"
                      style={{ color: 'var(--info)' }}
                    >
                      Ontem
                    </button>
                  </div>
                </div>
                <input
                  id="del-date"
                  type="date"
                  required
                  value={delDate}
                  onChange={(e) => setDelDate(e.target.value)}
                  className="app-input mt-1.5 min-h-[54px] w-full rounded-2xl px-4 text-base font-medium"
                />
              </div>

              {!editingDeliveryId && (
                <fieldset>
                  <legend className="text-sm font-bold">Como quer lançar?</legend>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    {(['increment', 'total'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={gainMode === mode}
                        onClick={() => {
                          if (mode !== gainMode) {
                            setGainMode(mode);
                            setDelGross('');
                          }
                        }}
                        className={(gainMode === mode ? 'app-btn-primary' : 'app-btn-secondary') + ' min-h-[48px] rounded-xl px-2 text-sm font-bold'}
                      >
                        {mode === 'increment' ? 'Lançar ganho' : 'Ganho total do dia'}
                      </button>
                    ))}
                  </div>
                  <p className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {gainMode === 'total'
                      ? 'Define o total da data selecionada. Os ganhos anteriores continuam no histórico.'
                      : 'Soma este valor ao que já foi lançado na data selecionada.'}
                  </p>
                  <p className="mt-1 text-xs font-semibold">Registrado na data: {formatBRL(recordedGross)}</p>
                </fieldset>
              )}

              {/* Gross with easy tap buttons */}
              <div data-tour="launch-earn-values">
                <MoneyInput
                  id="del-gross"
                  label={gainMode === 'total' ? 'Total recebido no dia (R$)' : 'Quanto você recebeu (R$)'}
                  hint="Valor recebido antes de descontar os custos do trabalho."
                  value={delGross}
                  onChange={(raw) => setDelGross(raw)}
                  placeholder="Ex.: 240,00"
                  required
                  tone="positive"
                  quickIncrements={[20, 50, 100, 200]}
                  stepDecrement={10}
                />
              </div>

              {/* Recurrence selector */}
              {gainMode === 'increment' && (
                <RecurrenceField
                  idPrefix="del-rec"
                  label="Esse ganho se repete?"
                  hint="Útil para contratos fixos, entregas particulares semanais ou mensais."
                  value={delRecurrence}
                  onChange={setDelRecurrence}
                />
              )}

              {/* Optional Note */}
              <div>
                <label
                  htmlFor="del-notes"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Observação (opcional)
                </label>
                <input
                  id="del-notes"
                  type="text"
                  placeholder={workCopy.incomeExample}
                  value={delNotes}
                  onChange={(e) => setDelNotes(e.target.value)}
                  className="app-input mt-1.5 min-h-[50px] w-full rounded-2xl px-4 text-base"
                />
              </div>

              {/* Live Net Profit Preview */}
              <div
                className="flex items-center justify-between gap-3 rounded-2xl px-4 py-4"
                style={{
                  backgroundColor:
                    previewDelNet < 0
                      ? 'var(--danger-soft)'
                      : previewDelNet > 0
                        ? 'var(--success-soft)'
                        : 'var(--bg-surface-elevated)',
                  border: `1px solid ${
                    previewDelNet < 0
                      ? 'var(--danger-border)'
                      : previewDelNet > 0
                        ? 'var(--success-border)'
                        : 'var(--border-subtle)'
                  }`,
                }}
              >
                <div>
                  <span
                    className="block text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Saldo do dia após gastos de trabalho
                  </span>

                </div>
                <span
                  className="font-money text-2xl font-extrabold"
                  style={{
                    color:
                      previewDelNet < 0
                        ? 'var(--danger)'
                        : previewDelNet > 0
                          ? 'var(--success)'
                          : 'var(--text-primary)',
                  }}
                >
                  {formatBRL(previewDelNet)}
                </span>
              </div>

              <button
                type="submit"
                className="app-btn-primary flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base whitespace-nowrap"
              >
                <Check size={20} aria-hidden="true" />
                {editingDeliveryId ? 'Salvar alterações' : gainMode === 'total' ? 'Salvar total do dia' : 'Somar ganho'}
              </button>
            </div>
          </form>

          {/* Recent Gains List */}
          <section className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-7">
            <div>
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Seus ganhos anotados
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                {sortedDeliveries.length}{' '}
                {sortedDeliveries.length === 1 ? 'lançamento' : 'lançamentos'} · Lucro limpo no mês:{' '}
                <strong className="font-money" style={{ color: 'var(--success)' }}>
                  {formatBRL(summary.monthNet)}
                </strong>
              </p>
            </div>

            {sortedDeliveries.length === 0 ? (
              <div
                className="mt-4 rounded-2xl px-4 py-8 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Nenhum ganho anotado ainda
                </p>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Registre um ganho agora ou informe o total quando encerrar o turno.
                </p>
              </div>
            ) : (
              <div
                className="mt-4 divide-y"
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {sortedDeliveries.map((entry) => {
                  const net = entry.gross - entry.dailyExpense;
                  const includedInTotal = entry.gross > 0 && !countedById.get(entry.id)?.gross;
                  const platText = formatPlatformsList(entry.platforms);
                  const recSummary = formatRecurrenceSummary(entry.recurrence);
                  const recActive = isRecurringActive(entry.recurrence);

                  return (
                    <div
                      key={entry.id}
                      className="space-y-2.5 py-4 last:pb-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 text-sm sm:text-base">
                            <span
                              className="font-money font-bold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {formatDateBR(entry.date)}
                            </span>
                            <span aria-hidden="true" style={{ color: 'var(--text-muted)' }}>
                              ·
                            </span>
                            <span
                              className="font-money font-extrabold"
                              style={{
                                color: net < 0 ? 'var(--danger)' : 'var(--success)',
                              }}
                            >
                              {includedInTotal ? 'Incluído no total do dia'
                                : entry.isDayTotal ? 'Total do dia'
                                  : entry.dailyExpense > 0 ? `Sobrou ${formatBRL(net)}` : 'Ganho registrado'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                            Ganhos{' '}
                            <span className="font-money font-semibold" style={{ color: 'var(--text-secondary)' }}>
                              {formatBRL(entry.gross)}
                            </span>{' '}
                            · Gasto{' '}
                            <span className="font-money font-semibold" style={{ color: 'var(--warning)' }}>
                              {formatBRL(entry.dailyExpense)}
                            </span>
                            {platText ? (
                              <>
                                {' · '}
                                <span className="font-semibold" style={{ color: 'var(--info)' }}>
                                  {platText}
                                </span>
                              </>
                            ) : null}
                            {entry.notes ? ` · ${entry.notes}` : ''}
                          </p>
                          {recSummary && (
                            <p
                              className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold"
                              style={{
                                color: recActive ? 'var(--info)' : 'var(--text-muted)',
                              }}
                            >
                              <Repeat size={13} aria-hidden="true" className="shrink-0" />
                              <span>{recSummary}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditDelivery(entry)}
                            aria-label={`Editar ganho de ${formatDateBR(entry.date)}`}
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--bg-surface-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <Pencil size={18} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({ kind: 'delete', type: 'delivery', item: entry })
                            }
                            aria-label={`Excluir ganho de ${formatDateBR(entry.date)}`}
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--danger-soft)',
                              color: 'var(--danger)',
                            }}
                          >
                            <Trash2 size={18} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {recActive && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRepeatDelivery(entry.id);
                              flashSavedFeedback('deliveries', 'Próximo ganho recorrente lançado!');
                            }}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--info-soft)',
                              border: '1px solid var(--info-border)',
                              color: 'var(--info)',
                            }}
                          >
                            <Repeat size={14} aria-hidden="true" />
                            Lançar próxima
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'endRecurrence',
                                type: 'delivery',
                                item: entry,
                              })
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-strong)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <PauseCircle size={14} aria-hidden="true" />
                            Encerrar repetição
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </motion.div>
      )}

      {/* ================= SUB-TAB 2: GASTOS EXTRAS ================= */}
      {subTab === 'extras' && (
        <motion.div
          key="launch-extras"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
        >
          {/* Form */}
          <form
            onSubmit={handleExtraSubmit}
            className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {editingExtraId ? 'Editar gasto' : 'Anotar gasto'}
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Registre gastos de trabalho, manutenção e outras despesas.
                </p>
              </div>
              {editingExtraId && (
                <button
                  type="button"
                  onClick={resetExtraForm}
                  className="inline-flex min-h-[40px] items-center gap-1 text-xs font-bold hover:underline shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={16} aria-hidden="true" />
                  Cancelar
                </button>
              )}
            </div>

            {savedFeedback?.tab === 'extras' && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  border: '1px solid var(--success-border)',
                  color: 'var(--success)',
                }}
              >
                <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
                <span>{savedFeedback.text}</span>
              </div>
            )}

            <div className="mt-5 space-y-5">
              <div>
                <span
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Categoria do gasto
                </span>
                <div
                  role="radiogroup"
                  aria-label="Categoria do gasto"
                  className="mt-2 grid grid-cols-2 gap-2"
                >
                  {expenseCategories.map((cat) => {
                    const meta = EXPENSE_CATEGORY_META[cat];
                    const CatIcon = meta.Icon;
                    const active = extCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setExtCategory(cat)}
                        className="flex min-h-[46px] items-center gap-2 rounded-2xl px-3 py-2 text-left text-xs font-bold transition-colors whitespace-nowrap"
                        style={{
                          backgroundColor: active
                            ? 'var(--brand-mint)'
                            : 'var(--bg-surface-elevated)',
                          color: active ? 'var(--brand-mint-fg)' : 'var(--text-primary)',
                          border: `1px solid ${
                            active ? 'transparent' : 'var(--border-subtle)'
                          }`,
                        }}
                      >
                        <CatIcon size={15} strokeWidth={2.3} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">{meta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <MoneyInput
                id="ext-amount"
                label="Valor gasto (R$)"
                hint="Use os botões para somar rápido ou digite o valor."
                value={extAmount}
                onChange={(raw) => setExtAmount(raw)}
                placeholder="Ex.: 65,00"
                required
                tone="expense"
                quickIncrements={[10, 20, 50, 100]}
                stepDecrement={10}
              />
              {extCategory === 'Gasto de trabalho' && data.profile.defaultDailyExpense > 0 && (
                <button
                  type="button"
                  className="app-btn-secondary min-h-[46px] w-full rounded-xl px-3 text-sm font-bold"
                  onClick={() => setExtAmount(formatMoneyForInput(data.profile.defaultDailyExpense))}
                >
                  Usar gasto padrão ({formatBRL(data.profile.defaultDailyExpense)})
                </button>
              )}

              <div>
                <label
                  htmlFor="ext-date"
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Data
                </label>
                <input
                  id="ext-date"
                  type="date"
                  required
                  value={extDate}
                  onChange={(e) => setExtDate(e.target.value)}
                  className="app-input mt-1.5 min-h-[54px] w-full rounded-2xl px-4 text-base font-medium"
                />
              </div>

              {/* Recurrence selector */}
              <RecurrenceField
                idPrefix="ext-rec"
                label="Esse gasto se repete?"
                hint="Exemplo: plano de celular, lavagem semanal ou manutenção fixa."
                value={extRecurrence}
                onChange={setExtRecurrence}
              />

              <div>
                <label
                  htmlFor="ext-notes"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Observação (opcional)
                </label>
                <input
                  id="ext-notes"
                  type="text"
                  placeholder="Ex.: Oficina do bairro, pago no débito"
                  value={extNotes}
                  onChange={(e) => setExtNotes(e.target.value)}
                  className="app-input mt-1.5 min-h-[50px] w-full rounded-2xl px-4 text-base"
                />
              </div>

              <button
                type="submit"
                className="app-btn-primary flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base whitespace-nowrap"
              >
                <Check size={20} aria-hidden="true" />
                {editingExtraId ? 'Salvar alterações' : 'Salvar gasto'}
              </button>
            </div>
          </form>

          {/* Monthly Total + List */}
          <section className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Lista de gastos
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Total acumulado neste mês
                </p>
              </div>
              <span
                className="font-money text-2xl font-extrabold"
                style={{ color: 'var(--warning)' }}
              >
                {formatBRL(summary.monthExtrasTotal + summary.monthExtrasByCategory['Gasto de trabalho'])}
              </span>
            </div>

            {activeExtraCategories.length > 0 && (
              <div
                className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 pt-3 text-xs sm:text-sm"
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                {activeExtraCategories.map((cat, idx) => (
                  <span key={cat}>
                    {idx > 0 && <span className="mr-3">·</span>}
                    {cat}:{' '}
                    <strong
                      className="font-money"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {formatBRL(summary.monthExtrasByCategory[cat])}
                    </strong>
                  </span>
                ))}
              </div>
            )}

            {sortedExtras.length === 0 ? (
              <div
                className="mt-4 rounded-2xl px-4 py-8 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Nenhum gasto anotado
                </p>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Anote manutenção do veículo, farmácia ou gastos pessoais para saber sempre quanto sobra de verdade.
                </p>
              </div>
            ) : (
              <div
                className="mt-4 divide-y"
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {sortedExtras.map((entry) => {
                  const recSummary = formatRecurrenceSummary(entry.recurrence);
                  const recActive = isRecurringActive(entry.recurrence);

                  return (
                    <div
                      key={entry.id}
                      className="space-y-2.5 py-4 last:pb-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span
                              className="text-sm sm:text-base font-bold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {entry.description}
                            </span>
                            <span
                              className="font-money text-base font-extrabold"
                              style={{ color: 'var(--warning)' }}
                            >
                              −{formatBRL(entry.amount)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                            {entry.description !== entry.category ? `${entry.category} · ` : ''}
                            {formatDateBR(entry.date)}
                            {entry.notes ? ` · ${entry.notes}` : ''}
                          </p>
                          {recSummary && (
                            <p
                              className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold"
                              style={{
                                color: recActive ? 'var(--info)' : 'var(--text-muted)',
                              }}
                            >
                              <Repeat size={13} aria-hidden="true" className="shrink-0" />
                              <span>{recSummary}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditExtra(entry)}
                            aria-label={`Editar gasto ${entry.description}`}
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--bg-surface-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <Pencil size={18} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({ kind: 'delete', type: 'extra', item: entry })
                            }
                            aria-label={`Excluir gasto ${entry.description}`}
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--danger-soft)',
                              color: 'var(--danger)',
                            }}
                          >
                            <Trash2 size={18} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {recActive && (
                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              onRepeatExtra(entry.id);
                              flashSavedFeedback('extras', 'Próximo gasto recorrente lançado!');
                            }}
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--info-soft)',
                              border: '1px solid var(--info-border)',
                              color: 'var(--info)',
                            }}
                          >
                            <Repeat size={14} aria-hidden="true" />
                            Lançar próxima
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({
                                kind: 'endRecurrence',
                                type: 'extra',
                                item: entry,
                              })
                            }
                            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--bg-surface-elevated)',
                              border: '1px solid var(--border-strong)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <PauseCircle size={14} aria-hidden="true" />
                            Encerrar repetição
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </motion.div>
      )}

      {/* ================= SUB-TAB 3: CONTAS FIXAS / PARCELAS ================= */}
      {subTab === 'bills' && (
        <motion.div
          key="launch-bills"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
        >
          {/* Form */}
          <form
            onSubmit={handleBillSubmit}
            className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2
                  className="text-lg font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {editingBillId ? 'Editar conta fixa' : 'Nova Conta Fixa'}
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Anote parcela, aluguel do veículo, seguro ou luz para o app calcular sua meta de hoje.
                </p>
              </div>
              {editingBillId && (
                <button
                  type="button"
                  onClick={resetBillForm}
                  className="inline-flex min-h-[40px] items-center gap-1 text-xs font-bold hover:underline shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X size={16} aria-hidden="true" />
                  Cancelar
                </button>
              )}
            </div>

            {savedFeedback?.tab === 'bills' && (
              <div
                role="status"
                className="mt-4 flex items-center gap-2.5 rounded-2xl px-4 py-3.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--success-soft)',
                  border: '1px solid var(--success-border)',
                  color: 'var(--success)',
                }}
              >
                <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
                <span>{savedFeedback.text}</span>
              </div>
            )}

            <div className="mt-5 space-y-5">
              <div data-tour="launch-bills-form" className="space-y-4">
                <div>
                  <label
                    htmlFor="bill-name"
                    className="block text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Nome da conta
                  </label>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {(usesVehicleTools(data.profile)
                      ? BILL_PRESETS_ROAD
                      : BILL_PRESETS_GENERAL
                    ).map((preset) => {
                      const selected =
                        billName.trim().toLowerCase() === preset.toLowerCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => setBillName(preset)}
                          className="inline-flex min-h-[38px] items-center rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap"
                          style={{
                            backgroundColor: selected
                              ? 'var(--info-soft)'
                              : 'var(--bg-surface-elevated)',
                            border: `1.5px solid ${
                              selected ? 'var(--info)' : 'var(--border-subtle)'
                            }`,
                            color: selected ? 'var(--info)' : 'var(--text-secondary)',
                          }}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="bill-name"
                    type="text"
                    required
                    placeholder="Ou digite outro nome de conta"
                    value={billName}
                    onChange={(e) => setBillName(e.target.value)}
                    className="app-input mt-2.5 min-h-[54px] w-full rounded-2xl px-4 text-base"
                  />
                </div>

                <MoneyInput
                  id="bill-amount"
                  label="Valor da conta (R$)"
                  hint="Toque nos botões para somar sem precisar digitar vírgula."
                  value={billAmount}
                  onChange={(raw) => setBillAmount(raw)}
                  placeholder="Ex.: 650,00"
                  required
                  tone="bill"
                  quickIncrements={[50, 100, 200, 500]}
                  stepDecrement={50}
                />
              </div>

              <div>
                <label
                  htmlFor="bill-due"
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Dia do vencimento
                </label>
                <input
                  id="bill-due"
                  type="date"
                  required
                  value={billDueDate}
                  onChange={(e) => setBillDueDate(e.target.value)}
                  className="app-input mt-1.5 min-h-[54px] w-full rounded-2xl px-4 text-base font-medium"
                />
              </div>

              <div>
                <span
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Situação da conta
                </span>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setBillStatus('pending')}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor:
                        billStatus === 'pending'
                          ? 'var(--info-soft)'
                          : 'var(--bg-input)',
                      border: `1.5px solid ${
                        billStatus === 'pending'
                          ? 'var(--info)'
                          : 'var(--border-strong)'
                      }`,
                      color:
                        billStatus === 'pending'
                          ? 'var(--info)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    <Circle size={18} aria-hidden="true" />
                    A pagar
                  </button>
                  <button
                    type="button"
                    onClick={() => setBillStatus('paid')}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl text-sm font-bold transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor:
                        billStatus === 'paid'
                          ? 'var(--success-soft)'
                          : 'var(--bg-input)',
                      border: `1.5px solid ${
                        billStatus === 'paid'
                          ? 'var(--success)'
                          : 'var(--border-strong)'
                      }`,
                      color:
                        billStatus === 'paid'
                          ? 'var(--success)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    <CheckCircle2 size={18} aria-hidden="true" />
                    Já paga
                  </button>
                </div>
              </div>

              {/* Recurrence selector */}
              <RecurrenceField
                idPrefix="bill-rec"
                label="Essa conta se repete?"
                hint="Quando você marcar como paga, o app já cria a próxima automaticamente."
                value={billRecurrence}
                onChange={setBillRecurrence}
              />

              <div>
                <label
                  htmlFor="bill-notes"
                  className="block text-sm font-semibold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Observação (opcional)
                </label>
                <input
                  id="bill-notes"
                  type="text"
                  placeholder="Ex.: Boleto no app do banco"
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                  className="app-input mt-1.5 min-h-[50px] w-full rounded-2xl px-4 text-base"
                />
              </div>

              <button
                type="submit"
                className="app-btn-primary flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base whitespace-nowrap"
              >
                <Check size={20} aria-hidden="true" />
                {editingBillId ? 'Salvar alterações' : 'Salvar Conta'}
              </button>
            </div>
          </form>

          {/* Bills List with Instant Status Toggle */}
          <section className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Suas contas fixas
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  A pagar:{' '}
                  <strong
                    className="font-money"
                    style={{
                      color:
                        summary.overdueBillsCount > 0 ? 'var(--danger)' : 'var(--info)',
                    }}
                  >
                    {formatBRL(summary.pendingBillsTotal)}
                  </strong>
                </p>
              </div>

              <div
                className="flex items-center rounded-xl p-1"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {(
                  [
                    { id: 'all', label: 'Todas' },
                    { id: 'pending', label: 'A pagar' },
                    { id: 'paid', label: 'Pagas' },
                  ] as const
                ).map((opt) => {
                  const active = billFilter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setBillFilter(opt.id)}
                      className="min-h-[38px] rounded-lg px-3 text-xs font-bold transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'transparent',
                        color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {sortedBills.length === 0 ? (
              <div
                className="mt-4 rounded-2xl px-4 py-8 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px dashed var(--border-strong)',
                }}
              >
                <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Nenhuma conta nesta lista
                </p>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Cadastre suas contas do mês ao lado para acompanhar vencimentos e metas.
                </p>
              </div>
            ) : (
              <div
                className="mt-4 divide-y"
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {sortedBills.map((bill) => {
                  const isPaid = bill.status === 'paid';
                  const daysDiff = diffDays(refDate, bill.dueDate);
                  const isOverdue = !isPaid && daysDiff < 0;
                  const isSoon = !isPaid && daysDiff >= 0 && daysDiff <= 7;
                  const recSummary = formatRecurrenceSummary(bill.recurrence);
                  const recActive = isRecurringActive(bill.recurrence);

                  return (
                    <div
                      key={bill.id}
                      className="space-y-3 py-4 last:pb-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline gap-x-2">
                            <span
                              className={`text-sm sm:text-base font-bold ${
                                isPaid ? 'line-through opacity-70' : ''
                              }`}
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {bill.name}
                            </span>
                            <span
                              className="font-money text-base font-extrabold"
                              style={{
                                color: isPaid
                                  ? 'var(--success)'
                                  : isOverdue
                                    ? 'var(--danger)'
                                    : isSoon
                                      ? 'var(--warning)'
                                      : 'var(--info)',
                              }}
                            >
                              {formatBRL(bill.amount)}
                            </span>
                          </div>

                          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                            {isOverdue ? (
                              <span
                                className="inline-flex items-center gap-1 font-bold"
                                style={{ color: 'var(--danger)' }}
                              >
                                <AlertTriangle size={13} aria-hidden="true" />
                                Atrasada ({Math.abs(daysDiff)}d)
                              </span>
                            ) : isPaid ? (
                              <span className="font-bold" style={{ color: 'var(--success)' }}>
                                Paga{bill.paidDate ? ` em ${formatDateBR(bill.paidDate)}` : ''}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1">
                                <CalendarDays size={13} aria-hidden="true" />
                                Vence em {formatDateBR(bill.dueDate)}
                              </span>
                            )}
                            {bill.notes ? ` · ${bill.notes}` : ''}
                          </p>

                          {recSummary && (
                            <p
                              className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold"
                              style={{
                                color: recActive ? 'var(--info)' : 'var(--text-muted)',
                              }}
                            >
                              <Repeat size={13} aria-hidden="true" className="shrink-0" />
                              <span>{recSummary}</span>
                            </p>
                          )}
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => startEditBill(bill)}
                            aria-label={`Editar conta ${bill.name}`}
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--bg-surface-elevated)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <Pencil size={18} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPendingAction({ kind: 'delete', type: 'bill', item: bill })
                            }
                            aria-label={`Excluir conta ${bill.name}`}
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors hover:opacity-80"
                            style={{
                              backgroundColor: 'var(--danger-soft)',
                              color: 'var(--danger)',
                            }}
                          >
                            <Trash2 size={18} aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleToggleBillWithFeedback(bill)}
                          className={
                            isPaid
                              ? 'app-btn-secondary inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-bold whitespace-nowrap'
                              : 'app-btn-primary inline-flex min-h-[46px] items-center gap-2 rounded-xl px-4 text-xs sm:text-sm whitespace-nowrap'
                          }
                        >
                          {isPaid ? (
                            <>
                              <Circle size={16} aria-hidden="true" />
                              Marcar como a pagar
                            </>
                          ) : (
                            <>
                              <CheckCircle2 size={16} aria-hidden="true" />
                              Marcar como pago
                            </>
                          )}
                        </button>

                        {recActive && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onRepeatBill(bill.id);
                                flashSavedFeedback('bills', 'Próxima conta recorrente criada!');
                              }}
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap"
                              style={{
                                backgroundColor: 'var(--info-soft)',
                                border: '1px solid var(--info-border)',
                                color: 'var(--info)',
                              }}
                            >
                              <Repeat size={14} aria-hidden="true" />
                              Lançar próxima
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAction({
                                  kind: 'endRecurrence',
                                  type: 'bill',
                                  item: bill,
                                })
                              }
                              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap"
                              style={{
                                backgroundColor: 'var(--bg-surface-elevated)',
                                border: '1px solid var(--border-strong)',
                                color: 'var(--text-secondary)',
                              }}
                            >
                              <PauseCircle size={14} aria-hidden="true" />
                              Encerrar repetição
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </motion.div>
      )}

      {/* ================= SUB-TAB 4: IMPORTAR EXTRATO BANCÁRIO ================= */}
      {subTab === 'import' && (
        <BankImportFlow
          vehicleTools={usesVehicleTools(data.profile)}
          referenceDate={refDate}
          vehicle={data.profile.vehicle}
          onConfirmImport={onImportBankTransactions}
          onGoToReports={onGoToReports}
        />
      )}

      {/* Safe Confirmation Dialog for Deletions & Ending Recurrence */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={dialogCopy.title}
        description={dialogCopy.description}
        confirmLabel={dialogCopy.confirmLabel}
        cancelLabel="Cancelar"
        tone={dialogCopy.tone}
        onConfirm={confirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
      </div>
    </div>
  );
}

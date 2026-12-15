import { useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Briefcase,
  Car,
  Check,
  Package,
  Percent,
  Receipt,
  ShoppingBag,
  Tag,
  Ticket,
  Utensils,
  Wrench,
  X,
} from 'lucide-react';
import type { ExpenseCategory, ExtraExpense, WorkArea } from '../types/app';
import { generateId, parseCurrencyInput } from '../utils/format';
import { expenseCategoriesForArea } from '../utils/workAreas';
import { MoneyInput } from './MoneyInput';

export interface CategoryMeta {
  shortLabel: string;
  Icon: typeof Utensils;
}

export const EXPENSE_CATEGORY_META: Record<ExpenseCategory, CategoryMeta> = {
  Alimentação: { shortLabel: 'Alimentação', Icon: Utensils },
  Combustível: { shortLabel: 'Transporte', Icon: Car },
  Lazer: { shortLabel: 'Lazer', Icon: Ticket },
  Assinaturas: { shortLabel: 'Assinaturas', Icon: Receipt },
  Pessoal: { shortLabel: 'Pessoal', Icon: ShoppingBag },
  'Gasto de trabalho': { shortLabel: 'Trabalho', Icon: Briefcase },
  'Manutenção Moto/Carro': { shortLabel: 'Manutenção', Icon: Wrench },
  'Estoque e insumos': { shortLabel: 'Estoque', Icon: Package },
  'Ferramentas e serviços': { shortLabel: 'Ferramentas', Icon: Wrench },
  'Taxas e comissões': { shortLabel: 'Taxas', Icon: Percent },
  Outros: { shortLabel: 'Outros', Icon: Tag },
};

const QUICK_PRIMARY_CATEGORIES: ExpenseCategory[] = [
  'Alimentação',
  'Combustível',
  'Lazer',
  'Assinaturas',
  'Pessoal',
  'Gasto de trabalho',
  'Manutenção Moto/Carro',
  'Outros',
];

interface QuickExpenseSheetProps {
  open: boolean;
  referenceDate: string;
  workArea: WorkArea;
  onSave: (entry: ExtraExpense) => void;
  onClose: () => void;
}

export function QuickExpenseSheet({
  open,
  referenceDate,
  workArea,
  onSave,
  onClose,
}: QuickExpenseSheetProps) {
  const areaCategories = expenseCategoriesForArea(workArea);
  const orderedCategories: ExpenseCategory[] = [
    ...QUICK_PRIMARY_CATEGORIES,
    ...areaCategories.filter((c) => !QUICK_PRIMARY_CATEGORIES.includes(c)),
  ].slice(0, 8);

  const [category, setCategory] = useState<ExpenseCategory>('Alimentação');
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const value = parseCurrencyInput(amount);
    if (value <= 0) return;

    const entry: ExtraExpense = {
      id: generateId('ext'),
      date: referenceDate,
      description: description.trim() || category,
      category,
      amount: value,
      notes: '',
    };

    onSave(entry);
    setAmount('');
    setDescription('');
    onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-expense-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-lg rounded-t-[28px] p-5 pb-7 sm:rounded-[28px] sm:p-6"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
              boxShadow: 'var(--shadow-card-lift)',
            }}
          >
            {/* Mobile grab handle */}
            <div
              aria-hidden="true"
              className="mx-auto mb-4 h-1.5 w-10 rounded-full sm:hidden"
              style={{ backgroundColor: 'var(--border-strong)' }}
            />

            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="quick-expense-title"
                  className="font-display text-lg font-extrabold tracking-tight sm:text-xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Adicionar gasto rápido
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Escolha a categoria, informe o valor e pronto.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fechar"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X size={19} aria-hidden="true" />
              </button>
            </div>

            <div className="mt-5 space-y-5">
              {/* Interactive 1-tap category selector buttons */}
              <div>
                <span
                  className="block text-xs font-bold sm:text-sm"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Categoria
                </span>
                <div
                  role="radiogroup"
                  aria-label="Categoria do gasto"
                  className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
                >
                  {orderedCategories.map((cat) => {
                    const meta = EXPENSE_CATEGORY_META[cat];
                    const Icon = meta.Icon;
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setCategory(cat)}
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
                        <Icon size={15} strokeWidth={2.3} className="shrink-0" aria-hidden="true" />
                        <span className="truncate">{meta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Amount Input */}
              <MoneyInput
                id="quick-expense-amount"
                label="Valor (R$)"
                value={amount}
                onChange={setAmount}
                placeholder="Ex.: 28,50"
                required
                tone="expense"
                quickIncrements={[10, 20, 50, 100]}
                stepDecrement={10}
              />

              {/* Optional short description */}
              <div>
                <label
                  htmlFor="quick-expense-desc"
                  className="block text-xs font-bold sm:text-sm"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Descrição curta (opcional)
                </label>
                <input
                  id="quick-expense-desc"
                  type="text"
                  maxLength={60}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Almoço, Uber, Mercado, Café..."
                  className="app-input mt-1.5 min-h-[48px] w-full rounded-2xl px-4 text-sm font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={parseCurrencyInput(amount) <= 0}
                className="verba-btn-mint flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base whitespace-nowrap disabled:opacity-45"
              >
                <Check size={19} strokeWidth={2.6} aria-hidden="true" />
                <span>Salvar gasto</span>
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </AnimatePresence>
  );
}

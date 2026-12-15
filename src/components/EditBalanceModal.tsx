import { useEffect, useState } from 'react';
import { CheckCircle2, MinusCircle, PlusCircle, Wallet, X } from 'lucide-react';
import { formatBRL, parseCurrencyInput } from '../utils/format';
import { formatMoneyForInput, MoneyInput } from './MoneyInput';

interface EditBalanceModalProps {
  open: boolean;
  currentBalance: number;
  onConfirm: (newBalance: number) => void;
  onClose: () => void;
}

export function EditBalanceModal({
  open,
  currentBalance,
  onConfirm,
  onClose,
}: EditBalanceModalProps) {
  const [isNegative, setIsNegative] = useState(currentBalance < 0);
  const [amountText, setAmountText] = useState(
    formatMoneyForInput(Math.abs(currentBalance), true)
  );
  const [step, setStep] = useState<'edit' | 'confirm'>('edit');

  useEffect(() => {
    if (open) {
      setIsNegative(currentBalance < 0);
      setAmountText(formatMoneyForInput(Math.abs(currentBalance), true));
      setStep('edit');
    }
  }, [open, currentBalance]);

  if (!open) return null;

  const parsedMagnitude = Math.max(0, parseCurrencyInput(amountText));
  const targetBalance = isNegative && parsedMagnitude > 0 ? -parsedMagnitude : parsedMagnitude;
  const difference = Number((targetBalance - currentBalance).toFixed(2));
  const hasChanged = Math.abs(difference) >= 0.005;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-balance-title"
      className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.56)', backdropFilter: 'blur(3px)' }}
      onClick={onClose}
    >
      <div
        className="app-surface-lift w-full max-w-md rounded-3xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <Wallet size={21} />
            </span>
            <div>
              <h2
                id="edit-balance-title"
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Editar saldo atual
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                Ajuste seu dinheiro na mão sem mexer nos lançamentos.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-opacity hover:opacity-80"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              color: 'var(--text-secondary)',
            }}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        {step === 'edit' ? (
          <div className="mt-5 space-y-4">
            <div
              className="flex items-center justify-between rounded-2xl px-4 py-3 text-sm"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span style={{ color: 'var(--text-muted)' }}>Saldo atual no app</span>
              <span
                className="font-money font-extrabold"
                style={{
                  color: currentBalance < 0 ? 'var(--danger)' : 'var(--text-primary)',
                }}
              >
                {formatBRL(currentBalance)}
              </span>
            </div>

            {/* Positive / Negative toggle */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsNegative(false)}
                aria-pressed={!isNegative}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition-colors"
                style={{
                  backgroundColor: !isNegative ? 'var(--accent-soft)' : 'var(--bg-input)',
                  color: !isNegative ? 'var(--accent)' : 'var(--text-secondary)',
                  border: `1.5px solid ${
                    !isNegative ? 'var(--accent)' : 'var(--border-strong)'
                  }`,
                }}
              >
                <PlusCircle size={16} aria-hidden="true" />
                <span>Saldo positivo</span>
              </button>
              <button
                type="button"
                onClick={() => setIsNegative(true)}
                aria-pressed={isNegative}
                className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-bold transition-colors"
                style={{
                  backgroundColor: isNegative ? 'var(--danger-soft)' : 'var(--bg-input)',
                  color: isNegative ? 'var(--danger)' : 'var(--text-secondary)',
                  border: `1.5px solid ${
                    isNegative ? 'var(--danger)' : 'var(--border-strong)'
                  }`,
                }}
              >
                <MinusCircle size={16} aria-hidden="true" />
                <span>Saldo negativo</span>
              </button>
            </div>

            <MoneyInput
              id="edit-current-balance-input"
              label="Quanto você tem disponível agora? (R$)"
              hint="Digite ou use os botões rápidos para acertar o valor real."
              value={amountText}
              onChange={(raw) => setAmountText(raw)}
              placeholder="0,00"
              tone={isNegative ? 'expense' : 'positive'}
              quickIncrements={[20, 50, 100, 200]}
              stepDecrement={10}
              allowZeroOnClear
            />

            {hasChanged && (
              <div
                className="flex items-center justify-between rounded-2xl px-4 py-3 text-xs sm:text-sm"
                style={{
                  backgroundColor:
                    difference > 0 ? 'var(--success-soft)' : 'var(--warning-soft)',
                  border: `1px solid ${
                    difference > 0 ? 'var(--success-border)' : 'var(--warning-border)'
                  }`,
                }}
              >
                <span style={{ color: 'var(--text-secondary)' }}>Ajuste no caixa:</span>
                <strong
                  className="font-money"
                  style={{
                    color: difference > 0 ? 'var(--success)' : 'var(--warning)',
                  }}
                >
                  {difference > 0 ? '+' : ''}
                  {formatBRL(difference)}
                </strong>
              </div>
            )}

            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Todos os seus ganhos, gastos extras e contas fixas já cadastrados continuam exatamente como estão.
            </p>

            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={onClose}
                className="app-btn-secondary min-h-[50px] rounded-2xl px-4 text-sm font-bold"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!hasChanged) {
                    onClose();
                    return;
                  }
                  setStep('confirm');
                }}
                className="app-btn-primary min-h-[50px] rounded-2xl px-4 text-sm font-bold"
              >
                Continuar
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            <div
              className="rounded-2xl p-4 space-y-2.5"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between text-sm">
                <span style={{ color: 'var(--text-muted)' }}>Saldo anterior</span>
                <span className="font-money font-bold" style={{ color: 'var(--text-secondary)' }}>
                  {formatBRL(currentBalance)}
                </span>
              </div>
              <div
                className="flex items-center justify-between pt-2.5 text-base"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Novo saldo atual
                </span>
                <span
                  className="font-money text-xl font-extrabold"
                  style={{
                    color: targetBalance < 0 ? 'var(--danger)' : 'var(--success)',
                  }}
                >
                  {formatBRL(targetBalance)}
                </span>
              </div>
            </div>

            <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Confirma atualizar seu <strong>Dinheiro na mão</strong> para{' '}
              <strong className="font-money">{formatBRL(targetBalance)}</strong>? Seus lançamentos anteriores não serão apagados nem alterados.
            </p>

            <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setStep('edit')}
                className="app-btn-secondary min-h-[50px] rounded-2xl px-4 text-sm font-bold"
              >
                Voltar e ajustar
              </button>
              <button
                type="button"
                onClick={() => onConfirm(targetBalance)}
                className="app-btn-primary inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold"
              >
                <CheckCircle2 size={18} aria-hidden="true" />
                <span>Confirmar saldo</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

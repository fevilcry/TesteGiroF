import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Gift,
  KeyRound,
  Loader2,
  Lock,
  MessageCircle,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { AccessState } from '../types/app';
import {
  checkRemoteStandardTrialStatus,
  formatExpiryClockBR,
  STANDARD_TRIAL_DAYS,
  type AccessValidationResult,
  type DeviceTrialRegistry,
} from '../utils/accessCode';
import {
  activateAccount,
  formatBrazilianPhone,
  getAccountContact,
  isValidBrazilianPhone,
  isValidDisplayName,
  recoverAccount,
  sanitizeDisplayName,
  saveAccountContact,
} from '../utils/accountAccess';
import { isNetworkAvailable, OFFLINE_MESSAGES } from '../utils/network';
import { formatBRL } from '../utils/format';
import { PIX_PLANS, WHATSAPP_FREE_TRIAL_URL, WHATSAPP_REQUEST_CODE_URL } from '../utils/pix';
import { EntryStepBar } from './EntryStepBar';
import { PageHeaderBand } from './PageHeaderBand';
import { AccountContactFields } from './AccountContactFields';

interface AccessCodeScreenProps {
  access: AccessState;
  profileName: string;
  isExpired: boolean;
  isOnline: boolean;
  previousCode: string;
  previousExpiresAt: number | null;
  deviceRegistry: DeviceTrialRegistry;
  hasExistingFinancialData: boolean;
  profileAlreadyCompleted: boolean;
  onValidated: (
    nextAccess: AccessState,
    updatedRegistry?: DeviceTrialRegistry,
    enteredName?: string
  ) => void;
  onSyncDeviceRegistry?: (updatedRegistry: DeviceTrialRegistry) => void;
  onReviewPresentation: () => void;
}

export function AccessCodeScreen({
  access,
  profileName,
  isExpired,
  isOnline,
  previousCode,
  previousExpiresAt,
  deviceRegistry,
  hasExistingFinancialData,
  profileAlreadyCompleted,
  onValidated,
  onSyncDeviceRegistry,
  onReviewPresentation,
}: AccessCodeScreenProps) {
  const [contact, setContact] = useState(() => {
    const saved = getAccountContact();
    return {
      name: saved?.name || profileName || '',
      phone: formatBrazilianPhone(saved?.phone || ''),
    };
  });
  const [isRecovery, setIsRecovery] = useState(false);
  const [codeInput, setCodeInput] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [selectedPlanTier, setSelectedPlanTier] = useState<'monthly' | 'annual'>('annual');
  const [whatsappOfflineNotice, setWhatsappOfflineNotice] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [validatedSuccess, setValidatedSuccess] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);

  const canOfferFreeTrial = !isExpired && !deviceRegistry.standardTrialUsed;

  const handleWhatsAppClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!isNetworkAvailable()) {
      e.preventDefault();
      setWhatsappOfflineNotice(true);
    } else if (whatsappOfflineNotice) {
      setWhatsappOfflineNotice(false);
    }
  };

  useEffect(() => {
    if (!isOnline || deviceRegistry.standardTrialUsed) return;

    let cancelled = false;
    checkRemoteStandardTrialStatus(deviceRegistry.deviceId).then((res) => {
      if (!cancelled && res.alreadyUsed && res.updatedRegistry) {
        onSyncDeviceRegistry?.(res.updatedRegistry);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    isOnline,
    deviceRegistry.deviceId,
    deviceRegistry.standardTrialUsed,
    onSyncDeviceRegistry,
  ]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSubmittingRef.current || validatedSuccess || isValidating) return;

    const trimmedName = sanitizeDisplayName(contact.name).trim();
    const invalidName = !isRecovery && !isValidDisplayName(trimmedName);
    const invalidPhone = !isValidBrazilianPhone(contact.phone);

    if (invalidName || invalidPhone) {
      setNameError(
        invalidName
          ? 'Digite seu nome ou apelido (somente letras, números e espaços, de 2 a 30 caracteres).'
          : null
      );
      setPhoneError(invalidPhone ? 'Informe um telefone válido com DDD. Ex.: (11) 91234-5678' : null);
      document.getElementById(invalidName ? 'activation-name' : 'activation-phone')?.focus();
      return;
    }

    if (trimmedName || contact.phone.trim()) {
      saveAccountContact({
        name: trimmedName || contact.name,
        phone: formatBrazilianPhone(contact.phone),
      });
    }

    isSubmittingRef.current = true;
    setNameError(null);
    setPhoneError(null);
    setErrorText(null);
    setIsValidating(true);

    let approved = false;

    try {
      const result: AccessValidationResult = isRecovery
        ? { valid: true, nextState: (await recoverAccount(contact.phone, codeInput)).state }
        : await activateAccount(codeInput, { ...contact, name: trimmedName }, access);

      if (!result.valid || !result.nextState) {
        if (result.updatedRegistry) {
          onSyncDeviceRegistry?.(result.updatedRegistry);
        }

        if (result.offlineError) {
          setErrorText(result.error || OFFLINE_MESSAGES.remoteCodeLookup);
        } else if (
          !result.trialAlreadyUsedOnDevice &&
          !isNetworkAvailable() &&
          codeInput.trim().length >= 6
        ) {
          setErrorText(OFFLINE_MESSAGES.remoteCodeLookup);
        } else {
          setErrorText(result.error || 'Código não encontrado ou inválido. Tente novamente.');
        }
        return;
      }

      approved = true;
      setErrorText(null);
      const nextState = result.nextState;
      const updatedRegistry = result.updatedRegistry;

      const successMsg = isRecovery ? 'Acesso recuperado!' :
        nextState.mode === 'standard-trial'
          ? `Período de teste de ${STANDARD_TRIAL_DAYS} dias ativado!`
          : nextState.mode === 'licensed' && nextState.durationLabel && nextState.durationLabel !== 'Permanente'
            ? `${nextState.durationLabel} ativado!`
            : 'Código validado com sucesso!';

      setValidatedSuccess(successMsg);
      onValidated(
        nextState,
        updatedRegistry,
        !isRecovery && isValidDisplayName(trimmedName) ? trimmedName : undefined
      );
    } catch (error) {
      setErrorText(error instanceof Error ? error.message : 'Não foi possível recuperar o acesso.');
    } finally {
      if (!approved) {
        isSubmittingRef.current = false;
        setIsValidating(false);
      }
    }
  };

  return (
    <div
      className="min-h-screen pb-10 transition-colors duration-150"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <PageHeaderBand
        wrapTitle
        kicker={
          isExpired
            ? 'Tempo de acesso encerrado · Renovação'
            : 'Etapa 2 de 3 · Ativação obrigatória'
        }
        title={isRecovery ? 'Recuperar acesso' : isExpired ? 'Renove seu acesso' : 'Ative o Verba'}
        belowContent={
          <div className="space-y-3">
            {!isExpired && <EntryStepBar currentStep={2} variant="on-hero" />}
            <p
              className="max-w-2xl text-sm leading-relaxed sm:text-base"
              style={{ color: 'var(--hero-fg-muted)' }}
            >
              {isExpired
                ? 'Seu tempo de acesso terminou. Digite um novo código válido abaixo para voltar a usar o aplicativo normalmente.'
                : 'Informe seu código de acesso para continuar e liberar o aplicativo.'}
            </p>
          </div>
        }
      />

      <main className="mx-auto -mt-11 w-full max-w-2xl space-y-5 px-4 sm:-mt-14 sm:px-6">
        {/* Expiration Warning Banner */}
        {isExpired && (
          <motion.section
            role="alert"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="app-surface-lift rounded-[24px] p-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              border: '1.5px solid var(--danger-border)',
            }}
          >
            <div className="flex items-start gap-3">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
                style={{
                  backgroundColor: 'var(--danger-soft)',
                  color: 'var(--danger)',
                }}
              >
                <Lock size={22} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 space-y-1">
                <h2
                  className="text-base font-extrabold sm:text-lg"
                  style={{ color: 'var(--danger)' }}
                >
                  {access.transferred ? 'Acesso transferido' : 'Seu código venceu'}
                </h2>
                <p
                  className="text-sm leading-relaxed"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {access.transferred
                    ? 'O acesso está vinculado a outro aparelho. Use Recuperar acesso e fale com o atendimento para transferir novamente.'
                    : `O acesso anterior${previousCode ? ` (${previousCode})` : ''} expirou${previousExpiresAt ? ` em ${formatExpiryClockBR(previousExpiresAt)}` : ''}. Solicite um novo código para continuar.`}
                </p>
                {hasExistingFinancialData && (
                  <p
                    className="pt-1 text-xs font-bold sm:text-sm"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Fique tranquilo: todos os seus ganhos, gastos, contas e perfil continuam salvos com segurança neste aparelho.
                  </p>
                )}
              </div>
            </div>
          </motion.section>
        )}

        {/* Main Code Activation Card */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface-lift rounded-[26px] p-5 sm:p-7"
        >
          <div className="flex items-center gap-3">
            <span
              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <KeyRound size={24} strokeWidth={2.2} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                className="text-lg font-extrabold sm:text-xl"
                style={{ color: 'var(--text-primary)' }}
              >
                Código de ativação
              </h2>
              {deviceRegistry.standardTrialUsed && (
                <p className="text-xs font-semibold sm:text-sm" style={{ color: 'var(--warning)' }}>
                  O período de teste gratuito já foi utilizado neste aparelho.
                </p>
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            {isRecovery && (
              <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                Informe seu telefone e o código de transferência. Se ainda não recebeu,{' '}
                <a href={WHATSAPP_REQUEST_CODE_URL} target="_blank" rel="noopener noreferrer" onClick={handleWhatsAppClick} className="font-bold underline">
                  fale com o atendimento
                </a>.
              </p>
            )}
            <AccountContactFields
              prefix="activation"
              contact={contact}
              onChange={(nextContact) => {
                setContact(nextContact);
                saveAccountContact(nextContact);
                if (nameError && isValidDisplayName(nextContact.name)) {
                  setNameError(null);
                }
                if (phoneError && isValidBrazilianPhone(nextContact.phone)) {
                  setPhoneError(null);
                }
              }}
              disabled={isValidating}
              phoneOnly={isRecovery}
              nameRequired={!isRecovery}
              nameError={nameError}
              phoneRequired
              phoneError={phoneError}
            />
            <div>
              <label
                htmlFor="access-code-input"
                className="block text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {isRecovery ? 'Código de transferência' : 'Código de acesso'}
              </label>
              <input
                id="access-code-input"
                type="text"
                autoCapitalize="characters"
                autoCorrect="off"
                autoComplete="off"
                spellCheck={false}
                placeholder="Digite seu código"
                value={codeInput}
                onChange={(e) => {
                  const nextCode = e.target.value.toUpperCase();
                  setCodeInput(nextCode);
                  if (errorText) setErrorText(null);
                }}
                aria-invalid={Boolean(errorText)}
                disabled={isValidating || Boolean(validatedSuccess)}
                className="app-input font-money mt-2 min-h-[60px] w-full rounded-2xl px-4 text-center text-lg sm:text-xl font-extrabold tracking-wider uppercase"
              />

              {errorText && (
                <p
                  role="alert"
                  className="mt-2.5 flex items-start gap-1.5 text-sm font-bold"
                  style={{ color: 'var(--danger)' }}
                >
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{errorText}</span>
                </p>
              )}

              {validatedSuccess && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.96 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="mt-3 flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-bold"
                  style={{
                    backgroundColor: 'var(--success-soft)',
                    border: '1px solid var(--success-border)',
                    color: 'var(--success)',
                  }}
                >
                  <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
                  <span>
                    {validatedSuccess}{' '}
                    {profileAlreadyCompleted
                      ? 'Reabrindo o aplicativo...'
                      : 'Indo para o seu perfil...'}
                  </span>
                </motion.div>
              )}
            </div>

            {!isOnline && (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-2xl px-4 py-3 text-xs sm:text-sm"
                style={{
                  backgroundColor: 'var(--warning-soft)',
                  border: '1px solid var(--warning-border)',
                  color: 'var(--warning)',
                }}
              >
                <WifiOff size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  Sem internet no momento. É preciso conexão com a internet para validar seu código pela primeira vez.
                </span>
              </div>
            )}

            <button
              type="submit"
              disabled={isValidating || Boolean(validatedSuccess)}
              aria-busy={isValidating}
              className="app-btn-primary flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 text-base font-extrabold sm:text-lg whitespace-nowrap disabled:opacity-75"
            >
              {isValidating ? (
                <>
                  <Loader2 size={20} className="animate-spin" aria-hidden="true" />
                  <span>Validando e ativando...</span>
                </>
              ) : (
                <>
                  <span>
                    {validatedSuccess
                      ? 'Código confirmado'
                      : isRecovery ? 'Recuperar acesso' : 'Validar código e liberar app'}
                  </span>
                  <ArrowRight size={20} strokeWidth={2.5} aria-hidden="true" />
                </>
              )}
            </button>

            <button
              type="button"
              disabled={isValidating}
              className="mx-auto block min-h-11 px-2 text-sm font-bold underline-offset-4 hover:underline disabled:opacity-50"
              style={{ color: 'var(--text-secondary)' }}
              onClick={() => {
                setIsRecovery((current) => !current);
                setCodeInput('');
                setNameError(null);
                setPhoneError(null);
                setErrorText(null);
              }}
            >
              {isRecovery ? 'Voltar para ativação' : 'Recuperar acesso'}
            </button>
          </form>
        </motion.section>

        {/* Request 1-Month Free Trial (or Renewal) Code via WhatsApp */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.04, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface-lift rounded-[24px] p-5"
        >
          <div className="flex items-start gap-3">
            <span
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {canOfferFreeTrial ? (
                <Gift size={21} strokeWidth={2.2} aria-hidden="true" />
              ) : (
                <MessageCircle size={21} strokeWidth={2.2} aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <h2
                className="text-base font-extrabold leading-snug"
                style={{ color: 'var(--text-primary)' }}
              >
                {canOfferFreeTrial
                  ? 'Ainda não tem código? Teste 14 dias grátis'
                  : 'Precisa de um novo código de acesso?'}
              </h2>
              <p
                className="mt-0.5 text-xs sm:text-sm leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {canOfferFreeTrial
                  ? 'Solicite pelo WhatsApp para receber seu código gratuito de 14 dias.'
                  : 'Chame no WhatsApp para solicitar um código de 30 dias ou 365 dias.'}
              </p>
            </div>
          </div>

          <a
            href={canOfferFreeTrial ? WHATSAPP_FREE_TRIAL_URL : WHATSAPP_REQUEST_CODE_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleWhatsAppClick}
            className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm sm:text-base font-extrabold transition-opacity hover:opacity-90 active:scale-[0.99] whitespace-nowrap"
            style={{
              backgroundColor: 'var(--accent-soft)',
              border: '1.5px solid var(--accent)',
              color: 'var(--accent)',
            }}
          >
            <MessageCircle size={19} strokeWidth={2.3} aria-hidden="true" />
            <span>
              {canOfferFreeTrial
                ? 'Solicitar código 14 dias grátis'
                : 'Solicitar um código'}
            </span>
          </a>

          {whatsappOfflineNotice && (
            <p
              role="status"
              className="mt-2.5 flex items-start gap-1.5 text-xs font-bold"
              style={{ color: 'var(--warning)' }}
            >
              <WifiOff size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                Sem internet no momento. Conecte-se para abrir o WhatsApp e solicitar seu código.
              </span>
            </p>
          )}
        </motion.section>

        {/* Plan Prices */}
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.26, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface-lift rounded-[24px] p-5"
        >
          <div>
            <h2
              className="text-base font-extrabold leading-snug"
              style={{ color: 'var(--text-primary)' }}
            >
              Valores dos planos
            </h2>
            <p
              className="mt-0.5 text-xs sm:text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {canOfferFreeTrial
                ? 'Depois dos 14 dias grátis, escolha o plano que preferir:'
                : 'Escolha o plano ideal para continuar usando o aplicativo:'}
            </p>
          </div>

          <div className="mt-4 space-y-3">
            {PIX_PLANS.map((plan) => {
              const isSelected = selectedPlanTier === plan.tier;
              return (
                <button
                  key={plan.tier}
                  type="button"
                  onClick={() => setSelectedPlanTier(plan.tier as 'monthly' | 'annual')}
                  className="flex min-h-[72px] w-full items-center justify-between gap-3 rounded-2xl p-4 text-left transition-colors"
                  style={{
                    backgroundColor: isSelected
                      ? 'var(--accent-soft)'
                      : 'var(--bg-input)',
                    border: `1.5px solid ${
                      isSelected ? 'var(--accent)' : 'var(--border-subtle)'
                    }`,
                  }}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span
                        className="text-sm sm:text-base font-extrabold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {plan.name}
                      </span>
                      {plan.highlight && (
                        <span
                          className="text-xs font-extrabold"
                          style={{ color: 'var(--accent)' }}
                        >
                          · {plan.highlight}
                        </span>
                      )}
                    </div>
                    <p
                      className="mt-0.5 text-xs sm:text-sm"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {plan.subtitle}
                    </p>
                    {plan.savingsText && (
                      <p
                        className="mt-1 text-xs sm:text-sm font-bold"
                        style={{ color: 'var(--accent)' }}
                      >
                        {plan.savingsText}
                      </p>
                    )}
                  </div>
                  <div className="shrink-0 text-right">
                    <span
                      className="font-money block text-base sm:text-lg font-extrabold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {formatBRL(plan.price)}
                    </span>
                    <span
                      className="block text-[11px] font-semibold"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {plan.days === 365 ? 'por ano' : 'por mês'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </motion.section>

        {/* Quiet Footer Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-1">
          <div
            className="flex items-center gap-2 text-xs sm:text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            <ShieldCheck size={16} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <span>Seus dados ficam salvos apenas no seu aparelho.</span>
          </div>

          <button
            type="button"
            onClick={onReviewPresentation}
            className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold sm:text-sm hover:underline whitespace-nowrap"
            style={{ color: 'var(--text-secondary)' }}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            Rever apresentação
          </button>
        </div>
      </main>
    </div>
  );
}

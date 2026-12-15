import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type MouseEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  KeyRound,
  Loader2,
  MessageCircle,
  Palette,
  RotateCcw,
  Sparkles,
  Upload,
} from 'lucide-react';
import { getWidgetDay, homeWidget, isAndroidApp } from '../utils/homeWidget';
import type {
  AccessState,
  AppData,
  FinancialSummary,
  PlanTier,
  RodizioStatus,
  SettingsSubTab,
  ThemeId,
  UserProfile,
} from '../types/app';
import {
  getAccessLockCountdown,
  type DeviceTrialRegistry,
} from '../utils/accessCode';
import {
  activateAccount,
  formatBrazilianPhone,
  getAccountContact,
  isValidBrazilianPhone,
  isValidDisplayName,
  linkAccount,
  sanitizeDisplayName,
  saveAccountContact,
} from '../utils/accountAccess';
import { AccountContactFields } from './AccountContactFields';
import { formatBRL, getTimeGreeting } from '../utils/format';
import { isNetworkAvailable } from '../utils/network';
import { PIX_PLANS, WHATSAPP_REQUEST_CODE_URL } from '../utils/pix';
import { ConfirmDialog } from './ConfirmDialog';
import { PageHeaderBand } from './PageHeaderBand';
import { ShiftReminderSettings } from './ShiftReminderSettings';
import { VerbaBrand } from './VerbaBrand';

interface SettingsTabProps {
  data: AppData;
  summary: FinancialSummary;
  rodizio: RodizioStatus;
  subTab: SettingsSubTab;
  isEmptyState: boolean;
  nowMs: number;
  systemPrefersDark: boolean;
  onChangeSubTab: (subTab: SettingsSubTab) => void;
  onChangeTheme: (theme: ThemeId) => void;
  onToggleLargeText: (enabled: boolean) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onApplyAccessCode: (
    nextAccess: AccessState,
    updatedRegistry?: DeviceTrialRegistry,
    addedDays?: number,
    wasStacked?: boolean
  ) => void;
  onSyncDeviceRegistry?: (updatedRegistry: DeviceTrialRegistry) => void;
  onExportBackup: () => void;
  onImportBackup: (jsonText: string) => void;
  onOpenExport: () => void;
  onStartGuidedTour: () => void;
  onRedoOnboarding: () => void;
  onRestartEntryFlow: () => void;
  onNotify: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const SETTINGS_SUB_TABS: {
  id: SettingsSubTab;
  label: string;
  Icon: typeof Palette;
}[] = [
  { id: 'screen', label: 'Tela e Widget', Icon: Palette },
  { id: 'backup', label: 'Backup', Icon: Database },
  { id: 'plan', label: 'Plano', Icon: KeyRound },
];

const THEME_OPTIONS: {
  id: ThemeId;
  name: string;
  description: string;
  swatches: { bg: string; card: string; accent: string; text: string };
  isSystem?: boolean;
}[] = [
  {
    id: 'system',
    name: 'Automático (Tema do celular)',
    description: 'Reconhece automaticamente se o celular está no modo claro ou escuro.',
    swatches: { bg: '#f3f5f7', card: '#ffffff', accent: '#00dc82', text: '#0b0f14' },
    isSystem: true,
  },
  {
    id: 'clean-light',
    name: 'Verba Claro',
    description: 'Fundo claro limpo com alto contraste e destaques em menta elétrica.',
    swatches: { bg: '#f3f5f7', card: '#ffffff', accent: '#00dc82', text: '#0b0f14' },
  },
  {
    id: 'high-contrast-dark',
    name: 'Verba Escuro',
    description: 'Superfície carbono profunda com menta elétrica para uso confortável à noite.',
    swatches: { bg: '#07090c', card: '#11151b', accent: '#00dc82', text: '#f8fafc' },
  },
  {
    id: 'asphalt-amber',
    name: 'Asfalto Quente',
    description: 'Escuro suave em tons quentes para longos períodos de uso noturno.',
    swatches: { bg: '#0d0c0a', card: '#171613', accent: '#00dc82', text: '#faf7f0' },
  },
];

export function SettingsTab({
  data,
  summary,
  rodizio,
  subTab,
  isEmptyState,
  nowMs,
  systemPrefersDark,
  onChangeSubTab,
  onChangeTheme,
  onToggleLargeText,
  onUpdateProfile,
  onApplyAccessCode,
  onSyncDeviceRegistry,
  onExportBackup,
  onImportBackup,
  onOpenExport,
  onStartGuidedTour,
  onRedoOnboarding,
  onRestartEntryFlow,
  onNotify,
}: SettingsTabProps) {
  const { theme, profile, access } = data;
  const isDevMode = access.mode === 'creator-test';
  const [contact, setContact] = useState(() => {
    const saved = getAccountContact();
    return {
      name: sanitizeDisplayName(profile.name || saved?.name || ''),
      phone: formatBrazilianPhone(saved?.phone || ''),
    };
  });

  useEffect(() => {
    const saved = getAccountContact();
    setContact((prev) => ({
      name: sanitizeDisplayName(profile.name || prev.name || saved?.name || ''),
      phone: formatBrazilianPhone(prev.phone || saved?.phone || ''),
    }));
  }, [profile.name]);
  const [isLinking, setIsLinking] = useState(false);
  const [linkError, setLinkError] = useState('');
  const [renewalNameError, setRenewalNameError] = useState<string | null>(null);
  const [renewalPhoneError, setRenewalPhoneError] = useState<string | null>(null);
  const widgetPreview = getWidgetDay(profile, summary, rodizio);
  const widgetName = profile.name.trim().split(/\s+/)[0] || 'Profissional';
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [confirmAction, setConfirmAction] = useState<
    'onboarding' | 'entry-flow' | null
  >(null);

  const [planKeyMode, setPlanKeyMode] = useState<'need-key' | 'have-key'>('need-key');
  const [selectedPlanTier, setSelectedPlanTier] =
    useState<Exclude<PlanTier, 'trial'>>('annual');
  const [renewCodeInput, setRenewCodeInput] = useState('');
  const [renewCodeError, setRenewCodeError] = useState<string | null>(null);
  const [isRedeemingCode, setIsRedeemingCode] = useState(false);

  const lockCountdown = getAccessLockCountdown(access.expiresAt, nowMs);
  const statusColor =
    lockCountdown.kind === 'expired'
      ? 'var(--danger)'
      : lockCountdown.kind === 'hours' || (lockCountdown.kind === 'days' && lockCountdown.daysLeft <= 5)
        ? 'var(--warning)'
        : 'var(--success)';

  const handleAddWidget = async () => {
    try {
      const { requested } = await homeWidget.pin();
      if (requested) return;
    } catch {
      // Some launchers only support adding widgets from the home screen.
    }
    onNotify('Na tela inicial, toque e segure um espaço vazio e escolha Widgets > Verba.', 'info');
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onImportBackup(reader.result);
      }
    };
    reader.onerror = () => {
      onNotify('Não foi possível ler o arquivo selecionado.', 'error');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleWhatsAppClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!isNetworkAvailable()) {
      e.preventDefault();
      onNotify(
        'Você está sem internet no momento. Conecte-se para abrir o WhatsApp e solicitar seu código.',
        'info'
      );
    }
  };

  const handleRedeemPlanCode = async (e: FormEvent) => {
    e.preventDefault();
    if (isRedeemingCode || isLinking) return;

    const trimmedName = sanitizeDisplayName(contact.name).trim();
    const invalidName = !isValidDisplayName(trimmedName);
    const invalidPhone = !isValidBrazilianPhone(contact.phone);

    if (invalidName || invalidPhone) {
      setRenewalNameError(
        invalidName
          ? 'Digite seu nome ou apelido (somente letras, números e espaços, de 2 a 30 caracteres).'
          : null
      );
      setRenewalPhoneError(invalidPhone ? 'Informe um telefone válido com DDD. Ex.: (11) 91234-5678' : null);
      document.getElementById(invalidName ? 'renewal-name' : 'renewal-phone')?.focus();
      return;
    }

    if (trimmedName || contact.phone.trim()) {
      saveAccountContact({
        name: trimmedName || contact.name,
        phone: formatBrazilianPhone(contact.phone),
      });
    }

    setRenewalNameError(null);
    setRenewalPhoneError(null);
    setRenewCodeError(null);
    setIsRedeemingCode(true);

    try {
      const result = await activateAccount(
        renewCodeInput,
        { ...contact, name: trimmedName },
        access
      );

      if (!result.valid || !result.nextState) {
        if (result.updatedRegistry) {
          onSyncDeviceRegistry?.(result.updatedRegistry);
        }
        setRenewCodeError(result.error || 'Código inválido. Confira e tente novamente.');
        return;
      }

      setRenewCodeInput('');
      setRenewCodeError(null);
      onApplyAccessCode(
        result.nextState,
        result.updatedRegistry,
        result.addedDays,
        result.wasStacked
      );
    } finally {
      setIsRedeemingCode(false);
    }
  };

  const handleLinkAccount = async () => {
    if (isLinking) return;

    const trimmedName = sanitizeDisplayName(contact.name).trim();
    const invalidName = !isValidDisplayName(trimmedName);
    const invalidPhone = !isValidBrazilianPhone(contact.phone);

    if (invalidName || invalidPhone) {
      setRenewalNameError(
        invalidName
          ? 'Digite seu nome ou apelido (somente letras, números e espaços, de 2 a 30 caracteres).'
          : null
      );
      setRenewalPhoneError(invalidPhone ? 'Informe um telefone válido com DDD. Ex.: (11) 91234-5678' : null);
      document.getElementById(invalidName ? 'renewal-name' : 'renewal-phone')?.focus();
      return;
    }

    saveAccountContact({
      name: trimmedName,
      phone: formatBrazilianPhone(contact.phone),
    });

    setRenewalNameError(null);
    setRenewalPhoneError(null);
    setIsLinking(true);
    setLinkError('');
    try {
      const { state } = await linkAccount(access, { ...contact, name: trimmedName });
      onApplyAccessCode(state);
    } catch (error) {
      setLinkError(error instanceof Error ? error.message : 'Não foi possível vincular seu acesso.');
    } finally {
      setIsLinking(false);
    }
  };

  return (
    <div className="pb-4">
      <PageHeaderBand
        kicker="Tela, lembretes, backup e plano"
        title="Configurações"
      />

      <div className="mx-auto -mt-11 w-full max-w-5xl space-y-5 px-4 sm:-mt-14 sm:px-6">
        {/* 3 Spacious Sub-Tabs overlapping the green header */}
        <div
          role="tablist"
          aria-label="Seções de configurações"
          className="app-surface-lift grid grid-cols-3 gap-1.5 rounded-[20px] p-1.5"
        >
          {SETTINGS_SUB_TABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSubTab(id)}
                className="flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-2 py-2 text-xs font-bold transition-colors duration-150 sm:px-3 sm:text-sm whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={16} className="hidden sm:inline shrink-0" aria-hidden="true" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

      {/* ================= SUB-TAB 1: TELA, TEMA E WIDGET ================= */}
      {subTab === 'screen' && (
        <motion.div
          key="settings-screen"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          {/* Direct Letra Maior Toggle */}
          <section className="app-surface rounded-3xl p-5 sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Letra Maior
                </h2>
                <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Aumenta textos, valores em R$ e botões em todas as telas do aplicativo.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={profile.largeText}
                onClick={() => onToggleLargeText(!profile.largeText)}
                className="min-h-[48px] min-w-[112px] rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: profile.largeText
                    ? 'var(--accent)'
                    : 'var(--bg-surface-elevated)',
                  color: profile.largeText
                    ? 'var(--accent-fg)'
                    : 'var(--text-secondary)',
                  border: `1.5px solid ${
                    profile.largeText ? 'var(--accent)' : 'var(--border-strong)'
                  }`,
                }}
              >
                {profile.largeText ? 'Ativado' : 'Desativado'}
              </button>
            </div>
          </section>

          {/* Individual Reminder Controls & Device Diagnostics */}
          <ShiftReminderSettings
            profile={profile}
            onUpdateProfile={onUpdateProfile}
          />

          {/* Theme Selector */}
          <section className="app-surface rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Palette size={19} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Tema do aplicativo
              </h2>
            </div>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
              Por padrão, o app acompanha o modo claro ou escuro do celular. Se preferir, escolha um tema fixo abaixo.
            </p>

            <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
              {THEME_OPTIONS.map((opt) => {
                const selected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onChangeTheme(opt.id)}
                    aria-pressed={selected}
                    className="flex items-center gap-3.5 rounded-2xl p-4 text-left transition-colors duration-150"
                    style={{
                      backgroundColor: selected
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface-elevated)',
                      border: `1.5px solid ${
                        selected ? 'var(--accent)' : 'var(--border-subtle)'
                      }`,
                    }}
                  >
                    {opt.isSystem ? (
                      <div
                        aria-hidden="true"
                        className="grid h-12 w-16 shrink-0 grid-cols-2 overflow-hidden rounded-xl"
                        style={{
                          border: '1px solid rgba(128,128,128,0.28)',
                        }}
                      >
                        <div
                          className="flex flex-col justify-between p-1"
                          style={{ backgroundColor: '#f2f5f3' }}
                        >
                          <span
                            className="h-1.5 w-4 rounded-full"
                            style={{ backgroundColor: '#111827' }}
                          />
                          <div
                            className="h-3.5 w-full rounded-sm"
                            style={{ backgroundColor: '#ffffff' }}
                          />
                        </div>
                        <div
                          className="flex flex-col justify-between p-1"
                          style={{ backgroundColor: '#0b0f14' }}
                        >
                          <span
                            className="ml-auto h-2 w-2 rounded-full"
                            style={{ backgroundColor: '#18b853' }}
                          />
                          <div
                            className="h-3.5 w-full rounded-sm"
                            style={{ backgroundColor: '#141b23' }}
                          />
                        </div>
                      </div>
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-12 w-16 shrink-0 flex-col justify-between rounded-xl p-1.5"
                        style={{
                          backgroundColor: opt.swatches.bg,
                          border: '1px solid rgba(128,128,128,0.28)',
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-1.5 w-8 rounded-full"
                            style={{ backgroundColor: opt.swatches.text }}
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: opt.swatches.accent }}
                          />
                        </div>
                        <div
                          className="h-4 w-full rounded"
                          style={{ backgroundColor: opt.swatches.card }}
                        />
                      </div>
                    )}

                    <div className="min-w-0 flex-1 w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {opt.name}
                        </span>
                        {selected && (
                          <CheckCircle2
                            size={18}
                            style={{ color: 'var(--accent)' }}
                            className="shrink-0"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                      <p
                        className="mt-1 text-xs leading-snug"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {opt.description}
                      </p>
                      {opt.isSystem && selected && (
                        <p
                          className="mt-1 text-xs font-bold"
                          style={{ color: 'var(--accent)' }}
                        >
                          Celular agora em {systemPrefersDark ? 'modo escuro' : 'modo claro'}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start">
            <section className="verba-budget-card rounded-3xl p-4 text-white" aria-label="Prévia do widget">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs" style={{ color: 'var(--verba-card-muted)' }}>{getTimeGreeting()}</p>
                  <p className="truncate text-lg leading-tight font-bold">Olá, {widgetName}</p>
                </div>
                <VerbaBrand variant="icon" surface="dark" size="sm" />
              </div>
              <div className="mt-3 rounded-2xl bg-white/10 px-3.5 py-2.5 text-white">
                <p className="text-xs font-bold" style={{ color: 'var(--verba-card-muted)' }}>Meta de hoje</p>
                <p className="font-money text-xl leading-tight font-extrabold">{widgetPreview.goal}</p>
                {widgetPreview.progress !== null && (
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.min(100, Math.max(0, widgetPreview.progress))}%`,
                        backgroundColor: '#00dc82',
                      }}
                    />
                  </div>
                )}
                {widgetPreview.rodizio && (
                  <p className="mt-1.5 text-xs" style={{ color: 'var(--verba-card-muted)' }}>{widgetPreview.rodizio}</p>
                )}
                <dl className="mt-2 flex gap-3 text-xs">
                  <div className="flex-1">
                    <dt style={{ color: 'var(--verba-card-muted)' }}>Ganhos hoje</dt>
                    <dd className="font-money font-bold text-white">{widgetPreview.earned}</dd>
                  </div>
                  {widgetPreview.remaining && (
                    <div className="flex-1">
                      <dt style={{ color: 'var(--verba-card-muted)' }}>Falta para a meta</dt>
                      <dd className="font-money font-bold" style={{ color: '#00dc82' }}>{widgetPreview.remaining}</dd>
                    </div>
                  )}
                </dl>
              </div>
            </section>
            {isAndroidApp && (
              <section className="app-surface rounded-3xl p-5 space-y-3">
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  Veja a meta de hoje e o rodízio na tela inicial do celular.
                </p>
                <button
                  type="button"
                  onClick={handleAddWidget}
                  className="app-btn-primary flex min-h-[52px] w-full items-center justify-center rounded-2xl px-4 text-sm"
                >
                  Adicionar widget à tela inicial
                </button>
              </section>
            )}
          </div>
        </motion.div>
      )}

      {/* ================= SUB-TAB 2: BACKUP E DADOS ================= */}
      {subTab === 'backup' && (
        <motion.section
          key="settings-backup"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface rounded-3xl p-5 sm:p-6"
        >
          <h2
            className="text-base font-bold sm:text-lg"
            style={{ color: 'var(--text-primary)' }}
          >
            Backup e dados salvos no aparelho
          </h2>
          <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
            Tudo fica salvo automaticamente neste celular. Faça uma cópia para não perder nada se trocar de aparelho.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleFileChange}
            className="hidden"
          />

          <div
            className="mt-5 divide-y"
            style={{
              borderTop: '1px solid var(--border-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={onOpenExport}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 py-4 text-left transition-opacity hover:opacity-80"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <span className="block text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  Exportar ganhos e gastos (Planilha, Foto ou Texto)
                </span>
                <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Baixe em Excel/CSV, gere foto resumo ou copie o texto pronto para analisar em IA
                </span>
              </div>
              <ArrowUpRight size={20} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onExportBackup}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 py-4 text-left transition-opacity hover:opacity-80"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <span className="block text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  Salvar cópia (Exportar JSON)
                </span>
                <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Baixa um arquivo com todos os seus ganhos, gastos e contas
                </span>
              </div>
              <Download size={20} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 py-4 text-left transition-opacity hover:opacity-80"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <span className="block text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  Restaurar cópia (Importar JSON)
                </span>
                <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Traz de volta seus dados de um backup salvo antes
                </span>
              </div>
              <Upload size={20} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={onStartGuidedTour}
              className="flex min-h-[68px] w-full items-center justify-between gap-3 py-4 text-left transition-opacity hover:opacity-80"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <span className="block text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  Abrir guia passo a passo do app
                </span>
                <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Mostra onde preencher ganhos, gastos e contas na tela sem alterar seus dados
                </span>
              </div>
              <Sparkles size={20} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
            </button>

            {isDevMode && (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmAction('onboarding')}
                  className="flex min-h-[68px] w-full items-center justify-between gap-3 py-4 text-left transition-opacity hover:opacity-80"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <span className="block text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      Refazer cadastro inicial do usuário
                    </span>
                    <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                      Reabre a tela de perfil obrigatório (Etapa 3) sem apagar seus dados
                    </span>
                  </div>
                  <RotateCcw size={20} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => setConfirmAction('entry-flow')}
                  className="flex min-h-[68px] w-full items-center justify-between gap-3 pt-4 text-left transition-opacity hover:opacity-80"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <span className="block text-sm sm:text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      Rever entrada completa (3 etapas)
                    </span>
                    <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                      Testa novamente Apresentação → Código de acesso → Cadastro (sem apagar seus dados)
                    </span>
                  </div>
                  <RotateCcw size={20} style={{ color: 'var(--info)' }} className="shrink-0" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </motion.section>
      )}

      {/* ================= SUB-TAB 3: PLANO E ACESSO ================= */}
      {subTab === 'plan' && (
        <motion.section
          key="settings-plan"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface rounded-3xl p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <KeyRound size={19} style={{ color: 'var(--accent)' }} aria-hidden="true" />
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Plano e acesso
              </h2>
            </div>
            <span
              className="text-xs sm:text-sm font-bold whitespace-nowrap"
              style={{ color: statusColor }}
            >
              {lockCountdown.statusLabel}
            </span>
          </div>

          {/* Access Lock Countdown Banner */}
          <div
            className="mt-4 rounded-2xl p-4"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div className="flex items-start gap-3">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor:
                    lockCountdown.kind === 'expired'
                      ? 'var(--danger-soft)'
                      : lockCountdown.kind === 'hours' ||
                          (lockCountdown.kind === 'days' && lockCountdown.daysLeft <= 5)
                        ? 'var(--warning-soft)'
                        : 'var(--accent-soft)',
                  color: statusColor,
                }}
              >
                <Clock size={19} aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className="text-sm sm:text-base font-extrabold leading-snug"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {lockCountdown.headline}
                </p>
                <p
                  className="mt-1 text-xs sm:text-sm leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {lockCountdown.detail}
                </p>
              </div>
            </div>
          </div>

          {/* Key Status Toggle Switch */}
          <div
            role="tablist"
            aria-label="Você já tem uma chave de acesso?"
            className="mt-4 grid grid-cols-2 gap-1.5 rounded-2xl p-1.5"
            style={{
              backgroundColor: 'var(--bg-surface-elevated)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              role="tab"
              aria-selected={planKeyMode === 'need-key'}
              onClick={() => setPlanKeyMode('need-key')}
              className="flex min-h-[48px] items-center justify-center rounded-xl px-2.5 py-2 text-center text-xs font-extrabold leading-tight transition-colors sm:text-sm"
              style={{
                backgroundColor: planKeyMode === 'need-key' ? 'var(--accent)' : 'transparent',
                color: planKeyMode === 'need-key' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              Ainda não tenho uma chave
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={planKeyMode === 'have-key'}
              onClick={() => setPlanKeyMode('have-key')}
              className="flex min-h-[48px] items-center justify-center rounded-xl px-2.5 py-2 text-center text-xs font-extrabold leading-tight transition-colors sm:text-sm"
              style={{
                backgroundColor: planKeyMode === 'have-key' ? 'var(--accent)' : 'transparent',
                color: planKeyMode === 'have-key' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              Já tenho uma chave
            </button>
          </div>

          {planKeyMode === 'need-key' ? (
            <>
              {/* Two Plans Only: Mensal & Anual */}
              <div className="mt-4 space-y-3">
                {PIX_PLANS.map((plan) => {
                  const isSelected = selectedPlanTier === plan.tier;
                  return (
                    <button
                      key={plan.tier}
                      type="button"
                      onClick={() => setSelectedPlanTier(plan.tier)}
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

              {/* Request Code via WhatsApp CTA */}
              <a
                href={WHATSAPP_REQUEST_CODE_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={handleWhatsAppClick}
                className="app-btn-primary mt-5 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-base font-extrabold whitespace-nowrap"
              >
                <MessageCircle size={19} aria-hidden="true" />
                <span>Solicitar um código</span>
              </a>
            </>
          ) : (
            /* Redeem / Stack 30-day or 365-day Code */
            <form
              onSubmit={handleRedeemPlanCode}
              noValidate
              className="mt-4 space-y-3"
            >
              <div>
                <label
                  htmlFor="settings-renew-code"
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Já recebeu sua chave? Ative aqui
                </label>
                <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Ao inserir um código de 30 dias ou 365 dias, os novos dias são somados automaticamente ao tempo que já está ativo.
                </p>
              </div>

              <AccountContactFields
                prefix="renewal"
                contact={contact}
                onChange={(nextContact) => {
                  setContact(nextContact);
                  saveAccountContact(nextContact);
                  if (renewalNameError && isValidDisplayName(nextContact.name)) {
                    setRenewalNameError(null);
                  }
                  if (renewalPhoneError && isValidBrazilianPhone(nextContact.phone)) {
                    setRenewalPhoneError(null);
                  }
                }}
                disabled={isLinking || isRedeemingCode}
                nameRequired
                nameError={renewalNameError}
                phoneRequired
                phoneError={renewalPhoneError}
              />
              {!access.accountId && access.code && access.mode !== 'creator-test' && lockCountdown.kind !== 'permanent' && (
                <button type="button" disabled={isLinking || isRedeemingCode} onClick={handleLinkAccount}
                  className="app-btn-secondary min-h-11 rounded-xl px-3 text-sm font-bold">
                  {isLinking ? 'Vinculando…' : 'Vincular meu acesso atual'}
                </button>
              )}
              {linkError && <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>{linkError}</p>}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="settings-renew-code"
                  type="text"
                  autoCapitalize="characters"
                  autoCorrect="off"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="Digite seu código"
                  value={renewCodeInput}
                  onChange={(e) => {
                    const nextCode = e.target.value.toUpperCase();
                    setRenewCodeInput(nextCode);
                    if (renewCodeError) setRenewCodeError(null);
                  }}
                  disabled={isRedeemingCode || isLinking}
                  className="app-input font-money min-h-[50px] flex-1 rounded-2xl px-4 text-center text-base font-extrabold tracking-wider uppercase sm:text-left"
                />
                <button
                  type="submit"
                  disabled={isRedeemingCode}
                  className="app-btn-primary flex min-h-[50px] shrink-0 items-center justify-center gap-2 rounded-2xl px-5 text-sm font-extrabold whitespace-nowrap disabled:opacity-70"
                >
                  {isRedeemingCode ? (
                    <>
                      <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                      <span>Validando...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound size={16} aria-hidden="true" />
                      <span>Ativar e somar dias</span>
                    </>
                  )}
                </button>
              </div>

              {renewCodeError && (
                <p
                  role="alert"
                  className="flex items-start gap-1.5 text-xs sm:text-sm font-bold"
                  style={{ color: 'var(--danger)' }}
                >
                  <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>{renewCodeError}</span>
                </p>
              )}
            </form>
          )}
        </motion.section>
      )}

      {/* Dev Confirmation Dialogs */}
      {isDevMode && (
        <>
          <ConfirmDialog
            open={confirmAction === 'onboarding'}
            title="Refazer cadastro inicial?"
            description="A tela inicial obrigatória do usuário será exibida novamente para você revisar ou testar. Seus ganhos, gastos e contas continuam salvos."
            confirmLabel="Sim, refazer cadastro"
            cancelLabel="Cancelar"
            tone="warning"
            onConfirm={() => {
              setConfirmAction(null);
              onRedoOnboarding();
            }}
            onCancel={() => setConfirmAction(null)}
          />

          <ConfirmDialog
            open={confirmAction === 'entry-flow'}
            title="Rever fluxo inicial de 3 etapas?"
            description="Você voltará para a apresentação inicial, seguida do código de acesso e cadastro do perfil. Seus ganhos, gastos e contas continuam salvos normalmente."
            confirmLabel="Sim, testar 3 etapas"
            cancelLabel="Cancelar"
            tone="warning"
            onConfirm={() => {
              setConfirmAction(null);
              onRestartEntryFlow();
            }}
            onCancel={() => setConfirmAction(null)}
          />
        </>
      )}
      </div>
    </div>
  );
}

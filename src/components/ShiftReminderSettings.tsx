import { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Briefcase,
  Utensils,
  Wallet,
} from 'lucide-react';
import { ReminderOptInChoice } from './ReminderOptInChoice';
import type { UserProfile } from '../types/app';
import { isAndroidApp } from '../utils/homeWidget';
import {
  getDefaultDailyCloseTime,
  getReminderStatusSafe,
  hasAnyReminderEnabled,
  isValidTimeHHMM,
  shiftReminders,
  syncShiftReminders,
  type ReminderPermissionTarget,
  type ReminderStatus,
} from '../utils/shiftReminders';

export interface ShiftReminderSettingsProps {
  profile: UserProfile;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  variant?: 'card' | 'embedded';
}

export function ShiftReminderSettings({
  profile,
  onUpdateProfile,
  variant = 'card',
}: ShiftReminderSettingsProps) {
  const [status, setStatus] = useState<ReminderStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const workStartEnabled = profile.workStartReminderEnabled ?? true;
  const mealEnabled = profile.mealReminderEnabled ?? true;
  const dailyCloseEnabled = profile.dailyCloseReminderEnabled ?? true;
  const dailyCloseTime = getDefaultDailyCloseTime(profile);
  const anyEnabled = hasAnyReminderEnabled(profile);
  const optedIn = profile.remindersOptIn ?? anyEnabled;
  const hasWorkHours =
    profile.shiftStart !== profile.shiftEnd && profile.weeklyDaysOff.length < 7;

  const refreshStatus = useCallback(async () => {
    setLoading(true);
    try {
      const next = await getReminderStatusSafe(profile);
      setStatus(next);
      setError('');
    } catch {
      setError('Não foi possível consultar o status dos lembretes neste aparelho.');
    } finally {
      setLoading(false);
    }
  }, [profile]);

  useEffect(() => {
    void refreshStatus();
    const onResume = () => {
      void refreshStatus();
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    return () => {
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
    };
  }, [refreshStatus]);

  const applyProfilePatch = async (patch: Partial<UserProfile>) => {
    const nextProfile: UserProfile = { ...profile, ...patch };
    onUpdateProfile(patch);

    if (!isAndroidApp) {
      setStatus(await getReminderStatusSafe(nextProfile));
      return;
    }

    setBusy(true);
    setError('');
    try {
      await syncShiftReminders(nextProfile);
      const nextAnyEnabled = hasAnyReminderEnabled(nextProfile);
      const nextStatus = await shiftReminders.setEnabled({ enabled: nextAnyEnabled });
      setStatus(nextStatus);
    } catch {
      setError('Não foi possível atualizar os lembretes no Android.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestNotifications = async () => {
    if (!isAndroidApp) return;
    setBusy(true);
    setError('');
    try {
      await syncShiftReminders(profile);
      const nextStatus = await shiftReminders.requestNotificationPermission();
      setStatus(nextStatus);
      if (anyEnabled) {
        const enabledStatus = await shiftReminders.setEnabled({ enabled: true });
        setStatus(enabledStatus);
      }
    } catch {
      setError('Não foi possível solicitar permissão de notificações.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenSettings = async (permission: ReminderPermissionTarget) => {
    if (!isAndroidApp) return;
    setError('');
    try {
      await shiftReminders.openSettings({ permission });
    } catch {
      setError('Não foi possível abrir as configurações do Android.');
    }
  };

  const content = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2
            className="flex items-center gap-2 text-base font-bold sm:text-lg"
            style={{ color: 'var(--text-primary)' }}
          >
            <Bell size={19} style={{ color: 'var(--accent)' }} aria-hidden="true" />
            <span>Lembretes e notificações</span>
          </h2>
          <p className="mt-1 text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Escolha os avisos que fazem sentido para a sua rotina.
          </p>
        </div>
      </div>


      <ReminderOptInChoice enabled={optedIn} disabled={busy}
        onChange={(remindersOptIn) => {
          if (remindersOptIn !== optedIn) void applyProfilePatch({ remindersOptIn });
        }} />
      {optedIn && (


      <div
        className="divide-y rounded-2xl px-4"
        style={{
          backgroundColor: 'var(--bg-surface-elevated)',
          border: '1px solid var(--border-subtle)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* 1. Work start reminder */}
        <div className="py-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: workStartEnabled ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: workStartEnabled ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <Briefcase size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p id="reminder-work-start-label" className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Lembrete de ir trabalhar
                </p>
                <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Aviso 15 min antes do início do turno nos seus dias de trabalho.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-labelledby="reminder-work-start-label"
              aria-checked={workStartEnabled}
              disabled={busy}
              onClick={() => void applyProfilePatch({ workStartReminderEnabled: !workStartEnabled })}
              className="min-h-[42px] min-w-[96px] shrink-0 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: workStartEnabled ? 'var(--accent)' : 'var(--bg-surface)',
                color: workStartEnabled ? 'var(--accent-fg)' : 'var(--text-secondary)',
                border: `1.5px solid ${workStartEnabled ? 'var(--accent)' : 'var(--border-strong)'}`,
              }}
            >
              {workStartEnabled ? 'Ativado' : 'Desativado'}
            </button>
          </div>
        </div>

        {/* 2. Meal / hydration reminder */}
        <div className="py-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: mealEnabled ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: mealEnabled ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <Utensils size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p id="reminder-meal-label" className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Lembrete de alimentação
                </p>
                <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Pausas durante o turno para beber água e fazer sua refeição.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-labelledby="reminder-meal-label"
              aria-checked={mealEnabled}
              disabled={busy}
              onClick={() => void applyProfilePatch({ mealReminderEnabled: !mealEnabled })}
              className="min-h-[42px] min-w-[96px] shrink-0 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: mealEnabled ? 'var(--accent)' : 'var(--bg-surface)',
                color: mealEnabled ? 'var(--accent-fg)' : 'var(--text-secondary)',
                border: `1.5px solid ${mealEnabled ? 'var(--accent)' : 'var(--border-strong)'}`,
              }}
            >
              {mealEnabled ? 'Ativado' : 'Desativado'}
            </button>
          </div>

          {(workStartEnabled || mealEnabled) && (
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div>
                <label
                  htmlFor="settings-reminder-shift-start"
                  className="block text-xs font-bold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Início do turno
                </label>
                <input
                  id="settings-reminder-shift-start"
                  type="time"
                  value={profile.shiftStart}
                  onChange={(e) => {
                    if (isValidTimeHHMM(e.target.value)) {
                      void applyProfilePatch({ shiftStart: e.target.value });
                    }
                  }}
                  className="app-input font-money mt-1 min-h-[46px] w-full rounded-xl px-3 text-sm font-bold"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-reminder-shift-end"
                  className="block text-xs font-bold"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Fim do turno
                </label>
                <input
                  id="settings-reminder-shift-end"
                  type="time"
                  value={profile.shiftEnd}
                  onChange={(e) => {
                    if (isValidTimeHHMM(e.target.value)) {
                      void applyProfilePatch({ shiftEnd: e.target.value });
                    }
                  }}
                  className="app-input font-money mt-1 min-h-[46px] w-full rounded-xl px-3 text-sm font-bold"
                />
              </div>
            </div>
          )}

          {(workStartEnabled || mealEnabled) && !hasWorkHours && (
            <p className="text-xs font-semibold" style={{ color: 'var(--warning)' }}>
              Informe horários de início e fim diferentes e deixe pelo menos um dia de trabalho na semana.
            </p>
          )}
        </div>

        {/* 3. Daily close / log earnings & expenses reminder */}
        <div className="py-4 space-y-3" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <span
                className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: dailyCloseEnabled ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  color: dailyCloseEnabled ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <Wallet size={17} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p id="reminder-daily-close-label" className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Lembrete de lançar ganhos e gastos
                </p>
                <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  Aviso no fim do dia para fechar o caixa. Ao tocar na notificação, abre direto na aba Lançar.
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-labelledby="reminder-daily-close-label"
              aria-checked={dailyCloseEnabled}
              disabled={busy}
              onClick={() => void applyProfilePatch({ dailyCloseReminderEnabled: !dailyCloseEnabled })}
              className="min-h-[42px] min-w-[96px] shrink-0 rounded-xl px-3 text-xs font-bold transition-colors whitespace-nowrap"
              style={{
                backgroundColor: dailyCloseEnabled ? 'var(--accent)' : 'var(--bg-surface)',
                color: dailyCloseEnabled ? 'var(--accent-fg)' : 'var(--text-secondary)',
                border: `1.5px solid ${dailyCloseEnabled ? 'var(--accent)' : 'var(--border-strong)'}`,
              }}
            >
              {dailyCloseEnabled ? 'Ativado' : 'Desativado'}
            </button>
          </div>

          {dailyCloseEnabled && (
            <div className="max-w-xs pt-1">
              <label
                htmlFor="settings-daily-close-time"
                className="block text-xs font-bold"
                style={{ color: 'var(--text-secondary)' }}
              >
                Horário para lançar ganhos e gastos
              </label>
              <input
                id="settings-daily-close-time"
                type="time"
                value={dailyCloseTime}
                onChange={(e) => {
                  if (isValidTimeHHMM(e.target.value)) {
                    void applyProfilePatch({ dailyCloseReminderTime: e.target.value });
                  }
                }}
                className="app-input font-money mt-1 min-h-[46px] w-full rounded-xl px-3 text-sm font-bold"
              />
            </div>
          )}

          {dailyCloseEnabled && profile.weeklyDaysOff.length >= 7 && (
            <p className="text-xs font-semibold" style={{ color: 'var(--warning)' }}>
              Todos os dias da semana estão marcados como folga. Deixe ao menos um dia útil para receber o aviso.
            </p>
          )}
        </div>
      </div>

      )}
      {variant === 'card' && profile.onboardingCompleted && optedIn && (
        <details className="app-surface-elevated rounded-2xl px-4 py-3">
          <summary className="cursor-pointer text-sm font-bold">Não estou recebendo notificações</summary>
          <div className="mt-3 space-y-3 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {!isAndroidApp ? (
              <p>Os lembretes funcionam no aplicativo Android. Abra o app instalado para verificar a entrega.</p>
            ) : (
              <>
                {!anyEnabled && <p>Escolha ao menos um lembrete para começar a receber avisos.</p>}
                {loading && <p role="status">Verificando as permissões…</p>}
                {status && !status.allowed && (
                  <div className="space-y-2">
                    <p>Permita que o Verba envie notificações nas configurações do Android.</p>
                    <button type="button" disabled={busy} className="app-btn-secondary rounded-xl px-3 py-2 text-xs"
                      onClick={() => void (status.permissionGranted ? handleOpenSettings('notifications') : handleRequestNotifications())}>
                      Permitir notificações
                    </button>
                    {!status.permissionGranted && (
                      <button type="button" disabled={busy} className="ml-2 text-xs font-bold underline"
                        onClick={() => void handleOpenSettings('notifications')}>Abrir configurações</button>
                    )}
                  </div>
                )}
                {status && !status.exact && (
                  <div className="space-y-2">
                    <p>Se os avisos chegam atrasados, confira a permissão de alarmes e lembretes.</p>
                    <button type="button" className="app-btn-secondary rounded-xl px-3 py-2 text-xs"
                      onClick={() => void handleOpenSettings('exact')}>Abrir alarmes e lembretes</button>
                  </div>
                )}
                {status && (!status.ignoringBatteryOptimizations || status.backgroundRestricted) && (
                  <div className="space-y-2">
                    <p>Se os avisos param com a tela desligada, confira se o Android limita o app em segundo plano.</p>
                    <button type="button" className="app-btn-secondary rounded-xl px-3 py-2 text-xs"
                      onClick={() => void handleOpenSettings('battery')}>Abrir configurações de bateria</button>
                  </div>
                )}
                {status?.allowed && status.exact && status.ignoringBatteryOptimizations && !status.backgroundRestricted &&
                  <p>As permissões estão liberadas. Confira os horários e dias de trabalho cadastrados.</p>}
                <button type="button" disabled={loading || busy} className="text-xs font-bold underline"
                  onClick={() => void refreshStatus()}>Verificar novamente</button>
              </>
            )}
          </div>
        </details>
      )}
      {error && <p role="alert" className="text-xs" style={{ color: 'var(--danger)' }}>{error}</p>}
    </div>
  );

  if (variant === 'embedded') {
    return (
      <div className="mt-5 border-t pt-5" style={{ borderColor: 'var(--border-subtle)' }}>
        {content}
      </div>
    );
  }

  return <section className="app-surface rounded-3xl p-5 sm:p-6">{content}</section>;
}

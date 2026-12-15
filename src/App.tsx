import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { AccessCodeScreen } from './components/AccessCodeScreen';
import { BottomNav } from './components/BottomNav';
import { DailyGoalWidget } from './components/DailyGoalWidget';
import { Toast, type ToastMessage } from './components/Toast';
import { useOnlineStatus } from './hooks/usePWAInstall';
import { getAccountContact, syncAccountAccess } from './utils/accountAccess';
import type {
  AccessState,
  AppData,
  BillStatus,
  DeliveryEntry,
  ExtraExpense,
  FixedBill,
  HelpSubTab,
  LaunchSubTab,
  OverviewSubTab,
  SettingsSubTab,
  TabId,
  ThemeId,
  UserProfile,
  UserSubTab,
} from './types/app';
import {
  formatRemainingAccessTime,
  getOrCreateDeviceRegistry,
  isAccessActive,
  isAccessExpired,
  type DeviceTrialRegistry,
} from './utils/accessCode';
import {
  computeFinancialSummary,
  generateDynamicAdvice,
} from './utils/finance';
import type { ParsedStatementItem } from './utils/bankStatement';
import { formatBRL, formatDateBR, generateId, toISODate } from './utils/format';
import { isAndroidApp, syncHomeWidget } from './utils/homeWidget';
import {
  hasAnyReminderEnabled,
  shiftReminders,
  syncShiftReminders,
} from './utils/shiftReminders';
import { getNextRecurrenceStep, isRecurringActive } from './utils/recurrence';
import { evaluateRodizio } from './utils/rodizio';
import {
  exportBackupJSON,
  loadAppData,
  sanitizeAppData,
  saveAppData,
} from './utils/storage';
import {
  applyThemeToDocument,
  getSystemPrefersDark,
  resolveTheme,
  subscribeSystemTheme,
} from './utils/theme';

const GuidedTourOverlay = lazy(() => import('./components/GuidedTourOverlay').then((m) => ({ default: m.GuidedTourOverlay })));
const HelpTab = lazy(() => import('./components/HelpTab').then((m) => ({ default: m.HelpTab })));
const LaunchTab = lazy(() => import('./components/LaunchTab').then((m) => ({ default: m.LaunchTab })));
const OnboardingScreen = lazy(() => import('./components/OnboardingScreen').then((m) => ({ default: m.OnboardingScreen })));
const OverviewTab = lazy(() => import('./components/OverviewTab').then((m) => ({ default: m.OverviewTab })));
const SettingsTab = lazy(() => import('./components/SettingsTab').then((m) => ({ default: m.SettingsTab })));
const UserTab = lazy(() => import('./components/UserTab').then((m) => ({ default: m.UserTab })));
const WelcomeMotionScreen = lazy(() => import('./components/WelcomeMotionScreen').then((m) => ({ default: m.WelcomeMotionScreen })));

const OVERVIEW_SUBS: OverviewSubTab[] = ['summary', 'reports', 'goals'];
const LAUNCH_SUBS: LaunchSubTab[] = ['deliveries', 'extras', 'bills', 'import'];
const USER_SUBS: UserSubTab[] = ['profile', 'routine'];
const SETTINGS_SUBS: SettingsSubTab[] = ['screen', 'backup', 'plan'];
const HELP_SUBS: HelpSubTab[] = ['start', 'glossary'];

function readInitialModeFromUrl(): { widgetMode: boolean; initialTab: TabId } {
  if (typeof window === 'undefined') {
    return { widgetMode: false, initialTab: 'overview' };
  }
  const params = new URLSearchParams(window.location.search);
  const widgetMode = params.get('modo') === 'widget';
  const aba = params.get('aba');
  const initialTab: TabId =
    aba === 'lancar'
      ? 'launch'
      : aba === 'usuario'
        ? 'user'
        : aba === 'config'
          ? 'settings'
          : aba === 'ajuda'
            ? 'help'
            : 'overview';
  return { widgetMode, initialTab };
}

export default function App() {
  const initialUrl = useMemo(() => readInitialModeFromUrl(), []);
  const [data, setData] = useState<AppData>(() => loadAppData());
  const [widgetMode, setWidgetMode] = useState<boolean>(initialUrl.widgetMode);
  const [activeTab, setActiveTab] = useState<TabId>(initialUrl.initialTab);
  const [overviewSubTab, setOverviewSubTab] = useState<OverviewSubTab>('summary');
  const [launchSubTab, setLaunchSubTab] = useState<LaunchSubTab>('deliveries');
  const [userSubTab, setUserSubTab] = useState<UserSubTab>('profile');
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('screen');
  const [helpSubTab, setHelpSubTab] = useState<HelpSubTab>('start');
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [deviceRegistry, setDeviceRegistry] = useState<DeviceTrialRegistry>(() =>
    getOrCreateDeviceRegistry()
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [reviewingIntro, setReviewingIntro] = useState(false);
  const [guidedTourOpen, setGuidedTourOpen] = useState(false);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    getSystemPrefersDark()
  );
  const toastTimerRef = useRef<number | null>(null);
  const wasAccessActiveRef = useRef<boolean>(isAccessActive(data.access, Date.now()));
  const isOnline = useOnlineStatus();

  const notify = (text: string, tone: ToastMessage['tone'] = 'success') => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), text, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  useEffect(() => {
    return subscribeSystemTheme(setSystemPrefersDark);
  }, []);

  const resolvedTheme = resolveTheme(data.theme, systemPrefersDark);

  useEffect(() => {
    applyThemeToDocument(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-large-text',
      data.profile.largeText ? 'true' : 'false'
    );
  }, [data.profile.largeText]);

  useEffect(() => {
    saveAppData(data);
  }, [data]);

  const accessActive = isAccessActive(data.access, nowMs);
  const accessExpired = isAccessExpired(data.access, nowMs);

  // Update the app only at an access expiry, a new calendar day or when it comes back into view.
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      setNowMs(now);
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      const expiry = data.access.expiresAt ?? 0;
      const next = expiry > now ? Math.min(expiry, midnight.getTime()) : midnight.getTime();
      timer = window.setTimeout(refresh, Math.max(1, next - now));
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [data.access.expiresAt]);

  useEffect(() => {
    if (!isOnline || !data.access.accountId) return;
    let cancelled = false;
    let checking = false;
    const refresh = () => {
      if (document.visibilityState === 'hidden' || checking) return;
      checking = true;
      void syncAccountAccess(data.access).then((next) => {
        if (!next || cancelled) return;
        setData((previous) => previous.access === data.access ? { ...previous, access: next } : previous);
      }).catch(() => {
        // The cached expiry is used when the server is unavailable.
      }).finally(() => { checking = false; });
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    const timer = window.setInterval(refresh, 15 * 60 * 1000);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(timer);
    };
  }, [data.access, isOnline]);

  useEffect(() => {
    if (wasAccessActiveRef.current && !accessActive && accessExpired) {
      if (widgetMode) {
        setWidgetModeAndUrl(false);
      }
      notify(
        data.access.transferred
          ? 'Seu acesso foi transferido para outro aparelho.'
          : 'Seu tempo de acesso expirou. Digite um novo código para continuar.',
        'info'
      );
    }
    wasAccessActiveRef.current = accessActive;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessActive, accessExpired]);

  const setWidgetModeAndUrl = (enabled: boolean) => {
    setWidgetMode(enabled);
    try {
      const url = new URL(window.location.href);
      if (enabled) {
        url.searchParams.set('modo', 'widget');
      } else {
        url.searchParams.delete('modo');
      }
      window.history.replaceState({}, '', url.toString());
    } catch {
      // Ignore history errors in restricted contexts
    }
  };

  const today = toISODate(new Date(nowMs));
  const {
    shiftStart,
    shiftEnd,
    weeklyDaysOff,
    daysOffDates,
    workStartReminderEnabled,
    mealReminderEnabled,
    dailyCloseReminderEnabled,
    dailyCloseReminderTime,
    remindersOptIn,
  } = data.profile;
  useEffect(() => {
    if (isAndroidApp) {
      void syncShiftReminders({
        shiftStart,
        shiftEnd,
        weeklyDaysOff,
        daysOffDates,
        workStartReminderEnabled,
        mealReminderEnabled,
        dailyCloseReminderEnabled,
        dailyCloseReminderTime,
        remindersOptIn,
      }).catch(console.error);
    }
  }, [
    shiftStart,
    shiftEnd,
    weeklyDaysOff,
    daysOffDates,
    workStartReminderEnabled,
    mealReminderEnabled,
    dailyCloseReminderEnabled,
    dailyCloseReminderTime,
    remindersOptIn,
  ]);

  useEffect(() => {
    if (!isAndroidApp) return;
    let active = true;
    const applyLaunchTarget = (target?: { tab?: string; subTab?: string }) => {
      if (!active || !target?.tab) return;
      if (target.tab === 'launch') {
        const subTab: LaunchSubTab = LAUNCH_SUBS.includes(target.subTab as LaunchSubTab)
          ? (target.subTab as LaunchSubTab)
          : 'deliveries';
        setWidgetMode(false);
        setActiveTab('launch');
        setLaunchSubTab(subTab);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    const checkPendingTarget = () => {
      void shiftReminders.consumeLaunchTarget().then(applyLaunchTarget).catch(() => {
        // Ignore if plugin method is unavailable on older builds.
      });
    };
    checkPendingTarget();
    const listenerPromise = shiftReminders.addListener('reminderOpened', applyLaunchTarget);
    document.addEventListener('visibilitychange', checkPendingTarget);
    window.addEventListener('focus', checkPendingTarget);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', checkPendingTarget);
      window.removeEventListener('focus', checkPendingTarget);
      void listenerPromise.then((handle) => handle.remove()).catch(() => {});
    };
  }, []);
  const summary = useMemo(() => computeFinancialSummary(data, today), [data, today]);
  useEffect(() => {
    if (!isAndroidApp) return;
    const timer = window.setTimeout(() => {
      void syncHomeWidget(data, today, accessActive).catch(console.error);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [data, today, accessActive]);
  const rodizio = useMemo(
    () => evaluateRodizio(data.profile, summary.referenceDate),
    [data.profile, summary.referenceDate]
  );
  const advice = useMemo(
    () => generateDynamicAdvice(data, summary, rodizio),
    [data, summary, rodizio]
  );

  const isEmptyState =
    data.deliveries.length === 0 &&
    data.extraExpenses.length === 0 &&
    data.fixedBills.length === 0 &&
    data.profile.initialBalance === 0;

  const handleNavigate = (
    tab: TabId,
    subTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab | HelpSubTab,
    behavior: ScrollBehavior = 'smooth'
  ) => {
    if (widgetMode) {
      setWidgetModeAndUrl(false);
    }
    setActiveTab(tab);
    if (subTab) {
      if (tab === 'overview' && OVERVIEW_SUBS.includes(subTab as OverviewSubTab)) {
        setOverviewSubTab(subTab as OverviewSubTab);
      } else if (tab === 'launch' && LAUNCH_SUBS.includes(subTab as LaunchSubTab)) {
        setLaunchSubTab(subTab as LaunchSubTab);
      } else if (tab === 'user' && USER_SUBS.includes(subTab as UserSubTab)) {
        setUserSubTab(subTab as UserSubTab);
      } else if (tab === 'settings' && SETTINGS_SUBS.includes(subTab as SettingsSubTab)) {
        setSettingsSubTab(subTab as SettingsSubTab);
      } else if (tab === 'help' && HELP_SUBS.includes(subTab as HelpSubTab)) {
        setHelpSubTab(subTab as HelpSubTab);
      }
    }
    window.scrollTo({ top: 0, behavior });
  };

  // --- Deliveries CRUD & Recurrence ---
  const handleSaveDelivery = (entry: DeliveryEntry, isEdit: boolean) => {
    setData((prev) => ({
      ...prev,
      deliveries: isEdit
        ? prev.deliveries.map((d) => (d.id === entry.id ? entry : d))
        : [entry, ...prev.deliveries],
    }));
    notify(isEdit ? 'Ganho atualizado!' : 'Ganho registrado no caixa!');
  };

  const handleDeleteDelivery = (id: string) => {
    setData((prev) => ({
      ...prev,
      deliveries: prev.deliveries.filter((d) => d.id !== id),
    }));
    notify('Lançamento de ganho excluído.', 'info');
  };

  const handleRepeatDelivery = (id: string) => {
    const target = data.deliveries.find((d) => d.id === id);
    if (!target || !isRecurringActive(target.recurrence)) return;
    const step = getNextRecurrenceStep(target.date, target.recurrence);
    if (!step.canRepeat) {
      handleEndDeliveryRecurrence(id);
      notify('Essa repetição chegou ao fim do limite configurado.', 'info');
      return;
    }
    const nextEntry: DeliveryEntry = {
      ...target,
      id: generateId('del'),
      date: step.nextDate,
      recurrence: step.nextRule,
    };
    setData((prev) => ({
      ...prev,
      deliveries: [
        nextEntry,
        ...prev.deliveries.map((d) =>
          d.id === id && d.recurrence
            ? { ...d, recurrence: { ...d.recurrence, active: false } }
            : d
        ),
      ],
    }));
    notify(`Próximo ganho lançado para ${formatDateBR(step.nextDate)}!`);
  };

  const handleEndDeliveryRecurrence = (id: string) => {
    setData((prev) => ({
      ...prev,
      deliveries: prev.deliveries.map((d) =>
        d.id === id && d.recurrence
          ? { ...d, recurrence: { ...d.recurrence, active: false } }
          : d
      ),
    }));
    notify('Repetição encerrada sem alterar o histórico.', 'info');
  };

  // --- Extra Expenses CRUD & Recurrence ---
  const handleSaveExtra = (entry: ExtraExpense, isEdit: boolean) => {
    setData((prev) => ({
      ...prev,
      extraExpenses: isEdit
        ? prev.extraExpenses.map((e) => (e.id === entry.id ? entry : e))
        : [entry, ...prev.extraExpenses],
    }));
    notify(isEdit ? 'Gasto extra atualizado.' : 'Gasto extra registrado.');
  };

  const handleDeleteExtra = (id: string) => {
    setData((prev) => ({
      ...prev,
      extraExpenses: prev.extraExpenses.filter((e) => e.id !== id),
    }));
    notify('Gasto extra excluído.', 'info');
  };

  const handleRepeatExtra = (id: string) => {
    const target = data.extraExpenses.find((e) => e.id === id);
    if (!target || !isRecurringActive(target.recurrence)) return;
    const step = getNextRecurrenceStep(target.date, target.recurrence);
    if (!step.canRepeat) {
      handleEndExtraRecurrence(id);
      notify('Essa repetição chegou ao fim do limite configurado.', 'info');
      return;
    }
    const nextEntry: ExtraExpense = {
      ...target,
      id: generateId('ext'),
      date: step.nextDate,
      recurrence: step.nextRule,
    };
    setData((prev) => ({
      ...prev,
      extraExpenses: [
        nextEntry,
        ...prev.extraExpenses.map((e) =>
          e.id === id && e.recurrence
            ? { ...e, recurrence: { ...e.recurrence, active: false } }
            : e
        ),
      ],
    }));
    notify(`Próximo gasto lançado para ${formatDateBR(step.nextDate)}!`);
  };

  const handleEndExtraRecurrence = (id: string) => {
    setData((prev) => ({
      ...prev,
      extraExpenses: prev.extraExpenses.map((e) =>
        e.id === id && e.recurrence
          ? { ...e, recurrence: { ...e.recurrence, active: false } }
          : e
      ),
    }));
    notify('Repetição encerrada sem alterar o histórico.', 'info');
  };

  // --- Fixed Bills CRUD, Recurrence & Quick Toggle ---
  const handleSaveBill = (bill: FixedBill, isEdit: boolean) => {
    setData((prev) => ({
      ...prev,
      fixedBills: isEdit
        ? prev.fixedBills.map((b) => (b.id === bill.id ? bill : b))
        : [bill, ...prev.fixedBills],
    }));
    notify(isEdit ? 'Conta fixa atualizada.' : 'Conta fixa cadastrada.');
  };

  const handleDeleteBill = (id: string) => {
    setData((prev) => ({
      ...prev,
      fixedBills: prev.fixedBills.filter((b) => b.id !== id),
    }));
    notify('Conta fixa excluída.', 'info');
  };

  const handleRepeatBill = (id: string) => {
    const target = data.fixedBills.find((b) => b.id === id);
    if (!target || !isRecurringActive(target.recurrence)) return;
    const step = getNextRecurrenceStep(target.dueDate, target.recurrence);
    if (!step.canRepeat) {
      handleEndBillRecurrence(id);
      notify('Essa repetição chegou ao fim do limite configurado.', 'info');
      return;
    }
    const nextBill: FixedBill = {
      ...target,
      id: generateId('bill'),
      dueDate: step.nextDate,
      status: 'pending',
      paidDate: undefined,
      recurrence: step.nextRule,
    };
    setData((prev) => ({
      ...prev,
      fixedBills: [
        nextBill,
        ...prev.fixedBills.map((b) =>
          b.id === id && b.recurrence
            ? { ...b, recurrence: { ...b.recurrence, active: false } }
            : b
        ),
      ],
    }));
    notify(`Próxima conta "${target.name}" criada para ${formatDateBR(step.nextDate)}!`);
  };

  const handleEndBillRecurrence = (id: string) => {
    setData((prev) => ({
      ...prev,
      fixedBills: prev.fixedBills.map((b) =>
        b.id === id && b.recurrence
          ? { ...b, recurrence: { ...b.recurrence, active: false } }
          : b
      ),
    }));
    notify('Repetição encerrada sem alterar o histórico.', 'info');
  };

  const handleToggleBillStatus = (id: string) => {
    const target = data.fixedBills.find((b) => b.id === id);
    if (!target) return;
    const nextStatus: BillStatus = target.status === 'paid' ? 'pending' : 'paid';

    let createdNextDate: string | null = null;

    setData((prev) => {
      const currentTarget = prev.fixedBills.find((b) => b.id === id);
      if (!currentTarget) return prev;

      let nextRecurringBill: FixedBill | null = null;
      let shouldDeactivateCurrentRec = false;

      if (nextStatus === 'paid' && isRecurringActive(currentTarget.recurrence)) {
        const step = getNextRecurrenceStep(
          currentTarget.dueDate,
          currentTarget.recurrence
        );
        const seriesId = currentTarget.recurrence?.seriesId;
        const alreadyExists =
          Boolean(seriesId) &&
          prev.fixedBills.some(
            (b) => b.recurrence?.seriesId === seriesId && b.dueDate === step.nextDate
          );

        if (step.canRepeat && !alreadyExists) {
          nextRecurringBill = {
            ...currentTarget,
            id: generateId('bill'),
            dueDate: step.nextDate,
            status: 'pending',
            paidDate: undefined,
            recurrence: step.nextRule,
          };
          shouldDeactivateCurrentRec = true;
          createdNextDate = step.nextDate;
        } else if (!step.canRepeat) {
          shouldDeactivateCurrentRec = true;
        }
      }

      const updatedBills = prev.fixedBills.map((b) =>
        b.id === id
          ? {
              ...b,
              status: nextStatus,
              paidDate: nextStatus === 'paid' ? summary.referenceDate : undefined,
              recurrence:
                shouldDeactivateCurrentRec && b.recurrence
                  ? { ...b.recurrence, active: false }
                  : b.recurrence,
            }
          : b
      );

      return {
        ...prev,
        fixedBills: nextRecurringBill
          ? [nextRecurringBill, ...updatedBills]
          : updatedBills,
      };
    });

    if (nextStatus === 'paid' && createdNextDate) {
      notify(
        `"${target.name}" paga! Próxima criada para ${formatDateBR(createdNextDate)}.`
      );
    } else {
      notify(
        nextStatus === 'paid'
          ? `"${target.name}" marcada como paga.`
          : `"${target.name}" voltou para a pagar.`
      );
    }
  };

  // --- Profile, Onboarding, Theme & Subscription ---
  const handleUpdateProfile = (patch: Partial<UserProfile>) => {
    setData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...patch,
      },
    }));
  };

  const handleUpdateCurrentBalance = (targetBalance: number) => {
    const deltaSinceBase =
      summary.deliveriesNetSinceBase -
      summary.paidBillsSinceBase -
      summary.extrasSinceBase;
    const adjustedInitialBalance = Number((targetBalance - deltaSinceBase).toFixed(2));
    setData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        initialBalance: adjustedInitialBalance,
      },
    }));
    notify(`Saldo atual atualizado para ${formatBRL(targetBalance)}!`);
  };

  const handleImportBankTransactions = (items: ParsedStatementItem[]) => {
    const newDeliveries: DeliveryEntry[] = [];
    const newExtras: ExtraExpense[] = [];
    const newBills: FixedBill[] = [];
    let earliestDate: string | null = null;

    for (const item of items) {
      if (!earliestDate || item.date < earliestDate) {
        earliestDate = item.date;
      }
      if (item.kind === 'income') {
        newDeliveries.push({
          id: generateId('del'),
          date: item.date,
          gross: item.amount,
          dailyExpense: 0,
          platforms: item.platform ? [item.platform] : undefined,
          notes: item.description,
        });
      } else if (item.kind === 'fixed_bill') {
        newBills.push({
          id: generateId('bill'),
          name: item.description,
          amount: item.amount,
          dueDate: item.date,
          status: 'paid',
          paidDate: item.date,
          notes: 'Importado do extrato bancário',
        });
      } else {
        newExtras.push({
          id: generateId('ext'),
          date: item.date,
          description: item.description,
          category: item.category,
          amount: item.amount,
          notes: 'Importado do extrato bancário',
        });
      }
    }

    setData((prev) => {
      const wasEmpty =
        prev.deliveries.length === 0 &&
        prev.extraExpenses.length === 0 &&
        prev.fixedBills.length === 0;
      const nextInitialBalanceDate =
        wasEmpty && earliestDate && earliestDate < prev.profile.initialBalanceDate
          ? earliestDate
          : prev.profile.initialBalanceDate;

      return {
        ...prev,
        profile: {
          ...prev.profile,
          initialBalanceDate: nextInitialBalanceDate,
        },
        deliveries: [...newDeliveries, ...prev.deliveries],
        extraExpenses: [...newExtras, ...prev.extraExpenses],
        fixedBills: [...newBills, ...prev.fixedBills],
      };
    });

    const totalImported = newDeliveries.length + newExtras.length + newBills.length;
    notify(
      `${totalImported} ${totalImported === 1 ? 'lançamento importado' : 'lançamentos importados'} do extrato!`
    );

    return {
      incomesCount: newDeliveries.length,
      expensesCount: newExtras.length,
      billsCount: newBills.length,
    };
  };

  const handleContinueFromWelcome = () => {
    setReviewingIntro(false);
    setData((prev) => ({
      ...prev,
      access: {
        ...prev.access,
        introCompleted: true,
      },
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleAccessCodeValidated = (
    nextAccess: AccessState,
    updatedRegistry?: DeviceTrialRegistry,
    addedDays?: number,
    wasStacked?: boolean,
    enteredName?: string
  ) => {
    setReviewingIntro(false);
    setNowMs(Date.now());
    if (updatedRegistry) {
      setDeviceRegistry(updatedRegistry);
    } else {
      setDeviceRegistry(getOrCreateDeviceRegistry());
    }
    const resolvedName =
      enteredName?.trim() ||
      (nextAccess.accountId ? getAccountContact()?.name?.trim() : '') ||
      '';
    setData((prev) => ({
      ...prev,
      access: nextAccess,
      profile: resolvedName
        ? { ...prev.profile, name: resolvedName }
        : prev.profile,
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (wasStacked && addedDays) {
      notify(`Código validado! +${addedDays} dias somados ao seu acesso ativo.`);
    } else if (data.profile.onboardingCompleted) {
      notify(`Código validado (${nextAccess.durationLabel})!`);
    } else {
      notify('Código validado! Agora preencha seus dados.');
    }
  };

  const handleCompleteOnboarding = (patch: Partial<UserProfile>) => {
    const nextProfile: UserProfile = {
      ...data.profile,
      ...patch,
      onboardingCompleted: true,
    };
    setData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        ...patch,
        onboardingCompleted: true,
      },
    }));
    if (isAndroidApp) {
      void syncShiftReminders(nextProfile)
        .then(() =>
          shiftReminders.setEnabled({ enabled: hasAnyReminderEnabled(nextProfile) })
        )
        .catch(console.error);
    }
    setActiveTab('overview');
    setOverviewSubTab('summary');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify('Cadastro concluído! Bem-vindo ao Verba.');
  };

  const handleRedoOnboarding = () => {
    if (widgetMode) {
      setWidgetModeAndUrl(false);
    }
    setData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        onboardingCompleted: false,
      },
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify('Cadastro inicial reaberto para você configurar novamente.', 'info');
  };

  const handleRestartEntryFlow = () => {
    if (widgetMode) {
      setWidgetModeAndUrl(false);
    }
    setReviewingIntro(false);
    setNowMs(Date.now());
    setData((prev) => ({
      ...prev,
      access: {
        introCompleted: false,
        code: '',
        mode: 'none',
        deviceId: deviceRegistry.deviceId,
        activatedAt: null,
        expiresAt: null,
        durationLabel: '',
      },
      profile: {
        ...prev.profile,
        onboardingCompleted: false,
      },
    }));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    notify('Fluxo inicial de 3 etapas reaberto (seus dados financeiros continuam salvos).', 'info');
  };

  const handleChangeTheme = (theme: ThemeId) => {
    setData((prev) => ({ ...prev, theme }));
    const labels: Record<ThemeId, string> = {
      system: 'Automático (Tema do celular)',
      'high-contrast-dark': 'Escuro Confortável',
      'clean-light': 'Claro Limpo',
      'asphalt-amber': 'Asfalto Quente',
    };
    notify(`Tema alterado para ${labels[theme]}.`, 'info');
  };

  // --- Backup, Sample & Reset ---
  const handleExportBackup = () => {
    exportBackupJSON(data);
    notify('Backup JSON exportado com sucesso.');
  };

  const handleImportBackup = (jsonText: string) => {
    try {
      const parsed = JSON.parse(jsonText);
      const sanitized = sanitizeAppData(parsed);
      setData((prev) => ({
        ...sanitized,
        access: prev.access,
      }));
      notify('Backup importado e restaurado com sucesso!');
    } catch {
      notify('Arquivo JSON inválido. Verifique o arquivo de backup.', 'error');
    }
  };

  const handleStartGuidedTour = () => {
    if (widgetMode) {
      setWidgetModeAndUrl(false);
    }
    setGuidedTourOpen(true);
  };

  // =========================================================================
  // MANDATORY 3-STAGE ENTRY FLOW (blocks full app & widget until completed)
  // Stage 1: Motion Graphics Welcome -> Stage 2: Access Code -> Stage 3: Profile
  // =========================================================================
  if (reviewingIntro || (!accessActive && !accessExpired && !data.access.introCompleted)) {
    return (
      <>
        <WelcomeMotionScreen onContinueToCode={handleContinueFromWelcome} />
        <Toast toast={toast} />
      </>
    );
  }

  if (!accessActive) {
    return (
      <>
        <AccessCodeScreen
          access={data.access}
          profileName={data.profile.name}
          isExpired={accessExpired}
          isOnline={isOnline}
          previousCode={data.access.code}
          previousExpiresAt={data.access.expiresAt}
          deviceRegistry={deviceRegistry}
          hasExistingFinancialData={!isEmptyState}
          profileAlreadyCompleted={data.profile.onboardingCompleted}
          onValidated={(nextAccess, updatedRegistry, enteredName) =>
            handleAccessCodeValidated(nextAccess, updatedRegistry, undefined, undefined, enteredName)
          }
          onSyncDeviceRegistry={setDeviceRegistry}
          onReviewPresentation={() => {
            setReviewingIntro(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
        <Toast toast={toast} />
      </>
    );
  }

  if (!data.profile.onboardingCompleted) {
    return (
      <>
        <OnboardingScreen
          profile={data.profile}
          referenceDate={summary.referenceDate}
          activeAccessLabel={`Código ativo · ${formatRemainingAccessTime(
            data.access.expiresAt,
            nowMs
          )}`}
          onComplete={handleCompleteOnboarding}
        />
        <Toast toast={toast} />
      </>
    );
  }

  // Dedicated Standalone Home Screen Widget Mode (?modo=widget)
  if (widgetMode) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center px-4 py-8 transition-colors duration-150"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
        }}
      >
        <DailyGoalWidget
          summary={summary}
          rodizio={rodizio}
          variant="standalone"
          onQuickLaunch={() => handleNavigate('launch', 'deliveries')}
          onExitStandalone={() => setWidgetModeAndUrl(false)}
        />
        <Toast toast={toast} />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen transition-colors duration-150"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      {!isOnline && (
        <div
          role="status"
          className="flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-center"
          style={{
            backgroundColor: 'var(--warning-soft)',
            color: 'var(--warning)',
            borderBottom: '1px solid var(--warning-border)',
          }}
        >
          <WifiOff size={14} className="shrink-0" aria-hidden="true" />
          <span>
            Modo offline ativo — resumo, metas, rodízio, lançamentos, contas e configurações funcionam normalmente neste aparelho.
          </span>
        </div>
      )}

      <main className="w-full pb-28">
        <Suspense fallback={<p role="status" className="app-loading">Carregando…</p>}>
        {activeTab === 'overview' && (
          <OverviewTab
            data={data}
            summary={summary}
            advice={advice}
            rodizio={rodizio}
            subTab={overviewSubTab}
            isEmptyState={isEmptyState}
            onChangeSubTab={setOverviewSubTab}
            onNavigate={handleNavigate}
            onStartGuidedTour={handleStartGuidedTour}
            onQuickMarkBillPaid={handleToggleBillStatus}
            onSaveExtra={handleSaveExtra}
            onUpdateCurrentBalance={handleUpdateCurrentBalance}
            onClearSimulatedDate={() => {
              handleUpdateProfile({ simulatedDate: '' });
              notify('Simulação de data desativada.', 'info');
            }}
            onNotify={notify}
          />
        )}

        {activeTab === 'launch' && (
          <LaunchTab
            data={data}
            summary={summary}
            subTab={launchSubTab}
            onChangeSubTab={setLaunchSubTab}
            onSaveDelivery={handleSaveDelivery}
            onDeleteDelivery={handleDeleteDelivery}
            onRepeatDelivery={handleRepeatDelivery}
            onEndDeliveryRecurrence={handleEndDeliveryRecurrence}
            onSaveExtra={handleSaveExtra}
            onDeleteExtra={handleDeleteExtra}
            onRepeatExtra={handleRepeatExtra}
            onEndExtraRecurrence={handleEndExtraRecurrence}
            onSaveBill={handleSaveBill}
            onDeleteBill={handleDeleteBill}
            onToggleBillStatus={handleToggleBillStatus}
            onRepeatBill={handleRepeatBill}
            onEndBillRecurrence={handleEndBillRecurrence}
            onImportBankTransactions={handleImportBankTransactions}
            onGoToReports={() => handleNavigate('overview', 'reports')}
          />
        )}

        {activeTab === 'user' && (
          <UserTab
            data={data}
            referenceDate={summary.referenceDate}
            rodizio={rodizio}
            subTab={userSubTab}
            onChangeSubTab={setUserSubTab}
            onUpdateProfile={handleUpdateProfile}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsTab
            data={data}
            summary={summary}
            rodizio={rodizio}
            subTab={settingsSubTab}
            isEmptyState={isEmptyState}
            nowMs={nowMs}
            systemPrefersDark={systemPrefersDark}
            onChangeSubTab={setSettingsSubTab}
            onChangeTheme={handleChangeTheme}
            onToggleLargeText={(enabled) => {
              handleUpdateProfile({ largeText: enabled });
              notify(
                enabled ? 'Letra Maior ativada em todo o app!' : 'Tamanho de letra padrão restaurado.',
                'success'
              );
            }}
            onUpdateProfile={handleUpdateProfile}
            onApplyAccessCode={handleAccessCodeValidated}
            onSyncDeviceRegistry={setDeviceRegistry}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onOpenExport={() => handleNavigate('overview', 'reports')}
            onStartGuidedTour={handleStartGuidedTour}
            onRedoOnboarding={handleRedoOnboarding}
            onRestartEntryFlow={handleRestartEntryFlow}
            onNotify={notify}
          />
        )}

        {activeTab === 'help' && (
          <HelpTab
            subTab={helpSubTab}
            onChangeSubTab={setHelpSubTab}
            onNavigate={handleNavigate}
            onStartGuidedTour={handleStartGuidedTour}
          />
        )}
        </Suspense>
      </main>

      {guidedTourOpen && <Suspense fallback={null}><GuidedTourOverlay
        open={guidedTourOpen}
        onClose={() => {
          setGuidedTourOpen(false);
          handleNavigate('overview', 'summary');
        }}
        onNavigate={(tab, subTab) => handleNavigate(tab, subTab, 'instant')}
      /></Suspense>}

      <Toast toast={toast} />

      <BottomNav
        activeTab={activeTab}
        onChangeTab={(tab) => handleNavigate(tab)}
      />
    </div>
  );
}

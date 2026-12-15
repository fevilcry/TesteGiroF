import type { AppData, ThemeId, VehicleType, Weekday } from '../types/app';
import { getOrCreateDeviceRegistry } from './accessCode';
import { addDays, EXPENSE_CATEGORIES, getTodayISO, parseISODate, toISODate } from './format';
import { sanitizeAnyPlatforms, sanitizePlatformsForVehicle } from './platforms';
import { sanitizeRecurrenceRule } from './recurrence';
import { extractPlateEnding } from './rodizio';

const STORAGE_KEY = 'giro_na_rua_app_data_v1';
const DEVICE_REGISTRY_KEY = 'giro_na_rua_device_registry_v1';
const INSTALL_EPOCH_KEY = 'giro_na_rua_install_epoch';
const CURRENT_INSTALL_EPOCH = '2026-12-10-fresh-2';

const SYSTEM_THEME_MIGRATION_KEY = 'giro_na_rua_system_theme_default_v1';

const VALID_THEMES: ThemeId[] = [
  'system',
  'high-contrast-dark',
  'clean-light',
  'asphalt-amber',
];
const VALID_VEHICLES: VehicleType[] = ['carro', 'moto', 'bicicleta', 'caminhao'];

function ensureFreshInstallEpoch(): void {
  if (typeof window === 'undefined') return;
  try {
    if (window.localStorage.getItem(INSTALL_EPOCH_KEY) !== CURRENT_INSTALL_EPOCH) {
      window.localStorage.removeItem(STORAGE_KEY);
      window.localStorage.removeItem(DEVICE_REGISTRY_KEY);
      window.localStorage.setItem(INSTALL_EPOCH_KEY, CURRENT_INSTALL_EPOCH);
    }
  } catch {
    // Ignore storage access errors in restricted WebViews
  }
}

export function createCleanAppData(theme: ThemeId = 'system'): AppData {
  const today = getTodayISO();
  const device = getOrCreateDeviceRegistry();
  return {
    version: 1,
    theme,
    access: {
      introCompleted: false,
      code: '',
      mode: 'none',
      deviceId: device.deviceId,
      activatedAt: null,
      expiresAt: null,
      durationLabel: '',
    },
    profile: {
      workArea: 'road',
      onboardingCompleted: false,
      name: '',
      vehicle: 'carro',
      platforms: [],
      stateUF: '',
      city: '',
      plateEnding: '',
      customRodizioEnabled: false,
      showWidgetOnHome: true,
      largeText: false,
      initialBalance: 0,
      monthlySavingsGoal: 0,
      initialBalanceDate: today,
      simulatedDate: '',
      weeklyDaysOff: [0],
      daysOffDates: [],
      overdueRegularizationDays: 5,
      defaultDailyExpense: 50,
      shiftStart: '08:00',
      shiftEnd: '17:00',
      workStartReminderEnabled: true,
      remindersOptIn: false,
      mealReminderEnabled: true,
      dailyCloseReminderEnabled: true,
      dailyCloseReminderTime: '18:00',
    },
    deliveries: [],
    extraExpenses: [],
    fixedBills: [],
    subscription: {
      status: 'trial',
      planTier: 'trial',
      validUntil: addDays(today, 7),
      lastPayments: [],
    },
  };
}

export function loadAppData(): AppData {
  ensureFreshInstallEpoch();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const hasSystemThemeDefault =
      window.localStorage.getItem(SYSTEM_THEME_MIGRATION_KEY) === '1';

    if (!raw) {
      if (!hasSystemThemeDefault) {
        window.localStorage.setItem(SYSTEM_THEME_MIGRATION_KEY, '1');
      }
      return createCleanAppData('system');
    }

    const parsed = JSON.parse(raw);
    const sanitized = sanitizeAppData(parsed);

    if (!hasSystemThemeDefault) {
      window.localStorage.setItem(SYSTEM_THEME_MIGRATION_KEY, '1');
      return { ...sanitized, theme: 'system' };
    }

    return sanitized;
  } catch {
    return createCleanAppData('system');
  }
}

export function saveAppData(data: AppData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors silently in restricted storage contexts
  }
}

export function sanitizeAppData(raw: unknown): AppData {
  const fallback = createCleanAppData();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const theme = VALID_THEMES.includes(obj.theme as ThemeId)
    ? (obj.theme as ThemeId)
    : fallback.theme;

  const rawProfile = (obj.profile && typeof obj.profile === 'object'
    ? obj.profile
    : {}) as Record<string, unknown>;

  const isWeekday = (day: unknown): day is Weekday =>
    typeof day === 'number' && Number.isInteger(day) && day >= 0 && day <= 6;
  const weeklyDaysOff = Array.isArray(rawProfile.weeklyDaysOff)
    ? [...new Set(rawProfile.weeklyDaysOff.filter(isWeekday))]
    : rawProfile.dayOff === 'none' ? []
      : isWeekday(rawProfile.dayOff) ? [rawProfile.dayOff] : fallback.profile.weeklyDaysOff;
  const daysOffDates = Array.isArray(rawProfile.daysOffDates)
    ? [...new Set(rawProfile.daysOffDates.filter((date): date is string =>
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        toISODate(parseISODate(date)) === date))].sort()
    : [];

  const vehicle = VALID_VEHICLES.includes(rawProfile.vehicle as VehicleType)
    ? (rawProfile.vehicle as VehicleType)
    : fallback.profile.vehicle;

  const parsedName = typeof rawProfile.name === 'string' ? rawProfile.name : '';
  const parsedStateUF =
    typeof rawProfile.stateUF === 'string' && rawProfile.stateUF.length <= 2
      ? rawProfile.stateUF.toUpperCase()
      : '';
  const parsedCity =
    typeof rawProfile.city === 'string' ? rawProfile.city.trim().slice(0, 60) : '';
  const onboardingCompleted =
    typeof rawProfile.onboardingCompleted === 'boolean'
      ? rawProfile.onboardingCompleted
      : Boolean(parsedName.trim().length > 0 && parsedStateUF.length === 2);

  const profile = {
    workArea: (rawProfile.workArea === 'services' || rawProfile.workArea === 'business'
      ? rawProfile.workArea : 'road') as NonNullable<AppData['profile']['workArea']>,
    ...(typeof rawProfile.vehicleToolsEnabled === 'boolean'
      ? { vehicleToolsEnabled: rawProfile.vehicleToolsEnabled } : {}),
    onboardingCompleted,
    name: parsedName,
    vehicle,
    platforms: sanitizePlatformsForVehicle(vehicle, rawProfile.platforms),
    stateUF: parsedStateUF,
    city: parsedCity,
    plateEnding:
      typeof rawProfile.plateEnding === 'string'
        ? extractPlateEnding(rawProfile.plateEnding)
        : '',
    customRodizioEnabled: Boolean(rawProfile.customRodizioEnabled),
    showWidgetOnHome:
      typeof rawProfile.showWidgetOnHome === 'boolean'
        ? rawProfile.showWidgetOnHome
        : true,
    largeText: Boolean(rawProfile.largeText),
    initialBalance: Number.isFinite(Number(rawProfile.initialBalance))
      ? Number(rawProfile.initialBalance)
      : 0,
    monthlySavingsGoal: Number.isFinite(Number(rawProfile.monthlySavingsGoal))
      ? Math.max(0, Number(rawProfile.monthlySavingsGoal))
      : 0,
    initialBalanceDate:
      typeof rawProfile.initialBalanceDate === 'string' && rawProfile.initialBalanceDate.length >= 10
        ? rawProfile.initialBalanceDate.slice(0, 10)
        : fallback.profile.initialBalanceDate,
    simulatedDate:
      typeof rawProfile.simulatedDate === 'string' ? rawProfile.simulatedDate.slice(0, 10) : '',
    weeklyDaysOff,
    daysOffDates,
    overdueRegularizationDays:
      Number.isFinite(Number(rawProfile.overdueRegularizationDays)) &&
      Number(rawProfile.overdueRegularizationDays) >= 1
        ? Math.min(60, Math.round(Number(rawProfile.overdueRegularizationDays)))
        : 5,
    defaultDailyExpense:
      Number.isFinite(Number(rawProfile.defaultDailyExpense)) &&
      Number(rawProfile.defaultDailyExpense) >= 0
        ? Number(rawProfile.defaultDailyExpense)
        : 50,
    shiftStart:
      typeof rawProfile.shiftStart === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawProfile.shiftStart)
        ? rawProfile.shiftStart
        : '08:00',
    shiftEnd:
      typeof rawProfile.shiftEnd === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawProfile.shiftEnd)
        ? rawProfile.shiftEnd
        : '17:00',
    ...(typeof rawProfile.remindersOptIn === 'boolean' ? { remindersOptIn: rawProfile.remindersOptIn } : {}),
    workStartReminderEnabled:
      typeof rawProfile.workStartReminderEnabled === 'boolean'
        ? rawProfile.workStartReminderEnabled
        : true,
    mealReminderEnabled:
      typeof rawProfile.mealReminderEnabled === 'boolean'
        ? rawProfile.mealReminderEnabled
        : true,
    dailyCloseReminderEnabled:
      typeof rawProfile.dailyCloseReminderEnabled === 'boolean'
        ? rawProfile.dailyCloseReminderEnabled
        : true,
    dailyCloseReminderTime:
      typeof rawProfile.dailyCloseReminderTime === 'string' &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(rawProfile.dailyCloseReminderTime)
        ? rawProfile.dailyCloseReminderTime
        : typeof rawProfile.shiftEnd === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(rawProfile.shiftEnd)
          ? rawProfile.shiftEnd
          : '18:00',
  };

  const deliveries = Array.isArray(obj.deliveries)
    ? obj.deliveries
        .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
        .map((d, idx) => {
          const platforms = sanitizeAnyPlatforms(d.platforms);
          const recurrence = sanitizeRecurrenceRule(d.recurrence);
          return {
            id: typeof d.id === 'string' ? d.id : `del_imp_${idx}`,
            date: typeof d.date === 'string' ? d.date.slice(0, 10) : getTodayISO(),
            gross: Math.max(0, Number(d.gross) || 0),
            dailyExpense: Math.max(0, Number(d.dailyExpense) || 0),
            ...(d.isDayTotal === true ? { isDayTotal: true } : {}),
            ...(platforms.length > 0 ? { platforms } : {}),
            ...(recurrence ? { recurrence } : {}),
            notes: typeof d.notes === 'string' ? d.notes : '',
          };
        })
    : [];

  const validCats = new Set<string>(EXPENSE_CATEGORIES);

  const extraExpenses = Array.isArray(obj.extraExpenses)
    ? obj.extraExpenses
        .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === 'object'))
        .map((e, idx) => {
          const recurrence = sanitizeRecurrenceRule(e.recurrence);
          return {
            id: typeof e.id === 'string' ? e.id : `ext_imp_${idx}`,
            date: typeof e.date === 'string' ? e.date.slice(0, 10) : getTodayISO(),
            description: typeof e.description === 'string' ? e.description : 'Gasto extra',
            category: (validCats.has(String(e.category))
              ? String(e.category)
              : 'Outros') as AppData['extraExpenses'][number]['category'],
            amount: Math.max(0, Number(e.amount) || 0),
            ...(recurrence ? { recurrence } : {}),
            notes: typeof e.notes === 'string' ? e.notes : '',
          };
        })
    : [];

  const fixedBills = Array.isArray(obj.fixedBills)
    ? obj.fixedBills
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .map((b, idx) => {
          const recurrence = sanitizeRecurrenceRule(b.recurrence);
          return {
            id: typeof b.id === 'string' ? b.id : `bill_imp_${idx}`,
            name: typeof b.name === 'string' ? b.name : 'Conta fixa',
            amount: Math.max(0, Number(b.amount) || 0),
            dueDate: typeof b.dueDate === 'string' ? b.dueDate.slice(0, 10) : getTodayISO(),
            status: (b.status === 'paid' ? 'paid' : 'pending') as 'pending' | 'paid',
            paidDate:
              typeof b.paidDate === 'string' && b.paidDate.length >= 10
                ? b.paidDate.slice(0, 10)
                : undefined,
            ...(recurrence ? { recurrence } : {}),
            notes: typeof b.notes === 'string' ? b.notes : '',
          };
        })
    : [];

  const rawSub = (obj.subscription && typeof obj.subscription === 'object'
    ? obj.subscription
    : {}) as Record<string, unknown>;

  const validStatuses = new Set(['trial', 'active', 'expired']);
  const validTiers = new Set(['trial', 'weekly', 'monthly', 'quarterly', 'annual']);

  const subscription: AppData['subscription'] = {
    status: (validStatuses.has(String(rawSub.status))
      ? String(rawSub.status)
      : fallback.subscription.status) as AppData['subscription']['status'],
    planTier: (validTiers.has(String(rawSub.planTier))
      ? String(rawSub.planTier)
      : fallback.subscription.planTier) as AppData['subscription']['planTier'],
    validUntil:
      typeof rawSub.validUntil === 'string' && rawSub.validUntil.length >= 10
        ? rawSub.validUntil.slice(0, 10)
        : fallback.subscription.validUntil,
    lastPayments: Array.isArray(rawSub.lastPayments)
      ? rawSub.lastPayments.slice(0, 10)
      : [],
  };

  const rawAccess = (obj.access && typeof obj.access === 'object'
    ? obj.access
    : {}) as Record<string, unknown>;

  const parsedActivatedAt =
    typeof rawAccess.activatedAt === 'number' && Number.isFinite(rawAccess.activatedAt)
      ? rawAccess.activatedAt
      : null;
  const parsedExpiresAt =
    typeof rawAccess.expiresAt === 'number' && Number.isFinite(rawAccess.expiresAt)
      ? rawAccess.expiresAt
      : null;

  const validAccessModes = new Set([
    'none',
    'standard-trial',
    'creator-test',
    'licensed',
  ]);
  const currentDevice = getOrCreateDeviceRegistry();

  const access: AppData['access'] = {
    ...(rawAccess.transferred === true ? { transferred: true } : {}),
    ...(typeof rawAccess.accountId === 'string' && rawAccess.accountId.length <= 64
      ? { accountId: rawAccess.accountId } : {}),
    introCompleted: Boolean(rawAccess.introCompleted),
    code: typeof rawAccess.code === 'string' ? rawAccess.code.slice(0, 32) : '',
    mode: (validAccessModes.has(String(rawAccess.mode))
      ? String(rawAccess.mode)
      : 'none') as AppData['access']['mode'],
    deviceId:
      typeof rawAccess.deviceId === 'string' && rawAccess.deviceId.length >= 12
        ? rawAccess.deviceId
        : currentDevice.deviceId,
    activatedAt: parsedActivatedAt,
    expiresAt: parsedExpiresAt,
    durationLabel:
      typeof rawAccess.durationLabel === 'string'
        ? rawAccess.durationLabel.slice(0, 60)
        : '',
  };

  return {
    version: 1,
    theme,
    access,
    profile,
    deliveries,
    extraExpenses,
    fixedBills,
    subscription,
  };
}

export function exportBackupJSON(data: AppData): void {
  const payload = JSON.stringify({ ...data, access: undefined }, null, 2);
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `giro-na-rua-backup-${getTodayISO()}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

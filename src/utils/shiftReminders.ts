import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import type { UserProfile } from '../types/app';

export type ReminderPermissionTarget = 'notifications' | 'exact' | 'battery' | 'app';

export interface ReminderDeviceInfo {
  manufacturer: string;
  brand: string;
  model: string;
  sdkInt: number;
  platform: 'android' | 'web';
}

export interface ReminderStatus {
  enabled: boolean;
  allowed: boolean;
  permissionGranted: boolean;
  notificationsEnabled: boolean;
  channelEnabled: boolean;
  exact: boolean;
  ignoringBatteryOptimizations: boolean;
  backgroundRestricted: boolean;
  workStartEnabled: boolean;
  mealEnabled: boolean;
  dailyCloseEnabled: boolean;
  dailyCloseTimeMinutes: number;
  device: ReminderDeviceInfo;
}

export interface ReminderLaunchTarget {
  tab?: string;
  subTab?: string;
}

export interface ShiftReminderConfigureOptions {
  start: number;
  end: number;
  weeklyDaysOff: number;
  daysOffDates: string[];
  workStartEnabled: boolean;
  mealEnabled: boolean;
  dailyCloseEnabled: boolean;
  dailyCloseTime: number;
}

export const shiftReminders = registerPlugin<{
  configure(options: ShiftReminderConfigureOptions): Promise<void>;
  status(): Promise<ReminderStatus>;
  setEnabled(options: { enabled: boolean }): Promise<ReminderStatus>;
  requestNotificationPermission(): Promise<ReminderStatus>;
  openSettings(options: { permission: ReminderPermissionTarget }): Promise<void>;
  consumeLaunchTarget(): Promise<ReminderLaunchTarget>;
  addListener(
    eventName: 'reminderOpened',
    listenerFunc: (target: ReminderLaunchTarget) => void
  ): Promise<PluginListenerHandle>;
}>('ShiftReminders');

export function isValidTimeHHMM(value?: string): value is string {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

export function minutesOfDay(value?: string): number {
  if (!isValidTimeHHMM(value)) return -1;
  const [hours, minutes] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

export function getDefaultDailyCloseTime(profile: Pick<UserProfile, 'shiftEnd' | 'dailyCloseReminderTime'>): string {
  if (isValidTimeHHMM(profile.dailyCloseReminderTime)) {
    return profile.dailyCloseReminderTime;
  }
  if (isValidTimeHHMM(profile.shiftEnd)) {
    return profile.shiftEnd;
  }
  return '18:00';
}

export function hasAnyReminderEnabled(
  profile: Pick<
    UserProfile,
    'remindersOptIn' | 'workStartReminderEnabled' | 'mealReminderEnabled' | 'dailyCloseReminderEnabled'
  >
): boolean {
  return profile.remindersOptIn !== false && (
    (profile.workStartReminderEnabled ?? true) ||
    (profile.mealReminderEnabled ?? true) ||
    (profile.dailyCloseReminderEnabled ?? true)
  );
}

export function syncShiftReminders(
  profile: Pick<
    UserProfile,
    | 'shiftStart'
    | 'shiftEnd'
    | 'weeklyDaysOff'
    | 'daysOffDates'
    | 'workStartReminderEnabled'
    | 'mealReminderEnabled'
    | 'dailyCloseReminderEnabled'
    | 'dailyCloseReminderTime'
    | 'remindersOptIn'
  >
) {
  const dailyCloseTime = getDefaultDailyCloseTime(profile);
  return shiftReminders.configure({
    start: minutesOfDay(profile.shiftStart),
    end: minutesOfDay(profile.shiftEnd),
    weeklyDaysOff: profile.weeklyDaysOff.reduce<number>((mask, day) => mask | (1 << day), 0),
    daysOffDates: profile.daysOffDates,
    workStartEnabled: profile.remindersOptIn !== false && (profile.workStartReminderEnabled ?? true),
    mealEnabled: profile.remindersOptIn !== false && (profile.mealReminderEnabled ?? true),
    dailyCloseEnabled: profile.remindersOptIn !== false && (profile.dailyCloseReminderEnabled ?? true),
    dailyCloseTime: minutesOfDay(dailyCloseTime),
  });
}

function getWebBrowserLabel(): { manufacturer: string; brand: string; model: string } {
  if (typeof navigator === 'undefined') {
    return { manufacturer: 'Navegador Web', brand: 'Web', model: 'Prévia no navegador' };
  }
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) {
    return { manufacturer: 'Android (Navegador)', brand: 'Android', model: 'Visualização web' };
  }
  if (/iPhone|iPad|iPod/i.test(ua)) {
    return { manufacturer: 'Apple', brand: 'iOS', model: 'Navegador Safari/Web' };
  }
  return { manufacturer: 'Computador / Web', brand: 'Web', model: 'Prévia no navegador' };
}

export function createWebFallbackStatus(
  profile?: Pick<
    UserProfile,
    | 'workStartReminderEnabled'
    | 'mealReminderEnabled'
    | 'dailyCloseReminderEnabled'
    | 'dailyCloseReminderTime'
    | 'shiftEnd'
  >
): ReminderStatus {
  const browser = getWebBrowserLabel();
  const webNotificationPermission =
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'default';
  const webAllowed = webNotificationPermission === 'granted';
  const workStartEnabled = profile?.workStartReminderEnabled ?? true;
  const mealEnabled = profile?.mealReminderEnabled ?? true;
  const dailyCloseEnabled = profile?.dailyCloseReminderEnabled ?? true;
  const closeMinutes = profile ? minutesOfDay(getDefaultDailyCloseTime(profile)) : 18 * 60;

  return {
    enabled: workStartEnabled || mealEnabled || dailyCloseEnabled,
    allowed: webAllowed,
    permissionGranted: webAllowed,
    notificationsEnabled: webNotificationPermission !== 'denied',
    channelEnabled: true,
    exact: true,
    ignoringBatteryOptimizations: true,
    backgroundRestricted: false,
    workStartEnabled,
    mealEnabled,
    dailyCloseEnabled,
    dailyCloseTimeMinutes: closeMinutes,
    device: {
      manufacturer: browser.manufacturer,
      brand: browser.brand,
      model: browser.model,
      sdkInt: 0,
      platform: 'web',
    },
  };
}

export async function getReminderStatusSafe(
  profile?: Pick<
    UserProfile,
    | 'workStartReminderEnabled'
    | 'mealReminderEnabled'
    | 'dailyCloseReminderEnabled'
    | 'dailyCloseReminderTime'
    | 'shiftEnd'
  >
): Promise<ReminderStatus> {
  if (Capacitor.getPlatform() !== 'android') {
    return createWebFallbackStatus(profile);
  }
  const raw = await shiftReminders.status();
  return {
    ...raw,
    permissionGranted: raw.permissionGranted ?? raw.allowed,
    notificationsEnabled: raw.notificationsEnabled ?? raw.allowed,
    channelEnabled: raw.channelEnabled ?? raw.allowed,
    ignoringBatteryOptimizations: raw.ignoringBatteryOptimizations ?? true,
    backgroundRestricted: raw.backgroundRestricted ?? false,
    workStartEnabled: raw.workStartEnabled ?? true,
    mealEnabled: raw.mealEnabled ?? true,
    dailyCloseEnabled: raw.dailyCloseEnabled ?? true,
    dailyCloseTimeMinutes:
      typeof raw.dailyCloseTimeMinutes === 'number' ? raw.dailyCloseTimeMinutes : 18 * 60,
    device: raw.device ?? {
      manufacturer: 'Android',
      brand: 'Android',
      model: 'Celular Android',
      sdkInt: 0,
      platform: 'android',
    },
  };
}

export function formatDeviceDisplayName(device: ReminderDeviceInfo): string {
  if (device.platform === 'web') {
    return `${device.manufacturer} · ${device.model}`;
  }
  const rawManufacturer = (device.manufacturer || device.brand || 'Android').trim();
  const formattedManufacturer =
    rawManufacturer.length > 0
      ? rawManufacturer.charAt(0).toUpperCase() + rawManufacturer.slice(1)
      : 'Android';
  const model = (device.model || '').trim();
  const alreadyStartsWithBrand =
    model.toLowerCase().startsWith(formattedManufacturer.toLowerCase());
  const baseName = model
    ? alreadyStartsWithBrand
      ? model
      : `${formattedManufacturer} ${model}`
    : formattedManufacturer;
  return device.sdkInt > 0 ? `${baseName} (Android API ${device.sdkInt})` : baseName;
}

export interface ManufacturerGuidance {
  brandLabel: string;
  steps: string;
}

export function getManufacturerGuidance(device: ReminderDeviceInfo): ManufacturerGuidance {
  const haystack = `${device.manufacturer} ${device.brand} ${device.model}`.toLowerCase();

  if (haystack.includes('samsung')) {
    return {
      brandLabel: 'Samsung',
      steps:
        'Em aparelhos Samsung, abra Configurações do app > Bateria > marque "Sem restrições" e confirme em Assistência do aparelho > Bateria > Limites de uso em segundo plano que o Giro na Rua não está em suspensão.',
    };
  }
  if (haystack.includes('xiaomi') || haystack.includes('redmi') || haystack.includes('poco')) {
    return {
      brandLabel: 'Xiaomi / Redmi / POCO',
      steps:
        'Em aparelhos Xiaomi/Redmi/POCO, abra Configurações do app > Economia de bateria > selecione "Sem restrições" e ative "Início automático" para os lembretes chegarem mesmo com a tela apagada.',
    };
  }
  if (haystack.includes('motorola') || haystack.includes('moto')) {
    return {
      brandLabel: 'Motorola',
      steps:
        'Em aparelhos Motorola, abra Configurações do app > Bateria do app > escolha "Irrestrito" e desative o controle de bateria em segundo plano.',
    };
  }
  if (haystack.includes('huawei') || haystack.includes('honor')) {
    return {
      brandLabel: 'Huawei / Honor',
      steps:
        'Em aparelhos Huawei/Honor, abra Configurações > Bateria > Inicialização de aplicativos, selecione o Giro na Rua como "Gerenciar manualmente" e permita execução em segundo plano.',
    };
  }
  if (
    haystack.includes('oppo') ||
    haystack.includes('realme') ||
    haystack.includes('oneplus') ||
    haystack.includes('vivo')
  ) {
    return {
      brandLabel: 'OPPO / Realme / OnePlus / Vivo',
      steps:
        'Abra Configurações do app > Uso da bateria e ative "Permitir atividade em segundo plano" e "Permitir início automático" para evitar bloqueios nos avisos.',
    };
  }
  if (haystack.includes('asus')) {
    return {
      brandLabel: 'ASUS',
      steps:
        'Em aparelhos ASUS, abra Gerenciador de Início Automático e libere o Giro na Rua, além de definir a bateria do app como "Sem restrições".',
    };
  }
  return {
    brandLabel: device.manufacturer || 'Android',
    steps:
      'Abra as Configurações do app > Bateria e selecione "Sem restrições" (ou "Irrestrito") para o Android não pausar os lembretes em segundo plano.',
  };
}

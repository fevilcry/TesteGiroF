import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AppData, FinancialSummary, RodizioStatus, UserProfile } from '../types/app';
import { computeFinancialSummary } from './finance';
import { addDays, formatBRL } from './format';
import { evaluateRodizio } from './rodizio';
import { usesVehicleTools } from './workAreas';

interface WidgetDay {
  goal: string;
  rodizio: string;
  progress: number | null;
  earned: string;
  remaining: string;
}

export const isAndroidApp = Capacitor.getPlatform() === 'android';

export const homeWidget = registerPlugin<{
  update(options: {
    days: Record<string, WidgetDay>;
    expiresAt: number;
    name: string;
    updatedOn: string;
  }): Promise<void>;
  pin(): Promise<{ requested: boolean }>;
}>('HomeWidget');

export function getWidgetDay(profile: UserProfile, summary: FinancialSummary, status: RodizioStatus): WidgetDay {
  let rodizio = '';
  if (usesVehicleTools(profile) && profile.vehicle !== 'moto' && profile.vehicle !== 'bicicleta') {
    if (status.needsState || status.needsPlate) {
      rodizio = 'Configure o rodízio no perfil';
    } else if (status.isToday) {
      rodizio = 'Rodízio hoje';
    } else if (status.daysUntilNext === 1) {
      rodizio = 'Sem rodízio hoje · amanhã';
    } else if (status.daysUntilNext !== null) {
      rodizio = `Sem rodízio hoje · em ${status.daysUntilNext} dias`;
    } else {
      rodizio = 'Sem rodízio hoje';
    }
  }
  return {
    goal: summary.isDayOff ? 'Folga programada' : summary.todayGrossGoalForMonth > 0
      ? formatBRL(summary.todayGrossGoalForMonth)
      : 'Meta coberta',
    progress: summary.todayGrossGoalForMonth > 0 ? summary.todayProgressPct : null,
    earned: formatBRL(summary.todayGrossEarned),
    remaining: summary.isDayOff ? '' : summary.todayRemainingGrossForMonth > 0
      ? formatBRL(summary.todayRemainingGrossForMonth)
      : summary.todayGrossGoalForMonth > 0 ? 'Meta batida!' : 'Meta coberta',
    rodizio,
  };
}

export function syncHomeWidget(data: AppData, today: string, active: boolean) {
  const days: Record<string, WidgetDay> = {};
  if (active) {
    const liveData = { ...data, profile: { ...data.profile, simulatedDate: '' } };
    for (let offset = 0; offset < 32; offset++) {
      const date = addDays(today, offset);
      const summary = computeFinancialSummary(liveData, date);
      const status = evaluateRodizio(liveData.profile, date);
      days[date] = getWidgetDay(liveData.profile, summary, status);
    }
  }

  return homeWidget.update({
    days,
    expiresAt: data.access.expiresAt ?? 0,
    name: data.profile.name.trim().split(/\s+/)[0] || 'Profissional',
    updatedOn: today,
  });
}

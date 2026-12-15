import type { VehicleType, WorkPlatform } from '../types/app';

export const ALL_WORK_PLATFORMS: WorkPlatform[] = [
  'Uber',
  '99',
  'inDrive',
  'Lalamove',
  'iFood',
  'Rappi',
  'Keeta',
  'Particular',
  'Outros',
];

export const PLATFORMS_BY_VEHICLE: Record<VehicleType, WorkPlatform[]> = {
  carro: ['Uber', '99', 'inDrive', 'Lalamove', 'Particular', 'Outros'],
  moto: ['iFood', 'Rappi', 'Keeta', 'Uber', '99', 'Lalamove', 'Particular', 'Outros'],
  bicicleta: ['iFood', 'Rappi', 'Keeta', 'Uber', '99', 'Particular', 'Outros'],
  caminhao: ['99', 'Lalamove', 'Particular', 'Outros'],
};

export const VEHICLE_ORDER: VehicleType[] = ['carro', 'moto', 'bicicleta', 'caminhao'];

export const DEFAULT_EXPENSE_BY_VEHICLE: Record<VehicleType, number> = {
  carro: 50,
  moto: 30,
  bicicleta: 15,
  caminhao: 120,
};

export function getPlatformsForVehicle(vehicle: VehicleType): WorkPlatform[] {
  return PLATFORMS_BY_VEHICLE[vehicle] || PLATFORMS_BY_VEHICLE.carro;
}

export function sanitizePlatformsForVehicle(
  vehicle: VehicleType,
  selected: unknown
): WorkPlatform[] {
  if (!Array.isArray(selected)) return [];
  const allowed = new Set(getPlatformsForVehicle(vehicle));
  const seen = new Set<WorkPlatform>();
  const result: WorkPlatform[] = [];
  for (const item of selected) {
    if (typeof item === 'string' && allowed.has(item as WorkPlatform)) {
      const plat = item as WorkPlatform;
      if (!seen.has(plat)) {
        seen.add(plat);
        result.push(plat);
      }
    }
  }
  return result;
}

export function sanitizeAnyPlatforms(selected: unknown): WorkPlatform[] {
  if (!Array.isArray(selected)) return [];
  const allowed = new Set<string>(ALL_WORK_PLATFORMS);
  const seen = new Set<WorkPlatform>();
  const result: WorkPlatform[] = [];
  for (const item of selected) {
    if (typeof item === 'string' && allowed.has(item)) {
      const plat = item as WorkPlatform;
      if (!seen.has(plat)) {
        seen.add(plat);
        result.push(plat);
      }
    }
  }
  return result;
}

export function formatPlatformsList(platforms?: WorkPlatform[]): string {
  if (!platforms || platforms.length === 0) return '';
  return platforms.join(', ');
}

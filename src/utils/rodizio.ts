import type { RodizioStatus, UserProfile, VehicleType } from '../types/app';
import { addDays, parseISODate } from './format';

export interface BrazilStateOption {
  uf: string;
  name: string;
  hasOfficialRodizio: boolean;
}

export const BRAZIL_STATES: BrazilStateOption[] = [
  { uf: 'SP', name: 'São Paulo (SP) — Rodízio ativo na capital', hasOfficialRodizio: true },
  { uf: 'AC', name: 'Acre (AC)', hasOfficialRodizio: false },
  { uf: 'AL', name: 'Alagoas (AL)', hasOfficialRodizio: false },
  { uf: 'AP', name: 'Amapá (AP)', hasOfficialRodizio: false },
  { uf: 'AM', name: 'Amazonas (AM)', hasOfficialRodizio: false },
  { uf: 'BA', name: 'Bahia (BA)', hasOfficialRodizio: false },
  { uf: 'CE', name: 'Ceará (CE)', hasOfficialRodizio: false },
  { uf: 'DF', name: 'Distrito Federal (DF)', hasOfficialRodizio: false },
  { uf: 'ES', name: 'Espírito Santo (ES)', hasOfficialRodizio: false },
  { uf: 'GO', name: 'Goiás (GO)', hasOfficialRodizio: false },
  { uf: 'MA', name: 'Maranhão (MA)', hasOfficialRodizio: false },
  { uf: 'MT', name: 'Mato Grosso (MT)', hasOfficialRodizio: false },
  { uf: 'MS', name: 'Mato Grosso do Sul (MS)', hasOfficialRodizio: false },
  { uf: 'MG', name: 'Minas Gerais (MG)', hasOfficialRodizio: false },
  { uf: 'PA', name: 'Pará (PA)', hasOfficialRodizio: false },
  { uf: 'PB', name: 'Paraíba (PB)', hasOfficialRodizio: false },
  { uf: 'PR', name: 'Paraná (PR)', hasOfficialRodizio: false },
  { uf: 'PE', name: 'Pernambuco (PE)', hasOfficialRodizio: false },
  { uf: 'PI', name: 'Piauí (PI)', hasOfficialRodizio: false },
  { uf: 'RJ', name: 'Rio de Janeiro (RJ)', hasOfficialRodizio: false },
  { uf: 'RN', name: 'Rio Grande do Norte (RN)', hasOfficialRodizio: false },
  { uf: 'RS', name: 'Rio Grande do Sul (RS)', hasOfficialRodizio: false },
  { uf: 'RO', name: 'Rondônia (RO)', hasOfficialRodizio: false },
  { uf: 'RR', name: 'Roraima (RR)', hasOfficialRodizio: false },
  { uf: 'SC', name: 'Santa Catarina (SC)', hasOfficialRodizio: false },
  { uf: 'SE', name: 'Sergipe (SE)', hasOfficialRodizio: false },
  { uf: 'TO', name: 'Tocantins (TO)', hasOfficialRodizio: false },
];

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  carro: 'Carro',
  moto: 'Moto',
  bicicleta: 'Bike',
  caminhao: 'Caminhão',
};

const WEEKDAY_NAMES: Record<number, string> = {
  1: 'Segunda-feira',
  2: 'Terça-feira',
  3: 'Quarta-feira',
  4: 'Quinta-feira',
  5: 'Sexta-feira',
};

/**
 * Extracts the final numeric digit (0-9) from either a single digit or a full Brazilian/Mercosul plate.
 */
export function extractPlateEnding(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  return digits.slice(-1);
}

/**
 * Standard São Paulo / municipal Brazilian plate-ending rodízio map:
 * 1 & 2 -> Monday (1)
 * 3 & 4 -> Tuesday (2)
 * 5 & 6 -> Wednesday (3)
 * 7 & 8 -> Thursday (4)
 * 9 & 0 -> Friday (5)
 */
export function getRodizioWeekdayFromDigit(digit: string): number | null {
  switch (digit) {
    case '1':
    case '2':
      return 1;
    case '3':
    case '4':
      return 2;
    case '5':
    case '6':
      return 3;
    case '7':
    case '8':
      return 4;
    case '9':
    case '0':
      return 5;
    default:
      return null;
  }
}

export function isRodizioRequiredForProfile(
  vehicle: VehicleType,
  stateUF: string,
  customRodizioEnabled: boolean
): boolean {
  if (vehicle === 'bicicleta') return false;
  const stateInfo = BRAZIL_STATES.find((s) => s.uf === stateUF);
  if (customRodizioEnabled) return true;
  if (!stateInfo?.hasOfficialRodizio) return false;
  if (vehicle === 'moto') return false;
  return true;
}

function formatLocationLabel(profile: UserProfile): string {
  const city = profile.city?.trim();
  const uf = profile.stateUF?.trim().toUpperCase();
  if (city && uf) return `${city} (${uf})`;
  if (uf) return uf;
  if (city) return city;
  return '';
}

export function evaluateRodizio(
  profile: UserProfile,
  referenceDate: string
): RodizioStatus {
  if (!usesVehicleTools(profile)) {
    return {
      applies: false, isExempt: false, needsState: false, needsPlate: false,
      isToday: false, isTomorrow: false, daysUntilNext: null, rodizioWeekday: null,
      rodizioDayLabel: '', hoursLabel: '', tone: 'free',
      bannerTitle: '', bannerSubtitle: '', headline: '', detail: '',
    };
  }
  const vehicleName = VEHICLE_LABELS[profile.vehicle];
  const stateInfo = BRAZIL_STATES.find((s) => s.uf === profile.stateUF);
  const rodizioActiveInRegion =
    Boolean(stateInfo?.hasOfficialRodizio) || profile.customRodizioEnabled;
  const locationLabel = formatLocationLabel(profile);

  // 1. Bicycles never have license-plate rodízio
  if (profile.vehicle === 'bicicleta') {
    return {
      applies: false,
      isExempt: true,
      exemptReason: 'Bicicletas são isentas de rodízio veicular.',
      needsState: false,
      needsPlate: false,
      isToday: false,
      isTomorrow: false,
      daysUntilNext: null,
      rodizioWeekday: null,
      rodizioDayLabel: '',
      hoursLabel: '',
      tone: 'free',
      bannerTitle: 'Sem rodízio para Bike · Livre todos os dias',
      bannerSubtitle: 'Bicicleta não tem restrição de rodízio. Pode rodar em qualquer horário.',
      headline: 'Bicicleta isenta de rodízio',
      detail: 'Você pode rodar livremente em qualquer dia e horário.',
    };
  }

  // 2. State (UF) not configured yet
  if (!profile.stateUF && !profile.customRodizioEnabled) {
    return {
      applies: false,
      isExempt: false,
      needsState: true,
      needsPlate: false,
      isToday: false,
      isTomorrow: false,
      daysUntilNext: null,
      rodizioWeekday: null,
      rodizioDayLabel: '',
      hoursLabel: '',
      tone: 'setup',
      bannerTitle: 'Falta informar seu estado (UF) para conferir o rodízio',
      bannerSubtitle: 'Toque aqui para selecionar seu estado e o final da placa no Perfil.',
      headline: 'Estado não selecionado',
      detail: 'Selecione seu estado para ativar avisos automáticos de rodízio.',
    };
  }

  // 3. Selected state has no official rodízio and custom municipal toggle is off
  if (!rodizioActiveInRegion) {
    return {
      applies: false,
      isExempt: false,
      needsState: false,
      needsPlate: false,
      isToday: false,
      isTomorrow: false,
      daysUntilNext: null,
      rodizioWeekday: null,
      rodizioDayLabel: '',
      hoursLabel: '',
      tone: 'free',
      bannerTitle: `Sem rodízio ativo em ${locationLabel || profile.stateUF}`,
      bannerSubtitle:
        'Seu veículo está livre hoje. Se sua cidade tiver rodízio, ative no Perfil.',
      headline: `Sem rodízio fixo cadastrado em ${locationLabel || profile.stateUF}`,
      detail:
        'Se sua cidade adotar rodízio municipal por final de placa, ative a opção no Perfil.',
    };
  }

  // 4. Motorcycles are exempt in official SP rodízio (unless custom local rodízio is enabled)
  if (
    profile.vehicle === 'moto' &&
    stateInfo?.hasOfficialRodizio &&
    !profile.customRodizioEnabled
  ) {
    return {
      applies: false,
      isExempt: true,
      exemptReason: 'Motocicletas são isentas do rodízio municipal de São Paulo.',
      needsState: false,
      needsPlate: false,
      isToday: false,
      isTomorrow: false,
      daysUntilNext: null,
      rodizioWeekday: null,
      rodizioDayLabel: '',
      hoursLabel: '',
      tone: 'free',
      bannerTitle: `Sem rodízio para Moto em ${locationLabel || 'SP'} · Livre todos os dias`,
      bannerSubtitle: 'Motos são isentas do rodízio na capital paulista.',
      headline: 'Moto isenta do rodízio em SP',
      detail: 'No rodízio da capital paulista, motos não sofrem restrição por final de placa.',
    };
  }

  const digit = extractPlateEnding(profile.plateEnding);
  const rodizioWeekday = getRodizioWeekdayFromDigit(digit);

  // 5. Rodízio applies, but plate ending is missing
  if (rodizioWeekday === null) {
    return {
      applies: true,
      isExempt: false,
      needsState: false,
      needsPlate: true,
      isToday: false,
      isTomorrow: false,
      daysUntilNext: null,
      rodizioWeekday: null,
      rodizioDayLabel: '',
      hoursLabel: '07h às 10h e 17h às 20h',
      tone: 'setup',
      bannerTitle: `Falta informar o final da placa (${locationLabel || 'sua região'})`,
      bannerSubtitle: `Toque aqui para informar o último número da placa do seu ${vehicleName.toLowerCase()}.`,
      headline: 'Informe o final da placa',
      detail: `Digite o último número da placa do seu ${vehicleName.toLowerCase()} para receber avisos de rodízio.`,
    };
  }

  const todayDate = parseISODate(referenceDate);
  const tomorrowDate = parseISODate(addDays(referenceDate, 1));
  const todayDow = todayDate.getDay();
  const tomorrowDow = tomorrowDate.getDay();

  const daysUntilNext = (rodizioWeekday - todayDow + 7) % 7;
  const isToday = daysUntilNext === 0;
  const isTomorrow = tomorrowDow === rodizioWeekday;
  const rodizioDayLabel = WEEKDAY_NAMES[rodizioWeekday];
  const rodizioDayLower = rodizioDayLabel.toLowerCase();
  const hoursLabel =
    profile.vehicle === 'caminhao'
      ? '07h às 10h e 17h às 20h (além das regras da ZMRC)'
      : '07h às 10h e 17h às 20h';

  const regionTag = locationLabel
    ? `em ${locationLabel}`
    : stateInfo?.hasOfficialRodizio
      ? 'em SP'
      : 'na sua região';

  // 6a. Rodízio TODAY
  if (isToday) {
    return {
      applies: true,
      isExempt: false,
      needsState: false,
      needsPlate: false,
      isToday: true,
      isTomorrow: false,
      daysUntilNext: 0,
      rodizioWeekday,
      rodizioDayLabel,
      hoursLabel,
      tone: 'today',
      bannerTitle: `Hoje tem rodízio para seu ${vehicleName.toLowerCase()} (final ${digit})`,
      bannerSubtitle: `${rodizioDayLabel} ${regionTag} · Restrito das ${hoursLabel}`,
      headline: `Hoje tem rodízio para seu ${vehicleName.toLowerCase()} (final ${digit})`,
      detail: `${rodizioDayLabel} ${regionTag} · Restrição das ${hoursLabel}. Evite o centro expandido nos horários de pico para não levar multa.`,
    };
  }

  // 6b. Rodízio TOMORROW (1 day left)
  if (isTomorrow || daysUntilNext === 1) {
    return {
      applies: true,
      isExempt: false,
      needsState: false,
      needsPlate: false,
      isToday: false,
      isTomorrow: true,
      daysUntilNext: 1,
      rodizioWeekday,
      rodizioDayLabel,
      hoursLabel,
      tone: 'soon',
      bannerTitle: `Sem rodízio hoje · Falta 1 dia para o próximo rodízio (amanhã, ${rodizioDayLower})`,
      bannerSubtitle: `${vehicleName} final ${digit} ${regionTag} · Das ${hoursLabel}`,
      headline: `Sem rodízio hoje · Falta 1 dia (amanhã, ${rodizioDayLower})`,
      detail: `${vehicleName} final ${digit} com restrição ${regionTag} das ${hoursLabel}. Planeje seus turnos com antecedência.`,
    };
  }

  // 6c. Rodízio in 2–6 days
  return {
    applies: true,
    isExempt: false,
    needsState: false,
    needsPlate: false,
    isToday: false,
    isTomorrow: false,
    daysUntilNext,
    rodizioWeekday,
    rodizioDayLabel,
    hoursLabel,
    tone: 'free',
    bannerTitle: `Sem rodízio hoje · Faltam ${daysUntilNext} dias para o próximo rodízio (na ${rodizioDayLower})`,
    bannerSubtitle: `${vehicleName} final ${digit} ${regionTag} · Das ${hoursLabel}`,
    headline: `Sem rodízio hoje · Faltam ${daysUntilNext} dias (na ${rodizioDayLower})`,
    detail: `${vehicleName} com final ${digit} ${regionTag} · Horário restrito: ${hoursLabel}.`,
  };
}
import { usesVehicleTools } from './workAreas';

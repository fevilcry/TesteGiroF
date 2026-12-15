import type { AccessState } from '../types/app';
import { isNetworkAvailable } from './network';

/**
 * =========================================================================
 * CONFIGURAÇÃO DO PERÍODO DE TESTE E VALIDAÇÃO REMOTA DE CÓDIGOS
 * -------------------------------------------------------------------------
 * - Usuários comuns: teste padrão de 30 dias (apenas 1x por dispositivo,
 *   confirmado e registrado remotamente via Google Apps Script).
 * - Códigos pagos (Mensal/Anual) e códigos de teste/dev (aba Codigos_Dev):
 *   todos são validados remotamente pelo Google Apps Script.
 * =========================================================================
 */
export const STANDARD_TRIAL_DAYS = 30;
export const STANDARD_TRIAL_DURATION_MS =
  STANDARD_TRIAL_DAYS * 24 * 60 * 60 * 1000;
export const STANDARD_TRIAL_LABEL = `${STANDARD_TRIAL_DAYS} dias (teste padrão)`;

/**
 * Endpoint remoto (Google Apps Script Web App) para validação e registro
 * do teste gratuito de 30 dias, códigos pagos (Codigos_Pagos) e códigos de teste (Codigos_Dev).
 */
export const REMOTE_TRIAL_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbw5h9STdfcThkte-VoXKVrP6rl7wvd8eX7A4aqGVAcKIU3w4FtdtABwUXRUVGFzTYQUvw/exec';

export const APPS_SCRIPT_API_KEY =
  (typeof import.meta !== 'undefined' &&
    (import.meta as { env?: Record<string, string | undefined> }).env
      ?.VITE_APPS_SCRIPT_API_KEY) ||
  'y+b}v%**y%3MULB';

export const TRIAL_OFFLINE_REQUIRED_MESSAGE =
  'Sem conexão com a internet no momento. É preciso estar conectado à internet para confirmar o teste gratuito de 30 dias pela primeira vez. Assim que o sinal voltar, tente novamente.';

export const CODE_OFFLINE_REQUIRED_MESSAGE =
  'Sem conexão com a internet no momento. É preciso estar conectado à internet para validar o código pela primeira vez. Assim que o sinal voltar, tente novamente.';

const REMOTE_TRIAL_TIMEOUT_MS = 10000;

/** Código padrão de teste gratuito (30 dias, 1 uso por dispositivo) */
export const STANDARD_TRIAL_SAMPLE_CODE = 'GIRO-30DIAS';

const STANDARD_TRIAL_CODES = new Set([
  'GIRO30DIAS',
  'GIROTESTE',
  'GIROTRIAL',
  'GIRO2025',
  'GIRO2026',
  'TESTE30DIAS',
]);

export const ANNUAL_LICENSE_DAYS = 365;
export const ANNUAL_LICENSE_DURATION_MS =
  ANNUAL_LICENSE_DAYS * 24 * 60 * 60 * 1000;

const PERMANENT_ACCESS_EXPIRES_AT = 4102444800000;
const ACCESS_DIGEST_SALT = 'giro-na-rua:v1:';
const ACCESS_DIGEST_SHA256 =
  '1fe47c54e39ab88afb8c44c0651c3d65da24bc563c64191ef98cd7d257679f62';

/**
 * Chave independente no localStorage para o identificador único do dispositivo.
 * Fica separada dos dados financeiros para impedir novo teste padrão após reset.
 */
const DEVICE_REGISTRY_STORAGE_KEY = 'giro_na_rua_device_registry_v1';
const LOCAL_ACTIVATION_STORAGE_KEY = 'giro_na_rua_local_activation_v1';

export interface LocalActivatedAccessRecord {
  code: string;
  planType: 'paid' | 'trial' | 'dev';
  days: number;
  minutes?: number;
  expiresAt: number;
  activatedAt: number;
  deviceId: string;
}

export interface DeviceTrialRegistry {
  deviceId: string;
  createdAt: number;
  standardTrialUsed: boolean;
  standardTrialUsedAt: number | null;
  standardTrialCode: string;
}

export type RemoteTrialAction = 'check' | 'claim';

export interface RemoteTrialResponse {
  ok: boolean;
  allowed: boolean;
  error?: string;
  reason?: string;
  planType?: 'paid' | 'trial' | 'dev' | string;
  days?: number;
  minutes?: number;
  expiresAt?: number | string;
  message?: string;
}

export function normalizeAccessCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function formatAccessCodeDisplay(raw: string): string {
  const trimmedUpper = raw.trim().toUpperCase().replace(/\s+/g, '');
  const clean = normalizeAccessCode(raw);
  // Códigos pagos no formato GR-XXXX-XXXX (mesmo se digitados sem hífen)
  if (/^GR[A-Z0-9]{8}$/.test(clean)) {
    return `GR-${clean.slice(2, 6)}-${clean.slice(6)}`;
  }
  if (clean.startsWith('GIRO') && clean.length > 4) {
    const rest = clean.slice(4);
    if (STANDARD_TRIAL_CODES.has(clean)) {
      return `GIRO-${rest}`;
    }
    if (trimmedUpper.includes('-')) {
      return trimmedUpper;
    }
    if (rest.length > 4) {
      return `GIRO-${rest.slice(0, 4)}-${rest.slice(4)}`;
    }
    return `GIRO-${rest}`;
  }
  return trimmedUpper;
}

function generateDeviceUUID(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  // Fallback RFC-4122 v4 UUID for older WebViews
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const rand = Math.floor(Math.random() * 16);
    const value = ch === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}

function saveDeviceRegistry(registry: DeviceTrialRegistry): void {
  try {
    window.localStorage.setItem(
      DEVICE_REGISTRY_STORAGE_KEY,
      JSON.stringify(registry)
    );
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
}

export function saveLocalActivatedAccess(
  record: LocalActivatedAccessRecord
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LOCAL_ACTIVATION_STORAGE_KEY,
      JSON.stringify(record)
    );
  } catch {
    // Ignore storage quota errors in restricted WebViews
  }
}

export function getLocalActivatedAccess(): LocalActivatedAccessRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_ACTIVATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalActivatedAccessRecord>;
    if (
      typeof parsed.code === 'string' &&
      typeof parsed.expiresAt === 'number' &&
      Number.isFinite(parsed.expiresAt) &&
      typeof parsed.days === 'number' &&
      Number.isFinite(parsed.days) &&
      (parsed.planType === 'paid' ||
        parsed.planType === 'trial' ||
        parsed.planType === 'dev')
    ) {
      return {
        code: parsed.code,
        planType: parsed.planType,
        days: parsed.days,
        ...(typeof parsed.minutes === 'number' &&
        Number.isFinite(parsed.minutes) &&
        parsed.minutes > 0
          ? { minutes: parsed.minutes }
          : {}),
        expiresAt: parsed.expiresAt,
        activatedAt:
          typeof parsed.activatedAt === 'number' &&
          Number.isFinite(parsed.activatedAt)
            ? parsed.activatedAt
            : Date.now(),
        deviceId: typeof parsed.deviceId === 'string' ? parsed.deviceId : '',
      };
    }
  } catch {
    // Ignore malformed local entry
  }
  return null;
}

/**
 * Obtém ou cria o identificador único (UUID) do dispositivo ao abrir o app.
 * Substitui o endereço MAC físico, respeitando as regras de privacidade do Android/Web.
 */
export function getOrCreateDeviceRegistry(): DeviceTrialRegistry {
  if (typeof window === 'undefined') {
    return {
      deviceId: 'device-ssr',
      createdAt: Date.now(),
      standardTrialUsed: false,
      standardTrialUsedAt: null,
      standardTrialCode: '',
    };
  }

  try {
    const raw = window.localStorage.getItem(DEVICE_REGISTRY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<DeviceTrialRegistry>;
      if (typeof parsed.deviceId === 'string' && parsed.deviceId.length >= 12) {
        return {
          deviceId: parsed.deviceId,
          createdAt:
            typeof parsed.createdAt === 'number' && Number.isFinite(parsed.createdAt)
              ? parsed.createdAt
              : Date.now(),
          standardTrialUsed: Boolean(parsed.standardTrialUsed),
          standardTrialUsedAt:
            typeof parsed.standardTrialUsedAt === 'number' &&
            Number.isFinite(parsed.standardTrialUsedAt)
              ? parsed.standardTrialUsedAt
              : null,
          standardTrialCode:
            typeof parsed.standardTrialCode === 'string'
              ? parsed.standardTrialCode
              : '',
        };
      }
    }
  } catch {
    // Recreate cleanly if storage entry was corrupted
  }

  const fresh: DeviceTrialRegistry = {
    deviceId: generateDeviceUUID(),
    createdAt: Date.now(),
    standardTrialUsed: false,
    standardTrialUsedAt: null,
    standardTrialCode: '',
  };
  saveDeviceRegistry(fresh);
  return fresh;
}

export function markDeviceStandardTrialUsed(
  code: string,
  nowMs: number = Date.now()
): DeviceTrialRegistry {
  const current = getOrCreateDeviceRegistry();
  const updated: DeviceTrialRegistry = {
    ...current,
    standardTrialUsed: true,
    standardTrialUsedAt: current.standardTrialUsedAt ?? nowMs,
    standardTrialCode: current.standardTrialCode || code,
  };
  saveDeviceRegistry(updated);
  return updated;
}

export function formatShortDeviceId(deviceId: string): string {
  if (!deviceId || deviceId.length <= 14) return deviceId;
  return `${deviceId.slice(0, 8)}...${deviceId.slice(-4)}`.toUpperCase();
}

export function parseRemoteExpiresAt(
  raw: number | string | undefined,
  fallbackMs: number
): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw < 1_000_000_000_000 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw === 'string' && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      const numeric = Number(trimmed);
      if (Number.isFinite(numeric) && numeric > 0) {
        return numeric < 1_000_000_000_000
          ? Math.round(numeric * 1000)
          : Math.round(numeric);
      }
    }
    const parsedDate = Date.parse(trimmed);
    if (Number.isFinite(parsedDate) && parsedDate > 0) {
      return parsedDate;
    }
  }
  return fallbackMs;
}

export function formatDevDurationLabel(
  minutes?: number,
  days?: number,
  expiresAt?: number,
  nowMs: number = Date.now()
): string {
  if (typeof minutes === 'number' && Number.isFinite(minutes) && minutes > 0) {
    const rounded = Math.round(minutes);
    if (rounded < 60) {
      return `${rounded} ${rounded === 1 ? 'minuto' : 'minutos'} (teste)`;
    }
    if (rounded % 60 === 0 && rounded < 1440) {
      const hours = rounded / 60;
      return `${hours} ${hours === 1 ? 'hora' : 'horas'} (teste)`;
    }
    return `${rounded} minutos (teste)`;
  }

  if (typeof days === 'number' && Number.isFinite(days) && days > 0) {
    const rounded = Math.max(1, Math.round(days));
    return `${rounded} ${rounded === 1 ? 'dia' : 'dias'} (teste)`;
  }

  if (typeof expiresAt === 'number' && Number.isFinite(expiresAt) && expiresAt > nowMs) {
    const diffMs = expiresAt - nowMs;
    if (diffMs < 60_000) {
      const secs = Math.max(1, Math.round(diffMs / 1000));
      return `${secs} ${secs === 1 ? 'segundo' : 'segundos'} (teste)`;
    }
    if (diffMs < 3_600_000) {
      const mins = Math.max(1, Math.round(diffMs / 60_000));
      return `${mins} ${mins === 1 ? 'minuto' : 'minutos'} (teste)`;
    }
    const calcDays = Math.max(1, Math.ceil(diffMs / 86_400_000));
    return `${calcDays} ${calcDays === 1 ? 'dia' : 'dias'} (teste)`;
  }

  return 'Acesso de teste';
}

function parsePositiveNumberField(raw: unknown): number | undefined {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return raw;
  }
  if (typeof raw === 'string' && /^\d+(?:\.\d+)?$/.test(raw.trim())) {
    const parsed = Number(raw.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed;
    }
  }
  return undefined;
}

function parseRemoteTrialPayload(rawText: string): RemoteTrialResponse | null {
  try {
    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') {
      return null;
    }

    if (parsed.ok === false) {
      return {
        ok: false,
        allowed: false,
        error: typeof parsed.error === 'string' ? parsed.error : 'remote_error',
        reason: typeof parsed.reason === 'string' ? parsed.reason : undefined,
        message: typeof parsed.message === 'string' ? parsed.message : undefined,
      };
    }

    if (typeof parsed.allowed !== 'boolean') {
      return null;
    }

    const parsedDays = parsePositiveNumberField(parsed.days);
    const parsedMinutes = parsePositiveNumberField(parsed.minutes);

    return {
      ok: parsed.ok !== false,
      allowed: parsed.allowed,
      error: typeof parsed.error === 'string' ? parsed.error : undefined,
      reason: typeof parsed.reason === 'string' ? parsed.reason : undefined,
      planType: typeof parsed.planType === 'string' ? parsed.planType : undefined,
      days: parsedDays !== undefined && parsedDays >= 1 ? Math.round(parsedDays) : parsedDays,
      minutes: parsedMinutes !== undefined ? Math.round(parsedMinutes) : undefined,
      expiresAt:
        typeof parsed.expiresAt === 'number' || typeof parsed.expiresAt === 'string'
          ? parsed.expiresAt
          : undefined,
      message: typeof parsed.message === 'string' ? parsed.message : undefined,
    };
  } catch {
    return null;
  }
}

/**
 * Envia requisição CORS-safe para o Google Apps Script Web App com apiKey obrigatória.
 * Usa POST com text/plain (sem preflight OPTIONS bloqueado pelo Apps Script)
 * e faz fallback automático para GET com query params caso o script utilize doGet.
 */
async function callRemoteTrialEndpoint(
  action: RemoteTrialAction,
  deviceId: string,
  code: string
): Promise<RemoteTrialResponse> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), REMOTE_TRIAL_TIMEOUT_MS);
  const apiKey = APPS_SCRIPT_API_KEY;

  try {
    try {
      const postRes = await fetch(REMOTE_TRIAL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8',
        },
        body: JSON.stringify({ action, deviceId, code, apiKey }),
        redirect: 'follow',
        cache: 'no-store',
        signal: controller.signal,
      });

      if (postRes.ok) {
        const text = await postRes.text();
        const payload = parseRemoteTrialPayload(text);
        if (payload) {
          return payload;
        }
      }
    } catch (err) {
      if (controller.signal.aborted) {
        throw err;
      }
      // Fallback para GET abaixo em caso de rejeição específica de POST
    }

    const query = new URLSearchParams({ action, deviceId, code, apiKey }).toString();
    const getRes = await fetch(`${REMOTE_TRIAL_ENDPOINT}?${query}`, {
      method: 'GET',
      redirect: 'follow',
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!getRes.ok) {
      throw new Error(`HTTP_${getRes.status}`);
    }

    const getText = await getRes.text();
    const getPayload = parseRemoteTrialPayload(getText);
    if (!getPayload) {
      throw new Error('INVALID_REMOTE_RESPONSE');
    }

    return getPayload;
  } finally {
    window.clearTimeout(timer);
  }
}

/**
 * Consulta silenciosamente o endpoint remoto (action: "check") enviando apiKey
 * para sincronizar o status local caso o teste gratuito já tenha sido usado neste dispositivo.
 */
export async function checkRemoteStandardTrialStatus(
  deviceId: string,
  code: string = STANDARD_TRIAL_SAMPLE_CODE
): Promise<{
  checked: boolean;
  alreadyUsed: boolean;
  updatedRegistry?: DeviceTrialRegistry;
}> {
  if (!isNetworkAvailable() || !deviceId) {
    return { checked: false, alreadyUsed: false };
  }

  try {
    const remote = await callRemoteTrialEndpoint('check', deviceId, code);
    if (!remote.ok) {
      return { checked: false, alreadyUsed: false };
    }
    if (!remote.allowed && remote.reason === 'already_used') {
      const updatedRegistry = markDeviceStandardTrialUsed(code);
      return {
        checked: true,
        alreadyUsed: true,
        updatedRegistry,
      };
    }
    return { checked: true, alreadyUsed: false };
  } catch {
    return { checked: false, alreadyUsed: false };
  }
}

export interface AccessValidationResult {
  valid: boolean;
  error?: string;
  offlineError?: boolean;
  trialAlreadyUsedOnDevice?: boolean;
  planType?: 'paid' | 'trial' | 'dev';
  days?: number;
  minutes?: number;
  addedDays?: number;
  wasStacked?: boolean;
  nextState?: AccessState;
  updatedRegistry?: DeviceTrialRegistry;
}

let inFlightClaimKey: string | null = null;
let inFlightClaimPromise: Promise<AccessValidationResult> | null = null;

function sha256FallbackHex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const W = new Uint32Array(64);
  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      W[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((W[i - 15] >>> 7) | (W[i - 15] << 25)) ^
        ((W[i - 15] >>> 18) | (W[i - 15] << 14)) ^
        (W[i - 15] >>> 3);
      const s1 =
        ((W[i - 2] >>> 17) | (W[i - 2] << 15)) ^
        ((W[i - 2] >>> 19) | (W[i - 2] << 13)) ^
        (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H, (n) => n.toString(16).padStart(8, '0')).join('');
}

async function computeSha256Hex(value: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle?.digest) {
    try {
      const encoded = new TextEncoder().encode(value);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, '0')
      ).join('');
    } catch {
      // Fallback below
    }
  }
  return sha256FallbackHex(value);
}

export async function validateAndActivateAccessCode(
  rawInput: string,
  nowMs: number = Date.now(),
  currentAccess?: AccessState,
  activateRemote?: () => Promise<AccessValidationResult>
): Promise<AccessValidationResult> {
  const normalized = normalizeAccessCode(rawInput);

  if (inFlightClaimPromise && inFlightClaimKey === normalized) {
    return inFlightClaimPromise;
  }

  const runValidation = async (): Promise<AccessValidationResult> => {
    const registry = getOrCreateDeviceRegistry();

    if (!normalized) {
      return {
        valid: false,
        error: 'Digite o seu código de acesso para continuar.',
      };
    }

    if (normalized.length < 6) {
      return {
        valid: false,
        error: 'Código muito curto. Confira os caracteres e tente novamente.',
      };
    }

    const formattedCode = formatAccessCodeDisplay(rawInput);

    const inputDigest = await computeSha256Hex(`${ACCESS_DIGEST_SALT}${normalized}`);
    if (inputDigest === ACCESS_DIGEST_SHA256) {
      return {
        valid: true,
        updatedRegistry: registry,
        nextState: {
          introCompleted: true,
          code: 'GIRO-LICENCA',
          mode: 'licensed',
          deviceId: registry.deviceId,
          activatedAt: nowMs,
          expiresAt: PERMANENT_ACCESS_EXPIRES_AT,
          durationLabel: 'Permanente',
        },
      };
    }

    if (activateRemote) return activateRemote();

    const alreadyPermanent = isPermanentAccess(currentAccess?.expiresAt ?? null, nowMs);
    const hasActiveNonPermanent =
      Boolean(currentAccess?.expiresAt && currentAccess.expiresAt > nowMs) &&
      !alreadyPermanent;
    const stackBaseMs = hasActiveNonPermanent
      ? (currentAccess!.expiresAt as number)
      : nowMs;

    const isKnownTrialCode = STANDARD_TRIAL_CODES.has(normalized);
    const offlineMessage = isKnownTrialCode
      ? TRIAL_OFFLINE_REQUIRED_MESSAGE
      : CODE_OFFLINE_REQUIRED_MESSAGE;

    // Bloqueio imediato local se o teste gratuito padrão já foi marcado neste aparelho
    if (isKnownTrialCode && registry.standardTrialUsed) {
      return {
        valid: false,
        trialAlreadyUsedOnDevice: true,
        updatedRegistry: registry,
        error:
          'O teste gratuito de 30 dias já foi utilizado neste aparelho. Para continuar, solicite um novo código de acesso.',
      };
    }

    // 2) Validação e ativação remota no Google Apps Script (Codigos_Pagos + teste gratuito)
    if (!isNetworkAvailable()) {
      return {
        valid: false,
        offlineError: true,
        error: offlineMessage,
      };
    }

    let remoteResult: RemoteTrialResponse;
    try {
      remoteResult = await callRemoteTrialEndpoint(
        'claim',
        registry.deviceId,
        formattedCode
      );
    } catch {
      return {
        valid: false,
        offlineError: true,
        error: offlineMessage,
      };
    }

    const remoteError = remoteResult.error?.trim().toLowerCase();
    const remoteReason = remoteResult.reason?.trim().toLowerCase();
    const normalizedPlanType = remoteResult.planType?.trim().toLowerCase() ?? '';
    const isPaidCodeFormat = /^GR[A-Z0-9]{8}$/.test(normalized);
    const isTrialPlan = normalizedPlanType === 'trial';

    if (!isKnownTrialCode && (remoteReason === 'already_used' || remoteError === 'already_used')) {
      return {
        valid: false,
        error: 'O servidor retornou uma resposta de teste gratuito para este código. Confira o código ou fale com o suporte para verificar o cadastro na planilha.',
      };
    }

    if (!remoteResult.ok) {
      if (remoteError === 'unauthorized') {
        return {
          valid: false,
          error:
            'Falha na autenticação da validação remota. Não foi possível validar o código agora. Fale com o suporte ou tente novamente mais tarde.',
        };
      }
      return {
        valid: false,
        error:
          remoteResult.message ||
          'Não foi possível validar o código no servidor agora. Tente novamente em instantes.',
      };
    }

    if (!remoteResult.allowed) {
      if (remoteReason === 'code_already_used') {
        return {
          valid: false,
          error:
            'Este código já foi utilizado em outro aparelho e não está mais disponível. Solicite um novo código.',
        };
      }

      if (remoteReason === 'code_unavailable') {
        return {
          valid: false,
          error:
            'Este código não está mais disponível ou já foi utilizado em outro aparelho. Solicite um novo código.',
        };
      }

      if (remoteReason === 'already_used') {
        const updatedRegistry = markDeviceStandardTrialUsed(formattedCode, nowMs);
        return {
          valid: false,
          trialAlreadyUsedOnDevice: true,
          updatedRegistry,
          error:
            'O teste gratuito de 30 dias já foi utilizado neste aparelho. Para continuar, solicite um novo código de acesso.',
        };
      }

      if (remoteReason === 'invalid_code') {
        return {
          valid: false,
          error:
            'Código não encontrado ou inválido. Confira os caracteres digitados e tente novamente.',
        };
      }

      return {
        valid: false,
        error:
          remoteResult.message ||
          'Código não encontrado ou indisponível. Verifique o código digitado e tente novamente.',
      };
    }

    const dayMs = 24 * 60 * 60 * 1000;
    const isDevPlan = normalizedPlanType === 'dev';

    if (isDevPlan) {
      const devFallbackMs =
        typeof remoteResult.minutes === 'number' && remoteResult.minutes > 0
          ? remoteResult.minutes * 60 * 1000
          : typeof remoteResult.days === 'number' && remoteResult.days > 0
            ? remoteResult.days * dayMs
            : 5 * 60 * 1000;
      const remoteDevExpiresAt = parseRemoteExpiresAt(
        remoteResult.expiresAt,
        nowMs + devFallbackMs
      );
      const resolvedDevExpiresAt = alreadyPermanent
        ? (currentAccess!.expiresAt as number)
        : remoteDevExpiresAt;
      const resolvedDevDays =
        typeof remoteResult.days === 'number' && remoteResult.days > 0
          ? remoteResult.days
          : Math.max(0, Math.round((resolvedDevExpiresAt - nowMs) / dayMs));

      saveLocalActivatedAccess({
        code: formattedCode,
        planType: 'dev',
        days: resolvedDevDays,
        ...(typeof remoteResult.minutes === 'number' && remoteResult.minutes > 0
          ? { minutes: remoteResult.minutes }
          : {}),
        expiresAt: resolvedDevExpiresAt,
        activatedAt: nowMs,
        deviceId: registry.deviceId,
      });

      return {
        valid: true,
        planType: 'dev',
        days: resolvedDevDays,
        minutes: remoteResult.minutes,
        updatedRegistry: registry,
        nextState: {
          introCompleted: true,
          code: formattedCode,
          mode: 'creator-test',
          deviceId: registry.deviceId,
          activatedAt: nowMs,
          expiresAt: resolvedDevExpiresAt,
          durationLabel: alreadyPermanent
            ? 'Permanente'
            : formatDevDurationLabel(
                remoteResult.minutes,
                remoteResult.days,
                resolvedDevExpiresAt,
                nowMs
              ),
        },
      };
    }

    const isAnnualPlan = ['anual', 'annual', 'yearly'].includes(normalizedPlanType);
    const isPaidPlan =
      normalizedPlanType === 'paid' ||
      normalizedPlanType === 'mensal' ||
      normalizedPlanType === 'monthly' ||
      isAnnualPlan ||
      (!isTrialPlan && isPaidCodeFormat && remoteResult.days === ANNUAL_LICENSE_DAYS);
    if (isPaidCodeFormat && !isPaidPlan) {
      return {
        valid: false,
        error: 'O servidor não confirmou um plano pago para este código. Fale com o suporte para verificar o cadastro na planilha.',
      };
    }
    const defaultDays = isAnnualPlan ? ANNUAL_LICENSE_DAYS : STANDARD_TRIAL_DAYS;

    const resolvedDays =
      typeof remoteResult.days === 'number' && remoteResult.days > 0
        ? remoteResult.days
        : remoteResult.expiresAt
          ? Math.max(
              1,
              Math.round(
                (parseRemoteExpiresAt(
                  remoteResult.expiresAt,
                  nowMs + defaultDays * dayMs
                ) -
                  nowMs) /
                  dayMs
              )
            )
          : defaultDays;

    const addedDurationMs = resolvedDays * dayMs;
    const remoteExpiresAt = parseRemoteExpiresAt(
      remoteResult.expiresAt,
      nowMs + addedDurationMs
    );
    const resolvedExpiresAt = alreadyPermanent
      ? (currentAccess!.expiresAt as number)
      : hasActiveNonPermanent
        ? stackBaseMs + addedDurationMs
        : remoteExpiresAt;

    // Salva imediatamente o acesso ativado localmente para liberar o app e uso offline
    saveLocalActivatedAccess({
      code: formattedCode,
      planType: isPaidPlan ? 'paid' : 'trial',
      days: resolvedDays,
      expiresAt: resolvedExpiresAt,
      activatedAt: nowMs,
      deviceId: registry.deviceId,
    });

    if (isPaidPlan) {
      const paidPlanLabel = alreadyPermanent
        ? 'Permanente'
        : resolvedDays >= 365
          ? `Plano Anual (${resolvedDays} dias)`
          : resolvedDays === 30
            ? 'Plano Mensal (30 dias)'
            : `${resolvedDays} dias (acesso liberado)`;

      return {
        valid: true,
        planType: 'paid',
        days: resolvedDays,
        addedDays: resolvedDays,
        wasStacked: hasActiveNonPermanent,
        updatedRegistry: registry,
        nextState: {
          introCompleted: true,
          code: formattedCode,
          mode: 'licensed',
          deviceId: registry.deviceId,
          activatedAt: nowMs,
          expiresAt: resolvedExpiresAt,
          durationLabel: paidPlanLabel,
        },
      };
    }

    // planType === "trial" (ou retorno padrão de teste gratuito de 30 dias)
    const updatedRegistry = markDeviceStandardTrialUsed(formattedCode, nowMs);

    return {
      valid: true,
      planType: 'trial',
      days: resolvedDays,
      addedDays: resolvedDays,
      wasStacked: hasActiveNonPermanent,
      updatedRegistry,
      nextState: {
        introCompleted: true,
        code: formattedCode,
        mode: 'standard-trial',
        deviceId: updatedRegistry.deviceId,
        activatedAt: nowMs,
        expiresAt: resolvedExpiresAt,
        durationLabel: alreadyPermanent ? 'Permanente' : STANDARD_TRIAL_LABEL,
      },
    };
  };

  inFlightClaimKey = normalized;
  inFlightClaimPromise = runValidation().finally(() => {
    if (inFlightClaimKey === normalized) {
      inFlightClaimKey = null;
      inFlightClaimPromise = null;
    }
  });

  return inFlightClaimPromise;
}

export function isPermanentAccess(
  expiresAt: number | null,
  nowMs: number = Date.now()
): boolean {
  return Boolean(expiresAt && expiresAt - nowMs >= 3650 * 24 * 60 * 60 * 1000);
}

export function isAccessActive(
  access: AccessState,
  nowMs: number = Date.now()
): boolean {
  return Boolean(access.expiresAt && access.expiresAt > nowMs);
}

export function isAccessExpired(
  access: AccessState,
  nowMs: number = Date.now()
): boolean {
  return Boolean(access.expiresAt && access.expiresAt <= nowMs);
}

export interface AccessLockCountdown {
  kind: 'permanent' | 'days' | 'hours' | 'expired';
  statusLabel: string;
  headline: string;
  detail: string;
  daysLeft: number;
}

export function getAccessLockCountdown(
  expiresAt: number | null,
  nowMs: number = Date.now()
): AccessLockCountdown {
  if (isPermanentAccess(expiresAt, nowMs)) {
    return {
      kind: 'permanent',
      statusLabel: 'Permanente',
      headline: 'Seu acesso é permanente',
      detail: 'Licença vitalícia ativa neste aparelho sem data de bloqueio.',
      daysLeft: Infinity,
    };
  }

  if (!expiresAt || expiresAt <= nowMs) {
    return {
      kind: 'expired',
      statusLabel: 'Bloqueado',
      headline: 'Seu acesso está bloqueado',
      detail: 'Solicite um código de 30 ou 365 dias para liberar o aplicativo.',
      daysLeft: 0,
    };
  }

  const diffMs = expiresAt - nowMs;
  const dayMs = 24 * 60 * 60 * 1000;

  if (diffMs < dayMs) {
    return {
      kind: 'hours',
      statusLabel: 'Vence hoje',
      headline: 'Falta menos de 1 dia para seu acesso ser bloqueado',
      detail: `Tempo restante: ${formatRemainingAccessTime(expiresAt, nowMs)} · Renove para não perder o acesso.`,
      daysLeft: 0,
    };
  }

  const daysLeft = Math.ceil(diffMs / dayMs);
  return {
    kind: 'days',
    statusLabel: 'Ativo',
    headline:
      daysLeft === 1
        ? 'Falta 1 dia para seu acesso ser bloqueado'
        : `Faltam ${daysLeft} dias para seu acesso ser bloqueado`,
    detail: `Liberado até ${formatExpiryDateFullBR(expiresAt)} · Novos códigos de 30 ou 365 dias somam aos dias atuais.`,
    daysLeft,
  };
}

export function formatExpiryDateFullBR(expiresAt: number | null): string {
  if (!expiresAt) return '';
  const dt = new Date(expiresAt);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatRemainingAccessTime(
  expiresAt: number | null,
  nowMs: number = Date.now()
): string {
  if (!expiresAt) return 'Inativo';
  const diffMs = expiresAt - nowMs;
  if (diffMs <= 0) return 'Expirado';

  const totalSeconds = Math.ceil(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days >= 3650) {
    return 'Permanente';
  }
  if (days >= 1) {
    return `${days} ${days === 1 ? 'dia' : 'dias'}${hours > 0 ? ` e ${hours}h` : ''}`;
  }
  if (hours >= 1) {
    return `${hours}h ${String(minutes).padStart(2, '0')}min`;
  }
  return `${minutes} min ${String(seconds).padStart(2, '0')} s`;
}

export function formatExpiryClockBR(expiresAt: number | null): string {
  if (!expiresAt) return '';
  const dt = new Date(expiresAt);
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm} às ${hh}:${min}`;
}

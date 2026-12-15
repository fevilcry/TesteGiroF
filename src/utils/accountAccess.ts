import { Capacitor, registerPlugin } from '@capacitor/core';
import type { AccessState } from '../types/app';
import {
  APPS_SCRIPT_API_KEY,
  formatAccessCodeDisplay,
  formatDevDurationLabel,
  getOrCreateDeviceRegistry,
  isPermanentAccess,
  markDeviceStandardTrialUsed,
  parseRemoteExpiresAt,
  REMOTE_TRIAL_ENDPOINT,
  saveLocalActivatedAccess,
  validateAndActivateAccessCode,
} from './accessCode';
import { isNetworkAvailable } from './network';

const CONTACT_KEY = 'giro_na_rua_account_contact_v1';
const SESSION_KEY = 'giro_na_rua_account_session_v1';
const accountInstallation = registerPlugin<{ secret(): Promise<{ value: string }> }>('AccountInstallation');

export interface AccountContact {
  name: string;
  phone: string;
}

interface AccountResponse {
  ok: boolean;
  allowed: boolean;
  reason?: string;
  error?: string;
  message?: string;
  accountId?: string;
  expiresAt?: number | string;
  planType?: string;
  name?: string;
  phone?: string;
  days?: number;
  minutes?: number;
  stacked?: boolean;
}

export function normalizeAccountPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  return digits.length === 10 || digits.length === 11 ? '55' + digits : digits;
}

export function formatBrazilianPhone(value: string): string {
  let digits = value.replace(/\D/g, '');
  if (digits.startsWith('55') && digits.length > 11) {
    digits = digits.slice(2);
  }
  digits = digits.slice(0, 11);
  if (digits.length === 0) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

export const MAX_DISPLAY_NAME_LENGTH = 30;

export function sanitizeDisplayName(value: string): string {
  return value
    .replace(/[^\p{L}0-9 ]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/^\s+/, '')
    .slice(0, MAX_DISPLAY_NAME_LENGTH);
}

export function isValidDisplayName(value: string): boolean {
  const normalized = sanitizeDisplayName(value).trim();
  return normalized.length >= 2 && normalized.length <= MAX_DISPLAY_NAME_LENGTH;
}

export function isValidBrazilianPhone(value: string): boolean {
  const phone = normalizeAccountPhone(value);
  return /^55[1-9]\d[2-9]\d{7,8}$/.test(phone);
}

export function getAccountContact(): AccountContact | undefined {
  try {
    const value = JSON.parse(window.localStorage.getItem(CONTACT_KEY) ?? 'null');
    if (typeof value?.name === 'string' && typeof value?.phone === 'string') return value;
  } catch {
    // A profile can always be entered again.
  }
}

export function saveAccountContact(contact: Partial<AccountContact>) {
  try {
    const existing = getAccountContact();
    const nextName =
      typeof contact.name === 'string'
        ? sanitizeDisplayName(contact.name).trim()
        : existing?.name || '';
    const nextPhone =
      typeof contact.phone === 'string'
        ? formatBrazilianPhone(contact.phone)
        : existing?.phone || '';
    window.localStorage.setItem(
      CONTACT_KEY,
      JSON.stringify({ name: nextName, phone: nextPhone })
    );
  } catch {
    // Keep going even if private storage is unavailable.
  }
}

function saveContact(response: AccountResponse) {
  if (typeof response.name !== 'string' && typeof response.phone !== 'string') return;
  saveAccountContact({
    name: typeof response.name === 'string' ? response.name : undefined,
    phone: typeof response.phone === 'string' ? response.phone : undefined,
  });
}

async function installationSecret(): Promise<string> {
  if (Capacitor.getPlatform() === 'android') return (await accountInstallation.secret()).value;
  const existing = window.localStorage.getItem(SESSION_KEY);
  if (existing && /^[a-f0-9]{64}$/.test(existing)) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const next = Array.from(bytes, (value) => value.toString(16).padStart(2, '0')).join('');
  window.localStorage.setItem(SESSION_KEY, next);
  return next;
}

type AccountAction = 'account_claim' | 'account_link' | 'account_recover' | 'account_status';

async function requestAccount(action: AccountAction, payload: Record<string, string> = {}) {
  if (!isNetworkAvailable()) throw new Error('Conecte-se à internet para consultar sua conta.');
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(REMOTE_TRIAL_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        ...payload, action, session: await installationSecret(),
        deviceId: getOrCreateDeviceRegistry().deviceId, apiKey: APPS_SCRIPT_API_KEY,
      }),
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.ok) throw new Error();
    const result = await response.json() as AccountResponse;
    if (typeof result.ok !== 'boolean') throw new Error();
    return result;
  } catch {
    throw new Error('Não foi possível consultar sua conta agora. Confira a conexão e tente novamente.');
  } finally {
    window.clearTimeout(timer);
  }
}

const accountErrors: Record<string, string> = {
  unauthorized: 'Falha na autenticação da validação remota. Fale com o suporte ou tente novamente mais tarde.',
  invalid_action: 'O servidor ainda precisa receber a versão nova do Apps Script.',
  invalid_contact: 'Confira seu nome e telefone com DDD.',
  invalid_code: 'Código inválido ou ausente na planilha.',
  code_already_used: 'Este código já foi usado. Para trocar de aparelho, use Recuperar acesso.',
  code_unavailable: 'Este código está indisponível.',
  already_used: 'O teste gratuito já foi utilizado neste aparelho. Use um código de plano ou recupere seu acesso.',
  account_recovery_required: 'Este telefone já tem uma conta. Use Recuperar acesso para mudar de aparelho.',
  device_mismatch: 'O acesso dessa conta foi transferido para outro aparelho.',
  invalid_legacy: 'Não localizamos este acesso no histórico da planilha. Fale com o atendimento.',
  invalid_recovery: 'Confira o telefone e o código de transferência. Ele pode ter expirado ou já ter sido usado.',
  expired_account: 'O plano está vencido. Fale com o atendimento para renovar ou transferir.',
};

export function validateAccountContact(contact: AccountContact): AccountContact {
  const name = sanitizeDisplayName(contact.name).trim();
  const phone = normalizeAccountPhone(contact.phone);
  if (!isValidDisplayName(name) || !isValidBrazilianPhone(phone)) {
    throw new Error(accountErrors.invalid_contact);
  }
  return { name, phone };
}

function parsePositiveField(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) return value;
  if (typeof value === 'string' && /^\d+(?:\.\d+)?$/.test(value.trim())) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return undefined;
}

function parseAccess(result: AccountResponse, code: string, current?: AccessState) {
  const normalizedPlanType = result.planType?.trim().toLowerCase() ?? '';
  const isDev = normalizedPlanType === 'dev';
  const isTrial = normalizedPlanType === 'trial';
  const nowMs = Date.now();
  const parsedMinutes = parsePositiveField(result.minutes);
  const parsedDays = parsePositiveField(result.days);

  if (!result.ok || !result.allowed) {
    throw new Error(
      accountErrors[result.reason || result.error || ''] ||
        result.message ||
        'Não foi possível ativar a conta. Tente novamente.'
    );
  }

  if (!isDev && (!result.accountId || result.expiresAt === undefined || result.expiresAt === '')) {
    throw new Error(
      accountErrors[result.reason || result.error || ''] ||
        result.message ||
        'Não foi possível ativar a conta. Tente novamente.'
    );
  }

  const dayMs = 24 * 60 * 60 * 1000;
  const fallbackMs = parsedMinutes
    ? parsedMinutes * 60 * 1000
    : parsedDays
      ? parsedDays * dayMs
      : 5 * 60 * 1000;
  const hasExplicitExpiry =
    result.expiresAt !== undefined &&
    result.expiresAt !== null &&
    String(result.expiresAt).trim() !== '';
  const expiresAt = hasExplicitExpiry
    ? parseRemoteExpiresAt(result.expiresAt, Number.NaN)
    : isDev
      ? nowMs + fallbackMs
      : Number.NaN;

  if (!Number.isFinite(expiresAt) || expiresAt <= 0) {
    throw new Error('O servidor retornou um vencimento inválido.');
  }

  saveContact(result);
  const deviceId = getOrCreateDeviceRegistry().deviceId;
  const resolvedCode = code || current?.code || '';
  const resolvedDays =
    parsedDays !== undefined
      ? parsedDays >= 1
        ? Math.round(parsedDays)
        : parsedDays
      : Math.max(0, Math.round((expiresAt - nowMs) / dayMs));

  const durationLabel = isDev
    ? formatDevDurationLabel(parsedMinutes, parsedDays, expiresAt, nowMs)
    : isTrial
      ? 'Teste de 30 dias'
      : resolvedDays >= 365
        ? `Plano Anual (${resolvedDays} dias)`
        : resolvedDays === 30
          ? 'Plano Mensal (30 dias)'
          : 'Plano ativo';

  const state: AccessState = {
    ...(result.accountId ? { accountId: result.accountId } : {}),
    introCompleted: true,
    code: resolvedCode,
    mode: isDev ? 'creator-test' : isTrial ? 'standard-trial' : 'licensed',
    deviceId,
    activatedAt: nowMs,
    expiresAt,
    durationLabel,
  };

  saveLocalActivatedAccess({
    code: resolvedCode,
    planType: isDev ? 'dev' : isTrial ? 'trial' : 'paid',
    days: resolvedDays,
    ...(parsedMinutes ? { minutes: Math.round(parsedMinutes) } : {}),
    expiresAt,
    activatedAt: nowMs,
    deviceId,
  });

  return {
    state,
    planType: (isDev ? 'dev' : isTrial ? 'trial' : 'paid') as 'paid' | 'trial' | 'dev',
    addedDays: isDev ? undefined : parsedDays,
    minutes: parsedMinutes ? Math.round(parsedMinutes) : undefined,
    stacked: Boolean(result.stacked),
  };
}

export function activateAccount(code: string, contact: AccountContact, current?: AccessState) {
  return validateAndActivateAccessCode(code, Date.now(), current, async () => {
    try {
      if (isPermanentAccess(current?.expiresAt ?? null)) {
        return { valid: false, error: 'Seu acesso já é permanente. O código novo continua disponível.' };
      }
      const { name, phone } = validateAccountContact(contact);
      saveAccountContact({ name, phone });
      const canonicalCode = formatAccessCodeDisplay(code);
      const response = await requestAccount('account_claim', {
        code: canonicalCode, name, phone, accountId: current?.accountId || '',
      });
      const { state, planType, addedDays, minutes, stacked } = parseAccess(
        response,
        canonicalCode,
        current
      );
      return {
        valid: true,
        planType,
        nextState: state,
        days: addedDays,
        minutes,
        addedDays,
        wasStacked: stacked,
        updatedRegistry:
          state.mode === 'standard-trial' ? markDeviceStandardTrialUsed(canonicalCode) : undefined,
      };
    } catch (error) {
      return {
        valid: false,
        offlineError: !isNetworkAvailable(),
        error: error instanceof Error ? error.message : undefined,
      };
    }
  });
}

export async function linkAccount(current: AccessState, contact: AccountContact) {
  const { name, phone } = validateAccountContact(contact);
  const result = await requestAccount('account_link', { code: current.code, name, phone });
  return parseAccess(result, current.code, current);
}

export async function recoverAccount(phoneInput: string, code: string) {
  const phone = normalizeAccountPhone(phoneInput);
  if (!/^55[1-9]\d[2-9]\d{7,8}$/.test(phone) || !code.trim()) {
    throw new Error('Informe o telefone com DDD e o código de transferência recebido do atendimento.');
  }
  return parseAccess(await requestAccount('account_recover', { phone, code }), '');
}

export async function syncAccountAccess(current: AccessState): Promise<AccessState | null> {
  if (!current.accountId) return null;
  const response = await requestAccount('account_status', { accountId: current.accountId });
  if (response.reason === 'device_mismatch') {
    return current.expiresAt && current.expiresAt > Date.now()
      ? { ...current, expiresAt: Date.now() - 1, transferred: true } : null;
  }
  if (!response.allowed) return null;
  const next = parseAccess(response, '', current).state;
  return current.expiresAt === next.expiresAt && current.mode === next.mode
    ? null : { ...current, expiresAt: next.expiresAt, mode: next.mode };
}

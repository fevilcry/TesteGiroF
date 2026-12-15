import { AlertTriangle } from 'lucide-react';
import {
  formatBrazilianPhone,
  MAX_DISPLAY_NAME_LENGTH,
  sanitizeDisplayName,
  type AccountContact,
} from '../utils/accountAccess';

export function AccountContactFields({
  prefix,
  contact,
  onChange,
  disabled,
  phoneOnly = false,
  nameRequired = false,
  nameError,
  phoneRequired = false,
  phoneError,
}: {
  prefix: string;
  contact: AccountContact;
  onChange: (contact: AccountContact) => void;
  disabled?: boolean;
  phoneOnly?: boolean;
  nameRequired?: boolean;
  nameError?: string | null;
  phoneRequired?: boolean;
  phoneError?: string | null;
}) {
  return (
    <div className="space-y-3">
      {!phoneOnly && (
        <div>
          <label
            className="block text-sm font-bold"
            htmlFor={prefix + '-name'}
            style={{ color: 'var(--text-primary)' }}
          >
            {nameRequired ? 'Como podemos te chamar?' : 'Seu nome'}
            {nameRequired && (
              <span className="ml-1" style={{ color: 'var(--danger)' }} aria-hidden="true">
                *
              </span>
            )}
          </label>
          {nameRequired && (
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Use seu nome e sobrenome ou um apelido (somente letras, números e espaços, até {MAX_DISPLAY_NAME_LENGTH} caracteres).
            </p>
          )}
          <input
            id={prefix + '-name'}
            className="app-input mt-1.5 min-h-12 w-full rounded-xl px-3"
            style={nameError ? { borderColor: 'var(--danger)' } : undefined}
            autoComplete="name"
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            required={nameRequired}
            aria-required={nameRequired || undefined}
            aria-invalid={Boolean(nameError)}
            placeholder={nameRequired ? 'Ex.: João Silva ou Expresso 24h' : undefined}
            value={sanitizeDisplayName(contact.name)}
            disabled={disabled}
            onChange={(e) => onChange({ ...contact, name: sanitizeDisplayName(e.target.value) })}
          />
          {nameError && (
            <p
              role="alert"
              className="mt-1.5 flex items-start gap-1.5 text-xs font-bold sm:text-sm"
              style={{ color: 'var(--danger)' }}
            >
              <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{nameError}</span>
            </p>
          )}
        </div>
      )}
      <div>
        <label
          className="block text-sm font-bold"
          htmlFor={prefix + '-phone'}
          style={{ color: 'var(--text-primary)' }}
        >
          Telefone com DDD
          {phoneRequired && (
            <span className="ml-1" style={{ color: 'var(--danger)' }} aria-hidden="true">
              *
            </span>
          )}
        </label>
        <input
          id={prefix + '-phone'}
          className="app-input mt-1.5 min-h-12 w-full rounded-xl px-3"
          style={phoneError ? { borderColor: 'var(--danger)' } : undefined}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={20}
          required={phoneRequired}
          aria-required={phoneRequired || undefined}
          aria-invalid={Boolean(phoneError)}
          placeholder="(00) 00000-0000"
          value={formatBrazilianPhone(contact.phone)}
          disabled={disabled}
          onChange={(e) => onChange({ ...contact, phone: formatBrazilianPhone(e.target.value) })}
        />
        {phoneError && (
          <p
            role="alert"
            className="mt-1.5 flex items-start gap-1.5 text-xs font-bold sm:text-sm"
            style={{ color: 'var(--danger)' }}
          >
            <AlertTriangle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{phoneError}</span>
          </p>
        )}
      </div>
      {!phoneOnly && <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
        O atendimento usa o telefone para localizar seu acesso se você trocar de celular.
      </p>}
    </div>
  );
}

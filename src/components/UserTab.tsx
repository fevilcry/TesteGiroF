import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertOctagon,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Info,
  UserRound,
} from 'lucide-react';
import type {
  AppData,
  RodizioStatus,
  UserProfile,
  UserSubTab,
  VehicleType,
  WorkPlatform,
} from '../types/app';
import {
  calculateShiftHours,
  DAY_OFF_OPTIONS,
  formatDateBR,
  formatHoursBR,
  parseCurrencyInput,
} from '../utils/format';
import {
  getPlatformsForVehicle,
  sanitizePlatformsForVehicle,
  VEHICLE_ORDER,
} from '../utils/platforms';
import {
  BRAZIL_STATES,
  extractPlateEnding,
  isRodizioRequiredForProfile,
  VEHICLE_LABELS,
} from '../utils/rodizio';
import {
  isValidDisplayName,
  MAX_DISPLAY_NAME_LENGTH,
  sanitizeDisplayName,
} from '../utils/accountAccess';
import { formatMoneyForInput, MoneyInput } from './MoneyInput';
import { PageHeaderBand } from './PageHeaderBand';
import { ShiftReminderSettings } from './ShiftReminderSettings';
import { WorkAreaFields } from './WorkAreaFields';
import { usesVehicleTools, WORK_AREAS } from '../utils/workAreas';
import { VehicleIcon } from './VehicleIcon';

interface UserTabProps {
  data: AppData;
  referenceDate: string;
  rodizio: RodizioStatus;
  subTab: UserSubTab;
  onChangeSubTab: (subTab: UserSubTab) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
}

const USER_SUB_TABS: { id: UserSubTab; label: string; Icon: typeof UserRound }[] = [
  { id: 'profile', label: 'Perfil', Icon: UserRound },
  { id: 'routine', label: 'Rotina e Caixa', Icon: Clock },
];

const PLATE_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

export function UserTab({
  data,
  referenceDate,
  rodizio,
  subTab,
  onChangeSubTab,
  onUpdateProfile,
}: UserTabProps) {
  const { profile } = data;
  const area = profile.workArea ?? 'road';
  const vehicleTools = usesVehicleTools(profile);
  const [dayOffDate, setDayOffDate] = useState('');
  const [overdueDays, setOverdueDays] = useState(String(profile.overdueRegularizationDays));
  const [nameDraft, setNameDraft] = useState(() => sanitizeDisplayName(profile.name));
  const [nameError, setNameError] = useState<string | null>(() =>
    isValidDisplayName(profile.name)
      ? null
      : 'Campo obrigatório. Informe seu nome ou apelido (mínimo 2 caracteres).'
  );
  const [monthlyGoalError, setMonthlyGoalError] = useState<string | null>(() =>
    profile.monthlySavingsGoal > 0
      ? null
      : 'Campo obrigatório. Informe uma meta mensal maior que R$ 0,00.'
  );

  useEffect(() => {
    const cleanProfileName = sanitizeDisplayName(profile.name);
    setNameDraft((current) =>
      current.trim() === cleanProfileName.trim() ? current : cleanProfileName
    );
    if (isValidDisplayName(cleanProfileName)) {
      setNameError(null);
    }
  }, [profile.name]);

  useEffect(() => {
    setOverdueDays(String(profile.overdueRegularizationDays));
  }, [profile.overdueRegularizationDays]);

  const [defaultExpenseText, setDefaultExpenseText] = useState(
    formatMoneyForInput(profile.defaultDailyExpense, true)
  );
  const [monthlyGoalText, setMonthlyGoalText] = useState(
    formatMoneyForInput(profile.monthlySavingsGoal)
  );

  useEffect(() => {
    setMonthlyGoalText((text) => parseCurrencyInput(text) === profile.monthlySavingsGoal
      ? text
      : formatMoneyForInput(profile.monthlySavingsGoal));
    if (profile.monthlySavingsGoal > 0) {
      setMonthlyGoalError(null);
    }
  }, [profile.monthlySavingsGoal]);

  useEffect(() => {
    const parsed = parseCurrencyInput(defaultExpenseText);
    if (parsed !== profile.defaultDailyExpense) {
      setDefaultExpenseText(formatMoneyForInput(profile.defaultDailyExpense, true));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.defaultDailyExpense]);

  const shiftHours = calculateShiftHours(profile.shiftStart, profile.shiftEnd);
  const selectedStateInfo = BRAZIL_STATES.find((s) => s.uf === profile.stateUF);
  const availablePlatforms = getPlatformsForVehicle(profile.vehicle);
  const rodizioRequiredForPlate = isRodizioRequiredForProfile(
    profile.vehicle,
    profile.stateUF,
    profile.customRodizioEnabled
  );

  const showRodizioPanel =
    vehicleTools && profile.vehicle !== 'bicicleta' &&
    (rodizio.applies ||
      rodizio.needsPlate ||
      rodizio.needsState ||
      (profile.stateUF === 'SP' && profile.vehicle === 'moto'));

  const handleSelectVehicle = (veh: VehicleType) => {
    const nextPlatforms = sanitizePlatformsForVehicle(veh, profile.platforms);
    onUpdateProfile({
      vehicle: veh,
      platforms: nextPlatforms,
      plateEnding: veh === 'bicicleta' ? '' : profile.plateEnding,
    });
  };

  const handleTogglePlatform = (plat: WorkPlatform) => {
    const current = sanitizePlatformsForVehicle(profile.vehicle, profile.platforms);
    const next = current.includes(plat)
      ? current.filter((p) => p !== plat)
      : [...current, plat];
    onUpdateProfile({ platforms: next });
  };

  const handleDefaultExpenseBlur = () => {
    const val = Math.max(0, parseCurrencyInput(defaultExpenseText));
    onUpdateProfile({ defaultDailyExpense: val });
    setDefaultExpenseText(formatMoneyForInput(val, true));
  };

  const dailyExpenseTitle =
    !vehicleTools ? 'Custo médio por dia de trabalho' : profile.vehicle === 'bicicleta'
      ? 'Gasto médio por dia (comida e reparo)'
      : profile.vehicle === 'caminhao'
        ? 'Gasto médio por dia (diesel, pedágio e comida)'
        : 'Gasto médio por dia (combustível e comida)';

  return (
    <div className="pb-4">
      <PageHeaderBand
        kicker="Seu perfil e rotina"
        title="Usuário"
      />

      <div className="mx-auto -mt-11 w-full max-w-5xl space-y-5 px-4 sm:-mt-14 sm:px-6">
        {/* 2 Focused Sub-Tabs overlapping the green header */}
        <div
          role="tablist"
          aria-label="Seções do usuário"
          className="app-surface-lift grid grid-cols-2 gap-1.5 rounded-[20px] p-1.5"
        >
          {USER_SUB_TABS.map(({ id, label, Icon }) => {
            const active = subTab === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeSubTab(id)}
                className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl px-3 py-2 text-xs font-bold transition-colors duration-150 sm:text-sm whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-fg)' : 'var(--text-secondary)',
                }}
              >
                <Icon size={16} className="shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

      {/* ================= SUB-TAB 1: PERFIL, VEÍCULO E APLICATIVOS ================= */}
      {subTab === 'profile' && (
        <motion.div
          key="user-profile"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-5"
        >

          <div
            className={`grid grid-cols-1 gap-5 ${
              showRodizioPanel ? 'lg:grid-cols-12 lg:items-start' : ''
            }`}
          >
            <section
              className={`app-surface rounded-3xl p-5 sm:p-6 ${
                showRodizioPanel ? 'lg:col-span-7' : ''
              }`}
            >
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Seu perfil de trabalho
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                {WORK_AREAS[area].detail}
              </p>

              <div
                className="mt-4 divide-y"
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {/* Name */}
                <div className="py-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <label
                    htmlFor="user-name"
                    className="block text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Nome ou apelido
                    <span className="ml-1" style={{ color: 'var(--danger)' }} aria-hidden="true">
                      *
                    </span>
                  </label>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Somente letras, números e espaços (até {MAX_DISPLAY_NAME_LENGTH} caracteres). Ex.: João Silva ou Expresso 24h.
                  </p>
                  <input
                    id="user-name"
                    type="text"
                    required
                    aria-required="true"
                    aria-invalid={Boolean(nameError)}
                    maxLength={MAX_DISPLAY_NAME_LENGTH}
                    placeholder="Ex.: João Silva ou Expresso 24h"
                    value={nameDraft}
                    onChange={(e) => {
                      const sanitized = sanitizeDisplayName(e.target.value);
                      setNameDraft(sanitized);
                      if (isValidDisplayName(sanitized)) {
                        setNameError(null);
                        onUpdateProfile({ name: sanitized.trim() });
                      } else {
                        setNameError(
                          'Campo obrigatório. Informe seu nome ou apelido (mínimo 2 caracteres).'
                        );
                      }
                    }}
                    onBlur={() => {
                      const trimmed = sanitizeDisplayName(nameDraft).trim();
                      if (isValidDisplayName(trimmed)) {
                        setNameDraft(trimmed);
                        setNameError(null);
                        if (trimmed !== profile.name) {
                          onUpdateProfile({ name: trimmed });
                        }
                      } else {
                        setNameError(
                          'Campo obrigatório. Informe seu nome ou apelido (mínimo 2 caracteres).'
                        );
                      }
                    }}
                    style={nameError ? { borderColor: 'var(--danger)' } : undefined}
                    className="app-input mt-1.5 min-h-[52px] w-full rounded-2xl px-4 text-base"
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

                <div className="py-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <MoneyInput
                    id="monthly-savings-goal"
                    label="Meta mensal"
                    required
                    error={monthlyGoalError}
                    hint="Quanto você quer ter livre no fim do mês, depois de pagar as contas. Esse valor entra no cálculo da sua meta diária."
                    value={monthlyGoalText}
                    onChange={(text, amount) => {
                      setMonthlyGoalText(text);
                      if (amount > 0) {
                        setMonthlyGoalError(null);
                        onUpdateProfile({ monthlySavingsGoal: amount });
                      } else {
                        setMonthlyGoalError(
                          'Campo obrigatório. Informe uma meta mensal maior que R$ 0,00.'
                        );
                      }
                    }}
                    onBlur={() => {
                      const parsed = parseCurrencyInput(monthlyGoalText);
                      if (parsed > 0) {
                        setMonthlyGoalError(null);
                        setMonthlyGoalText(formatMoneyForInput(parsed));
                        if (parsed !== profile.monthlySavingsGoal) {
                          onUpdateProfile({ monthlySavingsGoal: parsed });
                        }
                      } else {
                        setMonthlyGoalError(
                          'Campo obrigatório. Informe uma meta mensal maior que R$ 0,00.'
                        );
                      }
                    }}
                    quickIncrements={[100, 500, 1000]}
                    stepDecrement={100}
                  />
                </div>

                
                <div className="py-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <WorkAreaFields area={area} vehicleTools={vehicleTools}
                    onAreaChange={(workArea) => {
                      if (workArea !== area) onUpdateProfile({ workArea, vehicleToolsEnabled: undefined });
                    }}
                    onVehicleToolsChange={(vehicleToolsEnabled) => onUpdateProfile({ vehicleToolsEnabled })} />
                </div>
                {vehicleTools && <>
                {/* 4 Vehicle Options */}
                <div className="py-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span
                    className="block text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Tipo de veículo
                  </span>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {VEHICLE_ORDER.map((veh) => {
                      const selected = profile.vehicle === veh;
                      return (
                        <button
                          key={veh}
                          type="button"
                          onClick={() => handleSelectVehicle(veh)}
                          aria-pressed={selected}
                          className="flex min-h-[58px] flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-sm font-bold transition-colors whitespace-nowrap"
                          style={{
                            backgroundColor: selected
                              ? 'var(--accent)'
                              : 'var(--bg-input)',
                            color: selected
                              ? 'var(--accent-fg)'
                              : 'var(--text-secondary)',
                            border: `1.5px solid ${
                              selected ? 'var(--accent)' : 'var(--border-strong)'
                            }`,
                          }}
                        >
                          <VehicleIcon vehicle={veh} size={20} />
                          <span>{VEHICLE_LABELS[veh]}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Multi-select Platforms / Apps filtered by vehicle */}
                <div className="py-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span
                    className="block text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Aplicativos e plataformas ({VEHICLE_LABELS[profile.vehicle]})
                  </span>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Toque para marcar um ou vários onde você costuma rodar.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2.5">
                    {availablePlatforms.map((plat) => {
                      const selected = profile.platforms.includes(plat);
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => handleTogglePlatform(plat)}
                          aria-pressed={selected}
                          className="inline-flex min-h-[46px] items-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-colors whitespace-nowrap"
                          style={{
                            backgroundColor: selected
                              ? 'var(--info)'
                              : 'var(--bg-input)',
                            color: selected ? '#ffffff' : 'var(--text-secondary)',
                            border: `1.5px solid ${
                              selected ? 'var(--info)' : 'var(--border-strong)'
                            }`,
                          }}
                        >
                          {selected && <Check size={15} aria-hidden="true" />}
                          <span>{plat}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* State (UF) & Optional City */}
                <div className="py-4" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="user-state"
                        className="block text-sm font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Estado onde você trabalha (UF)
                      </label>
                      <select
                        id="user-state"
                        value={profile.stateUF}
                        onChange={(e) => onUpdateProfile({ stateUF: e.target.value })}
                        className="app-input mt-1.5 min-h-[52px] w-full rounded-2xl px-4 text-base font-medium"
                      >
                        <option value="">Selecione seu estado</option>
                        {BRAZIL_STATES.map((st) => (
                          <option key={st.uf} value={st.uf}>
                            {st.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="user-city"
                        className="block text-sm font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Cidade (opcional)
                      </label>
                      <input
                        id="user-city"
                        type="text"
                        placeholder="Ex.: São Paulo, Campinas"
                        value={profile.city}
                        onChange={(e) => onUpdateProfile({ city: e.target.value })}
                        className="app-input mt-1.5 min-h-[52px] w-full rounded-2xl px-4 text-base"
                      />
                    </div>
                  </div>

                  {profile.vehicle !== 'bicicleta' &&
                    profile.stateUF &&
                    !selectedStateInfo?.hasOfficialRodizio && (
                      <div className="mt-3 flex items-center justify-between gap-3">
                        <span className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                          Sua cidade tem rodízio por final de placa?
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={profile.customRodizioEnabled}
                          onClick={() =>
                            onUpdateProfile({
                              customRodizioEnabled: !profile.customRodizioEnabled,
                            })
                          }
                          className="min-h-[42px] rounded-xl px-3.5 py-1 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                          style={{
                            backgroundColor: profile.customRodizioEnabled
                              ? 'var(--info-soft)'
                              : 'var(--bg-surface-elevated)',
                            border: `1px solid ${
                              profile.customRodizioEnabled
                                ? 'var(--info-border)'
                                : 'var(--border-strong)'
                            }`,
                            color: profile.customRodizioEnabled
                              ? 'var(--info)'
                              : 'var(--text-secondary)',
                          }}
                        >
                          {profile.customRodizioEnabled ? 'Ativado' : 'Ativar aviso'}
                        </button>
                      </div>
                    )}
                </div>

                {/* License Plate Final Digit (for all motorized vehicles) */}
                {profile.vehicle !== 'bicicleta' && (
                  <div className="pt-4" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <label
                          htmlFor="plate-ending"
                          className="block text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          Final da placa (0 a 9)
                        </label>
                        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          {rodizioRequiredForPlate
                            ? 'Usado para o aviso automático de rodízio no topo do aplicativo.'
                            : 'Opcional no seu estado — fica salvo se você mudar de região.'}
                        </p>
                      </div>
                      {profile.plateEnding && (
                        <button
                          type="button"
                          onClick={() => onUpdateProfile({ plateEnding: '' })}
                          className="min-h-[36px] text-xs font-bold hover:underline shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          Limpar
                        </button>
                      )}
                    </div>

                    <div className="mt-2.5 grid grid-cols-5 gap-2 sm:grid-cols-10">
                      {PLATE_DIGITS.map((digit) => {
                        const active = profile.plateEnding === digit;
                        return (
                          <button
                            key={digit}
                            type="button"
                            onClick={() => onUpdateProfile({ plateEnding: digit })}
                            className="font-money flex min-h-[46px] items-center justify-center rounded-xl text-base font-bold transition-colors"
                            style={{
                              backgroundColor: active
                                ? 'var(--info)'
                                : 'var(--bg-input)',
                              color: active ? '#ffffff' : 'var(--text-primary)',
                              border: `1.5px solid ${
                                active ? 'var(--info)' : 'var(--border-strong)'
                              }`,
                            }}
                          >
                            {digit}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      id="plate-ending"
                      type="text"
                      maxLength={8}
                      placeholder="Ou digite a placa (ex.: ABC1D23) — salvamos só o último número"
                      value={profile.plateEnding}
                      onChange={(e) =>
                        onUpdateProfile({
                          plateEnding: extractPlateEnding(e.target.value),
                        })
                      }
                      className="app-input font-money mt-3 min-h-[48px] w-full rounded-xl px-4 text-sm"
                    />
                  </div>
                )}
                </>}
              </div>
            </section>

            {/* Live Rodízio Status Panel (ONLY shown when relevant for vehicle & state) */}
            {showRodizioPanel && (
              <section className="app-surface rounded-3xl p-5 sm:p-6 lg:col-span-5">
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Situação do rodízio
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Conferência automática para {formatDateBR(referenceDate)}
                </p>

                <div
                  className="mt-4 rounded-2xl p-4"
                  style={{
                    backgroundColor:
                      rodizio.tone === 'today' || rodizio.tone === 'soon'
                        ? 'var(--warning-soft)'
                        : rodizio.tone === 'setup'
                          ? 'var(--info-soft)'
                          : 'var(--success-soft)',
                    border: `1px solid ${
                      rodizio.tone === 'today' || rodizio.tone === 'soon'
                        ? 'var(--warning-border)'
                        : rodizio.tone === 'setup'
                          ? 'var(--info-border)'
                          : 'var(--success-border)'
                    }`,
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    {rodizio.tone === 'today' ? (
                      <AlertOctagon
                        size={20}
                        className="mt-0.5 shrink-0"
                        style={{ color: 'var(--warning)' }}
                        aria-hidden="true"
                      />
                    ) : rodizio.tone === 'soon' ? (
                      <AlertTriangle
                        size={20}
                        className="mt-0.5 shrink-0"
                        style={{ color: 'var(--warning)' }}
                        aria-hidden="true"
                      />
                    ) : rodizio.tone === 'setup' ? (
                      <Info
                        size={20}
                        className="mt-0.5 shrink-0"
                        style={{ color: 'var(--info)' }}
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckCircle2
                        size={20}
                        className="mt-0.5 shrink-0"
                        style={{ color: 'var(--success)' }}
                        aria-hidden="true"
                      />
                    )}
                    <div>
                      <p
                        className="text-sm font-bold"
                        style={{
                          color:
                            rodizio.tone === 'today' || rodizio.tone === 'soon'
                              ? 'var(--warning)'
                              : rodizio.tone === 'setup'
                                ? 'var(--info)'
                                : 'var(--success)',
                        }}
                      >
                        {rodizio.bannerTitle}
                      </p>
                      <p
                        className="mt-1 text-xs leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {rodizio.bannerSubtitle}
                      </p>
                    </div>
                  </div>
                </div>

                {rodizio.applies && (
                  <div className="mt-5">
                    <p className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                      Tabela padrão de rodízio (07h–10h e 17h–20h)
                    </p>
                    <div
                      className="mt-2 divide-y text-xs"
                      style={{
                        borderTop: '1px solid var(--border-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {[
                        { digits: '1 e 2', day: 'Segunda-feira', dow: 1 },
                        { digits: '3 e 4', day: 'Terça-feira', dow: 2 },
                        { digits: '5 e 6', day: 'Quarta-feira', dow: 3 },
                        { digits: '7 e 8', day: 'Quinta-feira', dow: 4 },
                        { digits: '9 e 0', day: 'Sexta-feira', dow: 5 },
                      ].map((row) => {
                        const isMine = rodizio.rodizioWeekday === row.dow;
                        return (
                          <div
                            key={row.dow}
                            className="flex items-center justify-between py-2.5"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: isMine ? 'var(--info)' : 'var(--text-secondary)',
                              fontWeight: isMine ? 700 : 500,
                            }}
                          >
                            <span>{row.day}</span>
                            <span className="font-money">
                              Final {row.digits}
                              {isMine ? ' · sua placa' : ''}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </motion.div>
      )}

      {/* ================= SUB-TAB 2: ROTINA E CAIXA ================= */}
      {subTab === 'routine' && (
        <motion.section
          key="user-routine"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface rounded-3xl p-5 sm:p-6"
        >
          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <div
              className="grid grid-cols-1 gap-5 py-5 sm:grid-cols-2 sm:items-start"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <MoneyInput
                id="default-expense"
                label={dailyExpenseTitle}
                hint="Usado para estimar os custos da meta diária e no atalho de Gastos de trabalho."
                value={defaultExpenseText}
                onChange={(raw, num) => {
                  setDefaultExpenseText(raw);
                  onUpdateProfile({ defaultDailyExpense: num });
                }}
                onBlur={handleDefaultExpenseBlur}
                placeholder="50,00"
                tone="expense"
                quickIncrements={[5, 10, 20, 50]}
                stepDecrement={5}
                allowZeroOnClear
              />

              <div className="space-y-4">
                <fieldset>
                  <legend className="text-sm font-bold">Folgas semanais</legend>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Marque os dias em que costuma folgar. Se sua rotina variar, você pode usar só as datas avulsas.
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {DAY_OFF_OPTIONS.map(({ value, label }) => {
                      const selected = profile.weeklyDaysOff.includes(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => onUpdateProfile({
                            weeklyDaysOff: selected
                              ? profile.weeklyDaysOff.filter((day) => day !== value)
                              : [...profile.weeklyDaysOff, value],
                          })}
                          className={(selected ? "app-btn-primary" : "app-btn-secondary") + " min-h-[42px] rounded-xl px-3 text-xs font-bold"}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>

                <div>
                  <label htmlFor="day-off-date" className="text-sm font-bold">Folgas em datas específicas</label>
                  <div className="mt-1.5 flex flex-wrap gap-2">
                    <input
                      id="day-off-date"
                      type="date"
                      value={dayOffDate}
                      onChange={(event) => setDayOffDate(event.target.value)}
                      className="app-input min-h-[46px] min-w-0 flex-1 rounded-xl px-3 text-sm"
                    />
                    <button
                      type="button"
                      className="app-btn-secondary min-h-[46px] rounded-xl px-3 text-xs font-bold"
                      disabled={!dayOffDate || profile.daysOffDates.includes(dayOffDate)}
                      onClick={() => {
                        onUpdateProfile({ daysOffDates: [...profile.daysOffDates, dayOffDate].sort() });
                        setDayOffDate('');
                      }}
                    >
                      Adicionar folga
                    </button>
                  </div>
                  {profile.daysOffDates.length > 0 && (
                    <ul className="mt-2 flex flex-wrap gap-2">
                      {profile.daysOffDates.map((date) => (
                        <li key={date}>
                          <button
                            type="button"
                            className="app-btn-secondary min-h-[40px] rounded-lg px-2 text-xs"
                            aria-label={"Remover folga de " + formatDateBR(date)}
                            onClick={() => onUpdateProfile({ daysOffDates: profile.daysOffDates.filter((day) => day !== date) })}
                          >
                            {formatDateBR(date)} ×
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="overdue-days"
                    className="block text-sm font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Dias para quitar contas atrasadas
                  </label>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    Em quantos dias você quer dividir contas já vencidas.
                  </p>
                  <input
                    id="overdue-days"
                    type="text"
                    inputMode="numeric"
                    value={overdueDays}
                    onChange={(e) => setOverdueDays(e.target.value.replace(/[^0-9]/g, ''))}
                    onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    onBlur={() => {
                      const days = overdueDays ? Math.max(1, Math.min(60, Number(overdueDays))) : profile.overdueRegularizationDays;
                      setOverdueDays(String(days));
                      onUpdateProfile({ overdueRegularizationDays: days });
                    }}
                    className="app-input font-money mt-1.5 min-h-[52px] w-full rounded-2xl px-4 text-lg font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Row 3: Horários de rua */}
            <div
              className="grid grid-cols-1 gap-4 pt-5 sm:grid-cols-3 sm:items-end"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <label
                  htmlFor="shift-start"
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Início do trabalho
                </label>
                <input
                  id="shift-start"
                  type="time"
                  value={profile.shiftStart}
                  onChange={(e) => onUpdateProfile({ shiftStart: e.target.value })}
                  className="app-input font-money mt-1.5 min-h-[52px] w-full rounded-2xl px-4 text-base font-semibold"
                />
              </div>

              <div>
                <label
                  htmlFor="shift-end"
                  className="block text-sm font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Fim do trabalho
                </label>
                <input
                  id="shift-end"
                  type="time"
                  value={profile.shiftEnd}
                  onChange={(e) => onUpdateProfile({ shiftEnd: e.target.value })}
                  className="app-input font-money mt-1.5 min-h-[52px] w-full rounded-2xl px-4 text-base font-semibold"
                />
              </div>

              <div
                className="flex min-h-[52px] items-center justify-between rounded-2xl px-4"
                style={{
                  backgroundColor: 'var(--bg-surface-elevated)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Horas de trabalho por dia
                </span>
                <span
                  className="font-money text-base font-extrabold"
                  style={{ color: 'var(--accent)' }}
                >
                  {formatHoursBR(shiftHours)}
                </span>
              </div>
            </div>
            {shiftHours > 12 && (
              <p className="mt-4 flex gap-2 rounded-xl px-3 py-2.5 text-xs leading-relaxed" style={{ backgroundColor: 'var(--warning-soft)', color: 'var(--warning)' }}>
                <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
                Trabalhar mais de 12 horas por dia com frequência pode afetar sua saúde e sua atenção no trânsito. Faça pausas ao longo do turno e reserve tempo para descansar.
              </p>
            )}
            <ShiftReminderSettings
              profile={profile}
              onUpdateProfile={onUpdateProfile}
              variant="embedded"
            />
          </div>
        </motion.section>
      )}
      </div>
    </div>
  );
}

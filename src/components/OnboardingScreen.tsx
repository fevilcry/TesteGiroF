import { useMemo, useRef, useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Info,
  MapPin,
  RotateCcw,
  ShieldCheck,
  Target,
} from 'lucide-react';
import type {
  UserProfile,
  VehicleType,
  WorkPlatform,
} from '../types/app';
import { DAY_OFF_OPTIONS, getTodayISO } from '../utils/format';
import {
  DEFAULT_EXPENSE_BY_VEHICLE,
  getPlatformsForVehicle,
  sanitizePlatformsForVehicle,
  VEHICLE_ORDER,
} from '../utils/platforms';
import {
  BRAZIL_STATES,
  evaluateRodizio,
  extractPlateEnding,
  isRodizioRequiredForProfile,
  VEHICLE_LABELS,
} from '../utils/rodizio';
import { EntryStepBar } from './EntryStepBar';
import { MoneyInput, formatMoneyForInput } from './MoneyInput';
import { PageHeaderBand } from './PageHeaderBand';
import { ReminderOptInChoice } from './ReminderOptInChoice';
import { WorkAreaFields } from './WorkAreaFields';
import { getDefaultDailyCloseTime, isValidTimeHHMM } from '../utils/shiftReminders';
import { usesVehicleTools } from '../utils/workAreas';
import { VehicleIcon } from './VehicleIcon';

interface OnboardingScreenProps {
  profile: UserProfile;
  referenceDate: string;
  activeAccessLabel?: string;
  onComplete: (patch: Partial<UserProfile>) => void;
}

const PLATE_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];

const VEHICLE_HELPERS: Record<VehicleType, string> = {
  carro: 'Uber, 99, inDrive, particular',
  moto: 'iFood, Rappi, Uber, 99',
  bicicleta: 'Entregas · sem placa e rodízio',
  caminhao: 'Fretes, Lalamove, particular',
};

const DAY_OFF_SHORT_LABELS: Record<string, string> = {
  '0': 'Domingo',
  '1': 'Segunda',
  '2': 'Terça',
  '3': 'Quarta',
  '4': 'Quinta',
  '5': 'Sexta',
  '6': 'Sábado',
  none: 'Sem dia fixo',
};

export function OnboardingScreen({
  profile,
  referenceDate,
  activeAccessLabel,
  onComplete,
}: OnboardingScreenProps) {
  const [monthlySavingsGoal, setMonthlySavingsGoal] = useState<number>(
    profile.monthlySavingsGoal > 0 ? profile.monthlySavingsGoal : 0
  );
  const [monthlyGoalText, setMonthlyGoalText] = useState<string>(() =>
    formatMoneyForInput(profile.monthlySavingsGoal)
  );
  const [workArea, setWorkArea] = useState(profile.workArea ?? 'road');
  const [vehicleToolsEnabled, setVehicleToolsEnabled] = useState(() => usesVehicleTools(profile));
  const [vehicle, setVehicle] = useState<VehicleType>(profile.vehicle || 'carro');
  const [platforms, setPlatforms] = useState<WorkPlatform[]>(() =>
    sanitizePlatformsForVehicle(profile.vehicle || 'carro', profile.platforms)
  );
  const [stateUF, setStateUF] = useState(profile.stateUF || '');
  const [city, setCity] = useState(profile.city || '');
  const [customRodizioEnabled, setCustomRodizioEnabled] = useState(
    profile.customRodizioEnabled
  );
  const [plateEnding, setPlateEnding] = useState(
    profile.vehicle === 'bicicleta' ? '' : profile.plateEnding || ''
  );
  const [weeklyDaysOff, setWeeklyDaysOff] = useState(profile.weeklyDaysOff);
  const [shiftStart, setShiftStart] = useState(profile.shiftStart || '08:00');
  const [shiftEnd, setShiftEnd] = useState(profile.shiftEnd || '17:00');
  const [remindersOptIn, setRemindersOptIn] = useState(profile.remindersOptIn ?? (profile.onboardingCompleted ? [profile.workStartReminderEnabled, profile.mealReminderEnabled, profile.dailyCloseReminderEnabled].some((enabled) => enabled ?? true) : false));
  const [workStartReminderEnabled, setWorkStartReminderEnabled] = useState(profile.workStartReminderEnabled ?? true);
  const [mealReminderEnabled, setMealReminderEnabled] = useState(profile.mealReminderEnabled ?? true);
  const [dailyCloseReminderEnabled, setDailyCloseReminderEnabled] = useState<boolean>(
    profile.dailyCloseReminderEnabled ?? true
  );
  const [dailyCloseReminderTime, setDailyCloseReminderTime] = useState<string>(() =>
    getDefaultDailyCloseTime(profile)
  );
  const [dailyCloseTimeTouched, setDailyCloseTimeTouched] = useState<boolean>(
    isValidTimeHHMM(profile.dailyCloseReminderTime)
  );
  const [attemptedSubmit, setAttemptedSubmit] = useState(false);

  const monthlyGoalSectionRef = useRef<HTMLDivElement | null>(null);

  const availablePlatforms = useMemo(() => getPlatformsForVehicle(vehicle), [vehicle]);
  const selectedStateInfo = useMemo(
    () => BRAZIL_STATES.find((s) => s.uf === stateUF),
    [stateUF]
  );

  const needsPlateForRodizio = useMemo(
    () => isRodizioRequiredForProfile(vehicle, stateUF, customRodizioEnabled),
    [vehicle, stateUF, customRodizioEnabled]
  );

  const previewProfile: UserProfile = useMemo(
    () => ({
      ...profile,
      monthlySavingsGoal,
      workArea,
      vehicleToolsEnabled,
      vehicle,
      platforms,
      stateUF,
      city: city.trim(),
      plateEnding: vehicle === 'bicicleta' ? '' : plateEnding,
      customRodizioEnabled: vehicle === 'bicicleta' ? false : customRodizioEnabled,
      weeklyDaysOff,
    }),
    [profile, monthlySavingsGoal, workArea, vehicleToolsEnabled, vehicle, platforms, stateUF, city, plateEnding, customRodizioEnabled, weeklyDaysOff]
  );

  const previewRodizio = useMemo(
    () => evaluateRodizio(previewProfile, referenceDate || getTodayISO()),
    [previewProfile, referenceDate]
  );

  const missingItems = useMemo(() => {
    const items: { key: 'monthlySavingsGoal'; label: string }[] = [];
    if (!(monthlySavingsGoal > 0)) {
      items.push({ key: 'monthlySavingsGoal', label: 'Sua meta mensal' });
    }
    return items;
  }, [monthlySavingsGoal]);

  const totalRequiredSteps = 1;
  const completedRequiredSteps = totalRequiredSteps - missingItems.length;
  const isReady = missingItems.length === 0;
  const hasAnyPrefilled = Boolean(
    monthlySavingsGoal > 0 || platforms.length > 0 || stateUF || city.trim() || plateEnding
  );

  const handleSelectVehicle = (nextVehicle: VehicleType) => {
    setVehicle(nextVehicle);
    setPlatforms((prev) => sanitizePlatformsForVehicle(nextVehicle, prev));
    if (nextVehicle === 'bicicleta') {
      setPlateEnding('');
      setCustomRodizioEnabled(false);
    }
  };

  const handleTogglePlatform = (plat: WorkPlatform) => {
    setPlatforms((prev) =>
      prev.includes(plat) ? prev.filter((p) => p !== plat) : [...prev, plat]
    );
  };

  const handleClearForm = () => {
    setMonthlySavingsGoal(0);
    setMonthlyGoalText('');
    setWorkArea('road');
    setVehicleToolsEnabled(true);
    setVehicle('carro');
    setPlatforms([]);
    setStateUF('');
    setCity('');
    setCustomRodizioEnabled(false);
    setPlateEnding('');
    setWeeklyDaysOff([0]);
    setShiftStart('08:00');
    setShiftEnd('17:00');
    setRemindersOptIn(false);
    setWorkStartReminderEnabled(true);
    setMealReminderEnabled(true);
    setDailyCloseReminderEnabled(true);
    setDailyCloseReminderTime('18:00');
    setDailyCloseTimeTouched(false);
    setAttemptedSubmit(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setAttemptedSubmit(true);

    if (missingItems.length > 0) {
      monthlyGoalSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const updatedExpense =
      vehicleToolsEnabled && profile.vehicle !== vehicle
        ? DEFAULT_EXPENSE_BY_VEHICLE[vehicle]
        : profile.defaultDailyExpense;

    const safeShiftStart = isValidTimeHHMM(shiftStart) ? shiftStart : '08:00';
    const safeShiftEnd = isValidTimeHHMM(shiftEnd) ? shiftEnd : '17:00';
    const safeCloseTime = isValidTimeHHMM(dailyCloseReminderTime)
      ? dailyCloseReminderTime
      : safeShiftEnd || '18:00';

    onComplete({
      onboardingCompleted: true,
      monthlySavingsGoal,
      workArea,
      vehicleToolsEnabled,
      vehicle,
      platforms,
      stateUF,
      city: city.trim(),
      plateEnding: vehicle === 'bicicleta' ? '' : plateEnding,
      customRodizioEnabled: vehicle === 'bicicleta' ? false : customRodizioEnabled,
      weeklyDaysOff,
      shiftStart: safeShiftStart,
      shiftEnd: safeShiftEnd,
      remindersOptIn,
      workStartReminderEnabled,
      mealReminderEnabled,
      dailyCloseReminderEnabled,
      dailyCloseReminderTime: safeCloseTime,
      defaultDailyExpense: updatedExpense,
    });
  };

  const missingKeys = new Set(missingItems.map((m) => m.key));

  return (
    <div
      className="min-h-screen pb-10 transition-colors duration-150"
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
    >
      <PageHeaderBand
        kicker="Etapa 3 de 3 · Seu perfil de trabalho"
        title="Configure seu perfil"
        belowContent={
          <div className="space-y-3">
            <EntryStepBar currentStep={3} variant="on-hero" />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p
                className="max-w-2xl text-sm leading-relaxed sm:text-base"
                style={{ color: 'var(--hero-fg-muted)' }}
              >
                Defina sua meta mensal e escolha seu ramo de atuação. As metas usam sua rotina de trabalho.
              </p>
              <span
                className="font-money text-xs sm:text-sm font-bold whitespace-nowrap"
                style={{ color: 'var(--hero-fg)' }}
              >
                {completedRequiredSteps} de {totalRequiredSteps} essenciais prontos
                {activeAccessLabel ? ` · ${activeAccessLabel}` : ''}
              </span>
            </div>
          </div>
        }
      />

      <form
        onSubmit={handleSubmit}
        noValidate
        className="mx-auto -mt-11 w-full max-w-3xl space-y-5 px-4 sm:-mt-14 sm:px-6"
      >
        {/* Top helper bar if user is re-doing onboarding */}
        {hasAnyPrefilled && (
          <div className="app-surface-lift flex flex-wrap items-center justify-between gap-3 rounded-[22px] px-4 py-3.5 sm:px-5">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              <ShieldCheck size={18} style={{ color: 'var(--accent)' }} className="shrink-0" aria-hidden="true" />
              <span>Confirme ou atualize seus dados abaixo para entrar no aplicativo.</span>
            </div>
            <button
              type="button"
              onClick={handleClearForm}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold whitespace-nowrap transition-opacity hover:opacity-80"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-strong)',
              }}
            >
              <RotateCcw size={13} aria-hidden="true" />
              Limpar campos
            </button>
          </div>
        )}

        {/* 1. Meta mensal (obrigatória) */}
        <motion.section
          ref={monthlyGoalSectionRef}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="app-surface-lift rounded-[24px] p-5 sm:p-6"
          style={{
            borderColor:
              attemptedSubmit && missingKeys.has('monthlySavingsGoal')
                ? 'var(--danger)'
                : undefined,
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="font-money flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
                style={{
                  backgroundColor: monthlySavingsGoal > 0 ? 'var(--accent)' : 'var(--accent-soft)',
                  color: monthlySavingsGoal > 0 ? 'var(--accent-fg)' : 'var(--accent)',
                }}
              >
                {monthlySavingsGoal > 0 ? <Check size={16} strokeWidth={2.8} /> : '1'}
              </span>
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Qual é a sua meta mensal?
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Quanto você quer ter livre no fim do mês, depois de pagar as contas. Esse valor entra no cálculo da sua meta diária.
                </p>
              </div>
            </div>
            <Target
              size={20}
              className="mt-1 shrink-0"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
          </div>

          <div className="mt-4">
            <MoneyInput
              id="onboarding-monthly-goal"
              label="Meta mensal (obrigatória)"
              value={monthlyGoalText}
              onChange={(text, amount) => {
                setMonthlyGoalText(text);
                setMonthlySavingsGoal(amount);
              }}
              onBlur={() => setMonthlyGoalText(formatMoneyForInput(monthlySavingsGoal))}
              required
              tone="positive"
              quickIncrements={[100, 500, 1000]}
              stepDecrement={100}
            />
          </div>

          {attemptedSubmit && missingKeys.has('monthlySavingsGoal') && (
            <p
              role="alert"
              className="mt-2.5 flex items-center gap-1.5 text-sm font-bold"
              style={{ color: 'var(--danger)' }}
            >
              <AlertTriangle size={16} aria-hidden="true" />
              Informe sua meta mensal para continuar.
            </p>
          )}
        </motion.section>

        
        <section className="app-surface rounded-3xl p-5 sm:p-6">
          <WorkAreaFields area={workArea} vehicleTools={vehicleToolsEnabled}
            onAreaChange={(area) => { if (area !== workArea) { setWorkArea(area); setVehicleToolsEnabled(area === 'road'); } }}
            onVehicleToolsChange={setVehicleToolsEnabled} />
        </section>

        {vehicleToolsEnabled && <>
        {/* 2. Tipo de veículo */}
        <section className="app-surface rounded-[24px] p-5 sm:p-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="font-money flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-fg)',
              }}
            >
              <Check size={16} strokeWidth={2.8} />
            </span>
            <div>
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Qual veículo você usa para trabalhar?
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                Toque em uma opção. Os aplicativos e o rodízio se ajustam sozinhos.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {VEHICLE_ORDER.map((veh) => {
              const selected = vehicle === veh;
              return (
                <button
                  key={veh}
                  type="button"
                  onClick={() => handleSelectVehicle(veh)}
                  aria-pressed={selected}
                  className="flex min-h-[96px] flex-col items-center justify-center gap-1.5 rounded-2xl p-3 text-center transition-all active:scale-[0.98]"
                  style={{
                    backgroundColor: selected ? 'var(--accent)' : 'var(--bg-input)',
                    color: selected ? 'var(--accent-fg)' : 'var(--text-primary)',
                    border: `2px solid ${selected ? 'var(--accent)' : 'var(--border-strong)'}`,
                  }}
                >
                  <VehicleIcon vehicle={veh} size={26} />
                  <span className="text-base font-extrabold">{VEHICLE_LABELS[veh]}</span>
                  <span
                    className="text-[11px] leading-tight"
                    style={{
                      color: selected ? 'var(--accent-fg)' : 'var(--text-muted)',
                      opacity: selected ? 0.92 : 1,
                    }}
                  >
                    {VEHICLE_HELPERS[veh]}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Aplicativos / modalidades onde roda */}
        <section

          className="app-surface rounded-[24px] p-5 sm:p-6"
        >
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="font-money flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
              style={{
                backgroundColor:
                  platforms.length > 0 ? 'var(--accent)' : 'var(--accent-soft)',
                color: platforms.length > 0 ? 'var(--accent-fg)' : 'var(--accent)',
              }}
            >
              {platforms.length > 0 ? <Check size={16} strokeWidth={2.8} /> : '3'}
            </span>
            <div>
              <h2
                className="text-base font-bold sm:text-lg"
                style={{ color: 'var(--text-primary)' }}
              >
                Onde você roda de {VEHICLE_LABELS[vehicle]}?
              </h2>
              <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                Opcional. Marque os aplicativos que você usa.
              </p>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2.5">
            {availablePlatforms.map((plat) => {
              const selected = platforms.includes(plat);
              return (
                <button
                  key={plat}
                  type="button"
                  onClick={() => handleTogglePlatform(plat)}
                  aria-pressed={selected}
                  className="inline-flex min-h-[52px] items-center gap-2 rounded-2xl px-4 text-base font-bold transition-all active:scale-[0.98] whitespace-nowrap"
                  style={{
                    backgroundColor: selected ? 'var(--info)' : 'var(--bg-input)',
                    color: selected ? '#ffffff' : 'var(--text-primary)',
                    border: `2px solid ${selected ? 'var(--info)' : 'var(--border-strong)'}`,
                  }}
                >
                  {selected && <Check size={17} strokeWidth={2.8} aria-hidden="true" />}
                  <span>{plat}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 4. Estado (UF), Cidade e Final da Placa (Rodízio) */}
        <section

          className="app-surface rounded-[24px] p-5 sm:p-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="font-money flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
                style={{
                  backgroundColor:
                    stateUF && (!needsPlateForRodizio || plateEnding)
                      ? 'var(--accent)'
                      : 'var(--accent-soft)',
                  color:
                    stateUF && (!needsPlateForRodizio || plateEnding)
                      ? 'var(--accent-fg)'
                      : 'var(--accent)',
                }}
              >
                {stateUF && (!needsPlateForRodizio || plateEnding) ? (
                  <Check size={16} strokeWidth={2.8} />
                ) : (
                  '4'
                )}
              </span>
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Estado, cidade e final da placa
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Usamos isso para avisar automaticamente no topo se hoje tem rodízio para você.
                </p>
              </div>
            </div>
            <MapPin
              size={20}
              className="mt-1 shrink-0"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="onboarding-state"
                className="block text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Estado onde você trabalha (opcional)
              </label>
              <select
                id="onboarding-state"
                value={stateUF}
                onChange={(e) => setStateUF(e.target.value)}

                className="app-input mt-1.5 min-h-[54px] w-full rounded-2xl px-4 text-base font-semibold"
              >
                <option value="">Toque para escolher o estado</option>
                {BRAZIL_STATES.map((st) => (
                  <option key={st.uf} value={st.uf}>
                    {st.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="onboarding-city"
                className="block text-sm font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                Cidade (opcional)
              </label>
              <input
                id="onboarding-city"
                type="text"
                placeholder="Ex.: São Paulo, Campinas, Rio"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="app-input mt-1.5 min-h-[54px] w-full rounded-2xl px-4 text-base"
              />
            </div>
          </div>

          {/* Custom municipal rodízio switch for states outside SP */}
          {vehicle !== 'bicicleta' && stateUF && !selectedStateInfo?.hasOfficialRodizio && (
            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--bg-surface-elevated)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Sua cidade tem rodízio por final de placa?
                </p>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Ative se o trânsito local restringe a placa em dias da semana.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCustomRodizioEnabled(false)}
                  aria-pressed={!customRodizioEnabled}
                  className="min-h-[44px] rounded-xl px-4 text-sm font-bold transition-colors"
                  style={{
                    backgroundColor: !customRodizioEnabled
                      ? 'var(--info)'
                      : 'var(--bg-input)',
                    color: !customRodizioEnabled ? '#ffffff' : 'var(--text-secondary)',
                    border: `1.5px solid ${
                      !customRodizioEnabled ? 'var(--info)' : 'var(--border-strong)'
                    }`,
                  }}
                >
                  Não
                </button>
                <button
                  type="button"
                  onClick={() => setCustomRodizioEnabled(true)}
                  aria-pressed={customRodizioEnabled}
                  className="min-h-[44px] rounded-xl px-4 text-sm font-bold transition-colors"
                  style={{
                    backgroundColor: customRodizioEnabled
                      ? 'var(--info)'
                      : 'var(--bg-input)',
                    color: customRodizioEnabled ? '#ffffff' : 'var(--text-secondary)',
                    border: `1.5px solid ${
                      customRodizioEnabled ? 'var(--info)' : 'var(--border-strong)'
                    }`,
                  }}
                >
                  Sim
                </button>
              </div>
            </div>
          )}

          {/* License Plate Ending (shown for motorized vehicles; hidden for Bike) */}
          {vehicle === 'bicicleta' ? (
            <div
              className="mt-4 flex items-center gap-3 rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--success-soft)',
                border: '1px solid var(--success-border)',
              }}
            >
              <CheckCircle2
                size={21}
                className="shrink-0"
                style={{ color: 'var(--success)' }}
                aria-hidden="true"
              />
              <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                Bicicleta não usa placa e não tem rodízio. Pode seguir tranquilo!
              </p>
            </div>
          ) : (
            <div

              className="mt-5 pt-4"
              style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <label
                    htmlFor="onboarding-plate"
                    className="block text-sm font-bold sm:text-base"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Final da placa do seu {VEHICLE_LABELS[vehicle].toLowerCase()} (0 a 9)
                  </label>
                  <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                    {needsPlateForRodizio
                      ? 'Informe o final da placa para receber os avisos de rodízio.'
                      : 'Opcional no seu estado — toque no último número se quiser deixar salvo.'}
                  </p>
                </div>
                {plateEnding && (
                  <button
                    type="button"
                    onClick={() => setPlateEnding('')}
                    className="min-h-[38px] text-xs font-bold hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Limpar número
                  </button>
                )}
              </div>

              <div className="mt-3 grid grid-cols-5 gap-2 sm:grid-cols-10">
                {PLATE_DIGITS.map((digit) => {
                  const active = plateEnding === digit;
                  return (
                    <button
                      key={digit}
                      type="button"
                      onClick={() => setPlateEnding(digit)}
                      aria-pressed={active}
                      className="font-money flex min-h-[52px] items-center justify-center rounded-xl text-lg font-extrabold transition-all active:scale-[0.96]"
                      style={{
                        backgroundColor: active ? 'var(--info)' : 'var(--bg-input)',
                        color: active ? '#ffffff' : 'var(--text-primary)',
                        border: `2px solid ${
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
                id="onboarding-plate"
                type="text"
                maxLength={8}
                placeholder="Ou digite a placa completa (ex.: ABC1D23) — salvamos só o final"
                value={plateEnding}
                onChange={(e) => setPlateEnding(extractPlateEnding(e.target.value))}
                className="app-input font-money mt-3 min-h-[50px] w-full rounded-xl px-4 text-sm"
              />
            </div>
          )}

          {/* Live Rodízio Preview Box */}
          {stateUF && (
            <div
              className="mt-4 flex items-start gap-3 rounded-2xl p-4"
              style={{
                backgroundColor:
                  previewRodizio.tone === 'today' || previewRodizio.tone === 'soon'
                    ? 'var(--warning-soft)'
                    : previewRodizio.tone === 'setup'
                      ? 'var(--info-soft)'
                      : 'var(--success-soft)',
                border: `1px solid ${
                  previewRodizio.tone === 'today' || previewRodizio.tone === 'soon'
                    ? 'var(--warning-border)'
                    : previewRodizio.tone === 'setup'
                      ? 'var(--info-border)'
                      : 'var(--success-border)'
                }`,
              }}
            >
              {previewRodizio.tone === 'today' ? (
                <AlertOctagon
                  size={20}
                  className="mt-0.5 shrink-0"
                  style={{ color: 'var(--warning)' }}
                  aria-hidden="true"
                />
              ) : previewRodizio.tone === 'soon' ? (
                <AlertTriangle
                  size={20}
                  className="mt-0.5 shrink-0"
                  style={{ color: 'var(--warning)' }}
                  aria-hidden="true"
                />
              ) : previewRodizio.tone === 'setup' ? (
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
              <div className="min-w-0">
                <p
                  className="text-xs font-bold"
                  style={{ color: 'var(--text-muted)' }}
                >
                  Prévia do aviso no topo do app:
                </p>
                <p
                  className="mt-0.5 text-sm font-bold leading-snug"
                  style={{
                    color:
                      previewRodizio.tone === 'today' || previewRodizio.tone === 'soon'
                        ? 'var(--warning)'
                        : previewRodizio.tone === 'setup'
                          ? 'var(--info)'
                          : 'var(--success)',
                  }}
                >
                  {previewRodizio.bannerTitle}
                </p>
                <p
                  className="mt-0.5 text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {previewRodizio.bannerSubtitle}
                </p>
              </div>
            </div>
          )}
        </section>

        </>}

        {/* 5. Rotina básica: Dia de folga e horário de trabalho */}
        <section className="app-surface rounded-[24px] p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="font-money flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-fg)',
                }}
              >
                <Check size={16} strokeWidth={2.8} />
              </span>
              <div>
                <h2
                  className="text-base font-bold sm:text-lg"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Sua rotina de trabalho
                </h2>
                <p className="text-xs sm:text-sm" style={{ color: 'var(--text-muted)' }}>
                  Informe seus dias de folga e o horário médio do turno para calcular sua meta por dia e por hora.
                </p>
              </div>
            </div>
            <Calendar
              size={20}
              className="mt-1 shrink-0"
              style={{ color: 'var(--text-muted)' }}
              aria-hidden="true"
            />
          </div>

          <p
            className="mt-4 text-sm font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            Folgas semanais (opcional)
          </p>

          <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {DAY_OFF_OPTIONS.map((opt) => {
              const selected = weeklyDaysOff.includes(opt.value);
              const shortLabel = DAY_OFF_SHORT_LABELS[String(opt.value)] || opt.label;
              return (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setWeeklyDaysOff((days) => selected ? days.filter((day) => day !== opt.value) : [...days, opt.value])}
                  aria-pressed={selected}
                  className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-2xl px-3 text-sm font-bold transition-all active:scale-[0.98] whitespace-nowrap"
                  style={{
                    backgroundColor: selected ? 'var(--accent)' : 'var(--bg-input)',
                    color: selected ? 'var(--accent-fg)' : 'var(--text-primary)',
                    border: `2px solid ${selected ? 'var(--accent)' : 'var(--border-strong)'}`,
                  }}
                >
                  {selected && <Check size={16} strokeWidth={2.8} aria-hidden="true" />}
                  <span>{shortLabel}</span>
                </button>
              );
            })}
          </div>

          <div
            className="mt-5 grid grid-cols-2 gap-3 pt-4"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <div>
              <label
                htmlFor="onboarding-shift-start"
                className="block text-xs font-bold sm:text-sm"
                style={{ color: 'var(--text-primary)' }}
              >
                Início do turno
              </label>
              <input
                id="onboarding-shift-start"
                type="time"
                value={shiftStart}
                onChange={(e) => setShiftStart(e.target.value)}
                className="app-input font-money mt-1.5 min-h-[52px] w-full rounded-2xl px-3.5 text-base font-bold"
              />
            </div>
            <div>
              <label
                htmlFor="onboarding-shift-end"
                className="block text-xs font-bold sm:text-sm"
                style={{ color: 'var(--text-primary)' }}
              >
                Fim do turno
              </label>
              <input
                id="onboarding-shift-end"
                type="time"
                value={shiftEnd}
                onChange={(e) => {
                  setShiftEnd(e.target.value);
                  if (!dailyCloseTimeTouched && isValidTimeHHMM(e.target.value)) {
                    setDailyCloseReminderTime(e.target.value);
                  }
                }}
                className="app-input font-money mt-1.5 min-h-[52px] w-full rounded-2xl px-3.5 text-base font-bold"
              />
            </div>
          </div>
        </section>

        <section className="app-surface space-y-4 rounded-3xl p-5 sm:p-6">
          <ReminderOptInChoice enabled={remindersOptIn} onChange={setRemindersOptIn} />
          {remindersOptIn && (
            <div className="space-y-2">
              {[
                { label: 'Preparação para o trabalho', checked: workStartReminderEnabled, update: setWorkStartReminderEnabled },
                { label: 'Pausas para água e alimentação', checked: mealReminderEnabled, update: setMealReminderEnabled },
                { label: 'Anotar ganhos e gastos', checked: dailyCloseReminderEnabled, update: setDailyCloseReminderEnabled },
              ].map(({ label, checked, update }) => (
                <label key={label} className="app-surface-elevated flex min-h-12 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold">
                  <input type="checkbox" checked={checked} onChange={(e) => update(e.target.checked)}
                    className="size-5 shrink-0" style={{ accentColor: 'var(--accent)' }} />
                  {label}
                </label>
              ))}
              {dailyCloseReminderEnabled && (
                <label className="block pt-2 text-sm font-semibold">
                  Horário para anotar ganhos e gastos
                  <input type="time" value={dailyCloseReminderTime}
                    onChange={(e) => {
                      if (isValidTimeHHMM(e.target.value)) {
                        setDailyCloseTimeTouched(true);
                        setDailyCloseReminderTime(e.target.value);
                      }
                    }}
                    className="app-input font-money mt-2 min-h-12 w-full max-w-xs rounded-xl px-3" />
                </label>
              )}
            </div>
          )}
        </section>

        {/* Final Submit Card */}
        <section className="app-surface-lift rounded-[24px] p-5 sm:p-6">
          {attemptedSubmit && !isReady && (
            <div
              role="alert"
              className="mb-4 rounded-2xl p-4"
              style={{
                backgroundColor: 'var(--danger-soft)',
                border: '1px solid var(--danger-border)',
              }}
            >
              <p className="text-sm font-bold" style={{ color: 'var(--danger)' }}>
                Falta preencher para liberar o aplicativo:
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-sm" style={{ color: 'var(--text-primary)' }}>
                {missingItems.map((item) => (
                  <li key={item.key}>{item.label}</li>
                ))}
              </ul>
            </div>
          )}

          {isReady && (
            <div
              className="mb-4 flex items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--success-soft)',
                border: '1px solid var(--success-border)',
                color: 'var(--success)',
              }}
            >
              <CheckCircle2 size={20} className="shrink-0" aria-hidden="true" />
              <span>Tudo preenchido! Toque no botão verde abaixo para liberar o aplicativo.</span>
            </div>
          )}

          <button
            type="submit"
            className="app-btn-primary flex min-h-[58px] w-full items-center justify-center gap-2.5 rounded-2xl px-6 text-base font-extrabold sm:text-lg whitespace-nowrap"
          >
            <span>Concluir e liberar aplicativo</span>
            <ArrowRight size={20} strokeWidth={2.5} aria-hidden="true" />
          </button>

          <p
            className="mt-3 text-center text-xs sm:text-sm"
            style={{ color: 'var(--text-muted)' }}
          >
            Fique tranquilo: você pode editar qualquer informação depois na aba Usuário.
          </p>
        </section>
      </form>
    </div>
  );
}

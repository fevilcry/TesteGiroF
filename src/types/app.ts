export type TabId = 'overview' | 'launch' | 'user' | 'settings' | 'help';

export type OverviewSubTab = 'summary' | 'reports' | 'goals';

export type LaunchSubTab = 'deliveries' | 'extras' | 'bills' | 'import';

export type UserSubTab = 'profile' | 'routine';

export type SettingsSubTab = 'screen' | 'backup' | 'plan';

export type HelpSubTab = 'start' | 'glossary';

export type ResolvedThemeId = 'high-contrast-dark' | 'clean-light' | 'asphalt-amber';

export type ThemeId = 'system' | ResolvedThemeId;

export type VehicleType = 'carro' | 'moto' | 'bicicleta' | 'caminhao';
export type WorkArea = 'road' | 'services' | 'business';

export type WorkPlatform =
  | 'Uber'
  | '99'
  | 'inDrive'
  | 'Lalamove'
  | 'iFood'
  | 'Rappi'
  | 'Keeta'
  | 'Particular'
  | 'Outros';

export type RecurrenceFrequency = 'none' | 'weekly' | 'biweekly' | 'monthly';

export interface RecurrenceRule {
  frequency: RecurrenceFrequency;
  active: boolean;
  occurrences?: number; // Remaining or planned total count when limited
  endDate?: string; // Optional YYYY-MM-DD limit
  seriesId?: string;
}

export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type ExpenseCategory =
  | 'Estoque e insumos'
  | 'Ferramentas e serviços'
  | 'Taxas e comissões'
  | 'Gasto de trabalho'
  | 'Combustível'
  | 'Alimentação'
  | 'Manutenção Moto/Carro'
  | 'Assinaturas'
  | 'Lazer'
  | 'Pessoal'
  | 'Outros';

export type BillStatus = 'pending' | 'paid';

export type PlanTier = 'trial' | 'weekly' | 'monthly' | 'quarterly' | 'annual';

export type SubscriptionStatus = 'trial' | 'active' | 'expired';

export interface DeliveryEntry {
  id: string;
  date: string; // YYYY-MM-DD
  gross: number;
  dailyExpense: number;
  isDayTotal?: boolean;
  platforms?: WorkPlatform[];
  recurrence?: RecurrenceRule;
  notes?: string;
}

export interface ExtraExpense {
  id: string;
  date: string; // YYYY-MM-DD
  description: string;
  category: ExpenseCategory;
  amount: number;
  recurrence?: RecurrenceRule;
  notes: string;
}

export interface FixedBill {
  id: string;
  name: string;
  amount: number;
  dueDate: string; // YYYY-MM-DD
  status: BillStatus;
  paidDate?: string; // YYYY-MM-DD
  recurrence?: RecurrenceRule;
  notes: string;
}

export interface UserProfile {
  workArea?: WorkArea;
  vehicleToolsEnabled?: boolean;
  onboardingCompleted: boolean;
  name: string;
  vehicle: VehicleType;
  platforms: WorkPlatform[];
  stateUF: string; // e.g. 'SP', 'RJ', ''
  city: string; // Optional city name for clearer rodízio display
  plateEnding: string; // '' or single digit '0'-'9'
  customRodizioEnabled: boolean;
  showWidgetOnHome: boolean;
  largeText: boolean;
  initialBalance: number;
  monthlySavingsGoal: number;
  initialBalanceDate: string; // YYYY-MM-DD
  simulatedDate: string; // YYYY-MM-DD or ''
  weeklyDaysOff: Weekday[];
  daysOffDates: string[];
  overdueRegularizationDays: number;
  defaultDailyExpense: number;
  shiftStart: string; // HH:MM
  shiftEnd: string; // HH:MM
  workStartReminderEnabled?: boolean;
  remindersOptIn?: boolean;
  mealReminderEnabled?: boolean;
  dailyCloseReminderEnabled?: boolean;
  dailyCloseReminderTime?: string; // HH:MM
}

export interface SubscriptionPaymentRecord {
  id: string;
  planTier: Exclude<PlanTier, 'trial'>;
  planLabel: string;
  amount: number;
  paidAt: string; // ISO string
  txid: string;
}

export interface SubscriptionState {
  status: SubscriptionStatus;
  planTier: PlanTier;
  validUntil: string; // YYYY-MM-DD
  lastPayments: SubscriptionPaymentRecord[];
}

export type AccessMode = 'none' | 'standard-trial' | 'creator-test' | 'licensed';

export interface AccessState {
  accountId?: string;
  transferred?: boolean;
  introCompleted: boolean;
  code: string;
  mode: AccessMode;
  deviceId: string;
  activatedAt: number | null;
  expiresAt: number | null;
  durationLabel: string;
}

export interface AppData {
  version: number;
  theme: ThemeId;
  access: AccessState;
  profile: UserProfile;
  deliveries: DeliveryEntry[];
  extraExpenses: ExtraExpense[];
  fixedBills: FixedBill[];
  subscription: SubscriptionState;
}

export interface ScheduleItem {
  bill: FixedBill;
  isOverdue: boolean;
  daysOverdue: number;
  effectiveDeadline: string; // YYYY-MM-DD
  cumulativeToPay: number;
  remainingToEarn: number;
  workingDaysRemaining: number;
  netDailyGoal: number;
  grossDailyGoal: number;
  hourlyGoal: number;
}

export interface FinancialSummary {
  referenceDate: string;
  hoursPerDay: number;
  currentBalance: number;
  deliveriesNetSinceBase: number;
  paidBillsSinceBase: number;
  extrasSinceBase: number;
  monthGross: number;
  monthNet: number;
  monthDailyExpenses: number;
  monthDeliveriesCount: number;
  monthExtrasTotal: number;
  monthExtrasByCategory: Record<ExpenseCategory, number>;
  weekStart: string;
  weekEnd: string;
  weekGross: number;
  weekNet: number;
  weekDaysWorked: number;
  pendingBillsTotal: number;
  pendingBillsCount: number;
  pendingMonthAndOverdueTotal: number;
  pendingMonthAndOverdueCount: number;
  overdueBillsTotal: number;
  overdueBillsCount: number;
  projectedFreeBalance: number;
  monthlySavingsGoal: number;
  averageDailyExpense: number;
  averageDailyExpenseSource: 'real' | 'default';
  averageDailyGross: number;
  workingDaysLeftInMonth: number;
  isDayOff: boolean;
  todayGrossEarned: number;
  todayNetEarned: number;
  todayGrossGoalForMonth: number;
  todayRemainingGrossForMonth: number;
  todayHourlyGoalForMonth: number;
  todayProgressPct: number;
  schedule: ScheduleItem[];
  nextUrgentItem: ScheduleItem | null;
  tightestGoalItem: ScheduleItem | null;
}

export interface AdviceItem {
  id: string;
  tone: 'danger' | 'warning' | 'success' | 'info';
  title: string;
  body: string;
  actionLabel?: string;
  actionTab?: TabId;
  actionSubTab?: LaunchSubTab | OverviewSubTab | UserSubTab | SettingsSubTab;
}

export interface PixCharge {
  txid: string;
  planTier: Exclude<PlanTier, 'trial'>;
  planName: string;
  daysAdded: number;
  amount: number;
  payload: string;
  createdAt: string;
  expiresAt: string;
}

export interface RodizioStatus {
  applies: boolean;
  isExempt: boolean;
  exemptReason?: string;
  needsState: boolean;
  needsPlate: boolean;
  isToday: boolean;
  isTomorrow: boolean;
  daysUntilNext: number | null; // 0 = today, 1 = tomorrow, 2..6 = upcoming days
  rodizioWeekday: number | null; // 1 (Mon) to 5 (Fri)
  rodizioDayLabel: string;
  hoursLabel: string;
  tone: 'today' | 'soon' | 'free' | 'setup';
  bannerTitle: string;
  bannerSubtitle: string;
  headline: string;
  detail: string;
}

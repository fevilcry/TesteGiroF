import type {
  AdviceItem,
  AppData,
  ExpenseCategory,
  FinancialSummary,
  RodizioStatus,
  ScheduleItem,
} from '../types/app';
import { getCountedDeliveries } from './deliveryTotals';
import { usesVehicleTools } from './workAreas';
import {
  addDays,
  calculateShiftHours,
  countWorkingDays,
  diffDays,
  EXPENSE_CATEGORIES,
  formatBRL,
  formatShortDateBR,
  getEndOfMonthISO,
  getTodayISO,
  getWeekRangeMondayToSunday,
  isSameMonth,
  parseISODate,
} from './format';

export function computeFinancialSummary(data: AppData, asOf = getTodayISO()): FinancialSummary {
  const { profile, fixedBills } = data;
  const deliveries = getCountedDeliveries(data.deliveries);
  const workExpenses = data.extraExpenses.filter((e) => e.category === 'Gasto de trabalho');
  const extraExpenses = data.extraExpenses.filter((e) => e.category !== 'Gasto de trabalho');
  const referenceDate = profile.simulatedDate || asOf;
  const baseDate = profile.initialBalanceDate || referenceDate;
  const hoursPerDay = calculateShiftHours(profile.shiftStart, profile.shiftEnd);

  const isWithinCalcWindow = (dateIso: string) =>
    profile.simulatedDate ? dateIso <= referenceDate : true;
  const workCosts = (matches: (date: string) => boolean) => workExpenses
    .filter((e) => matches(e.date) && isWithinCalcWindow(e.date))
    .reduce((sum, e) => sum + e.amount, 0);

  const deliveriesSinceBase = deliveries.filter(
    (d) => d.date >= baseDate && isWithinCalcWindow(d.date)
  );
  const deliveriesNetSinceBase = deliveriesSinceBase.reduce(
    (acc, d) => acc + (d.gross - d.dailyExpense),
    0
  ) - workCosts((date) => date >= baseDate);

  const paidBillsSinceBase = fixedBills
    .filter((b) => {
      if (b.status !== 'paid') return false;
      const effectivePaidDate = b.paidDate || b.dueDate;
      return effectivePaidDate >= baseDate && isWithinCalcWindow(effectivePaidDate);
    })
    .reduce((acc, b) => acc + b.amount, 0);

  const extrasSinceBase = extraExpenses
    .filter((e) => e.date >= baseDate && isWithinCalcWindow(e.date))
    .reduce((acc, e) => acc + e.amount, 0);

  const currentBalance =
    profile.initialBalance + deliveriesNetSinceBase - paidBillsSinceBase - extrasSinceBase;

  const monthDeliveries = deliveries.filter(
    (d) => isSameMonth(d.date, referenceDate) && isWithinCalcWindow(d.date)
  );
  const monthGross = monthDeliveries.reduce((acc, d) => acc + d.gross, 0);
  const monthDailyExpenses = monthDeliveries.reduce((acc, d) => acc + d.dailyExpense, 0)
    + workCosts((date) => isSameMonth(date, referenceDate));
  const monthNet = monthGross - monthDailyExpenses;

  const monthExtrasList = extraExpenses.filter(
    (e) => isSameMonth(e.date, referenceDate) && isWithinCalcWindow(e.date)
  );
  const monthExtrasTotal = monthExtrasList.reduce((acc, e) => acc + e.amount, 0);

  const monthExtrasByCategory = EXPENSE_CATEGORIES.reduce((acc, cat) => {
    acc[cat] = 0;
    return acc;
  }, {} as Record<ExpenseCategory, number>);

  for (const exp of monthExtrasList) {
    monthExtrasByCategory[exp.category] = (monthExtrasByCategory[exp.category] || 0) + exp.amount;
  }
  monthExtrasByCategory['Gasto de trabalho'] = workCosts((date) => isSameMonth(date, referenceDate));

  const { start: weekStart, end: weekEnd } = getWeekRangeMondayToSunday(referenceDate);
  const weekDeliveries = deliveries.filter(
    (d) => d.date >= weekStart && d.date <= weekEnd && isWithinCalcWindow(d.date)
  );
  const weekGross = weekDeliveries.reduce((acc, d) => acc + d.gross, 0);
  const weekNet = weekDeliveries.reduce((acc, d) => acc + (d.gross - d.dailyExpense), 0)
    - workCosts((date) => date >= weekStart && date <= weekEnd);
  const weekDaysWorked = new Set(weekDeliveries.map((d) => d.date)).size;

  const pendingBills = fixedBills.filter((b) => b.status === 'pending');
  const pendingBillsTotal = pendingBills.reduce((acc, b) => acc + b.amount, 0);
  const pendingBillsCount = pendingBills.length;

  const overdueBills = pendingBills.filter((b) => b.dueDate < referenceDate);
  const overdueBillsTotal = overdueBills.reduce((acc, b) => acc + b.amount, 0);
  const overdueBillsCount = overdueBills.length;

  const endOfMonth = getEndOfMonthISO(referenceDate);
  const pendingMonthAndOverdue = pendingBills.filter((b) => b.dueDate <= endOfMonth);
  const pendingMonthAndOverdueTotal = pendingMonthAndOverdue.reduce((acc, b) => acc + b.amount, 0);
  const pendingMonthAndOverdueCount = pendingMonthAndOverdue.length;

  const projectedFreeBalance = currentBalance - pendingMonthAndOverdueTotal;

  const validDeliveriesForAvg = deliveries.filter((d) => isWithinCalcWindow(d.date));
  const validWorkExpenses = workExpenses.filter((e) => e.amount > 0 && isWithinCalcWindow(e.date));
  const expenseDates = new Set([
    ...validDeliveriesForAvg.filter((d) => d.dailyExpense > 0).map((d) => d.date),
    ...validWorkExpenses.map((e) => e.date),
  ]);
  const averageDailyExpense = expenseDates.size > 0
    ? (validDeliveriesForAvg.reduce((acc, d) => acc + d.dailyExpense, 0) +
        validWorkExpenses.reduce((acc, e) => acc + e.amount, 0)) / expenseDates.size
    : Math.max(0, profile.defaultDailyExpense);
  const averageDailyExpenseSource: 'real' | 'default' = expenseDates.size ? 'real' : 'default';
  const workedDates = new Set(validDeliveriesForAvg.filter((d) => d.gross > 0).map((d) => d.date));

  const averageDailyGross = workedDates.size
    ? validDeliveriesForAvg.reduce((acc, d) => acc + d.gross, 0) / workedDates.size
    : 0;

  const regDays = Math.max(1, Math.round(profile.overdueRegularizationDays || 5));

  const preparedBills = pendingBills
    .map((bill) => {
      const isOverdue = bill.dueDate < referenceDate;
      const daysOverdue = isOverdue ? diffDays(bill.dueDate, referenceDate) : 0;
      const effectiveDeadline = isOverdue ? addDays(referenceDate, regDays) : bill.dueDate;
      return {
        bill,
        isOverdue,
        daysOverdue,
        effectiveDeadline,
      };
    })
    .sort((a, b) => {
      if (a.effectiveDeadline !== b.effectiveDeadline) {
        return a.effectiveDeadline.localeCompare(b.effectiveDeadline);
      }
      if (a.isOverdue !== b.isOverdue) {
        return a.isOverdue ? -1 : 1;
      }
      if (a.bill.dueDate !== b.bill.dueDate) {
        return a.bill.dueDate.localeCompare(b.bill.dueDate);
      }
      return b.bill.amount - a.bill.amount;
    });

  let cumulativeToPay = 0;
  const schedule: ScheduleItem[] = preparedBills.map((item) => {
    cumulativeToPay += item.bill.amount;
    const remainingToEarn = Math.max(0, cumulativeToPay - currentBalance);
    const workingDaysRemaining = countWorkingDays(
      referenceDate,
      item.effectiveDeadline,
      profile.weeklyDaysOff, profile.daysOffDates
    );
    const divisorDays = Math.max(1, workingDaysRemaining);
    const netDailyGoal = remainingToEarn > 0 ? remainingToEarn / divisorDays : 0;
    const grossDailyGoal = netDailyGoal > 0 ? netDailyGoal + averageDailyExpense : 0;
    const hourlyGoal = grossDailyGoal > 0 && hoursPerDay > 0 ? grossDailyGoal / hoursPerDay : 0;

    return {
      bill: item.bill,
      isOverdue: item.isOverdue,
      daysOverdue: item.daysOverdue,
      effectiveDeadline: item.effectiveDeadline,
      cumulativeToPay,
      remainingToEarn,
      workingDaysRemaining,
      netDailyGoal,
      grossDailyGoal,
      hourlyGoal,
    };
  });

  const nextUrgentItem = schedule.length > 0 ? schedule[0] : null;

  let tightestGoalItem: ScheduleItem | null = null;
  for (const item of schedule) {
    if (item.grossDailyGoal <= 0) continue;
    if (!tightestGoalItem || item.grossDailyGoal > tightestGoalItem.grossDailyGoal) {
      tightestGoalItem = item;
    }
  }

  // The daily target covers bills and the amount the user wants left over.
  const todayDeliveries = deliveries.filter((d) => d.date === referenceDate);
  const todayGrossEarned = todayDeliveries.reduce((acc, d) => acc + d.gross, 0);
  const todayNetEarned = todayDeliveries.reduce(
    (acc, d) => acc + (d.gross - d.dailyExpense),
    0
  ) - workCosts((date) => date === referenceDate);

  // Measure remaining monthly gap from start of today so logging today's earnings moves progress cleanly without shrinking the day's goal under the user's feet
  const balanceAtStartOfToday = currentBalance - todayNetEarned;
  const monthlySavingsGoal = profile.monthlySavingsGoal;
  const remainingMonthlyNetFromStartOfToday = Math.max(
    0,
    pendingMonthAndOverdueTotal + monthlySavingsGoal - balanceAtStartOfToday
  );
  const workingDaysLeftInMonth = countWorkingDays(
    referenceDate,
    endOfMonth,
    profile.weeklyDaysOff, profile.daysOffDates
  );
  const isDayOff = countWorkingDays(
    referenceDate, referenceDate, profile.weeklyDaysOff, profile.daysOffDates
  ) === 0;
  const effectiveMonthDays = Math.max(1, workingDaysLeftInMonth);
  const todayNetGoalForMonth =
    !isDayOff && remainingMonthlyNetFromStartOfToday > 0
      ? remainingMonthlyNetFromStartOfToday / effectiveMonthDays
      : 0;
  const todayGrossGoalForMonth =
    todayNetGoalForMonth > 0 ? todayNetGoalForMonth + averageDailyExpense : 0;
  const todayRemainingGrossForMonth = Math.max(
    0,
    todayGrossGoalForMonth - todayGrossEarned
  );
  const todayHourlyGoalForMonth =
    todayGrossGoalForMonth > 0 && hoursPerDay > 0
      ? todayGrossGoalForMonth / hoursPerDay
      : 0;
  const todayProgressPct =
    todayGrossGoalForMonth <= 0
      ? 100
      : Math.min(100, Math.round((todayGrossEarned / todayGrossGoalForMonth) * 100));

  return {
    referenceDate,
    hoursPerDay,
    currentBalance,
    deliveriesNetSinceBase,
    paidBillsSinceBase,
    extrasSinceBase,
    monthGross,
    monthNet,
    monthDailyExpenses,
    monthDeliveriesCount: monthDeliveries.length,
    monthExtrasTotal,
    monthExtrasByCategory,
    weekStart,
    weekEnd,
    weekGross,
    weekNet,
    weekDaysWorked,
    pendingBillsTotal,
    pendingBillsCount,
    pendingMonthAndOverdueTotal,
    pendingMonthAndOverdueCount,
    overdueBillsTotal,
    overdueBillsCount,
    projectedFreeBalance,
    monthlySavingsGoal,
    averageDailyExpense,
    averageDailyExpenseSource,
    averageDailyGross,
    workingDaysLeftInMonth,
    isDayOff,
    todayGrossEarned,
    todayNetEarned,
    todayGrossGoalForMonth,
    todayRemainingGrossForMonth,
    todayHourlyGoalForMonth,
    todayProgressPct,
    schedule,
    nextUrgentItem,
    tightestGoalItem,
  };
}

export function generateDynamicAdvice(
  data: AppData,
  summary: FinancialSummary,
  rodizio: RodizioStatus
): AdviceItem[] {
  const advice: AdviceItem[] = [];
  const { profile, deliveries, fixedBills } = data;
  const vehicleTools = usesVehicleTools(profile);
  const hasAnyData =
    deliveries.length > 0 ||
    fixedBills.length > 0 ||
    data.extraExpenses.length > 0 ||
    profile.initialBalance !== 0;

  // 0. Rodízio alert takes top priority if active today or tomorrow
  if (rodizio.isToday) {
    advice.push({
      id: 'rodizio-today',
      tone: 'danger',
      title: rodizio.headline,
      body: `${rodizio.detail} Evite a área de rodízio nos horários de pico para não levar multa. Se puder, rode fora do centro ou aproveite das 10h às 17h.`,
      actionLabel: 'Ver placa no Perfil',
      actionTab: 'user',
      actionSubTab: 'profile',
    });
  } else if (rodizio.isTomorrow) {
    advice.push({
      id: 'rodizio-tomorrow',
      tone: 'warning',
      title: rodizio.headline,
      body: `${rodizio.detail} Já se organize hoje para não ser pego de surpresa amanhã.`,
      actionLabel: 'Ver minha rotina',
      actionTab: 'user',
      actionSubTab: 'routine',
    });
  }

  if (!hasAnyData) {
    advice.push(
      {
        id: 'welcome-start',
        tone: 'info',
        title: 'Anote o seu primeiro dia com calma',
        body: 'Registre quanto recebeu e quanto gastou para trabalhar. Seu caixa é atualizado a cada lançamento.',
        actionLabel: 'Anotar ganho',
        actionTab: 'launch',
        actionSubTab: 'deliveries',
      },
      {
        id: 'fuel-reserve-empty',
        tone: 'success',
        title: vehicleTools ? 'Reserve para combustível e manutenção' : 'Separe uma reserva para o trabalho',
        body: vehicleTools
          ? 'Inclua combustível, pneus e revisão no seu planejamento.'
          : 'Liste despesas que aparecem de vez em quando, como materiais, ferramentas ou reposição de mercadoria.',
      },
      {
        id: 'rest-care-empty',
        tone: 'info',
        title: 'Faça pausas para descansar e beber água',
        body: 'Pare 15 minutos entre os turnos para esticar as pernas. Trabalhar descansado traz mais segurança.',
      }
    );
    return advice;
  }

  // 1. Overdue bills alert (Coral Red reserved for urgent)
  if (summary.overdueBillsCount > 0) {
    const regDays = Math.max(1, profile.overdueRegularizationDays || 5);
    const plural = summary.overdueBillsCount > 1 ? 'contas atrasadas' : 'conta atrasada';
    advice.push({
      id: 'overdue-alert',
      tone: 'danger',
      title: `Atenção: ${summary.overdueBillsCount} ${plural} (${formatBRL(summary.overdueBillsTotal)})`,
      body: `Priorize pagar esse valor primeiro para evitar juros. Já dividimos sua meta dos próximos ${regDays} dias para ajudar você a colocar tudo em dia sem desespero.`,
      actionLabel: 'Ver contas a pagar',
      actionTab: 'launch',
      actionSubTab: 'bills',
    });
  }

  // 2. Negative cash balance alert
  if (summary.currentBalance < 0) {
    advice.push({
      id: 'negative-balance',
      tone: 'danger',
      title: `Dinheiro na mão ficou negativo (${formatBRL(summary.currentBalance)})`,
      body: 'Veja se faltou anotar algum dia de trabalho. Enquanto o saldo não volta para o verde, segure gastos que não são urgentes.',
      actionLabel: 'Anotar ganho',
      actionTab: 'launch',
      actionSubTab: 'deliveries',
    });
  }

  // 3. Do not spend everything before monthly bills are paid
  if (summary.pendingMonthAndOverdueTotal > 0 && summary.projectedFreeBalance < 0) {
    const missing = Math.abs(summary.projectedFreeBalance);
    advice.push({
      id: 'protect-bills',
      tone: 'warning',
      title: `Guarde antes de gastar: faltam ${formatBRL(missing)} para as contas do mês`,
      body: 'Evite usar todo o dinheiro que sobrou hoje antes de garantir as contas fixas. Vá separando um pouco todo dia para chegar no vencimento tranquilo.',
      actionLabel: 'Ver contas do mês',
      actionTab: 'launch',
      actionSubTab: 'bills',
    });
  }

  // 4. Street cost ratio (fuel/food vs gross)
  if (summary.monthGross > 0) {
    const streetCostRatio = summary.monthDailyExpenses / summary.monthGross;
    const threshold = vehicleTools && profile.vehicle === 'bicicleta' ? 0.25 : 0.34;
    if (streetCostRatio >= threshold) {
      const pct = Math.round(streetCostRatio * 100);
      const costTip =
        !vehicleTools ? 'Confira quais custos podem ser reduzidos sem afetar seu trabalho.'
          : profile.vehicle === 'bicicleta'
          ? 'Levar água e um lanche de casa ajuda a sobrar mais dinheiro no fim do dia.'
          : 'Calibrar os pneus, abastecer em posto de confiança e levar água de casa ajuda a economizar bastante no mês.';
      advice.push({
        id: 'high-street-cost',
        tone: 'warning',
        title: `Os custos do trabalho representam ${pct}% dos ganhos`,
        body: `Você registrou ${formatBRL(summary.monthDailyExpenses)} em custos de trabalho neste mês. ${costTip}`,
      });
    }
  }

  // 5. High extra expenses relative to net earnings
  const nonEssentialExtras =
    (summary.monthExtrasByCategory['Assinaturas'] || 0) +
    (summary.monthExtrasByCategory['Lazer'] || 0);

  if (summary.monthExtrasTotal > 0 && summary.monthNet > 0) {
    const extrasRatio = summary.monthExtrasTotal / summary.monthNet;
    if (extrasRatio >= 0.28) {
      const pct = Math.round(extrasRatio * 100);
      advice.push({
        id: 'high-extras',
        tone: 'warning',
        title: `Gastos extras já somam ${pct}% do seu lucro do mês`,
        body:
          nonEssentialExtras > 0
            ? `Você gastou ${formatBRL(nonEssentialExtras)} em Lazer e Assinaturas. Segurar um pouco esses gastos ajuda a fechar o mês com folga.`
            : 'Dê uma olhada nos gastos extras para garantir que eles não apertem suas contas fixas.',
        actionLabel: 'Ver gastos extras',
        actionTab: 'launch',
        actionSubTab: 'extras',
      });
    }
  }

  // 6. Healthy / surplus cash flow guidance — separate fuel & maintenance reserve
  if (
    summary.overdueBillsCount === 0 &&
    summary.projectedFreeBalance > 0 &&
    summary.currentBalance >= 0
  ) {
    const suggestedReserve = summary.projectedFreeBalance * 0.2;
    const vehicleMaintenance =
      profile.vehicle === 'bicicleta'
        ? 'da bicicleta (pneus, freios e corrente)'
        : profile.vehicle === 'caminhao'
          ? 'do caminhão (óleo, pneus e revisão)'
          : profile.vehicle === 'moto'
            ? 'da moto (óleo, pneu, relação e freio)'
            : 'do carro (troca de óleo, pneus e freios)';

    advice.push({
      id: 'healthy-reserve',
      tone: 'success',
      title: `Parabéns! Suas contas do mês já estão garantidas`,
      body: `Saldo livre de ${formatBRL(summary.projectedFreeBalance)}. Se quiser formar uma reserva, 20% desse saldo seriam ${formatBRL(suggestedReserve)} para ${vehicleTools ? `combustível e manutenção ${vehicleMaintenance}` : 'custos do trabalho'}.`,
    });
  }

  // 7. Gentle prompt if deliveries exist but no fixed bills registered yet
  if (fixedBills.length === 0 && deliveries.length > 0) {
    advice.push({
      id: 'add-bills-hint',
      tone: 'info',
      title: 'Anote suas contas fixas para saber a meta de hoje',
      body: 'Cadastre aluguel, seguro, parcela do carro ou conta de luz. Assim o app avisa todo dia quanto você precisa fazer com tranquilidade.',
      actionLabel: 'Cadastrar conta fixa',
      actionTab: 'launch',
      actionSubTab: 'bills',
    });
  }

  // 8. Check upcoming bill in next 7 days before extra spending
  if (
    summary.nextUrgentItem &&
    !summary.nextUrgentItem.isOverdue &&
    diffDays(summary.referenceDate, summary.nextUrgentItem.bill.dueDate) <= 7
  ) {
    advice.push({
      id: 'upcoming-bill-care',
      tone: 'warning',
      title: `Confira antes de gastar extra: ${summary.nextUrgentItem.bill.name} vence logo`,
      body: `Essa conta de ${formatBRL(summary.nextUrgentItem.bill.amount)} vence dia ${formatShortDateBR(summary.nextUrgentItem.bill.dueDate)}. Garanta esse valor antes de novos gastos.`,
      actionLabel: 'Ver contas',
      actionTab: 'launch',
      actionSubTab: 'bills',
    });
  }

  // 9. Always include a caring, practical reminder about rest & vehicle reserve
  if (summary.hoursPerDay >= 8) {
    advice.push({
      id: 'rest-breaks',
      tone: 'info',
      title: 'Descanse nos intervalos entre corridas',
      body: `Sua rotina é de ${summary.hoursPerDay.toFixed(0)}h por dia. Pare 15 minutos, tome água e descanse a vista — sua saúde vem em primeiro lugar.`,
    });
  } else {
    advice.push({
      id: 'fuel-maintenance-habit',
      tone: 'info',
      title: 'Separe parte do lucro para gasolina e manutenção',
      body: 'Guardar R$ 15 ou R$ 20 por dia trabalhado protege você na hora da troca de óleo, pneu ou revisão.',
    });
  }

  return advice.slice(0, 4);
}

export function createSampleAppData(currentTheme: AppData['theme']): AppData {
  const today = getTodayISO();
  const baseDate = addDays(today, -12);
  // Pick a plate ending that triggers rodízio today if Mon-Fri (or Monday if weekend) so the user can see it live!
  const dow = parseISODate(today).getDay();
  const demoPlateByDow: Record<number, string> = {
    1: '2',
    2: '4',
    3: '6',
    4: '8',
    5: '0',
    6: '2',
    0: '2',
  };

  return {
    version: 1,
    theme: currentTheme,
    access: {
      introCompleted: true,
      code: 'GIRO-30DIAS',
      mode: 'standard-trial',
      deviceId: '',
      activatedAt: Date.now(),
      expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000,
      durationLabel: '30 dias (teste padrão)',
    },
    profile: {
      onboardingCompleted: true,
      name: 'Seu José',
      vehicle: 'carro',
      platforms: ['Uber', '99', 'Particular'],
      stateUF: 'SP',
      city: 'São Paulo',
      plateEnding: demoPlateByDow[dow] || '8',
      customRodizioEnabled: false,
      showWidgetOnHome: true,
      largeText: false,
      initialBalance: 240,
      monthlySavingsGoal: 0,
      initialBalanceDate: baseDate,
      simulatedDate: '',
      weeklyDaysOff: [0],
      daysOffDates: [],
      overdueRegularizationDays: 5,
      defaultDailyExpense: 48,
      shiftStart: '09:00',
      shiftEnd: '18:00',
    },
    deliveries: [
      {
        id: 'del_sample_1',
        date: addDays(today, -10),
        gross: 285,
        dailyExpense: 54,
        platforms: ['Uber', '99'],
        notes: 'Corridas de aeroporto e centro',
      },
      {
        id: 'del_sample_2',
        date: addDays(today, -8),
        gross: 248,
        dailyExpense: 46,
        platforms: ['Uber'],
        notes: 'Dia de chuva com boa procura',
      },
      {
        id: 'del_sample_3',
        date: addDays(today, -6),
        gross: 310,
        dailyExpense: 58,
        platforms: ['Uber', '99', 'Particular'],
        notes: 'Sexta-feira forte + cliente fixo',
        recurrence: {
          frequency: 'weekly',
          active: true,
          seriesId: 'ser_del_sample_1',
        },
      },
      {
        id: 'del_sample_4',
        date: addDays(today, -5),
        gross: 335,
        dailyExpense: 62,
        platforms: ['Uber', '99'],
        notes: 'Sábado turno estendido',
      },
      {
        id: 'del_sample_5',
        date: addDays(today, -3),
        gross: 220,
        dailyExpense: 42,
        platforms: ['99', 'inDrive'],
        notes: 'Segunda tranquila',
      },
      {
        id: 'del_sample_6',
        date: addDays(today, -2),
        gross: 264,
        dailyExpense: 49,
        platforms: ['Uber', '99'],
        notes: 'Terça dentro da meta',
      },
      {
        id: 'del_sample_7',
        date: addDays(today, -1),
        gross: 278,
        dailyExpense: 50,
        platforms: ['Uber', 'Particular'],
        notes: 'Quarta com bom movimento',
      },
    ],
    extraExpenses: [
      {
        id: 'ext_sample_1',
        date: addDays(today, -7),
        description: 'Troca de óleo e filtro',
        category: 'Manutenção Moto/Carro',
        amount: 145,
        notes: 'Oficina do bairro',
      },
      {
        id: 'ext_sample_2',
        date: addDays(today, -4),
        description: 'Plano de internet e música',
        category: 'Assinaturas',
        amount: 49.9,
        recurrence: {
          frequency: 'monthly',
          active: true,
          seriesId: 'ser_ext_sample_2',
        },
        notes: 'Renovação mensal',
      },
      {
        id: 'ext_sample_3',
        date: addDays(today, -2),
        description: 'Lanche com a família',
        category: 'Lazer',
        amount: 74,
        notes: 'Noite de folga',
      },
    ],
    fixedBills: [
      {
        id: 'bill_sample_1',
        name: 'Plano de celular / 4G',
        amount: 69.9,
        dueDate: addDays(today, -9),
        status: 'paid',
        paidDate: addDays(today, -9),
        recurrence: {
          frequency: 'monthly',
          active: true,
          seriesId: 'ser_bill_sample_1',
        },
        notes: 'Pago via Pix',
      },
      {
        id: 'bill_sample_2',
        name: 'Seguro do carro',
        amount: 245,
        dueDate: addDays(today, -2),
        status: 'pending',
        recurrence: {
          frequency: 'monthly',
          active: true,
          occurrences: 12,
          seriesId: 'ser_bill_sample_2',
        },
        notes: 'Priorizar para manter cobertura',
      },
      {
        id: 'bill_sample_3',
        name: 'Parcela do carro',
        amount: 890,
        dueDate: addDays(today, 4),
        status: 'pending',
        recurrence: {
          frequency: 'monthly',
          active: true,
          occurrences: 22,
          seriesId: 'ser_bill_sample_3',
        },
        notes: 'Parcela mensal',
      },
      {
        id: 'bill_sample_4',
        name: 'Aluguel / Condomínio',
        amount: 1250,
        dueDate: addDays(today, 11),
        status: 'pending',
        recurrence: {
          frequency: 'monthly',
          active: true,
          seriesId: 'ser_bill_sample_4',
        },
        notes: 'Transferência mensal',
      },
      {
        id: 'bill_sample_5',
        name: 'Conta de luz e internet',
        amount: 245,
        dueDate: addDays(today, 16),
        status: 'pending',
        recurrence: {
          frequency: 'monthly',
          active: true,
          seriesId: 'ser_bill_sample_5',
        },
        notes: 'Débito mensal da casa',
      },
    ],
    subscription: {
      status: 'trial',
      planTier: 'trial',
      validUntil: addDays(today, 7),
      lastPayments: [],
    },
  };
}

import type { TransactionItem, UserSettings } from '../types';
import { getCurrentMonthPrefix, getOffsetDateISO } from './formatters';

export type DailyRecoveryStatus = 'on_track' | 'pace_warn' | 'over_today' | 'critical';

export interface DailyRecoveryPlan {
  status: DailyRecoveryStatus;
  daysInMonth: number;
  dayOfMonth: number;
  daysLeft: number; // includes today
  futureDays: number; // starting tomorrow (min 1)
  baseMonthly: number;
  sideWorkIncome: number;
  monthExpense: number;
  monthSavings: number;
  remainingCash: number;
  todaySpent: number;
  dailyBudgetBeforeToday: number;
  safeDailyNow: number;
  newDailyTomorrow: number;
  dailyPace: number;
  overrunToday: number;
  isOverToday: boolean;
  isPaceHigh: boolean;
  projectedEndBalance: number;
  projectedDeficit: number;
  cutPerDay: number;
  pauseDaysNeeded: number;
  sideIncomeToOffset: number;
}

export function computeDailyRecovery(params: {
  transactions: TransactionItem[];
  settings: Pick<UserSettings, 'monthlyIncomeTarget'> | null;
  now?: Date;
  monthPrefix?: string;
  todayISO?: string;
  extraMonthExpense?: number;
  extraTodayExpense?: number;
  extraMonthIncome?: number;
}): DailyRecoveryPlan {
  const now = params.now ?? new Date();
  const monthPrefix = params.monthPrefix ?? getCurrentMonthPrefix();
  const todayISO = params.todayISO ?? getOffsetDateISO(0);
  const extraMonthExpense = params.extraMonthExpense ?? 0;
  const extraTodayExpense = params.extraTodayExpense ?? 0;
  const extraMonthIncome = params.extraMonthIncome ?? 0;

  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = Math.max(1, now.getDate());
  const daysLeft = Math.max(1, daysInMonth - dayOfMonth + 1);
  const futureDays = Math.max(1, daysInMonth - dayOfMonth);

  const monthTx = params.transactions.filter((t) => t.date.startsWith(monthPrefix));
  const salaryIncome = monthTx
    .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
    .reduce((s, t) => s + t.amount, 0);
  const sideWorkIncome =
    monthTx
      .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0) + extraMonthIncome;
  const monthExpense =
    monthTx
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0) + extraMonthExpense;
  const monthSavings = monthTx
    .filter((t) => t.type === 'expense' && t.bucket === 'savings')
    .reduce((s, t) => s + t.amount, 0);
  const baseMonthly =
    salaryIncome > 0 ? salaryIncome : params.settings?.monthlyIncomeTarget || 0;
  const totalAvailable = baseMonthly + sideWorkIncome;
  const remainingCash = totalAvailable - monthExpense - monthSavings;

  const todaySpent =
    monthTx
      .filter((t) => t.date === todayISO && t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0) + extraTodayExpense;

  const availableBeforeToday = remainingCash + todaySpent;
  const dailyBudgetBeforeToday = availableBeforeToday > 0 ? availableBeforeToday / daysLeft : 0;
  const safeDailyNow = remainingCash > 0 ? remainingCash / daysLeft : 0;
  const newDailyTomorrow = remainingCash > 0 ? remainingCash / futureDays : 0;
  const dailyPace = monthExpense / dayOfMonth;

  const overrunToday =
    dailyBudgetBeforeToday > 0
      ? Math.max(0, todaySpent - dailyBudgetBeforeToday)
      : todaySpent > 0 && totalAvailable > 0
        ? todaySpent
        : 0;

  const isCritical = totalAvailable > 0 && remainingCash <= 0 && monthExpense > 0;
  const isOverToday =
    !isCritical &&
    todaySpent > 0 &&
    dailyBudgetBeforeToday > 0 &&
    todaySpent > dailyBudgetBeforeToday + 0.01;

  const projectedEndBalance = totalAvailable - dailyPace * daysInMonth - monthSavings;
  const projectedDeficit = projectedEndBalance < 0 ? Math.abs(projectedEndBalance) : 0;
  const isPaceHigh =
    !isCritical &&
    !isOverToday &&
    totalAvailable > 0 &&
    monthExpense > 0 &&
    ((dailyBudgetBeforeToday > 0 && dailyPace > dailyBudgetBeforeToday * 1.05) ||
      projectedEndBalance < 0);

  const cutPerDay = Math.max(0, dailyPace - (newDailyTomorrow > 0 ? newDailyTomorrow : safeDailyNow));
  const pauseDaysNeeded =
    isOverToday && dailyBudgetBeforeToday > 0
      ? Math.min(futureDays, Math.max(1, Math.ceil(overrunToday / dailyBudgetBeforeToday)))
      : 0;
  const sideIncomeToOffset = isCritical
    ? Math.max(0, Math.abs(remainingCash))
    : isOverToday
      ? Math.ceil(overrunToday)
      : projectedDeficit > 0
        ? Math.ceil(projectedDeficit)
        : 0;

  const status: DailyRecoveryStatus = isCritical
    ? 'critical'
    : isOverToday
      ? 'over_today'
      : isPaceHigh
        ? 'pace_warn'
        : 'on_track';

  return {
    status,
    daysInMonth,
    dayOfMonth,
    daysLeft,
    futureDays,
    baseMonthly,
    sideWorkIncome,
    monthExpense,
    monthSavings,
    remainingCash,
    todaySpent,
    dailyBudgetBeforeToday,
    safeDailyNow,
    newDailyTomorrow,
    dailyPace,
    overrunToday,
    isOverToday,
    isPaceHigh,
    projectedEndBalance,
    projectedDeficit,
    cutPerDay,
    pauseDaysNeeded,
    sideIncomeToOffset,
  };
}

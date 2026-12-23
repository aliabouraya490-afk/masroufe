import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Loader2,
  Sparkles,
  TrendingDown,
  Wallet,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import type {
  CategoryBudget,
  DebtRecord,
  SavingsGoal,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
} from '../types';
import {
  formatArabicDate,
  formatMoney,
  getCurrentMonthPrefix,
  getMonthLabel,
  getTodayISO,
} from '../lib/formatters';
import { LANG_META, translateCategory, UI_COPY, type Lang } from '../i18n/translations';
import { RunwayAndInflationPanel } from './RunwayAndInflationPanel';
import { FinancialHealthScoreCard } from './FinancialHealthScoreCard';
import { CashflowAnomalyCard } from './CashflowAnomalyCard';

interface InsightsViewProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  budgets: CategoryBudget[];
  wallets?: WalletAccount[];
  goals?: SavingsGoal[];
  debts?: DebtRecord[];
  transfers?: WalletTransfer[];
  onOpenAdvisorChat?: () => void;
}

interface AdvisorLeak {
  title: string;
  category: string;
  monthlyCost: number;
  reason: string;
}

interface AdvisorAction {
  step: string;
  estimatedSaving: number;
  impact: 'high' | 'medium' | 'low';
}

interface AdvisorResult {
  healthScore: number;
  headline: string;
  monthlyLeakTotal: number;
  leaks: AdvisorLeak[];
  actionPlan: AdvisorAction[];
  subscriptionAudit: string;
}

function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function InsightsView({
  lang,
  settings,
  transactions,
  budgets,
  wallets = [],
  goals = [],
  debts = [],
  transfers = [],
  onOpenAdvisorChat,
}: InsightsViewProps) {
  const hm = UI_COPY.heatmap;
  const adv = UI_COPY.advisor;
  const dir = LANG_META[lang].dir;

  const currentMonth = getCurrentMonthPrefix();
  const todayISO = getTodayISO();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [selectedDay, setSelectedDay] = useState<string>(todayISO);

  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [auditResult, setAuditResult] = useState<AdvisorResult | null>(null);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    transactions.forEach((t) => {
      if (t.date.length >= 7) set.add(t.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentMonth]);

  const monthData = useMemo(() => {
    const [year, month] = selectedMonth.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstWeekday = new Date(year, month - 1, 1).getDay(); // 0=Sun..6=Sat

    const dayMap = new Map<string, { expense: number; income: number; items: TransactionItem[] }>();
    transactions
      .filter((t) => t.date.startsWith(selectedMonth))
      .forEach((tx) => {
        const entry = dayMap.get(tx.date) ?? { expense: 0, income: 0, items: [] };
        if (tx.type === 'income') entry.income += tx.amount;
        else if (tx.bucket !== 'savings') entry.expense += tx.amount;
        entry.items.push(tx);
        dayMap.set(tx.date, entry);
      });

    const cells: Array<{
      date: string;
      dayNum: number;
      expense: number;
      income: number;
      count: number;
      isWeekend: boolean;
    }> = [];

    let maxExpense = 0;
    let peakDate = '';
    let zeroSpendDays = 0;
    let weekendSum = 0;
    let weekendCount = 0;
    let weekdaySum = 0;
    let weekdayCount = 0;
    const elapsedLimit = selectedMonth === currentMonth ? Number(todayISO.slice(8, 10)) : daysInMonth;

    for (let d = 1; d <= daysInMonth; d++) {
      const dateISO = `${selectedMonth}-${String(d).padStart(2, '0')}`;
      const info = dayMap.get(dateISO);
      const expense = info?.expense ?? 0;
      const income = info?.income ?? 0;
      const dow = new Date(year, month - 1, d).getDay();
      const isWeekend = dow === 0 || dow === 6;

      if (expense > maxExpense) {
        maxExpense = expense;
        peakDate = dateISO;
      }
      if (d <= elapsedLimit) {
        if (expense === 0) zeroSpendDays += 1;
        if (isWeekend) {
          weekendSum += expense;
          weekendCount += 1;
        } else {
          weekdaySum += expense;
          weekdayCount += 1;
        }
      }

      cells.push({
        date: dateISO,
        dayNum: d,
        expense,
        income,
        count: info?.items.length ?? 0,
        isWeekend,
      });
    }

    return {
      firstWeekday,
      cells,
      dayMap,
      maxExpense,
      peakDate,
      zeroSpendDays,
      weekendAvg: weekendCount > 0 ? weekendSum / weekendCount : 0,
      weekdayAvg: weekdayCount > 0 ? weekdaySum / weekdayCount : 0,
    };
  }, [selectedMonth, transactions, currentMonth, todayISO]);

  const getHeatClass = (expense: number, maxExp: number) => {
    if (expense <= 0) {
      return 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200/80 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300';
    }
    const ratio = maxExp > 0 ? expense / maxExp : 0;
    if (ratio < 0.34) {
      return 'bg-teal-100/90 dark:bg-teal-900/45 border-teal-300/70 dark:border-teal-700/60 text-teal-950 dark:text-teal-100';
    }
    if (ratio < 0.67) {
      return 'bg-amber-200/85 dark:bg-amber-900/50 border-amber-300 dark:border-amber-700/70 text-amber-950 dark:text-amber-100';
    }
    return 'bg-rose-400/85 dark:bg-rose-800/75 border-rose-500/80 dark:border-rose-600 text-white';
  };

  const weekdayLabels = useMemo(() => {
    const base = new Date(2025, 0, 5); // Sunday
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(base);
      d.setDate(base.getDate() + i);
      return new Intl.DateTimeFormat(LANG_META[lang].locale, { weekday: 'short' }).format(d);
    });
  }, [lang]);

  const selectedDayItems = monthData.dayMap.get(selectedDay)?.items ?? [];

  const handleRunAdvisor = async () => {
    const user = auth.currentUser;
    if (!user) {
      setAuditError(adv.errFailed[lang]);
      return;
    }
    setAuditLoading(true);
    setAuditError(null);

    const monthTx = transactions.filter((t) => t.date.startsWith(selectedMonth));
    const prevMonth = getPreviousMonthKey(selectedMonth);
    const prevTx = transactions.filter((t) => t.date.startsWith(prevMonth));

    const actualIncome = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const actualExpense = monthTx
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const actualSavings = monthTx
      .filter((t) => t.type === 'expense' && t.bucket === 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const prevExpense = prevTx
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);

    const catMap = new Map<string, number>();
    monthTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => catMap.set(t.category, (catMap.get(t.category) ?? 0) + t.amount));

    const spaceBreakdown = { personal: 0, family: 0, work: 0 };
    monthTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        const spKey = t.space === 'family' || t.space === 'work' ? t.space : 'personal';
        spaceBreakdown[spKey] += t.amount;
      });

    const summary = {
      currency: settings.currency,
      monthLabel: selectedMonth,
      monthlyIncomeTarget: settings.monthlyIncomeTarget,
      actualIncome,
      actualExpense,
      actualSavings,
      prevExpense,
      topCategories: Array.from(catMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([category, total]) => ({ category: translateCategory(category, lang), total })),
      recurringBills: monthTx
        .filter((t) => t.type === 'expense' && t.isRecurring)
        .map((t) => ({ title: t.title, amount: t.amount, category: translateCategory(t.category, lang) })),
      budgetCaps: budgets.map((b) => ({
        category: translateCategory(b.category, lang),
        limit: b.monthlyLimit,
        spent: catMap.get(b.category) ?? 0,
      })),
      spaceBreakdown,
    };

    const postAudit = async (forceRefresh: boolean) => {
      const token = await user.getIdToken(forceRefresh);
      const resp = await fetch('/api/smart-advisor', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ summary, lang }),
      });
      let data = {} as AdvisorResult & { error?: string };
      try {
        data = (await resp.json()) as AdvisorResult & { error?: string };
      } catch {
        data = {} as AdvisorResult & { error?: string };
      }
      return { ok: resp.ok, status: resp.status, data };
    };

    try {
      let res = await postAudit(false);
      if (res.status === 401) {
        res = await postAudit(true);
      }
      if (!res.ok) {
        setAuditError(
          res.data.error === 'GEMINI_KEY_MISSING' ? adv.errKeyMissing[lang] : adv.errFailed[lang]
        );
        return;
      }
      setAuditResult(res.data);
    } catch {
      setAuditError(adv.errFailed[lang]);
    } finally {
      setAuditLoading(false);
    }
  };

  const scoreTone =
    !auditResult
      ? 'text-slate-700 dark:text-slate-200'
      : auditResult.healthScore >= 75
        ? 'text-emerald-600 dark:text-emerald-400'
        : auditResult.healthScore >= 50
          ? 'text-amber-600 dark:text-amber-400'
          : 'text-rose-600 dark:text-rose-400';

  return (
    <div dir={dir} className="space-y-6">
      <FinancialHealthScoreCard
        lang={lang}
        settings={settings}
        transactions={transactions}
        wallets={wallets}
        transfers={transfers}
        debts={debts}
        onOpenAdvisorChat={onOpenAdvisorChat}
      />

      <CashflowAnomalyCard
        lang={lang}
        settings={settings}
        transactions={transactions}
        wallets={wallets}
        transfers={transfers}
      />

      <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-teal-600 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
              <CalendarDays className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                {hm.title[lang]}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {hm.subtitle[lang]}
              </p>
            </div>
          </div>

          <select
            value={selectedMonth}
            onChange={(e) => {
              setSelectedMonth(e.target.value);
              setSelectedDay(`${e.target.value}-01`);
            }}
            className="px-3.5 py-2 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {getMonthLabel(m, lang)}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-gradient-to-br from-rose-50 to-orange-50 dark:from-rose-950/45 dark:to-orange-950/35 border border-rose-200/80 dark:border-rose-800/60 p-4">
            <p className="text-xs text-rose-700 dark:text-rose-300 font-medium">{hm.peakDay[lang]}</p>
            <p className="font-mono-nums text-lg sm:text-xl font-bold text-rose-950 dark:text-rose-100 mt-1">
              {formatMoney(monthData.maxExpense, settings.currency)}
            </p>
            {monthData.peakDate && (
              <p className="text-[11px] text-rose-600/90 dark:text-rose-300/80 mt-0.5">
                {formatArabicDate(monthData.peakDate, lang)}
              </p>
            )}
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/45 dark:to-teal-950/35 border border-emerald-200/80 dark:border-emerald-800/60 p-4">
            <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
              {hm.zeroDays[lang]}
            </p>
            <p className="font-mono-nums text-2xl font-bold text-emerald-950 dark:text-emerald-100 mt-1">
              {monthData.zeroSpendDays}
            </p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/40 dark:to-yellow-950/30 border border-amber-200/80 dark:border-amber-800/60 p-4">
            <p className="text-xs text-amber-800 dark:text-amber-300 font-medium">
              {hm.weekendAvg[lang]}
            </p>
            <p className="font-mono-nums text-lg sm:text-xl font-bold text-amber-950 dark:text-amber-100 mt-1">
              {formatMoney(monthData.weekendAvg, settings.currency)}
            </p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/45 dark:to-blue-950/35 border border-indigo-200/80 dark:border-indigo-800/60 p-4">
            <p className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">
              {hm.weekdayAvg[lang]}
            </p>
            <p className="font-mono-nums text-lg sm:text-xl font-bold text-indigo-950 dark:text-indigo-100 mt-1">
              {formatMoney(monthData.weekdayAvg, settings.currency)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>{hm.tapDayHint[lang]}</span>
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-emerald-100 border border-emerald-300 dark:bg-emerald-950 dark:border-emerald-800" />
              {hm.legendLow[lang]}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-teal-200 border border-teal-300 dark:bg-teal-900 dark:border-teal-700" />
              {hm.legendMild[lang]}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-amber-300 border border-amber-400 dark:bg-amber-800 dark:border-amber-700" />
              {hm.legendMed[lang]}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3.5 h-3.5 rounded-sm bg-rose-500 border border-rose-600" />
              {hm.legendHigh[lang]}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-2 text-center">
          {weekdayLabels.map((lbl, idx) => (
            <div key={idx} className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 py-1">
              {lbl}
            </div>
          ))}
          {Array.from({ length: monthData.firstWeekday }).map((_, i) => (
            <div key={`pad-${i}`} />
          ))}
          {monthData.cells.map((cell) => {
            const isSelected = cell.date === selectedDay;
            return (
              <button
                key={cell.date}
                type="button"
                onClick={() => setSelectedDay(cell.date)}
                className={`min-h-[60px] sm:min-h-[70px] rounded-xl border p-1.5 flex flex-col items-center justify-center transition-all cursor-pointer ${getHeatClass(
                  cell.expense,
                  monthData.maxExpense
                )} ${isSelected ? 'ring-2 ring-indigo-600 dark:ring-amber-400 scale-[1.03]' : 'hover:scale-[1.02]'}`}
              >
                <span className="font-mono-nums text-xs sm:text-sm font-bold">{cell.dayNum}</span>
                {cell.expense > 0 && (
                  <span className="font-mono-nums text-[9px] sm:text-[10px] font-semibold opacity-90 truncate max-w-full mt-0.5">
                    {Math.round(cell.expense).toLocaleString('en-US')}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2">
          <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
            {formatArabicDate(selectedDay, lang)} ({selectedDayItems.length})
          </p>
          {selectedDayItems.length === 0 ? (
            <p className="text-xs text-emerald-700 dark:text-emerald-400">{hm.noEntries[lang]}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {selectedDayItems.map((tx) => (
                <div
                  key={tx.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {tx.title}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                      {translateCategory(tx.category, lang)}
                    </p>
                  </div>
                  <span
                    className={`font-mono-nums font-bold whitespace-nowrap ${
                      tx.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amount, settings.currency)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/50 via-white to-teal-50/40 dark:from-indigo-950/35 dark:via-slate-900 dark:to-teal-950/25 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-indigo-600 via-purple-600 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                {adv.title[lang]}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {adv.subtitle[lang]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleRunAdvisor()}
            disabled={auditLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 disabled:opacity-60 text-white shadow-md shadow-indigo-700/20 cursor-pointer whitespace-nowrap"
          >
            {auditLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {auditLoading ? adv.running[lang] : adv.runBtn[lang]}
          </button>
        </div>

        {auditError && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{auditError}</span>
          </div>
        )}

        {!auditResult && !auditLoading && !auditError && (
          <p className="text-sm text-slate-600 dark:text-slate-400 py-4">{adv.emptyPrompt[lang]}</p>
        )}

        {auditResult && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {adv.healthScore[lang]}
                  </p>
                  <p className={`font-mono-nums text-4xl font-bold mt-1 ${scoreTone}`}>
                    {auditResult.healthScore}
                    <span className="text-base text-slate-400">/100</span>
                  </p>
                </div>
                <Wallet className={`w-9 h-9 opacity-80 ${scoreTone}`} />
              </div>

              <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white p-5 shadow-md">
                <p className="text-xs font-medium text-emerald-100">{adv.recoverable[lang]}</p>
                <p className="font-mono-nums text-3xl font-bold mt-1">
                  {formatMoney(auditResult.monthlyLeakTotal, settings.currency)}
                </p>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 flex items-center">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed">
                  {auditResult.headline}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-rose-700 dark:text-rose-400 flex items-center gap-2">
                  <TrendingDown className="w-4 h-4" />
                  {adv.leaksTitle[lang]}
                </h3>
                <div className="space-y-2.5">
                  {auditResult.leaks.map((leak, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-rose-100 dark:border-rose-900/50 bg-rose-50/50 dark:bg-rose-950/20 p-3.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 dark:text-slate-100">
                          {leak.title}
                        </span>
                        <span className="font-mono-nums font-bold text-rose-700 dark:text-rose-400 shrink-0">
                          {formatMoney(leak.monthlyCost, settings.currency)}
                        </span>
                      </div>
                      <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                        {leak.reason}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h3 className="font-display text-sm font-bold text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4" />
                  {adv.planTitle[lang]}
                </h3>
                <div className="space-y-2.5">
                  {auditResult.actionPlan.map((act, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-emerald-100 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5 text-xs space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-slate-900 dark:text-slate-100 leading-relaxed">
                          {idx + 1}. {act.step}
                        </span>
                        <span className="font-mono-nums font-bold text-emerald-700 dark:text-emerald-400 shrink-0 whitespace-nowrap">
                          {adv.savePrefix[lang]} {formatMoney(act.estimatedSaving, settings.currency)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {auditResult.subscriptionAudit && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 p-4 text-xs leading-relaxed text-amber-950 dark:text-amber-200">
                <span className="font-bold me-1.5">{adv.subAuditTitle[lang]}:</span>
                {auditResult.subscriptionAudit}
              </div>
            )}
          </div>
        )}
      </section>

      <RunwayAndInflationPanel
        lang={lang}
        settings={settings}
        transactions={transactions}
        wallets={wallets}
        goals={goals}
      />
    </div>
  );
}

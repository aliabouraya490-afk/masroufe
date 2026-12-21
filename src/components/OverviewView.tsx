import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Circle,
  Clock,
  Info,
  Plus,
  Sparkles,
  Wallet,
} from 'lucide-react';
import type {
  AppView,
  FocusSession,
  SavingsGoal,
  TransactionItem,
  UserSettings,
  WorkTask,
} from '../types';
import {
  formatArabicDate,
  formatMoney,
  formatNumber,
  generateInsights,
  getCurrentMonthPrefix,
  getMonthLabel,
} from '../lib/formatters';
import {
  BUCKET_TR,
  LANG_META,
  translateCategory,
  UI_COPY,
  type Lang,
} from '../i18n/translations';

interface OverviewViewProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  goals: SavingsGoal[];
  tasks: WorkTask[];
  focusSessions: FocusSession[];
  loadingDemo: boolean;
  onLoadDemo: () => Promise<void>;
  onNavigate: (view: AppView) => void;
  onOpenNewTransaction: () => void;
  onOpenNewTask: () => void;
  onOpenFocusTimer: (taskId?: string) => void;
  onToggleTaskDone: (task: WorkTask) => Promise<void>;
}

export function OverviewView({
  lang,
  settings,
  transactions,
  goals,
  tasks,
  focusSessions,
  loadingDemo,
  onLoadDemo,
  onNavigate,
  onOpenNewTransaction,
  onOpenNewTask,
  onOpenFocusTimer,
  onToggleTaskDone,
}: OverviewViewProps) {
  const o = UI_COPY.overview;
  const dir = LANG_META[lang].dir;
  const monthPrefix = getCurrentMonthPrefix();
  const monthTx = transactions.filter((t) => t.date.startsWith(monthPrefix));
  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const salaryIncome = monthTx
    .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
    .reduce((s, t) => s + t.amount, 0);
  const sideWorkIncome = monthTx
    .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
    .reduce((s, t) => s + t.amount, 0);
  const actualSpending = monthTx
    .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
    .reduce((s, t) => s + t.amount, 0);
  const savingsDeposits = monthTx
    .filter((t) => t.type === 'expense' && t.bucket === 'savings')
    .reduce((s, t) => s + t.amount, 0);
  const baseMonthly = salaryIncome > 0 ? salaryIncome : settings.monthlyIncomeTarget || 0;
  const totalAvailableIncome = baseMonthly + sideWorkIncome;
  const remainingCash = totalAvailableIncome - actualSpending - savingsDeposits;
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysLeft = Math.max(1, daysInMonth - Math.max(1, now.getDate()) + 1);
  const safeDaily = remainingCash > 0 ? remainingCash / daysLeft : 0;
  const netCash = income - actualSpending;
  const savingsRate = income > 0 ? Math.min(100, (savingsDeposits / income) * 100) : 0;

  const doneTasksCount = tasks.filter((t) => t.status === 'done').length;
  const totalFocusMinutes = focusSessions
    .filter((s) => s.completedDate.startsWith(monthPrefix))
    .reduce((s, f) => s + f.durationMinutes, 0);
  const totalFocusHours = totalFocusMinutes / 60;

  const topThreeTasks = tasks.filter((t) => t.isTopThree && t.status !== 'done').slice(0, 3);
  const fallbackPriorityTasks =
    topThreeTasks.length > 0 ? topThreeTasks : tasks.filter((t) => t.status !== 'done').slice(0, 3);

  const insights = generateInsights(settings, transactions, tasks, goals, lang);

  const incomeKey = lang === 'en' ? 'Income' : lang === 'fr' ? 'Revenus' : 'الدخل';
  const expenseKey = lang === 'en' ? 'Expenses' : lang === 'fr' ? 'Dépenses' : 'المصاريف';

  const monthMap = new Map<string, { monthKey: string; income: number; expense: number }>();
  for (let i = 3; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    monthMap.set(key, { monthKey: key, income: 0, expense: 0 });
  }
  transactions.forEach((tx) => {
    const key = tx.date.slice(0, 7);
    const current = monthMap.get(key) ?? { monthKey: key, income: 0, expense: 0 };
    if (tx.type === 'income') current.income += tx.amount;
    else if (tx.bucket !== 'savings') current.expense += tx.amount;
    monthMap.set(key, current);
  });
  const chartData = Array.from(monthMap.values())
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .slice(-6)
    .map((m) => ({
      name: getMonthLabel(m.monthKey, lang),
      [incomeKey]: Math.round(m.income),
      [expenseKey]: Math.round(m.expense),
    }));

  const isEmpty = transactions.length === 0 && tasks.length === 0 && goals.length === 0;

  return (
    <div className="space-y-8">
      {isEmpty && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-50 mb-2">
              {o.emptyTitle[lang]}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              {o.emptyDesc[lang]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenNewTransaction}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              {o.firstExpense[lang]}
            </button>
            {!settings.hasLoadedDemo && (
              <button
                type="button"
                onClick={onLoadDemo}
                disabled={loadingDemo}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-4 h-4" />
                {loadingDemo ? UI_COPY.common.loading[lang] : o.loadDemo[lang]}
              </button>
            )}
          </div>
        </section>
      )}

      <section
        className={`rounded-2xl border p-6 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5 ${
          remainingCash < 0
            ? 'bg-gradient-to-br from-rose-600 via-red-600 to-orange-700 border-rose-400/40 text-white shadow-rose-900/20'
            : 'bg-gradient-to-br from-emerald-700 via-teal-700 to-slate-900 border-emerald-400/30 text-white shadow-teal-900/20'
        }`}
      >
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white/85">
            <Wallet className="w-4 h-4 shrink-0" />
            <span>{o.remainingTitle[lang]}</span>
          </div>
          <p className="font-mono-nums text-3xl sm:text-4xl font-bold tracking-tight text-white">
            {formatMoney(remainingCash, settings.currency)}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/85 font-mono-nums">
            <span>
              {o.baseBudget[lang]}: {formatMoney(baseMonthly, settings.currency)}
            </span>
            {sideWorkIncome > 0 && (
              <span className="text-emerald-200 font-semibold">
                + {UI_COPY.sideWork.badge[lang]}: {formatMoney(sideWorkIncome, settings.currency)}
              </span>
            )}
            <span>
              − {o.spentLabel[lang]}: {formatMoney(actualSpending, settings.currency)}
            </span>
            {savingsDeposits > 0 && (
              <span>
                − {o.savingsLabel[lang]}: {formatMoney(savingsDeposits, settings.currency)}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-4 lg:gap-6 shrink-0">
          <div className="rounded-xl bg-white/10 border border-white/15 px-4 py-3">
            <p className="text-[11px] font-medium text-white/80 mb-0.5">
              {o.safeDailyLabel[lang]}
            </p>
            <p className="font-mono-nums text-xl font-bold text-white">
              {formatMoney(safeDaily, settings.currency)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white text-teal-900 hover:bg-teal-50 text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            {o.manageExpenses[lang]}
            <ArrowUpRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-gradient-to-br from-teal-700 via-emerald-700 to-indigo-800 text-white p-6 shadow-lg shadow-teal-900/15">
          <p className="text-xs font-medium text-teal-100 mb-2">{o.netCash[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold tracking-tight text-white">
            {formatMoney(netCash, settings.currency)}
          </p>
          <p className="text-xs text-teal-100/90 mt-2">
            {o.incomeLabel[lang]}: <span className="font-mono-nums font-semibold">{formatMoney(income, settings.currency)}</span>
            {sideWorkIncome > 0 && (
              <span className="block text-[11px] text-emerald-200 font-mono-nums mt-0.5">
                {UI_COPY.sideWork.badge[lang]}: +{formatMoney(sideWorkIncome, settings.currency)}
              </span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/35 p-6 shadow-sm">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-2">{o.savingsRate[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold text-emerald-700 dark:text-emerald-300 tracking-tight">
            {savingsRate.toFixed(0)}%
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
            {UI_COPY.finance.target[lang]}: <span className="font-mono-nums font-semibold">{settings.savingsPct}%</span> ·{' '}
            <span className="font-mono-nums font-semibold">{formatMoney(savingsDeposits, settings.currency)}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-gradient-to-br from-indigo-50 via-white to-sky-50/70 dark:from-indigo-950/50 dark:via-slate-900 dark:to-sky-950/35 p-6 shadow-sm">
          <p className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 mb-2">{o.completedTasks[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold text-indigo-950 dark:text-indigo-100 tracking-tight">
            {doneTasksCount}
            <span className="text-lg font-medium text-indigo-400"> / {tasks.length}</span>
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
            {tasks.filter((t) => t.status !== 'done' && t.quadrant === 'do').length}{' '}
            {o.urgentLeft[lang]}
          </p>
        </div>

        <div className="rounded-2xl border border-amber-200 dark:border-amber-800/70 bg-gradient-to-br from-amber-50 via-white to-orange-50/70 dark:from-amber-950/45 dark:via-slate-900 dark:to-orange-950/30 p-6 shadow-sm">
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 mb-2">{o.deepHours[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold text-amber-950 dark:text-amber-100 tracking-tight">
            {formatNumber(totalFocusHours)}{' '}
            <span className="text-base font-medium text-amber-600 dark:text-amber-400">{o.hourUnit[lang]}</span>
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">
            {focusSessions.filter((s) => s.completedDate.startsWith(monthPrefix)).length}{' '}
            {o.sessionsLogged[lang]}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {insights.map((insight) => (
          <div
            key={insight.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex items-start gap-3"
          >
            <div
              className={`mt-0.5 shrink-0 ${
                insight.severity === 'alert'
                  ? 'text-red-600 dark:text-red-400'
                  : insight.severity === 'warn'
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {insight.severity === 'alert' ? (
                <AlertTriangle className="w-4 h-4" />
              ) : insight.severity === 'warn' ? (
                <Info className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-1">
                {insight.title}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {insight.message}
              </p>
            </div>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {o.chartTitle[lang]}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {o.chartSub[lang]} ({settings.currency})
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {o.manageExpenses[lang]}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-[300px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} width={60} />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '10px',
                    color: '#f8fafc',
                    fontSize: '12px',
                    direction: dir,
                  }}
                />
                <Bar dataKey={incomeKey} fill="#0d9488" radius={[7, 7, 0, 0]} maxBarSize={42} />
                <Bar dataKey={expenseKey} fill="#6366f1" radius={[7, 7, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <div className="flex items-center justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {o.topThreeTitle[lang]}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {o.topThreeSub[lang]}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNewTask}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
            >
              {o.newTaskBtn[lang]}
            </button>
          </div>

          {fallbackPriorityTasks.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-8">
              <p className="text-sm text-slate-500 dark:text-slate-400 mb-3">{o.noTasks[lang]}</p>
              <button
                type="button"
                onClick={onOpenNewTask}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {o.addTodayPriority[lang]}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
              {fallbackPriorityTasks.map((task) => (
                <div key={task.id} className="py-3.5 flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleTaskDone(task)}
                    aria-label="Done"
                    className="mt-0.5 text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer shrink-0"
                  >
                    <Circle className="w-5 h-5" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 leading-snug truncate">
                      {task.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      {task.project} · {formatArabicDate(task.dueDate, lang)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenFocusTimer(task.id)}
                    title={o.openTimer[lang]}
                    className="p-2 rounded-lg text-slate-500 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                  >
                    <Clock className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="pt-4 mt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onNavigate('work')}
              className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
            >
              {o.openMatrix[lang]}
            </button>
            <button
              type="button"
              onClick={() => onOpenFocusTimer()}
              className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              {o.openTimer[lang]}
            </button>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {o.recentTitle[lang]}
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('finance')}
            className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer whitespace-nowrap"
          >
            {o.viewAll[lang]}
          </button>
        </div>

        {transactions.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
            {o.noTxYet[lang]}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start font-medium px-6 py-3">{UI_COPY.finance.colDesc[lang]}</th>
                  <th className="text-start font-medium px-4 py-3">{UI_COPY.finance.colCategory[lang]}</th>
                  <th className="text-start font-medium px-4 py-3">{UI_COPY.finance.colDate[lang]}</th>
                  <th className="text-end font-medium px-6 py-3">{UI_COPY.finance.colAmount[lang]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {transactions.slice(0, 6).map((tx) => (
                  <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                      {tx.title}
                      {tx.isRecurring && (
                        <span className="text-xs font-normal text-slate-400 ms-2">
                          · {UI_COPY.common.recurring[lang]}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400">
                      {translateCategory(tx.category, lang)} · {BUCKET_TR[tx.bucket][lang]}
                    </td>
                    <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {formatArabicDate(tx.date, lang)}
                    </td>
                    <td
                      className={`px-6 py-3.5 text-end font-mono-nums font-medium whitespace-nowrap ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {tx.type === 'income' ? '+' : '-'}
                      {formatMoney(tx.amount, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

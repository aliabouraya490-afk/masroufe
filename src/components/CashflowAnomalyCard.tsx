import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, CheckCircle2, ShieldAlert, TrendingUp } from 'lucide-react';
import type { TransactionItem, UserSettings, WalletAccount, WalletTransfer } from '../types';
import { computeDailyRecovery } from '../lib/dailyRecovery';
import { computeUpcomingBills } from './FinanceInsightsPanels';
import { formatMoney, getCurrentMonthPrefix } from '../lib/formatters';
import { LANG_META, translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface CashflowAnomalyCardProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  wallets: WalletAccount[];
  transfers?: WalletTransfer[];
}

interface ForecastPoint {
  day: number;
  label: string;
  projected: number;
  billDue: number;
}

interface AnomalyItem {
  id: string;
  kind: 'category' | 'tx';
  title: string;
  current: number;
  average: number;
  pctOver: number;
}

export function CashflowAnomalyCard({
  lang,
  settings,
  transactions,
  wallets,
  transfers = [],
}: CashflowAnomalyCardProps) {
  const cf = UI_COPY.cashflowForecast;
  const dir = LANG_META[lang].dir;

  const { forecast, upcomingBillsTotal, endBalance, riskDay, anomalies } = useMemo(() => {
    const now = new Date();
    const currentMonth = getCurrentMonthPrefix();
    const recovery = computeDailyRecovery({ transactions, settings, monthPrefix: currentMonth, now });
    const upcomingBills = computeUpcomingBills(transactions, wallets, transfers, currentMonth, now);

    // Map upcoming due days (only strictly future days or today)
    const billByDay = new Map<number, number>();
    let billsSum = 0;
    upcomingBills.forEach((b) => {
      const targetDay = Math.max(recovery.dayOfMonth, b.dueDay);
      billByDay.set(targetDay, (billByDay.get(targetDay) ?? 0) + b.amount);
      billsSum += b.amount;
    });

    const dailyBurn = Math.max(0, recovery.dailyPace);
    const points: ForecastPoint[] = [];
    let balance = recovery.remainingCash;
    let firstRiskDay: number | null = null;

    for (let d = recovery.dayOfMonth; d <= recovery.daysInMonth; d++) {
      const billDue = billByDay.get(d) ?? 0;
      if (d === recovery.dayOfMonth) {
        balance -= billDue;
      } else {
        balance -= dailyBurn + billDue;
      }
      if (firstRiskDay === null && balance < 0) firstRiskDay = d;
      points.push({
        day: d,
        label: String(d),
        projected: Math.round(balance),
        billDue,
      });
    }

    const projectedEnd = points.length > 0 ? points[points.length - 1].projected : Math.round(recovery.remainingCash);

    // Anomaly Detection:
    // 1) Current month category spending vs prior months average
    const priorMonthsSet = new Set<string>();
    const priorCatTotals = new Map<string, number>();
    const currentCatTotals = new Map<string, number>();
    const allPastExpenses: number[] = [];

    transactions
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .forEach((t) => {
        const m = t.date.slice(0, 7);
        if (m < currentMonth) {
          priorMonthsSet.add(m);
          priorCatTotals.set(t.category, (priorCatTotals.get(t.category) ?? 0) + t.amount);
          allPastExpenses.push(t.amount);
        } else if (m === currentMonth) {
          currentCatTotals.set(t.category, (currentCatTotals.get(t.category) ?? 0) + t.amount);
        }
      });

    const detected: AnomalyItem[] = [];
    const priorCount = priorMonthsSet.size;
    if (priorCount >= 1) {
      currentCatTotals.forEach((currVal, category) => {
        const priorAvg = (priorCatTotals.get(category) ?? 0) / priorCount;
        if (priorAvg > 0 && currVal > priorAvg * 1.35 && currVal - priorAvg > 0) {
          const pctOver = Math.round(((currVal - priorAvg) / priorAvg) * 100);
          detected.push({
            id: `cat-${category}`,
            kind: 'category',
            title: translateCategory(category, lang),
            current: currVal,
            average: priorAvg,
            pctOver,
          });
        }
      });
    }

    // 2) Outlier single transactions in current month (> 2.5x avg expense)
    const currentMonthExpenses = transactions.filter(
      (t) => t.type === 'expense' && t.bucket !== 'savings' && t.date.startsWith(currentMonth)
    );
    const refExpenses = allPastExpenses.length >= 4 ? allPastExpenses : currentMonthExpenses.map((t) => t.amount);
    if (refExpenses.length >= 4) {
      const avgTx = refExpenses.reduce((s, v) => s + v, 0) / refExpenses.length;
      if (avgTx > 0) {
        currentMonthExpenses
          .filter((t) => t.amount >= avgTx * 2.5)
          .sort((a, b) => b.amount - a.amount)
          .slice(0, 3)
          .forEach((tx) => {
            detected.push({
              id: `tx-${tx.id}`,
              kind: 'tx',
              title: tx.title,
              current: tx.amount,
              average: avgTx,
              pctOver: Math.round(((tx.amount - avgTx) / avgTx) * 100),
            });
          });
      }
    }

    detected.sort((a, b) => b.pctOver - a.pctOver);

    return {
      forecast: points,
      upcomingBillsTotal: billsSum,
      endBalance: projectedEnd,
      riskDay: firstRiskDay,
      anomalies: detected.slice(0, 5),
    };
  }, [transactions, settings, wallets, transfers, lang]);

  const monthPrefix = getCurrentMonthPrefix();
  const isRisky = endBalance < 0 || riskDay !== null;

  return (
    <section
      dir={dir}
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-600 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {cf.title[lang]}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {cf.subtitle[lang]}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div
          className={`rounded-2xl border p-4 ${
            endBalance < 0
              ? 'border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30'
              : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30'
          }`}
        >
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {cf.endBalance[lang]}
          </p>
          <p
            className={`font-mono-nums text-xl font-bold mt-1 privacy-blur ${
              endBalance < 0
                ? 'text-rose-700 dark:text-rose-300'
                : 'text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {formatMoney(endBalance, settings.currency)}
          </p>
        </div>

        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-4">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {cf.upcomingBills[lang]}
          </p>
          <p className="font-mono-nums text-xl font-bold text-indigo-800 dark:text-indigo-200 mt-1 privacy-blur">
            {formatMoney(upcomingBillsTotal, settings.currency)}
          </p>
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            isRisky
              ? 'border-amber-300 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30'
              : 'border-teal-200 dark:border-teal-800/60 bg-teal-50/60 dark:bg-teal-950/25'
          }`}
        >
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {cf.riskDateLabel[lang]}
          </p>
          <div className="mt-1 flex items-center gap-1.5">
            {riskDay !== null ? (
              <>
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span className="font-mono-nums text-base font-bold text-rose-700 dark:text-rose-300">
                  {monthPrefix}-{String(riskDay).padStart(2, '0')}
                </span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-300">
                  {cf.safeAllMonth[lang]}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Forecast Area Chart */}
      <div className="h-60 w-full rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/40 dark:bg-slate-950/40 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={forecast} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="cashflowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="5%"
                  stopColor={isRisky ? '#e11d48' : '#0d9488'}
                  stopOpacity={0.32}
                />
                <stop
                  offset="95%"
                  stopColor={isRisky ? '#e11d48' : '#0d9488'}
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
            <XAxis dataKey="label" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} width={58} />
            <ReferenceLine y={0} stroke="#e11d48" strokeDasharray="4 4" />
            <Tooltip
              formatter={(value: unknown) => {
                const n = Array.isArray(value) ? Number(value[0] ?? 0) : Number(value ?? 0);
                return [formatMoney(n, settings.currency), cf.endBalance[lang]];
              }}
              labelFormatter={(label) => `${monthPrefix}-${String(label).padStart(2, '0')}`}
            />
            <Area
              type="monotone"
              dataKey="projected"
              stroke={isRisky ? '#e11d48' : '#0d9488'}
              strokeWidth={2.5}
              fill="url(#cashflowGrad)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Anomaly Engine List */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            {cf.anomaliesTitle[lang]}
          </h3>
        </div>
        {anomalies.length === 0 ? (
          <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 px-4 py-3 text-xs font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{cf.noAnomalies[lang]}</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {anomalies.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/20 px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-rose-700 dark:text-rose-400">
                    {item.kind === 'category' ? cf.categorySpike[lang] : cf.txOutlier[lang]}
                  </p>
                  <p className="font-semibold text-slate-900 dark:text-slate-100 truncate mt-0.5">
                    {item.title}
                  </p>
                </div>
                <div className="text-end shrink-0">
                  <p className="font-mono-nums font-bold text-rose-800 dark:text-rose-200 privacy-blur">
                    {formatMoney(item.current, settings.currency)}
                  </p>
                  <p className="font-mono-nums text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    +{item.pctOver}% {cf.vsAvg[lang]}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

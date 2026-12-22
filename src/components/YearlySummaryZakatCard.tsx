import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { HeartHandshake, Sparkles } from 'lucide-react';
import type {
  CurrencyCode,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
} from '../types';
import { formatMoney, getCurrentMonthPrefix, getMonthLabel } from '../lib/formatters';
import { computeWalletLiveBalances } from './FinanceInsightsPanels';
import { LANG_META, translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface YearlySummaryZakatCardProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  wallets: WalletAccount[];
  transfers: WalletTransfer[];
}

export function YearlySummaryZakatCard({
  lang,
  settings,
  transactions,
  wallets,
  transfers,
}: YearlySummaryZakatCardProps) {
  const copy = UI_COPY.yearlySummary;
  const dir = LANG_META[lang].dir;
  const currency: CurrencyCode = settings.currency;
  const currentYear = String(new Date().getFullYear());
  const currentMonth = getCurrentMonthPrefix();

  const availableYears = useMemo(() => {
    const set = new Set<string>([currentYear]);
    transactions.forEach((t) => {
      if (t.date.length >= 4) set.add(t.date.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentYear]);

  const [selectedYear, setSelectedYear] = useState(currentYear);

  const summary = useMemo(() => {
    const yearTx = transactions.filter((t) => t.date.startsWith(selectedYear));
    const totalIncome = yearTx
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const sideIncome = yearTx
      .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const totalExpense = yearTx
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const totalSavings = yearTx
      .filter((t) => t.type === 'expense' && t.bucket === 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const netFlow = totalIncome - totalExpense - totalSavings;

    const monthlyMap = new Map<string, { income: number; expense: number }>();
    for (let m = 1; m <= 12; m++) {
      const key = `${selectedYear}-${String(m).padStart(2, '0')}`;
      monthlyMap.set(key, { income: 0, expense: 0 });
    }

    const catMap = new Map<string, number>();
    yearTx.forEach((t) => {
      const key = t.date.slice(0, 7);
      const entry = monthlyMap.get(key) ?? { income: 0, expense: 0 };
      if (t.type === 'income') {
        entry.income += t.amount;
      } else if (t.bucket !== 'savings') {
        entry.expense += t.amount;
        catMap.set(t.category, (catMap.get(t.category) ?? 0) + t.amount);
      }
      monthlyMap.set(key, entry);
    });

    let highestMonthKey = '';
    let highestMonthAmt = 0;
    const chartData = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([ym, vals]) => {
        if (vals.expense > highestMonthAmt) {
          highestMonthAmt = vals.expense;
          highestMonthKey = ym;
        }
        return {
          month: getMonthLabel(ym, lang),
          income: Math.round(vals.income),
          expense: Math.round(vals.expense),
        };
      });

    let topCategory = '';
    let topCategoryAmt = 0;
    catMap.forEach((amt, cat) => {
      if (amt > topCategoryAmt) {
        topCategoryAmt = amt;
        topCategory = cat;
      }
    });

    return {
      count: yearTx.length,
      totalIncome,
      sideIncome,
      totalExpense,
      totalSavings,
      netFlow,
      highestMonthKey,
      highestMonthAmt,
      topCategory,
      topCategoryAmt,
      chartData,
    };
  }, [transactions, selectedYear, lang]);

  const walletsTotal = useMemo(() => {
    const map = computeWalletLiveBalances(wallets, transactions, transfers);
    let sum = 0;
    map.forEach((bal) => {
      sum += bal;
    });
    return Math.max(0, Math.round(sum));
  }, [wallets, transactions, transfers]);

  const monthRemaining = useMemo(() => {
    const mTx = transactions.filter((t) => t.date.startsWith(currentMonth));
    const salary = mTx
      .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const extra = mTx
      .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const spent = mTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const base = salary > 0 ? salary : settings.monthlyIncomeTarget || 0;
    return Math.max(0, Math.round(base + extra - spent));
  }, [transactions, currentMonth, settings.monthlyIncomeTarget]);

  const defaultBase =
    walletsTotal > 0 ? walletsTotal : summary.netFlow > 0 ? Math.round(summary.netFlow) : monthRemaining;
  const [zakatBase, setZakatBase] = useState<string>(String(defaultBase || 0));
  const [zakatRate, setZakatRate] = useState<string>('2.5');

  const dueAmount = useMemo(() => {
    const base = Number(zakatBase);
    const rate = Number(zakatRate);
    if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(rate) || rate <= 0) return 0;
    return (base * rate) / 100;
  }, [zakatBase, zakatRate]);

  return (
    <div className="space-y-6 print:break-inside-avoid">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-950/70 border border-amber-200/80 dark:border-amber-800 flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {copy.title[lang]} — {selectedYear}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {copy.subtitle[lang]}
              </p>
            </div>
          </div>

          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="px-3 py-1.5 text-xs font-mono-nums font-semibold rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 print:hidden"
          >
            {availableYears.map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        {summary.count === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-6 text-center">
            {copy.noDataYear[lang]}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/35 p-4">
                <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                  {copy.totalIncome[lang]}
                </p>
                <p className="font-mono-nums text-xl font-bold text-emerald-900 dark:text-emerald-100 mt-1">
                  {formatMoney(summary.totalIncome, currency)}
                </p>
              </div>
              <div className="rounded-xl border border-rose-200/80 dark:border-rose-800/70 bg-rose-50/60 dark:bg-rose-950/35 p-4">
                <p className="text-[11px] font-medium text-rose-800 dark:text-rose-300">
                  {copy.totalExpense[lang]}
                </p>
                <p className="font-mono-nums text-xl font-bold text-rose-900 dark:text-rose-100 mt-1">
                  {formatMoney(summary.totalExpense, currency)}
                </p>
              </div>
              <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/70 bg-indigo-50/60 dark:bg-indigo-950/35 p-4">
                <p className="text-[11px] font-medium text-indigo-800 dark:text-indigo-300">
                  {copy.sideIncomeTotal[lang]}
                </p>
                <p className="font-mono-nums text-xl font-bold text-indigo-900 dark:text-indigo-100 mt-1">
                  {formatMoney(summary.sideIncome, currency)}
                </p>
              </div>
              <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/35 p-4">
                <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                  {copy.netFlow[lang]}
                </p>
                <p className="font-mono-nums text-xl font-bold text-teal-900 dark:text-teal-100 mt-1">
                  {formatMoney(summary.netFlow, currency)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">{copy.highestMonth[lang]}</p>
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                    {summary.highestMonthKey ? getMonthLabel(summary.highestMonthKey, lang) : '—'}
                  </p>
                </div>
                <span className="font-mono-nums text-sm font-bold text-rose-700 dark:text-rose-400">
                  {formatMoney(summary.highestMonthAmt, currency)}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-slate-500 dark:text-slate-400">{copy.topCategory[lang]}</p>
                  <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-50 mt-0.5">
                    {summary.topCategory ? translateCategory(summary.topCategory, lang) : '—'}
                  </p>
                </div>
                <span className="font-mono-nums text-sm font-bold text-amber-700 dark:text-amber-400">
                  {formatMoney(summary.topCategoryAmt, currency)}
                </span>
              </div>
            </div>

            <div>
              <h4 className="font-display text-sm font-semibold text-slate-800 dark:text-slate-200 mb-3">
                {copy.monthlyChartTitle[lang]}
              </h4>
              <div className="h-[260px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={summary.chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                    <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} width={64} />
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
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="income"
                      name={copy.totalIncome[lang]}
                      fill="#10b981"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={26}
                    />
                    <Bar
                      dataKey="expense"
                      name={copy.totalExpense[lang]}
                      fill="#f43f5e"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={26}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </section>

      <section className="rounded-2xl border border-emerald-200/80 dark:border-emerald-800/60 bg-gradient-to-br from-emerald-50/75 via-white to-amber-50/45 dark:from-emerald-950/35 dark:via-slate-900 dark:to-amber-950/20 p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <HeartHandshake className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {copy.zakatTitle[lang]}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {copy.zakatSub[lang]}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
          <div className="md:col-span-5 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {copy.baseAmountLabel[lang]} ({currency})
            </label>
            <input
              type="number"
              min="0"
              step="1"
              value={zakatBase}
              onChange={(e) => setZakatBase(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-nums font-semibold rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
            />
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5 print:hidden">
              {walletsTotal > 0 && (
                <button
                  type="button"
                  onClick={() => setZakatBase(String(walletsTotal))}
                  className="px-2 py-1 text-[10px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-emerald-500 cursor-pointer"
                >
                  {copy.useWalletsBtn[lang]} ({formatMoney(walletsTotal, currency)})
                </button>
              )}
              {summary.netFlow > 0 && (
                <button
                  type="button"
                  onClick={() => setZakatBase(String(Math.round(summary.netFlow)))}
                  className="px-2 py-1 text-[10px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-emerald-500 cursor-pointer"
                >
                  {copy.useNetBtn[lang]}
                </button>
              )}
              {monthRemaining > 0 && (
                <button
                  type="button"
                  onClick={() => setZakatBase(String(monthRemaining))}
                  className="px-2 py-1 text-[10px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-emerald-500 cursor-pointer"
                >
                  {copy.useRemainingBtn[lang]}
                </button>
              )}
            </div>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              {copy.rateLabel[lang]}
            </label>
            <input
              type="number"
              min="0.1"
              max="100"
              step="0.1"
              value={zakatRate}
              onChange={(e) => setZakatRate(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono-nums font-semibold rounded-xl bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
            />
            <div className="flex flex-wrap gap-1.5 pt-0.5 print:hidden">
              {[
                { label: copy.zakatPreset[lang], rate: '2.5' },
                { label: copy.charity5Preset[lang], rate: '5' },
                { label: copy.charity10Preset[lang], rate: '10' },
              ].map((preset) => (
                <button
                  key={preset.rate}
                  type="button"
                  onClick={() => setZakatRate(preset.rate)}
                  className={`px-2 py-1 text-[10px] font-semibold rounded-lg border cursor-pointer ${
                    zakatRate === preset.rate
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="md:col-span-4 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 shadow-md shadow-emerald-900/15">
            <p className="text-[11px] text-emerald-100 font-medium">{copy.dueResult[lang]}</p>
            <p className="font-mono-nums text-2xl font-bold mt-1">
              {formatMoney(dueAmount, currency)}
            </p>
          </div>
        </div>

        <p className="text-[11px] text-slate-500 dark:text-slate-400">{copy.note[lang]}</p>
      </section>
    </div>
  );
}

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
import { Printer } from 'lucide-react';
import type {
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
import {
  LANG_META,
  translateCategory,
  UI_COPY,
  type Lang,
} from '../i18n/translations';
import { YearlySummaryZakatCard } from './YearlySummaryZakatCard';

interface ReportsViewProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  wallets?: WalletAccount[];
  transfers?: WalletTransfer[];
}

function getPreviousMonthPrefix(monthPrefix: string): string {
  const [y, m] = monthPrefix.split('-').map(Number);
  const d = new Date(y, (m || 1) - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function summarize(list: TransactionItem[]) {
  const income = list.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const expense = list
    .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
    .reduce((s, t) => s + t.amount, 0);
  const savings = list
    .filter((t) => t.type === 'expense' && t.bucket === 'savings')
    .reduce((s, t) => s + t.amount, 0);
  return { income, expense, savings, net: income - expense - savings };
}

function pctDelta(curr: number, prev: number): string {
  if (prev <= 0) return curr > 0 ? '+100%' : '0%';
  const pct = ((curr - prev) / prev) * 100;
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(0)}%`;
}

export function ReportsView({
  lang,
  settings,
  transactions,
  wallets = [],
  transfers = [],
}: ReportsViewProps) {
  const r = UI_COPY.reports;
  const dir = LANG_META[lang].dir;
  const currentMonth = getCurrentMonthPrefix();
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth, getPreviousMonthPrefix(currentMonth)]);
    transactions.forEach((t) => {
      if (t.date.length >= 7) set.add(t.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentMonth]);

  const prevMonth = getPreviousMonthPrefix(selectedMonth);

  const currTx = useMemo(
    () => transactions.filter((t) => t.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );
  const prevTx = useMemo(
    () => transactions.filter((t) => t.date.startsWith(prevMonth)),
    [transactions, prevMonth]
  );

  const curr = useMemo(() => summarize(currTx), [currTx]);
  const prev = useMemo(() => summarize(prevTx), [prevTx]);

  const currLabel = getMonthLabel(selectedMonth, lang);
  const prevLabel = getMonthLabel(prevMonth, lang);

  const categoryComparison = useMemo(() => {
    const currMap = new Map<string, number>();
    const prevMap = new Map<string, number>();
    currTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => currMap.set(t.category, (currMap.get(t.category) ?? 0) + t.amount));
    prevTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => prevMap.set(t.category, (prevMap.get(t.category) ?? 0) + t.amount));

    const keys = new Set<string>([...currMap.keys(), ...prevMap.keys()]);
    return Array.from(keys)
      .map((cat) => {
        const c = currMap.get(cat) ?? 0;
        const p = prevMap.get(cat) ?? 0;
        return {
          raw: cat,
          name: translateCategory(cat, lang),
          current: Math.round(c),
          previous: Math.round(p),
          delta: Math.round(c - p),
        };
      })
      .sort((a, b) => Math.max(b.current, b.previous) - Math.max(a.current, a.previous));
  }, [currTx, prevTx, lang]);

  const chartData = categoryComparison.slice(0, 6).map((item) => ({
    name: item.name,
    [currLabel]: item.current,
    [prevLabel]: item.previous,
  }));

  const cards = [
    {
      label: r.totalIncome[lang],
      value: curr.income,
      prevValue: prev.income,
      goodWhenUp: true,
    },
    {
      label: r.totalExpense[lang],
      value: curr.expense,
      prevValue: prev.expense,
      goodWhenUp: false,
    },
    {
      label: r.totalSavings[lang],
      value: curr.savings,
      prevValue: prev.savings,
      goodWhenUp: true,
    },
    {
      label: r.netBalance[lang],
      value: curr.net,
      prevValue: prev.net,
      goodWhenUp: true,
    },
  ];

  return (
    <div className="space-y-6 print:space-y-4">
      <div className="hidden print:block border-b border-slate-300 pb-4 mb-4">
        <h1 className="text-xl font-bold text-slate-900">{r.reportSubtitle[lang]}</h1>
        <p className="text-xs text-slate-600 mt-1">
          {currLabel} ({r.vsPrev[lang]}: {prevLabel}) · {r.reportGeneratedOn[lang]}:{' '}
          {formatArabicDate(getTodayISO(), lang)} · {settings.displayName}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {r.compareTitle[lang]}
          </h2>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {getMonthLabel(m, lang)}
              </option>
            ))}
          </select>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {r.vsPrev[lang]}: {prevLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer whitespace-nowrap"
        >
          <Printer className="w-4 h-4" />
          {r.printPdf[lang]}
        </button>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 print:grid-cols-4 print:gap-3">
        {cards.map((card, idx) => {
          const diff = card.value - card.prevValue;
          const isPositive = card.goodWhenUp ? diff >= 0 : diff <= 0;
          const cardBg =
            idx === 0
              ? 'bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/50 dark:to-teal-950/35 border-emerald-200 dark:border-emerald-800/70'
              : idx === 1
                ? 'bg-gradient-to-br from-rose-50 to-orange-50 dark:from-rose-950/45 dark:to-orange-950/30 border-rose-200 dark:border-rose-800/70'
                : idx === 2
                  ? 'bg-gradient-to-br from-indigo-50 to-sky-50 dark:from-indigo-950/50 dark:to-sky-950/35 border-indigo-200 dark:border-indigo-800/70'
                  : 'bg-gradient-to-br from-teal-700 to-indigo-800 text-white border-transparent shadow-lg shadow-teal-900/15';
          const isHero = idx === 3;
          return (
            <div
              key={card.label}
              className={`rounded-2xl border p-6 print:bg-none print:bg-white print:text-slate-900 print:border-slate-300 print:p-3 print:shadow-none ${cardBg}`}
            >
              <p className={`text-xs font-semibold mb-2 ${isHero ? 'text-teal-100 print:text-slate-600' : 'text-slate-600 dark:text-slate-300'}`}>
                {card.label}
              </p>
              <p className={`font-mono-nums text-3xl font-bold tracking-tight print:text-lg print:text-slate-900 ${isHero ? 'text-white' : 'text-slate-900 dark:text-slate-50'}`}>
                {formatMoney(card.value, settings.currency)}
              </p>
              <p className="text-xs mt-2.5 flex items-center justify-between gap-2 font-mono-nums">
                <span className={isHero ? 'text-teal-100/90 print:text-slate-500' : 'text-slate-500 dark:text-slate-400'}>
                  {prevLabel}: {formatMoney(card.prevValue, settings.currency)}
                </span>
                <span
                  className={
                    diff === 0
                      ? isHero ? 'text-teal-100' : 'text-slate-500'
                      : isHero
                        ? 'text-amber-300 font-bold print:text-slate-900'
                        : isPositive
                          ? 'text-emerald-700 dark:text-emerald-400 font-bold'
                          : 'text-rose-600 dark:text-rose-400 font-bold'
                  }
                >
                  {pctDelta(card.value, card.prevValue)}
                </span>
              </p>
            </div>
          );
        })}
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 print:border-slate-300 print:break-inside-avoid">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 mb-4 print:text-slate-900">
          {r.categoryChartTitle[lang]}
        </h3>
        {chartData.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-8 text-center">
            {r.noData[lang]}
          </p>
        ) : (
          <div className="h-[320px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: '#64748b', fontSize: 12 }} axisLine={false} tickLine={false} width={68} />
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
                <Legend wrapperStyle={{ fontSize: '13px' }} />
                <Bar dataKey={prevLabel} fill="#6366f1" radius={[6, 6, 0, 0]} maxBarSize={34} />
                <Bar dataKey={currLabel} fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={34} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden print:border-slate-300 print:break-inside-avoid">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 print:border-slate-300">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
            {r.varianceTableTitle[lang]}
          </h3>
        </div>
        {categoryComparison.length === 0 ? (
          <p className="p-8 text-xs text-slate-500 dark:text-slate-400 text-center">
            {r.noData[lang]}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start font-medium px-6 py-3">{r.colCategory[lang]}</th>
                  <th className="text-end font-medium px-4 py-3">{prevLabel}</th>
                  <th className="text-end font-medium px-4 py-3">{currLabel}</th>
                  <th className="text-end font-medium px-6 py-3">{r.colDelta[lang]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {categoryComparison.map((row) => (
                  <tr key={row.raw}>
                    <td className="px-6 py-3 font-medium text-slate-900 dark:text-slate-100 print:text-slate-900">
                      {row.name}
                    </td>
                    <td className="px-4 py-3 text-end font-mono-nums text-slate-600 dark:text-slate-400">
                      {formatMoney(row.previous, settings.currency)}
                    </td>
                    <td className="px-4 py-3 text-end font-mono-nums font-semibold text-slate-900 dark:text-slate-100 print:text-slate-900">
                      {formatMoney(row.current, settings.currency)}
                    </td>
                    <td
                      className={`px-6 py-3 text-end font-mono-nums font-semibold ${
                        row.delta === 0
                          ? 'text-slate-500'
                          : row.delta > 0
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {row.delta > 0 ? '+' : ''}
                      {formatMoney(row.delta, settings.currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {currTx.length > 0 && (
        <section className="hidden print:block rounded-xl border border-slate-300 overflow-hidden mt-4">
          <div className="px-4 py-2.5 bg-slate-100 border-b border-slate-300 text-sm font-semibold text-slate-900">
            {r.txSummary[lang]} ({currTx.length})
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-600">
                <th className="text-start px-4 py-2">{UI_COPY.finance.colDate[lang]}</th>
                <th className="text-start px-4 py-2">{UI_COPY.finance.colDesc[lang]}</th>
                <th className="text-start px-4 py-2">{UI_COPY.finance.colCategory[lang]}</th>
                <th className="text-end px-4 py-2">{UI_COPY.finance.colAmount[lang]}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {currTx.map((tx) => (
                <tr key={tx.id}>
                  <td className="px-4 py-1.5 text-slate-600">{tx.date}</td>
                  <td className="px-4 py-1.5 text-slate-900">{tx.title}</td>
                  <td className="px-4 py-1.5 text-slate-600">
                    {translateCategory(tx.category, lang)}
                  </td>
                  <td className="px-4 py-1.5 text-end font-mono-nums text-slate-900">
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amount, settings.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <YearlySummaryZakatCard
        lang={lang}
        settings={settings}
        transactions={transactions}
        wallets={wallets}
        transfers={transfers}
      />
    </div>
  );
}

import { useMemo, useState } from 'react';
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
  Flame,
  RotateCcw,
  ShieldCheck,
  Sliders,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { SavingsGoal, TransactionItem, UserSettings, WalletAccount } from '../types';
import { formatMoney, getCurrentMonthPrefix } from '../lib/formatters';
import { LANG_META, translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface RunwayAndInflationPanelProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  wallets: WalletAccount[];
  goals: SavingsGoal[];
}

function getPreviousMonthKey(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function RunwayAndInflationPanel({
  lang,
  settings,
  transactions,
  wallets,
  goals,
}: RunwayAndInflationPanelProps) {
  const rw = UI_COPY.runway;
  const inf = UI_COPY.inflation;
  const dir = LANG_META[lang].dir;

  const [bigPurchase, setBigPurchase] = useState(0);
  const [incomeDelta, setIncomeDelta] = useState(0);
  const [expenseCutPct, setExpenseCutPct] = useState(0);

  const currentMonth = getCurrentMonthPrefix();
  const prevMonth = getPreviousMonthKey(currentMonth);

  const metrics = useMemo(() => {
    const walletsBalance = wallets.reduce((sum, w) => {
      const txNet = transactions
        .filter((t) => t.walletId === w.id)
        .reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
      return sum + w.initialBalance + txNet;
    }, 0);
    const goalsSaved = goals.reduce((sum, g) => sum + g.currentAmount, 0);
    const txSavings = transactions
      .filter((t) => t.type === 'expense' && t.bucket === 'savings')
      .reduce((sum, t) => sum + t.amount, 0);

    const liquidReserve = Math.max(
      0,
      wallets.length > 0 ? walletsBalance + goalsSaved : goalsSaved + txSavings
    );

    const monthTotals = new Map<string, number>();
    const monthIncomes = new Map<string, number>();
    transactions.forEach((t) => {
      const mk = t.date.slice(0, 7);
      if (!mk) return;
      if (t.type === 'expense' && t.bucket !== 'savings') {
        monthTotals.set(mk, (monthTotals.get(mk) ?? 0) + t.amount);
      } else if (t.type === 'income') {
        monthIncomes.set(mk, (monthIncomes.get(mk) ?? 0) + t.amount);
      }
    });

    const expValues = Array.from(monthTotals.values()).filter((v) => v > 0);
    const avgMonthlyBurn =
      expValues.length > 0
        ? expValues.reduce((a, b) => a + b, 0) / expValues.length
        : Math.max(1, settings.monthlyIncomeTarget * 0.7);

    const incValues = Array.from(monthIncomes.values()).filter((v) => v > 0);
    const avgMonthlyIncome =
      incValues.length > 0
        ? incValues.reduce((a, b) => a + b, 0) / incValues.length
        : settings.monthlyIncomeTarget;

    const currentRunway = avgMonthlyBurn > 0 ? liquidReserve / avgMonthlyBurn : 0;

    const simReserve = Math.max(0, liquidReserve - bigPurchase);
    const simBurn = Math.max(1, avgMonthlyBurn * (1 - expenseCutPct / 100));
    const simIncome = Math.max(0, avgMonthlyIncome + incomeDelta);
    const simRunway = simReserve / simBurn;

    const baseNet12 = (avgMonthlyIncome - avgMonthlyBurn) * 12;
    const simNet12 = (simIncome - simBurn) * 12 - bigPurchase;
    const impact12m = simNet12 - baseNet12;

    return {
      liquidReserve,
      avgMonthlyBurn,
      avgMonthlyIncome,
      currentRunway,
      simReserve,
      simBurn,
      simRunway,
      impact12m,
      chartData: [
        {
          name: '3M',
          [rw.currentLabel[lang]]: Math.round(liquidReserve + (avgMonthlyIncome - avgMonthlyBurn) * 3),
          [rw.simulatedLabel[lang]]: Math.round(simReserve + (simIncome - simBurn) * 3),
        },
        {
          name: '6M',
          [rw.currentLabel[lang]]: Math.round(liquidReserve + (avgMonthlyIncome - avgMonthlyBurn) * 6),
          [rw.simulatedLabel[lang]]: Math.round(simReserve + (simIncome - simBurn) * 6),
        },
        {
          name: '12M',
          [rw.currentLabel[lang]]: Math.round(liquidReserve + (avgMonthlyIncome - avgMonthlyBurn) * 12),
          [rw.simulatedLabel[lang]]: Math.round(simReserve + (simIncome - simBurn) * 12),
        },
      ],
    };
  }, [wallets, goals, transactions, settings.monthlyIncomeTarget, bigPurchase, incomeDelta, expenseCutPct, lang, rw.currentLabel, rw.simulatedLabel]);

  const inflationData = useMemo(() => {
    const months = Array.from(new Set(transactions.map((t) => t.date.slice(0, 7)).filter(Boolean))).sort();
    const currKey = months.includes(currentMonth) ? currentMonth : months[months.length - 1] ?? '';
    const prevKey =
      currKey && months.includes(prevMonth)
        ? prevMonth
        : months.length >= 2
          ? months[months.indexOf(currKey) - 1] ?? ''
          : '';

    if (!currKey || !prevKey) {
      return { ready: false, items: [] as Array<{ key: string; label: string; prev: number; curr: number; delta: number; pct: number }> };
    }

    const currCat = new Map<string, number>();
    const prevCat = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .forEach((t) => {
        if (t.date.startsWith(currKey)) {
          currCat.set(t.category, (currCat.get(t.category) ?? 0) + t.amount);
        } else if (t.date.startsWith(prevKey)) {
          prevCat.set(t.category, (prevCat.get(t.category) ?? 0) + t.amount);
        }
      });

    const keys = new Set<string>([...currCat.keys(), ...prevCat.keys()]);
    const items = Array.from(keys)
      .map((k) => {
        const prev = prevCat.get(k) ?? 0;
        const curr = currCat.get(k) ?? 0;
        const delta = curr - prev;
        const pct = prev > 0 ? (delta / prev) * 100 : curr > 0 ? 100 : 0;
        return { key: k, label: translateCategory(k, lang), prev, curr, delta, pct };
      })
      .filter((item) => item.prev > 0 && item.curr > 0 && Math.abs(item.pct) >= 3)
      .sort((a, b) => b.delta - a.delta);

    return { ready: true, currKey, prevKey, items };
  }, [transactions, currentMonth, prevMonth, lang]);

  const runwayTone =
    metrics.currentRunway >= 6
      ? 'from-emerald-600 to-teal-600'
      : metrics.currentRunway >= 2
        ? 'from-amber-500 to-orange-500'
        : 'from-rose-600 to-red-600';

  const runwayLabel =
    metrics.currentRunway >= 6
      ? rw.statusStrong[lang]
      : metrics.currentRunway >= 2
        ? rw.statusBuilding[lang]
        : rw.statusCritical[lang];

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-teal-200/80 dark:border-teal-800/60 bg-white/95 dark:bg-slate-900/95 p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-cyan-600 text-white flex items-center justify-center shadow-md shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
                {rw.title[lang]}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {rw.subtitle[lang]}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setBigPurchase(0);
              setIncomeDelta(0);
              setExpenseCutPct(0);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {rw.resetBtn[lang]}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className={`rounded-2xl bg-gradient-to-br ${runwayTone} text-white p-5 shadow-md`}>
            <p className="text-xs text-white/85 font-medium">{rw.currentRunway[lang]}</p>
            <p className="font-mono-nums text-3xl font-bold mt-1">
              {metrics.currentRunway.toFixed(1)}{' '}
              <span className="text-sm font-semibold">{rw.monthsUnit[lang]}</span>
            </p>
            <p className="text-[11px] text-white/90 mt-1">{runwayLabel}</p>
          </div>
          <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-violet-50 dark:from-indigo-950/50 dark:to-violet-950/40 border border-indigo-200/80 dark:border-indigo-800/60 p-5">
            <p className="text-xs text-indigo-700 dark:text-indigo-300 font-medium">{rw.newRunway[lang]}</p>
            <p className="font-mono-nums text-3xl font-bold text-indigo-950 dark:text-indigo-100 mt-1">
              {metrics.simRunway.toFixed(1)}{' '}
              <span className="text-sm font-semibold">{rw.monthsUnit[lang]}</span>
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{rw.liquidReserve[lang]}</p>
            <p className="font-mono-nums text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mt-1">
              {formatMoney(metrics.liquidReserve, settings.currency)}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-5">
            <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{rw.projected12m[lang]}</p>
            <p
              className={`font-mono-nums text-xl sm:text-2xl font-bold mt-1 ${
                metrics.impact12m >= 0
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {metrics.impact12m >= 0 ? '+' : ''}
              {formatMoney(metrics.impact12m, settings.currency)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-4">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              {rw.subtitle[lang]}
            </p>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{rw.bigPurchase[lang]}</span>
                <span className="font-mono-nums font-bold text-rose-700 dark:text-rose-400">
                  {formatMoney(bigPurchase, settings.currency)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(200000, Math.round(metrics.avgMonthlyBurn * 4))}
                step={5000}
                value={bigPurchase}
                onChange={(e) => setBigPurchase(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{rw.incomeDelta[lang]}</span>
                <span
                  className={`font-mono-nums font-bold ${
                    incomeDelta >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {incomeDelta >= 0 ? '+' : ''}
                  {formatMoney(incomeDelta, settings.currency)}
                </span>
              </div>
              <input
                type="range"
                min={-Math.max(100000, Math.round(metrics.avgMonthlyIncome * 0.5))}
                max={Math.max(200000, Math.round(metrics.avgMonthlyIncome * 0.8))}
                step={5000}
                value={incomeDelta}
                onChange={(e) => setIncomeDelta(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">{rw.expenseCutPct[lang]}</span>
                <span className="font-mono-nums font-bold text-teal-700 dark:text-teal-400">
                  -{expenseCutPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={1}
                value={expenseCutPct}
                onChange={(e) => setExpenseCutPct(Number(e.target.value))}
                className="w-full accent-teal-600"
              />
            </div>
          </div>

          <div className="lg:col-span-7 h-[240px]" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b822" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} width={70} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    border: '1px solid #1e293b',
                    borderRadius: '10px',
                    color: '#f8fafc',
                    fontSize: '12px',
                    direction: dir,
                  }}
                />
                <Bar dataKey={rw.currentLabel[lang]} fill="#64748b" radius={[6, 6, 0, 0]} />
                <Bar dataKey={rw.simulatedLabel[lang]} fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-white/95 dark:bg-slate-900/95 p-6 shadow-sm space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-rose-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {inf.title[lang]}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {inf.subtitle[lang]}
            </p>
          </div>
        </div>

        {!inflationData.ready ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">{inf.empty[lang]}</p>
        ) : inflationData.items.length === 0 ? (
          <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 py-2">
            {inf.noHikes[lang]}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {inflationData.items.map((item) => {
              const isUp = item.delta > 0;
              return (
                <div
                  key={item.key}
                  className={`rounded-2xl border p-4 space-y-2 ${
                    isUp
                      ? 'border-rose-200 dark:border-rose-800/70 bg-rose-50/50 dark:bg-rose-950/25'
                      : 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/50 dark:bg-emerald-950/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {item.label}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono-nums font-bold ${
                        isUp
                          ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/60 dark:text-rose-200'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200'
                      }`}
                    >
                      {isUp ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                      {isUp ? '+' : ''}
                      {Math.round(item.pct)}%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono-nums text-slate-600 dark:text-slate-400">
                    <span>
                      {inf.prevMonth[lang]}: {formatMoney(item.prev, settings.currency)}
                    </span>
                    <span>
                      {inf.currMonth[lang]}: {formatMoney(item.curr, settings.currency)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60 flex items-center justify-between text-xs">
                    <span className={isUp ? 'text-rose-700 dark:text-rose-300 font-semibold' : 'text-emerald-700 dark:text-emerald-300 font-semibold'}>
                      {isUp ? inf.extraCost[lang] : inf.savedCost[lang]}:{' '}
                      <span className="font-mono-nums">
                        {isUp ? '+' : ''}
                        {formatMoney(item.delta, settings.currency)}
                      </span>
                    </span>
                  </div>
                  {isUp && (
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
                      {inf.annualImpact[lang]}: +{formatMoney(item.delta * 12, settings.currency)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

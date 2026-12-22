import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RotateCcw, ShieldCheck, Sliders } from 'lucide-react';
import type { TransactionItem, UserSettings, WalletAccount, WalletTransfer } from '../types';
import { computeDailyRecovery } from '../lib/dailyRecovery';
import { computeWalletLiveBalances } from './FinanceInsightsPanels';
import { formatMoney, getCurrentMonthPrefix } from '../lib/formatters';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

interface RunwayWhatIfCardProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  wallets: WalletAccount[];
  transfers?: WalletTransfer[];
}

export function RunwayWhatIfCard({
  lang,
  settings,
  transactions,
  wallets,
  transfers = [],
}: RunwayWhatIfCardProps) {
  const wi = UI_COPY.whatIfSim;
  const dir = LANG_META[lang].dir;

  const [installmentAmt, setInstallmentAmt] = useState(0);
  const [installmentMonths, setInstallmentMonths] = useState(6);
  const [incomeChangePct, setIncomeChangePct] = useState(0);
  const [fixedDelta, setFixedDelta] = useState(0);
  const [inflationPct, setInflationPct] = useState(0);

  const stepAmount = settings.currency === 'XOF' ? 10000 : 100;
  const maxInstallment = settings.currency === 'XOF' ? 3000000 : 25000;
  const maxFixed = settings.currency === 'XOF' ? 300000 : 3000;

  const sim = useMemo(() => {
    const currentMonth = getCurrentMonthPrefix();
    const recovery = computeDailyRecovery({ transactions, settings, monthPrefix: currentMonth });
    const walletBalances = computeWalletLiveBalances(wallets, transactions, transfers);
    let walletsTotal = 0;
    walletBalances.forEach((v) => {
      if (v > 0) walletsTotal += v;
    });

    const liquidReserve = Math.max(0, walletsTotal + Math.max(0, recovery.remainingCash));

    // Average monthly income & expense across logged months
    const expMap = new Map<string, number>();
    const incMap = new Map<string, number>();
    transactions.forEach((t) => {
      const m = t.date.slice(0, 7);
      if (t.type === 'expense' && t.bucket !== 'savings') {
        expMap.set(m, (expMap.get(m) ?? 0) + t.amount);
      } else if (t.type === 'income') {
        incMap.set(m, (incMap.get(m) ?? 0) + t.amount);
      }
    });

    const expVals = Array.from(expMap.values()).filter((v) => v > 0);
    const incVals = Array.from(incMap.values()).filter((v) => v > 0);

    const avgExpense =
      expVals.length > 0
        ? expVals.reduce((s, v) => s + v, 0) / expVals.length
        : Math.max(recovery.monthExpense, settings.monthlyIncomeTarget * 0.65);

    const avgIncome =
      incVals.length > 0
        ? incVals.reduce((s, v) => s + v, 0) / incVals.length
        : Math.max(recovery.baseMonthly + recovery.sideWorkIncome, settings.monthlyIncomeTarget);

    const essentialBurn = Math.max(1, avgExpense);
    const currentRunwayMonths = liquidReserve / essentialBurn;

    const monthlyInstallment =
      installmentAmt > 0 && installmentMonths > 0 ? installmentAmt / installmentMonths : 0;
    const simulatedIncome = Math.max(0, avgIncome * (1 + incomeChangePct / 100));
    const inflationMultiplier = 1 + inflationPct / 100;

    const points: Array<{ month: string; baseline: number; scenario: number }> = [];
    let baseBal = liquidReserve;
    let scenBal = liquidReserve;

    for (let i = 0; i <= 12; i++) {
      points.push({
        month: i === 0 ? (lang === 'ar' ? 'الآن' : lang === 'fr' ? 'Maint.' : 'Now') : `${i}`,
        baseline: Math.round(baseBal),
        scenario: Math.round(scenBal),
      });
      baseBal += avgIncome - avgExpense;
      const scenExp =
        avgExpense * inflationMultiplier +
        fixedDelta +
        (i < installmentMonths ? monthlyInstallment : 0);
      scenBal += simulatedIncome - scenExp;
    }

    const diff12m = points[12].scenario - points[12].baseline;

    return {
      liquidReserve,
      avgExpense,
      avgIncome,
      currentRunwayMonths,
      points,
      diff12m,
    };
  }, [transactions, settings, wallets, transfers, installmentAmt, installmentMonths, incomeChangePct, fixedDelta, inflationPct, lang]);

  const handleReset = () => {
    setInstallmentAmt(0);
    setInstallmentMonths(6);
    setIncomeChangePct(0);
    setFixedDelta(0);
    setInflationPct(0);
  };

  return (
    <section
      dir={dir}
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-violet-600 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {wi.title[lang]}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {wi.subtitle[lang]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          {wi.reset[lang]}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/70 dark:bg-indigo-950/30 p-4 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-indigo-800 dark:text-indigo-200">
              {wi.runwayLabel[lang]}
            </p>
            <p className="font-mono-nums text-2xl font-extrabold text-indigo-950 dark:text-indigo-100 mt-1">
              {sim.currentRunwayMonths.toFixed(1)}{' '}
              <span className="text-sm font-semibold">{wi.monthsWord[lang]}</span>
            </p>
          </div>
          <ShieldCheck className="w-9 h-9 text-indigo-600/80 dark:text-indigo-400 shrink-0" />
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            sim.diff12m >= 0
              ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30'
              : 'border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30'
          }`}
        >
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {wi.impact12m[lang]}
          </p>
          <p
            className={`font-mono-nums text-2xl font-extrabold mt-1 privacy-blur ${
              sim.diff12m >= 0
                ? 'text-emerald-700 dark:text-emerald-300'
                : 'text-rose-700 dark:text-rose-300'
            }`}
          >
            {sim.diff12m >= 0 ? '+' : ''}
            {formatMoney(sim.diff12m, settings.currency)}
          </p>
        </div>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/60 dark:bg-slate-950/40 p-4 text-xs">
        <label className="space-y-1.5">
          <div className="flex justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <span>{wi.installmentAmt[lang]}</span>
            <span className="font-mono-nums text-indigo-700 dark:text-indigo-300 privacy-blur">
              {formatMoney(installmentAmt, settings.currency)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={maxInstallment}
            step={stepAmount}
            value={installmentAmt}
            onChange={(e) => setInstallmentAmt(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <span>{wi.installmentMonths[lang]}</span>
            <span className="font-mono-nums text-indigo-700 dark:text-indigo-300">
              {installmentMonths} {wi.monthsWord[lang]}
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={24}
            step={1}
            value={installmentMonths}
            onChange={(e) => setInstallmentMonths(Number(e.target.value))}
            className="w-full accent-indigo-600"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <span>{wi.incomeChangePct[lang]}</span>
            <span className="font-mono-nums text-teal-700 dark:text-teal-300">
              {incomeChangePct > 0 ? `+${incomeChangePct}%` : `${incomeChangePct}%`}
            </span>
          </div>
          <input
            type="range"
            min={-100}
            max={100}
            step={5}
            value={incomeChangePct}
            onChange={(e) => setIncomeChangePct(Number(e.target.value))}
            className="w-full accent-teal-600"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <span>{wi.fixedDelta[lang]}</span>
            <span className="font-mono-nums text-amber-700 dark:text-amber-300 privacy-blur">
              {formatMoney(fixedDelta, settings.currency)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={maxFixed}
            step={stepAmount / 2}
            value={fixedDelta}
            onChange={(e) => setFixedDelta(Number(e.target.value))}
            className="w-full accent-amber-600"
          />
        </label>

        <label className="space-y-1.5">
          <div className="flex justify-between gap-2 font-semibold text-slate-700 dark:text-slate-200">
            <span>{wi.inflationPct[lang]}</span>
            <span className="font-mono-nums text-rose-700 dark:text-rose-300">{inflationPct}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={30}
            step={1}
            value={inflationPct}
            onChange={(e) => setInflationPct(Number(e.target.value))}
            className="w-full accent-rose-600"
          />
        </label>
      </div>

      {/* 12-Month Comparative LineChart */}
      <div className="h-64 w-full rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/40 dark:bg-slate-950/40 p-3">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={sim.points} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
            <XAxis dataKey="month" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} width={60} />
            <Tooltip
              formatter={(value: unknown, name: unknown) => {
                const n = Array.isArray(value) ? Number(value[0] ?? 0) : Number(value ?? 0);
                return [
                  formatMoney(n, settings.currency),
                  name === 'baseline' ? wi.baselineLine[lang] : wi.scenarioLine[lang],
                ];
              }}
            />
            <Legend
              formatter={(value) =>
                value === 'baseline' ? wi.baselineLine[lang] : wi.scenarioLine[lang]
              }
            />
            <Line
              type="monotone"
              dataKey="baseline"
              stroke="#0d9488"
              strokeWidth={2.5}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="scenario"
              stroke="#7c3aed"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}

import { useMemo } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Sparkles, Target } from 'lucide-react';
import type {
  DebtRecord,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
} from '../types';
import { computeDailyRecovery } from '../lib/dailyRecovery';
import { computeWalletLiveBalances } from './FinanceInsightsPanels';
import { formatMoney, getCurrentMonthPrefix } from '../lib/formatters';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

interface FinancialHealthScoreCardProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  wallets: WalletAccount[];
  transfers?: WalletTransfer[];
  debts?: DebtRecord[];
  onOpenAdvisorChat?: () => void;
}

type PillarKey = 'savings' | 'discipline' | 'runway' | 'debt' | 'diversity';

interface PillarItem {
  key: PillarKey;
  label: string;
  score: number; // 0..20
  detail: string;
  fix: string;
  barColor: string;
}

export function FinancialHealthScoreCard({
  lang,
  settings,
  transactions,
  wallets,
  transfers = [],
  debts = [],
  onOpenAdvisorChat,
}: FinancialHealthScoreCardProps) {
  const hs = UI_COPY.healthScore;
  const dir = LANG_META[lang].dir;

  const analysis = useMemo(() => {
    const currentMonth = getCurrentMonthPrefix();
    const monthTx = transactions.filter((t) => t.date.startsWith(currentMonth));
    const recovery = computeDailyRecovery({ transactions, settings, monthPrefix: currentMonth });

    const totalIncome = recovery.baseMonthly + recovery.sideWorkIncome;
    const totalExpense = recovery.monthExpense;
    const monthSavings = recovery.monthSavings;
    const netSurplus = totalIncome - totalExpense;
    const savingsRate = totalIncome > 0 ? Math.max(0, (netSurplus + monthSavings) / totalIncome) : 0;

    // 1. Savings & Surplus (0..20)
    // Full 20 pts at >= 25% savings/surplus rate
    const savingsScore =
      totalIncome <= 0
        ? 6
        : Math.round(Math.min(20, Math.max(0, (Math.max(0, netSurplus) / totalIncome / 0.25) * 20)));

    // 2. Daily Discipline (0..20)
    let disciplineScore = 20;
    if (recovery.status === 'critical') disciplineScore = 3;
    else if (recovery.status === 'over_today') {
      const ratio = recovery.dailyBudgetBeforeToday > 0 ? recovery.overrunToday / recovery.dailyBudgetBeforeToday : 1;
      disciplineScore = Math.max(5, Math.round(14 - ratio * 6));
    } else if (recovery.status === 'pace_warn') {
      disciplineScore = 12;
    } else if (totalIncome > 0 && totalExpense > 0) {
      disciplineScore = 20;
    } else {
      disciplineScore = 15;
    }

    // 3. Emergency Runway (0..20) — full 20 at >= 6 months liquid coverage
    const walletBalances = computeWalletLiveBalances(wallets, transactions, transfers);
    let walletsTotal = 0;
    walletBalances.forEach((v) => {
      if (v > 0) walletsTotal += v;
    });
    const liquidReserve = walletsTotal + Math.max(0, recovery.remainingCash);

    const monthlyExpenseBuckets = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .forEach((t) => {
        const m = t.date.slice(0, 7);
        monthlyExpenseBuckets.set(m, (monthlyExpenseBuckets.get(m) ?? 0) + t.amount);
      });
    const bucketValues = Array.from(monthlyExpenseBuckets.values()).filter((v) => v > 0);
    const avgMonthlyBurn =
      bucketValues.length > 0
        ? bucketValues.reduce((s, v) => s + v, 0) / bucketValues.length
        : Math.max(totalExpense, settings.monthlyIncomeTarget * 0.7);
    const runwayMonths = avgMonthlyBurn > 0 ? liquidReserve / avgMonthlyBurn : liquidReserve > 0 ? 6 : 0;
    const runwayScore = Math.round(Math.min(20, Math.max(0, (runwayMonths / 6) * 20)));

    // 4. Debt Burden (0..20) — monthly installments / totalIncome
    const owedByMe = debts.filter((d) => d.kind === 'owed_by_me' && d.totalAmount > d.paidAmount);
    const totalMonthlyDebt = owedByMe.reduce((s, d) => {
      if (d.monthlyInstallment > 0) return s + d.monthlyInstallment;
      return s + (d.totalAmount - d.paidAmount) / 12;
    }, 0);
    const debtRatio = totalIncome > 0 ? totalMonthlyDebt / totalIncome : owedByMe.length > 0 ? 0.5 : 0;
    const debtScore =
      owedByMe.length === 0
        ? 20
        : Math.round(Math.min(20, Math.max(0, (1 - debtRatio / 0.5) * 20)));

    // 5. Income Diversity (0..20) — multiple streams & side-income share
    const distinctIncomeCats = new Set(
      monthTx.filter((t) => t.type === 'income' && t.amount > 0).map((t) => t.category)
    );
    const hasBase = recovery.baseMonthly > 0;
    const hasSide = recovery.sideWorkIncome > 0;
    const streamCount = (hasBase ? 1 : 0) + (hasSide ? 1 : 0) + Math.max(0, distinctIncomeCats.size - 2);
    const sideShare = totalIncome > 0 ? recovery.sideWorkIncome / totalIncome : 0;
    let diversityScore = 0;
    if (totalIncome <= 0) diversityScore = 4;
    else if (streamCount >= 3) diversityScore = 20;
    else if (streamCount === 2) diversityScore = sideShare >= 0.15 ? 18 : 14;
    else diversityScore = 9;

    const pillars: PillarItem[] = [
      {
        key: 'savings',
        label: hs.pillarSavings[lang],
        score: savingsScore,
        detail: `${Math.round(Math.min(999, savingsRate * 100))}%`,
        fix: hs.fixSavings[lang],
        barColor: savingsScore >= 15 ? 'bg-emerald-500' : savingsScore >= 10 ? 'bg-amber-500' : 'bg-rose-500',
      },
      {
        key: 'discipline',
        label: hs.pillarDiscipline[lang],
        score: disciplineScore,
        detail: `${formatMoney(recovery.safeDailyNow, settings.currency)} / d`,
        fix: hs.fixDiscipline[lang],
        barColor: disciplineScore >= 15 ? 'bg-teal-500' : disciplineScore >= 10 ? 'bg-amber-500' : 'bg-rose-500',
      },
      {
        key: 'runway',
        label: hs.pillarRunway[lang],
        score: runwayScore,
        detail: `${runwayMonths.toFixed(1)} mo`,
        fix: hs.fixRunway[lang],
        barColor: runwayScore >= 15 ? 'bg-indigo-500' : runwayScore >= 10 ? 'bg-amber-500' : 'bg-rose-500',
      },
      {
        key: 'debt',
        label: hs.pillarDebt[lang],
        score: debtScore,
        detail: `${Math.round(Math.min(999, debtRatio * 100))}%`,
        fix: hs.fixDebt[lang],
        barColor: debtScore >= 15 ? 'bg-sky-500' : debtScore >= 10 ? 'bg-amber-500' : 'bg-rose-500',
      },
      {
        key: 'diversity',
        label: hs.pillarDiversity[lang],
        score: diversityScore,
        detail: `${streamCount}`,
        fix: hs.fixDiversity[lang],
        barColor: diversityScore >= 15 ? 'bg-violet-500' : diversityScore >= 10 ? 'bg-amber-500' : 'bg-rose-500',
      },
    ];

    const totalScore = pillars.reduce((s, p) => s + p.score, 0);
    const weakest = [...pillars].sort((a, b) => a.score - b.score)[0];

    return { totalScore, pillars, weakest };
  }, [transactions, settings, wallets, transfers, debts, lang, hs]);

  const gradeInfo =
    analysis.totalScore >= 80
      ? { label: hs.excellent[lang], stroke: '#10b981', text: 'text-emerald-600 dark:text-emerald-400', badge: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60' }
      : analysis.totalScore >= 60
        ? { label: hs.good[lang], stroke: '#0d9488', text: 'text-teal-600 dark:text-teal-400', badge: 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border-teal-200 dark:border-teal-800/60' }
        : analysis.totalScore >= 40
          ? { label: hs.fair[lang], stroke: '#f59e0b', text: 'text-amber-600 dark:text-amber-400', badge: 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60' }
          : { label: hs.needsWork[lang], stroke: '#e11d48', text: 'text-rose-600 dark:text-rose-400', badge: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60' };

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (analysis.totalScore / 100) * circumference;

  return (
    <section
      dir={dir}
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {hs.title[lang]}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {hs.subtitle[lang]}
            </p>
          </div>
        </div>
        {onOpenAdvisorChat && (
          <button
            type="button"
            onClick={onOpenAdvisorChat}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 text-white text-xs sm:text-sm font-semibold shadow-sm cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {UI_COPY.aiChat.button[lang]}
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Circular Score Gauge */}
        <div className="lg:col-span-4 flex flex-col items-center justify-center py-2">
          <div className="relative w-40 h-40 flex items-center justify-center">
            <svg className="w-40 h-40 -rotate-90" viewBox="0 0 144 144" aria-hidden="true">
              <circle
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                strokeWidth="12"
                className="stroke-slate-200 dark:stroke-slate-800"
              />
              <circle
                cx="72"
                cy="72"
                r={radius}
                fill="none"
                stroke={gradeInfo.stroke}
                strokeWidth="12"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className="transition-all duration-700 ease-out"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`font-mono-nums text-4xl font-extrabold ${gradeInfo.text}`}>
                {analysis.totalScore}
              </span>
              <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                / 100
              </span>
            </div>
          </div>
          <span
            className={`mt-2 inline-flex items-center px-3 py-1 rounded-full border text-xs font-bold ${gradeInfo.badge}`}
          >
            {gradeInfo.label}
          </span>
        </div>

        {/* 5 Pillar Breakdown */}
        <div className="lg:col-span-8 space-y-3">
          {analysis.pillars.map((pillar) => {
            const pct = Math.round((pillar.score / 20) * 100);
            return (
              <div key={pillar.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800 dark:text-slate-100">
                    {pillar.label}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-nums text-[11px] text-slate-500 dark:text-slate-400 privacy-blur">
                      {pillar.detail}
                    </span>
                    <span className="font-mono-nums font-bold text-slate-900 dark:text-slate-100 min-w-[42px] text-end">
                      {pillar.score}/20
                    </span>
                  </div>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${pillar.barColor}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Diagnosis & Actionable Fix */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
        <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-amber-900 dark:text-amber-200">{hs.weakestTitle[lang]}</p>
            <p className="font-semibold text-slate-800 dark:text-slate-100">
              {analysis.weakest.label} ({analysis.weakest.score}/20)
            </p>
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/25 p-4 flex items-start gap-3">
          {analysis.totalScore >= 85 ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <Target className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          )}
          <div className="text-xs space-y-1">
            <p className="font-bold text-emerald-900 dark:text-emerald-200">{hs.actionTitle[lang]}</p>
            <p className="text-slate-700 dark:text-slate-200 leading-relaxed">
              {analysis.totalScore >= 85 ? hs.keepUp[lang] : analysis.weakest.fix}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}

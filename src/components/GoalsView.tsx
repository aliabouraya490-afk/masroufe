import { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Calculator,
  ChevronDown,
  ChevronUp,
  History,
  Pencil,
  Plus,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import type { SavingsGoal, TransactionItem, UserSettings } from '../types';
import { formatArabicDate, formatMoney, getCurrentMonthPrefix, getTodayISO } from '../lib/formatters';
import { GOAL_CAT_TR, UI_COPY, type Lang } from '../i18n/translations';

interface GoalMovement {
  id: string;
  goalId: string;
  type: 'deposit' | 'withdraw';
  amount: number;
  note: string;
  date: string;
  balanceAfter: number;
  remainingAfter: number;
}

interface GoalsViewProps {
  lang: Lang;
  settings: UserSettings;
  goals: SavingsGoal[];
  transactions: TransactionItem[];
  onOpenNew: () => void;
  onEdit: (goal: SavingsGoal) => void;
  onContribute: (goalId: string, newCurrentAmount: number, note?: string) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
  onAskAdvisor?: (question?: string) => void;
}

function getHistoryKey(ownerId: string): string {
  return `mizan_goal_history_${ownerId || 'local'}`;
}

function loadGoalHistory(ownerId: string): GoalMovement[] {
  try {
    const raw = window.localStorage.getItem(getHistoryKey(ownerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as GoalMovement[]) : [];
  } catch {
    return [];
  }
}

function saveGoalHistory(ownerId: string, items: GoalMovement[]): void {
  try {
    window.localStorage.setItem(getHistoryKey(ownerId), JSON.stringify(items.slice(0, 200)));
  } catch {
    // ignore storage quota errors
  }
}

function getDaysUntil(deadlineISO: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadlineISO)) return 0;
  const [y, m, d] = deadlineISO.split('-').map(Number);
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function GoalsView({
  lang,
  settings,
  goals,
  transactions,
  onOpenNew,
  onEdit,
  onContribute,
  onDelete,
  onAskAdvisor,
}: GoalsViewProps) {
  const g = UI_COPY.goals;
  const cm = UI_COPY.common;

  const [modeMap, setModeMap] = useState<Record<string, 'deposit' | 'withdraw'>>({});
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [history, setHistory] = useState<GoalMovement[]>(() => loadGoalHistory(settings.ownerId));
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});

  const [calcTargetMonths, setCalcTargetMonths] = useState(6);

  const monthPrefix = getCurrentMonthPrefix();
  const actualMonthlyNeeds = transactions
    .filter((t) => t.date.startsWith(monthPrefix) && t.bucket === 'needs')
    .reduce((s, t) => s + t.amount, 0);
  const estimatedNeeds =
    actualMonthlyNeeds > 0
      ? actualMonthlyNeeds
      : ((settings.monthlyIncomeTarget || 10000) * settings.needsPct) / 100;
  const recommendedEmergency = estimatedNeeds * calcTargetMonths;

  const totalSaved = goals.reduce((s, x) => s + x.currentAmount, 0);
  const totalTarget = goals.reduce((s, x) => s + x.targetAmount, 0);
  const totalNeeded = Math.max(0, totalTarget - totalSaved);
  const overallPct = totalTarget > 0 ? Math.min(100, Math.round((totalSaved / totalTarget) * 100)) : 0;
  const totalWithdrawn = useMemo(
    () =>
      history
        .filter((h) => h.type === 'withdraw')
        .reduce((s, h) => s + h.amount, 0),
    [history]
  );

  const handleAction = async (goal: SavingsGoal) => {
    const mode = modeMap[goal.id] ?? 'deposit';
    const raw = Number(amountDrafts[goal.id] || 0);
    if (!Number.isFinite(raw) || raw <= 0) return;

    if (mode === 'withdraw' && raw > goal.currentAmount) {
      setErrorMap((prev) => ({ ...prev, [goal.id]: g.exceedsBalanceError[lang] }));
      return;
    }

    setErrorMap((prev) => ({ ...prev, [goal.id]: '' }));
    const note = (noteDrafts[goal.id] ?? '').trim();
    const newBalance =
      mode === 'withdraw' ? Math.max(0, goal.currentAmount - raw) : goal.currentAmount + raw;
    const remainingAfter = Math.max(0, goal.targetAmount - newBalance);

    await onContribute(goal.id, newBalance, note);

    const entry: GoalMovement = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      goalId: goal.id,
      type: mode,
      amount: raw,
      note,
      date: getTodayISO(),
      balanceAfter: newBalance,
      remainingAfter,
    };
    const nextHistory = [entry, ...history];
    setHistory(nextHistory);
    saveGoalHistory(settings.ownerId, nextHistory);

    setAmountDrafts((prev) => ({ ...prev, [goal.id]: '' }));
    setNoteDrafts((prev) => ({ ...prev, [goal.id]: '' }));
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {g.title[lang]}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {g.totalSaved[lang]}:{' '}
            <span className="font-mono-nums font-semibold text-teal-700 dark:text-teal-400 privacy-blur">
              {formatMoney(totalSaved, settings.currency)}
            </span>{' '}
            {g.ofTotal[lang]}{' '}
            <span className="font-mono-nums font-semibold text-slate-700 dark:text-slate-300 privacy-blur">
              {formatMoney(totalTarget, settings.currency)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 text-white cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {g.newGoal[lang]}
        </button>
      </div>

      {/* Overall Summary KPI Strip */}
      {goals.length > 0 && (
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-teal-200/80 dark:border-teal-800/60 bg-teal-50/70 dark:bg-teal-950/30 p-3.5">
              <p className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                {g.savedLabel[lang]}
              </p>
              <p className="font-mono-nums text-lg font-bold text-teal-950 dark:text-teal-100 mt-1 privacy-blur">
                {formatMoney(totalSaved, settings.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-950/50 p-3.5">
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {g.targetLabel[lang]}
              </p>
              <p className="font-mono-nums text-lg font-bold text-slate-900 dark:text-slate-100 mt-1 privacy-blur">
                {formatMoney(totalTarget, settings.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/30 p-3.5">
              <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
                {g.neededTotalLabel[lang]}
              </p>
              <p className="font-mono-nums text-lg font-bold text-amber-950 dark:text-amber-100 mt-1 privacy-blur">
                {formatMoney(totalNeeded, settings.currency)}
              </p>
            </div>
            <div className="rounded-xl border border-rose-200/80 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/25 p-3.5">
              <p className="text-[11px] font-medium text-rose-800 dark:text-rose-300">
                {g.totalWithdrawnLabel[lang]}
              </p>
              <p className="font-mono-nums text-lg font-bold text-rose-950 dark:text-rose-100 mt-1 privacy-blur">
                {formatMoney(totalWithdrawn, settings.currency)}
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                {g.overallProgress[lang]}
              </span>
              <span className="font-mono-nums font-bold text-teal-700 dark:text-teal-300">
                {overallPct}%
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all duration-500"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>
        </section>
      )}

      {/* Smart Savings Advisor */}
      {onAskAdvisor && (
        <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/70 via-white to-teal-50/60 dark:from-indigo-950/35 dark:via-slate-900 dark:to-teal-950/25 p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
                  {lang === 'ar'
                    ? 'المستشار الذكي للادخار'
                    : lang === 'fr'
                      ? 'Conseiller IA d’épargne'
                      : 'Smart Savings Advisor'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  {lang === 'ar'
                    ? 'يقرأ أهدافك والمبلغ المتبقي ومواعيدك ليقترح عليك خطة ادخار عملية أو يقيّم أي سحب قبل تنفيذه.'
                    : lang === 'fr'
                      ? 'Analyse vos objectifs, le reste à épargner et vos échéances pour guider vos dépôts et retraits.'
                      : 'Reads your goals, remaining amounts, and deadlines to guide deposits and withdrawals.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onAskAdvisor()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 text-white shadow-sm cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'ar'
                ? 'اسأل المستشار'
                : lang === 'fr'
                  ? 'Demander au conseiller'
                  : 'Ask Advisor'}
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {(lang === 'ar'
              ? [
                  'كم يجب أن أدّخر يومياً وشهرياً لأصل إلى جميع أهدافي قبل موعدها؟',
                  'هل أستطيع السحب من مدخراتي الآن دون تعثّر خطتي؟',
                  'أين أستطيع تقليص مصاريفي لزيادة الادخار هذا الشهر؟',
                  'رتّب لي أولوية تمويل أهدافي الحالية حسب الأهمية والموعد',
                ]
              : lang === 'fr'
                ? [
                    'Combien épargner par jour et par mois pour atteindre mes objectifs à temps ?',
                    'Puis-je retirer de mon épargne maintenant sans compromettre mon plan ?',
                    'Où réduire mes dépenses pour épargner plus ce mois-ci ?',
                    'Classe mes objectifs par priorité selon le montant restant et la date',
                  ]
                : [
                    'How much should I save daily and monthly to hit all my goals on time?',
                    'Can I safely withdraw from my savings right now without hurting my plan?',
                    'Where can I cut spending to save more this month?',
                    'Rank my current savings goals by priority and deadline',
                  ]
            ).map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onAskAdvisor(q)}
                className="px-3 py-1.5 rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-white/90 dark:bg-slate-900/90 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer text-start"
              >
                {q}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Goals Grid */}
      {goals.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">{g.empty[lang]}</p>
          <button
            type="button"
            onClick={onOpenNew}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
          >
            {g.createFirst[lang]}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {goals.map((goal) => {
            const pct =
              goal.targetAmount > 0
                ? Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100))
                : 0;
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const daysLeft = getDaysUntil(goal.deadline);
            const monthsLeft = daysLeft > 0 ? Math.max(1, daysLeft / 30) : 0;
            const requiredMonthly =
              remaining > 0 && monthsLeft > 0 ? Math.ceil(remaining / monthsLeft) : 0;
            const requiredDaily =
              remaining > 0 && daysLeft > 0 ? Math.ceil(remaining / daysLeft) : 0;
            const monthsByPlan =
              goal.monthlyContribution > 0 && remaining > 0
                ? Math.ceil(remaining / goal.monthlyContribution)
                : 0;

            const mode = modeMap[goal.id] ?? 'deposit';
            const draftVal = Number(amountDrafts[goal.id] || 0);
            const hasPreview = Number.isFinite(draftVal) && draftVal > 0;
            const previewBalance =
              mode === 'withdraw'
                ? Math.max(0, goal.currentAmount - draftVal)
                : goal.currentAmount + draftVal;
            const previewNeeded = Math.max(0, goal.targetAmount - previewBalance);
            const goalHistory = history.filter((h) => h.goalId === goal.id);
            const isHistOpen = Boolean(expandedHistory[goal.id]);

            return (
              <div
                key={goal.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 flex flex-col gap-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      {GOAL_CAT_TR[goal.category][lang]} · {g.deadlinePrefix[lang]}{' '}
                      {formatArabicDate(goal.deadline, lang)}
                    </p>
                    <h3 className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                      {goal.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onAskAdvisor && (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAdvisor(
                            lang === 'ar'
                              ? `حلّل لي هدف «${goal.title}» (المُدّخر: ${formatMoney(goal.currentAmount, settings.currency)}، الهدف: ${formatMoney(goal.targetAmount, settings.currency)}، المتبقي: ${formatMoney(remaining, settings.currency)}، الموعد: ${goal.deadline}). كيف أصل إليه أسرع وهل يمكن السحب منه بأمان؟`
                              : lang === 'fr'
                                ? `Analyse mon objectif « ${goal.title} » (épargné : ${formatMoney(goal.currentAmount, settings.currency)}, cible : ${formatMoney(goal.targetAmount, settings.currency)}, reste : ${formatMoney(remaining, settings.currency)}, échéance : ${goal.deadline}). Comment l’atteindre plus vite ?`
                                : `Analyze my goal "${goal.title}" (saved: ${formatMoney(goal.currentAmount, settings.currency)}, target: ${formatMoney(goal.targetAmount, settings.currency)}, remaining: ${formatMoney(remaining, settings.currency)}, deadline: ${goal.deadline}). How can I reach it faster or withdraw safely?`
                          )
                        }
                        aria-label={UI_COPY.aiChat.button[lang]}
                        title={UI_COPY.aiChat.button[lang]}
                        className="p-1.5 rounded-md text-indigo-500 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(goal)}
                      aria-label={cm.edit[lang]}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(goal.id)}
                      aria-label={cm.delete[lang]}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 3-Box Goal Breakdown */}
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/60 dark:border-teal-800/50 p-2.5">
                    <p className="text-[10px] font-medium text-teal-800 dark:text-teal-300">
                      {g.savedLabel[lang]}
                    </p>
                    <p className="font-mono-nums text-xs sm:text-sm font-bold text-teal-950 dark:text-teal-100 mt-0.5 privacy-blur">
                      {formatMoney(goal.currentAmount, settings.currency)}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950/50 border border-slate-200/80 dark:border-slate-800 p-2.5">
                    <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {g.targetLabel[lang]}
                    </p>
                    <p className="font-mono-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5 privacy-blur">
                      {formatMoney(goal.targetAmount, settings.currency)}
                    </p>
                  </div>
                  <div
                    className={`rounded-xl border p-2.5 ${
                      remaining === 0
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                        : 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-800/60'
                    }`}
                  >
                    <p
                      className={`text-[10px] font-medium ${
                        remaining === 0
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {g.neededToGoal[lang]}
                    </p>
                    <p
                      className={`font-mono-nums text-xs sm:text-sm font-bold mt-0.5 privacy-blur ${
                        remaining === 0
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      {remaining === 0 ? '0' : formatMoney(remaining, settings.currency)}
                    </p>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1.5">
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        remaining === 0 ? 'bg-emerald-500' : 'bg-teal-700 dark:bg-teal-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span className="font-mono-nums font-bold text-slate-700 dark:text-slate-200">
                      {pct}%
                    </span>
                    {remaining === 0 ? (
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        {g.completed[lang]}
                      </span>
                    ) : daysLeft > 0 ? (
                      <span className="font-mono-nums">
                        {daysLeft} {g.daysLeftWord[lang]}
                      </span>
                    ) : (
                      <span className="font-semibold text-rose-600 dark:text-rose-400">
                        {g.deadlinePassed[lang]}
                      </span>
                    )}
                  </div>
                </div>

                {/* Required Monthly & Daily Pace */}
                {remaining > 0 && (
                  <div className="rounded-xl border border-indigo-200/70 dark:border-indigo-800/50 bg-indigo-50/60 dark:bg-indigo-950/25 px-3.5 py-2.5 text-xs space-y-1">
                    {requiredMonthly > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-indigo-900 dark:text-indigo-200 font-medium">
                          {g.requiredMonthly[lang]}:
                        </span>
                        <span className="font-mono-nums font-bold text-indigo-800 dark:text-indigo-200 privacy-blur">
                          {formatMoney(requiredMonthly, settings.currency)}
                        </span>
                      </div>
                    )}
                    {requiredDaily > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-indigo-800/90 dark:text-indigo-300">
                          {g.requiredDaily[lang]}:
                        </span>
                        <span className="font-mono-nums font-semibold text-indigo-700 dark:text-indigo-300 privacy-blur">
                          {formatMoney(requiredDaily, settings.currency)}
                        </span>
                      </div>
                    )}
                    {monthsByPlan > 0 && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 pt-0.5 border-t border-indigo-200/50 dark:border-indigo-800/40">
                        ~{monthsByPlan} {g.approxMonths[lang]}{' '}
                        {formatMoney(goal.monthlyContribution, settings.currency)}{' '}
                        {g.perMonth[lang]}
                      </p>
                    )}
                  </div>
                )}

                {/* Deposit / Withdraw Controls */}
                <div className="mt-auto space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setModeMap((prev) => ({ ...prev, [goal.id]: 'deposit' }));
                        setErrorMap((prev) => ({ ...prev, [goal.id]: '' }));
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                        mode === 'deposit'
                          ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <ArrowUpCircle className="w-3.5 h-3.5" />
                      {g.depositTab[lang]}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setModeMap((prev) => ({ ...prev, [goal.id]: 'withdraw' }));
                        setErrorMap((prev) => ({ ...prev, [goal.id]: '' }));
                      }}
                      className={`inline-flex items-center justify-center gap-1.5 py-1.5 rounded-lg font-semibold transition-colors cursor-pointer ${
                        mode === 'withdraw'
                          ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-300 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <ArrowDownCircle className="w-3.5 h-3.5" />
                      {g.withdrawTab[lang]}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      placeholder={
                        mode === 'withdraw'
                          ? g.withdrawPlaceholder[lang]
                          : g.quickDepositPlaceholder[lang]
                      }
                      value={amountDrafts[goal.id] ?? ''}
                      onChange={(e) => {
                        setAmountDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }));
                        setErrorMap((prev) => ({ ...prev, [goal.id]: '' }));
                      }}
                      className="flex-1 px-3 py-2 text-xs font-mono-nums rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAction(goal)}
                      className={`px-3.5 py-2 text-xs font-bold rounded-xl cursor-pointer whitespace-nowrap transition-colors ${
                        mode === 'withdraw'
                          ? 'border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70'
                          : 'border border-teal-300 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-950/70'
                      }`}
                    >
                      {mode === 'withdraw' ? g.withdrawBtn[lang] : g.addDeposit[lang]}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      placeholder={g.reasonPlaceholder[lang]}
                      value={noteDrafts[goal.id] ?? ''}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                      }
                      className="flex-1 px-3 py-1.5 text-[11px] rounded-lg bg-slate-50/70 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-200"
                    />
                    {mode === 'deposit' && remaining > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setAmountDrafts((prev) => ({ ...prev, [goal.id]: String(remaining) }))
                        }
                        className="px-2.5 py-1.5 text-[10px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {g.fillRemainingBtn[lang]}
                      </button>
                    )}
                  </div>

                  {errorMap[goal.id] && (
                    <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                      {errorMap[goal.id]}
                    </p>
                  )}

                  {hasPreview && !errorMap[goal.id] && (
                    <div
                      className={`rounded-lg px-3 py-2 text-[11px] font-medium flex flex-wrap items-center justify-between gap-2 ${
                        mode === 'withdraw'
                          ? 'bg-rose-50/70 dark:bg-rose-950/25 text-rose-800 dark:text-rose-200'
                          : 'bg-teal-50/70 dark:bg-teal-950/25 text-teal-800 dark:text-teal-200'
                      }`}
                    >
                      <span>
                        {g.previewAfter[lang]} {g.newBalanceLabel[lang]}{' '}
                        <strong className="font-mono-nums privacy-blur">
                          {formatMoney(previewBalance, settings.currency)}
                        </strong>
                      </span>
                      <span>
                        {g.newNeededLabel[lang]}:{' '}
                        <strong className="font-mono-nums privacy-blur">
                          {formatMoney(previewNeeded, settings.currency)}
                        </strong>
                      </span>
                    </div>
                  )}

                  {/* History Toggle */}
                  {goalHistory.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHistory((prev) => ({
                            ...prev,
                            [goal.id]: !prev[goal.id],
                          }))
                        }
                        className="w-full flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 py-1 cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <History className="w-3.5 h-3.5" />
                          {g.historyToggle[lang]} ({goalHistory.length})
                        </span>
                        {isHistOpen ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                      </button>

                      {isHistOpen && (
                        <div className="mt-1.5 space-y-1.5 max-h-44 overflow-y-auto pe-1">
                          {goalHistory.slice(0, 15).map((item) => (
                            <div
                              key={item.id}
                              className="rounded-lg border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                                  {item.type === 'withdraw'
                                    ? g.withdrawnTag[lang]
                                    : g.depositedTag[lang]}
                                  {item.note ? ` · ${item.note}` : ''}
                                </p>
                                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                                  {formatArabicDate(item.date, lang)} · {g.newNeededLabel[lang]}:{' '}
                                  <span className="font-mono-nums privacy-blur">
                                    {formatMoney(item.remainingAfter, settings.currency)}
                                  </span>
                                </p>
                              </div>
                              <span
                                className={`font-mono-nums font-bold whitespace-nowrap privacy-blur ${
                                  item.type === 'withdraw'
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-teal-700 dark:text-teal-400'
                                }`}
                              >
                                {item.type === 'withdraw' ? '−' : '+'}
                                {formatMoney(item.amount, settings.currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Emergency Fund Calculator */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Calculator className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
            {g.emergencyCalc[lang]}
          </h3>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
          {g.emergencyCalcSub[lang]} (
          <span className="font-mono-nums">{formatMoney(estimatedNeeds, settings.currency)}</span>).
        </p>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs mb-4">
          {[3, 6, 9, 12].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setCalcTargetMonths(m)}
              className={`flex-1 py-1.5 rounded-md font-medium cursor-pointer ${
                calcTargetMonths === m
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {m} {g.monthsUnit[lang]}
            </button>
          ))}
        </div>
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <span className="text-xs text-slate-600 dark:text-slate-400">
            {g.recommendedSafety[lang]}
          </span>
          <span className="font-mono-nums text-lg font-semibold text-teal-700 dark:text-teal-400 privacy-blur">
            {formatMoney(recommendedEmergency, settings.currency)}
          </span>
        </div>
      </section>
    </div>
  );
}

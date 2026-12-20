import { useState } from 'react';
import { Calculator, Pencil, Plus, Trash2 } from 'lucide-react';
import type { SavingsGoal, TransactionItem, UserSettings } from '../types';
import { formatArabicDate, formatMoney, getCurrentMonthPrefix } from '../lib/formatters';
import { GOAL_CAT_TR, UI_COPY, type Lang } from '../i18n/translations';

interface GoalsViewProps {
  lang: Lang;
  settings: UserSettings;
  goals: SavingsGoal[];
  transactions: TransactionItem[];
  onOpenNew: () => void;
  onEdit: (goal: SavingsGoal) => void;
  onContribute: (goalId: string, newCurrentAmount: number) => Promise<void>;
  onDelete: (goalId: string) => Promise<void>;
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
}: GoalsViewProps) {
  const g = UI_COPY.goals;
  const cm = UI_COPY.common;

  const [depositDrafts, setDepositDrafts] = useState<Record<string, string>>({});
  const [calcTargetMonths, setCalcTargetMonths] = useState(6);
  const [waitPrice, setWaitPrice] = useState('500');
  const [hourlyWage, setHourlyWage] = useState('75');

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
  const hoursCost =
    Number(hourlyWage) > 0 ? Math.max(0, Number(waitPrice || 0)) / Number(hourlyWage) : 0;

  const handleDeposit = async (goal: SavingsGoal) => {
    const raw = Number(depositDrafts[goal.id] || 0);
    if (!Number.isFinite(raw) || raw <= 0) return;
    await onContribute(goal.id, goal.currentAmount + raw);
    setDepositDrafts((prev) => ({ ...prev, [goal.id]: '' }));
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {g.title[lang]}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {g.totalSaved[lang]}:{' '}
            <span className="font-mono-nums font-medium text-teal-700 dark:text-teal-400">
              {formatMoney(totalSaved, settings.currency)}
            </span>{' '}
            {g.ofTotal[lang]}{' '}
            <span className="font-mono-nums font-medium text-slate-700 dark:text-slate-300">
              {formatMoney(totalTarget, settings.currency)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {g.newGoal[lang]}
        </button>
      </div>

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
            const monthsNeeded =
              goal.monthlyContribution > 0 && remaining > 0
                ? Math.ceil(remaining / goal.monthlyContribution)
                : 0;

            return (
              <div
                key={goal.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
                      {GOAL_CAT_TR[goal.category][lang]} · {g.deadlinePrefix[lang]}{' '}
                      {formatArabicDate(goal.deadline, lang)}
                    </p>
                    <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                      {goal.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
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

                <div className="flex items-baseline justify-between mb-2">
                  <span className="font-mono-nums text-xl font-semibold text-slate-900 dark:text-slate-50">
                    {formatMoney(goal.currentAmount, settings.currency)}
                  </span>
                  <span className="font-mono-nums text-xs text-slate-500 dark:text-slate-400">
                    {pct}% · {formatMoney(goal.targetAmount, settings.currency)}
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mb-3">
                  <div
                    className="h-full bg-teal-700 dark:bg-teal-500 rounded-full transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 mb-5">
                  {remaining === 0
                    ? g.completed[lang]
                    : monthsNeeded > 0
                      ? `${g.remainingPrefix[lang]} ${formatMoney(remaining, settings.currency)} · ~${monthsNeeded} ${g.approxMonths[lang]} ${formatMoney(goal.monthlyContribution, settings.currency)} ${g.perMonth[lang]}`
                      : `${g.remainingPrefix[lang]} ${formatMoney(remaining, settings.currency)}`}
                </p>

                <div className="mt-auto flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <input
                    type="number"
                    min="1"
                    placeholder={g.quickDepositPlaceholder[lang]}
                    value={depositDrafts[goal.id] ?? ''}
                    onChange={(e) =>
                      setDepositDrafts((prev) => ({ ...prev, [goal.id]: e.target.value }))
                    }
                    className="flex-1 px-3 py-1.5 text-xs font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeposit(goal)}
                    className="px-3.5 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer whitespace-nowrap"
                  >
                    {g.addDeposit[lang]}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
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
            <span className="font-mono-nums text-lg font-semibold text-teal-700 dark:text-teal-400">
              {formatMoney(recommendedEmergency, settings.currency)}
            </span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2 mb-4">
            <Calculator className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
              {g.waitCalcTitle[lang]}
            </h3>
          </div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {g.purchasePrice[lang]} ({settings.currency})
              </label>
              <input
                type="number"
                min="0"
                value={waitPrice}
                onChange={(e) => setWaitPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {g.hourlyValue[lang]} ({settings.currency})
              </label>
              <input
                type="number"
                min="1"
                value={hourlyWage}
                onChange={(e) => setHourlyWage(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs text-slate-600 dark:text-slate-400">
              {g.hoursCostLabel[lang]}
            </span>
            <span className="font-mono-nums text-lg font-semibold text-slate-900 dark:text-slate-100">
              {hoursCost.toFixed(1)} {g.hoursWord[lang]}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}

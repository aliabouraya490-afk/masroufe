import { useMemo, useState } from 'react';
import { Check, RefreshCw, X } from 'lucide-react';
import {
  type TransactionItem,
  type UserSettings,
} from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import { formatMoney, getMonthLabel } from '../lib/formatters';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface RecurringCarryoverBannerProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  currentMonth: string;
  autoCarryEnabled: boolean;
  onToggleAutoCarry: (enabled: boolean) => void;
  onCarryOver: (items: TransactionInput[]) => Promise<void>;
  onDismissForMonth: () => void;
}

export interface RecurringCandidate {
  key: string;
  input: TransactionInput;
  sourceLabel: string;
}

export function computeRecurringCandidates(
  transactions: TransactionItem[],
  settings: UserSettings,
  currentMonth: string,
  lang: Lang
): RecurringCandidate[] {
  const currentMonthTx = transactions.filter((t) => t.date.startsWith(currentMonth));
  const currentKeys = new Set(
    currentMonthTx.map((t) => `${t.type}|${t.title.trim().toLowerCase()}|${t.category}`)
  );
  const hasSalaryThisMonth = currentMonthTx.some(
    (t) => t.type === 'income' && t.category === 'راتب شهري'
  );

  const byKey = new Map<string, TransactionItem>();
  const priorRecurring = transactions
    .filter((t) => t.isRecurring && t.date.slice(0, 7) < currentMonth)
    .sort((a, b) => b.date.localeCompare(a.date));

  for (const tx of priorRecurring) {
    const key = `${tx.type}|${tx.title.trim().toLowerCase()}|${tx.category}`;
    if (currentKeys.has(key) || byKey.has(key)) continue;
    byKey.set(key, tx);
  }

  const targetDate = `${currentMonth}-01`;
  const list: RecurringCandidate[] = [];

  if (settings.monthlyIncomeTarget > 0 && !hasSalaryThisMonth) {
    const salaryTitle =
      lang === 'en' ? 'Monthly Salary' : lang === 'fr' ? 'Salaire mensuel' : 'الراتب الشهري';
    const hasSalaryTemplate = Array.from(byKey.values()).some(
      (t) => t.type === 'income' && t.category === 'راتب شهري'
    );
    if (!hasSalaryTemplate) {
      list.push({
        key: `salary-default|${currentMonth}`,
        sourceLabel: UI_COPY.recurring.fromTarget[lang],
        input: {
          type: 'income',
          title: salaryTitle,
          amount: settings.monthlyIncomeTarget,
          category: 'راتب شهري',
          bucket: 'income',
          date: targetDate,
          isRecurring: true,
          notes: '',
          space: 'personal',
        },
      });
    }
  }

  byKey.forEach((tx, key) => {
    list.push({
      key,
      sourceLabel: getMonthLabel(tx.date.slice(0, 7), lang),
      input: {
        type: tx.type,
        title: tx.title,
        amount: tx.amount,
        category: tx.category,
        bucket: tx.bucket,
        date: targetDate,
        isRecurring: true,
        notes: tx.notes || '',
        walletId: tx.walletId || undefined,
        space: tx.space,
      },
    });
  });

  return list;
}

export function RecurringCarryoverBanner({
  lang,
  settings,
  transactions,
  currentMonth,
  autoCarryEnabled,
  onToggleAutoCarry,
  onCarryOver,
  onDismissForMonth,
}: RecurringCarryoverBannerProps) {
  const rc = UI_COPY.recurring;

  const candidates = useMemo(
    () => computeRecurringCandidates(transactions, settings, currentMonth, lang),
    [transactions, settings, currentMonth, lang]
  );

  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [submitting, setSubmitting] = useState(false);

  if (candidates.length === 0) return null;

  const isChecked = (key: string) => selected[key] !== false;
  const chosen = candidates.filter((c) => isChecked(c.key));

  const handleToggle = (key: string) => {
    setSelected((prev) => ({ ...prev, [key]: prev[key] === false }));
  };

  const handleApply = async () => {
    if (chosen.length === 0) return;
    setSubmitting(true);
    try {
      await onCarryOver(chosen.map((c) => c.input));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/70 bg-gradient-to-br from-indigo-50/90 via-white to-teal-50/60 dark:from-indigo-950/40 dark:via-slate-900 dark:to-teal-950/25 p-4 sm:p-5 shadow-xs space-y-3.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="p-2 rounded-xl bg-indigo-600 text-white shrink-0 mt-0.5">
            <RefreshCw className="w-4 h-4" />
          </span>
          <div>
            <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50">
              {rc.bannerTitle[lang]} ({getMonthLabel(currentMonth, lang)})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {rc.bannerSub[lang]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismissForMonth}
          aria-label={UI_COPY.common.close[lang]}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
        {candidates.map((cand) => {
          const checked = isChecked(cand.key);
          const isIncome = cand.input.type === 'income';
          return (
            <button
              key={cand.key}
              type="button"
              onClick={() => handleToggle(cand.key)}
              className={`flex items-center justify-between gap-2.5 rounded-xl border px-3 py-2.5 text-start transition-all cursor-pointer ${
                checked
                  ? 'border-indigo-400 dark:border-indigo-600 bg-white dark:bg-slate-900 shadow-xs'
                  : 'border-slate-200/70 dark:border-slate-800 bg-white/40 dark:bg-slate-950/30 opacity-65'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                    checked
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {checked && <Check className="w-3 h-3" />}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {cand.input.title}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {translateCategory(cand.input.category, lang)} · {cand.sourceLabel}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-bold font-mono-nums shrink-0 ${
                  isIncome
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {isIncome ? '+' : '-'}
                {formatMoney(cand.input.amount, settings.currency)}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={autoCarryEnabled}
            onChange={(e) => onToggleAutoCarry(e.target.checked)}
            className="w-3.5 h-3.5 rounded accent-indigo-600"
          />
          <span>{rc.autoToggleLabel[lang]}</span>
        </label>

        <button
          type="button"
          disabled={submitting || chosen.length === 0}
          onClick={handleApply}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${submitting ? 'animate-spin' : ''}`} />
          <span>
            {submitting
              ? UI_COPY.common.saving[lang]
              : `${rc.applyBtn[lang]} (${chosen.length})`}
          </span>
        </button>
      </div>
    </section>
  );
}

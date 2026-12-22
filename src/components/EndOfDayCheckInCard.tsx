import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Lock,
  MessageCircle,
  MoonStar,
  Plus,
  X,
} from 'lucide-react';
import type { CurrencyCode, TransactionItem } from '../types';
import { formatArabicDate, formatMoney, getTodayISO } from '../lib/formatters';
import { buildWaMeUrl } from '../lib/whatsappAlerts';
import { UI_COPY, type Lang } from '../i18n/translations';

interface EndOfDayCheckInCardProps {
  lang: Lang;
  uid: string;
  currency: CurrencyCode;
  todayTransactions: TransactionItem[];
  safeDailyLimitBeforeToday: number;
  isTodayLocked: boolean;
  whatsappPhone?: string;
  onAddMissedExpense: () => void;
  onCloseToday: () => void;
}

export function EndOfDayCheckInCard({
  lang,
  uid,
  currency,
  todayTransactions,
  safeDailyLimitBeforeToday,
  isTodayLocked,
  whatsappPhone,
  onAddMissedExpense,
  onCloseToday,
}: EndOfDayCheckInCardProps) {
  const copy = UI_COPY.endOfDay;
  const todayISO = getTodayISO();
  const isEvening = new Date().getHours() >= 18;
  const dismissKey = `mizan_eod_dismiss_${uid}_${todayISO}`;

  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  });
  const [expanded, setExpanded] = useState<boolean>(isEvening);

  const summary = useMemo(() => {
    const income = todayTransactions
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = todayTransactions
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const net = income - expense;
    const overBy =
      safeDailyLimitBeforeToday > 0 && expense > safeDailyLimitBeforeToday
        ? expense - safeDailyLimitBeforeToday
        : 0;
    return { count: todayTransactions.length, income, expense, net, overBy };
  }, [todayTransactions, safeDailyLimitBeforeToday]);

  const waMessage = useMemo(() => {
    const lines = [
      `🌙 ${copy.waHeader[lang]} (${formatArabicDate(todayISO, lang)})`,
      `• ${copy.todayIncome[lang]}: +${formatMoney(summary.income, currency)}`,
      `• ${copy.todayExpense[lang]}: -${formatMoney(summary.expense, currency)}`,
      `• ${copy.todayNet[lang]}: ${formatMoney(summary.net, currency)}`,
      `• ${summary.count} ${copy.entriesLabel[lang]}`,
      summary.overBy > 0
        ? `⚠️ ${copy.overLimit[lang]} ${formatMoney(summary.overBy, currency)}`
        : `✅ ${copy.withinLimit[lang]}`,
    ];
    return lines.join('\n');
  }, [copy, lang, todayISO, summary, currency]);

  const waUrl =
    buildWaMeUrl(whatsappPhone ?? '', waMessage) ??
    `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  const handleDismiss = () => {
    setDismissed(true);
    setExpanded(false);
    try {
      window.localStorage.setItem(dismissKey, '1');
    } catch {
      // ignore storage errors
    }
  };

  if (dismissed || !expanded) {
    return (
      <div className="flex items-center justify-end print:hidden">
        <button
          type="button"
          onClick={() => {
            setDismissed(false);
            setExpanded(true);
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-200 hover:border-indigo-400 cursor-pointer"
        >
          <MoonStar className="w-4 h-4" />
          <span>{copy.showBtn[lang]}</span>
          {isTodayLocked && (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          )}
        </button>
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-indigo-300/80 dark:border-indigo-700/80 bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-950 text-white p-5 sm:p-6 shadow-lg space-y-4 print:hidden">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-400/20 border border-amber-300/30 flex items-center justify-center shrink-0">
            <MoonStar className="w-5 h-5 text-amber-300" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-white">
              {copy.title[lang]} — {formatArabicDate(todayISO, lang)}
            </h3>
            <p className="text-xs text-indigo-100/85 mt-0.5">
              {isEvening ? copy.eveningGreeting[lang] : copy.daytimePrompt[lang]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label={copy.dismissBtn[lang]}
          title={copy.dismissBtn[lang]}
          className="p-1.5 rounded-lg text-indigo-200 hover:bg-white/10 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-white/10 border border-white/10 p-3.5">
          <p className="text-[11px] text-indigo-200">{copy.todayIncome[lang]}</p>
          <p className="font-mono-nums text-lg font-bold text-emerald-300 mt-0.5">
            +{formatMoney(summary.income, currency)}
          </p>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/10 p-3.5">
          <p className="text-[11px] text-indigo-200">{copy.todayExpense[lang]}</p>
          <p className="font-mono-nums text-lg font-bold text-rose-300 mt-0.5">
            -{formatMoney(summary.expense, currency)}
          </p>
        </div>
        <div className="rounded-xl bg-white/10 border border-white/10 p-3.5">
          <p className="text-[11px] text-indigo-200">
            {copy.todayNet[lang]} ({summary.count} {copy.entriesLabel[lang]})
          </p>
          <p
            className={`font-mono-nums text-lg font-bold mt-0.5 ${
              summary.net >= 0 ? 'text-teal-200' : 'text-amber-300'
            }`}
          >
            {formatMoney(summary.net, currency)}
          </p>
        </div>
      </div>

      <p
        className={`text-xs font-medium ${
          summary.overBy > 0 ? 'text-amber-300' : 'text-emerald-300'
        }`}
      >
        {summary.overBy > 0
          ? `${copy.overLimit[lang]} ${formatMoney(summary.overBy, currency)}`
          : copy.withinLimit[lang]}
      </p>

      <div className="flex flex-wrap items-center gap-2.5 pt-1">
        <button
          type="button"
          onClick={onAddMissedExpense}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-white/15 hover:bg-white/25 border border-white/20 text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {copy.missingBtn[lang]}
        </button>

        {isTodayLocked ? (
          <span className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-500/25 border border-emerald-400/40 text-emerald-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {copy.alreadyClosed[lang]}
          </span>
        ) : (
          <button
            type="button"
            onClick={onCloseToday}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            {copy.closeDayBtn[lang]}
          </button>
        )}

        <a
          href={waUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white whitespace-nowrap"
        >
          <MessageCircle className="w-3.5 h-3.5" />
          {copy.sendWaBtn[lang]}
        </a>
      </div>
    </section>
  );
}

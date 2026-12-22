import { useMemo } from 'react';
import { CalendarCheck2, Copy, MessageCircle } from 'lucide-react';
import type { CurrencyCode, TransactionItem } from '../types';
import { formatArabicDate, formatMoney, getOffsetDateISO } from '../lib/formatters';
import { buildWaMeUrl } from '../lib/whatsappAlerts';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface WeeklyReviewCardProps {
  lang: Lang;
  currency: CurrencyCode;
  transactions: TransactionItem[];
  whatsappPhone?: string;
  onNotify: (msg: string) => void;
}

export function WeeklyReviewCard({
  lang,
  currency,
  transactions,
  whatsappPhone,
  onNotify,
}: WeeklyReviewCardProps) {
  const copy = UI_COPY.weeklyReview;

  const summary = useMemo(() => {
    const startISO = getOffsetDateISO(-6);
    const endISO = getOffsetDateISO(0);
    const days: string[] = [];
    for (let i = -6; i <= 0; i++) {
      days.push(getOffsetDateISO(i));
    }

    const weekTx = transactions.filter((t) => t.date >= startISO && t.date <= endISO);
    const income = weekTx
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = weekTx
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const net = income - expense;

    const spendByDay = new Map<string, number>();
    days.forEach((d) => spendByDay.set(d, 0));
    const catTotals = new Map<string, number>();
    let biggestExpense: TransactionItem | null = null;

    weekTx.forEach((t) => {
      if (t.type === 'expense' && t.bucket !== 'savings') {
        spendByDay.set(t.date, (spendByDay.get(t.date) ?? 0) + t.amount);
        catTotals.set(t.category, (catTotals.get(t.category) ?? 0) + t.amount);
        if (!biggestExpense || t.amount > biggestExpense.amount) {
          biggestExpense = t;
        }
      }
    });

    let bestDayISO = days[0];
    let bestDaySpent = Number.POSITIVE_INFINITY;
    days.forEach((d) => {
      const val = spendByDay.get(d) ?? 0;
      if (val < bestDaySpent) {
        bestDaySpent = val;
        bestDayISO = d;
      }
    });

    let topCategory = '';
    let topCategoryAmt = 0;
    catTotals.forEach((amt, cat) => {
      if (amt > topCategoryAmt) {
        topCategoryAmt = amt;
        topCategory = cat;
      }
    });

    return {
      startISO,
      endISO,
      txCount: weekTx.length,
      income,
      expense,
      net,
      bestDayISO,
      bestDaySpent: Number.isFinite(bestDaySpent) ? bestDaySpent : 0,
      biggestExpense: biggestExpense as TransactionItem | null,
      topCategory,
      topCategoryAmt,
      isHealthy: net >= 0,
    };
  }, [transactions]);

  const waMessage = useMemo(() => {
    const lines = [
      `📊 ${copy.waHeader[lang]} (${summary.startISO} → ${summary.endISO})`,
      `• ${copy.weekIncome[lang]}: +${formatMoney(summary.income, currency)}`,
      `• ${copy.weekExpense[lang]}: -${formatMoney(summary.expense, currency)}`,
      `• ${copy.weekNet[lang]}: ${formatMoney(summary.net, currency)}`,
      `• ${copy.bestDay[lang]}: ${formatArabicDate(summary.bestDayISO, lang)} (${formatMoney(summary.bestDaySpent, currency)})`,
    ];
    if (summary.biggestExpense) {
      lines.push(
        `• ${copy.biggestExpense[lang]}: ${summary.biggestExpense.title} (${formatMoney(summary.biggestExpense.amount, currency)})`
      );
    }
    if (summary.topCategory) {
      lines.push(
        `• ${copy.topCategory[lang]}: ${translateCategory(summary.topCategory, lang)} (${formatMoney(summary.topCategoryAmt, currency)})`
      );
    }
    lines.push(
      `\n💡 ${summary.isHealthy ? copy.tipGood[lang] : copy.tipTight[lang]}`
    );
    return lines.join('\n');
  }, [copy, lang, summary, currency]);

  const waUrl =
    buildWaMeUrl(whatsappPhone ?? '', waMessage) ??
    `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(waMessage);
      onNotify(copy.copiedToast[lang]);
    } catch {
      onNotify(copy.copiedToast[lang]);
    }
  };

  return (
    <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-br from-indigo-50/60 via-white to-teal-50/50 dark:from-indigo-950/30 dark:via-slate-900 dark:to-teal-950/25 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-100 dark:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800 flex items-center justify-center shrink-0">
            <CalendarCheck2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {copy.title[lang]}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-nums">
              {copy.subtitle[lang]} ({summary.startISO} → {summary.endISO})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200 hover:border-indigo-400 cursor-pointer whitespace-nowrap"
          >
            <Copy className="w-3.5 h-3.5" />
            {copy.copyBtn[lang]}
          </button>
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            {copy.sendWa[lang]}
          </a>
        </div>
      </div>

      {summary.txCount === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 py-3">{copy.noData[lang]}</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-white/85 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {copy.weekIncome[lang]}
              </p>
              <p className="font-mono-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
                +{formatMoney(summary.income, currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/85 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {copy.weekExpense[lang]}
              </p>
              <p className="font-mono-nums text-lg font-bold text-rose-700 dark:text-rose-400">
                -{formatMoney(summary.expense, currency)}
              </p>
            </div>
            <div className="rounded-xl bg-white/85 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3.5">
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                {copy.weekNet[lang]}
              </p>
              <p
                className={`font-mono-nums text-lg font-bold ${
                  summary.net >= 0
                    ? 'text-teal-700 dark:text-teal-300'
                    : 'text-rose-700 dark:text-rose-400'
                }`}
              >
                {formatMoney(summary.net, currency)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-xl bg-cyan-50/75 dark:bg-cyan-950/35 border border-cyan-200/70 dark:border-cyan-800/60 px-3.5 py-2.5">
              <p className="text-[11px] text-cyan-800 dark:text-cyan-300 font-medium">
                {copy.bestDay[lang]}
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                {formatArabicDate(summary.bestDayISO, lang)}
              </p>
              <p className="font-mono-nums text-[11px] text-slate-600 dark:text-slate-400">
                {formatMoney(summary.bestDaySpent, currency)}
              </p>
            </div>

            <div className="rounded-xl bg-rose-50/65 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/60 px-3.5 py-2.5">
              <p className="text-[11px] text-rose-800 dark:text-rose-300 font-medium">
                {copy.biggestExpense[lang]}
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {summary.biggestExpense ? summary.biggestExpense.title : '—'}
              </p>
              <p className="font-mono-nums text-[11px] text-slate-600 dark:text-slate-400">
                {summary.biggestExpense
                  ? formatMoney(summary.biggestExpense.amount, currency)
                  : formatMoney(0, currency)}
              </p>
            </div>

            <div className="rounded-xl bg-amber-50/65 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/60 px-3.5 py-2.5">
              <p className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                {copy.topCategory[lang]}
              </p>
              <p className="font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                {summary.topCategory ? translateCategory(summary.topCategory, lang) : '—'}
              </p>
              <p className="font-mono-nums text-[11px] text-slate-600 dark:text-slate-400">
                {formatMoney(summary.topCategoryAmt, currency)}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-700 dark:text-slate-300">
            <strong className="text-indigo-700 dark:text-indigo-400">{copy.tipTitle[lang]}:</strong>{' '}
            {summary.isHealthy ? copy.tipGood[lang] : copy.tipTight[lang]}
          </div>
        </>
      )}
    </section>
  );
}

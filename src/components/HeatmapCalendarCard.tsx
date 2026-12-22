import { useMemo, useState } from 'react';
import { CalendarDays, Pencil, Trash2, X } from 'lucide-react';
import type { CurrencyCode, TransactionItem } from '../types';
import { formatArabicDate, formatMoney, getMonthLabel, getTodayISO } from '../lib/formatters';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface HeatmapCalendarCardProps {
  lang: Lang;
  currency: CurrencyCode;
  monthPrefix: string;
  transactions: TransactionItem[];
  safeDailyRef: number;
  onEdit: (tx: TransactionItem) => void;
  onDelete: (txId: string) => Promise<void>;
  onSelectDay?: (dateISO: string) => void;
}

type DayStatus = 'future' | 'noSpend' | 'incomeOnly' | 'safe' | 'near' | 'high';

interface DayCellData {
  day: number;
  iso: string;
  expense: number;
  income: number;
  count: number;
  status: DayStatus;
}

export function HeatmapCalendarCard({
  lang,
  currency,
  monthPrefix,
  transactions,
  safeDailyRef,
  onEdit,
  onDelete,
  onSelectDay,
}: HeatmapCalendarCardProps) {
  const copy = UI_COPY.spendingHeatmap;
  const cm = UI_COPY.common;
  const todayISO = getTodayISO();
  const [selectedISO, setSelectedISO] = useState<string | null>(null);

  const { leadingBlanks, cells, noSpendCount } = useMemo(() => {
    const [yStr, mStr] = monthPrefix.split('-');
    const year = Number(yStr) || new Date().getFullYear();
    const month = Number(mStr) || new Date().getMonth() + 1;
    const daysInMonth = new Date(year, month, 0).getDate();
    const firstWeekday = new Date(year, month - 1, 1).getDay();

    const byDate = new Map<string, { expense: number; income: number; count: number }>();
    transactions.forEach((t) => {
      if (!t.date.startsWith(monthPrefix)) return;
      const cur = byDate.get(t.date) ?? { expense: 0, income: 0, count: 0 };
      cur.count += 1;
      if (t.type === 'income') {
        cur.income += t.amount;
      } else if (t.bucket !== 'savings') {
        cur.expense += t.amount;
      }
      byDate.set(t.date, cur);
    });

    const out: DayCellData[] = [];
    let zeroCount = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const info = byDate.get(iso) ?? { expense: 0, income: 0, count: 0 };
      let status: DayStatus = 'noSpend';
      if (iso > todayISO) {
        status = 'future';
      } else if (info.expense === 0 && info.income > 0) {
        status = 'incomeOnly';
        zeroCount += 1;
      } else if (info.expense === 0) {
        status = 'noSpend';
        zeroCount += 1;
      } else if (safeDailyRef > 0) {
        const ratio = info.expense / safeDailyRef;
        if (ratio > 1.05) status = 'high';
        else if (ratio >= 0.75) status = 'near';
        else status = 'safe';
      } else {
        // Fallback: relative to average day spending
        status = info.expense > 0 ? 'near' : 'noSpend';
      }
      out.push({
        day: d,
        iso,
        expense: info.expense,
        income: info.income,
        count: info.count,
        status,
      });
    }

    return { leadingBlanks: firstWeekday, cells: out, noSpendCount: zeroCount };
  }, [monthPrefix, transactions, safeDailyRef, todayISO]);

  const selectedDayTx = useMemo(
    () => (selectedISO ? transactions.filter((t) => t.date === selectedISO) : []),
    [selectedISO, transactions]
  );

  const selectedSummary = useMemo(() => {
    const income = selectedDayTx
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = selectedDayTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    return { income, expense };
  }, [selectedDayTx]);

  const statusClasses: Record<DayStatus, string> = {
    future:
      'bg-slate-50/60 dark:bg-slate-950/30 border-slate-100 dark:border-slate-800/60 text-slate-400 dark:text-slate-600',
    noSpend:
      'bg-cyan-50 dark:bg-cyan-950/40 border-cyan-200 dark:border-cyan-800/70 text-cyan-900 dark:text-cyan-200',
    incomeOnly:
      'bg-sky-100 dark:bg-sky-950/55 border-sky-300 dark:border-sky-700 text-sky-900 dark:text-sky-200',
    safe:
      'bg-emerald-100 dark:bg-emerald-950/55 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200',
    near:
      'bg-amber-100 dark:bg-amber-950/55 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200',
    high:
      'bg-rose-100 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-900 dark:text-rose-200',
  };

  const dotClasses: Record<DayStatus, string> = {
    future: 'bg-slate-300 dark:bg-slate-700',
    noSpend: 'bg-cyan-500',
    incomeOnly: 'bg-sky-500',
    safe: 'bg-emerald-500',
    near: 'bg-amber-500',
    high: 'bg-rose-500',
  };

  const weekdays = copy.weekdays[lang];

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 flex items-center justify-center shrink-0">
            <CalendarDays className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {copy.title[lang]} — {getMonthLabel(monthPrefix, lang)}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {copy.subtitle[lang]}
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-50 dark:bg-cyan-950/45 border border-cyan-200 dark:border-cyan-800/70 text-xs font-semibold text-cyan-800 dark:text-cyan-200 font-mono-nums">
          {noSpendCount} {copy.totalDaysNoSpend[lang]}
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
        {weekdays.map((wd) => (
          <div key={wd} className="py-1">
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
        {Array.from({ length: leadingBlanks }).map((_, idx) => (
          <div key={`blank-${idx}`} className="h-14 sm:h-16" aria-hidden="true" />
        ))}
        {cells.map((cell) => {
          const isToday = cell.iso === todayISO;
          const isSelected = cell.iso === selectedISO;
          return (
            <button
              key={cell.iso}
              type="button"
              onClick={() => {
                setSelectedISO((prev) => (prev === cell.iso ? null : cell.iso));
                onSelectDay?.(cell.iso);
              }}
              className={`h-14 sm:h-16 rounded-xl border p-1.5 flex flex-col items-start justify-between transition-all cursor-pointer text-start ${
                statusClasses[cell.status]
              } ${isSelected ? 'ring-2 ring-teal-600 dark:ring-teal-400 scale-[1.02]' : 'hover:scale-[1.02]'} ${
                isToday ? 'ring-1 ring-slate-900 dark:ring-white' : ''
              }`}
              title={`${formatArabicDate(cell.iso, lang)}${cell.expense > 0 ? ` · -${formatMoney(cell.expense, currency)}` : ''}`}
            >
              <div className="w-full flex items-center justify-between gap-1">
                <span className="font-mono-nums text-xs font-bold leading-none">{cell.day}</span>
                {cell.count > 0 && (
                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClasses[cell.status]}`} />
                )}
              </div>
              <div className="w-full truncate font-mono-nums text-[10px] font-semibold leading-tight">
                {cell.expense > 0
                  ? `-${Math.round(cell.expense).toLocaleString('en-US')}`
                  : cell.income > 0
                    ? `+${Math.round(cell.income).toLocaleString('en-US')}`
                    : ''}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-600 dark:text-slate-400">
        {(
          [
            ['noSpend', copy.noSpend[lang]],
            ['safe', copy.safeDay[lang]],
            ['near', copy.nearDay[lang]],
            ['high', copy.highDay[lang]],
            ['incomeOnly', copy.incomeOnly[lang]],
          ] as [DayStatus, string][]
        ).map(([key, label]) => (
          <span key={key} className="inline-flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-sm ${dotClasses[key]}`} />
            {label}
          </span>
        ))}
      </div>

      {selectedISO && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-800/70 bg-teal-50/40 dark:bg-teal-950/25 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-50">
                {copy.selectedDay[lang]} {formatArabicDate(selectedISO, lang)}
              </p>
              {selectedSummary.income > 0 && (
                <span className="text-xs font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  {copy.dayIncome[lang]}: +{formatMoney(selectedSummary.income, currency)}
                </span>
              )}
              {selectedSummary.expense > 0 && (
                <span className="text-xs font-mono-nums font-semibold text-rose-700 dark:text-rose-400">
                  {copy.dayExpense[lang]}: -{formatMoney(selectedSummary.expense, currency)}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => setSelectedISO(null)}
              aria-label={cm.close[lang]}
              className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {selectedDayTx.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{copy.noTxDay[lang]}</p>
          ) : (
            <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {selectedDayTx.map((tx) => (
                <li key={tx.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {tx.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {translateCategory(tx.category, lang)}
                    </p>
                  </div>
                  <span
                    className={`font-mono-nums font-bold whitespace-nowrap ${
                      tx.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatMoney(tx.amount, currency)}
                  </span>
                  <div className="inline-flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEdit(tx)}
                      aria-label={cm.edit[lang]}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDelete(tx.id)}
                      aria-label={cm.delete[lang]}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

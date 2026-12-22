import { useMemo, useState } from 'react';
import { Award, CheckCircle2, Flame, Snowflake } from 'lucide-react';
import type { DebtRecord, UserSettings } from '../types';
import { formatMoney } from '../lib/formatters';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

interface DebtPayoffEngineCardProps {
  lang: Lang;
  settings: UserSettings;
  debts: DebtRecord[];
}

interface SimDebt {
  id: string;
  label: string;
  remaining: number;
  minPayment: number;
  paidMonth: number | null;
}

interface StrategyResult {
  monthsToClear: number;
  ordered: Array<{ id: string; label: string; remaining: number; paidMonth: number }>;
}

const MAX_MONTHS = 120;

function simulatePayoff(
  activeDebts: Array<{ id: string; label: string; remaining: number; minPayment: number }>,
  extraMonthly: number,
  strategy: 'snowball' | 'avalanche'
): StrategyResult {
  if (activeDebts.length === 0) return { monthsToClear: 0, ordered: [] };

  const items: SimDebt[] = activeDebts.map((d) => ({
    ...d,
    paidMonth: null,
  }));

  let month = 0;
  while (month < MAX_MONTHS && items.some((d) => d.remaining > 0.01)) {
    month += 1;
    let pool = Math.max(0, extraMonthly);

    // 1. Pay minimums on all active debts; if a debt clears, roll leftover into pool
    for (const d of items) {
      if (d.remaining <= 0.01) {
        pool += d.minPayment; // freed cashflow from already-paid debt
        continue;
      }
      const pay = Math.min(d.remaining, d.minPayment);
      d.remaining -= pay;
      if (d.remaining <= 0.01) {
        d.remaining = 0;
        d.paidMonth = month;
        pool += d.minPayment - pay;
      }
    }

    // 2. Direct snowball/avalanche pool to priority active debts
    const candidates = items
      .filter((d) => d.remaining > 0.01)
      .sort((a, b) =>
        strategy === 'snowball'
          ? a.remaining - b.remaining
          : b.minPayment - a.minPayment || a.remaining - b.remaining
      );

    for (const target of candidates) {
      if (pool <= 0.01) break;
      const extraPay = Math.min(target.remaining, pool);
      target.remaining -= extraPay;
      pool -= extraPay;
      if (target.remaining <= 0.01) {
        target.remaining = 0;
        target.paidMonth = month;
      }
    }
  }

  const ordered = activeDebts
    .map((orig) => {
      const sim = items.find((i) => i.id === orig.id);
      return {
        id: orig.id,
        label: orig.label,
        remaining: orig.remaining,
        paidMonth: sim?.paidMonth ?? MAX_MONTHS,
      };
    })
    .sort((a, b) => a.paidMonth - b.paidMonth || a.remaining - b.remaining);

  return { monthsToClear: month, ordered };
}

export function DebtPayoffEngineCard({ lang, settings, debts }: DebtPayoffEngineCardProps) {
  const de = UI_COPY.debtEngine;
  const dir = LANG_META[lang].dir;

  const stepVal = settings.currency === 'XOF' ? 5000 : 50;
  const maxExtra = settings.currency === 'XOF' ? 500000 : 5000;
  const [extraMonthly, setExtraMonthly] = useState(0);

  const analysis = useMemo(() => {
    const activeDebts = debts
      .filter((d) => d.kind === 'owed_by_me' && d.totalAmount - d.paidAmount > 0.01)
      .map((d) => {
        const remaining = Math.max(0, d.totalAmount - d.paidAmount);
        const minPayment =
          d.monthlyInstallment > 0 ? d.monthlyInstallment : Math.max(1, remaining / 12);
        return {
          id: d.id,
          label: `${d.title} (${d.personName})`,
          remaining,
          minPayment,
        };
      });

    if (activeDebts.length === 0) return null;

    const baselineSnowball = simulatePayoff(activeDebts, 0, 'snowball');
    const baselineAvalanche = simulatePayoff(activeDebts, 0, 'avalanche');
    const baselineMonths = Math.max(baselineSnowball.monthsToClear, baselineAvalanche.monthsToClear);

    const snowball = simulatePayoff(activeDebts, extraMonthly, 'snowball');
    const avalanche = simulatePayoff(activeDebts, extraMonthly, 'avalanche');

    const fastest: 'snowball' | 'avalanche' | 'tie' =
      snowball.monthsToClear < avalanche.monthsToClear
        ? 'snowball'
        : avalanche.monthsToClear < snowball.monthsToClear
          ? 'avalanche'
          : 'tie';

    return {
      snowball,
      avalanche,
      snowballSaved: Math.max(0, baselineMonths - snowball.monthsToClear),
      avalancheSaved: Math.max(0, baselineMonths - avalanche.monthsToClear),
      fastest,
    };
  }, [debts, extraMonthly]);

  return (
    <section
      dir={dir}
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-600 to-rose-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Snowflake className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {de.title[lang]}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {de.subtitle[lang]}
            </p>
          </div>
        </div>
      </div>

      {!analysis ? (
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 px-4 py-4 text-sm font-medium text-emerald-800 dark:text-emerald-300 flex items-center gap-2.5">
          <CheckCircle2 className="w-5 h-5 shrink-0" />
          <span>{de.noDebts[lang]}</span>
        </div>
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/60 dark:bg-slate-950/40 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{de.extraMonthly[lang]}</span>
              <span className="font-mono-nums text-base font-bold text-indigo-700 dark:text-indigo-300 privacy-blur">
                {formatMoney(extraMonthly, settings.currency)}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxExtra}
              step={stepVal}
              value={extraMonthly}
              onChange={(e) => setExtraMonthly(Number(e.target.value))}
              className="w-full accent-indigo-600"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Snowball */}
            <div
              className={`rounded-2xl border p-5 space-y-4 ${
                analysis.fastest === 'snowball'
                  ? 'border-sky-400 dark:border-sky-600 bg-sky-50/60 dark:bg-sky-950/25'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Snowflake className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {de.snowballTitle[lang]}
                  </h3>
                </div>
                {analysis.fastest === 'snowball' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-600 text-white text-[11px] font-bold shrink-0">
                    <Award className="w-3 h-3" />
                    {de.recommendedTag[lang]}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {de.debtFreeIn[lang]}{' '}
                  <span className="font-mono-nums text-2xl font-extrabold text-sky-700 dark:text-sky-300 mx-1">
                    {analysis.snowball.monthsToClear}
                  </span>
                  {de.monthsUnit[lang]}
                </p>
                {analysis.snowballSaved > 0 && (
                  <span className="font-mono-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {de.savedMonths[lang]} {analysis.snowballSaved} {de.monthsUnit[lang]}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {de.orderLabel[lang]}
                </p>
                {analysis.snowball.ordered.slice(0, 5).map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {idx + 1}. {item.label}
                    </span>
                    <span className="font-mono-nums text-[11px] font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap">
                      {item.paidMonth} {de.monthsUnit[lang]}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Avalanche */}
            <div
              className={`rounded-2xl border p-5 space-y-4 ${
                analysis.fastest === 'avalanche'
                  ? 'border-rose-400 dark:border-rose-600 bg-rose-50/60 dark:bg-rose-950/25'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Flame className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {de.avalancheTitle[lang]}
                  </h3>
                </div>
                {analysis.fastest === 'avalanche' && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[11px] font-bold shrink-0">
                    <Award className="w-3 h-3" />
                    {de.recommendedTag[lang]}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {de.debtFreeIn[lang]}{' '}
                  <span className="font-mono-nums text-2xl font-extrabold text-rose-700 dark:text-rose-300 mx-1">
                    {analysis.avalanche.monthsToClear}
                  </span>
                  {de.monthsUnit[lang]}
                </p>
                {analysis.avalancheSaved > 0 && (
                  <span className="font-mono-nums text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    {de.savedMonths[lang]} {analysis.avalancheSaved} {de.monthsUnit[lang]}
                  </span>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  {de.orderLabel[lang]}
                </p>
                {analysis.avalanche.ordered.slice(0, 5).map((item, idx) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-medium text-slate-800 dark:text-slate-100">
                      {idx + 1}. {item.label}
                    </span>
                    <span className="font-mono-nums text-[11px] font-bold text-rose-700 dark:text-rose-300 whitespace-nowrap">
                      {item.paidMonth} {de.monthsUnit[lang]}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

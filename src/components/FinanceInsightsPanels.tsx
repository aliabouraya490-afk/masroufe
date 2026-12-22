import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Droplets,
  Flame,
  MessageCircle,
  Trophy,
  Wallet,
} from 'lucide-react';
import type {
  CurrencyCode,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
} from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import { formatMoney, getMonthLabel, getOffsetDateISO } from '../lib/formatters';
import { buildWaMeUrl } from '../lib/whatsappAlerts';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

export interface UpcomingBillItem {
  key: string;
  title: string;
  amount: number;
  category: string;
  bucket: TransactionItem['bucket'];
  space: TransactionItem['space'];
  walletId?: string;
  dueDay: number;
  dueDateISO: string;
  daysUntil: number; // negative = overdue this month
  readyWalletName: string | null;
}

export function computeWalletLiveBalances(
  wallets: WalletAccount[],
  transactions: TransactionItem[],
  transfers: WalletTransfer[]
): Map<string, number> {
  const map = new Map<string, number>();
  wallets.forEach((w) => map.set(w.id, w.initialBalance));
  transactions.forEach((tx) => {
    if (!tx.walletId || !map.has(tx.walletId)) return;
    map.set(tx.walletId, (map.get(tx.walletId) ?? 0) + (tx.type === 'income' ? tx.amount : -tx.amount));
  });
  transfers.forEach((tr) => {
    if (map.has(tr.fromWalletId)) {
      map.set(tr.fromWalletId, (map.get(tr.fromWalletId) ?? 0) - tr.amount - tr.fee);
    }
    if (map.has(tr.toWalletId)) {
      map.set(tr.toWalletId, (map.get(tr.toWalletId) ?? 0) + tr.amount);
    }
  });
  return map;
}

export function computeUpcomingBills(
  transactions: TransactionItem[],
  wallets: WalletAccount[],
  transfers: WalletTransfer[],
  currentMonth: string,
  now = new Date()
): UpcomingBillItem[] {
  const todayDay = now.getDate();
  const [yr, mo] = currentMonth.split('-').map(Number);
  const daysInMonth = new Date(yr, mo, 0).getDate();

  const currentPaidKeys = new Set(
    transactions
      .filter((t) => t.type === 'expense' && t.date.startsWith(currentMonth))
      .map((t) => `${t.title.trim().toLowerCase()}|${t.category}`)
  );

  const templates = new Map<string, TransactionItem>();
  transactions
    .filter((t) => t.type === 'expense' && t.isRecurring && t.date.slice(0, 7) < currentMonth)
    .sort((a, b) => b.date.localeCompare(a.date))
    .forEach((tx) => {
      const key = `${tx.title.trim().toLowerCase()}|${tx.category}`;
      if (!currentPaidKeys.has(key) && !templates.has(key)) {
        templates.set(key, tx);
      }
    });

  const balances = computeWalletLiveBalances(wallets, transactions, transfers);
  const list: UpcomingBillItem[] = [];

  templates.forEach((tx, key) => {
    const rawDay = Number(tx.date.slice(8, 10)) || 1;
    const dueDay = Math.min(daysInMonth, Math.max(1, rawDay));
    const daysUntil = dueDay - todayDay;
    if (daysUntil > 3) return; // only alert within 3 days or overdue this month

    let readyWalletName: string | null = null;
    if (tx.walletId) {
      const w = wallets.find((wl) => wl.id === tx.walletId);
      if (w && (balances.get(w.id) ?? 0) >= tx.amount) {
        readyWalletName = w.name;
      }
    }
    if (!readyWalletName) {
      const covering = wallets.find((w) => (balances.get(w.id) ?? 0) >= tx.amount);
      if (covering) readyWalletName = covering.name;
    }

    const dueDateISO = `${currentMonth}-${String(dueDay).padStart(2, '0')}`;
    list.push({
      key,
      title: tx.title,
      amount: tx.amount,
      category: tx.category,
      bucket: tx.bucket,
      space: tx.space,
      walletId: tx.walletId,
      dueDay,
      dueDateISO,
      daysUntil,
      readyWalletName,
    });
  });

  return list.sort((a, b) => a.daysUntil - b.daysUntil);
}

interface UpcomingBillsAlertProps {
  lang: Lang;
  currency: CurrencyCode;
  bills: UpcomingBillItem[];
  whatsappPhone?: string;
  onPayBill: (input: TransactionInput) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function UpcomingBillsAlert({
  lang,
  currency,
  bills,
  whatsappPhone,
  onPayBill,
  onNotify,
}: UpcomingBillsAlertProps) {
  const ub = UI_COPY.upcomingBills;
  const [payingKey, setPayingKey] = useState<string | null>(null);

  if (bills.length === 0) return null;

  const handlePay = async (bill: UpcomingBillItem) => {
    setPayingKey(bill.key);
    try {
      await onPayBill({
        type: 'expense',
        title: bill.title,
        amount: bill.amount,
        category: bill.category,
        bucket: bill.bucket === 'income' ? 'needs' : bill.bucket,
        date: getOffsetDateISO(0),
        isRecurring: true,
        notes: '',
        walletId: bill.walletId || undefined,
        space: bill.space ?? 'personal',
      });
      onNotify(ub.paidToast[lang]);
    } finally {
      setPayingKey(null);
    }
  };

  return (
    <section
      role="alert"
      className="rounded-2xl border border-amber-300 dark:border-amber-700/80 bg-gradient-to-br from-amber-50/90 via-white to-orange-50/50 dark:from-amber-950/40 dark:via-slate-900 dark:to-orange-950/25 p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
        <BellRing className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
        <h3 className="text-sm font-bold">{ub.title[lang]}</h3>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {bills.map((bill) => {
          const msg = [
            `${ub.waAlertHeader[lang]}`,
            `${bill.title}: ${formatMoney(bill.amount, currency)}`,
            bill.readyWalletName
              ? `${ub.readyWallet[lang]}: ${bill.readyWalletName}`
              : ub.lowWallet[lang],
          ].join('\n');
          const waUrl =
            buildWaMeUrl(whatsappPhone ?? '', msg) ??
            `https://wa.me/?text=${encodeURIComponent(msg)}`;
          const statusText =
            bill.daysUntil < 0
              ? ub.overdue[lang]
              : bill.daysUntil === 0
                ? ub.dueToday[lang]
                : `${ub.dueInDays[lang]} ${bill.daysUntil} ${ub.daysWord[lang]}`;

          return (
            <div
              key={bill.key}
              className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-white/90 dark:bg-slate-950/70 p-3.5 flex flex-col gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                    {bill.title}
                  </p>
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 font-medium mt-0.5">
                    {statusText} · {translateCategory(bill.category, lang)}
                  </p>
                </div>
                <span className="font-mono-nums text-xs font-bold text-slate-900 dark:text-slate-100 shrink-0">
                  {formatMoney(bill.amount, currency)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span
                  className={`inline-flex items-center gap-1 truncate ${
                    bill.readyWalletName
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  <Wallet className="w-3 h-3 shrink-0" />
                  {bill.readyWalletName
                    ? `${ub.readyWallet[lang]}: ${bill.readyWalletName}`
                    : ub.lowWallet[lang]}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 text-[11px] font-semibold"
                  >
                    <MessageCircle className="w-3 h-3" />
                    {ub.waRemindBtn[lang]}
                  </a>
                  <button
                    type="button"
                    disabled={payingKey === bill.key}
                    onClick={() => void handlePay(bill)}
                    className="px-2.5 py-1 rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {ub.payNowBtn[lang]}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface MoMComparisonStripProps {
  lang: Lang;
  currency: CurrencyCode;
  transactions: TransactionItem[];
  selectedMonth: string;
}

export function MoMComparisonStrip({
  lang,
  currency,
  transactions,
  selectedMonth,
}: MoMComparisonStripProps) {
  const mc = UI_COPY.momCompare;

  const data = useMemo(() => {
    if (!selectedMonth || selectedMonth === 'all') return null;
    const [yr, mo] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(yr, mo - 2, 1);
    const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const curMap = new Map<string, number>();
    const prevMap = new Map<string, number>();
    let curTotal = 0;
    let prevTotal = 0;

    transactions
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .forEach((t) => {
        if (t.date.startsWith(selectedMonth)) {
          curMap.set(t.category, (curMap.get(t.category) ?? 0) + t.amount);
          curTotal += t.amount;
        } else if (t.date.startsWith(prevMonth)) {
          prevMap.set(t.category, (prevMap.get(t.category) ?? 0) + t.amount);
          prevTotal += t.amount;
        }
      });

    if (prevTotal <= 0 && curTotal <= 0) return null;

    const cats = new Set<string>([...curMap.keys(), ...prevMap.keys()]);
    const diffs = Array.from(cats)
      .map((cat) => {
        const cur = curMap.get(cat) ?? 0;
        const prev = prevMap.get(cat) ?? 0;
        const delta = cur - prev;
        const pct = prev > 0 ? (delta / prev) * 100 : null;
        return { cat, cur, prev, delta, pct };
      })
      .filter((d) => Math.abs(d.delta) > 0)
      .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
      .slice(0, 4);

    const totalDelta = curTotal - prevTotal;
    const totalPct = prevTotal > 0 ? (totalDelta / prevTotal) * 100 : null;
    return { prevMonth, curTotal, prevTotal, totalDelta, totalPct, diffs };
  }, [transactions, selectedMonth]);

  if (!data || selectedMonth === 'all') return null;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            {mc.title[lang]}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {mc.subtitle[lang]} {getMonthLabel(data.prevMonth, lang)}
          </p>
        </div>
        {data.totalPct !== null && (
          <div
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold font-mono-nums ${
              data.totalDelta > 0
                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {data.totalDelta > 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5" />
            ) : (
              <ArrowDownRight className="w-3.5 h-3.5" />
            )}
            {data.totalDelta > 0 ? '+' : ''}
            {Math.round(data.totalPct)}%
          </div>
        )}
      </div>

      {data.prevTotal === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{mc.empty[lang]}</p>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {data.diffs.map((d) => {
            const up = d.delta > 0;
            return (
              <div
                key={d.cat}
                className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-1"
              >
                <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                  {translateCategory(d.cat, lang)}
                </p>
                <p className="font-mono-nums text-sm font-bold text-slate-900 dark:text-slate-100">
                  {formatMoney(d.cur, currency)}
                </p>
                <p
                  className={`inline-flex items-center gap-0.5 text-[11px] font-mono-nums font-semibold ${
                    up
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {up ? (
                    <ArrowUpRight className="w-3 h-3" />
                  ) : (
                    <ArrowDownRight className="w-3 h-3" />
                  )}
                  {d.pct === null ? mc.newLabel[lang] : `${up ? '+' : ''}${Math.round(d.pct)}%`}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface NoSpendStreakCardProps {
  lang: Lang;
  uid: string;
  transactions: TransactionItem[];
  settings: UserSettings;
  safeDailyRef: number;
  currentMonth: string;
}

export function NoSpendStreakCard({
  lang,
  uid,
  transactions,
  safeDailyRef,
  currentMonth,
}: NoSpendStreakCardProps) {
  const ns = UI_COPY.noSpendStreak;
  const targetKey = `mizan_nospend_goal_${uid}`;
  const [weeklyGoal, setWeeklyGoal] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem(targetKey));
      return saved >= 1 && saved <= 7 ? saved : 2;
    } catch {
      return 2;
    }
  });

  const updateGoal = (next: number) => {
    const clamped = Math.max(1, Math.min(7, next));
    setWeeklyGoal(clamped);
    try {
      window.localStorage.setItem(targetKey, String(clamped));
    } catch {
      // ignore storage errors
    }
  };

  const stats = useMemo(() => {
    const dailySpend = new Map<string, number>();
    transactions
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .forEach((t) => dailySpend.set(t.date, (dailySpend.get(t.date) ?? 0) + t.amount));

    const limitRef = safeDailyRef > 0 ? safeDailyRef : Infinity;
    let streak = 0;
    for (let i = 0; i < 30; i++) {
      const iso = getOffsetDateISO(-i);
      const spent = dailySpend.get(iso) ?? 0;
      if (spent <= limitRef) streak += 1;
      else break;
    }

    let noSpendWeek = 0;
    for (let i = 0; i < 7; i++) {
      const iso = getOffsetDateISO(-i);
      if ((dailySpend.get(iso) ?? 0) === 0) noSpendWeek += 1;
    }

    const now = new Date();
    const daysElapsed = Math.max(1, now.getDate());
    let noSpendMonth = 0;
    for (let d = 1; d <= daysElapsed; d++) {
      const iso = `${currentMonth}-${String(d).padStart(2, '0')}`;
      if ((dailySpend.get(iso) ?? 0) === 0) noSpendMonth += 1;
    }

    return { streak, noSpendWeek, noSpendMonth };
  }, [transactions, safeDailyRef, currentMonth]);

  const pct = Math.min(100, (stats.noSpendWeek / Math.max(1, weeklyGoal)) * 100);
  const achieved = stats.noSpendWeek >= weeklyGoal;

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Flame className="w-4 h-4 text-orange-500" />
          <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
            {ns.title[lang]}
          </h3>
        </div>
        {achieved && (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
            <Trophy className="w-3.5 h-3.5" />
            {ns.achievedBadge[lang]}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl bg-gradient-to-br from-orange-50 to-amber-50 dark:from-orange-950/40 dark:to-amber-950/30 border border-orange-200/80 dark:border-orange-800/60 p-3">
          <p className="text-[11px] text-orange-800 dark:text-orange-300">{ns.currentStreak[lang]}</p>
          <p className="font-mono-nums text-xl font-bold text-orange-950 dark:text-orange-100 mt-0.5">
            {stats.streak} <span className="text-xs font-medium">{ns.daysUnit[lang]}</span>
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{ns.noSpendMonth[lang]}</p>
          <p className="font-mono-nums text-xl font-bold text-teal-700 dark:text-teal-300 mt-0.5">
            {stats.noSpendMonth} <span className="text-xs font-medium">{ns.daysUnit[lang]}</span>
          </p>
        </div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-3">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{ns.weeklyGoal[lang]}</p>
          <div className="flex items-center gap-1.5 mt-0.5">
            <button
              type="button"
              onClick={() => updateGoal(weeklyGoal - 1)}
              className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              -
            </button>
            <span className="font-mono-nums text-sm font-bold text-slate-900 dark:text-slate-100 min-w-[2.5rem] text-center">
              {stats.noSpendWeek}/{weeklyGoal}
            </span>
            <button
              type="button"
              onClick={() => updateGoal(weeklyGoal + 1)}
              className="w-6 h-6 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              +
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-300 ${
              achieved
                ? 'bg-gradient-to-r from-emerald-500 to-teal-500'
                : 'bg-gradient-to-r from-orange-400 to-amber-500'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">{ns.streakSub[lang]}</p>
      </div>
    </section>
  );
}

interface SmallLeaksDetectorProps {
  lang: Lang;
  currency: CurrencyCode;
  transactions: TransactionItem[];
  transfers: WalletTransfer[];
  currentMonth: string;
}

export function SmallLeaksDetector({
  lang,
  currency,
  transactions,
  transfers,
  currentMonth,
}: SmallLeaksDetectorProps) {
  const sl = UI_COPY.smallLeaks;

  const leaks = useMemo(() => {
    const monthExp = transactions.filter(
      (t) =>
        t.type === 'expense' &&
        t.bucket !== 'savings' &&
        !t.isRecurring &&
        t.date.startsWith(currentMonth)
    );
    const totalExp = monthExp.reduce((s, t) => s + t.amount, 0);
    const smallCap = Math.max(currency === 'XOF' ? 5000 : 50, totalExp * 0.1);

    const clusters = new Map<string, { label: string; count: number; total: number }>();
    monthExp.forEach((tx) => {
      if (tx.amount > smallCap) return;
      const key = tx.title.trim().toLowerCase().slice(0, 24);
      const prev = clusters.get(key);
      if (prev) {
        prev.count += 1;
        prev.total += tx.amount;
      } else {
        clusters.set(key, { label: tx.title, count: 1, total: tx.amount });
      }
    });

    const items = Array.from(clusters.values())
      .filter((c) => c.count >= 2)
      .sort((a, b) => b.total - a.total)
      .slice(0, 4);

    const monthFees = transfers
      .filter((tr) => tr.date.startsWith(currentMonth) && tr.fee > 0)
      .reduce((s, tr) => s + tr.fee, 0);

    const feeCount = transfers.filter(
      (tr) => tr.date.startsWith(currentMonth) && tr.fee > 0
    ).length;

    const monthlyTotal = items.reduce((s, i) => s + i.total, 0) + monthFees;
    return { items, monthFees, feeCount, monthlyTotal, yearlyTotal: monthlyTotal * 12 };
  }, [transactions, transfers, currentMonth, currency]);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Droplets className="w-4 h-4 text-cyan-600 dark:text-cyan-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {sl.title[lang]}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {sl.subtitle[lang]}
            </p>
          </div>
        </div>
        {leaks.monthlyTotal > 0 && (
          <div className="text-end font-mono-nums">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{sl.yearlyCost[lang]}</p>
            <p className="text-sm font-bold text-rose-600 dark:text-rose-400">
              {formatMoney(leaks.yearlyTotal, currency)}
            </p>
          </div>
        )}
      </div>

      {leaks.monthlyTotal === 0 ? (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{sl.empty[lang]}</span>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-100 dark:border-slate-800">
            <span className="text-slate-500 dark:text-slate-400">{sl.monthlyCost[lang]}</span>
            <span className="font-mono-nums font-bold text-slate-900 dark:text-slate-100">
              {formatMoney(leaks.monthlyTotal, currency)}
            </span>
          </div>
          {leaks.items.map((item) => (
            <div
              key={item.label}
              className="flex items-center justify-between gap-2 text-xs py-1"
            >
              <span className="text-slate-700 dark:text-slate-300 truncate">
                {item.label}{' '}
                <span className="text-slate-400 font-mono-nums">
                  ({item.count} {sl.timesWord[lang]})
                </span>
              </span>
              <span className="font-mono-nums font-semibold text-amber-700 dark:text-amber-300 shrink-0">
                {formatMoney(item.total, currency)}
              </span>
            </div>
          ))}
          {leaks.monthFees > 0 && (
            <div className="flex items-center justify-between gap-2 text-xs py-1 border-t border-slate-100 dark:border-slate-800 pt-2">
              <span className="text-slate-700 dark:text-slate-300 truncate">
                {sl.feesLabel[lang]}{' '}
                <span className="text-slate-400 font-mono-nums">
                  ({leaks.feeCount} {sl.timesWord[lang]})
                </span>
              </span>
              <span className="font-mono-nums font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                {formatMoney(leaks.monthFees, currency)}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

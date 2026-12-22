import { useMemo, useState, type FormEvent } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Building,
  CalendarCheck2,
  Camera,
  Car,
  CheckCircle2,
  CreditCard,
  Gem,
  Info,
  Landmark,
  Laptop,
  Package,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import {
  LIMITS,
  type AppView,
  type AssetCategory,
  type AssetItem,
  type NetWorthSnapshot,
  type TransactionItem,
  type UserSettings,
  type WalletAccount,
  type WalletTransfer,
} from '../types';
import {
  formatArabicDate,
  formatMoney,
  getCurrentMonthPrefix,
  getMonthLabel,
  getTodayISO,
} from '../lib/formatters';
import type { AssetInput, NetWorthSnapshotInput } from '../lib/firestoreService';
import { buildFullSummaryMessage } from '../lib/whatsappAlerts';
import { UI_COPY, type Lang } from '../i18n/translations';
import { MonthCloseModal } from './MonthCloseModal';
import { WarrantyTrackerCard } from './WarrantyTrackerCard';
import { RunwayWhatIfCard } from './RunwayWhatIfCard';
import { MultiCurrencyAllocationCard } from './MultiCurrencyAllocationCard';

interface NetWorthViewProps {
  lang: Lang;
  settings: UserSettings;
  wallets: WalletAccount[];
  transfers: WalletTransfer[];
  transactions: TransactionItem[];
  assets: AssetItem[];
  snapshots: NetWorthSnapshot[];
  whatsappPhone?: string;
  onCreateAsset: (input: AssetInput) => Promise<void>;
  onUpdateAsset: (assetId: string, input: AssetInput) => Promise<void>;
  onDeleteAsset: (assetId: string) => Promise<void>;
  onSaveSnapshot: (input: NetWorthSnapshotInput, exists: boolean) => Promise<void>;
  onDeleteSnapshot: (snapshotId: string) => Promise<void>;
  onNavigate: (view: AppView) => void;
  onNotify: (msg: string) => void;
}

const ASSET_CATEGORIES: AssetCategory[] = [
  'real_estate',
  'vehicle',
  'gold',
  'investment',
  'business',
  'electronics',
  'other',
];

const BREAKDOWN_COLORS = {
  remaining: '#10b981',
  wallets: '#0d9488',
  custom: '#4f46e5',
};

function getCategoryLabel(category: AssetCategory, lang: Lang): string {
  const nw = UI_COPY.networth;
  switch (category) {
    case 'real_estate':
      return nw.catRealEstate[lang];
    case 'vehicle':
      return nw.catVehicle[lang];
    case 'gold':
      return nw.catGold[lang];
    case 'investment':
      return nw.catInvestment[lang];
    case 'business':
      return nw.catBusiness[lang];
    case 'electronics':
      return nw.catElectronics[lang];
    default:
      return nw.catOther[lang];
  }
}

function getCategoryStyle(category: AssetCategory): string {
  switch (category) {
    case 'real_estate':
      return 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300';
    case 'vehicle':
      return 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300';
    case 'gold':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300';
    case 'investment':
      return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300';
    case 'business':
      return 'bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300';
    case 'electronics':
      return 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300';
    default:
      return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';
  }
}

function AssetIcon({ category, className }: { category: AssetCategory; className?: string }) {
  switch (category) {
    case 'real_estate':
      return <Building className={className} />;
    case 'vehicle':
      return <Car className={className} />;
    case 'gold':
      return <Gem className={className} />;
    case 'investment':
      return <TrendingUp className={className} />;
    case 'business':
      return <Package className={className} />;
    case 'electronics':
      return <Laptop className={className} />;
    default:
      return <Landmark className={className} />;
  }
}

export function NetWorthView({
  lang,
  settings,
  wallets,
  transfers,
  transactions,
  assets,
  snapshots,
  whatsappPhone = '',
  onCreateAsset,
  onUpdateAsset,
  onDeleteAsset,
  onSaveSnapshot,
  onDeleteSnapshot,
  onNavigate,
  onNotify,
}: NetWorthViewProps) {
  const nw = UI_COPY.networth;
  const cm = UI_COPY.common;
  const ws = UI_COPY.wealthSim;
  const mc = UI_COPY.monthClose;
  const currentMonth = getCurrentMonthPrefix();

  const [showAssetForm, setShowAssetForm] = useState(false);
  const [editingAssetId, setEditingAssetId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<AssetCategory>('real_estate');
  const [currentValue, setCurrentValue] = useState('');
  const [purchaseValue, setPurchaseValue] = useState('');
  const [acquiredDate, setAcquiredDate] = useState(getTodayISO());
  const [notes, setNotes] = useState('');
  const [savingAsset, setSavingAsset] = useState(false);
  const [savingSnapshot, setSavingSnapshot] = useState(false);
  const [monthCloseOpen, setMonthCloseOpen] = useState(false);
  const [simCutPct, setSimCutPct] = useState(0);
  const [simExtraIncome, setSimExtraIncome] = useState(0);

  const summary = useMemo(() => {
    const walletBalances = new Map<string, number>();
    wallets.forEach((w) => walletBalances.set(w.id, w.initialBalance));

    transactions.forEach((tx) => {
      if (!tx.walletId || !walletBalances.has(tx.walletId)) return;
      const cur = walletBalances.get(tx.walletId)!;
      walletBalances.set(tx.walletId, tx.type === 'income' ? cur + tx.amount : cur - tx.amount);
    });

    transfers.forEach((tr) => {
      if (walletBalances.has(tr.fromWalletId)) {
        walletBalances.set(
          tr.fromWalletId,
          walletBalances.get(tr.fromWalletId)! - (tr.amount + tr.fee)
        );
      }
      if (walletBalances.has(tr.toWalletId)) {
        walletBalances.set(tr.toWalletId, walletBalances.get(tr.toWalletId)! + tr.amount);
      }
    });

    let walletsTotal = 0;
    walletBalances.forEach((bal) => {
      walletsTotal += bal;
    });

    const monthTx = transactions.filter((t) => t.date.startsWith(currentMonth));
    const salaryIncome = monthTx
      .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const sideWorkIncome = monthTx
      .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const monthBaseIncome = salaryIncome > 0 ? salaryIncome : settings.monthlyIncomeTarget || 0;
    const monthTotalIncome = monthBaseIncome + sideWorkIncome;

    const monthExpenseList = monthTx.filter((t) => t.type === 'expense');
    const monthTotalSpent = monthExpenseList.reduce((s, t) => s + t.amount, 0);
    const expenseTxCount = monthExpenseList.length;

    const remainingCash = monthTotalIncome - monthTotalSpent;

    // Avoid double-counting transactions that already adjusted a wallet balance
    let linkedMonthNet = 0;
    let linkedTxCount = 0;
    monthTx.forEach((tx) => {
      if (tx.walletId && walletBalances.has(tx.walletId)) {
        linkedTxCount += 1;
        linkedMonthNet += tx.type === 'income' ? tx.amount : -tx.amount;
      }
    });

    const unlinkedRemaining = remainingCash - linkedMonthNet;
    const customAssetsTotal = assets.reduce((s, a) => s + Math.max(0, a.currentValue), 0);

    // Pure Net Worth: Money on hand in wallets + remaining money from income (+ optional custom properties)
    const netWorth = walletsTotal + unlinkedRemaining + customAssetsTotal;

    const retentionPct =
      monthTotalIncome > 0 ? (remainingCash / monthTotalIncome) * 100 : 0;
    const spentPct =
      monthTotalIncome > 0 ? (monthTotalSpent / monthTotalIncome) * 100 : 0;

    return {
      walletsTotal,
      monthBaseIncome,
      sideWorkIncome,
      monthTotalIncome,
      monthTotalSpent,
      expenseTxCount,
      spentPct,
      remainingCash,
      linkedMonthNet,
      linkedTxCount,
      unlinkedRemaining,
      customAssetsTotal,
      netWorth,
      retentionPct,
      monthTxCount: monthTx.length,
    };
  }, [wallets, transfers, transactions, assets, currentMonth, settings.monthlyIncomeTarget]);

  const sortedSnapshotsAsc = useMemo(
    () => [...snapshots].sort((a, b) => a.month.localeCompare(b.month)),
    [snapshots]
  );

  const currentSnapshotExists = useMemo(
    () => snapshots.some((s) => s.month === currentMonth),
    [snapshots, currentMonth]
  );

  // Build month-by-month evolution combining saved snapshots and transaction ledger history
  const evolutionSeries = useMemo(() => {
    const byMonth = new Map<
      string,
      { month: string; income: number; spent: number; netWorth: number; isLive: boolean }
    >();

    const txMonths = new Set<string>();
    transactions.forEach((t) => {
      if (t.date && t.date.length >= 7) {
        txMonths.add(t.date.slice(0, 7));
      }
    });

    txMonths.forEach((m) => {
      if (m === currentMonth) return;
      const mTx = transactions.filter((t) => t.date.startsWith(m));
      const mSalary = mTx
        .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
        .reduce((s, t) => s + t.amount, 0);
      const mSide = mTx
        .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
        .reduce((s, t) => s + t.amount, 0);
      const mBase = mSalary > 0 ? mSalary : settings.monthlyIncomeTarget || 0;
      const mIncome = mBase + mSide;
      const mSpent = mTx
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      byMonth.set(m, {
        month: m,
        income: Math.round(mIncome),
        spent: Math.round(mSpent),
        netWorth: Math.round(mIncome - mSpent),
        isLive: false,
      });
    });

    sortedSnapshotsAsc.forEach((s) => {
      if (s.month === currentMonth) return;
      byMonth.set(s.month, {
        month: s.month,
        income: Math.round(s.assetsTotal),
        spent: Math.round(s.liabilitiesTotal),
        netWorth: Math.round(s.netWorth),
        isLive: false,
      });
    });

    byMonth.set(currentMonth, {
      month: currentMonth,
      income: Math.round(summary.monthTotalIncome),
      spent: Math.round(summary.monthTotalSpent),
      netWorth: Math.round(summary.netWorth),
      isLive: true,
    });

    return Array.from(byMonth.values())
      .sort((a, b) => a.month.localeCompare(b.month))
      .map((row) => ({
        ...row,
        label: row.isLive ? `${getMonthLabel(row.month, lang)} *` : getMonthLabel(row.month, lang),
      }));
  }, [
    transactions,
    sortedSnapshotsAsc,
    currentMonth,
    lang,
    settings.monthlyIncomeTarget,
    summary.monthTotalIncome,
    summary.monthTotalSpent,
    summary.netWorth,
  ]);

  const deltaVsPrevious = useMemo(() => {
    const prior = evolutionSeries.filter((r) => r.month < currentMonth);
    if (prior.length === 0) return null;
    const prev = prior[prior.length - 1];
    const diff = summary.netWorth - prev.netWorth;
    const base = Math.abs(prev.netWorth);
    const pct = base > 0 ? (diff / base) * 100 : null;
    return { diff, pct, prevMonth: prev.month };
  }, [evolutionSeries, currentMonth, summary.netWorth]);

  const breakdownData = useMemo(() => {
    const remainingPart = Math.max(0, summary.unlinkedRemaining);
    const walletsPart = Math.max(0, summary.walletsTotal);
    const customPart = Math.max(0, summary.customAssetsTotal);
    const total = remainingPart + walletsPart + customPart;

    const raw = [
      {
        key: 'remaining',
        label: nw.sourceRemaining[lang],
        value: remainingPart,
        color: BREAKDOWN_COLORS.remaining,
        view: 'finance' as AppView,
      },
      {
        key: 'wallets',
        label: nw.sourceWallets[lang],
        value: walletsPart,
        color: BREAKDOWN_COLORS.wallets,
        view: 'wallets' as AppView,
      },
      {
        key: 'custom',
        label: nw.sourceCustom[lang],
        value: customPart,
        color: BREAKDOWN_COLORS.custom,
        view: 'networth' as AppView,
      },
    ];

    return raw.map((item) => ({
      ...item,
      pct: total > 0 ? (item.value / total) * 100 : 0,
    }));
  }, [lang, nw, summary.unlinkedRemaining, summary.walletsTotal, summary.customAssetsTotal]);

  const pieData = breakdownData.filter((d) => d.value > 0);

  const historyRows = useMemo(() => {
    const asc = sortedSnapshotsAsc;
    return asc
      .map((snap, idx) => ({
        snap,
        delta: idx > 0 ? snap.netWorth - asc[idx - 1].netWorth : null,
      }))
      .reverse();
  }, [sortedSnapshotsAsc]);

  const resetAssetForm = () => {
    setEditingAssetId(null);
    setName('');
    setCategory('real_estate');
    setCurrentValue('');
    setPurchaseValue('');
    setAcquiredDate(getTodayISO());
    setNotes('');
  };

  const openNewAsset = () => {
    resetAssetForm();
    setShowAssetForm(true);
  };

  const openEditAsset = (asset: AssetItem) => {
    setEditingAssetId(asset.id);
    setName(asset.name);
    setCategory(asset.category);
    setCurrentValue(String(asset.currentValue));
    setPurchaseValue(String(asset.purchaseValue));
    setAcquiredDate(asset.acquiredDate);
    setNotes(asset.notes || '');
    setShowAssetForm(true);
  };

  const handleSubmitAsset = async (e: FormEvent) => {
    e.preventDefault();
    const curVal = Number(currentValue);
    const purVal = purchaseValue.trim() === '' ? curVal : Number(purchaseValue);
    if (!name.trim() || !Number.isFinite(curVal) || curVal < 0) return;
    setSavingAsset(true);
    try {
      const payload: AssetInput = {
        name: name.trim(),
        category,
        currentValue: Math.min(LIMITS.MAX_AMOUNT, curVal),
        purchaseValue: Math.min(LIMITS.MAX_AMOUNT, Number.isFinite(purVal) && purVal >= 0 ? purVal : 0),
        acquiredDate,
        notes: notes.trim(),
      };
      if (editingAssetId) {
        await onUpdateAsset(editingAssetId, payload);
      } else {
        await onCreateAsset(payload);
      }
      setShowAssetForm(false);
      resetAssetForm();
    } finally {
      setSavingAsset(false);
    }
  };

  const handleSaveCurrentSnapshot = async () => {
    setSavingSnapshot(true);
    try {
      await onSaveSnapshot(
        {
          month: currentMonth,
          walletsTotal: summary.walletsTotal,
          goalsTotal: 0,
          customAssetsTotal: summary.customAssetsTotal,
          receivablesTotal: 0,
          assetsTotal: summary.monthTotalIncome,
          liabilitiesTotal: summary.monthTotalSpent,
          netWorth: summary.netWorth,
        },
        currentSnapshotExists
      );
    } finally {
      setSavingSnapshot(false);
    }
  };

  const handleCloseMonth = async () => {
    await handleSaveCurrentSnapshot();
    setMonthCloseOpen(true);
  };

  const projection = useMemo(() => {
    const baseNetMonthly = summary.monthTotalIncome - summary.monthTotalSpent;
    const savedFromCut = summary.monthTotalSpent * (Math.max(0, Math.min(80, simCutPct)) / 100);
    const extraInc = Number.isFinite(simExtraIncome) && simExtraIncome > 0 ? simExtraIncome : 0;
    const optimizedNetMonthly = baseNetMonthly + savedFromCut + extraInc;

    const points = Array.from({ length: 13 }, (_, idx) => ({
      monthIdx: idx,
      label: idx === 0 ? ws.nowLabel[lang] : `${ws.monthShort[lang]}${idx}`,
      current: Math.round(summary.netWorth + baseNetMonthly * idx),
      optimized: Math.round(summary.netWorth + optimizedNetMonthly * idx),
    }));

    return {
      baseNetMonthly,
      optimizedNetMonthly,
      sixMonthCurrent: points[6].current,
      sixMonthOptimized: points[6].optimized,
      yearCurrent: points[12].current,
      yearOptimized: points[12].optimized,
      points,
    };
  }, [
    summary.monthTotalIncome,
    summary.monthTotalSpent,
    summary.netWorth,
    simCutPct,
    simExtraIncome,
    lang,
    ws.nowLabel,
    ws.monthShort,
  ]);

  const prevMonthRow = useMemo(() => {
    const prior = evolutionSeries.filter((r) => r.month < currentMonth);
    return prior.length > 0 ? prior[prior.length - 1] : null;
  }, [evolutionSeries, currentMonth]);

  const monthCloseMessage = useMemo(() => {
    const todayISO = getTodayISO();
    const todayTx = transactions.filter((t) => t.date === todayISO);
    const todayExpense = todayTx
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const todayIncome = todayTx
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    return buildFullSummaryMessage({
      lang,
      currency: settings.currency,
      displayName: settings.displayName,
      baseMonthly: summary.monthBaseIncome,
      sideWorkIncome: summary.sideWorkIncome,
      monthExpense: summary.monthTotalSpent,
      monthSavings: 0,
      remainingCash: summary.remainingCash,
      todayExpense,
      todayIncome,
      overdueDebtsCount: 0,
      overdueDebtsTotal: 0,
      nearBudgetCount: 0,
    });
  }, [lang, settings.currency, settings.displayName, summary, transactions]);

  const retentionHealth =
    summary.remainingCash < 0
      ? {
          label: nw.retentionNegative[lang],
          cls: 'text-rose-700 dark:text-rose-400',
          bar: 'bg-rose-500',
        }
      : summary.retentionPct >= 40
        ? {
            label: nw.retentionStrong[lang],
            cls: 'text-emerald-700 dark:text-emerald-400',
            bar: 'bg-emerald-500',
          }
        : summary.retentionPct >= 15
          ? {
              label: nw.retentionModerate[lang],
              cls: 'text-teal-700 dark:text-teal-400',
              bar: 'bg-teal-500',
            }
          : {
              label: nw.retentionLow[lang],
              cls: 'text-amber-700 dark:text-amber-400',
              bar: 'bg-amber-500',
            };

  const isPositiveNet = summary.netWorth >= 0;

  return (
    <div className="space-y-6">
      {/* Hero Net Worth Banner */}
      <section
        className={`relative overflow-hidden rounded-3xl p-6 sm:p-8 text-white shadow-xl ${
          isPositiveNet
            ? 'bg-gradient-to-br from-emerald-700 via-teal-700 to-cyan-800 shadow-teal-900/20'
            : 'bg-gradient-to-br from-rose-700 via-red-700 to-orange-800 shadow-rose-900/25'
        }`}
      >
        <div
          aria-hidden="true"
          className="absolute -top-20 -end-20 w-72 h-72 rounded-full bg-white/10 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-24 -start-12 w-64 h-64 rounded-full bg-amber-300/15 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide text-emerald-50/90">
              <Banknote className="w-4 h-4" />
              <span>{nw.heroLabel[lang]}</span>
              <span className="px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-mono-nums">
                {getMonthLabel(currentMonth, lang)}
              </span>
            </div>

            <div className="text-3xl sm:text-5xl font-bold font-mono-nums tracking-tight">
              {formatMoney(summary.netWorth, settings.currency)}
            </div>

            <p className="text-xs sm:text-sm text-white/85 max-w-2xl">
              {nw.heroFormula[lang]}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-mono-nums">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-white/15 border border-white/15 text-white">
                <span className="text-white/75">{nw.chartIncome[lang]}:</span>
                <strong>{formatMoney(summary.monthTotalIncome, settings.currency)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-rose-500/35 border border-rose-300/35 text-rose-50">
                <span className="text-rose-100/90">{nw.totalSpentMonth[lang]}:</span>
                <strong>{formatMoney(summary.monthTotalSpent, settings.currency)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-emerald-400/25 border border-emerald-200/30 text-emerald-50">
                <span className="text-emerald-50/85">{nw.remainingFromIncome[lang]}:</span>
                <strong>{formatMoney(summary.remainingCash, settings.currency)}</strong>
              </span>
            </div>

            {deltaVsPrevious ? (
              <div className="inline-flex items-center gap-2 pt-1 text-xs sm:text-sm font-semibold">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl font-mono-nums ${
                    deltaVsPrevious.diff >= 0
                      ? 'bg-emerald-400/25 text-emerald-50'
                      : 'bg-rose-400/30 text-rose-50'
                  }`}
                >
                  {deltaVsPrevious.diff >= 0 ? (
                    <ArrowUpRight className="w-4 h-4" />
                  ) : (
                    <ArrowDownRight className="w-4 h-4" />
                  )}
                  {deltaVsPrevious.diff >= 0 ? '+' : ''}
                  {formatMoney(deltaVsPrevious.diff, settings.currency)}
                  {deltaVsPrevious.pct !== null && (
                    <span className="opacity-90">
                      ({deltaVsPrevious.diff >= 0 ? '+' : ''}
                      {deltaVsPrevious.pct.toFixed(1)}%)
                    </span>
                  )}
                </span>
                <span className="text-white/80">
                  {nw.vsLastMonth[lang]} ({getMonthLabel(deltaVsPrevious.prevMonth, lang)})
                </span>
              </div>
            ) : (
              <p className="text-xs text-white/75 pt-1">{nw.firstSnapshotHint[lang]}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleCloseMonth}
              disabled={savingSnapshot}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-white text-slate-900 hover:bg-emerald-50 font-semibold text-sm shadow-lg transition-all cursor-pointer disabled:opacity-60"
            >
              <CalendarCheck2 className="w-4 h-4 text-emerald-600" />
              <span>{savingSnapshot ? cm.saving[lang] : mc.btn[lang]}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveCurrentSnapshot}
              disabled={savingSnapshot}
              className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-sm transition-all cursor-pointer disabled:opacity-60"
            >
              {currentSnapshotExists ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-200" />
              ) : (
                <Camera className="w-4 h-4 text-white" />
              )}
              <span>
                {currentSnapshotExists
                  ? nw.updateSnapshotBtn[lang]
                  : nw.saveSnapshotBtn[lang]}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {nw.totalIncome[lang]}
            </span>
            <span className="p-2 rounded-xl bg-teal-100 text-teal-700 dark:bg-teal-950/60 dark:text-teal-400">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono-nums text-slate-900 dark:text-slate-50">
            {formatMoney(summary.monthTotalIncome, settings.currency)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-mono-nums">
            {nw.baseIncomeSub[lang]}: {formatMoney(summary.monthBaseIncome, settings.currency)}
            {summary.sideWorkIncome > 0 && (
              <>
                {' '}· +{formatMoney(summary.sideWorkIncome, settings.currency)} {nw.sideWorkSub[lang]}
              </>
            )}
          </p>
        </div>

        <div className="rounded-2xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/60 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-rose-700 dark:text-rose-300">
              {nw.totalSpentMonth[lang]}
            </span>
            <span className="p-2 rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-400">
              <TrendingDown className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono-nums text-rose-600 dark:text-rose-400">
            {formatMoney(summary.monthTotalSpent, settings.currency)}
          </div>
          <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80 mt-1.5 font-mono-nums">
            {summary.spentPct.toFixed(1)}% {nw.ofIncomeSpent[lang]} · {summary.expenseTxCount}{' '}
            {nw.expensesCount[lang]}
          </p>
        </div>

        <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {nw.remainingFromIncome[lang]}
            </span>
            <span className="p-2 rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400">
              <Banknote className="w-4 h-4" />
            </span>
          </div>
          <div
            className={`text-xl sm:text-2xl font-bold font-mono-nums ${
              summary.remainingCash >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {formatMoney(summary.remainingCash, settings.currency)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-mono-nums">
            {summary.retentionPct.toFixed(1)}% {nw.ofIncomeSpent[lang]}
          </p>
        </div>

        <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {nw.walletBalanceCard[lang]}
            </span>
            <span className="p-2 rounded-xl bg-cyan-100 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400">
              <Wallet className="w-4 h-4" />
            </span>
          </div>
          <div className="text-xl sm:text-2xl font-bold font-mono-nums text-cyan-700 dark:text-cyan-400">
            {formatMoney(summary.walletsTotal, settings.currency)}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-mono-nums">
            {wallets.length} {nw.activeWalletsSuffix[lang]}
          </p>
        </div>

        <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {nw.retentionRate[lang]}
            </span>
            <span className="text-sm font-bold font-mono-nums text-slate-900 dark:text-slate-100">
              {summary.retentionPct.toFixed(1)}%
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden my-3">
            <div
              className={`h-full rounded-full transition-all duration-500 ${retentionHealth.bar}`}
              style={{ width: `${Math.max(0, Math.min(100, summary.retentionPct))}%` }}
            />
          </div>
          <p className={`text-xs font-semibold ${retentionHealth.cls}`}>{retentionHealth.label}</p>
        </div>
      </section>

      {/* Live Formula Transparency Strip */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
            {nw.linkedOverviewTitle[lang]}
          </h2>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('wallets')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
            >
              <CreditCard className="w-3.5 h-3.5 text-teal-600" />
              {nw.manageWalletsBtn[lang]}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('finance')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-emerald-500 cursor-pointer"
            >
              <Banknote className="w-3.5 h-3.5 text-emerald-600" />
              {nw.manageFinanceBtn[lang]}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
          <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-900/60 p-3.5">
            <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
              {nw.sourceWallets[lang]}
            </p>
            <p className="text-lg font-bold font-mono-nums text-slate-900 dark:text-slate-50 mt-1">
              {formatMoney(summary.walletsTotal, settings.currency)}
            </p>
          </div>

          <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900/60 p-3.5">
            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              {nw.formulaPlus[lang]}{' '}
              {summary.linkedTxCount > 0 ? nw.unlinkedPortion[lang] : nw.sourceRemaining[lang]}
            </p>
            <p className="text-lg font-bold font-mono-nums text-slate-900 dark:text-slate-50 mt-1">
              {formatMoney(summary.unlinkedRemaining, settings.currency)}
            </p>
          </div>

          <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-900/60 p-3.5">
            <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
              {nw.formulaPlus[lang]} {nw.sourceCustom[lang]}
            </p>
            <p className="text-lg font-bold font-mono-nums text-slate-900 dark:text-slate-50 mt-1">
              {formatMoney(summary.customAssetsTotal, settings.currency)}
            </p>
          </div>

          <div
            className={`rounded-xl p-3.5 border ${
              isPositiveNet
                ? 'bg-emerald-600 text-white border-emerald-500'
                : 'bg-rose-600 text-white border-rose-500'
            }`}
          >
            <p className="text-[11px] font-semibold text-white/85">
              {nw.formulaEquals[lang]} {nw.chartNetWorth[lang]}
            </p>
            <p className="text-lg font-bold font-mono-nums mt-1">
              {formatMoney(summary.netWorth, settings.currency)}
            </p>
          </div>
        </div>

        {summary.linkedTxCount > 0 && (
          <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/50 rounded-xl px-3.5 py-2.5 border border-slate-200/60 dark:border-slate-800/60">
            <Info className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>
              {nw.dedupNote[lang]} ({summary.linkedTxCount} {nw.linkedTxCount[lang]})
            </span>
          </div>
        )}
      </section>

      {/* Evolution Chart + Breakdown */}
      <section className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {nw.evolutionTitle[lang]}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {nw.evolutionSub[lang]}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs font-medium">
              <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                {nw.chartNetWorth[lang]}
              </span>
              <span className="inline-flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-500/70" />
                {nw.chartIncome[lang]}
              </span>
              <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                {nw.chartSpent[lang]}
              </span>
            </div>
          </div>

          <div dir="ltr" className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={evolutionSeries} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
                <defs>
                  <linearGradient id="nwNetGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748b' }}
                  axisLine={false}
                  tickLine={false}
                  width={68}
                  tickFormatter={(v: number) =>
                    Math.abs(v) >= 1_000_000
                      ? `${(v / 1_000_000).toFixed(1)}M`
                      : Math.abs(v) >= 1_000
                        ? `${Math.round(v / 1_000)}k`
                        : String(v)
                  }
                />
                <Tooltip
                  formatter={(value, name) => {
                    const num = Array.isArray(value) ? Number(value[0] ?? 0) : Number(value ?? 0);
                    return [
                      formatMoney(num, settings.currency),
                      name === 'netWorth'
                        ? nw.chartNetWorth[lang]
                        : name === 'income'
                          ? nw.chartIncome[lang]
                          : nw.chartSpent[lang],
                    ];
                  }}
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid rgba(148,163,184,0.35)',
                    backgroundColor: 'rgba(15,23,42,0.92)',
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="income"
                  name="income"
                  fill="#0d9488"
                  fillOpacity={0.24}
                  radius={[6, 6, 0, 0]}
                  barSize={26}
                />
                <Area
                  type="monotone"
                  dataKey="netWorth"
                  name="netWorth"
                  stroke="#10b981"
                  strokeWidth={3}
                  fill="url(#nwNetGradient)"
                  dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }}
                  activeDot={{ r: 6 }}
                />
                <Line
                  type="monotone"
                  dataKey="spent"
                  name="spent"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={{ r: 3, fill: '#f43f5e' }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-2">
            * {getMonthLabel(currentMonth, lang)} — {nw.liveBadge[lang]} · {nw.allTimeNetNote[lang]}
          </p>
        </div>

        {/* Net Worth Breakdown */}
        <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs flex flex-col">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50 mb-4">
            {nw.breakdownTitle[lang]}
          </h2>

          {pieData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-center text-sm text-slate-500 dark:text-slate-400 py-10 px-4">
              {nw.breakdownEmpty[lang]}
            </div>
          ) : (
            <div dir="ltr" className="h-44 w-full mb-4">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    dataKey="value"
                    nameKey="label"
                    innerRadius={48}
                    outerRadius={72}
                    paddingAngle={3}
                  >
                    {pieData.map((entry) => (
                      <Cell key={entry.key} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value) => {
                      const num = Array.isArray(value) ? Number(value[0] ?? 0) : Number(value ?? 0);
                      return formatMoney(num, settings.currency);
                    }}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid rgba(148,163,184,0.35)',
                      backgroundColor: 'rgba(15,23,42,0.92)',
                      color: '#f8fafc',
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="space-y-3 mt-auto">
            {breakdownData.map((item) => (
              <div key={item.key} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => item.view !== 'networth' && onNavigate(item.view)}
                    className={`flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 ${
                      item.view !== 'networth' ? 'hover:text-teal-600 cursor-pointer' : ''
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span>{item.label}</span>
                  </button>
                  <span className="font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                    {formatMoney(item.value, settings.currency)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.min(100, item.pct)}%`,
                        backgroundColor: item.color,
                      }}
                    />
                  </div>
                  <span className="w-10 text-end text-[11px] font-mono-nums text-slate-500 dark:text-slate-400">
                    {item.pct.toFixed(0)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6-Month & 12-Month Wealth Projection Simulator */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="p-2.5 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white shrink-0">
              <SlidersHorizontal className="w-4 h-4" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
                {ws.title[lang]}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {ws.subtitle[lang]}
              </p>
            </div>
          </div>
          {(simCutPct > 0 || simExtraIncome > 0) && (
            <button
              type="button"
              onClick={() => {
                setSimCutPct(0);
                setSimExtraIncome(0);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-teal-500 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {ws.resetBtn[lang]}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800 p-4 space-y-4">
            <div>
              <div className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                <span>{ws.cutSpendPct[lang]}</span>
                <span className="font-mono-nums text-teal-700 dark:text-teal-400">
                  {simCutPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={50}
                step={5}
                value={simCutPct}
                onChange={(e) => setSimCutPct(Number(e.target.value))}
                className="w-full accent-teal-600 cursor-pointer"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {ws.extraMonthlyIncome[lang]} ({settings.currency})
              </label>
              <input
                type="number"
                min={0}
                step={1000}
                value={simExtraIncome || ''}
                onChange={(e) => setSimExtraIncome(Math.max(0, Number(e.target.value) || 0))}
                placeholder="0"
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800/70 space-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-500 dark:text-slate-400">{ws.monthlyNetCurrent[lang]}</span>
                <span
                  className={`font-mono-nums font-bold ${
                    projection.baseNetMonthly >= 0
                      ? 'text-slate-900 dark:text-slate-100'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatMoney(projection.baseNetMonthly, settings.currency)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                  {ws.monthlyNetOptimized[lang]}
                </span>
                <span className="font-mono-nums font-bold text-emerald-700 dark:text-emerald-400">
                  {formatMoney(projection.optimizedNetMonthly, settings.currency)}
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200/80 dark:border-teal-800/60 p-4">
                <p className="text-xs font-semibold text-teal-800 dark:text-teal-300">
                  {ws.in6Months[lang]}
                </p>
                <p className="text-2xl font-bold font-mono-nums text-slate-900 dark:text-slate-50 mt-1">
                  {formatMoney(projection.sixMonthOptimized, settings.currency)}
                </p>
                {(simCutPct > 0 || simExtraIncome > 0) && (
                  <p className="text-[11px] font-mono-nums text-teal-700 dark:text-teal-300 mt-1">
                    {ws.currentPath[lang]}: {formatMoney(projection.sixMonthCurrent, settings.currency)}
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 shadow-md shadow-teal-900/15">
                <p className="text-xs font-semibold text-emerald-50/90">
                  {ws.in12Months[lang]}
                </p>
                <p className="text-2xl font-bold font-mono-nums mt-1">
                  {formatMoney(projection.yearOptimized, settings.currency)}
                </p>
                {(simCutPct > 0 || simExtraIncome > 0) && (
                  <p className="text-[11px] font-mono-nums text-emerald-50/90 mt-1">
                    +{formatMoney(projection.yearOptimized - projection.yearCurrent, settings.currency)}{' '}
                    ({ws.optimizedPath[lang]})
                  </p>
                )}
              </div>
            </div>

            <div dir="ltr" className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={projection.points} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <defs>
                    <linearGradient id="simOptGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 10, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    width={62}
                    tickFormatter={(v: number) =>
                      Math.abs(v) >= 1_000_000
                        ? `${(v / 1_000_000).toFixed(1)}M`
                        : Math.abs(v) >= 1_000
                          ? `${Math.round(v / 1_000)}k`
                          : String(v)
                    }
                  />
                  <Tooltip
                    formatter={(value, name) => {
                      const num = Array.isArray(value) ? Number(value[0] ?? 0) : Number(value ?? 0);
                      return [
                        formatMoney(num, settings.currency),
                        name === 'optimized' ? ws.optimizedPath[lang] : ws.currentPath[lang],
                      ];
                    }}
                    contentStyle={{
                      borderRadius: 12,
                      border: '1px solid rgba(148,163,184,0.35)',
                      backgroundColor: 'rgba(15,23,42,0.92)',
                      color: '#f8fafc',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="current"
                    name="current"
                    stroke="#64748b"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                  <Area
                    type="monotone"
                    dataKey="optimized"
                    name="optimized"
                    stroke="#10b981"
                    strokeWidth={2.5}
                    fill="url(#simOptGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Optional Custom Properties Section */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              {nw.assetsSectionTitle[lang]}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {nw.assetsSectionSub[lang]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => (showAssetForm ? (setShowAssetForm(false), resetAssetForm()) : openNewAsset())}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
          >
            {showAssetForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAssetForm ? cm.cancel[lang] : nw.addAssetBtn[lang]}</span>
          </button>
        </div>

        {showAssetForm && (
          <form
            onSubmit={handleSubmitAsset}
            className="rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {editingAssetId ? nw.editAssetTitle[lang] : nw.newAssetTitle[lang]}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {nw.assetName[lang]}
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={nw.assetNamePlaceholder[lang]}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {nw.assetCategory[lang]}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as AssetCategory)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                >
                  {ASSET_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {getCategoryLabel(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {nw.acquiredDate[lang]}
                </label>
                <input
                  type="date"
                  required
                  value={acquiredDate}
                  onChange={(e) => setAcquiredDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {nw.currentValue[lang]} ({settings.currency})
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="any"
                  value={currentValue}
                  onChange={(e) => setCurrentValue(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 text-sm font-mono-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {nw.purchaseValue[lang]} ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={purchaseValue}
                  onChange={(e) => setPurchaseValue(e.target.value)}
                  placeholder={currentValue || '0'}
                  className="w-full px-3.5 py-2.5 text-sm font-mono-nums rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {UI_COPY.modals.notes[lang]}
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowAssetForm(false);
                  resetAssetForm();
                }}
                className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={savingAsset}
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer disabled:opacity-60"
              >
                {savingAsset ? cm.saving[lang] : cm.save[lang]}
              </button>
            </div>
          </form>
        )}

        {assets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 py-8 px-4 text-center text-sm text-slate-500 dark:text-slate-400">
            {nw.assetsEmpty[lang]}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {assets.map((asset) => {
              const gain = asset.currentValue - asset.purchaseValue;
              const gainPct = asset.purchaseValue > 0 ? (gain / asset.purchaseValue) * 100 : 0;
              return (
                <div
                  key={asset.id}
                  className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 flex flex-col gap-3 hover:border-indigo-300 dark:hover:border-indigo-800 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={`p-2.5 rounded-xl shrink-0 ${getCategoryStyle(asset.category)}`}>
                        <AssetIcon category={asset.category} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                          {asset.name}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {getCategoryLabel(asset.category, lang)} · {formatArabicDate(asset.acquiredDate, lang)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEditAsset(asset)}
                        aria-label={cm.edit[lang]}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteAsset(asset.id)}
                        aria-label={cm.delete[lang]}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex items-end justify-between gap-2 pt-1 border-t border-slate-200/70 dark:border-slate-800/70">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {nw.currentValue[lang]}
                      </p>
                      <p className="text-lg font-bold font-mono-nums text-slate-900 dark:text-slate-50">
                        {formatMoney(asset.currentValue, settings.currency)}
                      </p>
                    </div>
                    {asset.purchaseValue > 0 && (
                      <div className="text-end">
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {nw.gainLoss[lang]}
                        </p>
                        <p
                          className={`text-xs font-bold font-mono-nums ${
                            gain > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : gain < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {gain > 0 ? '+' : ''}
                          {formatMoney(gain, settings.currency)}{' '}
                          {gain !== 0 && `(${gain > 0 ? '+' : ''}${gainPct.toFixed(1)}%)`}
                        </p>
                      </div>
                    )}
                  </div>

                  {asset.notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {asset.notes}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Monthly Snapshots History Table */}
      <section className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {nw.snapshotsHistoryTitle[lang]}
          </h2>
          <span className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">
            {snapshots.length}
          </span>
        </div>

        {historyRows.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400 py-6 text-center">
            {nw.snapshotsEmpty[lang]}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 px-3 text-start font-semibold">{nw.colMonth[lang]}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{nw.chartIncome[lang]}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{nw.chartSpent[lang]}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{nw.chartNetWorth[lang]}</th>
                  <th className="py-2.5 px-3 text-end font-semibold">{nw.colChange[lang]}</th>
                  <th className="py-2.5 px-2 text-end font-semibold">{UI_COPY.finance.colAction[lang]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {historyRows.map(({ snap, delta }) => (
                  <tr key={snap.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-3 font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {getMonthLabel(snap.month, lang)}
                    </td>
                    <td className="py-3 px-3 text-end font-mono-nums text-teal-700 dark:text-teal-400 whitespace-nowrap">
                      {formatMoney(snap.assetsTotal, settings.currency)}
                    </td>
                    <td className="py-3 px-3 text-end font-mono-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                      {formatMoney(snap.liabilitiesTotal, settings.currency)}
                    </td>
                    <td className="py-3 px-3 text-end font-mono-nums font-bold text-slate-900 dark:text-slate-50 whitespace-nowrap">
                      {formatMoney(snap.netWorth, settings.currency)}
                    </td>
                    <td className="py-3 px-3 text-end font-mono-nums text-xs font-semibold whitespace-nowrap">
                      {delta === null ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span
                          className={
                            delta >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }
                        >
                          {delta >= 0 ? '+' : ''}
                          {formatMoney(delta, settings.currency)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-2 text-end">
                      <button
                        type="button"
                        onClick={() => onDeleteSnapshot(snap.id)}
                        aria-label={cm.delete[lang]}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <RunwayWhatIfCard
        lang={lang}
        settings={settings}
        transactions={transactions}
        wallets={wallets}
        transfers={transfers}
      />

      <MultiCurrencyAllocationCard
        lang={lang}
        settings={settings}
        wallets={wallets}
        transfers={transfers}
        transactions={transactions}
        assets={assets}
      />

      <WarrantyTrackerCard
        lang={lang}
        uid={settings.ownerId}
        currency={settings.currency}
        whatsappPhone={whatsappPhone}
        onNotify={onNotify}
      />

      <MonthCloseModal
        lang={lang}
        open={monthCloseOpen}
        onClose={() => setMonthCloseOpen(false)}
        month={currentMonth}
        prevMonth={prevMonthRow?.month ?? null}
        currency={settings.currency}
        income={summary.monthTotalIncome}
        spent={summary.monthTotalSpent}
        remaining={summary.remainingCash}
        netWorth={summary.netWorth}
        prevIncome={prevMonthRow?.income ?? null}
        prevSpent={prevMonthRow?.spent ?? null}
        prevNetWorth={prevMonthRow?.netWorth ?? null}
        whatsappPhone={whatsappPhone}
        summaryMessage={monthCloseMessage}
        onOpenReportsPdf={() => onNavigate('reports')}
        onNotify={onNotify}
      />
    </div>
  );
}

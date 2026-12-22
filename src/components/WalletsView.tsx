import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Building2,
  Coins,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  LIMITS,
  type TransactionItem,
  type UserSettings,
  type WalletAccount,
  type WalletTransfer,
  type WalletType,
} from '../types';
import {
  formatArabicDate,
  formatMoney,
  getCurrentMonthPrefix,
  getTodayISO,
} from '../lib/formatters';
import type { TransactionInput, TransferInput, WalletInput } from '../lib/firestoreService';
import { UI_COPY, type Lang } from '../i18n/translations';
import { RemittanceTrackerCard } from './RemittanceTrackerCard';

interface WalletsViewProps {
  lang: Lang;
  settings: UserSettings;
  wallets: WalletAccount[];
  transfers: WalletTransfer[];
  transactions: TransactionItem[];
  onCreateWallet: (input: WalletInput) => Promise<void>;
  onUpdateWallet: (walletId: string, input: WalletInput) => Promise<void>;
  onDeleteWallet: (walletId: string) => Promise<void>;
  onCreateTransfer: (input: TransferInput) => Promise<void>;
  onDeleteTransfer: (transferId: string) => Promise<void>;
  onLogExpense?: (input: TransactionInput) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const WALLET_TYPE_ORDER: WalletType[] = [
  'cash',
  'bank',
  'wave',
  'orange_money',
  'mtn_momo',
  'moov_money',
  'other',
];

const QUICK_PRESETS: { type: WalletType; label: Record<Lang, string> }[] = [
  { type: 'cash', label: { ar: 'كاش', en: 'Cash', fr: 'Espèces' } },
  { type: 'wave', label: { ar: 'Wave', en: 'Wave', fr: 'Wave' } },
  { type: 'orange_money', label: { ar: 'Orange Money', en: 'Orange Money', fr: 'Orange Money' } },
  { type: 'mtn_momo', label: { ar: 'MTN MoMo', en: 'MTN MoMo', fr: 'MTN MoMo' } },
  { type: 'bank', label: { ar: 'البنك', en: 'Bank', fr: 'Banque' } },
];

function walletCardStyle(type: WalletType): string {
  switch (type) {
    case 'wave':
      return 'bg-gradient-to-br from-sky-500/12 via-white to-cyan-500/10 dark:from-sky-900/40 dark:via-slate-900 dark:to-cyan-950/35 border-sky-200 dark:border-sky-800/70';
    case 'orange_money':
      return 'bg-gradient-to-br from-orange-500/14 via-white to-amber-500/10 dark:from-orange-950/45 dark:via-slate-900 dark:to-amber-950/30 border-orange-200 dark:border-orange-800/70';
    case 'mtn_momo':
      return 'bg-gradient-to-br from-amber-400/20 via-white to-yellow-500/10 dark:from-amber-950/45 dark:via-slate-900 dark:to-yellow-950/30 border-amber-300 dark:border-amber-800/70';
    case 'moov_money':
      return 'bg-gradient-to-br from-blue-500/12 via-white to-indigo-500/10 dark:from-blue-950/45 dark:via-slate-900 dark:to-indigo-950/35 border-blue-200 dark:border-blue-800/70';
    case 'bank':
      return 'bg-gradient-to-br from-indigo-500/12 via-white to-violet-500/10 dark:from-indigo-950/45 dark:via-slate-900 dark:to-violet-950/35 border-indigo-200 dark:border-indigo-800/70';
    case 'cash':
      return 'bg-gradient-to-br from-emerald-500/14 via-white to-teal-500/10 dark:from-emerald-950/45 dark:via-slate-900 dark:to-teal-950/35 border-emerald-200 dark:border-emerald-800/70';
    default:
      return 'bg-gradient-to-br from-teal-500/12 via-white to-slate-100/60 dark:from-teal-950/45 dark:via-slate-900 dark:to-slate-900 border-teal-200 dark:border-teal-800/70';
  }
}

function walletIconBadge(type: WalletType): string {
  switch (type) {
    case 'wave':
      return 'bg-sky-500 text-white shadow-sm shadow-sky-500/30';
    case 'orange_money':
      return 'bg-orange-500 text-white shadow-sm shadow-orange-500/30';
    case 'mtn_momo':
      return 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/30';
    case 'moov_money':
      return 'bg-blue-600 text-white shadow-sm shadow-blue-600/30';
    case 'bank':
      return 'bg-indigo-600 text-white shadow-sm shadow-indigo-600/30';
    case 'cash':
      return 'bg-emerald-600 text-white shadow-sm shadow-emerald-600/30';
    default:
      return 'bg-teal-600 text-white shadow-sm shadow-teal-600/30';
  }
}

function walletAccent(type: WalletType): string {
  switch (type) {
    case 'wave':
      return 'text-sky-600 dark:text-sky-400';
    case 'orange_money':
      return 'text-orange-600 dark:text-orange-400';
    case 'mtn_momo':
      return 'text-amber-600 dark:text-amber-400';
    case 'moov_money':
      return 'text-blue-700 dark:text-blue-400';
    case 'bank':
      return 'text-indigo-600 dark:text-indigo-400';
    case 'cash':
      return 'text-emerald-700 dark:text-emerald-400';
    default:
      return 'text-teal-700 dark:text-teal-400';
  }
}

function WalletIcon({ type, className }: { type: WalletType; className?: string }) {
  if (type === 'cash') return <Banknote className={className} />;
  if (type === 'bank') return <Building2 className={className} />;
  if (type === 'wave' || type === 'orange_money' || type === 'mtn_momo' || type === 'moov_money') {
    return <Smartphone className={className} />;
  }
  return <Wallet className={className} />;
}

export function WalletsView({
  lang,
  settings,
  wallets,
  transfers,
  transactions,
  onCreateWallet,
  onUpdateWallet,
  onDeleteWallet,
  onCreateTransfer,
  onDeleteTransfer,
  onLogExpense,
  onNotify,
}: WalletsViewProps) {
  const wCopy = UI_COPY.wallets;
  const cm = UI_COPY.common;

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<WalletType>('wave');
  const [initialBalance, setInitialBalance] = useState('');
  const [savingWallet, setSavingWallet] = useState(false);

  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [trAmount, setTrAmount] = useState('');
  const [trFee, setTrFee] = useState('');
  const [trDate, setTrDate] = useState(getTodayISO());
  const [trNotes, setTrNotes] = useState('');
  const [trError, setTrError] = useState<string | null>(null);
  const [savingTransfer, setSavingTransfer] = useState(false);

  const walletStats = useMemo(() => {
    const map = new Map<string, { inflow: number; outflow: number; balance: number }>();
    wallets.forEach((w) => {
      map.set(w.id, { inflow: 0, outflow: 0, balance: w.initialBalance });
    });

    transactions.forEach((tx) => {
      if (!tx.walletId || !map.has(tx.walletId)) return;
      const entry = map.get(tx.walletId)!;
      if (tx.type === 'income') {
        entry.inflow += tx.amount;
        entry.balance += tx.amount;
      } else {
        entry.outflow += tx.amount;
        entry.balance -= tx.amount;
      }
    });

    transfers.forEach((tr) => {
      if (map.has(tr.fromWalletId)) {
        const src = map.get(tr.fromWalletId)!;
        src.outflow += tr.amount + tr.fee;
        src.balance -= tr.amount + tr.fee;
      }
      if (map.has(tr.toWalletId)) {
        const dst = map.get(tr.toWalletId)!;
        dst.inflow += tr.amount;
        dst.balance += tr.amount;
      }
    });

    return map;
  }, [wallets, transactions, transfers]);

  const totalLiquidity = useMemo(() => {
    let total = 0;
    walletStats.forEach((s) => {
      total += s.balance;
    });
    return total;
  }, [walletStats]);

  const walletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    wallets.forEach((w) => map.set(w.id, w.name));
    return map;
  }, [wallets]);

  const feeStats = useMemo(() => {
    const currentMonth = getCurrentMonthPrefix();
    const currentYear = currentMonth.slice(0, 4);
    let monthFees = 0;
    let yearFees = 0;
    let allTimeFees = 0;
    let feeCount = 0;
    const byWallet = new Map<string, { name: string; fees: number; amount: number; count: number }>();

    transfers.forEach((tr) => {
      if (tr.fee <= 0) return;
      feeCount += 1;
      allTimeFees += tr.fee;
      if (tr.date.startsWith(currentYear)) yearFees += tr.fee;
      if (tr.date.startsWith(currentMonth)) monthFees += tr.fee;
      const wName = walletNameMap.get(tr.fromWalletId) ?? '—';
      const prev = byWallet.get(tr.fromWalletId);
      if (prev) {
        prev.fees += tr.fee;
        prev.amount += tr.amount;
        prev.count += 1;
      } else {
        byWallet.set(tr.fromWalletId, { name: wName, fees: tr.fee, amount: tr.amount, count: 1 });
      }
    });

    const breakdown = Array.from(byWallet.values()).sort((a, b) => b.fees - a.fees);
    return { monthFees, yearFees, allTimeFees, feeCount, breakdown };
  }, [transfers, walletNameMap]);

  const openNewWallet = (preset?: { type: WalletType; name?: string }) => {
    setEditingId(null);
    setType(preset?.type ?? 'wave');
    setName(preset?.name ?? '');
    setInitialBalance('0');
    setShowForm(true);
  };

  const openEditWallet = (w: WalletAccount) => {
    setEditingId(w.id);
    setType(w.type);
    setName(w.name);
    setInitialBalance(String(w.initialBalance));
    setShowForm(true);
  };

  const handleSaveWallet = async (e: FormEvent) => {
    e.preventDefault();
    const bal = Number(initialBalance || 0);
    if (!name.trim() || !Number.isFinite(bal) || bal < 0 || bal > LIMITS.MAX_AMOUNT) return;
    setSavingWallet(true);
    try {
      const payload: WalletInput = { name: name.trim(), type, initialBalance: bal };
      if (editingId) await onUpdateWallet(editingId, payload);
      else await onCreateWallet(payload);
      setShowForm(false);
      setEditingId(null);
      setName('');
      setInitialBalance('');
    } finally {
      setSavingWallet(false);
    }
  };

  const handleTransferSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTrError(null);
    const resolvedFrom = fromId || wallets[0]?.id || '';
    const resolvedTo = toId || wallets.find((w) => w.id !== resolvedFrom)?.id || '';
    const amountNum = Number(trAmount);
    const feeNum = Number(trFee || 0);

    if (!resolvedFrom || !resolvedTo || resolvedFrom === resolvedTo) {
      setTrError(wCopy.sameWalletErr[lang]);
      return;
    }
    if (!Number.isFinite(amountNum) || amountNum <= 0 || amountNum > LIMITS.MAX_AMOUNT) return;
    if (!Number.isFinite(feeNum) || feeNum < 0 || feeNum > 10000000) return;

    setSavingTransfer(true);
    try {
      await onCreateTransfer({
        fromWalletId: resolvedFrom,
        toWalletId: resolvedTo,
        amount: amountNum,
        fee: feeNum,
        date: trDate,
        notes: trNotes.trim(),
      });
      setTrAmount('');
      setTrFee('');
      setTrNotes('');
    } finally {
      setSavingTransfer(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-gradient-to-br from-teal-700 via-emerald-700 to-indigo-800 text-white p-7 sm:p-8 shadow-xl shadow-teal-900/15 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div>
          <p className="text-sm font-medium text-teal-100 mb-1.5">
            {wCopy.totalLiquidity[lang]}
          </p>
          <p className="font-mono-nums text-4xl sm:text-5xl font-bold tracking-tight text-white">
            {formatMoney(totalLiquidity, settings.currency)}
          </p>
          <p className="text-sm text-teal-100/90 mt-2">
            {wallets.length} {wCopy.accountsCount[lang]}
          </p>
        </div>
        <button
          type="button"
          onClick={() => openNewWallet()}
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 text-sm font-bold rounded-xl bg-white text-teal-900 hover:bg-teal-50 shadow-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <Plus className="w-5 h-5" />
          {wCopy.addWallet[lang]}
        </button>
      </section>

      {showForm && (
        <form
          onSubmit={handleSaveWallet}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {editingId ? wCopy.editWallet[lang] : wCopy.addWallet[lang]}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {wCopy.type[lang]}
              </label>
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as WalletType;
                  setType(next);
                  if (!editingId && !name.trim()) {
                    setName(UI_COPY.walletTypes[next][lang]);
                  }
                }}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                {WALLET_TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {UI_COPY.walletTypes[t][lang]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {wCopy.name[lang]}
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                required
                placeholder="Wave Principal"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {wCopy.initialBalance[lang]} ({settings.currency})
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {cm.cancel[lang]}
            </button>
            <button
              type="submit"
              disabled={savingWallet}
              className="px-5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
            >
              {savingWallet ? cm.saving[lang] : cm.save[lang]}
            </button>
          </div>
        </form>
      )}

      {wallets.length === 0 ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 space-y-5">
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl">{wCopy.empty[lang]}</p>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
              {wCopy.quickAddPresets[lang]}
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_PRESETS.map((p) => (
                <button
                  key={p.type}
                  type="button"
                  onClick={() => openNewWallet({ type: p.type, name: p.label[lang] })}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-teal-600 cursor-pointer"
                >
                  <WalletIcon type={p.type} className={`w-4 h-4 ${walletAccent(p.type)}`} />
                  {p.label[lang]}
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {wallets.map((w) => {
            const st = walletStats.get(w.id) ?? {
              inflow: 0,
              outflow: 0,
              balance: w.initialBalance,
            };
            return (
              <div
                key={w.id}
                className={`rounded-2xl border p-6 shadow-sm flex flex-col justify-between gap-5 transition-transform hover:-translate-y-0.5 ${walletCardStyle(w.type)}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${walletIconBadge(w.type)}`}>
                      <WalletIcon type={w.type} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 dark:text-slate-50 truncate">
                        {w.name}
                      </h3>
                      <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                        {UI_COPY.walletTypes[w.type][lang]}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditWallet(w)}
                      aria-label={cm.edit[lang]}
                      className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteWallet(w.id)}
                      aria-label={cm.delete[lang]}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {wCopy.currentBalance[lang]}
                  </p>
                  <p
                    className={`font-mono-nums text-3xl font-bold tracking-tight ${
                      st.balance < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-50'
                    }`}
                  >
                    {formatMoney(st.balance, settings.currency)}
                  </p>
                </div>
                <div className="pt-3.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between text-xs font-mono-nums font-semibold">
                  <span className="text-emerald-700 dark:text-emerald-400">
                    {wCopy.inflow[lang]}: +{formatMoney(st.inflow, settings.currency)}
                  </span>
                  <span className="text-rose-700 dark:text-rose-400">
                    {wCopy.outflow[lang]}: -{formatMoney(st.outflow, settings.currency)}
                  </span>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Hidden Transfer Fees Tracker */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <Coins className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                {UI_COPY.transferFees.title[lang]}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {UI_COPY.transferFees.subtitle[lang]}
              </p>
            </div>
          </div>
          <span className="text-xs font-mono-nums font-semibold text-slate-500 dark:text-slate-400">
            {feeStats.feeCount} {UI_COPY.transferFees.paidTransfers[lang]}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 p-4">
            <p className="text-xs text-amber-800 dark:text-amber-300">
              {UI_COPY.transferFees.monthFees[lang]}
            </p>
            <p className="font-mono-nums text-2xl font-bold text-amber-950 dark:text-amber-100 mt-1">
              {formatMoney(feeStats.monthFees, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-rose-50/60 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 p-4">
            <p className="text-xs text-rose-800 dark:text-rose-300">
              {UI_COPY.transferFees.yearFees[lang]}
            </p>
            <p className="font-mono-nums text-2xl font-bold text-rose-950 dark:text-rose-100 mt-1">
              {formatMoney(feeStats.yearFees, settings.currency)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {UI_COPY.transferFees.allTimeFees[lang]}
            </p>
            <p className="font-mono-nums text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1">
              {formatMoney(feeStats.allTimeFees, settings.currency)}
            </p>
          </div>
        </div>

        {feeStats.breakdown.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {UI_COPY.transferFees.empty[lang]}
          </p>
        ) : (
          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {UI_COPY.transferFees.byWallet[lang]}
            </p>
            {feeStats.breakdown.map((b) => {
              const share = feeStats.allTimeFees > 0 ? (b.fees / feeStats.allTimeFees) * 100 : 0;
              const ratePct = b.amount > 0 ? (b.fees / b.amount) * 100 : 0;
              return (
                <div key={b.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {b.name}{' '}
                      <span className="text-slate-400 font-mono-nums">
                        ({b.count} · {ratePct.toFixed(1)}%)
                      </span>
                    </span>
                    <span className="font-mono-nums font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                      {formatMoney(b.fees, settings.currency)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-500 to-rose-500"
                      style={{ width: `${Math.min(100, share)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center gap-2 mb-4">
            <ArrowLeftRight className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {wCopy.transferTitle[lang]}
            </h3>
          </div>
          {wallets.length < 2 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {wCopy.needTwoWallets[lang]}
            </p>
          ) : (
            <form onSubmit={handleTransferSubmit} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {wCopy.fromWallet[lang]}
                  </label>
                  <select
                    value={fromId || wallets[0]?.id || ''}
                    onChange={(e) => setFromId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {wCopy.toWallet[lang]}
                  </label>
                  <select
                    value={
                      toId ||
                      wallets.find((w) => w.id !== (fromId || wallets[0]?.id))?.id ||
                      ''
                    }
                    onChange={(e) => setToId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.finance.amountLabel[lang]} ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    required
                    value={trAmount}
                    onChange={(e) => setTrAmount(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {wCopy.fee[lang]}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={trFee}
                    onChange={(e) => setTrFee(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-2 text-xs font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.modals.date[lang]}
                  </label>
                  <input
                    type="date"
                    value={trDate}
                    onChange={(e) => setTrDate(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.modals.notes[lang]}
                  </label>
                  <input
                    type="text"
                    value={trNotes}
                    onChange={(e) => setTrNotes(e.target.value)}
                    maxLength={200}
                    className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>
              {trError && <p className="text-xs text-red-600 dark:text-red-400">{trError}</p>}
              <button
                type="submit"
                disabled={savingTransfer}
                className="w-full py-2.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {savingTransfer ? cm.saving[lang] : wCopy.transferBtn[lang]}
              </button>
            </form>
          )}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {wCopy.recentTransfers[lang]}
            </h3>
          </div>
          {transfers.length === 0 ? (
            <p className="p-8 text-xs text-slate-500 dark:text-slate-400 text-center">
              {wCopy.noTransfers[lang]}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {transfers.slice(0, 15).map((tr) => (
                <li
                  key={tr.id}
                  className="px-6 py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {walletNameMap.get(tr.fromWalletId) ?? '—'} →{' '}
                      {walletNameMap.get(tr.toWalletId) ?? '—'}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatArabicDate(tr.date, lang)}
                      {tr.fee > 0
                        ? ` · ${wCopy.fee[lang]}: ${formatMoney(tr.fee, settings.currency)}`
                        : ''}
                      {tr.notes ? ` · ${tr.notes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono-nums text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(tr.amount, settings.currency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteTransfer(tr.id)}
                      aria-label={cm.delete[lang]}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <RemittanceTrackerCard
        lang={lang}
        uid={settings.ownerId}
        currency={settings.currency}
        onLogExpense={onLogExpense}
        onNotify={(msg) => onNotify?.(msg)}
      />
    </div>
  );
}

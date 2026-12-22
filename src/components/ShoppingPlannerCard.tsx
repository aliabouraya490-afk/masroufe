import { useMemo, useState, type FormEvent } from 'react';
import { Check, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  LIMITS,
  type BudgetSpace,
  type CurrencyCode,
  type WalletAccount,
} from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import { formatMoney, getOffsetDateISO } from '../lib/formatters';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface PlannedPurchase {
  id: string;
  title: string;
  cost: number;
  category: string;
  space: BudgetSpace;
  walletId?: string;
}

function storageKey(uid: string) {
  return `mizan_shopping_list_${uid}`;
}

function loadList(uid: string): PlannedPurchase[] {
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (i): i is PlannedPurchase =>
        typeof i === 'object' &&
        i !== null &&
        typeof (i as PlannedPurchase).id === 'string' &&
        typeof (i as PlannedPurchase).title === 'string' &&
        Number((i as PlannedPurchase).cost) > 0
    );
  } catch {
    return [];
  }
}

function saveList(uid: string, items: PlannedPurchase[]) {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(items.slice(0, 50)));
  } catch {
    // ignore storage errors
  }
}

function inferBucket(category: string): 'needs' | 'wants' | 'savings' {
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

interface ShoppingPlannerCardProps {
  lang: Lang;
  uid: string;
  currency: CurrencyCode;
  wallets: WalletAccount[];
  remainingCash: number;
  daysLeft: number;
  onBuyAsExpense: (input: TransactionInput) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function ShoppingPlannerCard({
  lang,
  uid,
  currency,
  wallets,
  remainingCash,
  daysLeft,
  onBuyAsExpense,
  onNotify,
}: ShoppingPlannerCardProps) {
  const sp = UI_COPY.shoppingPlanner;
  const cm = UI_COPY.common;

  const [items, setItems] = useState<PlannedPurchase[]>(() => loadList(uid));
  const [title, setTitle] = useState('');
  const [cost, setCost] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [walletId, setWalletId] = useState('');
  const [buyingId, setBuyingId] = useState<string | null>(null);

  const persist = (next: PlannedPurchase[]) => {
    setItems(next);
    saveList(uid, next);
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(cost);
    if (!title.trim() || !Number.isFinite(num) || num <= 0 || num > LIMITS.MAX_AMOUNT) return;
    const item: PlannedPurchase = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: title.trim(),
      cost: num,
      category,
      space: 'personal',
      walletId: walletId || undefined,
    };
    persist([item, ...items]);
    setTitle('');
    setCost('');
  };

  const handleBuy = async (item: PlannedPurchase) => {
    setBuyingId(item.id);
    try {
      await onBuyAsExpense({
        type: 'expense',
        title: item.title,
        amount: item.cost,
        category: item.category,
        bucket: inferBucket(item.category),
        date: getOffsetDateISO(0),
        isRecurring: false,
        notes: '',
        walletId: item.walletId || undefined,
        space: item.space,
      });
      persist(items.filter((x) => x.id !== item.id));
      onNotify(sp.boughtToast[lang]);
    } finally {
      setBuyingId(null);
    }
  };

  const summary = useMemo(() => {
    const plannedTotal = items.reduce((s, i) => s + i.cost, 0);
    const remainingAfter = remainingCash - plannedTotal;
    const safeDailyAfter = remainingAfter > 0 ? remainingAfter / Math.max(1, daysLeft) : 0;
    const safeDailyBefore = remainingCash > 0 ? remainingCash / Math.max(1, daysLeft) : 0;
    const tight = remainingAfter < 0 || (safeDailyBefore > 0 && safeDailyAfter < safeDailyBefore * 0.7);
    return { plannedTotal, remainingAfter, safeDailyAfter, tight };
  }, [items, remainingCash, daysLeft]);

  return (
    <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <ShoppingCart className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {sp.title[lang]}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              {sp.subtitle[lang]}
            </p>
          </div>
        </div>
        {items.length > 0 && (
          <span
            className={`text-[11px] font-bold ${
              summary.tight
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {summary.tight ? sp.tightImpact[lang] : sp.safeImpact[lang]}
          </span>
        )}
      </div>

      <form onSubmit={handleAdd} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={sp.itemPlaceholder[lang]}
          maxLength={80}
          required
          className="sm:col-span-4 px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
        />
        <input
          type="number"
          min="1"
          step="1"
          value={cost}
          onChange={(e) => setCost(e.target.value)}
          placeholder={`${sp.costPlaceholder[lang]} (${currency})`}
          required
          className="sm:col-span-2 px-3 py-2 text-xs font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="sm:col-span-2 px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
        >
          {EXPENSE_CATEGORIES.filter((c) => c !== 'الادخار والاستثمار').map((c) => (
            <option key={c} value={c}>
              {translateCategory(c, lang)}
            </option>
          ))}
        </select>
        {wallets.length > 0 && (
          <select
            value={walletId}
            onChange={(e) => setWalletId(e.target.value)}
            className="sm:col-span-2 px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="">{UI_COPY.wallets.unassigned[lang]}</option>
            {wallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        )}
        <button
          type="submit"
          className={`${
            wallets.length > 0 ? 'sm:col-span-2' : 'sm:col-span-4'
          } inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer whitespace-nowrap`}
        >
          <Plus className="w-3.5 h-3.5" />
          {sp.addBtn[lang]}
        </button>
      </form>

      {items.length > 0 && (
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2.5">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{sp.plannedTotal[lang]}</p>
            <p className="font-mono-nums text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100">
              {formatMoney(summary.plannedTotal, currency)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2.5">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{sp.remainingAfter[lang]}</p>
            <p
              className={`font-mono-nums text-xs sm:text-sm font-bold ${
                summary.remainingAfter < 0
                  ? 'text-rose-600 dark:text-rose-400'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatMoney(summary.remainingAfter, currency)}
            </p>
          </div>
          <div className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-2.5">
            <p className="text-[10px] text-slate-500 dark:text-slate-400">{sp.dailyAfter[lang]}</p>
            <p className="font-mono-nums text-xs sm:text-sm font-bold text-teal-700 dark:text-teal-300">
              {formatMoney(summary.safeDailyAfter, currency)}
            </p>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{sp.empty[lang]}</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {items.map((item) => (
            <li
              key={item.id}
              className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0 flex-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {item.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {translateCategory(item.category, lang)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                  {formatMoney(item.cost, currency)}
                </span>
                <button
                  type="button"
                  disabled={buyingId === item.id}
                  onClick={() => void handleBuy(item)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                >
                  <Check className="w-3 h-3" />
                  {sp.buyBtn[lang]}
                </button>
                <button
                  type="button"
                  aria-label={cm.delete[lang]}
                  onClick={() => persist(items.filter((x) => x.id !== item.id))}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

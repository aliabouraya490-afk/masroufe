import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CreditCard,
  Handshake,
  Landmark,
  Search,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppView,
  AssetItem,
  CurrencyCode,
  DebtRecord,
  SavingsGoal,
  TransactionItem,
  WalletAccount,
} from '../types';
import { formatArabicDate, formatMoney } from '../lib/formatters';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

type SearchScope = 'all' | 'tx' | 'debts' | 'wallets' | 'assets' | 'goals';

interface GlobalSearchModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  transactions: TransactionItem[];
  debts: DebtRecord[];
  wallets: WalletAccount[];
  assets: AssetItem[];
  goals: SavingsGoal[];
  onNavigate: (view: AppView) => void;
  onEditTransaction: (tx: TransactionItem) => void;
}

interface SearchHit {
  id: string;
  kind: Exclude<SearchScope, 'all'>;
  title: string;
  subtitle: string;
  amount: number;
  positive?: boolean;
  onSelect: () => void;
}

export function GlobalSearchModal({
  lang,
  open,
  onClose,
  currency,
  transactions,
  debts,
  wallets,
  assets,
  goals,
  onNavigate,
  onEditTransaction,
}: GlobalSearchModalProps) {
  const gs = UI_COPY.globalSearch;
  const cm = UI_COPY.common;

  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setScope('all');
    window.setTimeout(() => inputRef.current?.focus(), 30);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const results = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    if (scope === 'all' || scope === 'tx') {
      transactions.forEach((tx) => {
        const catTr = translateCategory(tx.category, lang);
        const hay = `${tx.title} ${tx.category} ${catTr} ${tx.notes || ''} ${tx.date}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        hits.push({
          id: `tx-${tx.id}`,
          kind: 'tx',
          title: tx.title,
          subtitle: `${catTr} · ${formatArabicDate(tx.date, lang)}`,
          amount: tx.amount,
          positive: tx.type === 'income',
          onSelect: () => {
            onClose();
            onNavigate('finance');
            onEditTransaction(tx);
          },
        });
      });
    }

    if (scope === 'all' || scope === 'debts') {
      debts.forEach((d) => {
        const hay = `${d.personName} ${d.title} ${d.notes || ''} ${d.dueDate}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        hits.push({
          id: `debt-${d.id}`,
          kind: 'debts',
          title: `${d.personName} — ${d.title}`,
          subtitle: formatArabicDate(d.dueDate, lang),
          amount: Math.max(0, d.totalAmount - d.paidAmount),
          positive: d.kind === 'owed_to_me',
          onSelect: () => {
            onClose();
            onNavigate('debts');
          },
        });
      });
    }

    if (scope === 'all' || scope === 'wallets') {
      wallets.forEach((w) => {
        const hay = `${w.name} ${w.type}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        hits.push({
          id: `w-${w.id}`,
          kind: 'wallets',
          title: w.name,
          subtitle: UI_COPY.walletTypes[w.type][lang],
          amount: w.initialBalance,
          onSelect: () => {
            onClose();
            onNavigate('wallets');
          },
        });
      });
    }

    if (scope === 'all' || scope === 'assets') {
      assets.forEach((a) => {
        const hay = `${a.name} ${a.category} ${a.notes || ''}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        hits.push({
          id: `a-${a.id}`,
          kind: 'assets',
          title: a.name,
          subtitle: formatArabicDate(a.acquiredDate, lang),
          amount: a.currentValue,
          positive: true,
          onSelect: () => {
            onClose();
            onNavigate('networth');
          },
        });
      });
    }

    if (scope === 'all' || scope === 'goals') {
      goals.forEach((g) => {
        const hay = `${g.title} ${g.category} ${g.deadline}`.toLowerCase();
        if (q && !hay.includes(q)) return;
        hits.push({
          id: `g-${g.id}`,
          kind: 'goals',
          title: g.title,
          subtitle: `${formatMoney(g.currentAmount, currency)} / ${formatMoney(g.targetAmount, currency)}`,
          amount: g.targetAmount,
          onSelect: () => {
            onClose();
            onNavigate('goals');
          },
        });
      });
    }

    return hits.slice(0, 40);
  }, [query, scope, transactions, debts, wallets, assets, goals, lang, currency, onClose, onNavigate, onEditTransaction]);

  if (!open) return null;

  const iconFor = (kind: SearchHit['kind']) => {
    if (kind === 'tx') return <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />;
    if (kind === 'debts') return <Handshake className="w-4 h-4 text-amber-600 dark:text-amber-400" />;
    if (kind === 'wallets') return <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400" />;
    if (kind === 'assets') return <Landmark className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    return <Target className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />;
  };

  const scopes: { id: SearchScope; label: string }[] = [
    { id: 'all', label: gs.filterAll[lang] },
    { id: 'tx', label: gs.filterTx[lang] },
    { id: 'debts', label: gs.filterDebts[lang] },
    { id: 'wallets', label: gs.filterWallets[lang] },
    { id: 'assets', label: gs.filterAssets[lang] },
    { id: 'goals', label: gs.filterGoals[lang] },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[8vh] p-4 bg-slate-950/55 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={gs.button[lang]}
        className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={gs.placeholder[lang]}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label={cm.close[lang]}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50">
          <div className="flex flex-wrap items-center gap-1.5">
            {scopes.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScope(s.id)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                  scope === s.id
                    ? 'bg-teal-700 text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:border-teal-400'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
            {results.length} {gs.resultsCount[lang]}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
          {results.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {gs.noResults[lang]}
            </p>
          ) : (
            results.map((hit) => (
              <button
                key={hit.id}
                type="button"
                onClick={hit.onSelect}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-start hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                    {iconFor(hit.kind)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {hit.title}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {hit.subtitle}
                    </p>
                  </div>
                </div>
                <span
                  className={`font-mono-nums text-xs font-bold shrink-0 ${
                    hit.positive === true
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : hit.positive === false
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {hit.positive === true ? '+' : hit.positive === false ? '-' : ''}
                  {formatMoney(hit.amount, currency)}
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 text-[11px] text-slate-500 dark:text-slate-400">
          {gs.hint[lang]}
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState, type FormEvent } from 'react';
import { Briefcase, Plus, Sparkles, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LIMITS,
  type CurrencyCode,
  type ExpenseBucket,
  type WalletAccount,
} from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import { formatMoney, getTodayISO } from '../lib/formatters';
import { matchSmartRule, type SmartRule } from '../lib/smartRules';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';

interface FloatingQuickAddProps {
  lang: Lang;
  currency: CurrencyCode;
  wallets: WalletAccount[];
  smartRules: SmartRule[];
  onQuickAdd: (input: TransactionInput) => Promise<void>;
  onOpenFullModal: () => void;
}

function inferBucket(category: string): ExpenseBucket {
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

function getPresetAmounts(currency: CurrencyCode): number[] {
  if (currency === 'XOF') return [500, 1000, 2000, 5000];
  if (currency === 'EGP' || currency === 'MAD') return [50, 100, 250, 500];
  if (currency === 'SAR' || currency === 'AED' || currency === 'QAR') return [10, 25, 50, 100];
  if (currency === 'KWD' || currency === 'JOD') return [1, 5, 10, 20];
  return [5, 10, 25, 50];
}

export function FloatingQuickAdd({
  lang,
  currency,
  wallets,
  smartRules,
  onQuickAdd,
  onOpenFullModal,
}: FloatingQuickAddProps) {
  const copy = UI_COPY.quickFab;
  const presets = useMemo(() => getPresetAmounts(currency), [currency]);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<'expense' | 'sideWork'>('expense');
  const [amount, setAmount] = useState<string>(String(presets[1] ?? 1000));
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [walletId, setWalletId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [matchedKw, setMatchedKw] = useState<string | null>(null);

  const handleModeChange = (next: 'expense' | 'sideWork') => {
    setMode(next);
    setMatchedKw(null);
    if (next === 'sideWork') {
      setCategory(INCOME_CATEGORIES[1]);
      setAmount(String((presets[3] ?? 5000) * 2));
    } else {
      setCategory(EXPENSE_CATEGORIES[1]);
      setAmount(String(presets[1] ?? 1000));
    }
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    const rule = matchSmartRule(val, mode === 'sideWork' ? 'income' : 'expense', smartRules);
    if (rule) {
      setCategory(rule.category);
      if (rule.walletId && wallets.some((w) => w.id === rule.walletId)) {
        setWalletId(rule.walletId);
      }
      setMatchedKw(rule.keyword);
    } else {
      setMatchedKw(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0 || num > LIMITS.MAX_AMOUNT) return;
    const isSideWork = mode === 'sideWork';
    const finalTitle =
      title.trim() ||
      (isSideWork ? UI_COPY.sideWork.badge[lang] : translateCategory(category, lang));

    setSaving(true);
    try {
      await onQuickAdd({
        type: isSideWork ? 'income' : 'expense',
        title: finalTitle.slice(0, LIMITS.TX_TITLE_MAX),
        amount: num,
        category,
        bucket: isSideWork ? 'income' : inferBucket(category),
        date: getTodayISO(),
        isRecurring: false,
        notes: '',
        walletId: walletId || undefined,
        space: isSideWork ? 'work' : 'personal',
      });
      setTitle('');
      setMatchedKw(null);
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed bottom-6 start-6 z-40 print:hidden">
      {open && (
        <div
          className="mb-3 w-[min(92vw,340px)] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl shadow-2xl p-4 space-y-3"
          role="dialog"
          aria-label={copy.title[lang]}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-50">
              {copy.title[lang]}
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={UI_COPY.common.close[lang]}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200/70 dark:border-slate-800">
            <button
              type="button"
              onClick={() => handleModeChange('expense')}
              className={`py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                mode === 'expense'
                  ? 'bg-slate-900 text-white dark:bg-teal-700 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {copy.expenseTab[lang]}
            </button>
            <button
              type="button"
              onClick={() => handleModeChange('sideWork')}
              className={`inline-flex items-center justify-center gap-1 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                mode === 'sideWork'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              {copy.sideWorkTab[lang]}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                {copy.presetsLabel[lang]}
              </p>
              <div className="grid grid-cols-4 gap-1.5">
                {presets.map((val) => {
                  const active = Number(amount) === val;
                  return (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(String(val))}
                      className={`py-2 px-1 rounded-xl border text-[11px] font-mono-nums font-bold transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? mode === 'sideWork'
                            ? 'border-emerald-500 bg-emerald-600 text-white shadow-xs'
                            : 'border-teal-600 bg-teal-700 text-white shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-teal-500'
                      }`}
                    >
                      {val.toLocaleString('en-US')}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-5 gap-2">
              <div className="col-span-2">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={copy.customAmount[lang]}
                  required
                  className="w-full px-3 py-2 text-xs font-mono-nums font-bold rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                />
              </div>
              <div className="col-span-3">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
                >
                  {(mode === 'sideWork' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                    <option key={cat} value={cat}>
                      {translateCategory(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <input
                type="text"
                value={title}
                onChange={(e) => handleTitleChange(e.target.value)}
                maxLength={LIMITS.TX_TITLE_MAX}
                placeholder={copy.titlePlaceholder[lang]}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
              />
              {matchedKw && (
                <p className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                  <Sparkles className="w-3 h-3" />
                  {copy.autoMatched[lang]}: «{matchedKw}»
                </p>
              )}
            </div>

            {wallets.length > 0 && (
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 focus:outline-none focus:border-teal-600"
              >
                <option value="">{UI_COPY.wallets.unassigned[lang]}</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving || !Number(amount)}
                className={`flex-1 py-2.5 px-3 text-xs font-bold rounded-xl text-white shadow-sm disabled:opacity-60 transition-colors cursor-pointer ${
                  mode === 'sideWork'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
                    : 'bg-teal-700 hover:bg-teal-800'
                }`}
              >
                {saving
                  ? UI_COPY.common.saving[lang]
                  : `${copy.saveNow[lang]} (${formatMoney(Number(amount) || 0, currency)})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenFullModal();
                }}
                className="py-2.5 px-3 text-[11px] font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
              >
                {copy.fullForm[lang]}
              </button>
            </div>
          </form>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={copy.ariaLabel[lang]}
        title={copy.title[lang]}
        className={`w-14 h-14 rounded-full flex items-center justify-center shadow-xl shadow-teal-900/30 text-white transition-transform duration-200 hover:scale-105 active:scale-95 cursor-pointer ${
          open
            ? 'bg-slate-800 dark:bg-slate-700 rotate-45'
            : 'bg-gradient-to-br from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700'
        }`}
      >
        <Plus className="w-7 h-7" />
      </button>
    </div>
  );
}

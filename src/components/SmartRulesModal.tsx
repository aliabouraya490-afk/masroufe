import { useState, type FormEvent } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type BudgetSpace,
  type ExpenseBucket,
  type TransactionType,
  type WalletAccount,
} from '../types';
import {
  STARTER_SMART_RULES,
  type SmartRule,
} from '../lib/smartRules';
import { translateCategory, UI_COPY, type Lang } from '../i18n/translations';
import { ModalShell } from './Modals';

interface SmartRulesModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  rules: SmartRule[];
  wallets: WalletAccount[];
  onSaveRules: (next: SmartRule[]) => void;
  onNotify: (msg: string) => void;
}

function inferBucket(category: string): ExpenseBucket {
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

export function SmartRulesModal({
  lang,
  open,
  onClose,
  rules,
  wallets,
  onSaveRules,
  onNotify,
}: SmartRulesModalProps) {
  const sr = UI_COPY.smartRules;
  const sp = UI_COPY.spaces;
  const cm = UI_COPY.common;

  const [keyword, setKeyword] = useState('');
  const [type, setType] = useState<TransactionType>('expense');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[2]);
  const [space, setSpace] = useState<BudgetSpace>('personal');
  const [walletId, setWalletId] = useState('');

  const handleTypeChange = (next: TransactionType) => {
    setType(next);
    setCategory(next === 'income' ? INCOME_CATEGORIES[1] : EXPENSE_CATEGORIES[1]);
  };

  const handleAddRule = (e: FormEvent) => {
    e.preventDefault();
    const cleanKw = keyword.trim();
    if (!cleanKw) return;
    const rule: SmartRule = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      keyword: cleanKw,
      type,
      category,
      bucket: type === 'income' ? 'income' : inferBucket(category),
      space,
      walletId: walletId || undefined,
    };
    onSaveRules([rule, ...rules]);
    setKeyword('');
    onNotify(sr.savedToast[lang]);
  };

  const handleDeleteRule = (id: string) => {
    onSaveRules(rules.filter((r) => r.id !== id));
  };

  const handleLoadStarters = () => {
    const existing = new Set(rules.map((r) => `${r.type}|${r.keyword.toLowerCase()}`));
    const additions: SmartRule[] = STARTER_SMART_RULES.filter(
      (s) => !existing.has(`${s.type}|${s.keyword.toLowerCase()}`)
    ).map((s, idx) => ({
      ...s,
      id: `starter-${Date.now()}-${idx}`,
    }));
    if (additions.length === 0) return;
    onSaveRules([...rules, ...additions]);
    onNotify(sr.startersLoaded[lang]);
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={sr.title[lang]}
      closeLabel={cm.close[lang]}
    >
      <div className="space-y-5">
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          {sr.subtitle[lang]}
        </p>

        <form
          onSubmit={handleAddRule}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {sr.keywordLabel[lang]}
              </label>
              <input
                type="text"
                required
                maxLength={40}
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder={sr.keywordPlaceholder[lang]}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {sr.typeLabel[lang]}
              </label>
              <select
                value={type}
                onChange={(e) => handleTypeChange(e.target.value as TransactionType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              >
                <option value="expense">{UI_COPY.modals.expense[lang]}</option>
                <option value="income">{UI_COPY.modals.income[lang]}</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {UI_COPY.finance.categoryLabel[lang]}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              >
                {(type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {sp.label[lang]}
              </label>
              <select
                value={space}
                onChange={(e) => setSpace(e.target.value as BudgetSpace)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              >
                <option value="personal">{sp.personal[lang]}</option>
                <option value="family">{sp.family[lang]}</option>
                <option value="work">{sp.work[lang]}</option>
              </select>
            </div>
          </div>

          {wallets.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {UI_COPY.wallets.walletLabel[lang]}
              </label>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-500"
              >
                <option value="">{UI_COPY.wallets.unassigned[lang]}</option>
                {wallets.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleLoadStarters}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              {sr.loadStarters[lang]}
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-600 hover:bg-teal-700 text-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {sr.addBtn[lang]}
            </button>
          </div>
        </form>

        <div className="space-y-2 max-h-60 overflow-y-auto">
          {rules.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
              {sr.empty[lang]}
            </p>
          ) : (
            rules.map((rule) => {
              const walletName = rule.walletId
                ? wallets.find((w) => w.id === rule.walletId)?.name
                : undefined;
              return (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 dark:text-slate-100">
                        «{rule.keyword}»
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          rule.type === 'income'
                            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {rule.type === 'income'
                          ? UI_COPY.modals.income[lang]
                          : UI_COPY.modals.expense[lang]}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {translateCategory(rule.category, lang)} · {sp[rule.space][lang]}
                      {walletName ? ` · ${walletName}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteRule(rule.id)}
                    aria-label={cm.delete[lang]}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </ModalShell>
  );
}

import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import {
  CURRENCIES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LIMITS,
  type BudgetBucket,
  type BudgetSpace,
  type CurrencyCode,
  type ExpenseBucket,
  type GoalCategory,
  type SavingsGoal,
  type TaskQuadrant,
  type TaskStatus,
  type TransactionItem,
  type TransactionType,
  type UserSettings,
  type WalletAccount,
  type WorkTask,
} from '../types';
import { formatMoney, getOffsetDateISO, getTodayISO } from '../lib/formatters';
import {
  convertToTargetCurrency,
  FOREIGN_CURRENCY_META,
  loadRatesToXof,
  type ForeignCurrencyCode,
} from '../lib/currencyRates';
import type { GoalInput, TaskInput, TransactionInput } from '../lib/firestoreService';
import { matchSmartRule, type SmartRule } from '../lib/smartRules';
import {
  BUCKET_TR,
  GOAL_CAT_TR,
  QUADRANT_TR,
  STATUS_TR,
  translateCategory,
  UI_COPY,
  type Lang,
} from '../i18n/translations';

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel?: string;
  children: ReactNode;
}

export function ModalShell({ open, onClose, title, closeLabel = 'Close', children }: ModalShellProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6"
      >
        <div className="flex items-center justify-between gap-4 pb-4 mb-5 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={closeLabel}
            className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

const inputCls =
  'w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 dark:focus:border-teal-500';
const labelCls = 'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5';

interface TransactionModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  editing: TransactionItem | null;
  wallets?: WalletAccount[];
  currency?: CurrencyCode;
  defaultSpace?: BudgetSpace;
  smartRules?: SmartRule[];
  onSave: (input: TransactionInput, editingId?: string) => Promise<void>;
}

export function TransactionModal({
  lang,
  open,
  onClose,
  editing,
  wallets = [],
  currency = 'XOF',
  defaultSpace = 'personal',
  smartRules = [],
  onSave,
}: TransactionModalProps) {
  const m = UI_COPY.modals;
  const cm = UI_COPY.common;
  const sp = UI_COPY.spaces;
  const cv = UI_COPY.converter;

  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[0]);
  const [bucket, setBucket] = useState<BudgetBucket>('needs');
  const [date, setDate] = useState(getTodayISO());
  const [isRecurring, setIsRecurring] = useState(false);
  const [walletId, setWalletId] = useState('');
  const [space, setSpace] = useState<BudgetSpace>(defaultSpace);
  const [notes, setNotes] = useState('');
  const [showFx, setShowFx] = useState(false);
  const [fxCurrency, setFxCurrency] = useState<ForeignCurrencyCode>('EUR');
  const [fxAmount, setFxAmount] = useState('');
  const [matchedRuleKeyword, setMatchedRuleKeyword] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setType(editing.type);
      setTitle(editing.title);
      setAmount(String(editing.amount));
      setCategory(editing.category);
      setBucket(editing.bucket);
      setDate(editing.date);
      setIsRecurring(editing.isRecurring);
      setWalletId(editing.walletId || '');
      setSpace(editing.space === 'family' || editing.space === 'work' ? editing.space : 'personal');
      setNotes(editing.notes || '');
    } else {
      setType('expense');
      setTitle('');
      setAmount('');
      setCategory(EXPENSE_CATEGORIES[0]);
      setBucket('needs');
      setDate(getTodayISO());
      setIsRecurring(false);
      setWalletId('');
      setSpace(defaultSpace);
      setNotes('');
    }
    setShowFx(false);
    setFxAmount('');
    setMatchedRuleKeyword(null);
    setError(null);
  }, [open, editing, defaultSpace]);

  const handleApplyFx = () => {
    const raw = Number(fxAmount);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const rates = loadRatesToXof();
    const converted = convertToTargetCurrency(raw, fxCurrency, currency, rates);
    setAmount(String(converted));
    const tag = `≈ ${raw} ${fxCurrency}`;
    setNotes((prev) => (prev.includes(tag) ? prev : prev ? `${prev} · ${tag}` : tag));
    setShowFx(false);
  };

  const handleTypeChange = (next: TransactionType) => {
    setType(next);
    setMatchedRuleKeyword(null);
    if (next === 'income') {
      setCategory(INCOME_CATEGORIES[0]);
      setBucket('income');
    } else {
      setCategory(EXPENSE_CATEGORIES[0]);
      setBucket('needs');
    }
  };

  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (editing || smartRules.length === 0) {
      setMatchedRuleKeyword(null);
      return;
    }
    const matched = matchSmartRule(val, type, smartRules);
    if (matched) {
      setCategory(matched.category);
      setBucket(matched.type === 'income' ? 'income' : matched.bucket === 'income' ? 'needs' : matched.bucket);
      setSpace(matched.space);
      if (matched.walletId && wallets.some((w) => w.id === matched.walletId)) {
        setWalletId(matched.walletId);
      }
      setMatchedRuleKeyword(matched.keyword);
    } else {
      setMatchedRuleKeyword(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const numAmount = Number(amount);
    if (!title.trim() || !Number.isFinite(numAmount) || numAmount <= 0 || numAmount > LIMITS.MAX_AMOUNT) {
      setError('Please enter a valid title and positive amount.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSave(
        {
          type,
          title: title.trim(),
          amount: numAmount,
          category,
          bucket: type === 'income' ? 'income' : bucket === 'income' ? 'needs' : bucket,
          date,
          isRecurring,
          notes: notes.trim(),
          walletId: walletId || undefined,
          space,
        },
        editing?.id
      );
      onClose();
    } catch {
      setError('Could not save transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      closeLabel={cm.close[lang]}
      title={editing ? m.txEditTitle[lang] : m.txNewTitle[lang]}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => handleTypeChange('expense')}
            className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              type === 'expense'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {m.expense[lang]}
          </button>
          <button
            type="button"
            onClick={() => handleTypeChange('income')}
            className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              type === 'income'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {m.income[lang]}
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {m.desc[lang]}
            </label>
            {matchedRuleKeyword && (
              <span className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                {UI_COPY.smartRules.matchedBadge[lang]}: «{matchedRuleKeyword}»
              </span>
            )}
          </div>
          <input
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            maxLength={LIMITS.TX_TITLE_MAX}
            className={inputCls}
            required
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {m.amount[lang]} ({currency})
              </label>
              <button
                type="button"
                onClick={() => setShowFx((prev) => !prev)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3" />
                {cv.toggle[lang]}
              </button>
            </div>
            <input
              type="number"
              step="0.01"
              min="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className={`${inputCls} font-mono-nums`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>{m.date[lang]}</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputCls} font-mono-nums`}
              required
            />
          </div>
        </div>

        {showFx && (
          <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/70 dark:bg-indigo-950/35 p-3.5 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 items-end">
              <div>
                <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                  {cv.fromCurrency[lang]}
                </label>
                <select
                  value={fxCurrency}
                  onChange={(e) => setFxCurrency(e.target.value as ForeignCurrencyCode)}
                  className="w-full px-2 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                >
                  {(Object.keys(FOREIGN_CURRENCY_META) as ForeignCurrencyCode[])
                    .filter((c) => c !== currency)
                    .map((c) => (
                      <option key={c} value={c}>
                        {c} ({FOREIGN_CURRENCY_META[c].symbol})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 dark:text-slate-300 mb-1">
                  {cv.originalAmount[lang]}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={fxAmount}
                  onChange={(e) => setFxAmount(e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-2 text-xs font-mono-nums rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyFx}
                className="px-3 py-2 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white cursor-pointer"
              >
                {cv.applyBtn[lang]}
              </button>
            </div>
            {Number(fxAmount) > 0 && (
              <p className="text-xs font-semibold text-indigo-800 dark:text-indigo-200 font-mono-nums">
                {cv.resultLabel[lang]}:{' '}
                {formatMoney(
                  convertToTargetCurrency(Number(fxAmount), fxCurrency, currency, loadRatesToXof()),
                  currency
                )}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>{m.category[lang]}</label>
            <select
              value={category}
              onChange={(e) => {
                const val = e.target.value;
                setCategory(val);
                if (val === 'الادخار والاستثمار') setBucket('savings');
                else if (val === 'المطاعم والترفيه' || val === 'التسوق والاشتراكات') setBucket('wants');
              }}
              className={inputCls}
            >
              {categories.map((c) => (
                <option key={c} value={c}>
                  {translateCategory(c, lang)}
                </option>
              ))}
            </select>
          </div>
          {type === 'expense' && (
            <div>
              <label className={labelCls}>{m.bucket[lang]}</label>
              <select
                value={bucket === 'income' ? 'needs' : bucket}
                onChange={(e) => setBucket(e.target.value as ExpenseBucket)}
                className={inputCls}
              >
                <option value="needs">{BUCKET_TR.needs[lang]}</option>
                <option value="wants">{BUCKET_TR.wants[lang]}</option>
                <option value="savings">{BUCKET_TR.savings[lang]}</option>
              </select>
            </div>
          )}
        </div>

        <div className={`grid grid-cols-1 ${wallets.length > 0 ? 'sm:grid-cols-2' : ''} gap-4`}>
          <div>
            <label className={labelCls}>{sp.label[lang]}</label>
            <select
              value={space}
              onChange={(e) => setSpace(e.target.value as BudgetSpace)}
              className={inputCls}
            >
              <option value="personal">{sp.personal[lang]}</option>
              <option value="family">{sp.family[lang]}</option>
              <option value="work">{sp.work[lang]}</option>
            </select>
          </div>
          {wallets.length > 0 && (
            <div>
              <label className={labelCls}>{UI_COPY.wallets.walletLabel[lang]}</label>
              <select
                value={walletId}
                onChange={(e) => setWalletId(e.target.value)}
                className={inputCls}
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
        </div>

        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isRecurring}
            onChange={(e) => setIsRecurring(e.target.checked)}
            className="w-4 h-4 accent-teal-700 rounded"
          />
          {m.recurringLabel[lang]}
        </label>

        <div>
          <label className={labelCls}>{m.notes[lang]}</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={LIMITS.TX_NOTES_MAX}
            className={inputCls}
          />
        </div>

        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}

        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {cm.cancel[lang]}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
          >
            {submitting ? cm.saving[lang] : cm.save[lang]}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface GoalModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  editing: SavingsGoal | null;
  onSave: (input: GoalInput, editingId?: string) => Promise<void>;
}

export function GoalModal({ lang, open, onClose, editing, onSave }: GoalModalProps) {
  const m = UI_COPY.modals;
  const cm = UI_COPY.common;

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<GoalCategory>('emergency');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [monthlyContribution, setMonthlyContribution] = useState('');
  const [deadline, setDeadline] = useState(getOffsetDateISO(180));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setCategory(editing.category);
      setTargetAmount(String(editing.targetAmount));
      setCurrentAmount(String(editing.currentAmount));
      setMonthlyContribution(String(editing.monthlyContribution));
      setDeadline(editing.deadline);
    } else {
      setTitle('');
      setCategory('emergency');
      setTargetAmount('');
      setCurrentAmount('0');
      setMonthlyContribution('');
      setDeadline(getOffsetDateISO(180));
    }
  }, [open, editing]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    if (!title.trim() || !Number.isFinite(target) || target <= 0) return;
    setSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          category,
          targetAmount: target,
          currentAmount: Math.max(0, Number(currentAmount || 0)),
          monthlyContribution: Math.max(0, Number(monthlyContribution || 0)),
          deadline,
        },
        editing?.id
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      closeLabel={cm.close[lang]}
      title={editing ? m.goalEditTitle[lang] : m.goalNewTitle[lang]}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>{m.goalName[lang]}</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={LIMITS.GOAL_TITLE_MAX}
            className={inputCls}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>{m.category[lang]}</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as GoalCategory)}
              className={inputCls}
            >
              {(Object.keys(GOAL_CAT_TR) as GoalCategory[]).map((key) => (
                <option key={key} value={key}>
                  {GOAL_CAT_TR[key][lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>{m.targetDate[lang]}</label>
            <input
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className={`${inputCls} font-mono-nums`}
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>{m.targetAmount[lang]}</label>
            <input
              type="number"
              min="1"
              step="0.01"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              className={`${inputCls} font-mono-nums`}
              required
            />
          </div>
          <div>
            <label className={labelCls}>{m.currentAmount[lang]}</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              className={`${inputCls} font-mono-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>{m.monthlyContribution[lang]}</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={monthlyContribution}
              onChange={(e) => setMonthlyContribution(e.target.value)}
              className={`${inputCls} font-mono-nums`}
            />
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {cm.cancel[lang]}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
          >
            {submitting ? cm.saving[lang] : cm.save[lang]}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface TaskModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  editing: WorkTask | null;
  defaultQuadrant?: TaskQuadrant;
  onSave: (input: TaskInput, editingId?: string) => Promise<void>;
}

export function TaskModal({
  lang,
  open,
  onClose,
  editing,
  defaultQuadrant = 'do',
  onSave,
}: TaskModalProps) {
  const m = UI_COPY.modals;
  const cm = UI_COPY.common;

  const [title, setTitle] = useState('');
  const [project, setProject] = useState('');
  const [quadrant, setQuadrant] = useState<TaskQuadrant>(defaultQuadrant);
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [dueDate, setDueDate] = useState(getTodayISO());
  const [estimatedMinutes, setEstimatedMinutes] = useState('45');
  const [potentialValue, setPotentialValue] = useState('0');
  const [isTopThree, setIsTopThree] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setProject(editing.project);
      setQuadrant(editing.quadrant);
      setStatus(editing.status);
      setDueDate(editing.dueDate);
      setEstimatedMinutes(String(editing.estimatedMinutes));
      setPotentialValue(String(editing.potentialValue));
      setIsTopThree(editing.isTopThree);
      setNotes(editing.notes || '');
    } else {
      setTitle('');
      setProject(lang === 'en' ? 'General' : lang === 'fr' ? 'Général' : 'عام');
      setQuadrant(defaultQuadrant);
      setStatus('todo');
      setDueDate(getTodayISO());
      setEstimatedMinutes('45');
      setPotentialValue('0');
      setIsTopThree(defaultQuadrant === 'do');
      setNotes('');
    }
  }, [open, editing, defaultQuadrant, lang]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSubmitting(true);
    try {
      await onSave(
        {
          title: title.trim(),
          project: project.trim() || 'General',
          quadrant,
          status,
          dueDate,
          estimatedMinutes: Math.max(0, Math.round(Number(estimatedMinutes || 0))),
          actualMinutes: editing?.actualMinutes ?? 0,
          potentialValue: Math.max(0, Number(potentialValue || 0)),
          isTopThree,
          notes: notes.trim(),
        },
        editing?.id
      );
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      closeLabel={cm.close[lang]}
      title={editing ? m.taskEditTitle[lang] : m.taskNewTitle[lang]}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>{m.taskName[lang]}</label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={LIMITS.TASK_TITLE_MAX}
            className={inputCls}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>{m.project[lang]}</label>
            <input
              type="text"
              value={project}
              onChange={(e) => setProject(e.target.value)}
              maxLength={LIMITS.PROJECT_MAX}
              className={inputCls}
            />
          </div>
          <div>
            <label className={labelCls}>{m.dueDate[lang]}</label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className={`${inputCls} font-mono-nums`}
              required
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>{m.quadrant[lang]}</label>
            <select
              value={quadrant}
              onChange={(e) => setQuadrant(e.target.value as TaskQuadrant)}
              className={inputCls}
            >
              {(Object.keys(QUADRANT_TR) as TaskQuadrant[]).map((q) => (
                <option key={q} value={q}>
                  {QUADRANT_TR[q].title[lang]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>{m.status[lang]}</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as TaskStatus)}
              className={inputCls}
            >
              {(Object.keys(STATUS_TR) as TaskStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_TR[s][lang]}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>{m.estMinutes[lang]}</label>
            <input
              type="number"
              min="0"
              max={LIMITS.MAX_MINUTES}
              value={estimatedMinutes}
              onChange={(e) => setEstimatedMinutes(e.target.value)}
              className={`${inputCls} font-mono-nums`}
            />
          </div>
          <div>
            <label className={labelCls}>{m.potentialVal[lang]}</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={potentialValue}
              onChange={(e) => setPotentialValue(e.target.value)}
              className={`${inputCls} font-mono-nums`}
            />
          </div>
        </div>
        <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isTopThree}
            onChange={(e) => setIsTopThree(e.target.checked)}
            className="w-4 h-4 accent-teal-700 rounded"
          />
          {m.topThreeCheck[lang]}
        </label>
        <div>
          <label className={labelCls}>{m.notes[lang]}</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={LIMITS.TASK_NOTES_MAX}
            className={inputCls}
          />
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {cm.cancel[lang]}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
          >
            {submitting ? cm.saving[lang] : cm.save[lang]}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface SettingsModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  onSave: (patch: {
    displayName: string;
    currency: CurrencyCode;
    monthlyIncomeTarget: number;
    needsPct: number;
    wantsPct: number;
    savingsPct: number;
  }) => Promise<void>;
}

export function SettingsModal({ lang, open, onClose, settings, onSave }: SettingsModalProps) {
  const m = UI_COPY.modals;
  const cm = UI_COPY.common;

  const [displayName, setDisplayName] = useState(settings.displayName);
  const [currency, setCurrency] = useState<CurrencyCode>(settings.currency);
  const [income, setIncome] = useState(String(settings.monthlyIncomeTarget));
  const [needsPct, setNeedsPct] = useState(String(settings.needsPct));
  const [wantsPct, setWantsPct] = useState(String(settings.wantsPct));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDisplayName(settings.displayName);
    setCurrency(settings.currency);
    setIncome(String(settings.monthlyIncomeTarget));
    setNeedsPct(String(settings.needsPct));
    setWantsPct(String(settings.wantsPct));
  }, [open, settings]);

  const parsedNeeds = Math.max(0, Math.min(100, Math.round(Number(needsPct || 0))));
  const parsedWants = Math.max(0, Math.min(100 - parsedNeeds, Math.round(Number(wantsPct || 0))));
  const derivedSavings = 100 - parsedNeeds - parsedWants;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSubmitting(true);
    try {
      await onSave({
        displayName: displayName.trim(),
        currency,
        monthlyIncomeTarget: Math.max(0, Number(income || 0)),
        needsPct: parsedNeeds,
        wantsPct: parsedWants,
        savingsPct: derivedSavings,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      closeLabel={cm.close[lang]}
      title={m.settingsTitle[lang]}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className={labelCls}>{m.displayName[lang]}</label>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={LIMITS.DISPLAY_NAME_MAX}
            className={inputCls}
            required
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>{m.currency[lang]}</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              className={inputCls}
            >
              {(Object.keys(CURRENCIES) as CurrencyCode[]).map((code) => (
                <option key={code} value={code}>
                  {code} ({CURRENCIES[code].symbol})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>{m.incomeRef[lang]}</label>
            <input
              type="number"
              min="0"
              value={income}
              onChange={(e) => setIncome(e.target.value)}
              className={`${inputCls} font-mono-nums`}
            />
          </div>
        </div>
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {m.ratioLabel[lang]}
            </span>
            <div className="flex items-center gap-2 text-xs font-mono-nums">
              <button
                type="button"
                onClick={() => {
                  setNeedsPct('50');
                  setWantsPct('30');
                }}
                className="text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                50/30/20
              </button>
              <button
                type="button"
                onClick={() => {
                  setNeedsPct('40');
                  setWantsPct('30');
                }}
                className="text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                40/30/30
              </button>
              <button
                type="button"
                onClick={() => {
                  setNeedsPct('60');
                  setWantsPct('20');
                }}
                className="text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                60/20/20
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>{BUCKET_TR.needs[lang]} %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={needsPct}
                onChange={(e) => setNeedsPct(e.target.value)}
                className={`${inputCls} font-mono-nums`}
              />
            </div>
            <div>
              <label className={labelCls}>{BUCKET_TR.wants[lang]} %</label>
              <input
                type="number"
                min="0"
                max={100 - parsedNeeds}
                value={wantsPct}
                onChange={(e) => setWantsPct(e.target.value)}
                className={`${inputCls} font-mono-nums`}
              />
            </div>
            <div>
              <label className={labelCls}>{BUCKET_TR.savings[lang]} %</label>
              <input
                type="number"
                value={derivedSavings}
                readOnly
                className={`${inputCls} font-mono-nums opacity-75 cursor-not-allowed`}
              />
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {cm.cancel[lang]}
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-medium rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
          >
            {submitting ? cm.saving[lang] : cm.save[lang]}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

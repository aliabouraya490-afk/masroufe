import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, MessageSquareText, Sparkles, WifiOff } from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LIMITS,
  type BudgetBucket,
  type BudgetSpace,
  type ExpenseBucket,
  type TransactionType,
  type UserSettings,
  type WalletAccount,
} from '../types';
import { parseSMSLocally } from '../lib/smsFallback';
import type { TransactionInput } from '../lib/firestoreService';
import { ModalShell } from './Modals';
import { BUCKET_TR, translateCategory, UI_COPY, type Lang } from '../i18n/translations';
import { getTodayISO } from '../lib/formatters';

interface SMSParserModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  wallets: WalletAccount[];
  onSaveTransaction: (input: TransactionInput) => Promise<void>;
}

function matchWalletId(wallets: WalletAccount[], hint: string): string {
  if (!hint || wallets.length === 0) return '';
  const needle = hint.toLowerCase();
  const found = wallets.find(
    (w) =>
      w.name.toLowerCase().includes(needle) ||
      needle.includes(w.name.toLowerCase()) ||
      (needle.includes('wave') && w.type === 'wave') ||
      (needle.includes('orange') && w.type === 'orange_money') ||
      ((needle.includes('mtn') || needle.includes('momo')) && w.type === 'mtn_momo') ||
      (needle.includes('moov') && w.type === 'moov_money') ||
      (needle.includes('bank') && w.type === 'bank')
  );
  return found?.id ?? '';
}

export function SMSParserModal({
  lang,
  open,
  onClose,
  settings,
  wallets,
  onSaveTransaction,
}: SMSParserModalProps) {
  const s = UI_COPY.sms;
  const cm = UI_COPY.common;
  const m = UI_COPY.modals;
  const sp = UI_COPY.spaces;

  const [rawSms, setRawSms] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsedSource, setParsedSource] = useState<'ai' | 'local' | null>(null);
  const [showReview, setShowReview] = useState(false);

  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [fee, setFee] = useState('0');
  const [includeFee, setIncludeFee] = useState(true);
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [bucket, setBucket] = useState<BudgetBucket>('needs');
  const [date, setDate] = useState(getTodayISO());
  const [walletId, setWalletId] = useState('');
  const [space, setSpace] = useState<BudgetSpace>('personal');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRawSms('');
    setParsedSource(null);
    setShowReview(false);
    setType('expense');
    setTitle('');
    setAmount('');
    setFee('0');
    setIncludeFee(true);
    setCategory(EXPENSE_CATEGORIES[1]);
    setBucket('needs');
    setDate(getTodayISO());
    setWalletId('');
    setSpace('personal');
    setNotes('');
  }, [open]);

  const applyResult = (res: {
    type: TransactionType;
    title: string;
    amount: number;
    fee: number;
    category: string;
    bucket: BudgetBucket;
    date: string;
    walletNameHint: string;
    space: BudgetSpace;
    notes: string;
    source: 'ai' | 'local';
  }) => {
    setType(res.type);
    setTitle(res.title);
    setAmount(res.amount > 0 ? String(res.amount) : '');
    setFee(res.fee > 0 ? String(res.fee) : '0');
    setCategory(res.category);
    setBucket(res.bucket);
    setDate(res.date);
    setWalletId(matchWalletId(wallets, res.walletNameHint));
    setSpace(res.space);
    setNotes(res.notes);
    setParsedSource(res.source);
    setShowReview(true);
  };

  const handleParse = async () => {
    if (rawSms.trim().length < 5 || parsing) return;
    setParsing(true);
    try {
      const user = auth.currentUser;
      if (user) {
        const token = await user.getIdToken();
        const resp = await fetch('/api/parse-sms', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            text: rawSms.trim(),
            walletNames: wallets.map((w) => w.name),
            lang,
          }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            type: TransactionType;
            title: string;
            amount: number;
            fee: number;
            category: string;
            bucket: BudgetBucket;
            date: string;
            walletNameHint: string;
            space: BudgetSpace;
            notes: string;
          };
          applyResult({ ...data, source: 'ai' });
          return;
        }
      }
      const local = parseSMSLocally(rawSms);
      applyResult({ ...local, source: 'local' });
    } catch {
      const local = parseSMSLocally(rawSms);
      applyResult({ ...local, source: 'local' });
    } finally {
      setParsing(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const baseAmt = Number(amount);
    const feeAmt = Number(fee || 0);
    if (!title.trim() || !Number.isFinite(baseAmt) || baseAmt <= 0) return;
    const totalAmt =
      type === 'expense' && includeFee && Number.isFinite(feeAmt) && feeAmt > 0
        ? Math.min(LIMITS.MAX_AMOUNT, baseAmt + feeAmt)
        : Math.min(LIMITS.MAX_AMOUNT, baseAmt);

    setSaving(true);
    try {
      const feeNote =
        feeAmt > 0 ? `${s.feeLabel[lang]}: ${feeAmt} ${settings.currency}` : '';
      const mergedNotes = [notes.trim(), feeNote && !notes.includes(String(feeAmt)) ? feeNote : '']
        .filter(Boolean)
        .join(' · ')
        .slice(0, LIMITS.TX_NOTES_MAX);

      await onSaveTransaction({
        type,
        title: title.trim().slice(0, LIMITS.TX_TITLE_MAX),
        amount: totalAmt,
        category,
        bucket: type === 'income' ? 'income' : bucket === 'income' ? 'needs' : bucket,
        date,
        isRecurring: false,
        notes: mergedNotes,
        walletId: walletId || undefined,
        space,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600';

  return (
    <ModalShell open={open} onClose={onClose} title={s.title[lang]} closeLabel={cm.close[lang]}>
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {s.subtitle[lang]}
        </p>

        <div className="space-y-2.5">
          <textarea
            rows={4}
            value={rawSms}
            onChange={(e) => setRawSms(e.target.value)}
            maxLength={2000}
            placeholder={s.placeholder[lang]}
            className={`${inputCls} text-xs leading-relaxed resize-none`}
          />
          <button
            type="button"
            onClick={() => void handleParse()}
            disabled={parsing || rawSms.trim().length < 5}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-600 to-teal-600 hover:from-cyan-700 hover:to-teal-700 disabled:opacity-55 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-teal-700/20 cursor-pointer"
          >
            {parsing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <MessageSquareText className="w-4 h-4" />
            )}
            {parsing ? s.parsing[lang] : s.parseBtn[lang]}
          </button>
        </div>

        {showReview && (
          <form onSubmit={handleSave} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
            {parsedSource && (
              <div
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                  parsedSource === 'ai'
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                    : 'bg-amber-50 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                }`}
              >
                {parsedSource === 'ai' ? (
                  <Sparkles className="w-3 h-3" />
                ) : (
                  <WifiOff className="w-3 h-3" />
                )}
                {parsedSource === 'ai' ? s.aiBadge[lang] : s.localFallbackBadge[lang]}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => {
                  setType('expense');
                  setCategory(EXPENSE_CATEGORIES[1]);
                  setBucket('needs');
                }}
                className={`py-1.5 rounded-md font-semibold cursor-pointer ${
                  type === 'expense'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {m.expense[lang]}
              </button>
              <button
                type="button"
                onClick={() => {
                  setType('income');
                  setCategory(INCOME_CATEGORIES[0]);
                  setBucket('income');
                }}
                className={`py-1.5 rounded-md font-semibold cursor-pointer ${
                  type === 'income'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                {m.income[lang]}
              </button>
            </div>

            <div>
              <label className="block text-xs text-slate-500 mb-1">{m.desc[lang]}</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                className={inputCls}
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {m.amount[lang]} ({settings.currency})
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  required
                  className={`${inputCls} font-mono-nums`}
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">{s.feeLabel[lang]}</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                  className={`${inputCls} font-mono-nums`}
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">{m.date[lang]}</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className={`${inputCls} font-mono-nums`}
                />
              </div>
            </div>

            {type === 'expense' && Number(fee) > 0 && (
              <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeFee}
                  onChange={(e) => setIncludeFee(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 rounded"
                />
                {s.includeFee[lang]} ({Number(amount || 0) + Number(fee || 0)} {settings.currency})
              </label>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">{m.category[lang]}</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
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
                  <label className="block text-xs text-slate-500 mb-1">{m.bucket[lang]}</label>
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

            <div className={`grid grid-cols-1 ${wallets.length > 0 ? 'sm:grid-cols-2' : ''} gap-3`}>
              <div>
                <label className="block text-xs text-slate-500 mb-1">{sp.label[lang]}</label>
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
                  <label className="block text-xs text-slate-500 mb-1">
                    {UI_COPY.wallets.walletLabel[lang]}
                  </label>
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

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {saving ? cm.saving[lang] : s.saveBtn[lang]}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}

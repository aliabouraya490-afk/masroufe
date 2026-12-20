import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Loader2, ScanLine, Upload } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  LIMITS,
  type BudgetSpace,
  type ExpenseBucket,
  type UserSettings,
  type WalletAccount,
} from '../types';
import { auth } from '../lib/firebase';
import { getTodayISO } from '../lib/formatters';
import type { TransactionInput } from '../lib/firestoreService';
import {
  BUCKET_TR,
  translateCategory,
  UI_COPY,
  type Lang,
} from '../i18n/translations';
import { ModalShell } from './Modals';

interface ReceiptScannerModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  wallets: WalletAccount[];
  onSaveExpense: (input: TransactionInput) => Promise<void>;
}

interface ScannedResult {
  title: string;
  amount: number;
  date: string;
  category: string;
  bucket: ExpenseBucket;
  notes: string;
}

const MAX_FILE_BYTES = 6 * 1024 * 1024;

export function ReceiptScannerModal({
  lang,
  open,
  onClose,
  settings,
  wallets,
  onSaveExpense,
}: ReceiptScannerModalProps) {
  const s = UI_COPY.scanner;
  const m = UI_COPY.modals;
  const cm = UI_COPY.common;

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanned, setScanned] = useState(false);

  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [bucket, setBucket] = useState<ExpenseBucket>('needs');
  const [walletId, setWalletId] = useState<string>('');
  const [space, setSpace] = useState<BudgetSpace>('personal');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setPreviewUrl(null);
    setImageBase64(null);
    setScanning(false);
    setSaving(false);
    setError(null);
    setScanned(false);
    setTitle('');
    setAmount('');
    setDate(getTodayISO());
    setCategory(EXPENSE_CATEGORIES[1]);
    setBucket('needs');
    setWalletId(wallets[0]?.id ?? '');
    setNotes('');
  }, [open, wallets]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScanned(false);

    if (file.size > MAX_FILE_BYTES) {
      setError(s.errSize[lang]);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : null;
      if (!result) {
        setError(s.errScanFailed[lang]);
        return;
      }
      setPreviewUrl(result);
      setImageBase64(result);
      setMimeType(file.type || 'image/jpeg');
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imageBase64) return;
    setScanning(true);
    setError(null);

    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (!idToken) {
        setError(s.errScanFailed[lang]);
        return;
      }

      const resp = await fetch('/api/scan-receipt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          imageBase64,
          mimeType,
          lang,
        }),
      });

      const data = (await resp.json()) as Partial<ScannedResult> & { error?: string };
      if (!resp.ok) {
        if (data.error === 'GEMINI_KEY_MISSING') setError(s.errKeyMissing[lang]);
        else if (data.error === 'IMAGE_TOO_LARGE') setError(s.errSize[lang]);
        else setError(s.errScanFailed[lang]);
        return;
      }

      setTitle(data.title || '');
      setAmount(data.amount && data.amount > 0 ? String(data.amount) : '');
      setDate(data.date || getTodayISO());
      setCategory(data.category || EXPENSE_CATEGORIES[9]);
      setBucket(data.bucket || 'needs');
      setNotes(data.notes || '');
      setScanned(true);
    } catch {
      setError(s.errScanFailed[lang]);
    } finally {
      setScanning(false);
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0 || num > LIMITS.MAX_AMOUNT) return;
    setSaving(true);
    try {
      await onSaveExpense({
        type: 'expense',
        title: title.trim(),
        amount: num,
        category,
        bucket,
        date,
        isRecurring: false,
        notes: notes.trim(),
        walletId: walletId || undefined,
        space,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100';

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      closeLabel={cm.close[lang]}
      title={s.title[lang]}
    >
      <div className="space-y-4">
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {s.subtitle[lang]}
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />

        {!previewUrl ? (
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-10 px-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-teal-600 dark:hover:border-teal-500 bg-slate-50/70 dark:bg-slate-950/60 flex flex-col items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-teal-50 dark:bg-teal-950/60 flex items-center justify-center text-teal-700 dark:text-teal-400">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-sm font-medium text-slate-800 dark:text-slate-200">
              {s.uploadLabel[lang]}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{s.uploadHint[lang]}</span>
          </button>
        ) : (
          <div className="space-y-3">
            <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950 max-h-56 flex items-center justify-center">
              <img
                src={previewUrl}
                alt="Receipt preview"
                className="max-h-56 w-auto object-contain"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                {s.uploadLabel[lang]}
              </button>
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={scanning}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {scanning ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {s.scanning[lang]}
                  </>
                ) : (
                  <>
                    <ScanLine className="w-4 h-4" />
                    {s.analyzeBtn[lang]}
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        {scanned && (
          <form onSubmit={handleSave} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {s.reviewHint[lang]}
            </p>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {m.desc[lang]}
              </label>
              <input
                type="text"
                required
                maxLength={LIMITS.TX_TITLE_MAX}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {m.amount[lang]} ({settings.currency})
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className={`${inputCls} font-mono-nums`}
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {m.date[lang]}
                </label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {m.category[lang]}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className={inputCls}
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateCategory(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {m.bucket[lang]}
                </label>
                <select
                  value={bucket}
                  onChange={(e) => setBucket(e.target.value as ExpenseBucket)}
                  className={inputCls}
                >
                  <option value="needs">{BUCKET_TR.needs[lang]}</option>
                  <option value="wants">{BUCKET_TR.wants[lang]}</option>
                  <option value="savings">{BUCKET_TR.savings[lang]}</option>
                </select>
              </div>
            </div>
            <div className={`grid grid-cols-1 ${wallets.length > 0 ? 'sm:grid-cols-2' : ''} gap-3`}>
              <div>
                <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  {UI_COPY.spaces.label[lang]}
                </label>
                <select
                  value={space}
                  onChange={(e) => setSpace(e.target.value as BudgetSpace)}
                  className={inputCls}
                >
                  <option value="personal">{UI_COPY.spaces.personal[lang]}</option>
                  <option value="family">{UI_COPY.spaces.family[lang]}</option>
                  <option value="work">{UI_COPY.spaces.work[lang]}</option>
                </select>
              </div>
              {wallets.length > 0 && (
                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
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
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {m.notes[lang]}
              </label>
              <input
                type="text"
                maxLength={LIMITS.TX_NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={inputCls}
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {saving ? cm.saving[lang] : s.saveExpense[lang]}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}

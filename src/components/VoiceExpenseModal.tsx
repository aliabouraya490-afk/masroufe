import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Mic, Send, Square, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LIMITS,
  type BudgetBucket,
  type BudgetSpace,
  type TransactionType,
  type UserSettings,
  type WalletAccount,
} from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import { getTodayISO } from '../lib/formatters';
import {
  convertToTargetCurrency,
  loadRatesToXof,
  type ForeignCurrencyCode,
} from '../lib/currencyRates';
import {
  LANG_META,
  translateCategory,
  UI_COPY,
  type Lang,
} from '../i18n/translations';

interface VoiceExpenseModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  wallets: WalletAccount[];
  defaultSpace?: BudgetSpace;
  onSaveTransaction: (input: TransactionInput) => Promise<void>;
}

interface ParsedVoicePayload {
  transcript: string;
  type: TransactionType;
  title: string;
  amount: number;
  originalCurrency: ForeignCurrencyCode;
  category: string;
  bucket: BudgetBucket;
  date: string;
  walletNameHint: string;
  space: BudgetSpace;
  notes: string;
}

function inferBucket(category: string): BudgetBucket {
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

export function VoiceExpenseModal({
  lang,
  open,
  onClose,
  settings,
  wallets,
  defaultSpace = 'personal',
  onSaveTransaction,
}: VoiceExpenseModalProps) {
  const v = UI_COPY.voice;
  const cm = UI_COPY.common;
  const sp = UI_COPY.spaces;
  const dir = LANG_META[lang].dir;

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [textInput, setTextInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [transcript, setTranscript] = useState('');
  const [hasParsed, setHasParsed] = useState(false);
  const [type, setType] = useState<TransactionType>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [date, setDate] = useState(getTodayISO());
  const [walletId, setWalletId] = useState('');
  const [space, setSpace] = useState<BudgetSpace>(defaultSpace);
  const [notes, setNotes] = useState('');
  const [conversionNote, setConversionNote] = useState<string | null>(null);

  const stopTracks = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec) {
      rec.stream.getTracks().forEach((t) => t.stop());
      mediaRecorderRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopTracks();
      setRecording(false);
      setRecordSeconds(0);
      setTextInput('');
      setAnalyzing(false);
      setSaving(false);
      setError(null);
      setTranscript('');
      setHasParsed(false);
      setConversionNote(null);
      setSpace(defaultSpace);
    }
    return () => {
      stopTracks();
    };
  }, [open, defaultSpace]);

  if (!open) return null;

  const applyParsedResult = (data: ParsedVoicePayload) => {
    setTranscript(data.transcript || '');
    setType(data.type === 'income' ? 'income' : 'expense');
    setTitle(data.title || '');
    setCategory(
      data.category || (data.type === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[1])
    );
    setDate(data.date || getTodayISO());
    setSpace(data.space === 'family' || data.space === 'work' ? data.space : defaultSpace);

    const rates = loadRatesToXof();
    let finalAmount = data.amount || 0;
    let extraNote = data.notes || '';
    if (data.amount > 0 && data.originalCurrency && data.originalCurrency !== settings.currency) {
      finalAmount = convertToTargetCurrency(
        data.amount,
        data.originalCurrency,
        settings.currency,
        rates
      );
      const convText = `≈ ${data.amount} ${data.originalCurrency}`;
      setConversionNote(`${v.convertedHint[lang]} ${settings.currency} (${convText})`);
      extraNote = extraNote ? `${extraNote} · ${convText}` : convText;
    } else {
      setConversionNote(null);
    }
    setAmount(finalAmount > 0 ? String(finalAmount) : '');
    setNotes(extraNote);

    if (data.walletNameHint && wallets.length > 0) {
      const lower = data.walletNameHint.toLowerCase();
      const matched = wallets.find(
        (w) => w.name.toLowerCase().includes(lower) || lower.includes(w.name.toLowerCase())
      );
      setWalletId(matched?.id ?? '');
    } else {
      setWalletId('');
    }
    setHasParsed(true);
  };

  const callParseEndpoint = async (payload: {
    audioBase64?: string;
    audioMimeType?: string;
    transcript?: string;
  }) => {
    const user = auth.currentUser;
    if (!user) {
      setError(v.errFailed[lang]);
      return;
    }
    setAnalyzing(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/parse-voice-expense', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...payload,
          walletNames: wallets.map((w) => w.name),
          lang,
        }),
      });
      const data = (await resp.json()) as ParsedVoicePayload & { error?: string };
      if (!resp.ok) {
        if (data.error === 'GEMINI_KEY_MISSING') {
          setError(v.errKeyMissing[lang]);
        } else {
          setError(v.errFailed[lang]);
        }
        return;
      }
      applyParsedResult(data);
    } catch {
      setError(v.errFailed[lang]);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleToggleRecord = async () => {
    if (recording) {
      const rec = mediaRecorderRef.current;
      setRecording(false);
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      if (rec && rec.state !== 'inactive') {
        rec.stop();
      }
      return;
    }

    setError(null);
    setHasParsed(false);
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setError(v.micError[lang]);
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const chosenMime = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const mimeType = recorder.mimeType || chosenMime || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: mimeType });
        stopTracks();
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === 'string') {
            void callParseEndpoint({ audioBase64: reader.result, audioMimeType: mimeType });
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setError(v.micError[lang]);
    }
  };

  const handleAnalyzeText = () => {
    if (!textInput.trim()) return;
    void callParseEndpoint({ transcript: textInput.trim() });
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!title.trim() || !Number.isFinite(numAmt) || numAmt <= 0 || numAmt > LIMITS.MAX_AMOUNT) return;
    setSaving(true);
    try {
      await onSaveTransaction({
        type,
        title: title.trim(),
        amount: numAmt,
        category,
        bucket: type === 'income' ? 'income' : inferBucket(category),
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

  const categories = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              {v.title[lang]}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{v.subtitle[lang]}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={cm.close[lang]}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="flex flex-col items-center gap-3 py-3">
            <button
              type="button"
              onClick={() => void handleToggleRecord()}
              disabled={analyzing}
              className={`relative w-24 h-24 rounded-full flex items-center justify-center text-white shadow-xl transition-all cursor-pointer disabled:opacity-60 ${
                recording
                  ? 'bg-rose-600 hover:bg-rose-700 animate-pulse shadow-rose-600/35'
                  : 'bg-gradient-to-br from-teal-600 via-emerald-600 to-indigo-600 hover:scale-105 shadow-teal-700/25'
              }`}
            >
              {analyzing ? (
                <Loader2 className="w-10 h-10 animate-spin" />
              ) : recording ? (
                <Square className="w-9 h-9 fill-current" />
              ) : (
                <Mic className="w-10 h-10" />
              )}
            </button>
            <div className="text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                {analyzing ? v.analyzing[lang] : recording ? v.stopRec[lang] : v.startRec[lang]}
              </p>
              {recording && (
                <p className="font-mono-nums text-xs text-rose-600 dark:text-rose-400 font-semibold mt-1">
                  0:{String(recordSeconds).padStart(2, '0')}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              {v.orType[lang]}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAnalyzeText();
                  }
                }}
                placeholder={v.textPlaceholder[lang]}
                className="flex-1 px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={handleAnalyzeText}
                disabled={analyzing || !textInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                {v.analyzeText[lang]}
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-medium text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          {hasParsed && (
            <form onSubmit={handleSave} className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
              {transcript && (
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs">
                  <span className="font-semibold text-slate-500 dark:text-slate-400 me-1.5">
                    {v.transcriptLabel[lang]}
                  </span>
                  <span className="text-slate-900 dark:text-slate-100">{transcript}</span>
                </div>
              )}

              {conversionNote && (
                <p className="text-xs font-semibold text-teal-700 dark:text-teal-400">
                  {conversionNote}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2 flex gap-2 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                  {(['expense', 'income'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setType(t);
                        setCategory(t === 'income' ? INCOME_CATEGORIES[0] : EXPENSE_CATEGORIES[1]);
                      }}
                      className={`flex-1 py-1.5 rounded-lg font-semibold cursor-pointer ${
                        type === t
                          ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {t === 'expense' ? UI_COPY.modals.expense[lang] : UI_COPY.modals.income[lang]}
                    </button>
                  ))}
                </div>

                <div className="col-span-2">
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.modals.desc[lang]}
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.modals.amount[lang]} ({settings.currency})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.modals.date[lang]}
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {UI_COPY.modals.category[lang]}
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>
                        {translateCategory(cat, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                    {sp.label[lang]}
                  </label>
                  <select
                    value={space}
                    onChange={(e) => setSpace(e.target.value as BudgetSpace)}
                    className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
                  >
                    <option value="personal">{sp.personal[lang]}</option>
                    <option value="family">{sp.family[lang]}</option>
                    <option value="work">{sp.work[lang]}</option>
                  </select>
                </div>

                {wallets.length > 0 && (
                  <div className="col-span-2">
                    <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                      {UI_COPY.wallets.walletLabel[lang]}
                    </label>
                    <select
                      value={walletId}
                      onChange={(e) => setWalletId(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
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

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {cm.cancel[lang]}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 disabled:opacity-60 text-white cursor-pointer"
                >
                  {saving ? cm.saving[lang] : v.saveBtn[lang]}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState, type FormEvent } from 'react';
import { Globe, Plus, Trash2, Users } from 'lucide-react';
import type { CurrencyCode } from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import {
  formatArabicDate,
  formatMoney,
  getCurrentMonthPrefix,
  getTodayISO,
} from '../lib/formatters';
import { UI_COPY, type Lang } from '../i18n/translations';

export interface RemittanceEntry {
  id: string;
  recipient: string;
  country: string;
  provider: string;
  date: string;
  sentAmount: number;
  fee: number;
  receiveCurrency: CurrencyCode;
  exchangeRate: number;
  netReceived: number;
  notes: string;
}

const PROVIDERS = [
  'Wave',
  'Orange Money',
  'TapTap Send',
  'Western Union',
  'MoneyGram',
  'Wise',
  'Bank',
  'Other',
];

const RECEIVE_CURRENCIES: CurrencyCode[] = [
  'EGP',
  'EUR',
  'USD',
  'MAD',
  'SAR',
  'AED',
  'XOF',
  'QAR',
  'KWD',
  'JOD',
];

function storageKey(uid: string) {
  return `mizan_remittances_${uid}`;
}

export function loadRemittances(uid: string): RemittanceEntry[] {
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as RemittanceEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveRemittances(uid: string, list: RemittanceEntry[]): void {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

interface RemittanceTrackerCardProps {
  lang: Lang;
  uid: string;
  currency: CurrencyCode;
  onLogExpense?: (input: TransactionInput) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function RemittanceTrackerCard({
  lang,
  uid,
  currency,
  onLogExpense,
  onNotify,
}: RemittanceTrackerCardProps) {
  const copy = UI_COPY.remittances;
  const cm = UI_COPY.common;
  const currentMonth = getCurrentMonthPrefix();
  const currentYear = String(new Date().getFullYear());

  const [items, setItems] = useState<RemittanceEntry[]>(() => loadRemittances(uid));
  const [showForm, setShowForm] = useState(false);

  const [recipient, setRecipient] = useState('');
  const [country, setCountry] = useState('');
  const [provider, setProvider] = useState('TapTap Send');
  const [date, setDate] = useState(getTodayISO());
  const [sentAmount, setSentAmount] = useState('');
  const [fee, setFee] = useState('');
  const [receiveCurrency, setReceiveCurrency] = useState<CurrencyCode>(
    currency === 'EGP' ? 'EUR' : 'EGP'
  );
  const [exchangeRate, setExchangeRate] = useState('');
  const [notes, setNotes] = useState('');
  const [logAsExpense, setLogAsExpense] = useState(false);
  const [saving, setSaving] = useState(false);

  const computedNetReceived = useMemo(() => {
    const s = Number(sentAmount);
    const r = Number(exchangeRate);
    if (!Number.isFinite(s) || s <= 0 || !Number.isFinite(r) || r <= 0) return 0;
    return s * r;
  }, [sentAmount, exchangeRate]);

  const stats = useMemo(() => {
    let monthTotal = 0;
    let yearTotal = 0;
    let yearFees = 0;
    const byRecipient = new Map<string, { sent: number; fees: number; count: number }>();

    items.forEach((it) => {
      if (it.date.startsWith(currentMonth)) {
        monthTotal += it.sentAmount + it.fee;
      }
      if (it.date.startsWith(currentYear)) {
        yearTotal += it.sentAmount + it.fee;
        yearFees += it.fee;
        const key = it.recipient.trim();
        const prev = byRecipient.get(key) ?? { sent: 0, fees: 0, count: 0 };
        byRecipient.set(key, {
          sent: prev.sent + it.sentAmount,
          fees: prev.fees + it.fee,
          count: prev.count + 1,
        });
      }
    });

    return {
      monthTotal,
      yearTotal,
      yearFees,
      count: items.length,
      recipients: Array.from(byRecipient.entries()).sort((a, b) => b[1].sent - a[1].sent),
    };
  }, [items, currentMonth, currentYear]);

  const handleAdd = async (e: FormEvent) => {
    e.preventDefault();
    const sent = Number(sentAmount);
    const feeVal = Math.max(0, Number(fee) || 0);
    const rateVal = Number(exchangeRate);
    if (!recipient.trim() || !Number.isFinite(sent) || sent <= 0) return;

    setSaving(true);
    try {
      const safeRate = Number.isFinite(rateVal) && rateVal > 0 ? rateVal : 1;
      const entry: RemittanceEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        recipient: recipient.trim(),
        country: country.trim(),
        provider,
        date,
        sentAmount: sent,
        fee: feeVal,
        receiveCurrency,
        exchangeRate: safeRate,
        netReceived: sent * safeRate,
        notes: notes.trim(),
      };
      const next = [entry, ...items].sort((a, b) => b.date.localeCompare(a.date));
      setItems(next);
      saveRemittances(uid, next);

      if (logAsExpense && onLogExpense) {
        await onLogExpense({
          type: 'expense',
          title: `${recipient.trim()} (${provider})`.slice(0, 120),
          amount: sent + feeVal,
          category: 'سداد التزامات',
          bucket: 'needs',
          date,
          isRecurring: false,
          notes: `${formatMoney(entry.netReceived, receiveCurrency)} @ ${safeRate}`,
          space: 'family',
        });
      }

      setRecipient('');
      setCountry('');
      setSentAmount('');
      setFee('');
      setExchangeRate('');
      setNotes('');
      setLogAsExpense(false);
      setShowForm(false);
      onNotify(copy.savedToast[lang]);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (id: string) => {
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    saveRemittances(uid, next);
    onNotify(copy.deletedToast[lang]);
  };

  return (
    <section className="rounded-2xl border border-cyan-200/80 dark:border-cyan-800/60 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-cyan-100 dark:bg-cyan-950/70 border border-cyan-200/80 dark:border-cyan-800 flex items-center justify-center shrink-0">
            <Globe className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
          </div>
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
              {copy.title[lang]}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {copy.subtitle[lang]}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-cyan-700 hover:bg-cyan-800 text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {copy.addBtn[lang]}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-cyan-50/70 dark:bg-cyan-950/35 border border-cyan-200/70 dark:border-cyan-800/60 p-3.5">
          <p className="text-[11px] font-medium text-cyan-800 dark:text-cyan-300">
            {copy.monthTotal[lang]}
          </p>
          <p className="font-mono-nums text-lg font-bold text-slate-900 dark:text-slate-50 mt-0.5">
            {formatMoney(stats.monthTotal, currency)}
          </p>
        </div>
        <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/35 border border-indigo-200/70 dark:border-indigo-800/60 p-3.5">
          <p className="text-[11px] font-medium text-indigo-800 dark:text-indigo-300">
            {copy.yearTotal[lang]} ({currentYear})
          </p>
          <p className="font-mono-nums text-lg font-bold text-slate-900 dark:text-slate-50 mt-0.5">
            {formatMoney(stats.yearTotal, currency)}
          </p>
        </div>
        <div className="rounded-xl bg-rose-50/65 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-800/60 p-3.5">
          <p className="text-[11px] font-medium text-rose-800 dark:text-rose-300">
            {copy.yearFees[lang]}
          </p>
          <p className="font-mono-nums text-lg font-bold text-rose-700 dark:text-rose-300 mt-0.5">
            {formatMoney(stats.yearFees, currency)}
          </p>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.recipientLabel[lang]}
              </label>
              <input
                type="text"
                required
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                placeholder={copy.recipientPlaceholder[lang]}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.countryLabel[lang]}
              </label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder={copy.countryPlaceholder[lang]}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.providerLabel[lang]}
              </label>
              <select
                value={provider}
                onChange={(e) => setProvider(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                {PROVIDERS.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {UI_COPY.finance.colDate[lang]}
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.sentAmountLabel[lang]} ({currency})
              </label>
              <input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={sentAmount}
                onChange={(e) => setSentAmount(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.feeLabel[lang]} ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.receiveCurrencyLabel[lang]}
              </label>
              <select
                value={receiveCurrency}
                onChange={(e) => setReceiveCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                {RECEIVE_CURRENCIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.exchangeRateLabel[lang]}
              </label>
              <input
                type="number"
                min="0.000001"
                step="0.0001"
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                placeholder="0.08"
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="space-y-1">
              {computedNetReceived > 0 ? (
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 font-mono-nums">
                  {copy.netReceivedPreview[lang]}: {formatMoney(computedNetReceived, receiveCurrency)}
                </p>
              ) : (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{copy.rateHint[lang]}</p>
              )}
              {onLogExpense && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={logAsExpense}
                    onChange={(e) => setLogAsExpense(e.target.checked)}
                    className="w-3.5 h-3.5 accent-cyan-700"
                  />
                  <span>{copy.logExpenseLabel[lang]}</span>
                </label>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-cyan-700 hover:bg-cyan-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {saving ? cm.saving[lang] : cm.save[lang]}
              </button>
            </div>
          </div>
        </form>
      )}

      {stats.recipients.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            {copy.byRecipient[lang]} ({currentYear})
          </p>
          <div className="flex flex-wrap gap-2">
            {stats.recipients.map(([name, info]) => (
              <div
                key={name}
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs flex items-center gap-2"
              >
                <span className="font-semibold text-slate-800 dark:text-slate-200">{name}</span>
                <span className="font-mono-nums font-bold text-cyan-700 dark:text-cyan-400">
                  {formatMoney(info.sent, currency)}
                </span>
                <span className="text-[10px] text-slate-500 font-mono-nums">
                  ({info.count})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
          {copy.empty[lang]}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-4 py-2.5 text-start">{copy.recipientLabel[lang]}</th>
                <th className="px-3 py-2.5 text-start">{copy.providerLabel[lang]}</th>
                <th className="px-3 py-2.5 text-end">{copy.effectiveCost[lang]}</th>
                <th className="px-3 py-2.5 text-end">{copy.netReceivedPreview[lang]}</th>
                <th className="px-3 py-2.5 text-end">—</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {items.slice(0, 25).map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.recipient}
                      {item.country ? ` · ${item.country}` : ''}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono-nums">
                      {formatArabicDate(item.date, lang)}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {item.provider}
                  </td>
                  <td className="px-3 py-3 text-end font-mono-nums whitespace-nowrap">
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      {formatMoney(item.sentAmount + item.fee, currency)}
                    </p>
                    {item.fee > 0 && (
                      <p className="text-[10px] text-rose-600 dark:text-rose-400">
                        +{formatMoney(item.fee, currency)} {copy.feeLabel[lang]}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-3 text-end font-mono-nums whitespace-nowrap">
                    <p className="font-bold text-emerald-700 dark:text-emerald-400">
                      {formatMoney(item.netReceived, item.receiveCurrency)}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      × {item.exchangeRate}
                    </p>
                  </td>
                  <td className="px-3 py-3 text-end">
                    <button
                      type="button"
                      onClick={() => handleDelete(item.id)}
                      aria-label={cm.delete[lang]}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

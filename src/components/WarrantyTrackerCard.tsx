import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, MessageCircle, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import type { CurrencyCode } from '../types';
import { formatArabicDate, formatMoney, getTodayISO } from '../lib/formatters';
import { buildWaMeUrl } from '../lib/whatsappAlerts';
import { UI_COPY, type Lang } from '../i18n/translations';

export interface WarrantyItem {
  id: string;
  itemName: string;
  store: string;
  price: number;
  purchaseDate: string;
  warrantyMonths: number;
  invoiceRef: string;
  notes: string;
}

export interface ComputedWarranty extends WarrantyItem {
  expiryDate: string;
  daysLeft: number;
  status: 'active' | 'soon' | 'urgent' | 'expired';
}

function storageKey(uid: string) {
  return `mizan_warranties_${uid}`;
}

export function loadWarranties(uid: string): WarrantyItem[] {
  try {
    const raw = window.localStorage.getItem(storageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as WarrantyItem[]) : [];
  } catch {
    return [];
  }
}

export function saveWarranties(uid: string, list: WarrantyItem[]): void {
  try {
    window.localStorage.setItem(storageKey(uid), JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function computeWarrantyStatus(
  items: WarrantyItem[],
  todayISO = getTodayISO()
): ComputedWarranty[] {
  const todayMs = new Date(`${todayISO}T00:00:00`).getTime();
  return items
    .map((item) => {
      const base = new Date(`${item.purchaseDate}T00:00:00`);
      const exp = new Date(base);
      exp.setMonth(exp.getMonth() + Math.max(1, item.warrantyMonths));
      const expiryDate = `${exp.getFullYear()}-${String(exp.getMonth() + 1).padStart(2, '0')}-${String(exp.getDate()).padStart(2, '0')}`;
      const daysLeft = Math.round((exp.getTime() - todayMs) / 86_400_000);
      const status: ComputedWarranty['status'] =
        daysLeft < 0
          ? 'expired'
          : daysLeft <= 15
            ? 'urgent'
            : daysLeft <= 30
              ? 'soon'
              : 'active';
      return { ...item, expiryDate, daysLeft, status };
    })
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

export function computeExpiringWarranties(
  items: WarrantyItem[],
  withinDays = 15
): ComputedWarranty[] {
  return computeWarrantyStatus(items).filter(
    (w) => w.daysLeft >= 0 && w.daysLeft <= withinDays
  );
}

interface WarrantyTrackerCardProps {
  lang: Lang;
  uid: string;
  currency: CurrencyCode;
  whatsappPhone?: string;
  onNotify: (msg: string) => void;
}

export function WarrantyTrackerCard({
  lang,
  uid,
  currency,
  whatsappPhone,
  onNotify,
}: WarrantyTrackerCardProps) {
  const copy = UI_COPY.warranties;
  const cm = UI_COPY.common;

  const [items, setItems] = useState<WarrantyItem[]>(() => loadWarranties(uid));
  const [showForm, setShowForm] = useState(false);

  const [itemName, setItemName] = useState('');
  const [store, setStore] = useState('');
  const [price, setPrice] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(getTodayISO());
  const [warrantyMonths, setWarrantyMonths] = useState('12');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [notes, setNotes] = useState('');

  const computed = useMemo(() => computeWarrantyStatus(items), [items]);
  const activeList = computed.filter((w) => w.status !== 'expired');
  const soonList = computed.filter((w) => w.status === 'urgent' || w.status === 'soon');
  const insuredValue = activeList.reduce((s, w) => s + w.price, 0);

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const numPrice = Math.max(0, Number(price) || 0);
    const months = Math.max(1, Math.min(120, Math.round(Number(warrantyMonths) || 12)));
    if (!itemName.trim()) return;

    const entry: WarrantyItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      itemName: itemName.trim(),
      store: store.trim(),
      price: numPrice,
      purchaseDate,
      warrantyMonths: months,
      invoiceRef: invoiceRef.trim(),
      notes: notes.trim(),
    };

    const next = [entry, ...items];
    setItems(next);
    saveWarranties(uid, next);
    setItemName('');
    setStore('');
    setPrice('');
    setInvoiceRef('');
    setNotes('');
    setWarrantyMonths('12');
    setShowForm(false);
    onNotify(copy.savedToast[lang]);
  };

  const handleDelete = (id: string) => {
    const next = items.filter((x) => x.id !== id);
    setItems(next);
    saveWarranties(uid, next);
    onNotify(copy.deletedToast[lang]);
  };

  return (
    <section className="rounded-2xl border border-violet-200/80 dark:border-violet-800/60 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-950/70 border border-violet-200/80 dark:border-violet-800 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-violet-700 dark:text-violet-400" />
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
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-violet-700 hover:bg-violet-800 text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          {copy.addBtn[lang]}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/70 dark:border-emerald-800/60 p-3.5">
          <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
            {copy.activeCount[lang]}
          </p>
          <p className="font-mono-nums text-xl font-bold text-slate-900 dark:text-slate-50 mt-0.5">
            {activeList.length}
          </p>
        </div>
        <div className="rounded-xl bg-amber-50/75 dark:bg-amber-950/35 border border-amber-200/70 dark:border-amber-800/60 p-3.5">
          <p className="text-[11px] font-medium text-amber-800 dark:text-amber-300">
            {copy.expiringSoon[lang]}
          </p>
          <p className="font-mono-nums text-xl font-bold text-amber-700 dark:text-amber-300 mt-0.5">
            {soonList.length}
          </p>
        </div>
        <div className="rounded-xl bg-violet-50/70 dark:bg-violet-950/35 border border-violet-200/70 dark:border-violet-800/60 p-3.5">
          <p className="text-[11px] font-medium text-violet-800 dark:text-violet-300">
            {copy.totalInsured[lang]}
          </p>
          <p className="font-mono-nums text-xl font-bold text-slate-900 dark:text-slate-50 mt-0.5">
            {formatMoney(insuredValue, currency)}
          </p>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleAdd}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-4 space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.itemLabel[lang]}
              </label>
              <input
                type="text"
                required
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder={copy.itemPlaceholder[lang]}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.storeLabel[lang]}
              </label>
              <input
                type="text"
                value={store}
                onChange={(e) => setStore(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.priceLabel[lang]} ({currency})
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.purchaseDateLabel[lang]}
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.monthsLabel[lang]}
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                  className="w-20 px-2.5 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                />
                {[6, 12, 24, 36].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setWarrantyMonths(String(m))}
                    className={`px-2 py-1.5 rounded-lg border font-mono-nums cursor-pointer ${
                      warrantyMonths === String(m)
                        ? 'border-violet-600 bg-violet-600 text-white font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.invoiceLabel[lang]}
              </label>
              <input
                type="text"
                value={invoiceRef}
                onChange={(e) => setInvoiceRef(e.target.value)}
                className="w-full px-3 py-2 font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
            <div>
              <label className="block text-slate-600 dark:text-slate-400 font-medium mb-1">
                {copy.notesLabel[lang]}
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {cm.cancel[lang]}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-bold rounded-lg bg-violet-700 hover:bg-violet-800 text-white cursor-pointer"
            >
              {cm.save[lang]}
            </button>
          </div>
        </form>
      )}

      {computed.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
          {copy.empty[lang]}
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {computed.map((w) => {
            const badgeCls =
              w.status === 'urgent'
                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                : w.status === 'soon'
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                  : w.status === 'expired'
                    ? 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800';

            const statusText =
              w.status === 'urgent'
                ? copy.statusUrgent[lang]
                : w.status === 'soon'
                  ? copy.statusSoon[lang]
                  : w.status === 'expired'
                    ? copy.statusExpired[lang]
                    : copy.statusActive[lang];

            const waMsg = `🛡️ ${copy.waAlertHeader[lang]}: ${w.itemName}\n${copy.expiresOn[lang]}: ${formatArabicDate(w.expiryDate, lang)} (${w.daysLeft} ${copy.daysLeftWord[lang]})${w.invoiceRef ? `\nRef: ${w.invoiceRef}` : ''}`;
            const waUrl =
              buildWaMeUrl(whatsappPhone ?? '', waMsg) ??
              `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

            return (
              <div
                key={w.id}
                className={`rounded-xl border p-4 space-y-2.5 ${
                  w.status === 'urgent'
                    ? 'border-rose-300 dark:border-rose-800 bg-rose-50/40 dark:bg-rose-950/20'
                    : w.status === 'soon'
                      ? 'border-amber-300 dark:border-amber-800 bg-amber-50/35 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-display text-sm font-bold text-slate-900 dark:text-slate-50 truncate">
                      {w.itemName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {w.store || '—'} · {w.warrantyMonths} {copy.monthsShort[lang]}
                      {w.invoiceRef ? ` · #${w.invoiceRef}` : ''}
                    </p>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-bold rounded-md border shrink-0 ${badgeCls}`}
                  >
                    {w.status === 'urgent' && <AlertTriangle className="w-3 h-3" />}
                    {statusText}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-mono-nums font-bold text-slate-900 dark:text-slate-100">
                    {formatMoney(w.price, currency)}
                  </span>
                  <span className="font-mono-nums text-[11px] text-slate-600 dark:text-slate-400">
                    {copy.expiresOn[lang]}: {formatArabicDate(w.expiryDate, lang)} ·{' '}
                    {w.daysLeft >= 0
                      ? `${w.daysLeft} ${copy.daysLeftWord[lang]}`
                      : `${copy.expiredAgo[lang]} ${Math.abs(w.daysLeft)} ${copy.daysWord[lang]}`}
                  </span>
                </div>

                {w.notes && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">{w.notes}</p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  {(w.status === 'urgent' || w.status === 'soon') && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white"
                    >
                      <MessageCircle className="w-3 h-3" />
                      {copy.waRemind[lang]}
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => handleDelete(w.id)}
                    aria-label={cm.delete[lang]}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

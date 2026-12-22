import { useMemo, useState, type FormEvent } from 'react';
import { BellRing, Copy, MessageCircle, Pencil, Plus, Trash2 } from 'lucide-react';
import {
  LIMITS,
  type DebtKind,
  type DebtRecord,
  type UserSettings,
} from '../types';
import { formatArabicDate, formatMoney, getOffsetDateISO, getTodayISO } from '../lib/formatters';
import type { DebtInput } from '../lib/firestoreService';
import { ModalShell } from './Modals';
import { DebtPayoffEngineCard } from './DebtPayoffEngineCard';
import { UI_COPY, type Lang } from '../i18n/translations';

interface DebtsViewProps {
  lang: Lang;
  settings: UserSettings;
  debts: DebtRecord[];
  onCreateDebt: (input: DebtInput) => Promise<void>;
  onUpdateDebt: (debtId: string, input: DebtInput) => Promise<void>;
  onRecordPayment: (debtId: string, newPaidAmount: number) => Promise<void>;
  onDeleteDebt: (debtId: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

const DEBT_KINDS: DebtKind[] = ['owed_by_me', 'owed_to_me'];

export function DebtsView({
  lang,
  settings,
  debts,
  onCreateDebt,
  onUpdateDebt,
  onRecordPayment,
  onDeleteDebt,
  onNotify,
}: DebtsViewProps) {
  const d = UI_COPY.debts;
  const cm = UI_COPY.common;
  const rm = UI_COPY.reminder;

  const [filterKind, setFilterKind] = useState<'all' | DebtKind>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [kind, setKind] = useState<DebtKind>('owed_by_me');
  const [personName, setPersonName] = useState('');
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('0');
  const [monthlyInstallment, setMonthlyInstallment] = useState('');
  const [dueDate, setDueDate] = useState(getOffsetDateISO(30));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [payInputs, setPayInputs] = useState<Record<string, string>>({});
  const [remindTarget, setRemindTarget] = useState<DebtRecord | null>(null);
  const [remindPhone, setRemindPhone] = useState('');
  const [remindLang, setRemindLang] = useState<Lang>(lang);

  const visibleDebts = useMemo(
    () => debts.filter((rec) => rec.kind === 'owed_by_me' || rec.kind === 'owed_to_me'),
    [debts]
  );

  const summary = useMemo(() => {
    let owedByMe = 0;
    let owedToMe = 0;
    visibleDebts.forEach((rec) => {
      const rem = Math.max(0, rec.totalAmount - rec.paidAmount);
      if (rec.kind === 'owed_by_me') owedByMe += rem;
      else if (rec.kind === 'owed_to_me') owedToMe += rem;
    });
    return { owedByMe, owedToMe, net: owedToMe - owedByMe };
  }, [visibleDebts]);

  const filtered = useMemo(
    () => (filterKind === 'all' ? visibleDebts : visibleDebts.filter((r) => r.kind === filterKind)),
    [visibleDebts, filterKind]
  );

  const today = getTodayISO();
  const soonDate = getOffsetDateISO(7);

  const openNew = () => {
    setEditingId(null);
    setKind('owed_by_me');
    setPersonName('');
    setTitle('');
    setTotalAmount('');
    setPaidAmount('0');
    setMonthlyInstallment('');
    setDueDate(getOffsetDateISO(30));
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (rec: DebtRecord) => {
    setEditingId(rec.id);
    setKind(rec.kind === 'owed_to_me' ? 'owed_to_me' : 'owed_by_me');
    setPersonName(rec.personName);
    setTitle(rec.title);
    setTotalAmount(String(rec.totalAmount));
    setPaidAmount(String(rec.paidAmount));
    setMonthlyInstallment(String(rec.monthlyInstallment || ''));
    setDueDate(rec.dueDate);
    setNotes(rec.notes || '');
    setShowForm(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const total = Number(totalAmount);
    const paid = Number(paidAmount || 0);
    const inst = Number(monthlyInstallment || 0);
    if (!personName.trim() || !title.trim() || !Number.isFinite(total) || total <= 0) return;
    setSaving(true);
    try {
      const payload: DebtInput = {
        kind,
        personName: personName.trim(),
        title: title.trim(),
        totalAmount: Math.min(LIMITS.MAX_AMOUNT, total),
        paidAmount: Math.max(0, Math.min(LIMITS.MAX_AMOUNT, Number.isFinite(paid) ? paid : 0)),
        monthlyInstallment: Math.max(0, Number.isFinite(inst) ? inst : 0),
        dueDate,
        notes: notes.trim(),
      };
      if (editingId) await onUpdateDebt(editingId, payload);
      else await onCreateDebt(payload);
      setShowForm(false);
      setEditingId(null);
    } finally {
      setSaving(false);
    }
  };

  const handleQuickPay = async (rec: DebtRecord) => {
    const raw = Number(payInputs[rec.id] || rec.monthlyInstallment || 0);
    if (!Number.isFinite(raw) || raw <= 0) return;
    const next = Math.min(rec.totalAmount, rec.paidAmount + raw);
    await onRecordPayment(rec.id, next);
    setPayInputs((prev) => ({ ...prev, [rec.id]: '' }));
  };

  const kindLabel = (k: DebtKind) =>
    k === 'owed_by_me' ? d.owedByMe[lang] : d.owedToMe[lang];

  const dueAlerts = useMemo(() => {
    const overdue = visibleDebts.filter(
      (r) => r.totalAmount > r.paidAmount && r.dueDate < today
    );
    const soon = visibleDebts.filter(
      (r) => r.totalAmount > r.paidAmount && r.dueDate >= today && r.dueDate <= soonDate
    );
    return { overdue, soon };
  }, [visibleDebts, today, soonDate]);

  const buildReminderMessage = (rec: DebtRecord, msgLang: Lang): string => {
    const rem = Math.max(0, rec.totalAmount - rec.paidAmount);
    const formattedAmt = formatMoney(rem, settings.currency);
    const formattedDue = formatArabicDate(rec.dueDate, msgLang);
    if (msgLang === 'fr') {
      return `Bonjour ${rec.personName}, j'espère que vous allez bien. Petit rappel amical concernant "${rec.title}" d'un montant restant de ${formattedAmt} (échéance : ${formattedDue}). Merci beaucoup et bonne journée !`;
    }
    if (msgLang === 'en') {
      return `Hello ${rec.personName}, hope you're doing well! Just a gentle reminder about "${rec.title}" with a remaining balance of ${formattedAmt} (due: ${formattedDue}). Thank you and have a great day!`;
    }
    return `مرحباً ${rec.personName}، أتمنى أن تكون بخير. تذكير لطيف بخصوص «${rec.title}» بمبلغ متبقٍ قدره ${formattedAmt} (موعد السداد: ${formattedDue}). شكراً جزيلاً لك!`;
  };

  const getWhatsAppHref = (rec: DebtRecord): string => {
    const msg = buildReminderMessage(rec, remindLang);
    const cleanPhone = remindPhone.replace(/[^\d]/g, '');
    const base = cleanPhone ? `https://wa.me/${cleanPhone}` : 'https://wa.me/';
    return `${base}?text=${encodeURIComponent(msg)}`;
  };

  const handleCopyReminder = async (rec: DebtRecord) => {
    try {
      await navigator.clipboard.writeText(buildReminderMessage(rec, remindLang));
      onNotify?.(rm.copiedToast[lang]);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6">
      {(dueAlerts.overdue.length > 0 || dueAlerts.soon.length > 0) && (
        <section className="rounded-2xl border border-amber-300 dark:border-amber-800/70 bg-gradient-to-r from-amber-50 via-orange-50/70 to-rose-50/60 dark:from-amber-950/45 dark:via-orange-950/35 dark:to-rose-950/30 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-amber-950 dark:text-amber-100">
                {rm.alertTitle[lang]}
              </p>
              <p className="text-amber-800 dark:text-amber-300 font-medium">
                {dueAlerts.overdue.length > 0 && (
                  <span className="text-rose-700 dark:text-rose-300 font-semibold me-2">
                    {dueAlerts.overdue.length} {rm.overdueCount[lang]}
                  </span>
                )}
                {dueAlerts.soon.length > 0 && (
                  <span>
                    {dueAlerts.soon.length} {rm.soonCount[lang]}
                  </span>
                )}
              </p>
            </div>
          </div>
          {dueAlerts.overdue.concat(dueAlerts.soon).find((r) => r.kind === 'owed_to_me') && (
            <button
              type="button"
              onClick={() => {
                const target = dueAlerts.overdue.concat(dueAlerts.soon).find((r) => r.kind === 'owed_to_me');
                if (target) {
                  setRemindLang(lang);
                  setRemindPhone('');
                  setRemindTarget(target);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {rm.whatsappBtn[lang]}
            </button>
          )}
        </section>
      )}

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-rose-200 dark:border-rose-800/70 bg-gradient-to-br from-rose-50 via-white to-red-50/70 dark:from-rose-950/50 dark:via-slate-900 dark:to-red-950/30 p-6 shadow-sm">
          <p className="text-xs font-semibold text-rose-700 dark:text-rose-300 mb-2">{d.owedByMe[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold text-rose-700 dark:text-rose-300 tracking-tight">
            {formatMoney(summary.owedByMe, settings.currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-gradient-to-br from-emerald-50 via-white to-teal-50/70 dark:from-emerald-950/50 dark:via-slate-900 dark:to-teal-950/30 p-6 shadow-sm">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 mb-2">{d.owedToMe[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold text-emerald-700 dark:text-emerald-300 tracking-tight">
            {formatMoney(summary.owedToMe, settings.currency)}
          </p>
        </div>
        <div className="rounded-2xl bg-gradient-to-br from-indigo-700 to-teal-700 text-white p-6 shadow-lg shadow-indigo-900/15">
          <p className="text-xs font-semibold text-indigo-100 mb-2">{d.netPosition[lang]}</p>
          <p className="font-mono-nums text-3xl font-bold tracking-tight text-white">
            {formatMoney(summary.net, settings.currency)}
          </p>
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
          {(['all', ...DEBT_KINDS] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterKind(k)}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                filterKind === k
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {k === 'all' ? cm.all[lang] : kindLabel(k)}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {d.addRecord[lang]}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSave}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
            {editingId ? d.editRecord[lang] : d.addRecord[lang]}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.kind[lang]}
              </label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as DebtKind)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                {DEBT_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {kindLabel(k)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.person[lang]}
              </label>
              <input
                type="text"
                value={personName}
                onChange={(e) => setPersonName(e.target.value)}
                maxLength={80}
                required
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.titleField[lang]}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                required
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.totalAmount[lang]} ({settings.currency})
              </label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={totalAmount}
                onChange={(e) => setTotalAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.paidAmount[lang]}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.monthlyInstallment[lang]}
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={monthlyInstallment}
                onChange={(e) => setMonthlyInstallment(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {d.dueDate[lang]}
              </label>
              <input
                type="date"
                required
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              {UI_COPY.modals.notes[lang]}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={400}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {cm.cancel[lang]}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
            >
              {saving ? cm.saving[lang] : cm.save[lang]}
            </button>
          </div>
        </form>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <p className="text-sm text-slate-500 dark:text-slate-400">{d.empty[lang]}</p>
        </div>
      ) : (
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {filtered.map((rec) => {
            const remaining = Math.max(0, rec.totalAmount - rec.paidAmount);
            const pct = rec.totalAmount > 0 ? Math.min(100, (rec.paidAmount / rec.totalAmount) * 100) : 0;
            const isSettled = remaining === 0;
            const isOverdue = !isSettled && rec.dueDate < today;
            const isDueSoon = !isSettled && !isOverdue && rec.dueDate <= soonDate;
            const barColor = rec.kind === 'owed_by_me' ? 'bg-red-600' : 'bg-emerald-600';

            return (
              <div
                key={rec.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {kindLabel(rec.kind)} · {rec.personName}
                    </p>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
                      {rec.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEdit(rec)}
                      aria-label={cm.edit[lang]}
                      className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDebt(rec.id)}
                      aria-label={cm.delete[lang]}
                      className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between text-xs font-mono-nums mb-1.5">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatMoney(rec.paidAmount, settings.currency)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {Math.round(pct)}% · {formatMoney(rec.totalAmount, settings.currency)}
                    </span>
                  </div>
                  <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${isSettled ? 'bg-emerald-600' : barColor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span
                    className={
                      isSettled
                        ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                        : isOverdue
                          ? 'text-red-600 dark:text-red-400 font-medium'
                          : isDueSoon
                            ? 'text-amber-600 dark:text-amber-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                    }
                  >
                    {isSettled
                      ? d.settled[lang]
                      : `${d.dueDate[lang]}: ${formatArabicDate(rec.dueDate, lang)}${
                          isOverdue ? ` (${d.overdue[lang]})` : isDueSoon ? ` (${d.dueSoon[lang]})` : ''
                        }`}
                  </span>
                  {!isSettled && (
                    <span className="text-slate-600 dark:text-slate-300 font-mono-nums">
                      {d.remaining[lang]}: {formatMoney(remaining, settings.currency)}
                    </span>
                  )}
                </div>

                {rec.notes && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{rec.notes}</p>
                )}

                {!isSettled && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={payInputs[rec.id] ?? ''}
                      onChange={(e) =>
                        setPayInputs((prev) => ({ ...prev, [rec.id]: e.target.value }))
                      }
                      placeholder={
                        rec.monthlyInstallment > 0
                          ? String(rec.monthlyInstallment)
                          : d.payPlaceholder[lang]
                      }
                      className="flex-1 min-w-[100px] px-3 py-1.5 text-xs font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => handleQuickPay(rec)}
                      className="px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 cursor-pointer whitespace-nowrap"
                    >
                      {d.recordPay[lang]}
                    </button>
                    {rec.kind === 'owed_to_me' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRemindLang(lang);
                          setRemindPhone('');
                          setRemindTarget(rec);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {rm.whatsappBtn[lang]}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      <ModalShell
        open={Boolean(remindTarget)}
        onClose={() => setRemindTarget(null)}
        title={rm.modalTitle[lang]}
        closeLabel={cm.close[lang]}
      >
        {remindTarget && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {rm.phoneLabel[lang]}
              </label>
              <input
                type="tel"
                value={remindPhone}
                onChange={(e) => setRemindPhone(e.target.value)}
                placeholder="+225 07 XX XX XX XX"
                dir="ltr"
                className="w-full px-3.5 py-2 text-sm font-mono-nums rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {rm.msgLang[lang]}
              </span>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 text-xs">
                {(['ar', 'fr', 'en'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setRemindLang(l)}
                    className={`px-2.5 py-1 rounded-md font-semibold uppercase cursor-pointer ${
                      remindLang === l
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {rm.previewLabel[lang]}
              </label>
              <div
                dir={remindLang === 'ar' ? 'rtl' : 'ltr'}
                className="rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 p-3.5 text-xs leading-relaxed text-slate-900 dark:text-slate-100"
              >
                {buildReminderMessage(remindTarget, remindLang)}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => void handleCopyReminder(remindTarget)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {rm.copyBtn[lang]}
              </button>
              <a
                href={getWhatsAppHref(remindTarget)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                {rm.openWhatsapp[lang]}
              </a>
            </div>
          </div>
        )}
      </ModalShell>

      <DebtPayoffEngineCard lang={lang} settings={settings} debts={visibleDebts} />
    </div>
  );
}

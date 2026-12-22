import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  FileText,
  MessageCircle,
} from 'lucide-react';
import type { CurrencyCode } from '../types';
import { formatMoney, getMonthLabel } from '../lib/formatters';
import { buildWaMeUrl } from '../lib/whatsappAlerts';
import { UI_COPY, type Lang } from '../i18n/translations';
import { ModalShell } from './Modals';

interface MonthCloseModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  month: string;
  prevMonth: string | null;
  currency: CurrencyCode;
  income: number;
  spent: number;
  remaining: number;
  netWorth: number;
  prevIncome: number | null;
  prevSpent: number | null;
  prevNetWorth: number | null;
  whatsappPhone: string;
  summaryMessage: string;
  onOpenReportsPdf: () => void;
  onNotify: (msg: string) => void;
}

export function MonthCloseModal({
  lang,
  open,
  onClose,
  month,
  prevMonth,
  currency,
  income,
  spent,
  remaining,
  netWorth,
  prevIncome,
  prevSpent,
  prevNetWorth,
  whatsappPhone,
  summaryMessage,
  onOpenReportsPdf,
  onNotify,
}: MonthCloseModalProps) {
  const mc = UI_COPY.monthClose;
  const cm = UI_COPY.common;

  const waUrl =
    buildWaMeUrl(whatsappPhone, summaryMessage) ??
    `https://wa.me/?text=${encodeURIComponent(summaryMessage)}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(summaryMessage);
      onNotify(UI_COPY.whatsapp.copiedToast[lang]);
    } catch {
      onNotify(summaryMessage.slice(0, 80));
    }
  };

  const renderDelta = (curr: number, prev: number | null, invertGood = false) => {
    if (prev === null) return null;
    const diff = curr - prev;
    if (diff === 0) return null;
    const good = invertGood ? diff < 0 : diff > 0;
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-mono-nums font-semibold ${
          good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        {diff > 0 ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
        {diff > 0 ? '+' : ''}
        {formatMoney(diff, currency)}
      </span>
    );
  };

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={`${mc.title[lang]} — ${getMonthLabel(month, lang)}`}
      closeLabel={cm.close[lang]}
    >
      <div className="space-y-4">
        <div className="flex items-center gap-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{mc.savedBanner[lang]}</span>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5">
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {UI_COPY.networth.chartIncome[lang]}
            </p>
            <p className="text-base font-bold font-mono-nums text-slate-900 dark:text-slate-100 mt-1">
              {formatMoney(income, currency)}
            </p>
            {renderDelta(income, prevIncome, false)}
          </div>

          <div className="rounded-xl bg-rose-50/60 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/60 p-3.5">
            <p className="text-[11px] text-rose-700 dark:text-rose-300">
              {UI_COPY.networth.totalSpentMonth[lang]}
            </p>
            <p className="text-base font-bold font-mono-nums text-rose-600 dark:text-rose-400 mt-1">
              {formatMoney(spent, currency)}
            </p>
            {renderDelta(spent, prevSpent, true)}
          </div>

          <div className="rounded-xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5">
            <p className="text-[11px] text-emerald-700 dark:text-emerald-300">
              {UI_COPY.networth.remainingFromIncome[lang]}
            </p>
            <p className="text-base font-bold font-mono-nums text-emerald-700 dark:text-emerald-400 mt-1">
              {formatMoney(remaining, currency)}
            </p>
          </div>

          <div className="rounded-xl bg-teal-600 text-white p-3.5">
            <p className="text-[11px] text-teal-50/85">
              {UI_COPY.networth.chartNetWorth[lang]}
            </p>
            <p className="text-base font-bold font-mono-nums mt-1">
              {formatMoney(netWorth, currency)}
            </p>
            {prevNetWorth !== null && (
              <p className="text-[11px] font-mono-nums text-teal-50/90 mt-0.5">
                {netWorth - prevNetWorth >= 0 ? '+' : ''}
                {formatMoney(netWorth - prevNetWorth, currency)}
                {prevMonth ? ` (${getMonthLabel(prevMonth, lang)})` : ''}
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {mc.previewLabel[lang]}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {UI_COPY.whatsapp.copyBtn[lang]}
            </button>
          </div>
          <pre className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans max-h-40 overflow-y-auto">
            {summaryMessage}
          </pre>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            {mc.sendWhatsapp[lang]}
          </a>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenReportsPdf();
            }}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 text-sm font-semibold cursor-pointer"
          >
            <FileText className="w-4 h-4" />
            {mc.openPdf[lang]}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

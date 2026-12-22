import { useMemo, useState, type ChangeEvent } from 'react';
import { Check, FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LIMITS,
  type CurrencyCode,
  type ExpenseBucket,
  type TransactionItem,
  type TransactionType,
  type WalletAccount,
} from '../types';
import type { TransactionInput } from '../lib/firestoreService';
import { formatMoney, getTodayISO } from '../lib/formatters';
import { UI_COPY, type Lang } from '../i18n/translations';

interface CsvImportModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  currency: CurrencyCode;
  existingTransactions: TransactionItem[];
  wallets: WalletAccount[];
  onImportBatch: (items: TransactionInput[]) => Promise<void>;
  onNotify: (msg: string) => void;
}

interface ParsedRow {
  idx: number;
  date: string;
  title: string;
  amount: number;
  type: TransactionType;
  category: string;
  isDuplicate: boolean;
  selected: boolean;
}

function detectDelimiter(sample: string): string {
  const firstLine = sample.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const commas = (firstLine.match(/,/g) ?? []).length;
  const semis = (firstLine.match(/;/g) ?? []).length;
  const tabs = (firstLine.match(/\t/g) ?? []).length;
  if (tabs >= commas && tabs >= semis && tabs > 0) return '\t';
  if (semis > commas) return ';';
  return ',';
}

function splitCsvLine(line: string, delim: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delim && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseTable(rawText: string): string[][] {
  const clean = rawText.replace(/^\uFEFF/, '').trim();
  if (!clean) return [];
  const delim = detectDelimiter(clean);
  return clean
    .split(/\r?\n/)
    .map((line) => splitCsvLine(line, delim))
    .filter((cols) => cols.some((c) => c.length > 0));
}

function normalizeDate(raw: string): string | null {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const slash = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = slash[3];
    // Assume DD/MM/YYYY when first part > 12 or standard European/Arabic export
    const day = a > 12 ? a : b > 12 ? b : a;
    const month = a > 12 ? b : b > 12 ? a : b;
    return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }
  return null;
}

function parseAmount(raw: string): number {
  const cleaned = raw
    .replace(/[^\d.,-]/g, '')
    .replace(/\s+/g, '');
  if (!cleaned) return 0;
  // Handle European decimal comma vs thousands comma
  let normalized = cleaned;
  if (cleaned.includes(',') && cleaned.includes('.')) {
    normalized =
      cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    normalized =
      parts[parts.length - 1].length === 2
        ? cleaned.replace(',', '.')
        : cleaned.replace(/,/g, '');
  }
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

function inferBucket(type: TransactionType, category: string): ExpenseBucket | 'income' {
  if (type === 'income') return 'income';
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

function guessCol(headers: string[], patterns: RegExp[], fallback: number): number {
  const idx = headers.findIndex((h) => patterns.some((p) => p.test(h.toLowerCase())));
  return idx >= 0 ? idx : fallback;
}

function makeFingerprint(date: string, amount: number, title: string): string {
  return `${date}|${Math.round(Math.abs(amount))}|${title.trim().toLowerCase().replace(/\s+/g, ' ')}`;
}

export function CsvImportModal({
  lang,
  open,
  onClose,
  currency,
  existingTransactions,
  wallets,
  onImportBatch,
  onNotify,
}: CsvImportModalProps) {
  const copy = UI_COPY.csvImport;
  const cm = UI_COPY.common;

  const [rawText, setRawText] = useState('');
  const [table, setTable] = useState<string[][]>([]);
  const [hasHeader, setHasHeader] = useState(true);
  const [dateCol, setDateCol] = useState(0);
  const [titleCol, setTitleCol] = useState(1);
  const [amountCol, setAmountCol] = useState(2);
  const [typeCol, setTypeCol] = useState(-1);
  const [categoryCol, setCategoryCol] = useState(-1);
  const [defaultWalletId, setDefaultWalletId] = useState('');
  const [deselectedIds, setDeselectedIds] = useState<Set<number>>(new Set());
  const [forceSelectedDups, setForceSelectedDups] = useState<Set<number>>(new Set());
  const [importing, setImporting] = useState(false);

  const existingFingerprints = useMemo(() => {
    const set = new Set<string>();
    existingTransactions.forEach((tx) => {
      set.add(makeFingerprint(tx.date, tx.amount, tx.title));
    });
    return set;
  }, [existingTransactions]);

  const applyParsedTable = (text: string) => {
    const rows = parseTable(text);
    setTable(rows);
    setDeselectedIds(new Set());
    setForceSelectedDups(new Set());
    if (rows.length === 0) return;

    const first = rows[0];
    const looksLikeHeader = first.some((cell) =>
      /(date|تاريخ|title|desc|label|libell|وصف|amount|montant|مبلغ|type|نوع|cat|فئة)/i.test(cell)
    );
    setHasHeader(looksLikeHeader);
    if (looksLikeHeader) {
      setDateCol(guessCol(first, [/date/, /تاريخ/], 0));
      setTitleCol(guessCol(first, [/title/, /desc/, /libell/, /label/, /وصف/, /بيان/, /name/], 1));
      setAmountCol(guessCol(first, [/amount/, /montant/, /مبلغ/, /debit/, /sum/, /قيمة/], 2));
      setTypeCol(guessCol(first, [/type/, /نوع/, /kind/], -1));
      setCategoryCol(guessCol(first, [/cat/, /فئة/, /rubrique/], -1));
    } else {
      setDateCol(0);
      setTitleCol(Math.min(1, first.length - 1));
      setAmountCol(Math.min(2, first.length - 1));
      setTypeCol(first.length >= 4 ? 3 : -1);
      setCategoryCol(first.length >= 5 ? 4 : -1);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setRawText(content);
      applyParsedTable(content);
    };
    reader.readAsText(file, 'utf-8');
  };

  const previewRows = useMemo<ParsedRow[]>(() => {
    if (table.length === 0) return [];
    const dataRows = hasHeader ? table.slice(1) : table;
    const parsed: ParsedRow[] = [];

    dataRows.forEach((cols, idx) => {
      const rawAmount = parseAmount(cols[amountCol] ?? '');
      if (rawAmount === 0) return;
      const date = normalizeDate(cols[dateCol] ?? '') ?? getTodayISO();
      const title = (cols[titleCol] ?? '').trim().slice(0, LIMITS.TX_TITLE_MAX);
      if (!title) return;

      const rawType = typeCol >= 0 ? (cols[typeCol] ?? '').toLowerCase() : '';
      const isIncome =
        rawAmount < 0
          ? false
          : /(income|credit|دخل|إيراد|راتب|crédit|revenu|\+)/i.test(rawType);
      const type: TransactionType = isIncome ? 'income' : 'expense';
      const absAmount = Math.abs(rawAmount);

      const rawCat = categoryCol >= 0 ? (cols[categoryCol] ?? '').trim() : '';
      const validCats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
      const category =
        validCats.find((c) => c === rawCat) ??
        (type === 'income' ? INCOME_CATEGORIES[1] : EXPENSE_CATEGORIES[1]);

      const fp = makeFingerprint(date, absAmount, title);
      const isDuplicate = existingFingerprints.has(fp);
      const selected = isDuplicate
        ? forceSelectedDups.has(idx)
        : !deselectedIds.has(idx);

      parsed.push({
        idx,
        date,
        title,
        amount: absAmount,
        type,
        category,
        isDuplicate,
        selected,
      });
    });

    return parsed;
  }, [
    table,
    hasHeader,
    dateCol,
    titleCol,
    amountCol,
    typeCol,
    categoryCol,
    existingFingerprints,
    deselectedIds,
    forceSelectedDups,
  ]);

  if (!open) return null;

  const dupCount = previewRows.filter((r) => r.isDuplicate).length;
  const selectedRows = previewRows.filter((r) => r.selected);

  const toggleRow = (row: ParsedRow) => {
    if (row.isDuplicate) {
      setForceSelectedDups((prev) => {
        const next = new Set(prev);
        if (next.has(row.idx)) next.delete(row.idx);
        else next.add(row.idx);
        return next;
      });
    } else {
      setDeselectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(row.idx)) next.delete(row.idx);
        else next.add(row.idx);
        return next;
      });
    }
  };

  const handleImport = async () => {
    if (selectedRows.length === 0) return;
    setImporting(true);
    try {
      const items: TransactionInput[] = selectedRows.map((row) => ({
        type: row.type,
        title: row.title,
        amount: Math.min(LIMITS.MAX_AMOUNT, row.amount),
        category: row.category,
        bucket: inferBucket(row.type, row.category),
        date: row.date,
        isRecurring: false,
        notes: 'CSV import',
        walletId: defaultWalletId || undefined,
        space: 'personal',
      }));
      await onImportBatch(items);
      onNotify(`${copy.importedToast[lang]} ${items.length}`);
      setRawText('');
      setTable([]);
      onClose();
    } finally {
      setImporting(false);
    }
  };

  const maxCols = table[0]?.length ?? 0;
  const colOptions = Array.from({ length: maxCols }, (_, i) => ({
    idx: i,
    label: hasHeader ? `${table[0][i] || `Col ${i + 1}`}` : `Col ${i + 1}`,
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                {copy.title[lang]}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{copy.subtitle[lang]}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={cm.close[lang]}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5">
              <label className="flex flex-col items-center justify-center gap-2 h-full min-h-[110px] rounded-xl border-2 border-dashed border-teal-300 dark:border-teal-700 bg-teal-50/40 dark:bg-teal-950/20 px-4 py-4 text-center cursor-pointer hover:bg-teal-50/80 dark:hover:bg-teal-950/35 transition-colors">
                <Upload className="w-6 h-6 text-teal-700 dark:text-teal-400" />
                <span className="text-xs font-semibold text-teal-900 dark:text-teal-200">
                  {copy.uploadLabel[lang]}
                </span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            </div>

            <div className="md:col-span-7 space-y-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                {copy.pasteLabel[lang]}
              </label>
              <textarea
                rows={4}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={copy.pastePlaceholder[lang]}
                className="w-full px-3 py-2 text-xs font-mono-nums rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
              />
              <button
                type="button"
                onClick={() => applyParsedTable(rawText)}
                disabled={!rawText.trim()}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-teal-700 hover:opacity-90 disabled:opacity-50 text-white cursor-pointer"
              >
                {copy.parseBtn[lang]}
              </button>
            </div>
          </div>

          {table.length > 0 && (
            <>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {copy.colMapTitle[lang]}
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">{copy.colDate[lang]}</label>
                    <select
                      value={dateCol}
                      onChange={(e) => setDateCol(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      {colOptions.map((c) => (
                        <option key={c.idx} value={c.idx}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">{copy.colTitle[lang]}</label>
                    <select
                      value={titleCol}
                      onChange={(e) => setTitleCol(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      {colOptions.map((c) => (
                        <option key={c.idx} value={c.idx}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">{copy.colAmount[lang]}</label>
                    <select
                      value={amountCol}
                      onChange={(e) => setAmountCol(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      {colOptions.map((c) => (
                        <option key={c.idx} value={c.idx}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">{copy.colType[lang]}</label>
                    <select
                      value={typeCol}
                      onChange={(e) => setTypeCol(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <option value={-1}>{copy.noneOpt[lang]}</option>
                      {colOptions.map((c) => (
                        <option key={c.idx} value={c.idx}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-500 mb-1">{copy.colCategory[lang]}</label>
                    <select
                      value={categoryCol}
                      onChange={(e) => setCategoryCol(Number(e.target.value))}
                      className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <option value={-1}>{copy.noneOpt[lang]}</option>
                      {colOptions.map((c) => (
                        <option key={c.idx} value={c.idx}>{c.label}</option>
                      ))}
                    </select>
                  </div>
                  {wallets.length > 0 && (
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-1">{copy.defaultWalletLabel[lang]}</label>
                      <select
                        value={defaultWalletId}
                        onChange={(e) => setDefaultWalletId(e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                      >
                        <option value="">{UI_COPY.wallets.unassigned[lang]}</option>
                        {wallets.map((w) => (
                          <option key={w.id} value={w.id}>{w.name}</option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {previewRows.length === 0 ? (
                <p className="text-xs text-amber-700 dark:text-amber-400 text-center py-6">
                  {copy.noRowsError[lang]}
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-3 font-mono-nums">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {previewRows.length} {copy.foundRows[lang]}
                      </span>
                      {dupCount > 0 && (
                        <span className="text-amber-700 dark:text-amber-400 font-semibold">
                          {dupCount} {copy.dupCount[lang]}
                        </span>
                      )}
                      <span className="text-teal-700 dark:text-teal-400 font-bold">
                        {selectedRows.length} {copy.selectedCount[lang]}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setDeselectedIds(new Set());
                        setForceSelectedDups(new Set());
                      }}
                      className="text-teal-700 dark:text-teal-400 font-semibold hover:underline cursor-pointer"
                    >
                      {copy.selectAllNew[lang]}
                    </button>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 max-h-64">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-950 sticky top-0 text-slate-500">
                        <tr>
                          <th className="px-3 py-2 text-start w-10">✓</th>
                          <th className="px-3 py-2 text-start">{copy.colDate[lang]}</th>
                          <th className="px-3 py-2 text-start">{copy.colTitle[lang]}</th>
                          <th className="px-3 py-2 text-end">{copy.colAmount[lang]}</th>
                          <th className="px-3 py-2 text-center">—</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {previewRows.slice(0, 100).map((row) => (
                          <tr
                            key={row.idx}
                            onClick={() => toggleRow(row)}
                            className={`cursor-pointer ${
                              row.isDuplicate
                                ? 'bg-amber-50/60 dark:bg-amber-950/20 opacity-80'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                            }`}
                          >
                            <td className="px-3 py-2">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border ${
                                  row.selected
                                    ? 'bg-teal-600 border-teal-600 text-white'
                                    : 'border-slate-300 dark:border-slate-600'
                                }`}
                              >
                                {row.selected && <Check className="w-3 h-3" />}
                              </span>
                            </td>
                            <td className="px-3 py-2 font-mono-nums whitespace-nowrap">{row.date}</td>
                            <td className="px-3 py-2 max-w-[220px] truncate font-medium text-slate-900 dark:text-slate-100">
                              {row.title}
                            </td>
                            <td
                              className={`px-3 py-2 text-end font-mono-nums font-semibold whitespace-nowrap ${
                                row.type === 'income'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {row.type === 'income' ? '+' : '-'}
                              {formatMoney(row.amount, currency)}
                            </td>
                            <td className="px-3 py-2 text-center whitespace-nowrap">
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                  row.isDuplicate
                                    ? 'bg-amber-200/80 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200'
                                    : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                }`}
                              >
                                {row.isDuplicate ? copy.duplicateBadge[lang] : copy.newBadge[lang]}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2.5 bg-slate-50/70 dark:bg-slate-950/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
          >
            {cm.cancel[lang]}
          </button>
          <button
            type="button"
            disabled={importing || selectedRows.length === 0}
            onClick={() => void handleImport()}
            className="px-5 py-2 text-xs font-bold rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white cursor-pointer"
          >
            {importing
              ? copy.importing[lang]
              : `${copy.importBtn[lang]} (${selectedRows.length})`}
          </button>
        </div>
      </div>
    </div>
  );
}

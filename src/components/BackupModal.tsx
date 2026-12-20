import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Loader2,
  Lock,
  Upload,
} from 'lucide-react';
import {
  createEncryptedBackupJson,
  decryptBackupJson,
  downloadTextFile,
  type MizanBackupPayload,
} from '../lib/encryptedBackup';
import type {
  CategoryBudget,
  DebtRecord,
  SavingsGoal,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
  WorkTask,
} from '../types';
import { getTodayISO } from '../lib/formatters';
import { ModalShell } from './Modals';
import { UI_COPY, type Lang } from '../i18n/translations';

interface BackupModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  settings: UserSettings;
  transactions: TransactionItem[];
  budgets: CategoryBudget[];
  wallets: WalletAccount[];
  transfers: WalletTransfer[];
  debts: DebtRecord[];
  goals: SavingsGoal[];
  tasks: WorkTask[];
  onRestoreBackup: (payload: MizanBackupPayload) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function BackupModal({
  lang,
  open,
  onClose,
  settings,
  transactions,
  budgets,
  wallets,
  transfers,
  debts,
  goals,
  tasks,
  onRestoreBackup,
  onNotify,
}: BackupModalProps) {
  const b = UI_COPY.backup;
  const cm = UI_COPY.common;

  const [tab, setTab] = useState<'export' | 'import'>('export');
  const [pass, setPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [fileName, setFileName] = useState('');
  const [preview, setPreview] = useState<MizanBackupPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab('export');
    setPass('');
    setConfirmPass('');
    setFileContent('');
    setFileName('');
    setPreview(null);
    setError(null);
    setBusy(false);
  }, [open]);

  const stripMeta = <T extends { id?: string; ownerId?: string }>(items: T[]) =>
    items.map(({ id: _id, ownerId: _ownerId, ...rest }) => rest);

  const handleExport = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (pass.trim().length < 6) {
      setError(b.passShort[lang]);
      return;
    }
    if (pass !== confirmPass) {
      setError(b.passMismatch[lang]);
      return;
    }
    setBusy(true);
    try {
      const payload: MizanBackupPayload = {
        version: 1,
        exportedAt: new Date().toISOString(),
        currency: settings.currency,
        settings: {
          displayName: settings.displayName,
          currency: settings.currency,
          monthlyIncomeTarget: settings.monthlyIncomeTarget,
          needsPct: settings.needsPct,
          wantsPct: settings.wantsPct,
          savingsPct: settings.savingsPct,
          theme: settings.theme,
        },
        transactions: stripMeta(transactions),
        budgets: stripMeta(budgets),
        wallets: stripMeta(wallets),
        transfers: stripMeta(transfers),
        debts: stripMeta(debts),
        goals: stripMeta(goals),
        tasks: stripMeta(tasks),
      };
      const encrypted = await createEncryptedBackupJson(payload, pass);
      downloadTextFile(`mizan-backup-${getTodayISO()}.mizan.json`, encrypted);
      onNotify(b.exportSuccess[lang]);
      setPass('');
      setConfirmPass('');
    } catch {
      setError(b.passShort[lang]);
    } finally {
      setBusy(false);
    }
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setPreview(null);
    setError(null);
    if (!file) return;
    setFileName(file.name);
    const text = await file.text();
    setFileContent(text);
  };

  const handleDecrypt = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setPreview(null);
    if (!fileContent) {
      setError(b.invalidFile[lang]);
      return;
    }
    setBusy(true);
    try {
      const decoded = await decryptBackupJson(fileContent, pass);
      setPreview(decoded);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      setError(msg === 'INVALID_FILE' ? b.invalidFile[lang] : b.wrongPass[lang]);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      await onRestoreBackup(preview);
      onNotify(b.restoreSuccess[lang]);
      onClose();
    } catch {
      setError(b.wrongPass[lang]);
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600';

  return (
    <ModalShell open={open} onClose={onClose} title={b.title[lang]} closeLabel={cm.close[lang]}>
      <div className="space-y-4">
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {b.subtitle[lang]}
        </p>

        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
          <button
            type="button"
            onClick={() => {
              setTab('export');
              setError(null);
              setPreview(null);
            }}
            className={`py-2 rounded-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              tab === 'export'
                ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Download className="w-3.5 h-3.5" />
            {b.exportTab[lang]}
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('import');
              setError(null);
            }}
            className={`py-2 rounded-lg font-semibold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
              tab === 'import'
                ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-400 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            {b.importTab[lang]}
          </button>
        </div>

        <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 px-3.5 py-2.5 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <span>{b.noteWarning[lang]}</span>
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        {tab === 'export' ? (
          <form onSubmit={handleExport} className="space-y-3.5">
            <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2">
                <p className="font-mono-nums text-base font-bold text-slate-900 dark:text-white">
                  {transactions.length}
                </p>
                <p className="text-slate-500">{UI_COPY.nav.finance[lang]}</p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2">
                <p className="font-mono-nums text-base font-bold text-slate-900 dark:text-white">
                  {wallets.length}
                </p>
                <p className="text-slate-500">{UI_COPY.nav.wallets[lang]}</p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-2">
                <p className="font-mono-nums text-base font-bold text-slate-900 dark:text-white">
                  {debts.length + goals.length}
                </p>
                <p className="text-slate-500">{UI_COPY.nav.goals[lang]}</p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {b.passLabel[lang]}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                required
                minLength={6}
                className={inputCls}
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {b.confirmPassLabel[lang]}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPass}
                onChange={(e) => setConfirmPass(e.target.value)}
                required
                minLength={6}
                className={inputCls}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-md shadow-teal-700/20 cursor-pointer"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {b.downloadBtn[lang]}
            </button>
          </form>
        ) : (
          <div className="space-y-3.5">
            {!preview ? (
              <form onSubmit={handleDecrypt} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {b.pickFileLabel[lang]}
                  </label>
                  <input
                    type="file"
                    accept=".json,application/json"
                    onChange={(e) => void handleFileChange(e)}
                    className="w-full text-xs text-slate-700 dark:text-slate-200 file:me-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:bg-indigo-50 dark:file:bg-indigo-950/60 file:text-indigo-700 dark:file:text-indigo-300 file:font-semibold file:cursor-pointer"
                  />
                  {fileName && (
                    <p className="text-[11px] text-teal-700 dark:text-teal-400 mt-1 font-mono-nums truncate">
                      {fileName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {b.passLabel[lang]}
                  </label>
                  <input
                    type="password"
                    autoComplete="off"
                    value={pass}
                    onChange={(e) => setPass(e.target.value)}
                    required
                    className={inputCls}
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy || !fileContent}
                  className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
                  {b.decryptBtn[lang]}
                </button>
              </form>
            ) : (
              <div className="space-y-4 rounded-2xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/60 dark:bg-emerald-950/25 p-4">
                <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300 text-xs font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  {b.countsSummary[lang]}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-[11px]">
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2 border border-emerald-100 dark:border-emerald-900/50">
                    <p className="font-mono-nums text-base font-bold">{preview.transactions.length}</p>
                    <p className="text-slate-500">TX</p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2 border border-emerald-100 dark:border-emerald-900/50">
                    <p className="font-mono-nums text-base font-bold">{preview.wallets.length}</p>
                    <p className="text-slate-500">Wallets</p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2 border border-emerald-100 dark:border-emerald-900/50">
                    <p className="font-mono-nums text-base font-bold">{preview.debts.length}</p>
                    <p className="text-slate-500">Debts</p>
                  </div>
                  <div className="rounded-lg bg-white dark:bg-slate-900 p-2 border border-emerald-100 dark:border-emerald-900/50">
                    <p className="font-mono-nums text-base font-bold">{preview.goals.length}</p>
                    <p className="text-slate-500">Goals</p>
                  </div>
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
                  >
                    {cm.cancel[lang]}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleConfirmRestore()}
                    className="px-5 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {busy ? b.restoring[lang] : b.restoreBtn[lang]}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </ModalShell>
  );
}

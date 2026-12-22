import { Percent, Split } from 'lucide-react';
import type { CurrencyCode, SavingsGoal, WalletAccount } from '../types';
import { formatMoney } from '../lib/formatters';
import { UI_COPY, type Lang } from '../i18n/translations';

export interface AutoSplitConfig {
  enabled: boolean;
  pct: number;
  targetType: 'goal' | 'savings_tx';
  targetGoalId: string;
  targetWalletId: string;
}

export const DEFAULT_AUTO_SPLIT: AutoSplitConfig = {
  enabled: false,
  pct: 20,
  targetType: 'savings_tx',
  targetGoalId: '',
  targetWalletId: '',
};

export function loadAutoSplitConfig(uid: string): AutoSplitConfig {
  try {
    const raw = window.localStorage.getItem(`mizan_autosplit_${uid}`);
    if (!raw) return DEFAULT_AUTO_SPLIT;
    const parsed = JSON.parse(raw) as Partial<AutoSplitConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      pct:
        typeof parsed.pct === 'number' && Number.isFinite(parsed.pct)
          ? Math.max(1, Math.min(90, Math.round(parsed.pct)))
          : 20,
      targetType: parsed.targetType === 'goal' ? 'goal' : 'savings_tx',
      targetGoalId: typeof parsed.targetGoalId === 'string' ? parsed.targetGoalId : '',
      targetWalletId: typeof parsed.targetWalletId === 'string' ? parsed.targetWalletId : '',
    };
  } catch {
    return DEFAULT_AUTO_SPLIT;
  }
}

export function saveAutoSplitConfig(uid: string, cfg: AutoSplitConfig): void {
  try {
    window.localStorage.setItem(`mizan_autosplit_${uid}`, JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

interface AutoSplitCardProps {
  lang: Lang;
  currency: CurrencyCode;
  goals: SavingsGoal[];
  wallets: WalletAccount[];
  config: AutoSplitConfig;
  onChange: (next: AutoSplitConfig) => void;
  onNotify: (msg: string) => void;
}

export function AutoSplitCard({
  lang,
  currency,
  goals,
  wallets,
  config,
  onChange,
  onNotify,
}: AutoSplitCardProps) {
  const copy = UI_COPY.autoSplit;
  const exampleBase = currency === 'XOF' ? 100000 : 1000;
  const exampleSaved = Math.round((exampleBase * config.pct) / 100);
  const exampleDaily = exampleBase - exampleSaved;

  const update = (patch: Partial<AutoSplitConfig>) => {
    const next = { ...config, ...patch };
    onChange(next);
    onNotify(copy.savedToast[lang]);
  };

  return (
    <section
      className={`rounded-2xl border p-5 sm:p-6 space-y-4 transition-colors ${
        config.enabled
          ? 'border-emerald-300 dark:border-emerald-700/80 bg-gradient-to-br from-emerald-50/75 via-white to-teal-50/50 dark:from-emerald-950/35 dark:via-slate-900 dark:to-teal-950/25'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-center shrink-0">
            <Split className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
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

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={config.enabled}
            onChange={(e) => update({ enabled: e.target.checked })}
            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
          />
          <span>{copy.enabledLabel[lang]}</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            {copy.percentLabel[lang]} ({config.pct}%)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={5}
              max={60}
              step={5}
              value={config.pct}
              onChange={(e) => update({ pct: Number(e.target.value) })}
              className="flex-1 accent-emerald-600 cursor-pointer"
            />
            <span className="inline-flex items-center gap-0.5 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono-nums text-xs font-bold text-slate-900 dark:text-slate-100">
              {config.pct}
              <Percent className="w-3 h-3" />
            </span>
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
            {copy.targetLabel[lang]}
          </label>
          <select
            value={config.targetType}
            onChange={(e) =>
              update({
                targetType: e.target.value === 'goal' ? 'goal' : 'savings_tx',
                targetGoalId:
                  e.target.value === 'goal' && !config.targetGoalId && goals[0]
                    ? goals[0].id
                    : config.targetGoalId,
              })
            }
            className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="savings_tx">{copy.targetSavingsTx[lang]}</option>
            <option value="goal">{copy.targetGoal[lang]}</option>
          </select>
        </div>

        {config.targetType === 'goal' ? (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
              {copy.chooseGoal[lang]}
            </label>
            {goals.length === 0 ? (
              <p className="text-[11px] text-amber-700 dark:text-amber-400 pt-1.5">
                {copy.noGoalsHint[lang]}
              </p>
            ) : (
              <select
                value={config.targetGoalId}
                onChange={(e) => update({ targetGoalId: e.target.value })}
                className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                <option value="">{copy.chooseGoal[lang]}</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        ) : (
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
              {copy.chooseWallet[lang]}
            </label>
            <select
              value={config.targetWalletId}
              onChange={(e) => update({ targetWalletId: e.target.value })}
              className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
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

      <div className="rounded-xl bg-white/80 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="text-slate-600 dark:text-slate-400">
          {copy.previewLabel[lang]}{' '}
          <strong className="font-mono-nums text-slate-900 dark:text-slate-100">
            {formatMoney(exampleBase, currency)}
          </strong>
        </span>
        <div className="flex flex-wrap items-center gap-3 font-mono-nums font-bold">
          <span className="text-emerald-700 dark:text-emerald-400">
            {formatMoney(exampleSaved, currency)} {copy.toSavings[lang]}
          </span>
          <span className="text-teal-700 dark:text-teal-300">
            {formatMoney(exampleDaily, currency)} {copy.toDaily[lang]}
          </span>
        </div>
      </div>
    </section>
  );
}

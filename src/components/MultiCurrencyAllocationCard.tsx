import { useMemo, useState, type FormEvent } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AlertTriangle, CheckCircle2, Globe2, Plus, Trash2 } from 'lucide-react';
import { auth } from '../lib/firebase';
import type {
  AssetItem,
  TransactionItem,
  UserSettings,
  WalletAccount,
  WalletTransfer,
} from '../types';
import {
  convertToTargetCurrency,
  DEFAULT_RATES_TO_XOF,
  FOREIGN_CURRENCY_META,
  loadRatesToXof,
  type ForeignCurrencyCode,
} from '../lib/currencyRates';
import { computeWalletLiveBalances } from './FinanceInsightsPanels';
import { formatMoney } from '../lib/formatters';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

type WealthClass = 'cash' | 'mobile' | 'bank' | 'real_estate' | 'gold' | 'investment' | 'other';

interface ForeignHolding {
  id: string;
  name: string;
  amount: number;
  currency: ForeignCurrencyCode;
  assetClass: WealthClass;
}

interface MultiCurrencyAllocationCardProps {
  lang: Lang;
  settings: UserSettings;
  wallets: WalletAccount[];
  transfers: WalletTransfer[];
  transactions: TransactionItem[];
  assets: AssetItem[];
}

const CURRENCY_OPTIONS = Object.keys(DEFAULT_RATES_TO_XOF) as ForeignCurrencyCode[];
const CLASS_OPTIONS: WealthClass[] = [
  'cash',
  'mobile',
  'bank',
  'real_estate',
  'gold',
  'investment',
  'other',
];

const CLASS_COLORS: Record<WealthClass, string> = {
  cash: '#10b981',
  mobile: '#0d9488',
  bank: '#2563eb',
  real_estate: '#4f46e5',
  gold: '#d97706',
  investment: '#7c3aed',
  other: '#64748b',
};

function getStorageKey(): string {
  const uid = auth.currentUser?.uid ?? 'local';
  return `mizan_fx_holdings_${uid}`;
}

function loadHoldings(): ForeignHolding[] {
  try {
    const raw = window.localStorage.getItem(getStorageKey());
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as ForeignHolding[]) : [];
  } catch {
    return [];
  }
}

function saveHoldings(items: ForeignHolding[]): void {
  try {
    window.localStorage.setItem(getStorageKey(), JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function MultiCurrencyAllocationCard({
  lang,
  settings,
  wallets,
  transfers,
  transactions,
  assets,
}: MultiCurrencyAllocationCardProps) {
  const mc = UI_COPY.multiCurrency;
  const dir = LANG_META[lang].dir;

  const [holdings, setHoldings] = useState<ForeignHolding[]>(() => loadHoldings());
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [currency, setCurrency] = useState<ForeignCurrencyCode>('EUR');
  const [assetClass, setAssetClass] = useState<WealthClass>('bank');

  const fxRates = useMemo(() => loadRatesToXof(), []);

  const classLabel = (cls: WealthClass): string => {
    switch (cls) {
      case 'cash':
        return mc.classCash[lang];
      case 'mobile':
        return mc.classMobile[lang];
      case 'bank':
        return mc.classBank[lang];
      case 'real_estate':
        return mc.classRealEstate[lang];
      case 'gold':
        return mc.classGold[lang];
      case 'investment':
        return mc.classInvestment[lang];
      default:
        return mc.classOther[lang];
    }
  };

  const handleAdd = (e: FormEvent) => {
    e.preventDefault();
    const numeric = Number(amount);
    if (!name.trim() || !Number.isFinite(numeric) || numeric <= 0) return;
    const next: ForeignHolding[] = [
      ...holdings,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: name.trim(),
        amount: numeric,
        currency,
        assetClass,
      },
    ];
    setHoldings(next);
    saveHoldings(next);
    setName('');
    setAmount('');
  };

  const handleDelete = (id: string) => {
    const next = holdings.filter((h) => h.id !== id);
    setHoldings(next);
    saveHoldings(next);
  };

  const portfolio = useMemo(() => {
    const totals: Record<WealthClass, number> = {
      cash: 0,
      mobile: 0,
      bank: 0,
      real_estate: 0,
      gold: 0,
      investment: 0,
      other: 0,
    };

    // 1. Live wallet balances
    const liveBalances = computeWalletLiveBalances(wallets, transactions, transfers);
    wallets.forEach((w) => {
      const bal = Math.max(0, liveBalances.get(w.id) ?? 0);
      if (bal <= 0) return;
      if (w.type === 'cash') totals.cash += bal;
      else if (
        w.type === 'wave' ||
        w.type === 'orange_money' ||
        w.type === 'mtn_momo' ||
        w.type === 'moov_money'
      ) {
        totals.mobile += bal;
      } else if (w.type === 'bank') totals.bank += bal;
      else totals.other += bal;
    });

    // 2. Custom physical assets
    assets.forEach((a) => {
      const val = Math.max(0, a.currentValue);
      if (val <= 0) return;
      if (a.category === 'real_estate') totals.real_estate += val;
      else if (a.category === 'gold') totals.gold += val;
      else if (a.category === 'investment') totals.investment += val;
      else totals.other += val;
    });

    // 3. Converted foreign holdings
    let foreignConvertedTotal = 0;
    const enrichedHoldings = holdings.map((h) => {
      const converted = convertToTargetCurrency(h.amount, h.currency, settings.currency, fxRates);
      foreignConvertedTotal += converted;
      totals[h.assetClass] += converted;
      return { ...h, converted };
    });

    const grandTotal = CLASS_OPTIONS.reduce((s, c) => s + totals[c], 0);
    const slices = CLASS_OPTIONS.map((cls) => ({
      cls,
      label: classLabel(cls),
      value: Math.round(totals[cls]),
      pct: grandTotal > 0 ? Math.round((totals[cls] / grandTotal) * 100) : 0,
      color: CLASS_COLORS[cls],
    }))
      .filter((s) => s.value > 0)
      .sort((a, b) => b.value - a.value);

    const topSlice = slices[0] ?? null;
    const isConcentrated = topSlice !== null && topSlice.pct > 65;

    return { enrichedHoldings, foreignConvertedTotal, grandTotal, slices, topSlice, isConcentrated };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings, wallets, transfers, transactions, assets, settings.currency, fxRates, lang]);

  return (
    <section
      dir={dir}
      className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-slate-900/95 p-5 sm:p-6 shadow-sm space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-600 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
            <Globe2 className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-50">
              {mc.title[lang]}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {mc.subtitle[lang]}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 px-3.5 py-2 text-end">
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
            {mc.totalConverted[lang]}
          </p>
          <p className="font-mono-nums text-base font-extrabold text-emerald-900 dark:text-emerald-100 privacy-blur">
            {formatMoney(portfolio.foreignConvertedTotal, settings.currency)}
          </p>
        </div>
      </div>

      {/* Risk Alert */}
      {portfolio.grandTotal > 0 && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center gap-2.5 ${
            portfolio.isConcentrated
              ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
              : 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/60 dark:bg-emerald-950/25 text-emerald-800 dark:text-emerald-300'
          }`}
        >
          {portfolio.isConcentrated ? (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {mc.riskWarning[lang]} {portfolio.topSlice?.label} ({portfolio.topSlice?.pct}%)
              </span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{mc.riskBalanced[lang]}</span>
            </>
          )}
        </div>
      )}

      {/* Add Holding Form */}
      <form
        onSubmit={handleAdd}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 rounded-2xl border border-slate-200/70 dark:border-slate-800/70 bg-slate-50/60 dark:bg-slate-950/40 p-3.5"
      >
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={mc.namePlaceholder[lang]}
          className="lg:col-span-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
          required
        />
        <input
          type="number"
          step="any"
          min="0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder={mc.amountLabel[lang]}
          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono-nums text-slate-900 dark:text-slate-100"
          required
        />
        <div className="flex gap-2">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as ForeignCurrencyCode)}
            aria-label={mc.currencyLabel[lang]}
            className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {CURRENCY_OPTIONS.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
          <select
            value={assetClass}
            onChange={(e) => setAssetClass(e.target.value as WealthClass)}
            aria-label={mc.classLabel[lang]}
            className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100"
          >
            {CLASS_OPTIONS.map((cls) => (
              <option key={cls} value={cls}>
                {classLabel(cls)}
              </option>
            ))}
          </select>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-2 text-xs font-bold shadow-sm cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          {mc.addHolding[lang]}
        </button>
      </form>

      {/* Holdings List */}
      {portfolio.enrichedHoldings.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">{mc.emptyForeign[lang]}</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {portfolio.enrichedHoldings.map((h) => (
            <div
              key={h.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {h.name}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {h.amount.toLocaleString('en-US')} {FOREIGN_CURRENCY_META[h.currency]?.symbol ?? h.currency}{' '}
                  · {classLabel(h.assetClass)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="font-mono-nums font-bold text-emerald-700 dark:text-emerald-300 privacy-blur">
                  {formatMoney(h.converted, settings.currency)}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(h.id)}
                  className="p-1 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  aria-label="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Allocation PieChart & Bars */}
      {portfolio.slices.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center pt-2">
          <div className="lg:col-span-5 h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={portfolio.slices}
                  dataKey="value"
                  nameKey="label"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {portfolio.slices.map((s) => (
                    <Cell key={s.cls} fill={s.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: unknown) => {
                    const n = Array.isArray(value) ? Number(value[0] ?? 0) : Number(value ?? 0);
                    return [formatMoney(n, settings.currency), mc.allocationTitle[lang]];
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-7 space-y-2.5">
            <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
              {mc.allocationTitle[lang]}
            </h3>
            {portfolio.slices.map((s) => (
              <div key={s.cls} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-100">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    {s.label}
                  </span>
                  <span className="font-mono-nums text-slate-600 dark:text-slate-300 privacy-blur">
                    {formatMoney(s.value, settings.currency)}{' '}
                    <strong className="text-slate-900 dark:text-slate-100">({s.pct}%)</strong>
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${s.pct}%`, backgroundColor: s.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

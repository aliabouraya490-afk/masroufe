import { useMemo, useState, type FormEvent } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookmarkCheck,
  Briefcase,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Home,
  Layers,
  Lock,
  MessageSquareText,
  Mic,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  User,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  LIMITS,
  type BudgetBucket,
  type BudgetSpace,
  type CategoryBudget,
  type ExpenseBucket,
  type SavingsGoal,
  type TransactionItem,
  type UserSettings,
  type WalletAccount,
  type WalletTransfer,
} from '../types';
import {
  exportTransactionsCSV,
  formatArabicDate,
  formatMoney,
  getCurrentMonthPrefix,
  getMonthLabel,
  getTodayISO,
  shiftDateISO,
} from '../lib/formatters';
import {
  convertToTargetCurrency,
  DEFAULT_RATES_TO_XOF,
  FOREIGN_CURRENCY_META,
  loadRatesToXof,
  saveRatesToXof,
  type ForeignCurrencyCode,
} from '../lib/currencyRates';
import type { TransactionInput } from '../lib/firestoreService';
import { matchSmartRule, type SmartRule } from '../lib/smartRules';
import { computeDailyRecovery } from '../lib/dailyRecovery';
import {
  BUCKET_TR,
  LANG_META,
  translateCategory,
  UI_COPY,
  type Lang,
} from '../i18n/translations';
import { SmartRulesModal } from './SmartRulesModal';
import { RecurringCarryoverBanner } from './RecurringCarryoverBanner';
import {
  computeUpcomingBills,
  MoMComparisonStrip,
  NoSpendStreakCard,
  SmallLeaksDetector,
  UpcomingBillsAlert,
} from './FinanceInsightsPanels';
import { ShoppingPlannerCard } from './ShoppingPlannerCard';
import { HeatmapCalendarCard } from './HeatmapCalendarCard';
import { WeeklyReviewCard } from './WeeklyReviewCard';
import { AutoSplitCard, type AutoSplitConfig } from './AutoSplitCard';
import { EndOfDayCheckInCard } from './EndOfDayCheckInCard';

interface FinanceViewProps {
  lang: Lang;
  settings: UserSettings;
  transactions: TransactionItem[];
  budgets: CategoryBudget[];
  wallets: WalletAccount[];
  goals?: SavingsGoal[];
  onQuickAdd: (input: TransactionInput) => Promise<void>;
  onOpenNew: () => void;
  onOpenScanner: () => void;
  onOpenVoice: () => void;
  onOpenSMS: () => void;
  onOpenCsvImport?: () => void;
  onEdit: (tx: TransactionItem) => void;
  onDelete: (txId: string) => Promise<void>;
  onDeleteDay: (dateISO: string, txIds: string[]) => Promise<void>;
  onNotify: (message: string) => void;
  onUpsertBudget: (
    category: string,
    monthlyLimit: number,
    bucket: ExpenseBucket,
    existingId?: string
  ) => Promise<void>;
  onDeleteBudget: (budgetId: string) => Promise<void>;
  onOpenSettings: () => void;
  smartRules?: SmartRule[];
  onSaveSmartRules?: (next: SmartRule[]) => void;
  onCarryOverRecurring?: (items: TransactionInput[]) => Promise<void>;
  autoCarryRecurring?: boolean;
  onToggleAutoCarryRecurring?: (enabled: boolean) => void;
  openBudgetMode?: boolean;
  onToggleOpenBudgetMode?: (open: boolean) => void;
  transfers?: WalletTransfer[];
  whatsappPhone?: string;
  autoSplitConfig?: AutoSplitConfig;
  onSaveAutoSplitConfig?: (next: AutoSplitConfig) => void;
}

const PIE_COLORS = ['#0d9488', '#4f46e5', '#f59e0b', '#e11d48', '#0284c7', '#7c3aed'];

function inferBucket(category: string): ExpenseBucket {
  if (category === 'الادخار والاستثمار' || category === 'سداد التزامات') return 'savings';
  if (category === 'المطاعم والترفيه' || category === 'التسوق والاشتراكات') return 'wants';
  return 'needs';
}

export function FinanceView({
  lang,
  settings,
  transactions,
  budgets,
  wallets,
  goals = [],
  onQuickAdd,
  onOpenNew,
  onOpenScanner,
  onOpenVoice,
  onOpenSMS,
  onOpenCsvImport,
  onEdit,
  onDelete,
  onDeleteDay,
  onNotify,
  onUpsertBudget,
  onDeleteBudget,
  onOpenSettings,
  smartRules = [],
  onSaveSmartRules,
  onCarryOverRecurring,
  autoCarryRecurring = false,
  onToggleAutoCarryRecurring,
  openBudgetMode = true,
  onToggleOpenBudgetMode,
  transfers = [],
  whatsappPhone,
  autoSplitConfig,
  onSaveAutoSplitConfig,
}: FinanceViewProps) {
  const f = UI_COPY.finance;
  const cm = UI_COPY.common;
  const fc = UI_COPY.forecast;
  const dy = UI_COPY.daily;
  const sp = UI_COPY.spaces;
  const cv = UI_COPY.converter;
  const vc = UI_COPY.voice;
  const sw = UI_COPY.sideWork;
  const ob = UI_COPY.openBudget;
  const da = UI_COPY.dailyAlerts;
  const dir = LANG_META[lang].dir;

  const currentMonth = getCurrentMonthPrefix();
  const todayISO = getTodayISO();
  const savedDaysStorageKey = `mizan_saved_days_${settings.ownerId}`;

  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [activeSpace, setActiveSpace] = useState<'all' | BudgetSpace>('all');
  const [activeDay, setActiveDay] = useState<string>(todayISO);
  const [groupByDay, setGroupByDay] = useState<boolean>(true);
  const [savedDays, setSavedDays] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem(savedDaysStorageKey);
      return raw ? (JSON.parse(raw) as Record<string, string>) : {};
    } catch {
      return {};
    }
  });
  const [confirmDeleteDay, setConfirmDeleteDay] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [lockedNoticeDay, setLockedNoticeDay] = useState<string | null>(null);
  const [deletingDay, setDeletingDay] = useState(false);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [bucketFilter, setBucketFilter] = useState<'all' | BudgetBucket>('all');

  const [quickMode, setQuickMode] = useState<'expense' | 'sideWork'>('expense');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickAmount, setQuickAmount] = useState('');
  const [quickCategory, setQuickCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [quickWalletId, setQuickWalletId] = useState<string>('');
  const [quickSpace, setQuickSpace] = useState<BudgetSpace>('personal');
  const [quickSaving, setQuickSaving] = useState(false);

  const switchQuickMode = (mode: 'expense' | 'sideWork') => {
    setQuickMode(mode);
    if (mode === 'sideWork') {
      setQuickCategory(INCOME_CATEGORIES[1]);
      setQuickSpace('work');
    } else {
      setQuickCategory(EXPENSE_CATEGORIES[1]);
      setQuickSpace(activeSpace === 'all' ? 'personal' : activeSpace);
    }
  };

  const [showFx, setShowFx] = useState(false);
  const [fxCurrency, setFxCurrency] = useState<ForeignCurrencyCode>('EUR');
  const [fxAmount, setFxAmount] = useState('');
  const [fxRates, setFxRates] = useState<Record<ForeignCurrencyCode, number>>(() => loadRatesToXof());
  const [showRateEditor, setShowRateEditor] = useState(false);

  const [showCapForm, setShowCapForm] = useState(false);
  const [capCategory, setCapCategory] = useState<string>(EXPENSE_CATEGORIES[1]);
  const [capLimit, setCapLimit] = useState('');
  const [capSaving, setCapSaving] = useState(false);
  const [smartRulesOpen, setSmartRulesOpen] = useState(false);
  const [matchedRuleKw, setMatchedRuleKw] = useState<string | null>(null);
  const carryDismissKey = `mizan_carry_dismiss_${settings.ownerId}_${currentMonth}`;
  const [carryDismissed, setCarryDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(carryDismissKey) === '1';
    } catch {
      return false;
    }
  });

  const handleDismissCarry = () => {
    setCarryDismissed(true);
    try {
      window.localStorage.setItem(carryDismissKey, '1');
    } catch {
      // ignore storage errors
    }
  };

  const handleQuickTitleChange = (val: string) => {
    setQuickTitle(val);
    const rule = matchSmartRule(
      val,
      quickMode === 'sideWork' ? 'income' : 'expense',
      smartRules
    );
    if (rule) {
      setQuickCategory(rule.category);
      setQuickSpace(rule.space);
      if (rule.walletId && wallets.some((w) => w.id === rule.walletId)) {
        setQuickWalletId(rule.walletId);
      }
      setMatchedRuleKw(rule.keyword);
    } else {
      setMatchedRuleKw(null);
    }
  };

  const persistSavedDays = (next: Record<string, string>) => {
    setSavedDays(next);
    try {
      window.localStorage.setItem(savedDaysStorageKey, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveDay = (dateISO: string, dayItems: TransactionItem[], downloadCsv = true) => {
    const next = { ...savedDays, [dateISO]: new Date().toISOString() };
    persistSavedDays(next);
    setConfirmDeleteDay((prev) => (prev === dateISO ? null : prev));
    setLockedNoticeDay(null);
    if (downloadCsv && dayItems.length > 0) {
      exportTransactionsCSV(dayItems, settings.currency, lang, `day-${dateISO}`);
    }
    onNotify(dy.savedToast[lang]);
  };

  const handleUnlockDay = (dateISO: string) => {
    const next = { ...savedDays };
    delete next[dateISO];
    persistSavedDays(next);
    setLockedNoticeDay(null);
    onNotify(dy.unlockedToast[lang]);
  };

  const handleRequestDeleteDay = (dateISO: string, dayItems: TransactionItem[]) => {
    if (dayItems.length === 0) return;
    if (savedDays[dateISO]) {
      setLockedNoticeDay(dateISO);
      setConfirmDeleteDay(null);
      return;
    }
    setLockedNoticeDay(null);
    setConfirmDeleteDay(dateISO);
  };

  const handleConfirmDeleteDay = async (dateISO: string, dayItems: TransactionItem[]) => {
    if (dayItems.length === 0) return;
    setDeletingDay(true);
    try {
      await onDeleteDay(
        dateISO,
        dayItems.map((item) => item.id)
      );
      setConfirmDeleteDay(null);
      setConfirmDeleteAll(false);
    } finally {
      setDeletingDay(false);
    }
  };

  const handleUnlockAndDeleteDay = (dateISO: string, dayItems: TransactionItem[]) => {
    const next = { ...savedDays };
    delete next[dateISO];
    persistSavedDays(next);
    setLockedNoticeDay(null);
    setConfirmDeleteAll(false);
    setConfirmDeleteDay(dateISO);
    if (dayItems.length === 0) {
      setConfirmDeleteDay(null);
    }
  };

  const handleConfirmDeleteAllOpen = async (openIds: string[]) => {
    if (openIds.length === 0) return;
    setDeletingDay(true);
    try {
      await onDeleteDay('all', openIds);
      setConfirmDeleteAll(false);
      setConfirmDeleteDay(null);
    } finally {
      setDeletingDay(false);
    }
  };

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentMonth]);
    if (selectedMonth && selectedMonth !== 'all') set.add(selectedMonth);
    transactions.forEach((t) => {
      if (t.date.length >= 7) set.add(t.date.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [transactions, currentMonth, selectedMonth]);

  const monthTx = useMemo(
    () =>
      selectedMonth === 'all'
        ? transactions
        : transactions.filter((t) => t.date.startsWith(selectedMonth)),
    [transactions, selectedMonth]
  );

  const spaceTotals = useMemo(() => {
    const totals: Record<'all' | BudgetSpace, { spent: number; income: number; count: number }> = {
      all: { spent: 0, income: 0, count: 0 },
      personal: { spent: 0, income: 0, count: 0 },
      family: { spent: 0, income: 0, count: 0 },
      work: { spent: 0, income: 0, count: 0 },
    };
    monthTx.forEach((t) => {
      const s: BudgetSpace = t.space ?? 'personal';
      totals.all.count += 1;
      totals[s].count += 1;
      if (t.type === 'income') {
        totals.all.income += t.amount;
        totals[s].income += t.amount;
      } else {
        totals.all.spent += t.amount;
        totals[s].spent += t.amount;
      }
    });
    return totals;
  }, [monthTx]);

  const periodTx = useMemo(
    () =>
      activeSpace === 'all'
        ? monthTx
        : monthTx.filter((t) => (t.space ?? 'personal') === activeSpace),
    [monthTx, activeSpace]
  );

  const fxConverted = useMemo(
    () => convertToTargetCurrency(Number(fxAmount), fxCurrency, settings.currency, fxRates),
    [fxAmount, fxCurrency, settings.currency, fxRates]
  );

  const periodIncome = periodTx
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const salaryIncome = periodTx
    .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
    .reduce((s, t) => s + t.amount, 0);
  const extraWorkIncome = periodTx
    .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
    .reduce((s, t) => s + t.amount, 0);
  const periodExpenses = periodTx
    .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
    .reduce((s, t) => s + t.amount, 0);
  const periodSavings = periodTx
    .filter((t) => t.type === 'expense' && t.bucket === 'savings')
    .reduce((s, t) => s + t.amount, 0);
  const baseMonthly =
    salaryIncome > 0
      ? salaryIncome
      : selectedMonth === 'all'
        ? 0
        : settings.monthlyIncomeTarget || 0;
  const totalAvailableIncome =
    activeSpace === 'all' ? baseMonthly + extraWorkIncome : periodIncome;
  const referenceBase = totalAvailableIncome > 0 ? totalAvailableIncome : 1;
  const remainingCash = totalAvailableIncome - periodExpenses - periodSavings;

  const bucketActuals = useMemo(() => {
    const needs = periodTx
      .filter((t) => t.type === 'expense' && t.bucket === 'needs')
      .reduce((s, t) => s + t.amount, 0);
    const wants = periodTx
      .filter((t) => t.type === 'expense' && t.bucket === 'wants')
      .reduce((s, t) => s + t.amount, 0);
    const savings = periodTx
      .filter((t) => t.type === 'expense' && t.bucket === 'savings')
      .reduce((s, t) => s + t.amount, 0);
    return { needs, wants, savings };
  }, [periodTx]);

  const bucketRows = [
    {
      key: 'needs',
      label: BUCKET_TR.needs[lang],
      targetPct: settings.needsPct,
      targetAmt: (referenceBase * settings.needsPct) / 100,
      actualAmt: bucketActuals.needs,
      barColor: 'bg-gradient-to-r from-indigo-600 to-blue-500',
    },
    {
      key: 'wants',
      label: BUCKET_TR.wants[lang],
      targetPct: settings.wantsPct,
      targetAmt: (referenceBase * settings.wantsPct) / 100,
      actualAmt: bucketActuals.wants,
      barColor: 'bg-gradient-to-r from-amber-500 to-orange-500',
    },
    {
      key: 'savings',
      label: BUCKET_TR.savings[lang],
      targetPct: settings.savingsPct,
      targetAmt: (referenceBase * settings.savingsPct) / 100,
      actualAmt: bucketActuals.savings,
      barColor: 'bg-gradient-to-r from-emerald-500 to-teal-600',
    },
  ];

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    periodTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => {
        map.set(t.category, (map.get(t.category) ?? 0) + t.amount);
      });
    return map;
  }, [periodTx]);

  const categoryBreakdown = useMemo(() => {
    return Array.from(categoryTotals.entries())
      .map(([raw, value]) => ({ name: translateCategory(raw, lang), value: Math.round(value) }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6);
  }, [categoryTotals, lang]);

  const walletNameMap = useMemo(() => {
    const map = new Map<string, string>();
    wallets.forEach((w) => map.set(w.id, w.name));
    return map;
  }, [wallets]);

  const forecast = useMemo(() => {
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysLeft = Math.max(1, daysInMonth - dayOfMonth + 1);
    const totalSpent = periodExpenses + periodSavings;
    const dailyPace = periodExpenses / dayOfMonth;
    const projectedSpend = dailyPace * daysInMonth;
    const projectedBalance = referenceBase - projectedSpend - periodSavings;
    const safeDaily = remainingCash > 0 ? remainingCash / daysLeft : 0;
    const todaySpent = transactions
      .filter((t) => t.date === todayISO && t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);
    // Remaining available for today = safeDaily computed before today's spend
    const dailyBudgetBeforeToday =
      remainingCash + todaySpent > 0 ? (remainingCash + todaySpent) / daysLeft : 0;
    const todayPct =
      dailyBudgetBeforeToday > 0
        ? (todaySpent / dailyBudgetBeforeToday) * 100
        : todaySpent > 0
          ? 100
          : 0;
    const leftForToday = dailyBudgetBeforeToday - todaySpent;
    return {
      daysLeft,
      dailyPace,
      projectedSpend,
      projectedBalance,
      safeDaily,
      totalSpent,
      todaySpent,
      dailyBudgetBeforeToday,
      todayPct,
      leftForToday,
    };
  }, [periodExpenses, periodSavings, referenceBase, remainingCash, transactions, todayISO]);

  const dailyRecovery = useMemo(
    () =>
      computeDailyRecovery({
        transactions,
        settings,
        monthPrefix: currentMonth,
        todayISO,
      }),
    [transactions, settings, currentMonth, todayISO]
  );

  const upcomingBills = useMemo(
    () => computeUpcomingBills(transactions, wallets, transfers, currentMonth),
    [transactions, wallets, transfers, currentMonth]
  );

  const handlePrefillRecoverySideWork = (amount: number) => {
    const rounded = Math.max(1, Math.ceil(amount));
    switchQuickMode('sideWork');
    setQuickAmount(String(rounded));
    if (!quickTitle.trim()) {
      setQuickTitle(
        lang === 'en'
          ? 'Side income recovery'
          : lang === 'fr'
            ? 'Revenu extra (équilibre)'
            : 'عمل خاص لتعويض التجاوز'
      );
    }
    onNotify(da.prefillAppliedToast[lang]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const alertBudgets = useMemo(
    () =>
      openBudgetMode
        ? []
        : budgets
            .map((b) => {
              const spent = categoryTotals.get(b.category) ?? 0;
              const pct = b.monthlyLimit > 0 ? (spent / b.monthlyLimit) * 100 : 0;
              return { ...b, spent, pct };
            })
            .filter((b) => b.pct >= 80)
            .sort((a, b) => b.pct - a.pct),
    [budgets, categoryTotals, openBudgetMode]
  );

  const openCategoryCards = useMemo(() => {
    const seen = new Set<string>();
    const items: Array<{ category: string; spent: number; count: number; budgetId?: string; cap?: number }> = [];
    const counts = new Map<string, number>();
    periodTx
      .filter((t) => t.type === 'expense')
      .forEach((t) => counts.set(t.category, (counts.get(t.category) ?? 0) + 1));

    const budgetByCat = new Map<string, CategoryBudget>();
    budgets.forEach((b) => budgetByCat.set(b.category, b));

    categoryTotals.forEach((spent, category) => {
      seen.add(category);
      const b = budgetByCat.get(category);
      items.push({
        category,
        spent,
        count: counts.get(category) ?? 0,
        budgetId: b?.id,
        cap: b?.monthlyLimit,
      });
    });

    budgets.forEach((b) => {
      if (seen.has(b.category)) return;
      items.push({
        category: b.category,
        spent: 0,
        count: 0,
        budgetId: b.id,
        cap: b.monthlyLimit,
      });
    });

    return items.sort((a, b) => b.spent - a.spent);
  }, [budgets, categoryTotals, periodTx]);

  const maxCategorySpend = useMemo(
    () => openCategoryCards.reduce((m, c) => Math.max(m, c.spent), 0),
    [openCategoryCards]
  );

  const handleClearAllCaps = async () => {
    for (const b of budgets) {
      await onDeleteBudget(b.id);
    }
    if (budgets.length > 0) {
      onNotify(ob.toastClearedCaps[lang]);
    }
  };

  const recurringTx = useMemo(
    () => transactions.filter((t) => t.type === 'expense' && t.isRecurring),
    [transactions]
  );
  const recurringTotal = recurringTx.reduce((s, t) => s + t.amount, 0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return periodTx.filter((tx) => {
      if (typeFilter !== 'all' && tx.type !== typeFilter) return false;
      if (bucketFilter !== 'all' && tx.bucket !== bucketFilter) return false;
      if (
        q &&
        !tx.title.toLowerCase().includes(q) &&
        !tx.category.toLowerCase().includes(q) &&
        !translateCategory(tx.category, lang).toLowerCase().includes(q) &&
        !(tx.notes || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [periodTx, search, typeFilter, bucketFilter, lang]);

  const activeDayTx = useMemo(
    () => transactions.filter((t) => t.date === activeDay),
    [transactions, activeDay]
  );

  const activeDayIncome = activeDayTx
    .filter((t) => t.type === 'income')
    .reduce((s, t) => s + t.amount, 0);
  const activeDayExpense = activeDayTx
    .filter((t) => t.type === 'expense')
    .reduce((s, t) => s + t.amount, 0);
  const activeDaySaved = Boolean(savedDays[activeDay]);

  const groupedByDay = useMemo(() => {
    const map = new Map<string, TransactionItem[]>();
    filtered.forEach((tx) => {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, items]) => ({
        date,
        items,
        income: items.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0),
        expense: items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        isSaved: Boolean(savedDays[date]),
      }));
  }, [filtered, savedDays]);

  const allRecordedDays = useMemo(() => {
    const map = new Map<string, TransactionItem[]>();
    transactions.forEach((tx) => {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    });
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, items]) => ({
        date,
        items,
        expense: items.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0),
        isSaved: Boolean(savedDays[date]),
      }));
  }, [transactions, savedDays]);

  const openDaysSummary = useMemo(() => {
    const openDays = allRecordedDays.filter((d) => !d.isSaved);
    const ids = openDays.flatMap((d) => d.items.map((item) => item.id));
    return { dayCount: openDays.length, ids };
  }, [allRecordedDays]);

  const pendingDeleteDayObj = confirmDeleteDay
    ? allRecordedDays.find((d) => d.date === confirmDeleteDay) ?? null
    : null;

  const handleQuickSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const num = Number(quickAmount);
    if (!quickTitle.trim() || !Number.isFinite(num) || num <= 0 || num > LIMITS.MAX_AMOUNT) return;
    setQuickSaving(true);
    try {
      const fxNote =
        showFx && Number(fxAmount) > 0 && fxCurrency !== settings.currency
          ? `≈ ${fxAmount} ${fxCurrency}`
          : '';
      const isSideWork = quickMode === 'sideWork';
      await onQuickAdd({
        type: isSideWork ? 'income' : 'expense',
        title: quickTitle.trim(),
        amount: num,
        category: quickCategory,
        bucket: isSideWork ? 'income' : inferBucket(quickCategory),
        date: activeDay,
        isRecurring: false,
        notes: fxNote,
        walletId: quickWalletId || undefined,
        space: quickSpace,
      });
      setQuickTitle('');
      setQuickAmount('');
      setFxAmount('');
    } finally {
      setQuickSaving(false);
    }
  };

  const renderSpaceBadge = (txSpace?: BudgetSpace) => {
    const s: BudgetSpace = txSpace ?? 'personal';
    const styles: Record<BudgetSpace, string> = {
      personal: 'bg-sky-50 text-sky-700 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/60',
      family: 'bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60',
      work: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60',
    };
    return (
      <span className={`inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold ${styles[s]}`}>
        {sp[s][lang]}
      </span>
    );
  };

  const handleSaveCap = async (e: FormEvent) => {
    e.preventDefault();
    const limitVal = Number(capLimit);
    if (!Number.isFinite(limitVal) || limitVal <= 0 || limitVal > LIMITS.MAX_AMOUNT) return;
    setCapSaving(true);
    try {
      const existing = budgets.find((b) => b.category === capCategory);
      await onUpsertBudget(capCategory, limitVal, inferBucket(capCategory), existing?.id);
      setCapLimit('');
      setShowCapForm(false);
    } finally {
      setCapSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {selectedMonth === currentMonth && !carryDismissed && onCarryOverRecurring && (
        <RecurringCarryoverBanner
          lang={lang}
          settings={settings}
          transactions={transactions}
          currentMonth={currentMonth}
          autoCarryEnabled={autoCarryRecurring}
          onToggleAutoCarry={(en) => onToggleAutoCarryRecurring?.(en)}
          onCarryOver={onCarryOverRecurring}
          onDismissForMonth={handleDismissCarry}
        />
      )}

      {selectedMonth === currentMonth && upcomingBills.length > 0 && (
        <UpcomingBillsAlert
          lang={lang}
          currency={settings.currency}
          bills={upcomingBills}
          whatsappPhone={whatsappPhone}
          onPayBill={onQuickAdd}
          onNotify={onNotify}
        />
      )}

      {selectedMonth === currentMonth && (
        <EndOfDayCheckInCard
          lang={lang}
          uid={settings.ownerId}
          currency={settings.currency}
          todayTransactions={transactions.filter((t) => t.date === todayISO)}
          safeDailyLimitBeforeToday={dailyRecovery.dailyBudgetBeforeToday}
          isTodayLocked={Boolean(savedDays[todayISO])}
          whatsappPhone={whatsappPhone}
          onAddMissedExpense={() => {
            setActiveDay(todayISO);
            onOpenNew();
          }}
          onCloseToday={() =>
            handleSaveDay(
              todayISO,
              transactions.filter((t) => t.date === todayISO),
              true
            )
          }
        />
      )}

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'all' as const,
              label: sp.all[lang],
              Icon: Layers,
              activeCls:
                'bg-gradient-to-br from-slate-900 to-teal-900 text-white border-teal-500/70 shadow-md shadow-teal-900/20',
              idleCls:
                'bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 border-slate-200/80 dark:border-slate-800 hover:border-teal-400',
              iconCls: 'bg-teal-500/20 text-teal-600 dark:text-teal-300',
            },
            {
              key: 'personal' as const,
              label: sp.personal[lang],
              Icon: User,
              activeCls:
                'bg-gradient-to-br from-sky-600 to-indigo-600 text-white border-sky-400/70 shadow-md shadow-sky-700/25',
              idleCls:
                'bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 border-slate-200/80 dark:border-slate-800 hover:border-sky-400',
              iconCls: 'bg-sky-500/15 text-sky-600 dark:text-sky-300',
            },
            {
              key: 'family' as const,
              label: sp.family[lang],
              Icon: Home,
              activeCls:
                'bg-gradient-to-br from-emerald-600 to-teal-600 text-white border-emerald-400/70 shadow-md shadow-emerald-700/25',
              idleCls:
                'bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 border-slate-200/80 dark:border-slate-800 hover:border-emerald-400',
              iconCls: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300',
            },
            {
              key: 'work' as const,
              label: sp.work[lang],
              Icon: Briefcase,
              activeCls:
                'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-400/70 shadow-md shadow-amber-600/25',
              idleCls:
                'bg-white/90 dark:bg-slate-900/85 text-slate-800 dark:text-slate-100 border-slate-200/80 dark:border-slate-800 hover:border-amber-400',
              iconCls: 'bg-amber-500/15 text-amber-600 dark:text-amber-300',
            },
          ] as const
        ).map(({ key, label, Icon, activeCls, idleCls, iconCls }) => {
          const active = activeSpace === key;
          const info = spaceTotals[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setActiveSpace(key);
                if (key !== 'all') setQuickSpace(key);
              }}
              className={`rounded-2xl border p-4 text-start transition-all cursor-pointer ${
                active ? activeCls : idleCls
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-bold truncate">{label}</span>
                <span
                  className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                    active ? 'bg-white/20 text-white' : iconCls
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </span>
              </div>
              <p className="font-mono-nums text-lg font-bold tracking-tight">
                {formatMoney(info.spent, settings.currency)}
              </p>
              <p className={`text-[11px] font-mono-nums mt-0.5 ${active ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'}`}>
                {info.count} {dy.entriesCount[lang]}
              </p>
            </button>
          );
        })}
      </section>

      <form
        onSubmit={handleQuickSubmit}
        className={`rounded-2xl border p-5 shadow-sm space-y-3.5 transition-colors ${
          quickMode === 'sideWork'
            ? 'border-emerald-300/90 dark:border-emerald-700/70 bg-gradient-to-br from-emerald-50/85 via-white to-teal-50/60 dark:from-emerald-950/40 dark:via-slate-900 dark:to-teal-950/30'
            : 'border-teal-200/80 dark:border-teal-800/60 bg-gradient-to-br from-teal-50/70 via-white to-indigo-50/50 dark:from-teal-950/35 dark:via-slate-900 dark:to-indigo-950/30'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800/60">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/80 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800">
            <button
              type="button"
              onClick={() => switchQuickMode('expense')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                quickMode === 'expense'
                  ? 'bg-slate-900 text-white dark:bg-teal-700 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {sw.expenseMode[lang]}
            </button>
            <button
              type="button"
              onClick={() => switchQuickMode('sideWork')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                quickMode === 'sideWork'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-xs'
                  : 'text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5" />
              {sw.sideWorkMode[lang]}
            </button>
          </div>
          {quickMode === 'sideWork' && (
            <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              + {sw.autoAddedBadge[lang]}
            </span>
          )}
        </div>

        <div className="flex flex-col lg:flex-row items-stretch lg:items-end gap-3 flex-wrap">
          <div className="flex-1 min-w-[190px]">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {quickMode === 'sideWork' ? sw.titleLabel[lang] : f.quickLabel[lang]}
              {activeDay !== todayISO && (
                <span className="ms-2 font-mono-nums text-teal-700 dark:text-teal-400">
                  ({formatArabicDate(activeDay, lang)})
                </span>
              )}
            </label>
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => handleQuickTitleChange(e.target.value)}
              maxLength={LIMITS.TX_TITLE_MAX}
              placeholder={quickMode === 'sideWork' ? sw.titlePlaceholder[lang] : f.quickPlaceholder[lang]}
              required
              className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
            />
            {matchedRuleKw && (
              <p className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                <Sparkles className="w-3 h-3" />
                {UI_COPY.smartRules.matchedBadge[lang]}: «{matchedRuleKw}»
              </p>
            )}
          </div>
          <div className="w-full sm:w-36">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {quickMode === 'sideWork' ? sw.amountLabel[lang] : f.amountLabel[lang]} ({settings.currency})
            </label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={quickAmount}
              onChange={(e) => setQuickAmount(e.target.value)}
              placeholder="0"
              required
              className="w-full px-3 py-2 text-sm font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            />
          </div>
          <div className="w-full sm:w-44">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {f.categoryLabel[lang]}
            </label>
            <select
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            >
              {(quickMode === 'sideWork' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                <option key={cat} value={cat}>
                  {translateCategory(cat, lang)}
                </option>
              ))}
            </select>
          </div>
          <div className="w-full sm:w-36">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {sp.label[lang]}
            </label>
            <select
              value={quickSpace}
              onChange={(e) => setQuickSpace(e.target.value as BudgetSpace)}
              className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            >
              <option value="personal">{sp.personal[lang]}</option>
              <option value="family">{sp.family[lang]}</option>
              <option value="work">{sp.work[lang]}</option>
            </select>
          </div>
          {wallets.length > 0 && (
            <div className="w-full sm:w-36">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {UI_COPY.wallets.walletLabel[lang]}
              </label>
              <select
                value={quickWalletId}
                onChange={(e) => setQuickWalletId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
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

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-teal-200/50 dark:border-teal-800/40">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenVoice}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white shadow-sm shadow-indigo-600/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Mic className="w-4 h-4" />
              {vc.button[lang]}
            </button>
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-teal-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              {UI_COPY.scanner.button[lang]}
            </button>
            <button
              type="button"
              onClick={onOpenSMS}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-cyan-200 dark:border-cyan-800 bg-cyan-50/80 dark:bg-cyan-950/40 text-cyan-800 dark:text-cyan-300 hover:border-cyan-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <MessageSquareText className="w-4 h-4 text-cyan-700 dark:text-cyan-400" />
              {UI_COPY.sms.button[lang]}
            </button>
            <button
              type="button"
              onClick={() => setShowFx((prev) => !prev)}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showFx
                  ? 'border-amber-400 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:border-amber-400'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              {cv.toggle[lang]}
            </button>
            {onSaveSmartRules && (
              <button
                type="button"
                onClick={() => setSmartRulesOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:border-emerald-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                {UI_COPY.smartRules.button[lang]}
                {smartRules.length > 0 && (
                  <span className="text-[11px] font-mono-nums opacity-80">({smartRules.length})</span>
                )}
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {quickMode === 'expense' && (
              <button
                type="button"
                onClick={() => switchQuickMode('sideWork')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Briefcase className="w-4 h-4" />
                {sw.quickBtn[lang]}
              </button>
            )}
            <button
              type="submit"
              disabled={quickSaving}
              className={`inline-flex items-center justify-center gap-1.5 px-5 py-2 text-sm font-semibold rounded-xl disabled:opacity-60 text-white shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                quickMode === 'sideWork'
                  ? 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700'
                  : 'bg-teal-700 hover:bg-teal-800'
              }`}
            >
              <Plus className="w-4 h-4" />
              {quickSaving
                ? cm.saving[lang]
                : quickMode === 'sideWork'
                  ? sw.submitBtn[lang]
                  : f.addExpenseBtn[lang]}
            </button>
          </div>
        </div>

        {showFx && (
          <div className="rounded-xl border border-amber-200/80 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/25 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                {cv.title[lang]}
              </p>
              <button
                type="button"
                onClick={() => setShowRateEditor((prev) => !prev)}
                className="text-xs font-semibold text-amber-800 dark:text-amber-300 underline cursor-pointer"
              >
                {showRateEditor ? cv.hideRates[lang] : cv.editRates[lang]}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {cv.fromCurrency[lang]}
                </label>
                <select
                  value={fxCurrency}
                  onChange={(e) => setFxCurrency(e.target.value as ForeignCurrencyCode)}
                  className="w-full px-3 py-2 text-xs rounded-lg bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/70 text-slate-900 dark:text-slate-100"
                >
                  {(Object.keys(DEFAULT_RATES_TO_XOF) as ForeignCurrencyCode[])
                    .filter((c) => c !== 'XOF')
                    .map((code) => (
                      <option key={code} value={code}>
                        {code} ({FOREIGN_CURRENCY_META[code].symbol})
                      </option>
                    ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {cv.originalAmount[lang]}
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={fxAmount}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFxAmount(val);
                    const conv = convertToTargetCurrency(
                      Number(val),
                      fxCurrency,
                      settings.currency,
                      fxRates
                    );
                    if (conv > 0) setQuickAmount(String(conv));
                  }}
                  placeholder="25"
                  className="w-full px-3 py-2 text-xs font-mono-nums rounded-lg bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/70 text-slate-900 dark:text-slate-100"
                />
              </div>
              <div className="sm:col-span-4 rounded-lg bg-white/80 dark:bg-slate-950/70 border border-amber-200/70 dark:border-amber-800/50 px-3 py-2">
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {cv.resultLabel[lang]}
                </p>
                <p className="font-mono-nums text-sm font-bold text-teal-800 dark:text-teal-300">
                  {formatMoney(fxConverted, settings.currency)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  disabled={fxConverted <= 0}
                  onClick={() => setQuickAmount(String(fxConverted))}
                  className="w-full px-3 py-2 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white cursor-pointer"
                >
                  {cv.applyBtn[lang]}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-amber-800/80 dark:text-amber-300/80">
              {cv.fixedPegNote[lang]}
            </p>
            {showRateEditor && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-amber-200/60 dark:border-amber-800/50">
                {(Object.keys(DEFAULT_RATES_TO_XOF) as ForeignCurrencyCode[])
                  .filter((c) => c !== 'XOF' && c !== 'EUR')
                  .map((code) => (
                    <div key={code}>
                      <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
                        1 {code} → FCFA
                      </label>
                      <input
                        type="number"
                        min="0.01"
                        step="0.1"
                        value={fxRates[code]}
                        onChange={(e) => {
                          const num = Number(e.target.value);
                          if (!Number.isFinite(num) || num <= 0) return;
                          const next = { ...fxRates, [code]: num };
                          setFxRates(next);
                          saveRatesToXof(next);
                        }}
                        className="w-full px-2.5 py-1.5 text-xs font-mono-nums rounded-md bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-800/60 text-slate-900 dark:text-slate-100"
                      />
                    </div>
                  ))}
              </div>
            )}
          </div>
        )}
      </form>

      <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-br from-white via-indigo-50/40 to-teal-50/40 dark:from-slate-900 dark:via-indigo-950/25 dark:to-teal-950/25 p-5 shadow-sm space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
                <Calendar className="w-4 h-4" />
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50">
                {dy.title[lang]}
              </h3>
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  activeDaySaved
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70'
                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
              >
                {activeDaySaved ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                {activeDaySaved ? dy.savedBadge[lang] : dy.openBadge[lang]}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">{dy.subtitle[lang]}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 p-1 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  const next = shiftDateISO(activeDay, -1);
                  setActiveDay(next);
                  setConfirmDeleteDay(null);
                  setConfirmDeleteAll(false);
                  setLockedNoticeDay(null);
                }}
                aria-label={dy.prevDay[lang]}
                title={dy.prevDay[lang]}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {dir === 'rtl' ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
              </button>
              <input
                type="date"
                value={activeDay}
                onChange={(e) => {
                  if (e.target.value) {
                    setActiveDay(e.target.value);
                    setConfirmDeleteDay(null);
                    setConfirmDeleteAll(false);
                    setLockedNoticeDay(null);
                  }
                }}
                className="px-2 py-1 text-xs sm:text-sm font-mono-nums font-semibold bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none cursor-pointer"
              />
              <button
                type="button"
                onClick={() => {
                  const next = shiftDateISO(activeDay, 1);
                  setActiveDay(next);
                  setConfirmDeleteDay(null);
                  setConfirmDeleteAll(false);
                  setLockedNoticeDay(null);
                }}
                aria-label={dy.nextDay[lang]}
                title={dy.nextDay[lang]}
                className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                {dir === 'rtl' ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
            </div>
            {activeDay !== todayISO && (
              <button
                type="button"
                onClick={() => {
                  setActiveDay(todayISO);
                  setConfirmDeleteDay(null);
                  setConfirmDeleteAll(false);
                  setLockedNoticeDay(null);
                }}
                className="px-3 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-teal-700 dark:text-teal-400 hover:border-teal-500 cursor-pointer"
              >
                {dy.today[lang]}
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-3 border-t border-slate-200/70 dark:border-slate-800/70">
          <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
            <span className="font-semibold text-slate-700 dark:text-slate-300">
              {formatArabicDate(activeDay, lang)}
              <span className="ms-2 font-mono-nums text-slate-500 dark:text-slate-400">
                ({activeDayTx.length} {dy.entriesCount[lang]})
              </span>
            </span>
            <span className="font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {dy.dayIncome[lang]}: +{formatMoney(activeDayIncome, settings.currency)}
            </span>
            <span className="font-mono-nums font-semibold text-rose-700 dark:text-rose-400">
              {dy.dayExpense[lang]}: -{formatMoney(activeDayExpense, settings.currency)}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeDaySaved ? (
              <>
                <button
                  type="button"
                  onClick={() => exportTransactionsCSV(activeDayTx, settings.currency, lang, `day-${activeDay}`)}
                  disabled={activeDayTx.length === 0}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  {dy.downloadCsv[lang]}
                </button>
                <button
                  type="button"
                  onClick={() => handleUnlockDay(activeDay)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 cursor-pointer"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  {dy.unlock[lang]}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleSaveDay(activeDay, activeDayTx, true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white shadow-md shadow-emerald-700/20 transition-all cursor-pointer whitespace-nowrap"
              >
                <BookmarkCheck className="w-4 h-4" />
                {dy.saveDay[lang]}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setConfirmDeleteAll(false);
                handleRequestDeleteDay(activeDay, activeDayTx);
              }}
              disabled={activeDayTx.length === 0 || deletingDay}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-4 h-4" />
              {dy.deleteDay[lang]}
            </button>

            {openDaysSummary.dayCount >= 2 && (
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteDay(null);
                  setLockedNoticeDay(null);
                  setConfirmDeleteAll(true);
                }}
                disabled={deletingDay}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white shadow-xs transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {dy.deleteAllOpen[lang]} ({openDaysSummary.dayCount})
              </button>
            )}
          </div>
        </div>

        {allRecordedDays.length > 0 && (
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2.5">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              {dy.allDaysStrip[lang]}
            </p>
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto pe-1">
              {allRecordedDays.map((d) => {
                const isSelected = d.date === activeDay;
                return (
                  <div
                    key={d.date}
                    className={`inline-flex items-center gap-2 ps-3 pe-1.5 py-1.5 rounded-xl border text-xs transition-all ${
                      isSelected
                        ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-200 shadow-xs'
                        : d.isSaved
                          ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDay(d.date);
                        setConfirmDeleteDay(null);
                        setConfirmDeleteAll(false);
                        setLockedNoticeDay(null);
                      }}
                      className="flex items-center gap-1.5 font-medium cursor-pointer whitespace-nowrap"
                    >
                      {d.isSaved && <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                      <span className="font-mono-nums font-semibold">{formatArabicDate(d.date, lang)}</span>
                      <span className="text-[11px] opacity-75 font-mono-nums">({d.items.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveDay(d.date);
                        setConfirmDeleteAll(false);
                        handleRequestDeleteDay(d.date, d.items);
                      }}
                      disabled={deletingDay}
                      aria-label={`${dy.deleteDay[lang]} ${d.date}`}
                      title={dy.deleteDay[lang]}
                      className="p-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/70 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {lockedNoticeDay && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="flex items-center gap-2 font-medium">
              <Lock className="w-4 h-4 shrink-0" />
              {dy.lockedNotice[lang]}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleUnlockDay(lockedNoticeDay)}
                className="font-semibold underline hover:text-amber-950 dark:hover:text-white cursor-pointer"
              >
                {dy.unlock[lang]}
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = allRecordedDays.find((d) => d.date === lockedNoticeDay);
                  handleUnlockAndDeleteDay(lockedNoticeDay, target?.items ?? []);
                }}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
              >
                {dy.unlockAndDelete[lang]}
              </button>
            </div>
          </div>
        )}

        {pendingDeleteDayObj && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/45 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-semibold text-rose-900 dark:text-rose-200">
              {dy.confirmDeleteTitle[lang]} {formatArabicDate(pendingDeleteDayObj.date, lang)} ({pendingDeleteDayObj.items.length} {dy.entriesCount[lang]})؟
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmDeleteDay(pendingDeleteDayObj.date, pendingDeleteDayObj.items)}
                disabled={deletingDay}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white cursor-pointer"
              >
                {deletingDay ? cm.saving[lang] : dy.confirmDeleteBtn[lang]}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteDay(null)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
            </div>
          </div>
        )}

        {confirmDeleteAll && openDaysSummary.ids.length > 0 && (
          <div className="rounded-xl border border-rose-400 dark:border-rose-700 bg-rose-100/90 dark:bg-rose-950/60 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-semibold text-rose-950 dark:text-rose-100">
              {dy.confirmDeleteAllTitle[lang]} ({openDaysSummary.dayCount} {dy.daysWord[lang]} · {openDaysSummary.ids.length} {dy.entriesCount[lang]})؟
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleConfirmDeleteAllOpen(openDaysSummary.ids)}
                disabled={deletingDay}
                className="px-4 py-1.5 text-xs font-semibold rounded-lg bg-rose-700 hover:bg-rose-800 disabled:opacity-60 text-white cursor-pointer"
              >
                {deletingDay ? cm.saving[lang] : dy.confirmDeleteBtn[lang]}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteAll(false)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
            </div>
          </div>
        )}
      </section>

      {selectedMonth === currentMonth && (
        <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-900 p-6 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
              {fc.title[lang]}
            </h3>
            <div className="flex flex-wrap items-center gap-3">
              {extraWorkIncome > 0 && (
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 font-mono-nums">
                  {sw.monthlyTotal[lang]}: +{formatMoney(extraWorkIncome, settings.currency)}
                </span>
              )}
              <span className="text-sm font-semibold text-indigo-700 dark:text-indigo-300 font-mono-nums">
                {fc.daysLeft[lang]}: {forecast.daysLeft} {fc.dayUnit[lang]}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl bg-gradient-to-br from-teal-600 to-emerald-600 text-white p-5 shadow-md shadow-teal-700/15">
              <p className="text-xs font-medium text-teal-100 mb-1.5">{fc.safeDaily[lang]}</p>
              <p className="font-mono-nums text-2xl sm:text-3xl font-bold tracking-tight">
                {formatMoney(forecast.safeDaily, settings.currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-indigo-50 to-blue-50 dark:from-indigo-950/50 dark:to-blue-950/40 border border-indigo-200/80 dark:border-indigo-800/60 p-5">
              <p className="text-xs font-medium text-indigo-700 dark:text-indigo-300 mb-1.5">{fc.dailyPace[lang]}</p>
              <p className="font-mono-nums text-2xl sm:text-3xl font-bold text-indigo-950 dark:text-indigo-100 tracking-tight">
                {formatMoney(forecast.dailyPace, settings.currency)}
              </p>
            </div>
            <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 dark:from-amber-950/45 dark:to-orange-950/35 border border-amber-200/80 dark:border-amber-800/60 p-5">
              <p className="text-xs font-medium text-amber-800 dark:text-amber-300 mb-1.5">{fc.projectedEnd[lang]}</p>
              <p className="font-mono-nums text-2xl sm:text-3xl font-bold text-amber-950 dark:text-amber-100 tracking-tight">
                {formatMoney(forecast.projectedSpend, settings.currency)}
              </p>
            </div>
            <div
              className={`rounded-2xl border p-5 ${
                forecast.projectedBalance < 0
                  ? 'bg-gradient-to-br from-rose-50 to-red-50 dark:from-rose-950/50 dark:to-red-950/40 border-rose-200 dark:border-rose-800/70'
                  : 'bg-gradient-to-br from-emerald-50 to-teal-50 dark:from-emerald-950/50 dark:to-teal-950/40 border-emerald-200 dark:border-emerald-800/70'
              }`}
            >
              <p
                className={`text-xs font-medium mb-1.5 ${
                  forecast.projectedBalance < 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {fc.projectedBalance[lang]}
              </p>
              <p
                className={`font-mono-nums text-2xl sm:text-3xl font-bold tracking-tight ${
                  forecast.projectedBalance < 0
                    ? 'text-rose-700 dark:text-rose-300'
                    : 'text-emerald-800 dark:text-emerald-300'
                }`}
              >
                {formatMoney(forecast.projectedBalance, settings.currency)}
              </p>
            </div>
          </div>

          {/* Interactive Today vs Safe Daily Limit Progress Bar */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {UI_COPY.dailyTracker.spentToday[lang]}:{' '}
                <span className="font-mono-nums font-bold text-slate-900 dark:text-white">
                  {formatMoney(forecast.todaySpent, settings.currency)}
                </span>{' '}
                / {formatMoney(forecast.dailyBudgetBeforeToday, settings.currency)}{' '}
                <span className="text-slate-500 dark:text-slate-400">
                  ({UI_COPY.dailyTracker.ofSafeLimit[lang]})
                </span>
              </span>
              <span
                className={`font-mono-nums font-bold ${
                  forecast.todayPct > 100
                    ? 'text-rose-600 dark:text-rose-400'
                    : forecast.todayPct >= 75
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {Math.min(999, Math.round(forecast.todayPct))}%
              </span>
            </div>
            <div className="h-3 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  forecast.todayPct > 100
                    ? 'bg-gradient-to-r from-rose-500 to-red-600'
                    : forecast.todayPct >= 75
                      ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                      : 'bg-gradient-to-r from-teal-500 to-emerald-500'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, forecast.todayPct))}%` }}
              />
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              {forecast.leftForToday >= 0 ? (
                <>
                  {UI_COPY.dailyTracker.leftToday[lang]}{' '}
                  <strong className="font-mono-nums text-emerald-700 dark:text-emerald-400">
                    {formatMoney(forecast.leftForToday, settings.currency)}
                  </strong>
                </>
              ) : (
                <>
                  {UI_COPY.dailyTracker.overToday[lang]}{' '}
                  <strong className="font-mono-nums text-rose-600 dark:text-rose-400">
                    {formatMoney(Math.abs(forecast.leftForToday), settings.currency)}
                  </strong>{' '}
                  {UI_COPY.dailyTracker.autoAdjusted[lang]}
                </>
              )}
            </p>
          </div>

          {/* Daily Spending Rate Alert & Automatic Recovery Plan */}
          {dailyRecovery.status === 'critical' || dailyRecovery.status === 'over_today' ? (
            <div
              role="alert"
              className={`rounded-xl border p-4 space-y-3.5 ${
                dailyRecovery.status === 'critical'
                  ? 'border-rose-300 dark:border-rose-800 bg-rose-50/90 dark:bg-rose-950/45'
                  : 'border-amber-300 dark:border-amber-700/80 bg-gradient-to-br from-rose-50/80 via-amber-50/70 to-white dark:from-rose-950/35 dark:via-amber-950/30 dark:to-slate-900'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className={`w-5 h-5 shrink-0 mt-0.5 ${
                      dailyRecovery.status === 'critical'
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  />
                  <div>
                    <p className="text-sm font-bold text-rose-900 dark:text-rose-100">
                      {dailyRecovery.status === 'critical'
                        ? da.criticalTitle[lang]
                        : da.overTitle[lang]}
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {da.autoAdjustedLine[lang]}{' '}
                      <strong className="font-mono-nums text-teal-700 dark:text-teal-300">
                        {formatMoney(
                          dailyRecovery.newDailyTomorrow > 0
                            ? dailyRecovery.newDailyTomorrow
                            : dailyRecovery.safeDailyNow,
                          settings.currency
                        )}
                      </strong>
                    </p>
                  </div>
                </div>
                {dailyRecovery.overrunToday > 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold font-mono-nums shrink-0">
                    +{formatMoney(dailyRecovery.overrunToday, settings.currency)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="rounded-lg bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                    {da.newDailyCardTitle[lang]}
                  </p>
                  <p className="font-mono-nums text-sm font-bold text-teal-700 dark:text-teal-300">
                    {formatMoney(
                      dailyRecovery.newDailyTomorrow > 0
                        ? dailyRecovery.newDailyTomorrow
                        : dailyRecovery.safeDailyNow,
                      settings.currency
                    )}
                  </p>
                </div>

                {dailyRecovery.pauseDaysNeeded > 0 && (
                  <div className="rounded-lg bg-white/85 dark:bg-slate-900/75 border border-slate-200/80 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      {da.pauseCardTitle[lang]}
                    </p>
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 leading-snug">
                      <span className="font-mono-nums font-bold text-amber-700 dark:text-amber-300">
                        {dailyRecovery.pauseDaysNeeded}
                      </span>{' '}
                      {da.pauseDaysUnit[lang]}
                    </p>
                  </div>
                )}

                {dailyRecovery.sideIncomeToOffset > 0 && (
                  <div className="rounded-lg bg-white/85 dark:bg-slate-900/75 border border-emerald-200/80 dark:border-emerald-800/60 p-3 flex flex-col justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-0.5">
                        {da.sideOffsetTitle[lang]}
                      </p>
                      <p className="font-mono-nums text-sm font-bold text-emerald-700 dark:text-emerald-300">
                        +{formatMoney(dailyRecovery.sideIncomeToOffset, settings.currency)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handlePrefillRecoverySideWork(dailyRecovery.sideIncomeToOffset)}
                      className="w-full px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      {da.applySideFixBtn[lang]}
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : dailyRecovery.status === 'pace_warn' ? (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 dark:border-amber-800/70 bg-amber-50/85 dark:bg-amber-950/35 p-4 flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <p className="text-sm font-bold text-amber-900 dark:text-amber-100">
                    {da.paceTitle[lang]}
                  </p>
                  <p className="text-amber-800 dark:text-amber-200 leading-relaxed">
                    {da.paceCutHint[lang]}{' '}
                    <strong className="font-mono-nums">
                      {formatMoney(dailyRecovery.cutPerDay, settings.currency)}
                    </strong>
                    {dailyRecovery.projectedDeficit > 0 && (
                      <>
                        {' · '}
                        {da.projectedDeficitLabel[lang]}:{' '}
                        <strong className="font-mono-nums text-rose-700 dark:text-rose-300">
                          {formatMoney(dailyRecovery.projectedDeficit, settings.currency)}
                        </strong>
                      </>
                    )}
                  </p>
                </div>
              </div>
              {dailyRecovery.sideIncomeToOffset > 0 && (
                <button
                  type="button"
                  onClick={() => handlePrefillRecoverySideWork(dailyRecovery.sideIncomeToOffset)}
                  className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {da.applySideFixBtn[lang]} (+{formatMoney(dailyRecovery.sideIncomeToOffset, settings.currency)})
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-2.5 flex items-center gap-2 text-xs text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="font-semibold">{da.autoHandledTitle[lang]}:</span>
              <span>{da.onTrackDesc[lang]}</span>
            </div>
          )}

          {alertBudgets.length > 0 && (
            <div className="rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs space-y-1">
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  {fc.warning80Title[lang]}
                </p>
                <p className="text-amber-800 dark:text-amber-300 leading-relaxed">
                  {alertBudgets
                    .map(
                      (b) =>
                        `${translateCategory(b.category, lang)} (${Math.round(b.pct)}% · ${
                          b.pct > 100 ? fc.exceededTag[lang] : fc.nearTag[lang]
                        })`
                    )
                    .join(' · ')}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Auto MoM Comparison Strip */}
      <MoMComparisonStrip
        lang={lang}
        currency={settings.currency}
        transactions={transactions}
        selectedMonth={selectedMonth}
      />

      {/* No-Spend Challenge Streak + Small Leaks Detector */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <NoSpendStreakCard
          lang={lang}
          uid={settings.ownerId}
          transactions={transactions}
          settings={settings}
          safeDailyRef={dailyRecovery.dailyBudgetBeforeToday}
          currentMonth={currentMonth}
        />
        <SmallLeaksDetector
          lang={lang}
          currency={settings.currency}
          transactions={transactions}
          transfers={transfers}
          currentMonth={selectedMonth === 'all' ? currentMonth : selectedMonth}
        />
      </div>

      {/* Pre-Spend Shopping List & Purchase Planner */}
      <ShoppingPlannerCard
        lang={lang}
        uid={settings.ownerId}
        currency={settings.currency}
        wallets={wallets}
        remainingCash={remainingCash}
        daysLeft={forecast.daysLeft}
        onBuyAsExpense={onQuickAdd}
        onNotify={onNotify}
      />

      {/* Financial Spending Heatmap Calendar */}
      <HeatmapCalendarCard
        lang={lang}
        currency={settings.currency}
        monthPrefix={selectedMonth === 'all' ? currentMonth : selectedMonth}
        transactions={transactions}
        safeDailyRef={dailyRecovery.dailyBudgetBeforeToday}
        onEdit={onEdit}
        onDelete={onDelete}
        onSelectDay={setActiveDay}
      />

      {/* Weekly Review Summary + Auto-Split Side Income */}
      <WeeklyReviewCard
        lang={lang}
        currency={settings.currency}
        transactions={transactions}
        whatsappPhone={whatsappPhone}
        onNotify={onNotify}
      />

      {autoSplitConfig && onSaveAutoSplitConfig && (
        <AutoSplitCard
          lang={lang}
          currency={settings.currency}
          goals={goals}
          wallets={wallets}
          config={autoSplitConfig}
          onChange={onSaveAutoSplitConfig}
          onNotify={onNotify}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {f.monthlyBudget[lang]}
          </h2>
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                {getMonthLabel(m, lang)}
              </option>
            ))}
            <option value="all">{cm.allPeriods[lang]}</option>
          </select>
          <input
            type="month"
            aria-label={ob.pickAnyMonth[lang]}
            title={ob.pickAnyMonth[lang]}
            value={selectedMonth === 'all' ? currentMonth : selectedMonth}
            onChange={(e) => {
              if (e.target.value) setSelectedMonth(e.target.value);
            }}
            className="px-2.5 py-1 text-xs font-mono-nums rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
          />
          {onToggleOpenBudgetMode && (
            <button
              type="button"
              onClick={() => onToggleOpenBudgetMode(!openBudgetMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                openBudgetMode
                  ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-emerald-400'
              }`}
            >
              <Unlock className="w-3.5 h-3.5" />
              {openBudgetMode ? ob.modeOpen[lang] : ob.switchToOpen[lang]}
            </button>
          )}
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {f.remaining[lang]}:{' '}
            <span
              className={`font-mono-nums font-semibold ${
                remainingCash < 0
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-teal-700 dark:text-teal-400'
              }`}
            >
              {formatMoney(remainingCash, settings.currency)}
            </span>
            {activeSpace === 'all' && extraWorkIncome > 0 && (
              <span className="ms-2 font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
                (+{formatMoney(extraWorkIncome, settings.currency)} {sw.badge[lang]})
              </span>
            )}{' '}
            {!openBudgetMode && (
              <>
                ·{' '}
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {f.editRatios[lang]}
                </button>
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {onOpenCsvImport && (
            <button
              type="button"
              onClick={onOpenCsvImport}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 text-indigo-800 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-950/60 cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              {UI_COPY.csvImport.button[lang]}
            </button>
          )}
          <button
            type="button"
            onClick={() => exportTransactionsCSV(filtered, settings.currency, lang)}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {cm.exportCsv[lang]}
          </button>
          <button
            type="button"
            onClick={onOpenNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {f.addIncomeOrDetail[lang]}
          </button>
        </div>
      </div>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
          {bucketRows.map((row) => {
            const totalBucketOut = Math.max(1, bucketActuals.needs + bucketActuals.wants + bucketActuals.savings);
            const actualPct = openBudgetMode
              ? (bucketActuals.needs + bucketActuals.wants + bucketActuals.savings > 0
                  ? (row.actualAmt / totalBucketOut) * 100
                  : 0)
              : (row.actualAmt / referenceBase) * 100;
            const fillWidth = openBudgetMode
              ? Math.min(100, actualPct)
              : row.targetAmt > 0
                ? Math.min(100, (row.actualAmt / row.targetAmt) * 100)
                : 0;
            const overBudget = !openBudgetMode && row.key !== 'savings' && row.actualAmt > row.targetAmt;

            return (
              <div key={row.key}>
                <div className="flex items-center justify-between text-sm mb-2 gap-2">
                  <div>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {row.label}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 ms-2">
                      {openBudgetMode
                        ? `${ob.openLabel[lang]} · ${ob.unlimitedBadge[lang]}`
                        : `${f.target[lang]} ${row.targetPct}% (${formatMoney(row.targetAmt, settings.currency)})`}
                    </span>
                  </div>
                  <div className="text-end font-mono-nums text-xs shrink-0">
                    <span
                      className={`font-semibold ${
                        overBudget
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {formatMoney(row.actualAmt, settings.currency)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 ms-1.5">
                      ({actualPct.toFixed(0)}%)
                    </span>
                  </div>
                </div>
                <div className="h-3.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      overBudget ? 'bg-gradient-to-r from-rose-600 to-red-500' : row.barColor
                    }`}
                    style={{ width: `${fillWidth}%` }}
                  />
                </div>
                {overBudget && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1.5">
                    {f.overBudgetBy[lang]}{' '}
                    <span className="font-mono-nums">
                      {formatMoney(row.actualAmt - row.targetAmt, settings.currency)}
                    </span>
                  </p>
                )}
              </div>
            );
          })}

          {openBudgetMode && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <Unlock className="w-3.5 h-3.5 shrink-0" />
              {ob.openBucketNote[lang]}
            </p>
          )}

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
            <span>
              {f.recurringSummary[lang]} ({recurringTx.length})
            </span>
            <span className="font-mono-nums font-semibold text-slate-900 dark:text-slate-100">
              {formatMoney(recurringTotal, settings.currency)}
            </span>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            {f.categoryDist[lang]}
          </h3>
          {categoryBreakdown.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 py-8">
              {f.noExpensesPeriod[lang]}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center flex-1">
              <div className="h-[230px]" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={58}
                      outerRadius={94}
                      paddingAngle={3}
                    >
                      {categoryBreakdown.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        border: '1px solid #1e293b',
                        borderRadius: '10px',
                        color: '#f8fafc',
                        fontSize: '12px',
                        direction: dir,
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2.5 text-xs">
                {categoryBreakdown.map((item, idx) => (
                  <li key={item.name} className="flex items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300 truncate flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono-nums text-slate-900 dark:text-slate-100 font-medium shrink-0">
                      {formatMoney(item.value, settings.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              {openBudgetMode ? ob.sectionTitle[lang] : f.capsTitle[lang]}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {openBudgetMode ? ob.sectionSub[lang] : f.capsSub[lang]}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {openBudgetMode && budgets.length > 0 && (
              <button
                type="button"
                onClick={() => void handleClearAllCaps()}
                className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline cursor-pointer"
              >
                {ob.removeLimitAll[lang]}
              </button>
            )}
            {!openBudgetMode && (
              <button
                type="button"
                onClick={() => setShowCapForm((prev) => !prev)}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                {showCapForm ? f.hideCapForm[lang] : f.addCapToggle[lang]}
              </button>
            )}
            {onToggleOpenBudgetMode && !openBudgetMode && (
              <button
                type="button"
                onClick={() => onToggleOpenBudgetMode(true)}
                className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                {ob.switchToOpen[lang]}
              </button>
            )}
            {onToggleOpenBudgetMode && openBudgetMode && (
              <button
                type="button"
                onClick={() => onToggleOpenBudgetMode(false)}
                className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:underline cursor-pointer"
              >
                {ob.switchToCapped[lang]}
              </button>
            )}
          </div>
        </div>

        {!openBudgetMode && showCapForm && (
          <form
            onSubmit={handleSaveCap}
            className="mb-5 pb-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-end gap-3"
          >
            <div className="flex-1 min-w-[180px]">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {f.categoryLabel[lang]}
              </label>
              <select
                value={capCategory}
                onChange={(e) => setCapCategory(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              >
                {EXPENSE_CATEGORIES.filter((c) => c !== 'الادخار والاستثمار').map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, lang)}
                  </option>
                ))}
              </select>
            </div>
            <div className="w-40">
              <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                {f.monthlyCapLabel[lang]} ({settings.currency})
              </label>
              <input
                type="number"
                min="1"
                step="0.01"
                value={capLimit}
                onChange={(e) => setCapLimit(e.target.value)}
                placeholder="1500"
                required
                className="w-full px-3 py-2 text-xs font-mono-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
              />
            </div>
            <button
              type="submit"
              disabled={capSaving}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white cursor-pointer"
            >
              {capSaving ? cm.saving[lang] : f.saveCap[lang]}
            </button>
          </form>
        )}

        {openBudgetMode ? (
          openCategoryCards.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">{ob.allCategoriesEmpty[lang]}</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {openCategoryCards.map((item) => {
                const totalOut = Math.max(1, periodExpenses + periodSavings);
                const sharePct = (item.spent / totalOut) * 100;
                const barWidth = maxCategorySpend > 0 ? Math.min(100, (item.spent / maxCategorySpend) * 100) : 0;
                return (
                  <div
                    key={item.category}
                    className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {translateCategory(item.category, lang)}
                      </span>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                          {ob.unlimitedBadge[lang]}
                        </span>
                        {item.budgetId && (
                          <button
                            type="button"
                            onClick={() => void onDeleteBudget(item.budgetId!)}
                            aria-label={ob.clearCapBtn[lang]}
                            title={ob.clearCapBtn[lang]}
                            className="text-slate-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between text-xs mb-2 font-mono-nums">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {formatMoney(item.spent, settings.currency)}
                      </span>
                      <span className="text-slate-500 dark:text-slate-400">
                        {sharePct.toFixed(0)}% {ob.ofSpending[lang]}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-teal-600 to-emerald-500 transition-all duration-300"
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 font-mono-nums">
                      {item.count} {dy.entriesCount[lang]} · {ob.openLabel[lang]}
                    </p>
                  </div>
                );
              })}
            </div>
          )
        ) : budgets.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">{f.capsEmpty[lang]}</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {budgets.map((b) => {
              const spent = categoryTotals.get(b.category) ?? 0;
              const pct = b.monthlyLimit > 0 ? Math.min(100, (spent / b.monthlyLimit) * 100) : 0;
              const isOver = spent > b.monthlyLimit;
              const isNear = !isOver && pct >= 80;
              return (
                <div
                  key={b.id}
                  className="rounded-lg bg-slate-50 dark:bg-slate-950/70 border border-slate-200 dark:border-slate-800 p-4"
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {translateCategory(b.category, lang)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteBudget(b.id)}
                      aria-label={cm.delete[lang]}
                      className="text-slate-400 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-baseline justify-between text-xs mb-2 font-mono-nums">
                    <span
                      className={
                        isOver
                          ? 'font-semibold text-red-600 dark:text-red-400'
                          : isNear
                            ? 'font-semibold text-amber-600 dark:text-amber-400'
                            : 'text-slate-900 dark:text-slate-100'
                      }
                    >
                      {formatMoney(spent, settings.currency)}
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      / {formatMoney(b.monthlyLimit, settings.currency)}
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        isOver ? 'bg-red-600' : isNear ? 'bg-amber-500' : 'bg-teal-700 dark:bg-teal-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {isOver ? (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1.5">
                      {f.overBudgetBy[lang]}{' '}
                      <span className="font-mono-nums">
                        {formatMoney(spent - b.monthlyLimit, settings.currency)}
                      </span>
                    </p>
                  ) : isNear ? (
                    <p className="text-xs text-amber-700 dark:text-amber-400 mt-1.5">
                      {f.nearCap[lang]} ({Math.round(pct)}%)
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                      {f.remaining[lang]}:{' '}
                      <span className="font-mono-nums">
                        {formatMoney(b.monthlyLimit - spent, settings.currency)}
                      </span>
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3 justify-between">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={f.searchPlaceholder[lang]}
              className="w-full ps-9 pe-3 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
              <button
                type="button"
                onClick={() => setGroupByDay(true)}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                  groupByDay
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {dy.groupByDay[lang]}
              </button>
              <button
                type="button"
                onClick={() => setGroupByDay(false)}
                className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                  !groupByDay
                    ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {dy.flatTable[lang]}
              </button>
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
              {(['all', 'expense', 'income'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter(t)}
                  className={`px-2.5 py-1 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                    typeFilter === t
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t === 'all' ? cm.all[lang] : t === 'expense' ? f.expensesTab[lang] : f.incomeTab[lang]}
                </button>
              ))}
            </div>

            <select
              value={bucketFilter}
              onChange={(e) => setBucketFilter(e.target.value as 'all' | BudgetBucket)}
              className="px-2.5 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
            >
              <option value="all">{f.allBuckets[lang]}</option>
              <option value="needs">{BUCKET_TR.needs[lang]}</option>
              <option value="wants">{BUCKET_TR.wants[lang]}</option>
              <option value="savings">{BUCKET_TR.savings[lang]}</option>
              <option value="income">{BUCKET_TR.income[lang]}</option>
            </select>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm text-slate-500 dark:text-slate-400">{f.emptyLedger[lang]}</p>
          </div>
        ) : groupByDay ? (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {groupedByDay.map((group) => (
              <div key={group.date}>
                <div className="px-5 py-3 bg-slate-50/90 dark:bg-slate-950/70 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800/80">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setActiveDay(group.date)}
                      className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer flex items-center gap-2"
                    >
                      <span>{formatArabicDate(group.date, lang)}</span>
                      {group.date === todayISO && (
                        <span className="px-2 py-0.5 text-[11px] font-semibold rounded-full bg-teal-100 text-teal-800 dark:bg-teal-950 dark:text-teal-300">
                          {dy.today[lang]}
                        </span>
                      )}
                    </button>
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                      ({group.items.length} {dy.entriesCount[lang]})
                    </span>
                    {group.income > 0 && (
                      <span className="text-xs font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        +{formatMoney(group.income, settings.currency)}
                      </span>
                    )}
                    {group.expense > 0 && (
                      <span className="text-xs font-mono-nums font-semibold text-rose-700 dark:text-rose-400">
                        -{formatMoney(group.expense, settings.currency)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {group.isSaved ? (
                      <>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <Lock className="w-3 h-3" />
                          {dy.savedBadge[lang]}
                        </span>
                        <button
                          type="button"
                          onClick={() => exportTransactionsCSV(group.items, settings.currency, lang, `day-${group.date}`)}
                          aria-label={dy.downloadCsv[lang]}
                          title={dy.downloadCsv[lang]}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUnlockDay(group.date)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                        >
                          <Unlock className="w-3 h-3" />
                          {dy.unlock[lang]}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleSaveDay(group.date, group.items, true)}
                        className="inline-flex items-center gap-1 px-3 py-1 rounded-lg text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer whitespace-nowrap"
                      >
                        <BookmarkCheck className="w-3 h-3" />
                        {dy.saveDay[lang]}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleRequestDeleteDay(group.date, group.items)}
                      disabled={deletingDay}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border border-rose-200 dark:border-rose-800/80 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3 h-3" />
                      {dy.deleteDay[lang]}
                    </button>
                  </div>
                </div>

                {lockedNoticeDay === group.date && (
                  <div className="px-5 py-2.5 bg-amber-50 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-800/60 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <span>{dy.lockedNotice[lang]}</span>
                    <button
                      type="button"
                      onClick={() => handleUnlockDay(group.date)}
                      className="font-semibold underline cursor-pointer"
                    >
                      {dy.unlock[lang]}
                    </button>
                  </div>
                )}

                {confirmDeleteDay === group.date && (
                  <div className="px-5 py-2.5 bg-rose-50 dark:bg-rose-950/45 border-b border-rose-200 dark:border-rose-800/70 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                      {dy.confirmDeleteTitle[lang]} {formatArabicDate(group.date, lang)} ({group.items.length} {dy.entriesCount[lang]})؟
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void handleConfirmDeleteDay(group.date, group.items)}
                        disabled={deletingDay}
                        className="px-3 py-1 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white cursor-pointer"
                      >
                        {deletingDay ? cm.saving[lang] : dy.confirmDeleteBtn[lang]}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteDay(null)}
                        className="px-3 py-1 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {cm.cancel[lang]}
                      </button>
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {group.items.map((tx) => (
                        <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-6 py-3.5 min-w-[180px]">
                            <p className="font-medium text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-1.5">
                              <span>{tx.title}</span>
                              {tx.type === 'income' && tx.category !== 'راتب شهري' && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                                  + {sw.badge[lang]}
                                </span>
                              )}
                              {activeSpace === 'all' && renderSpaceBadge(tx.space)}
                              {tx.isRecurring && (
                                <span className="text-xs font-normal text-slate-400">
                                  · {cm.recurring[lang]}
                                </span>
                              )}
                            </p>
                            {tx.notes && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-xs">
                                {tx.notes}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            <p>{translateCategory(tx.category, lang)}</p>
                            {tx.walletId && walletNameMap.has(tx.walletId) && (
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                                {walletNameMap.get(tx.walletId)}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {BUCKET_TR[tx.bucket][lang]}
                          </td>
                          <td
                            className={`px-4 py-3.5 text-end font-mono-nums font-semibold whitespace-nowrap ${
                              tx.type === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatMoney(tx.amount, settings.currency)}
                          </td>
                          <td className="px-6 py-3.5 text-end whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onEdit(tx)}
                                disabled={group.isSaved}
                                aria-label={cm.edit[lang]}
                                className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDelete(tx.id)}
                                disabled={group.isSaved}
                                aria-label={cm.delete[lang]}
                                className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="text-start font-medium px-6 py-3">{f.colDesc[lang]}</th>
                  <th className="text-start font-medium px-4 py-3">{f.colCategory[lang]}</th>
                  <th className="text-start font-medium px-4 py-3">{f.colBucket[lang]}</th>
                  <th className="text-start font-medium px-4 py-3">{f.colDate[lang]}</th>
                  <th className="text-end font-medium px-4 py-3">{f.colAmount[lang]}</th>
                  <th className="text-end font-medium px-6 py-3">{f.colAction[lang]}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((tx) => {
                  const isLocked = Boolean(savedDays[tx.date]);
                  return (
                    <tr key={tx.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-slate-900 dark:text-slate-100 flex flex-wrap items-center gap-1.5">
                          <span>{tx.title}</span>
                          {tx.type === 'income' && tx.category !== 'راتب شهري' && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md border text-[10px] font-semibold bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                              + {sw.badge[lang]}
                            </span>
                          )}
                          {activeSpace === 'all' && renderSpaceBadge(tx.space)}
                          {tx.isRecurring && (
                            <span className="text-xs font-normal text-slate-400">
                              · {cm.recurring[lang]}
                            </span>
                          )}
                        </p>
                        {tx.notes && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate max-w-xs">
                            {tx.notes}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        <p>{translateCategory(tx.category, lang)}</p>
                        {tx.walletId && walletNameMap.has(tx.walletId) && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                            {walletNameMap.get(tx.walletId)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {BUCKET_TR[tx.bucket][lang]}
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          {formatArabicDate(tx.date, lang)}
                          {isLocked && <Lock className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />}
                        </span>
                      </td>
                      <td
                        className={`px-4 py-3.5 text-end font-mono-nums font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatMoney(tx.amount, settings.currency)}
                      </td>
                      <td className="px-6 py-3.5 text-end whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onEdit(tx)}
                            disabled={isLocked}
                            aria-label={cm.edit[lang]}
                            className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(tx.id)}
                            disabled={isLocked}
                            aria-label={cm.delete[lang]}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      {onSaveSmartRules && (
        <SmartRulesModal
          lang={lang}
          open={smartRulesOpen}
          onClose={() => setSmartRulesOpen(false)}
          rules={smartRules}
          wallets={wallets}
          onSaveRules={onSaveSmartRules}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

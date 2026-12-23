/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  CreditCard,
  DatabaseBackup,
  Eye,
  EyeOff,
  Handshake,
  Landmark,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import {
  type AppView,
  type AssetItem,
  type CategoryBudget,
  type CurrencyCode,
  type DebtRecord,
  type ExpenseBucket,
  type FocusMode,
  type FocusSession,
  type NetWorthSnapshot,
  type SavingsGoal,
  type TaskQuadrant,
  type TaskStatus,
  type ThemeMode,
  type TransactionItem,
  type UserSettings,
  type WalletAccount,
  type WalletTransfer,
  type WorkTask,
} from './types';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  contributeToGoal,
  createAsset,
  createDebt,
  createGoal,
  createTask,
  createTransaction,
  createTransfer,
  createWallet,
  deleteAsset,
  deleteCategoryBudget,
  deleteDebt,
  deleteGoal,
  deleteNetWorthSnapshot,
  deleteTask,
  deleteTransaction,
  deleteTransactionsBatch,
  deleteTransfer,
  deleteWallet,
  initializeUserSettings,
  loadSampleWorkspaceData,
  recordDebtPayment,
  recordFocusSession,
  toggleTaskTopThree,
  updateAsset,
  updateDebt,
  updateGoal,
  updateTask,
  updateTaskStatus,
  updateTransaction,
  updateUserSettings,
  updateWallet,
  upsertCategoryBudget,
  upsertNetWorthSnapshot,
  type AssetInput,
  type DebtInput,
  type GoalInput,
  type NetWorthSnapshotInput,
  type TaskInput,
  type TransactionInput,
  type TransferInput,
  type WalletInput,
} from './lib/firestoreService';
import { formatMoney, getCurrentMonthPrefix, getOffsetDateISO } from './lib/formatters';
import type { PlaybookActionType } from './data/playbook';
import {
  getInitialLang,
  LANG_META,
  persistLang,
  UI_COPY,
  type Lang,
} from './i18n/translations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageSwitcher } from './components/LanguageSwitcher';
import { LandingAuth } from './components/LandingAuth';
import { OverviewView } from './components/OverviewView';
import { FinanceView } from './components/FinanceView';
import { WalletsView } from './components/WalletsView';
import { NetWorthView } from './components/NetWorthView';
import { DebtsView } from './components/DebtsView';
import { ReportsView } from './components/ReportsView';
import { GoalsView } from './components/GoalsView';
import { WorkView } from './components/WorkView';
import { PlaybookView } from './components/PlaybookView';
import {
  GoalModal,
  SettingsModal,
  TaskModal,
  TransactionModal,
} from './components/Modals';
import { ReceiptScannerModal } from './components/ReceiptScannerModal';
import { VoiceExpenseModal } from './components/VoiceExpenseModal';
import { SMSParserModal } from './components/SMSParserModal';
import { BackupModal } from './components/BackupModal';
import { InsightsView } from './components/InsightsView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { FocusTimerModal } from './components/FocusTimerModal';
import { PrivacyLockScreen } from './components/PrivacyLockScreen';
import { PrivacySettingsModal } from './components/PrivacySettingsModal';
import { WhatsAppAlertsModal } from './components/WhatsAppAlertsModal';
import { computeRecurringCandidates } from './components/RecurringCarryoverBanner';
import { computeUpcomingBills, computeWalletLiveBalances } from './components/FinanceInsightsPanels';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { AdvisorChatModal } from './components/AdvisorChatModal';
import { FloatingQuickAdd } from './components/FloatingQuickAdd';
import { CsvImportModal } from './components/CsvImportModal';
import {
  DEFAULT_AUTO_SPLIT,
  loadAutoSplitConfig,
  saveAutoSplitConfig,
  type AutoSplitConfig,
} from './components/AutoSplitCard';
import {
  computeExpiringWarranties,
  loadWarranties,
} from './components/WarrantyTrackerCard';
import type { MizanBackupPayload } from './lib/encryptedBackup';
import { loadSmartRules, saveSmartRules, type SmartRule } from './lib/smartRules';
import { computeDailyRecovery } from './lib/dailyRecovery';
import {
  clearLockConfig,
  loadLockConfig,
  saveLockConfig,
  type PrivacyLockConfig,
} from './lib/privacyLock';
import {
  buildEventMessage,
  buildFullSummaryMessage,
  buildWaMeUrl,
  DEFAULT_WHATSAPP_CONFIG,
  fetchWhatsAppServerStatus,
  isValidWhatsAppPhone,
  loadWhatsAppConfig,
  loadWhatsAppLog,
  saveWhatsAppConfig,
  saveWhatsAppLog,
  sendWhatsAppViaServer,
  type WhatsAppAlertItem,
  type WhatsAppAlertsConfig,
  type WhatsAppEventKey,
  type WhatsAppServerStatus,
} from './lib/whatsappAlerts';

const APP_ICON_URL = '/src/assets/images/mizan_app_icon_1797682989609.jpg';
const AMBIENT_BG_URL = '/src/assets/images/app_ambient_bg_1797682989949.jpg';

const NAV_IDS: { id: AppView; icon: typeof LayoutDashboard }[] = [
  { id: 'finance', icon: Wallet },
  { id: 'wallets', icon: CreditCard },
  { id: 'networth', icon: Landmark },
  { id: 'debts', icon: Handshake },
  { id: 'insights', icon: CalendarDays },
  { id: 'reports', icon: BarChart3 },
  { id: 'overview', icon: LayoutDashboard },
  { id: 'goals', icon: Target },
  { id: 'playbook', icon: BookOpen },
  { id: 'work', icon: Briefcase },
];

function MizanApp() {
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [view, setView] = useState<AppView>('finance');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>('light');

  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [transactions, setTransactions] = useState<TransactionItem[]>([]);
  const [budgets, setBudgets] = useState<CategoryBudget[]>([]);
  const [wallets, setWallets] = useState<WalletAccount[]>([]);
  const [transfers, setTransfers] = useState<WalletTransfer[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  const [assets, setAssets] = useState<AssetItem[]>([]);
  const [netWorthSnapshots, setNetWorthSnapshots] = useState<NetWorthSnapshot[]>([]);
  const [goals, setGoals] = useState<SavingsGoal[]>([]);
  const [tasks, setTasks] = useState<WorkTask[]>([]);
  const [focusSessions, setFocusSessions] = useState<FocusSession[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<TransactionItem | null>(null);
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<WorkTask | null>(null);
  const [defaultTaskQuadrant, setDefaultTaskQuadrant] = useState<TaskQuadrant>('do');
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [privacyModalOpen, setPrivacyModalOpen] = useState(false);
  const [smsOpen, setSmsOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waConfig, setWaConfig] = useState<WhatsAppAlertsConfig>(DEFAULT_WHATSAPP_CONFIG);
  const [waAlerts, setWaAlerts] = useState<WhatsAppAlertItem[]>([]);
  const [waServerStatus, setWaServerStatus] = useState<WhatsAppServerStatus>({
    configured: false,
    provider: 'none',
  });
  const [lockConfig, setLockConfig] = useState<PrivacyLockConfig | null>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [focusTimerOpen, setFocusTimerOpen] = useState(false);
  const [focusInitialTaskId, setFocusInitialTaskId] = useState<string | null>(null);

  const [privacyBlur, setPrivacyBlur] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('mizan_privacy_blur') === '1';
    } catch {
      return false;
    }
  });
  const [smartRules, setSmartRules] = useState<SmartRule[]>([]);
  const [autoCarryRecurring, setAutoCarryRecurring] = useState(false);
  const [openBudgetMode, setOpenBudgetMode] = useState(true);
  const [searchOpen, setSearchOpen] = useState(false);
  const [advisorChatOpen, setAdvisorChatOpen] = useState(false);
  const [advisorInitialQuestion, setAdvisorInitialQuestion] = useState<string | null>(null);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [autoSplitConfig, setAutoSplitConfig] = useState<AutoSplitConfig>(DEFAULT_AUTO_SPLIT);
  const autoCarryRanRef = useRef<string | null>(null);
  const billAlertRanRef = useRef<string | null>(null);
  const warrantyAlertRanRef = useRef<string | null>(null);

  const [toast, setToast] = useState<string | null>(null);
  const [toastWaUrl, setToastWaUrl] = useState<string | null>(null);

  const dir = LANG_META[lang].dir;

  const handleChangeLang = (next: Lang) => {
    setLang(next);
    persistLang(next);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
  }, [lang, dir]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    document.documentElement.classList.toggle('privacy-blur', privacyBlur);
    try {
      window.localStorage.setItem('mizan_privacy_blur', privacyBlur ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [privacyBlur]);

  const showToast = (msg: string, waUrl?: string | null) => {
    setToast(msg);
    setToastWaUrl(waUrl ?? null);
    window.setTimeout(
      () => {
        setToast((prev) => {
          if (prev === msg) {
            setToastWaUrl(null);
            return null;
          }
          return prev;
        });
      },
      waUrl ? 6500 : 3200
    );
  };

  useEffect(() => {
    const fallbackTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 2500);
    const unsub = onAuthStateChanged(
      auth,
      (fbUser) => {
        window.clearTimeout(fallbackTimer);
        setUser(fbUser);
        setAuthReady(true);
        if (!fbUser) {
          setSettings(null);
          setTransactions([]);
          setBudgets([]);
          setWallets([]);
          setTransfers([]);
          setDebts([]);
          setAssets([]);
          setNetWorthSnapshots([]);
          setGoals([]);
          setTasks([]);
          setFocusSessions([]);
        }
      },
      () => {
        window.clearTimeout(fallbackTimer);
        setAuthReady(true);
      }
    );
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
  }, []);

  const uid = user?.uid ?? null;

  useEffect(() => {
    if (!uid) {
      setLockConfig(null);
      setIsLocked(false);
      setWaConfig(DEFAULT_WHATSAPP_CONFIG);
      setWaAlerts([]);
      setWaServerStatus({ configured: false, provider: 'none' });
      setSmartRules([]);
      setAutoCarryRecurring(false);
      setOpenBudgetMode(true);
      setAutoSplitConfig(DEFAULT_AUTO_SPLIT);
      autoCarryRanRef.current = null;
      return;
    }
    const cfg = loadLockConfig(uid);
    setLockConfig(cfg);
    setIsLocked(cfg.enabled);
    setWaConfig(loadWhatsAppConfig(uid));
    setWaAlerts(loadWhatsAppLog(uid));
    setSmartRules(loadSmartRules(uid));
    setAutoSplitConfig(loadAutoSplitConfig(uid));
    try {
      setAutoCarryRecurring(window.localStorage.getItem(`mizan_auto_recurring_${uid}`) === '1');
      setOpenBudgetMode(window.localStorage.getItem(`mizan_open_budget_${uid}`) !== '0');
    } catch {
      setAutoCarryRecurring(false);
    }
    if (user) {
      void user
        .getIdToken()
        .then((tok) => fetchWhatsAppServerStatus(tok))
        .then((status) => setWaServerStatus(status))
        .catch(() => setWaServerStatus({ configured: false, provider: 'none' }));
    }
  }, [uid, user]);

  const computeCurrentBalanceSnapshot = () => {
    const monthPrefix = getCurrentMonthPrefix();
    const todayISO = getOffsetDateISO(0);
    const monthTx = transactions.filter((t) => t.date.startsWith(monthPrefix));
    const salaryIncome = monthTx
      .filter((t) => t.type === 'income' && t.category === 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const sideWorkIncome = monthTx
      .filter((t) => t.type === 'income' && t.category !== 'راتب شهري')
      .reduce((s, t) => s + t.amount, 0);
    const monthExpense = monthTx
      .filter((t) => t.type === 'expense' && t.bucket !== 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const monthSavings = monthTx
      .filter((t) => t.type === 'expense' && t.bucket === 'savings')
      .reduce((s, t) => s + t.amount, 0);
    const baseMonthly =
      salaryIncome > 0 ? salaryIncome : settings?.monthlyIncomeTarget || 0;
    const remainingCash = baseMonthly + sideWorkIncome - monthExpense - monthSavings;
    const todayIncome = monthTx
      .filter((t) => t.date === todayISO && t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const todayExpense = monthTx
      .filter((t) => t.date === todayISO && t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    return {
      baseMonthly,
      sideWorkIncome,
      monthExpense,
      monthSavings,
      remainingCash,
      todayIncome,
      todayExpense,
    };
  };

  const handleSaveWaConfig = (next: WhatsAppAlertsConfig) => {
    setWaConfig(next);
    if (uid) saveWhatsAppConfig(uid, next);
  };

  const handleMarkWaRead = () => {
    setWaAlerts((prev) => {
      const next = prev.map((a) => ({ ...a, read: true }));
      if (uid) saveWhatsAppLog(uid, next);
      return next;
    });
  };

  const handleClearWaLog = () => {
    setWaAlerts([]);
    if (uid) saveWhatsAppLog(uid, []);
  };

  const handleSaveSmartRules = (next: SmartRule[]) => {
    setSmartRules(next);
    if (uid) saveSmartRules(uid, next);
  };

  const handleSaveAutoSplitConfig = (next: AutoSplitConfig) => {
    setAutoSplitConfig(next);
    if (uid) saveAutoSplitConfig(uid, next);
  };

  const handleImportCsvBatch = async (items: TransactionInput[]) => {
    if (!uid || items.length === 0) return;
    for (const item of items) {
      await createTransaction(uid, item);
    }
  };

  const handleToggleAutoCarryRecurring = (enabled: boolean) => {
    setAutoCarryRecurring(enabled);
    if (!uid) return;
    try {
      window.localStorage.setItem(`mizan_auto_recurring_${uid}`, enabled ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  };

  const handleToggleOpenBudgetMode = (open: boolean) => {
    setOpenBudgetMode(open);
    if (uid) {
      try {
        window.localStorage.setItem(`mizan_open_budget_${uid}`, open ? '1' : '0');
      } catch {
        // ignore storage errors
      }
    }
    showToast(open ? UI_COPY.openBudget.toastOpened[lang] : UI_COPY.openBudget.toastCapped[lang]);
  };

  const handleCarryOverRecurring = async (items: TransactionInput[]) => {
    if (!uid || items.length === 0) return;
    const currentMonth = getCurrentMonthPrefix();
    for (const item of items) {
      await createTransaction(uid, item);
    }
    try {
      window.localStorage.setItem(`mizan_auto_carried_${uid}_${currentMonth}`, '1');
    } catch {
      // ignore storage errors
    }
    showToast(UI_COPY.recurring.carriedToast[lang]);
  };

  useEffect(() => {
    if (!uid || !settings || !autoCarryRecurring || transactions.length === 0) return;
    const currentMonth = getCurrentMonthPrefix();
    const runKey = `${uid}_${currentMonth}`;
    if (autoCarryRanRef.current === runKey) return;
    try {
      if (window.localStorage.getItem(`mizan_auto_carried_${runKey}`) === '1') {
        autoCarryRanRef.current = runKey;
        return;
      }
    } catch {
      return;
    }
    const candidates = computeRecurringCandidates(transactions, settings, currentMonth, lang);
    autoCarryRanRef.current = runKey;
    try {
      window.localStorage.setItem(`mizan_auto_carried_${runKey}`, '1');
    } catch {
      // ignore storage errors
    }
    if (candidates.length === 0) return;
    void (async () => {
      for (const c of candidates) {
        await createTransaction(uid, c.input);
      }
      showToast(UI_COPY.recurring.carriedToast[lang]);
    })();
  }, [uid, settings, autoCarryRecurring, transactions, lang]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (uid && !isLocked) setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [uid, isLocked]);

  useEffect(() => {
    if (!uid || transactions.length === 0) return;
    const todayISO = getOffsetDateISO(0);
    const guardKey = `mizan_bill_alert_${uid}_${todayISO}`;
    if (billAlertRanRef.current === guardKey) return;
    try {
      if (window.localStorage.getItem(guardKey) === '1') {
        billAlertRanRef.current = guardKey;
        return;
      }
    } catch {
      return;
    }
    const bills = computeUpcomingBills(
      transactions,
      wallets,
      transfers,
      getCurrentMonthPrefix()
    );
    if (bills.length === 0) return;
    billAlertRanRef.current = guardKey;
    try {
      window.localStorage.setItem(guardKey, '1');
    } catch {
      // ignore storage errors
    }
    const first = bills[0];
    const cur: CurrencyCode = settings?.currency ?? 'XOF';
    const summary = bills
      .slice(0, 3)
      .map((b) => `${b.title}: ${formatMoney(b.amount, cur)}`)
      .join(' · ');
    const waUrl = triggerWhatsAppAlert({
      event: 'budget',
      eventLabel: UI_COPY.upcomingBills.waAlertHeader[lang],
      details: summary,
      amount: first.amount,
      isPositive: false,
    });
    showToast(`${UI_COPY.upcomingBills.title[lang]} — ${first.title}`, waUrl);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, transactions, wallets, transfers, lang]);

  useEffect(() => {
    if (!uid) return;
    const todayISO = getOffsetDateISO(0);
    const guardKey = `mizan_warranty_alert_${uid}_${todayISO}`;
    if (warrantyAlertRanRef.current === guardKey) return;
    try {
      if (window.localStorage.getItem(guardKey) === '1') {
        warrantyAlertRanRef.current = guardKey;
        return;
      }
    } catch {
      return;
    }
    const expiring = computeExpiringWarranties(loadWarranties(uid), 15);
    if (expiring.length === 0) return;
    warrantyAlertRanRef.current = guardKey;
    try {
      window.localStorage.setItem(guardKey, '1');
    } catch {
      // ignore storage errors
    }
    const first = expiring[0];
    const details = expiring
      .slice(0, 3)
      .map((w) => `${w.itemName} (${w.daysLeft}d)`)
      .join(' · ');
    const waUrl = triggerWhatsAppAlert({
      event: 'budget',
      eventLabel: UI_COPY.warranties.waAlertHeader[lang],
      details,
      amount: first.price,
      isPositive: false,
    });
    showToast(
      `${UI_COPY.warranties.waAlertHeader[lang]}: ${first.itemName} (${first.daysLeft} ${UI_COPY.warranties.daysLeftWord[lang]})`,
      waUrl
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, lang]);

  const handleSendWaAutoNow = async (phone: string, message: string): Promise<boolean> => {
    if (!user) return false;
    const idToken = await user.getIdToken();
    const res = await sendWhatsAppViaServer(idToken, phone, message);
    return Boolean(res.sent);
  };

  const triggerWhatsAppAlert = (params: {
    event: WhatsAppEventKey;
    eventLabel: string;
    details: string;
    amount?: number;
    isPositive?: boolean;
    deltaRemaining?: number;
  }): string | null => {
    if (!uid || !waConfig.enabled || !waConfig.events[params.event]) return null;
    if (!isValidWhatsAppPhone(waConfig.fullPhone)) return null;

    const snap = computeCurrentBalanceSnapshot();
    const nextRemaining = snap.remainingCash + (params.deltaRemaining ?? 0);
    const currency: CurrencyCode = settings?.currency ?? 'XOF';
    const message = buildEventMessage({
      lang,
      eventLabel: params.eventLabel,
      details: params.details,
      amount: params.amount,
      isPositive: params.isPositive,
      remainingCash: nextRemaining,
      currency,
    });

    const alertId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const newItem: WhatsAppAlertItem = {
      id: alertId,
      event: params.event,
      title: params.eventLabel,
      message,
      createdAt: new Date().toISOString(),
      read: false,
      delivery: 'ready',
    };

    setWaAlerts((prev) => {
      const next = [newItem, ...prev].slice(0, 40);
      saveWhatsAppLog(uid, next);
      return next;
    });

    if (waServerStatus.configured && user) {
      void user
        .getIdToken()
        .then((tok) => sendWhatsAppViaServer(tok, waConfig.fullPhone, message))
        .then((res) => {
          setWaAlerts((prev) => {
            const next = prev.map((a) =>
              a.id === alertId
                ? { ...a, delivery: res.sent ? ('sent' as const) : ('failed' as const) }
                : a
            );
            saveWhatsAppLog(uid, next);
            return next;
          });
        })
        .catch(() => {
          setWaAlerts((prev) => {
            const next = prev.map((a) =>
              a.id === alertId ? { ...a, delivery: 'failed' as const } : a
            );
            saveWhatsAppLog(uid, next);
            return next;
          });
        });
      return null;
    }

    return waConfig.promptAfterAction ? buildWaMeUrl(waConfig.fullPhone, message) : null;
  };

  useEffect(() => {
    if (!lockConfig?.enabled || !lockConfig.lockOnHide) return;
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setIsLocked(true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [lockConfig?.enabled, lockConfig?.lockOnHide]);

  useEffect(() => {
    if (!lockConfig?.enabled || isLocked || lockConfig.autoLockMinutes <= 0) return;
    const timeoutMs = lockConfig.autoLockMinutes * 60_000;
    let timer = window.setTimeout(() => setIsLocked(true), timeoutMs);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIsLocked(true), timeoutMs);
    };
    const events: (keyof WindowEventMap)[] = ['pointerdown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [lockConfig?.enabled, lockConfig?.autoLockMinutes, isLocked]);

  const handleUpdateLockConfig = (next: PrivacyLockConfig) => {
    setLockConfig(next);
    if (uid) {
      saveLockConfig(uid, next);
    }
  };

  const handleForgotPinReset = async () => {
    if (uid) {
      clearLockConfig(uid);
    }
    setLockConfig(null);
    setIsLocked(false);
    await signOut(auth);
  };

  const handleRestoreBackup = async (payload: MizanBackupPayload) => {
    if (!uid) return;
    if (payload.settings && Object.keys(payload.settings).length > 0) {
      await updateUserSettings(uid, {
        displayName: payload.settings.displayName,
        currency: payload.settings.currency,
        monthlyIncomeTarget: payload.settings.monthlyIncomeTarget,
        needsPct: payload.settings.needsPct,
        wantsPct: payload.settings.wantsPct,
        savingsPct: payload.settings.savingsPct,
        theme: payload.settings.theme,
      });
    }
    for (const w of payload.wallets.slice(0, 20)) {
      if (w && typeof w.name === 'string' && w.name.trim()) {
        await createWallet(uid, {
          name: w.name,
          type: w.type || 'other',
          initialBalance: Number(w.initialBalance) || 0,
        });
      }
    }
    for (const tx of payload.transactions.slice(0, 80)) {
      if (tx && typeof tx.title === 'string' && Number(tx.amount) > 0) {
        await createTransaction(uid, {
          type: tx.type === 'income' ? 'income' : 'expense',
          title: tx.title,
          amount: Number(tx.amount),
          category: tx.category || 'أخرى',
          bucket: tx.bucket || 'needs',
          date: tx.date,
          isRecurring: Boolean(tx.isRecurring),
          notes: tx.notes || '',
          walletId: tx.walletId,
          space: tx.space,
        });
      }
    }
    for (const b of payload.budgets.slice(0, 25)) {
      if (b && typeof b.category === 'string' && Number(b.monthlyLimit) > 0) {
        await upsertCategoryBudget(
          uid,
          b.category,
          Number(b.monthlyLimit),
          b.bucket || 'needs'
        );
      }
    }
    for (const dr of payload.debts.slice(0, 40)) {
      if (dr && typeof dr.title === 'string' && Number(dr.totalAmount) > 0) {
        await createDebt(uid, {
          kind: dr.kind === 'owed_to_me' ? 'owed_to_me' : 'owed_by_me',
          personName: dr.personName || '—',
          title: dr.title,
          totalAmount: Number(dr.totalAmount),
          paidAmount: Number(dr.paidAmount) || 0,
          monthlyInstallment: Number(dr.monthlyInstallment) || 0,
          dueDate: dr.dueDate,
          notes: dr.notes || '',
        });
      }
    }
    for (const g of payload.goals.slice(0, 25)) {
      if (g && typeof g.title === 'string' && Number(g.targetAmount) > 0) {
        await createGoal(uid, {
          title: g.title,
          category: g.category || 'other',
          targetAmount: Number(g.targetAmount),
          currentAmount: Number(g.currentAmount) || 0,
          monthlyContribution: Number(g.monthlyContribution) || 0,
          deadline: g.deadline,
        });
      }
    }
    for (const tk of payload.tasks.slice(0, 30)) {
      if (tk && typeof tk.title === 'string' && tk.title.trim()) {
        await createTask(uid, {
          title: tk.title,
          project: tk.project || 'General',
          quadrant: tk.quadrant || 'do',
          status: tk.status || 'todo',
          dueDate: tk.dueDate,
          estimatedMinutes: Number(tk.estimatedMinutes) || 30,
          actualMinutes: Number(tk.actualMinutes) || 0,
          potentialValue: Number(tk.potentialValue) || 0,
          isTopThree: Boolean(tk.isTopThree),
          notes: tk.notes || '',
        });
      }
    }
  };

  useEffect(() => {
    if (!authReady || !uid) return;
    setLoadingData(true);

    const settingsRef = doc(db, 'users', uid);
    const unsubSettings = onSnapshot(
      settingsRef,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<UserSettings, 'id'>;
          setSettings({ id: snap.id, ...data });
          setTheme(data.theme === 'dark' ? 'dark' : 'light');
          const migKey = `mizan_xof_default_${uid}`;
          if (data.currency === 'SAR' && !localStorage.getItem(migKey)) {
            localStorage.setItem(migKey, '1');
            void updateUserSettings(uid, { currency: 'XOF' }).catch(() => {});
          }
        } else {
          void initializeUserSettings(uid, auth.currentUser?.displayName || UI_COPY.brand[lang]);
        }
        setLoadingData(false);
      },
      (error) => {
        setLoadingData(false);
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    );

    const txQuery = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerId', '==', uid),
      limit(150)
    );
    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TransactionItem, 'id'>),
        }));
        list.sort((a, b) => b.date.localeCompare(a.date));
        setTransactions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/transactions`);
      }
    );

    const budgetsQuery = query(
      collection(db, 'users', uid, 'budgets'),
      where('ownerId', '==', uid),
      limit(40)
    );
    const unsubBudgets = onSnapshot(
      budgetsQuery,
      (snap) => {
        setBudgets(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryBudget, 'id'>) }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/budgets`);
      }
    );

    const goalsQuery = query(
      collection(db, 'users', uid, 'goals'),
      where('ownerId', '==', uid),
      limit(40)
    );
    const unsubGoals = onSnapshot(
      goalsQuery,
      (snap) => {
        setGoals(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SavingsGoal, 'id'>) }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/goals`);
      }
    );

    const tasksQuery = query(
      collection(db, 'users', uid, 'tasks'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubTasks = onSnapshot(
      tasksQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkTask, 'id'>) }));
        list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        setTasks(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/tasks`);
      }
    );

    const focusQuery = query(
      collection(db, 'users', uid, 'focusSessions'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const unsubFocus = onSnapshot(
      focusQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FocusSession, 'id'>),
        }));
        list.sort((a, b) => b.completedDate.localeCompare(a.completedDate));
        setFocusSessions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/focusSessions`);
      }
    );

    const walletsQuery = query(
      collection(db, 'users', uid, 'wallets'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const unsubWallets = onSnapshot(
      walletsQuery,
      (snap) => {
        setWallets(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WalletAccount, 'id'>) }))
        );
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/wallets`);
      }
    );

    const transfersQuery = query(
      collection(db, 'users', uid, 'transfers'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubTransfers = onSnapshot(
      transfersQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<WalletTransfer, 'id'>),
        }));
        list.sort((a, b) => b.date.localeCompare(a.date));
        setTransfers(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/transfers`);
      }
    );

    const debtsQuery = query(
      collection(db, 'users', uid, 'debts'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const unsubDebts = onSnapshot(
      debtsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<DebtRecord, 'id'>),
        }));
        list.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
        setDebts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/debts`);
      }
    );

    const assetsQuery = query(
      collection(db, 'users', uid, 'assets'),
      where('ownerId', '==', uid),
      limit(100)
    );
    const unsubAssets = onSnapshot(
      assetsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<AssetItem, 'id'>),
        }));
        list.sort((a, b) => b.currentValue - a.currentValue);
        setAssets(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/assets`);
      }
    );

    const snapshotsQuery = query(
      collection(db, 'users', uid, 'netWorthSnapshots'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const unsubSnapshots = onSnapshot(
      snapshotsQuery,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<NetWorthSnapshot, 'id'>),
        }));
        list.sort((a, b) => a.month.localeCompare(b.month));
        setNetWorthSnapshots(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/netWorthSnapshots`);
      }
    );

    return () => {
      unsubSettings();
      unsubTx();
      unsubBudgets();
      unsubGoals();
      unsubTasks();
      unsubFocus();
      unsubWallets();
      unsubTransfers();
      unsubDebts();
      unsubAssets();
      unsubSnapshots();
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err && typeof err.code === 'string'
          ? err.code
          : '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          lang === 'en'
            ? `Domain "${host}" is not authorized for Google Sign-In. Add it in Firebase Console → Authentication → Settings → Authorized domains.`
            : lang === 'fr'
              ? `Le domaine « ${host} » n’est pas autorisé. Ajoutez-le dans Firebase Console → Authentication → Settings → Authorized domains.`
              : `النطاق «${host}» غير مصرح له بتسجيل الدخول عبر Google. افتح Firebase Console ← Authentication ← Settings ← Authorized domains وأضف «${host}».`
        );
      } else if (code === 'auth/popup-blocked') {
        setAuthError(UI_COPY.landing.authErrorMsg[lang]);
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(
          lang === 'en'
            ? 'Sign-in window was closed before completing login. Please try again.'
            : lang === 'fr'
              ? 'La fenêtre de connexion a été fermée avant la fin. Veuillez réessayer.'
              : 'تم إغلاق نافذة تسجيل الدخول قبل إتمام العملية. يرجى المحاولة مرة أخرى.'
        );
      } else if (code === 'auth/network-request-failed') {
        setAuthError(
          lang === 'en'
            ? 'Network error during sign-in. Check your connection and try again.'
            : lang === 'fr'
              ? 'Erreur réseau lors de la connexion. Vérifiez votre connexion.'
              : 'تعذر الاتصال بالشبكة أثناء تسجيل الدخول. تحقّق من الإنترنت وأعد المحاولة.'
        );
      } else if (code === 'auth/operation-not-allowed') {
        setAuthError(
          lang === 'en'
            ? 'Google Sign-In is disabled in Firebase Authentication settings.'
            : lang === 'fr'
              ? 'La connexion Google est désactivée dans Firebase Authentication.'
              : 'تسجيل الدخول عبر Google غير مفعّل في إعدادات Firebase Authentication.'
        );
      } else {
        setAuthError(
          code ? `${UI_COPY.landing.authErrorMsg[lang]} (${code})` : UI_COPY.landing.authErrorMsg[lang]
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleToggleTheme = async () => {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    if (uid && settings) {
      await updateUserSettings(uid, { theme: next });
    }
  };

  const handleSaveTransaction = async (input: TransactionInput, editingId?: string) => {
    if (!uid) return;
    if (editingId) {
      await updateTransaction(uid, editingId, input);
      const waUrl = triggerWhatsAppAlert({
        event: input.type === 'income' ? 'income' : 'expense',
        eventLabel: lang === 'en' ? 'Updated Entry' : lang === 'fr' ? 'Opération modifiée' : 'تعديل حركة مالية',
        details: input.title,
        amount: input.amount,
        isPositive: input.type === 'income',
      });
      showToast(
        lang === 'en' ? 'Transaction updated.' : lang === 'fr' ? 'Opération mise à jour.' : 'تم تحديث الحركة.',
        waUrl
      );
    } else {
      await createTransaction(uid, input);
      const isSideWork = input.type === 'income' && input.category !== 'راتب شهري';
      let autoSplitNote: string | null = null;
      if (isSideWork && autoSplitConfig.enabled && autoSplitConfig.pct > 0) {
        const splitAmount = Math.round((input.amount * autoSplitConfig.pct) / 100);
        if (splitAmount > 0) {
          const cur: CurrencyCode = settings?.currency ?? 'XOF';
          const matchedGoal =
            autoSplitConfig.targetType === 'goal' && autoSplitConfig.targetGoalId
              ? goals.find((g) => g.id === autoSplitConfig.targetGoalId)
              : undefined;
          if (matchedGoal) {
            await contributeToGoal(uid, matchedGoal.id, matchedGoal.currentAmount + splitAmount);
            autoSplitNote = `${UI_COPY.autoSplit.splitAppliedToast[lang]} ${formatMoney(splitAmount, cur)} → ${matchedGoal.title}`;
          } else {
            await createTransaction(uid, {
              type: 'expense',
              title: `${UI_COPY.autoSplit.targetSavingsTx[lang]} (${autoSplitConfig.pct}%): ${input.title}`.slice(0, 120),
              amount: splitAmount,
              category: 'الادخار والاستثمار',
              bucket: 'savings',
              date: input.date,
              isRecurring: false,
              notes: `Auto-split ${autoSplitConfig.pct}%`,
              walletId: autoSplitConfig.targetWalletId || input.walletId,
              space: input.space ?? 'work',
            });
            autoSplitNote = `${UI_COPY.autoSplit.splitAppliedToast[lang]} ${formatMoney(splitAmount, cur)} (${autoSplitConfig.pct}%)`;
          }
        }
      }
      const deltaRemaining = input.type === 'income' ? input.amount : -input.amount;
      const waUrl = triggerWhatsAppAlert({
        event: input.type === 'income' ? 'income' : 'expense',
        eventLabel: isSideWork
          ? UI_COPY.sideWork.badge[lang]
          : input.type === 'income'
            ? lang === 'en' ? 'New Income' : lang === 'fr' ? 'Nouveau revenu' : 'دخل جديد'
            : lang === 'en' ? 'New Expense' : lang === 'fr' ? 'Nouvelle dépense' : 'مصروف جديد',
        details: input.title,
        amount: input.amount,
        isPositive: input.type === 'income',
        deltaRemaining,
      });

      if (input.type === 'expense' && !openBudgetMode) {
        const cap = budgets.find((b) => b.category === input.category);
        if (cap && cap.monthlyLimit > 0) {
          const monthPrefix = getCurrentMonthPrefix();
          const spentSoFar = transactions
            .filter(
              (t) =>
                t.date.startsWith(monthPrefix) &&
                t.type === 'expense' &&
                t.category === input.category
            )
            .reduce((s, t) => s + t.amount, 0);
          const nextSpent = spentSoFar + input.amount;
          const pct = Math.round((nextSpent / cap.monthlyLimit) * 100);
          if (pct >= 80) {
            triggerWhatsAppAlert({
              event: 'budget',
              eventLabel:
                pct > 100
                  ? lang === 'en' ? 'Budget Exceeded' : lang === 'fr' ? 'Budget dépassé' : 'تجاوز سقف الفئة'
                  : lang === 'en' ? 'Budget Near Limit' : lang === 'fr' ? 'Plafond proche' : 'اقتراب من سقف الفئة',
              details: `${input.category} (${pct}%)`,
              amount: nextSpent,
              isPositive: false,
              deltaRemaining,
            });
          }
        }
      }

      const monthPrefixNow = getCurrentMonthPrefix();
      const todayISONow = getOffsetDateISO(0);
      const isTxThisMonth = input.date.startsWith(monthPrefixNow);
      const isTxToday = input.date === todayISONow;
      let recoveryToast: string | null = null;
      let recoveryWaUrl: string | null = null;

      if (isTxThisMonth && input.type === 'expense' && input.bucket !== 'savings') {
        const nextRecovery = computeDailyRecovery({
          transactions,
          settings,
          monthPrefix: monthPrefixNow,
          todayISO: todayISONow,
          extraMonthExpense: input.amount,
          extraTodayExpense: isTxToday ? input.amount : 0,
        });
        const cur: CurrencyCode = settings?.currency ?? 'XOF';
        const autoLimit =
          nextRecovery.newDailyTomorrow > 0
            ? nextRecovery.newDailyTomorrow
            : nextRecovery.safeDailyNow;

        if (nextRecovery.status === 'over_today' || nextRecovery.status === 'critical') {
          const da = UI_COPY.dailyAlerts;
          recoveryToast =
            nextRecovery.status === 'critical'
              ? `${da.criticalTitle[lang]} ${da.autoNewLimitSuffix[lang]} ${formatMoney(0, cur)}`
              : `${da.overToastPrefix[lang]} ${formatMoney(nextRecovery.overrunToday, cur)} ${da.autoNewLimitSuffix[lang]} ${formatMoney(autoLimit, cur)}`;
          const pauseLine =
            nextRecovery.pauseDaysNeeded > 0
              ? `\n${da.waPauseLine[lang]}: ${nextRecovery.pauseDaysNeeded}`
              : '';
          const sideLine =
            nextRecovery.sideIncomeToOffset > 0
              ? `\n${da.waSideNeededLine[lang]}: +${formatMoney(nextRecovery.sideIncomeToOffset, cur)}`
              : '';
          recoveryWaUrl = triggerWhatsAppAlert({
            event: 'budget',
            eventLabel: da.waDailyOverLabel[lang],
            details: `${da.autoAdjustedLine[lang]} ${formatMoney(autoLimit, cur)}${pauseLine}${sideLine}`,
            amount: nextRecovery.overrunToday > 0 ? nextRecovery.overrunToday : input.amount,
            isPositive: false,
            deltaRemaining,
          });
        } else if (nextRecovery.status === 'pace_warn') {
          const da = UI_COPY.dailyAlerts;
          recoveryToast = `${da.paceTitle[lang]} — ${da.paceCutHint[lang]} ${formatMoney(nextRecovery.cutPerDay, cur)}`;
        }
      } else if (isTxThisMonth && input.type === 'income') {
        const prevRecovery = computeDailyRecovery({
          transactions,
          settings,
          monthPrefix: monthPrefixNow,
          todayISO: todayISONow,
        });
        const nextRecovery = computeDailyRecovery({
          transactions,
          settings,
          monthPrefix: monthPrefixNow,
          todayISO: todayISONow,
          extraMonthIncome: input.amount,
        });
        if (prevRecovery.status !== 'on_track' && nextRecovery.status === 'on_track') {
          const cur: CurrencyCode = settings?.currency ?? 'XOF';
          const da = UI_COPY.dailyAlerts;
          recoveryToast = `${da.recoveredToast[lang]} ${formatMoney(nextRecovery.safeDailyNow, cur)}`;
          recoveryWaUrl = triggerWhatsAppAlert({
            event: 'budget',
            eventLabel: da.waRecoveredLabel[lang],
            details: `${da.autoAdjustedLine[lang]} ${formatMoney(nextRecovery.safeDailyNow, cur)}`,
            amount: input.amount,
            isPositive: true,
            deltaRemaining,
          });
        }
      }

      if (recoveryToast) {
        showToast(recoveryToast, recoveryWaUrl ?? waUrl);
      } else if (autoSplitNote) {
        showToast(autoSplitNote, waUrl);
      } else if (isSideWork) {
        showToast(UI_COPY.sideWork.addedToast[lang], waUrl);
      } else if (input.type === 'income') {
        showToast(
          lang === 'en' ? 'Income added.' : lang === 'fr' ? 'Revenu ajouté.' : 'تم تسجيل الدخل وإضافته للمتبقي.',
          waUrl
        );
      } else {
        showToast(
          lang === 'en' ? 'Transaction added.' : lang === 'fr' ? 'Opération ajoutée.' : 'تم تسجيل المصروف بنجاح.',
          waUrl
        );
      }
    }
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (!uid) return;
    const target = transactions.find((t) => t.id === txId);
    await deleteTransaction(uid, txId);
    const waUrl = triggerWhatsAppAlert({
      event: 'delete',
      eventLabel: lang === 'en' ? 'Entry Deleted' : lang === 'fr' ? 'Opération supprimée' : 'حذف حركة',
      details: target ? target.title : txId,
      amount: target?.amount,
      isPositive: target ? target.type === 'expense' : undefined,
      deltaRemaining: target ? (target.type === 'income' ? -target.amount : target.amount) : 0,
    });
    showToast(
      lang === 'en' ? 'Transaction deleted.' : lang === 'fr' ? 'Opération supprimée.' : 'تم حذف الحركة.',
      waUrl
    );
  };

  const handleDeleteDayTransactions = async (dateISO: string, txIds: string[]) => {
    if (!uid || txIds.length === 0) return;
    await deleteTransactionsBatch(uid, txIds);
    const waUrl = triggerWhatsAppAlert({
      event: 'delete',
      eventLabel: lang === 'en' ? 'Day Cleared' : lang === 'fr' ? 'Journée supprimée' : 'حذف سجل يوم',
      details: `${dateISO} (${txIds.length})`,
    });
    showToast(UI_COPY.daily.deletedToast[lang], waUrl);
  };

  const handleUpsertBudget = async (
    category: string,
    monthlyLimit: number,
    bucket: ExpenseBucket,
    existingId?: string
  ) => {
    if (!uid) return;
    await upsertCategoryBudget(uid, category, monthlyLimit, bucket, existingId);
    showToast(lang === 'en' ? 'Category cap saved.' : lang === 'fr' ? 'Plafond enregistré.' : 'تم حفظ سقف الفئة.');
  };

  const handleDeleteBudget = async (budgetId: string) => {
    if (!uid) return;
    await deleteCategoryBudget(uid, budgetId);
    showToast(lang === 'en' ? 'Category cap removed.' : lang === 'fr' ? 'Plafond supprimé.' : 'تم حذف السقف.');
  };

  const handleCreateWallet = async (input: WalletInput) => {
    if (!uid) return;
    await createWallet(uid, input);
    const waUrl = triggerWhatsAppAlert({
      event: 'wallet',
      eventLabel: lang === 'en' ? 'Wallet Added' : lang === 'fr' ? 'Portefeuille ajouté' : 'إضافة محفظة',
      details: input.name,
      amount: input.initialBalance,
      isPositive: true,
    });
    showToast(
      lang === 'en' ? 'Wallet added.' : lang === 'fr' ? 'Portefeuille ajouté.' : 'تمت إضافة المحفظة.',
      waUrl
    );
  };

  const handleUpdateWallet = async (walletId: string, input: WalletInput) => {
    if (!uid) return;
    await updateWallet(uid, walletId, input);
    showToast(lang === 'en' ? 'Wallet updated.' : lang === 'fr' ? 'Portefeuille mis à jour.' : 'تم تحديث المحفظة.');
  };

  const handleDeleteWallet = async (walletId: string) => {
    if (!uid) return;
    await deleteWallet(uid, walletId);
    showToast(lang === 'en' ? 'Wallet deleted.' : lang === 'fr' ? 'Portefeuille supprimé.' : 'تم حذف المحفظة.');
  };

  const handleCreateTransfer = async (input: TransferInput) => {
    if (!uid) return;
    await createTransfer(uid, input);
    const waUrl = triggerWhatsAppAlert({
      event: 'transfer',
      eventLabel: lang === 'en' ? 'Wallet Transfer' : lang === 'fr' ? 'Transfert' : 'تحويل بين المحافظ',
      details: input.notes || `${input.fromWalletId} → ${input.toWalletId}`,
      amount: input.amount,
      isPositive: true,
    });
    showToast(
      lang === 'en' ? 'Transfer recorded.' : lang === 'fr' ? 'Transfert enregistré.' : 'تم تسجيل التحويل بين المحافظ.',
      waUrl
    );
  };

  const handleDeleteTransfer = async (transferId: string) => {
    if (!uid) return;
    await deleteTransfer(uid, transferId);
    showToast(lang === 'en' ? 'Transfer deleted.' : lang === 'fr' ? 'Transfert supprimé.' : 'تم حذف التحويل.');
  };

  const handleCreateDebt = async (input: DebtInput) => {
    if (!uid) return;
    await createDebt(uid, input);
    const waUrl = triggerWhatsAppAlert({
      event: 'debt',
      eventLabel: lang === 'en' ? 'Debt Record Added' : lang === 'fr' ? 'Dette ajoutée' : 'إضافة دين أو قسط',
      details: input.personName,
      amount: input.totalAmount,
      isPositive: input.kind === 'owed_to_me',
    });
    showToast(
      lang === 'en' ? 'Record added.' : lang === 'fr' ? 'Enregistrement ajouté.' : 'تمت إضافة السجل بنجاح.',
      waUrl
    );
  };

  const handleUpdateDebt = async (debtId: string, input: DebtInput) => {
    if (!uid) return;
    await updateDebt(uid, debtId, input);
    showToast(lang === 'en' ? 'Record updated.' : lang === 'fr' ? 'Enregistrement mis à jour.' : 'تم تحديث السجل.');
  };

  const handleRecordDebtPayment = async (debtId: string, newPaidAmount: number) => {
    if (!uid) return;
    const debt = debts.find((d) => d.id === debtId);
    const paidDelta = debt ? Math.max(0, newPaidAmount - debt.paidAmount) : newPaidAmount;
    await recordDebtPayment(uid, debtId, newPaidAmount);
    const waUrl = triggerWhatsAppAlert({
      event: 'debt',
      eventLabel: lang === 'en' ? 'Debt Payment Logged' : lang === 'fr' ? 'Paiement enregistré' : 'تسجيل دفعة دين',
      details: debt ? debt.personName : debtId,
      amount: paidDelta,
      isPositive: debt?.kind === 'owed_to_me',
    });
    showToast(
      lang === 'en' ? 'Payment logged.' : lang === 'fr' ? 'Paiement enregistré.' : 'تم تسجيل الدفعة بنجاح.',
      waUrl
    );
  };

  const handleDeleteDebt = async (debtId: string) => {
    if (!uid) return;
    await deleteDebt(uid, debtId);
    showToast(lang === 'en' ? 'Record deleted.' : lang === 'fr' ? 'Enregistrement supprimé.' : 'تم حذف السجل.');
  };

  const handleCreateAsset = async (input: AssetInput) => {
    if (!uid) return;
    await createAsset(uid, input);
    showToast(UI_COPY.networth.assetSavedToast[lang]);
  };

  const handleUpdateAsset = async (assetId: string, input: AssetInput) => {
    if (!uid) return;
    await updateAsset(uid, assetId, input);
    showToast(UI_COPY.networth.assetSavedToast[lang]);
  };

  const handleDeleteAsset = async (assetId: string) => {
    if (!uid) return;
    await deleteAsset(uid, assetId);
    showToast(UI_COPY.networth.assetDeletedToast[lang]);
  };

  const handleSaveNetWorthSnapshot = async (input: NetWorthSnapshotInput, exists: boolean) => {
    if (!uid) return;
    await upsertNetWorthSnapshot(uid, input, exists);
    showToast(UI_COPY.networth.snapshotSavedToast[lang]);
  };

  const handleDeleteNetWorthSnapshot = async (snapshotId: string) => {
    if (!uid) return;
    await deleteNetWorthSnapshot(uid, snapshotId);
    showToast(UI_COPY.networth.snapshotDeletedToast[lang]);
  };

  const handleSaveGoal = async (input: GoalInput, editingId?: string) => {
    if (!uid) return;
    if (editingId) {
      await updateGoal(uid, editingId, input);
    } else {
      await createGoal(uid, input);
      triggerWhatsAppAlert({
        event: 'goal',
        eventLabel: lang === 'en' ? 'New Savings Goal' : lang === 'fr' ? 'Nouvel objectif' : 'هدف ادخار جديد',
        details: input.title,
        amount: input.targetAmount,
        isPositive: true,
      });
    }
    showToast(lang === 'en' ? 'Goal saved.' : lang === 'fr' ? 'Objectif enregistré.' : 'تم حفظ الهدف.');
  };

  const handleContributeGoal = async (
    goalId: string,
    newCurrentAmount: number,
    note?: string
  ) => {
    if (!uid) return;
    const goal = goals.find((g) => g.id === goalId);
    const clampedNext = Math.max(0, newCurrentAmount);
    const isWithdraw = goal ? clampedNext < goal.currentAmount : false;
    const delta = goal ? Math.abs(clampedNext - goal.currentAmount) : clampedNext;
    await contributeToGoal(uid, goalId, clampedNext);
    const detailsText = [goal ? goal.title : goalId, note?.trim()].filter(Boolean).join(' — ');
    const waUrl = triggerWhatsAppAlert({
      event: 'goal',
      eventLabel: isWithdraw
        ? lang === 'en'
          ? 'Savings Withdrawal'
          : lang === 'fr'
            ? 'Retrait épargne'
            : 'سحب / استعمال من المدخرات'
        : lang === 'en'
          ? 'Goal Deposit'
          : lang === 'fr'
            ? 'Dépôt objectif'
            : 'إيداع في هدف ادخار',
      details: detailsText,
      amount: delta,
      isPositive: !isWithdraw,
    });
    const remainingAfter = goal ? Math.max(0, goal.targetAmount - clampedNext) : 0;
    const toastMsg = isWithdraw
      ? lang === 'en'
        ? `Withdrawn from savings. Still needed: ${formatMoney(remainingAfter, effectiveSettings.currency)}`
        : lang === 'fr'
          ? `Retrait enregistré. Reste : ${formatMoney(remainingAfter, effectiveSettings.currency)}`
          : `تم سحب المبلغ من المدخرات. المتبقي للهدف: ${formatMoney(remainingAfter, effectiveSettings.currency)}`
      : lang === 'en'
        ? `Deposit added. Still needed: ${formatMoney(remainingAfter, effectiveSettings.currency)}`
        : lang === 'fr'
          ? `Dépôt ajouté. Reste : ${formatMoney(remainingAfter, effectiveSettings.currency)}`
          : `تمت إضافة المبلغ. المتبقي للهدف: ${formatMoney(remainingAfter, effectiveSettings.currency)}`;
    showToast(toastMsg, waUrl);
  };

  const handleDeleteGoal = async (goalId: string) => {
    if (!uid) return;
    await deleteGoal(uid, goalId);
    showToast(lang === 'en' ? 'Goal deleted.' : lang === 'fr' ? 'Objectif supprimé.' : 'تم حذف الهدف.');
  };

  const handleSaveTask = async (input: TaskInput, editingId?: string) => {
    if (!uid) return;
    if (editingId) {
      await updateTask(uid, editingId, input);
    } else {
      await createTask(uid, input);
    }
    showToast(lang === 'en' ? 'Task saved.' : lang === 'fr' ? 'Tâche enregistrée.' : 'تم حفظ المهمة.');
  };

  const handleChangeTaskStatus = async (taskId: string, status: TaskStatus) => {
    if (!uid) return;
    await updateTaskStatus(uid, taskId, status);
  };

  const handleToggleTopThree = async (taskId: string, isTopThree: boolean) => {
    if (!uid) return;
    await toggleTaskTopThree(uid, taskId, isTopThree);
  };

  const handleDeleteTask = async (taskId: string) => {
    if (!uid) return;
    await deleteTask(uid, taskId);
    showToast(lang === 'en' ? 'Task deleted.' : lang === 'fr' ? 'Tâche supprimée.' : 'تم حذف المهمة.');
  };

  const handleCollectTaskIncome = async (task: WorkTask) => {
    if (!uid || !task.potentialValue || task.potentialValue <= 0) return;
    await createTransaction(uid, {
      type: 'income',
      title: task.title,
      amount: task.potentialValue,
      category: 'عمل حر ومشاريع',
      bucket: 'income',
      date: getOffsetDateISO(0),
      isRecurring: false,
      notes: task.project ? `${task.project}` : '',
      space: 'work',
    });
    if (task.status !== 'done') {
      await updateTaskStatus(uid, task.id, 'done');
    }
    const waUrl = triggerWhatsAppAlert({
      event: 'task',
      eventLabel: UI_COPY.sideWork.badge[lang],
      details: task.title,
      amount: task.potentialValue,
      isPositive: true,
      deltaRemaining: task.potentialValue,
    });
    showToast(UI_COPY.sideWork.collectedToast[lang], waUrl);
  };

  const handleCompleteFocusSession = async (
    taskId: string,
    taskTitle: string,
    durationMinutes: number,
    mode: FocusMode,
    currentActualMinutes: number
  ) => {
    if (!uid) return;
    await recordFocusSession(uid, taskId, taskTitle, durationMinutes, mode, currentActualMinutes);
    showToast(`${durationMinutes} min`);
  };

  const handleSaveSettings = async (patch: {
    displayName: string;
    currency: CurrencyCode;
    monthlyIncomeTarget: number;
    needsPct: number;
    wantsPct: number;
    savingsPct: number;
  }) => {
    if (!uid) return;
    await updateUserSettings(uid, patch);
    showToast(lang === 'en' ? 'Settings saved.' : lang === 'fr' ? 'Paramètres enregistrés.' : 'تم حفظ الإعدادات.');
  };

  const handleLoadDemo = async () => {
    if (!uid || settings?.hasLoadedDemo) return;
    setLoadingDemo(true);
    try {
      await loadSampleWorkspaceData(uid);
      showToast(lang === 'en' ? 'Sample data loaded.' : lang === 'fr' ? 'Exemples chargés.' : 'تم تحميل البيانات النموذجية.');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleApplyPlaybookAction = async (action: PlaybookActionType): Promise<string> => {
    if (!uid || !settings) return '';
    if (action === 'apply_50_30_20') {
      await updateUserSettings(uid, { needsPct: 50, wantsPct: 30, savingsPct: 20 });
      return lang === 'en' ? 'Budget updated to 50/30/20.' : lang === 'fr' ? 'Budget réglé sur 50/30/20.' : 'تم ضبط الميزانية على 50/30/20.';
    }
    if (action === 'apply_40_30_30') {
      await updateUserSettings(uid, { needsPct: 40, wantsPct: 30, savingsPct: 30 });
      return lang === 'en' ? 'Budget updated to 40/30/30.' : lang === 'fr' ? 'Budget réglé sur 40/30/30.' : 'تم ضبط الميزانية على 40/30/30.';
    }
    if (action === 'apply_60_20_20') {
      await updateUserSettings(uid, { needsPct: 60, wantsPct: 20, savingsPct: 20 });
      return lang === 'en' ? 'Budget updated to 60/20/20.' : lang === 'fr' ? 'Budget réglé sur 60/20/20.' : 'تم ضبط الميزانية على 60/20/20.';
    }
    if (action === 'create_emergency_goal') {
      const monthPrefix = getCurrentMonthPrefix();
      const actualNeeds = transactions
        .filter((t) => t.date.startsWith(monthPrefix) && t.bucket === 'needs')
        .reduce((s, t) => s + t.amount, 0);
      const baseNeeds =
        actualNeeds > 0 ? actualNeeds : (settings.monthlyIncomeTarget * settings.needsPct) / 100 || 5000;
      const target = Math.max(1000, Math.round(baseNeeds * 3));
      const monthly = Math.max(500, Math.round(target / 12));
      await createGoal(uid, {
        title: lang === 'en' ? 'Emergency Fund (3 mo)' : lang === 'fr' ? 'Fonds d’urgence (3 mois)' : 'صندوق الطوارئ (3 أشهر)',
        category: 'emergency',
        targetAmount: target,
        currentAmount: 0,
        monthlyContribution: monthly,
        deadline: getOffsetDateISO(365),
      });
      setView('goals');
      return lang === 'en' ? 'Emergency fund goal created.' : lang === 'fr' ? 'Fonds d’urgence créé.' : 'تم إنشاء هدف صندوق الطوارئ.';
    }
    if (action === 'create_weekly_review_task') {
      await createTask(uid, {
        title: lang === 'en' ? 'Weekly 30-min money & work review' : lang === 'fr' ? 'Revue hebdomadaire (30 min)' : 'المراجعة الأسبوعية للمال والعمل (30 د)',
        project: lang === 'en' ? 'Planning' : lang === 'fr' ? 'Planification' : 'التخطيط الأسبوعي',
        quadrant: 'schedule',
        status: 'todo',
        dueDate: getOffsetDateISO(3),
        estimatedMinutes: 30,
        actualMinutes: 0,
        potentialValue: 0,
        isTopThree: false,
        notes: '10m budget · 10m cleanup · 10m priorities.',
      });
      setView('work');
      return lang === 'en' ? 'Weekly review task added.' : lang === 'fr' ? 'Revue hebdomadaire ajoutée.' : 'تمت إضافة مهمة المراجعة الأسبوعية.';
    }
    if (action === 'open_deep_timer') {
      setFocusInitialTaskId(null);
      setFocusTimerOpen(true);
      return UI_COPY.timer.title[lang];
    }
    return '';
  };

  if (!authReady) {
    return (
      <div
        dir={dir}
        className="relative min-h-screen flex flex-col items-center justify-center gap-4 bg-slate-950 text-slate-200 text-sm overflow-hidden"
      >
        <img
          src={AMBIENT_BG_URL}
          alt=""
          aria-hidden="true"
          className="fixed inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="relative z-10 flex flex-col items-center gap-4">
          <img
            src={APP_ICON_URL}
            alt={UI_COPY.brand[lang]}
            className="w-20 h-20 rounded-2xl object-cover shadow-2xl ring-1 ring-amber-300/35"
          />
          <p className="font-display text-base font-medium tracking-wide">
            {UI_COPY.initializing[lang]}
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingAuth
        lang={lang}
        onChangeLang={handleChangeLang}
        onSignIn={handleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  const effectiveSettings: UserSettings = settings ?? {
    id: uid || 'pending',
    ownerId: uid || 'pending',
    displayName: user.displayName || UI_COPY.brand[lang],
    currency: 'XOF',
    monthlyIncomeTarget: 12000,
    needsPct: 50,
    wantsPct: 30,
    savingsPct: 20,
    theme,
    hasLoadedDemo: false,
  };

  if (isLocked && lockConfig?.enabled) {
    return (
      <PrivacyLockScreen
        lang={lang}
        displayName={effectiveSettings.displayName}
        config={lockConfig}
        onUpdateConfig={handleUpdateLockConfig}
        onUnlock={() => setIsLocked(false)}
        onForgotReset={handleForgotPinReset}
      />
    );
  }

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="h-[76px] px-6 flex items-center justify-between border-b border-slate-200/70 dark:border-slate-800/70">
        <div className="flex items-center gap-3.5">
          <img
            src={APP_ICON_URL}
            alt={UI_COPY.brand[lang]}
            className="w-11 h-11 rounded-2xl object-cover shadow-lg shadow-slate-900/20 ring-1 ring-amber-300/35 shrink-0"
          />
          <span className="font-display text-2xl font-bold tracking-tight bg-gradient-to-r from-teal-700 via-emerald-700 to-indigo-700 dark:from-teal-300 dark:via-emerald-300 dark:to-amber-200 bg-clip-text text-transparent">
            {UI_COPY.brand[lang]}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          aria-label={UI_COPY.common.close[lang]}
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 p-4 space-y-1.5 overflow-y-auto">
        {NAV_IDS.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setView(item.id);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3.5 px-4 py-3 text-[15px] font-semibold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-gradient-to-r from-teal-600 to-emerald-600 text-white shadow-md shadow-teal-700/25'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/80 hover:text-slate-950 dark:hover:text-white'
              }`}
            >
              <Icon className="w-5 h-5 shrink-0" />
              <span>{UI_COPY.nav[item.id][lang]}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3 bg-slate-50/70 dark:bg-slate-950/40">
        <div className="px-2">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
            {effectiveSettings.displayName}
          </p>
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400 truncate font-mono-nums mt-0.5">
            {effectiveSettings.currency} ·{' '}
            {openBudgetMode
              ? UI_COPY.openBudget.modeOpen[lang]
              : `${effectiveSettings.needsPct}/${effectiveSettings.wantsPct}/${effectiveSettings.savingsPct}`}
          </p>
        </div>

        <PWAInstallButton lang={lang} variant="sidebar" />

        <button
          type="button"
          onClick={() => {
            setPrivacyModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <ShieldCheck
              className={`w-4 h-4 ${
                lockConfig?.enabled
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            {UI_COPY.privacy.menuBtn[lang]}
          </span>
          {lockConfig?.enabled && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setWaModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-xl text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2.5">
            <MessageCircle
              className={`w-4 h-4 ${
                waConfig.enabled && isValidWhatsAppPhone(waConfig.fullPhone)
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-slate-400 dark:text-slate-500'
              }`}
            />
            {UI_COPY.whatsapp.menuBtn[lang]}
          </span>
          {waConfig.enabled && isValidWhatsAppPhone(waConfig.fullPhone) && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            setBackupOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-xl text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <DatabaseBackup className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />
          {UI_COPY.backup.menuBtn[lang]}
        </button>

        <button
          type="button"
          onClick={() => {
            setSettingsModalOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-medium rounded-xl text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <Settings className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          {UI_COPY.common.settings[lang]}
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleTheme}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:border-teal-500 cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-600" />
            )}
            {theme === 'dark' ? UI_COPY.common.light[lang] : UI_COPY.common.dark[lang]}
          </button>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label={UI_COPY.common.signOut[lang]}
            title={UI_COPY.common.signOut[lang]}
            className="px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div dir={dir} className="relative min-h-screen text-slate-900 dark:text-slate-100 flex print:bg-white print:text-slate-900">
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none print:hidden overflow-hidden">
        <img
          src={AMBIENT_BG_URL}
          alt=""
          className="w-full h-full object-cover scale-105"
        />
        <div className="absolute inset-0 bg-slate-50/78 dark:bg-slate-950/62 backdrop-blur-[2px]" />
      </div>

      <aside className="relative z-10 hidden lg:block print:hidden w-72 shrink-0 border-e border-slate-200/75 dark:border-slate-800/70 bg-white/84 dark:bg-slate-900/78 backdrop-blur-xl sticky top-0 h-screen shadow-sm">
        {renderSidebarContent()}
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden print:hidden bg-slate-950/60 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="fixed inset-y-0 start-0 w-72 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border-e border-slate-200 dark:border-slate-800 shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="relative z-10 flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 print:hidden h-[76px] px-4 sm:px-8 bg-white/75 dark:bg-slate-950/65 backdrop-blur-xl border-b border-slate-200/70 dark:border-slate-800/70 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              aria-label="Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50 truncate">
              {UI_COPY.titles[view][lang]}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            <LanguageSwitcher lang={lang} onChange={handleChangeLang} />
            <button
              type="button"
              onClick={() => setAdvisorChatOpen(true)}
              aria-label={UI_COPY.aiChat.button[lang]}
              title={UI_COPY.aiChat.button[lang]}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 text-white text-xs font-bold shadow-sm cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{UI_COPY.aiChat.button[lang]}</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label={UI_COPY.globalSearch.button[lang]}
              title={`${UI_COPY.globalSearch.button[lang]} (Ctrl+K)`}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPrivacyBlur((prev) => !prev)}
              aria-label={privacyBlur ? UI_COPY.privacyBlur.show[lang] : UI_COPY.privacyBlur.hide[lang]}
              title={privacyBlur ? UI_COPY.privacyBlur.show[lang] : UI_COPY.privacyBlur.hide[lang]}
              aria-pressed={privacyBlur}
              className={`p-2.5 rounded-xl border transition-colors cursor-pointer shrink-0 ${
                privacyBlur
                  ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                  : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:text-indigo-700 dark:hover:text-indigo-400'
              }`}
            >
              {privacyBlur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setWaModalOpen(true)}
              aria-label={UI_COPY.whatsapp.menuBtn[lang]}
              title={UI_COPY.whatsapp.menuBtn[lang]}
              className="relative p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-emerald-500 hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors cursor-pointer shrink-0"
            >
              <Bell className="w-4 h-4" />
              {waAlerts.filter((a) => !a.read).length > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 rounded-full bg-emerald-600 text-white text-[10px] font-bold font-mono-nums flex items-center justify-center">
                  {Math.min(99, waAlerts.filter((a) => !a.read).length)}
                </span>
              )}
            </button>
            {lockConfig?.enabled && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label={UI_COPY.privacy.lockNow[lang]}
                title={UI_COPY.privacy.lockNow[lang]}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/80 text-slate-700 dark:text-slate-200 hover:border-teal-500 hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer shrink-0"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setEditingTx(null);
                setTxModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white shadow-md shadow-teal-700/20 transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {UI_COPY.common.addExpenseCta[lang]}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {view !== 'finance' && (() => {
            const r = computeDailyRecovery({ transactions, settings: effectiveSettings });
            if (r.status !== 'over_today' && r.status !== 'critical') return null;
            const autoLimit = r.newDailyTomorrow > 0 ? r.newDailyTomorrow : r.safeDailyNow;
            return (
              <div
                role="alert"
                className="mb-5 print:hidden rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50/95 dark:bg-rose-950/50 px-4 py-3 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <p className="text-xs sm:text-sm text-rose-900 dark:text-rose-100 leading-snug">
                    <strong>
                      {r.status === 'critical'
                        ? UI_COPY.dailyAlerts.criticalTitle[lang]
                        : UI_COPY.dailyAlerts.overTitle[lang]}
                    </strong>{' '}
                    — {UI_COPY.dailyAlerts.autoAdjustedLine[lang]}{' '}
                    <span className="font-mono-nums font-bold">
                      {formatMoney(autoLimit, effectiveSettings.currency)}
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('finance')}
                  className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {UI_COPY.dailyAlerts.viewPlanBtn[lang]}
                </button>
              </div>
            );
          })()}
          {loadingData && !settings ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="h-28 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse" />
            </div>
          ) : (
            <>
              {view === 'overview' && (
                <OverviewView
                  lang={lang}
                  settings={effectiveSettings}
                  transactions={transactions}
                  goals={goals}
                  tasks={tasks}
                  focusSessions={focusSessions}
                  loadingDemo={loadingDemo}
                  onLoadDemo={handleLoadDemo}
                  onNavigate={setView}
                  onOpenNewTransaction={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onOpenNewTask={() => {
                    setEditingTask(null);
                    setDefaultTaskQuadrant('do');
                    setTaskModalOpen(true);
                  }}
                  onOpenFocusTimer={(taskId) => {
                    setFocusInitialTaskId(taskId ?? null);
                    setFocusTimerOpen(true);
                  }}
                  onToggleTaskDone={(task) =>
                    handleChangeTaskStatus(task.id, task.status === 'done' ? 'todo' : 'done')
                  }
                />
              )}

              {view === 'finance' && (
                <FinanceView
                  lang={lang}
                  settings={effectiveSettings}
                  transactions={transactions}
                  budgets={budgets}
                  wallets={wallets}
                  goals={goals}
                  onQuickAdd={(input) => handleSaveTransaction(input)}
                  onOpenNew={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onOpenScanner={() => setScannerOpen(true)}
                  onOpenVoice={() => setVoiceOpen(true)}
                  onOpenSMS={() => setSmsOpen(true)}
                  onOpenCsvImport={() => setCsvImportOpen(true)}
                  onEdit={(tx) => {
                    setEditingTx(tx);
                    setTxModalOpen(true);
                  }}
                  onDelete={handleDeleteTransaction}
                  onDeleteDay={handleDeleteDayTransactions}
                  onNotify={showToast}
                  onUpsertBudget={handleUpsertBudget}
                  onDeleteBudget={handleDeleteBudget}
                  onOpenSettings={() => setSettingsModalOpen(true)}
                  smartRules={smartRules}
                  onSaveSmartRules={handleSaveSmartRules}
                  onCarryOverRecurring={handleCarryOverRecurring}
                  autoCarryRecurring={autoCarryRecurring}
                  onToggleAutoCarryRecurring={handleToggleAutoCarryRecurring}
                  openBudgetMode={openBudgetMode}
                  onToggleOpenBudgetMode={handleToggleOpenBudgetMode}
                  transfers={transfers}
                  whatsappPhone={waConfig.fullPhone}
                  autoSplitConfig={autoSplitConfig}
                  onSaveAutoSplitConfig={handleSaveAutoSplitConfig}
                />
              )}

              {view === 'insights' && (
                <InsightsView
                  lang={lang}
                  settings={effectiveSettings}
                  transactions={transactions}
                  budgets={budgets}
                  wallets={wallets}
                  goals={goals}
                  debts={debts}
                  transfers={transfers}
                  onOpenAdvisorChat={() => setAdvisorChatOpen(true)}
                />
              )}

              {view === 'wallets' && (
                <WalletsView
                  lang={lang}
                  settings={effectiveSettings}
                  wallets={wallets}
                  transfers={transfers}
                  transactions={transactions}
                  onCreateWallet={handleCreateWallet}
                  onUpdateWallet={handleUpdateWallet}
                  onDeleteWallet={handleDeleteWallet}
                  onCreateTransfer={handleCreateTransfer}
                  onDeleteTransfer={handleDeleteTransfer}
                  onLogExpense={(input) => handleSaveTransaction(input)}
                  onNotify={showToast}
                />
              )}

              {view === 'networth' && (
                <NetWorthView
                  lang={lang}
                  settings={effectiveSettings}
                  wallets={wallets}
                  transfers={transfers}
                  transactions={transactions}
                  assets={assets}
                  snapshots={netWorthSnapshots}
                  whatsappPhone={waConfig.fullPhone}
                  onCreateAsset={handleCreateAsset}
                  onUpdateAsset={handleUpdateAsset}
                  onDeleteAsset={handleDeleteAsset}
                  onSaveSnapshot={handleSaveNetWorthSnapshot}
                  onDeleteSnapshot={handleDeleteNetWorthSnapshot}
                  onNavigate={setView}
                  onNotify={showToast}
                />
              )}

              {view === 'debts' && (
                <DebtsView
                  lang={lang}
                  settings={effectiveSettings}
                  debts={debts}
                  onCreateDebt={handleCreateDebt}
                  onUpdateDebt={handleUpdateDebt}
                  onRecordPayment={handleRecordDebtPayment}
                  onDeleteDebt={handleDeleteDebt}
                  onNotify={showToast}
                />
              )}

              {view === 'reports' && (
                <ReportsView
                  lang={lang}
                  settings={effectiveSettings}
                  transactions={transactions}
                  wallets={wallets}
                  transfers={transfers}
                />
              )}

              {view === 'goals' && (
                <GoalsView
                  lang={lang}
                  settings={effectiveSettings}
                  goals={goals}
                  transactions={transactions}
                  onOpenNew={() => {
                    setEditingGoal(null);
                    setGoalModalOpen(true);
                  }}
                  onEdit={(goal) => {
                    setEditingGoal(goal);
                    setGoalModalOpen(true);
                  }}
                  onContribute={handleContributeGoal}
                  onDelete={handleDeleteGoal}
                  onAskAdvisor={(q) => {
                    setAdvisorInitialQuestion(q ?? null);
                    setAdvisorChatOpen(true);
                  }}
                />
              )}

              {view === 'work' && (
                <WorkView
                  lang={lang}
                  settings={effectiveSettings}
                  tasks={tasks}
                  focusSessions={focusSessions}
                  onOpenNewTask={(q) => {
                    setEditingTask(null);
                    setDefaultTaskQuadrant(q ?? 'do');
                    setTaskModalOpen(true);
                  }}
                  onEditTask={(task) => {
                    setEditingTask(task);
                    setTaskModalOpen(true);
                  }}
                  onDeleteTask={handleDeleteTask}
                  onChangeStatus={handleChangeTaskStatus}
                  onToggleTopThree={handleToggleTopThree}
                  onOpenFocusTimer={(taskId) => {
                    setFocusInitialTaskId(taskId ?? null);
                    setFocusTimerOpen(true);
                  }}
                  onCollectTaskIncome={handleCollectTaskIncome}
                />
              )}

              {view === 'playbook' && (
                <PlaybookView lang={lang} onApplyAction={handleApplyPlaybookAction} />
              )}
            </>
          )}
        </main>
      </div>

      <TransactionModal
        lang={lang}
        open={txModalOpen}
        onClose={() => {
          setTxModalOpen(false);
          setEditingTx(null);
        }}
        editing={editingTx}
        wallets={wallets}
        currency={effectiveSettings.currency}
        smartRules={smartRules}
        onSave={handleSaveTransaction}
      />

      <ReceiptScannerModal
        lang={lang}
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        settings={effectiveSettings}
        wallets={wallets}
        onSaveExpense={(input) => handleSaveTransaction(input)}
      />

      <VoiceExpenseModal
        lang={lang}
        open={voiceOpen}
        onClose={() => setVoiceOpen(false)}
        settings={effectiveSettings}
        wallets={wallets}
        onSaveTransaction={(input) => handleSaveTransaction(input)}
      />

      <SMSParserModal
        lang={lang}
        open={smsOpen}
        onClose={() => setSmsOpen(false)}
        settings={effectiveSettings}
        wallets={wallets}
        onSaveTransaction={(input) => handleSaveTransaction(input)}
      />

      <BackupModal
        lang={lang}
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        settings={effectiveSettings}
        transactions={transactions}
        budgets={budgets}
        wallets={wallets}
        transfers={transfers}
        debts={debts}
        goals={goals}
        tasks={tasks}
        onRestoreBackup={handleRestoreBackup}
        onNotify={showToast}
      />

      <GoalModal
        lang={lang}
        open={goalModalOpen}
        onClose={() => {
          setGoalModalOpen(false);
          setEditingGoal(null);
        }}
        editing={editingGoal}
        onSave={handleSaveGoal}
      />

      <TaskModal
        lang={lang}
        open={taskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        editing={editingTask}
        defaultQuadrant={defaultTaskQuadrant}
        onSave={handleSaveTask}
      />

      <SettingsModal
        lang={lang}
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        settings={effectiveSettings}
        onSave={handleSaveSettings}
      />

      {uid && lockConfig && (
        <PrivacySettingsModal
          lang={lang}
          open={privacyModalOpen}
          onClose={() => setPrivacyModalOpen(false)}
          uid={uid}
          displayName={effectiveSettings.displayName}
          config={lockConfig}
          onUpdateConfig={handleUpdateLockConfig}
          onLockNow={() => setIsLocked(true)}
          onNotify={showToast}
        />
      )}

      <FocusTimerModal
        lang={lang}
        open={focusTimerOpen}
        onClose={() => setFocusTimerOpen(false)}
        tasks={tasks}
        initialTaskId={focusInitialTaskId}
        onCompleteSession={handleCompleteFocusSession}
      />

      <WhatsAppAlertsModal
        lang={lang}
        open={waModalOpen}
        onClose={() => setWaModalOpen(false)}
        config={waConfig}
        alerts={waAlerts}
        serverStatus={waServerStatus}
        liveSummaryMessage={(() => {
          const snap = computeCurrentBalanceSnapshot();
          const monthPrefix = getCurrentMonthPrefix();
          const todayISO = getOffsetDateISO(0);
          const soon = getOffsetDateISO(7);
          const dueDebts = debts.filter(
            (d) => d.paidAmount < d.totalAmount && Boolean(d.dueDate) && d.dueDate <= soon
          );
          const overdueDebtsTotal = dueDebts.reduce(
            (s, d) => s + Math.max(0, d.totalAmount - d.paidAmount),
            0
          );
          const nearBudgetCount = openBudgetMode
            ? 0
            : budgets.filter((b) => {
                if (b.monthlyLimit <= 0) return false;
                const spent = transactions
                  .filter(
                    (t) =>
                      t.date.startsWith(monthPrefix) &&
                      t.type === 'expense' &&
                      t.category === b.category
                  )
                  .reduce((s, t) => s + t.amount, 0);
                return spent / b.monthlyLimit >= 0.8;
              }).length;
          void todayISO;
          return buildFullSummaryMessage({
            lang,
            currency: effectiveSettings.currency,
            displayName: effectiveSettings.displayName,
            baseMonthly: snap.baseMonthly,
            sideWorkIncome: snap.sideWorkIncome,
            monthExpense: snap.monthExpense,
            monthSavings: snap.monthSavings,
            remainingCash: snap.remainingCash,
            todayExpense: snap.todayExpense,
            todayIncome: snap.todayIncome,
            overdueDebtsCount: dueDebts.length,
            overdueDebtsTotal,
            nearBudgetCount,
          });
        })()}
        onSaveConfig={handleSaveWaConfig}
        onMarkAllRead={handleMarkWaRead}
        onClearLog={handleClearWaLog}
        onSendAutoNow={handleSendWaAutoNow}
        onNotify={showToast}
      />

      <GlobalSearchModal
        lang={lang}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        currency={effectiveSettings.currency}
        transactions={transactions}
        debts={debts}
        wallets={wallets}
        assets={assets}
        goals={goals}
        onNavigate={setView}
        onEditTransaction={(tx) => {
          setEditingTx(tx);
          setTxModalOpen(true);
        }}
      />

      <AdvisorChatModal
        open={advisorChatOpen}
        onClose={() => {
          setAdvisorChatOpen(false);
          setAdvisorInitialQuestion(null);
        }}
        lang={lang}
        initialQuestion={advisorInitialQuestion}
        onInitialQuestionConsumed={() => setAdvisorInitialQuestion(null)}
        snapshot={(() => {
          const monthPrefix = getCurrentMonthPrefix();
          const recovery = computeDailyRecovery({
            transactions,
            settings: effectiveSettings,
            monthPrefix,
          });
          const balances = computeWalletLiveBalances(wallets, transactions, transfers);
          let walletsTotal = 0;
          balances.forEach((v) => {
            if (v > 0) walletsTotal += v;
          });
          const catMap = new Map<string, number>();
          transactions
            .filter((t) => t.type === 'expense' && t.bucket !== 'savings' && t.date.startsWith(monthPrefix))
            .forEach((t) => catMap.set(t.category, (catMap.get(t.category) ?? 0) + t.amount));
          const topCategories = Array.from(catMap.entries())
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6)
            .map(([category, amount]) => ({ category, amount }));
          const upcomingBills = computeUpcomingBills(transactions, wallets, transfers, monthPrefix);
          const owedByMe = debts.filter((d) => d.kind === 'owed_by_me' && d.totalAmount > d.paidAmount);
          const owedToMe = debts.filter((d) => d.kind === 'owed_to_me' && d.totalAmount > d.paidAmount);
          const nowMs = new Date().setHours(0, 0, 0, 0);
          const enrichedGoals = goals.slice(0, 10).map((g) => {
            const remaining = Math.max(0, g.targetAmount - g.currentAmount);
            let daysLeft = 0;
            if (/^\d{4}-\d{2}-\d{2}$/.test(g.deadline)) {
              const [y, m, d] = g.deadline.split('-').map(Number);
              daysLeft = Math.round((new Date(y, m - 1, d).getTime() - nowMs) / 86400000);
            }
            const requiredMonthly =
              remaining > 0 && daysLeft > 0 ? Math.ceil(remaining / Math.max(1, daysLeft / 30)) : 0;
            const requiredDaily = remaining > 0 && daysLeft > 0 ? Math.ceil(remaining / daysLeft) : 0;
            return {
              title: g.title,
              category: g.category,
              current: g.currentAmount,
              target: g.targetAmount,
              remaining,
              deadline: g.deadline,
              daysLeft,
              monthlyContribution: g.monthlyContribution,
              requiredMonthly,
              requiredDaily,
            };
          });
          const totalSavedGoals = goals.reduce((s, g) => s + g.currentAmount, 0);
          const totalTargetGoals = goals.reduce((s, g) => s + g.targetAmount, 0);
          return {
            currency: effectiveSettings.currency,
            month: monthPrefix,
            income: recovery.baseMonthly + recovery.sideWorkIncome,
            baseIncome: recovery.baseMonthly,
            sideWorkIncome: recovery.sideWorkIncome,
            spent: recovery.monthExpense,
            savingsLogged: recovery.monthSavings,
            remainingCash: recovery.remainingCash,
            safeDailyLimit: Math.round(recovery.safeDailyNow),
            dailyPace: Math.round(recovery.dailyPace),
            todaySpent: recovery.todaySpent,
            daysLeft: recovery.daysLeft,
            walletsTotal: Math.round(walletsTotal),
            walletsCount: wallets.length,
            topCategories,
            upcomingBillsCount: upcomingBills.length,
            upcomingBillsTotal: upcomingBills.reduce((s, b) => s + b.amount, 0),
            debtsOwedByMeTotal: owedByMe.reduce((s, d) => s + Math.max(0, d.totalAmount - d.paidAmount), 0),
            debtsOwedByMeCount: owedByMe.length,
            debtsOwedToMeTotal: owedToMe.reduce((s, d) => s + Math.max(0, d.totalAmount - d.paidAmount), 0),
            totalSavedGoals,
            totalTargetGoals,
            totalRemainingToGoals: Math.max(0, totalTargetGoals - totalSavedGoals),
            goals: enrichedGoals,
            customAssetsTotal: assets.reduce((s, a) => s + Math.max(0, a.currentValue), 0),
          };
        })()}
      />

      <CsvImportModal
        lang={lang}
        open={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        currency={effectiveSettings.currency}
        existingTransactions={transactions}
        wallets={wallets}
        onImportBatch={handleImportCsvBatch}
        onNotify={showToast}
      />

      <FloatingQuickAdd
        lang={lang}
        currency={effectiveSettings.currency}
        wallets={wallets}
        smartRules={smartRules}
        onQuickAdd={(input) => handleSaveTransaction(input)}
        onOpenFullModal={() => {
          setEditingTx(null);
          setTxModalOpen(true);
        }}
      />

      <OfflineIndicator lang={lang} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-6 end-6 z-50 print:hidden px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg flex items-center gap-3"
        >
          <span>{toast}</span>
          {toastWaUrl && (
            <a
              href={toastWaUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {UI_COPY.whatsapp.quickActionBtn[lang]}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MizanApp />
    </ErrorBoundary>
  );
}

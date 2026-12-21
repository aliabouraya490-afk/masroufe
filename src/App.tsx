/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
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
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  CreditCard,
  DatabaseBackup,
  Handshake,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Plus,
  Settings,
  ShieldCheck,
  Sun,
  Target,
  Wallet,
  X,
} from 'lucide-react';
import {
  type AppView,
  type CategoryBudget,
  type CurrencyCode,
  type DebtRecord,
  type ExpenseBucket,
  type FocusMode,
  type FocusSession,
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
  createDebt,
  createGoal,
  createTask,
  createTransaction,
  createTransfer,
  createWallet,
  deleteCategoryBudget,
  deleteDebt,
  deleteGoal,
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
  updateDebt,
  updateGoal,
  updateTask,
  updateTaskStatus,
  updateTransaction,
  updateUserSettings,
  updateWallet,
  upsertCategoryBudget,
  type DebtInput,
  type GoalInput,
  type TaskInput,
  type TransactionInput,
  type TransferInput,
  type WalletInput,
} from './lib/firestoreService';
import { getCurrentMonthPrefix, getOffsetDateISO } from './lib/formatters';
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
import type { MizanBackupPayload } from './lib/encryptedBackup';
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
      return;
    }
    const cfg = loadLockConfig(uid);
    setLockConfig(cfg);
    setIsLocked(cfg.enabled);
    setWaConfig(loadWhatsAppConfig(uid));
    setWaAlerts(loadWhatsAppLog(uid));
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
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch {
      setAuthError(UI_COPY.landing.authErrorMsg[lang]);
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

      if (input.type === 'expense') {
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

      if (isSideWork) {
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

  const handleContributeGoal = async (goalId: string, newCurrentAmount: number) => {
    if (!uid) return;
    const goal = goals.find((g) => g.id === goalId);
    const delta = goal ? Math.max(0, newCurrentAmount - goal.currentAmount) : newCurrentAmount;
    await contributeToGoal(uid, goalId, newCurrentAmount);
    const waUrl = triggerWhatsAppAlert({
      event: 'goal',
      eventLabel: lang === 'en' ? 'Goal Deposit' : lang === 'fr' ? 'Dépôt objectif' : 'إيداع في هدف ادخار',
      details: goal ? goal.title : goalId,
      amount: delta,
      isPositive: true,
    });
    showToast(
      lang === 'en' ? 'Deposit added.' : lang === 'fr' ? 'Dépôt ajouté.' : 'تمت إضافة المبلغ.',
      waUrl
    );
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
            {effectiveSettings.currency} · {effectiveSettings.needsPct}/{effectiveSettings.wantsPct}/
            {effectiveSettings.savingsPct}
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
                  onQuickAdd={(input) => handleSaveTransaction(input)}
                  onOpenNew={() => {
                    setEditingTx(null);
                    setTxModalOpen(true);
                  }}
                  onOpenScanner={() => setScannerOpen(true)}
                  onOpenVoice={() => setVoiceOpen(true)}
                  onOpenSMS={() => setSmsOpen(true)}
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
          const nearBudgetCount = budgets.filter((b) => {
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

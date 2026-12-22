import type { Timestamp } from 'firebase/firestore';

export type CurrencyCode = 'XOF' | 'SAR' | 'AED' | 'EGP' | 'USD' | 'EUR' | 'KWD' | 'QAR' | 'JOD' | 'MAD';
export type ThemeMode = 'light' | 'dark';
export type TransactionType = 'income' | 'expense';
export type BudgetBucket = 'needs' | 'wants' | 'savings' | 'income';
export type ExpenseBucket = 'needs' | 'wants' | 'savings';
export type GoalCategory = 'emergency' | 'investment' | 'purchase' | 'travel' | 'education' | 'debt';
export type TaskQuadrant = 'do' | 'schedule' | 'delegate' | 'eliminate';
export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type FocusMode = 'pomodoro' | 'deep' | 'custom';
export type WalletType = 'cash' | 'bank' | 'wave' | 'orange_money' | 'mtn_momo' | 'moov_money' | 'other';
export type DebtKind = 'owed_by_me' | 'owed_to_me' | 'tontine';
export type BudgetSpace = 'personal' | 'family' | 'work';
export type AssetCategory = 'real_estate' | 'vehicle' | 'gold' | 'investment' | 'business' | 'electronics' | 'other';
export type AppView = 'overview' | 'finance' | 'wallets' | 'networth' | 'debts' | 'insights' | 'reports' | 'goals' | 'work' | 'playbook';

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const MONTH_PATTERN = /^\d{4}-\d{2}$/;

export const LIMITS = {
  DISPLAY_NAME_MAX: 80,
  TX_TITLE_MAX: 120,
  CATEGORY_MAX: 60,
  TX_NOTES_MAX: 400,
  GOAL_TITLE_MAX: 120,
  TASK_TITLE_MAX: 160,
  PROJECT_MAX: 60,
  TASK_NOTES_MAX: 500,
  MAX_AMOUNT: 100000000,
  MAX_MINUTES: 10080,
  MAX_SESSION_MINUTES: 480,
} as const;

export const CURRENCIES: Record<CurrencyCode, { label: string; symbol: string }> = {
  XOF: { label: 'فرنك إيفواري', symbol: 'FCFA' },
  SAR: { label: 'ريال سعودي', symbol: 'ر.س' },
  AED: { label: 'درهم إماراتي', symbol: 'د.إ' },
  EGP: { label: 'جنيه مصري', symbol: 'ج.م' },
  USD: { label: 'دولار أمريكي', symbol: '$' },
  EUR: { label: 'يورو', symbol: '€' },
  KWD: { label: 'دينار كويتي', symbol: 'د.ك' },
  QAR: { label: 'ريال قطري', symbol: 'ر.ق' },
  JOD: { label: 'دينار أردني', symbol: 'د.أ' },
  MAD: { label: 'درهم مغربي', symbol: 'د.م' },
};

export const EXPENSE_CATEGORIES = [
  'السكن والفواتير',
  'الطعام والمقاضي',
  'المواصلات والوقود',
  'الصحة والتأمين',
  'التعليم والتطوير',
  'المطاعم والترفيه',
  'التسوق والاشتراكات',
  'الادخار والاستثمار',
  'سداد التزامات',
  'أخرى',
] as const;

export const INCOME_CATEGORIES = [
  'راتب شهري',
  'عمل حر ومشاريع',
  'عوائد استثمارية',
  'مكافأة أو عمولة',
  'دخل إضافي',
] as const;

export const BUCKET_LABELS: Record<BudgetBucket, string> = {
  needs: 'أساسيات',
  wants: 'رغبات',
  savings: 'ادخار واستثمار',
  income: 'دخل',
};

export const GOAL_CATEGORY_LABELS: Record<GoalCategory, string> = {
  emergency: 'صندوق طوارئ',
  investment: 'استثمار',
  purchase: 'شراء مخطط',
  travel: 'سفر',
  education: 'تعليم وتطوير',
  debt: 'سداد دين',
};

export const QUADRANT_META: Record<
  TaskQuadrant,
  { title: string; subtitle: string; action: string }
> = {
  do: { title: 'عاجل ومهم', subtitle: 'أولوية قصوى', action: 'نفّذ الآن' },
  schedule: { title: 'مهم وغير عاجل', subtitle: 'نمو وتخطيط', action: 'جدوِل وقتاً' },
  delegate: { title: 'عاجل وغير مهم', subtitle: 'أعمال روتينية', action: 'فوّض' },
  eliminate: { title: 'غير عاجل وغير مهم', subtitle: 'مشتتات', action: 'أجّل أو احذف' },
};

export const STATUS_LABELS: Record<TaskStatus, string> = {
  todo: 'قيد الانتظار',
  in_progress: 'قيد التنفيذ',
  done: 'مكتمل',
};

export interface UserSettings {
  id: string;
  ownerId: string;
  displayName: string;
  currency: CurrencyCode;
  monthlyIncomeTarget: number;
  needsPct: number;
  wantsPct: number;
  savingsPct: number;
  theme: ThemeMode;
  hasLoadedDemo: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TransactionItem {
  id: string;
  ownerId: string;
  type: TransactionType;
  title: string;
  amount: number;
  category: string;
  bucket: BudgetBucket;
  date: string;
  isRecurring: boolean;
  notes: string;
  walletId?: string;
  space?: BudgetSpace;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SavingsGoal {
  id: string;
  ownerId: string;
  title: string;
  category: GoalCategory;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  deadline: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkTask {
  id: string;
  ownerId: string;
  title: string;
  project: string;
  quadrant: TaskQuadrant;
  status: TaskStatus;
  dueDate: string;
  estimatedMinutes: number;
  actualMinutes: number;
  potentialValue: number;
  isTopThree: boolean;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface FocusSession {
  id: string;
  ownerId: string;
  taskId: string;
  taskTitle: string;
  durationMinutes: number;
  mode: FocusMode;
  completedDate: string;
  createdAt?: Timestamp;
}

export interface CategoryBudget {
  id: string;
  ownerId: string;
  category: string;
  monthlyLimit: number;
  bucket: ExpenseBucket;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WalletAccount {
  id: string;
  ownerId: string;
  name: string;
  type: WalletType;
  initialBalance: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WalletTransfer {
  id: string;
  ownerId: string;
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  fee: number;
  date: string;
  notes: string;
  createdAt?: Timestamp;
}

export interface DebtRecord {
  id: string;
  ownerId: string;
  kind: DebtKind;
  personName: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  monthlyInstallment: number;
  dueDate: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface AssetItem {
  id: string;
  ownerId: string;
  name: string;
  category: AssetCategory;
  currentValue: number;
  purchaseValue: number;
  acquiredDate: string;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface NetWorthSnapshot {
  id: string;
  ownerId: string;
  month: string;
  walletsTotal: number;
  goalsTotal: number;
  customAssetsTotal: number;
  receivablesTotal: number;
  assetsTotal: number;
  liabilitiesTotal: number;
  netWorth: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

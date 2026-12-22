import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DATE_PATTERN,
  LIMITS,
  MONTH_PATTERN,
  type AssetCategory,
  type BudgetBucket,
  type BudgetSpace,
  type CurrencyCode,
  type DebtKind,
  type ExpenseBucket,
  type FocusMode,
  type GoalCategory,
  type TaskQuadrant,
  type TaskStatus,
  type ThemeMode,
  type TransactionType,
  type UserSettings,
  type WalletType,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { getOffsetDateISO, getTodayISO } from './formatters';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function clampNumber(val: number, min: number, max: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, Math.round(num * 100) / 100));
}

function ensureDate(val: string): string {
  return DATE_PATTERN.test(val) ? val : getTodayISO();
}

export async function initializeUserSettings(
  uid: string,
  displayName: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await setDoc(doc(db, 'users', uid), {
      ownerId: uid,
      displayName: clampString(displayName || 'مستخدم ميزان', LIMITS.DISPLAY_NAME_MAX),
      currency: 'XOF',
      monthlyIncomeTarget: 12000,
      needsPct: 50,
      wantsPct: 30,
      savingsPct: 20,
      theme: 'light',
      hasLoadedDemo: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserSettings(
  uid: string,
  patch: Partial<
    Pick<
      UserSettings,
      'displayName' | 'currency' | 'monthlyIncomeTarget' | 'needsPct' | 'wantsPct' | 'savingsPct' | 'theme'
    >
  >
): Promise<void> {
  const path = `users/${uid}`;
  const cleanPatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.displayName !== undefined) {
    cleanPatch.displayName = clampString(patch.displayName || 'مستخدم', LIMITS.DISPLAY_NAME_MAX);
  }
  if (patch.currency !== undefined) cleanPatch.currency = patch.currency as CurrencyCode;
  if (patch.monthlyIncomeTarget !== undefined) {
    cleanPatch.monthlyIncomeTarget = clampNumber(patch.monthlyIncomeTarget, 0, LIMITS.MAX_AMOUNT);
  }
  if (
    patch.needsPct !== undefined &&
    patch.wantsPct !== undefined &&
    patch.savingsPct !== undefined
  ) {
    const needs = Math.round(patch.needsPct);
    const wants = Math.round(patch.wantsPct);
    const savings = 100 - needs - wants;
    cleanPatch.needsPct = Math.max(0, Math.min(100, needs));
    cleanPatch.wantsPct = Math.max(0, Math.min(100, wants));
    cleanPatch.savingsPct = Math.max(0, Math.min(100, savings));
  }
  if (patch.theme !== undefined) cleanPatch.theme = patch.theme as ThemeMode;

  try {
    await updateDoc(doc(db, 'users', uid), cleanPatch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export interface TransactionInput {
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
}

export async function createTransaction(uid: string, input: TransactionInput): Promise<void> {
  const path = `users/${uid}/transactions`;
  const resolvedBucket: BudgetBucket =
    input.type === 'income' ? 'income' : input.bucket === 'income' ? 'needs' : input.bucket;
  const payload: Record<string, unknown> = {
    ownerId: uid,
    type: input.type,
    title: clampString(input.title, LIMITS.TX_TITLE_MAX),
    amount: clampNumber(input.amount, 0.01, LIMITS.MAX_AMOUNT),
    category: clampString(input.category, LIMITS.CATEGORY_MAX),
    bucket: resolvedBucket,
    date: ensureDate(input.date),
    isRecurring: Boolean(input.isRecurring),
    notes: clampString(input.notes || '', LIMITS.TX_NOTES_MAX),
    space: input.space === 'family' || input.space === 'work' ? input.space : 'personal',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.walletId && input.walletId.trim().length > 0) {
    payload.walletId = clampString(input.walletId, 128);
  }
  try {
    await addDoc(collection(db, 'users', uid, 'transactions'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTransaction(
  uid: string,
  txId: string,
  input: TransactionInput
): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  const resolvedBucket: BudgetBucket =
    input.type === 'income' ? 'income' : input.bucket === 'income' ? 'needs' : input.bucket;
  const payload: Record<string, unknown> = {
    type: input.type,
    title: clampString(input.title, LIMITS.TX_TITLE_MAX),
    amount: clampNumber(input.amount, 0.01, LIMITS.MAX_AMOUNT),
    category: clampString(input.category, LIMITS.CATEGORY_MAX),
    bucket: resolvedBucket,
    date: ensureDate(input.date),
    isRecurring: Boolean(input.isRecurring),
    notes: clampString(input.notes || '', LIMITS.TX_NOTES_MAX),
    walletId: input.walletId ? clampString(input.walletId, 128) : '',
    space: input.space === 'family' || input.space === 'work' ? input.space : 'personal',
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'users', uid, 'transactions', txId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteTransactionsBatch(uid: string, txIds: string[]): Promise<number> {
  if (txIds.length === 0) return 0;
  const path = `users/${uid}/transactions`;
  const CHUNK_SIZE = 450;
  let deleted = 0;
  try {
    for (let i = 0; i < txIds.length; i += CHUNK_SIZE) {
      const slice = txIds.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const txId of slice) {
        batch.delete(doc(db, 'users', uid, 'transactions', txId));
      }
      await batch.commit();
      deleted += slice.length;
    }
    return deleted;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
    return deleted;
  }
}

export interface GoalInput {
  title: string;
  category: GoalCategory;
  targetAmount: number;
  currentAmount: number;
  monthlyContribution: number;
  deadline: string;
}

export async function createGoal(uid: string, input: GoalInput): Promise<void> {
  const path = `users/${uid}/goals`;
  try {
    await addDoc(collection(db, 'users', uid, 'goals'), {
      ownerId: uid,
      title: clampString(input.title, LIMITS.GOAL_TITLE_MAX),
      category: input.category,
      targetAmount: clampNumber(input.targetAmount, 1, LIMITS.MAX_AMOUNT),
      currentAmount: clampNumber(input.currentAmount, 0, LIMITS.MAX_AMOUNT),
      monthlyContribution: clampNumber(input.monthlyContribution, 0, LIMITS.MAX_AMOUNT),
      deadline: ensureDate(input.deadline),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGoal(uid: string, goalId: string, input: GoalInput): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'goals', goalId), {
      title: clampString(input.title, LIMITS.GOAL_TITLE_MAX),
      category: input.category,
      targetAmount: clampNumber(input.targetAmount, 1, LIMITS.MAX_AMOUNT),
      currentAmount: clampNumber(input.currentAmount, 0, LIMITS.MAX_AMOUNT),
      monthlyContribution: clampNumber(input.monthlyContribution, 0, LIMITS.MAX_AMOUNT),
      deadline: ensureDate(input.deadline),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function contributeToGoal(
  uid: string,
  goalId: string,
  newCurrentAmount: number
): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'goals', goalId), {
      currentAmount: clampNumber(newCurrentAmount, 0, LIMITS.MAX_AMOUNT),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGoal(uid: string, goalId: string): Promise<void> {
  const path = `users/${uid}/goals/${goalId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'goals', goalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface TaskInput {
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
}

export async function createTask(uid: string, input: TaskInput): Promise<void> {
  const path = `users/${uid}/tasks`;
  try {
    await addDoc(collection(db, 'users', uid, 'tasks'), {
      ownerId: uid,
      title: clampString(input.title, LIMITS.TASK_TITLE_MAX),
      project: clampString(input.project || 'عام', LIMITS.PROJECT_MAX),
      quadrant: input.quadrant,
      status: input.status,
      dueDate: ensureDate(input.dueDate),
      estimatedMinutes: Math.round(clampNumber(input.estimatedMinutes, 0, LIMITS.MAX_MINUTES)),
      actualMinutes: Math.round(clampNumber(input.actualMinutes, 0, LIMITS.MAX_MINUTES)),
      potentialValue: clampNumber(input.potentialValue, 0, LIMITS.MAX_AMOUNT),
      isTopThree: Boolean(input.isTopThree),
      notes: clampString(input.notes || '', LIMITS.TASK_NOTES_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTask(uid: string, taskId: string, input: TaskInput): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      title: clampString(input.title, LIMITS.TASK_TITLE_MAX),
      project: clampString(input.project || 'عام', LIMITS.PROJECT_MAX),
      quadrant: input.quadrant,
      status: input.status,
      dueDate: ensureDate(input.dueDate),
      estimatedMinutes: Math.round(clampNumber(input.estimatedMinutes, 0, LIMITS.MAX_MINUTES)),
      actualMinutes: Math.round(clampNumber(input.actualMinutes, 0, LIMITS.MAX_MINUTES)),
      potentialValue: clampNumber(input.potentialValue, 0, LIMITS.MAX_AMOUNT),
      isTopThree: Boolean(input.isTopThree),
      notes: clampString(input.notes || '', LIMITS.TASK_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskStatus(
  uid: string,
  taskId: string,
  status: TaskStatus
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleTaskTopThree(
  uid: string,
  taskId: string,
  isTopThree: boolean
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      isTopThree,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateTaskQuadrant(
  uid: string,
  taskId: string,
  quadrant: TaskQuadrant
): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'tasks', taskId), {
      quadrant,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTask(uid: string, taskId: string): Promise<void> {
  const path = `users/${uid}/tasks/${taskId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordFocusSession(
  uid: string,
  taskId: string,
  taskTitle: string,
  durationMinutes: number,
  mode: FocusMode,
  currentActualMinutes: number
): Promise<void> {
  const path = `users/${uid}/focusSessions`;
  try {
    const batch = writeBatch(db);
    const sessionRef = doc(collection(db, 'users', uid, 'focusSessions'));
    const safeMinutes = Math.max(1, Math.min(LIMITS.MAX_SESSION_MINUTES, Math.round(durationMinutes)));
    batch.set(sessionRef, {
      ownerId: uid,
      taskId: clampString(taskId || '', 128),
      taskTitle: clampString(taskTitle || 'جلسة تركيز عامة', LIMITS.TASK_TITLE_MAX),
      durationMinutes: safeMinutes,
      mode,
      completedDate: getTodayISO(),
      createdAt: serverTimestamp(),
    });
    if (taskId) {
      const taskRef = doc(db, 'users', uid, 'tasks', taskId);
      batch.update(taskRef, {
        actualMinutes: Math.min(LIMITS.MAX_MINUTES, Math.round(currentActualMinutes + safeMinutes)),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertCategoryBudget(
  uid: string,
  category: string,
  monthlyLimit: number,
  bucket: ExpenseBucket,
  existingId?: string
): Promise<void> {
  const cleanCategory = clampString(category, LIMITS.CATEGORY_MAX);
  const cleanLimit = clampNumber(monthlyLimit, 1, LIMITS.MAX_AMOUNT);
  if (existingId) {
    const path = `users/${uid}/budgets/${existingId}`;
    try {
      await updateDoc(doc(db, 'users', uid, 'budgets', existingId), {
        category: cleanCategory,
        monthlyLimit: cleanLimit,
        bucket,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
    return;
  }
  const path = `users/${uid}/budgets`;
  try {
    await addDoc(collection(db, 'users', uid, 'budgets'), {
      ownerId: uid,
      category: cleanCategory,
      monthlyLimit: cleanLimit,
      bucket,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCategoryBudget(uid: string, budgetId: string): Promise<void> {
  const path = `users/${uid}/budgets/${budgetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'budgets', budgetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * One-time guarded demo seeding (exactly 10 documents total) invoked only by explicit user action.
 */
export async function loadSampleWorkspaceData(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const batch = writeBatch(db);
    const today = getTodayISO();

    // Update sentinel flag on user settings
    batch.update(doc(db, 'users', uid), {
      hasLoadedDemo: true,
      monthlyIncomeTarget: 12000,
      updatedAt: serverTimestamp(),
    });

    // 5 sample transactions
    const sampleTx: TransactionInput[] = [
      {
        type: 'income',
        title: 'الراتب الشهري',
        amount: 12000,
        category: 'راتب شهري',
        bucket: 'income',
        date: getOffsetDateISO(-12),
        isRecurring: true,
        notes: 'الدخل الأساسي لهذا الشهر',
      },
      {
        type: 'expense',
        title: 'إيجار السكن والكهرباء',
        amount: 3800,
        category: 'السكن والفواتير',
        bucket: 'needs',
        date: getOffsetDateISO(-10),
        isRecurring: true,
        notes: 'التزام شهري ثابت',
      },
      {
        type: 'expense',
        title: 'مقاضي المنزل الشهرية',
        amount: 1650,
        category: 'الطعام والمقاضي',
        bucket: 'needs',
        date: getOffsetDateISO(-6),
        isRecurring: false,
        notes: 'تموين غذائي',
      },
      {
        type: 'expense',
        title: 'اشتراكات ومطاعم',
        amount: 1200,
        category: 'المطاعم والترفيه',
        bucket: 'wants',
        date: getOffsetDateISO(-3),
        isRecurring: true,
        notes: 'بند الرغبات والترفيه',
      },
      {
        type: 'expense',
        title: 'تحويل إلى صندوق الادخار',
        amount: 2400,
        category: 'الادخار والاستثمار',
        bucket: 'savings',
        date: getOffsetDateISO(-1),
        isRecurring: true,
        notes: 'تطبيق قاعدة الدفع لنفسك أولاً',
      },
    ];

    for (const tx of sampleTx) {
      const ref = doc(collection(db, 'users', uid, 'transactions'));
      batch.set(ref, {
        ...tx,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 2 sample goals
    const sampleGoals: GoalInput[] = [
      {
        title: 'صندوق الطوارئ (3 أشهر)',
        category: 'emergency',
        targetAmount: 18000,
        currentAmount: 6500,
        monthlyContribution: 1500,
        deadline: getOffsetDateISO(240),
      },
      {
        title: 'تطوير مهارات مهنية ودورات',
        category: 'education',
        targetAmount: 5000,
        currentAmount: 2000,
        monthlyContribution: 750,
        deadline: getOffsetDateISO(120),
      },
    ];

    for (const goal of sampleGoals) {
      const ref = doc(collection(db, 'users', uid, 'goals'));
      batch.set(ref, {
        ...goal,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3 sample tasks
    const sampleTasks: TaskInput[] = [
      {
        title: 'إنهاء العرض الرئيسي لمشروع العميل',
        project: 'تطوير الأعمال',
        quadrant: 'do',
        status: 'in_progress',
        dueDate: today,
        estimatedMinutes: 90,
        actualMinutes: 25,
        potentialValue: 4500,
        isTopThree: true,
        notes: 'مهمة ذات أثر مالي مباشر',
      },
      {
        title: 'مراجعة أسبوعية للمصاريف وأهداف الشهر',
        project: 'التخطيط المالي',
        quadrant: 'schedule',
        status: 'todo',
        dueDate: getOffsetDateISO(2),
        estimatedMinutes: 45,
        actualMinutes: 0,
        potentialValue: 0,
        isTopThree: true,
        notes: 'التأكد من عدم تجاوز بند الرغبات 30%',
      },
      {
        title: 'ترتيب الرسائل والطلبات السريعة',
        project: 'الإدارة اليومية',
        quadrant: 'delegate',
        status: 'todo',
        dueDate: getOffsetDateISO(1),
        estimatedMinutes: 30,
        actualMinutes: 0,
        potentialValue: 0,
        isTopThree: false,
        notes: 'تجميعها في دفعة واحدة مساءً',
      },
    ];

    for (const task of sampleTasks) {
      const ref = doc(collection(db, 'users', uid, 'tasks'));
      batch.set(ref, {
        ...task,
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Wallets, Transfers & Debts ---

export interface WalletInput {
  name: string;
  type: WalletType;
  initialBalance: number;
}

export async function createWallet(uid: string, input: WalletInput): Promise<void> {
  const path = `users/${uid}/wallets`;
  try {
    await addDoc(collection(db, 'users', uid, 'wallets'), {
      ownerId: uid,
      name: clampString(input.name, 60),
      type: input.type,
      initialBalance: clampNumber(input.initialBalance, 0, LIMITS.MAX_AMOUNT),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWallet(uid: string, walletId: string, input: WalletInput): Promise<void> {
  const path = `users/${uid}/wallets/${walletId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'wallets', walletId), {
      name: clampString(input.name, 60),
      type: input.type,
      initialBalance: clampNumber(input.initialBalance, 0, LIMITS.MAX_AMOUNT),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWallet(uid: string, walletId: string): Promise<void> {
  const path = `users/${uid}/wallets/${walletId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'wallets', walletId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface TransferInput {
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  fee: number;
  date: string;
  notes: string;
}

export async function createTransfer(uid: string, input: TransferInput): Promise<void> {
  const path = `users/${uid}/transfers`;
  try {
    await addDoc(collection(db, 'users', uid, 'transfers'), {
      ownerId: uid,
      fromWalletId: clampString(input.fromWalletId, 128),
      toWalletId: clampString(input.toWalletId, 128),
      amount: clampNumber(input.amount, 0.01, LIMITS.MAX_AMOUNT),
      fee: clampNumber(input.fee, 0, 10000000),
      date: ensureDate(input.date),
      notes: clampString(input.notes || '', 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTransfer(uid: string, transferId: string): Promise<void> {
  const path = `users/${uid}/transfers/${transferId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transfers', transferId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface DebtInput {
  kind: DebtKind;
  personName: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  monthlyInstallment: number;
  dueDate: string;
  notes: string;
}

export async function createDebt(uid: string, input: DebtInput): Promise<void> {
  const path = `users/${uid}/debts`;
  try {
    await addDoc(collection(db, 'users', uid, 'debts'), {
      ownerId: uid,
      kind: input.kind,
      personName: clampString(input.personName, 80),
      title: clampString(input.title, 120),
      totalAmount: clampNumber(input.totalAmount, 0.01, LIMITS.MAX_AMOUNT),
      paidAmount: clampNumber(input.paidAmount, 0, LIMITS.MAX_AMOUNT),
      monthlyInstallment: clampNumber(input.monthlyInstallment, 0, LIMITS.MAX_AMOUNT),
      dueDate: ensureDate(input.dueDate),
      notes: clampString(input.notes || '', 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDebt(uid: string, debtId: string, input: DebtInput): Promise<void> {
  const path = `users/${uid}/debts/${debtId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'debts', debtId), {
      kind: input.kind,
      personName: clampString(input.personName, 80),
      title: clampString(input.title, 120),
      totalAmount: clampNumber(input.totalAmount, 0.01, LIMITS.MAX_AMOUNT),
      paidAmount: clampNumber(input.paidAmount, 0, LIMITS.MAX_AMOUNT),
      monthlyInstallment: clampNumber(input.monthlyInstallment, 0, LIMITS.MAX_AMOUNT),
      dueDate: ensureDate(input.dueDate),
      notes: clampString(input.notes || '', 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordDebtPayment(
  uid: string,
  debtId: string,
  newPaidAmount: number
): Promise<void> {
  const path = `users/${uid}/debts/${debtId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'debts', debtId), {
      paidAmount: clampNumber(newPaidAmount, 0, LIMITS.MAX_AMOUNT),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDebt(uid: string, debtId: string): Promise<void> {
  const path = `users/${uid}/debts/${debtId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'debts', debtId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Assets & Net Worth Snapshots ---

export interface AssetInput {
  name: string;
  category: AssetCategory;
  currentValue: number;
  purchaseValue: number;
  acquiredDate: string;
  notes: string;
}

export async function createAsset(uid: string, input: AssetInput): Promise<void> {
  const path = `users/${uid}/assets`;
  try {
    await addDoc(collection(db, 'users', uid, 'assets'), {
      ownerId: uid,
      name: clampString(input.name, 100),
      category: input.category,
      currentValue: clampNumber(input.currentValue, 0, LIMITS.MAX_AMOUNT),
      purchaseValue: clampNumber(input.purchaseValue, 0, LIMITS.MAX_AMOUNT),
      acquiredDate: ensureDate(input.acquiredDate),
      notes: clampString(input.notes || '', 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateAsset(uid: string, assetId: string, input: AssetInput): Promise<void> {
  const path = `users/${uid}/assets/${assetId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'assets', assetId), {
      name: clampString(input.name, 100),
      category: input.category,
      currentValue: clampNumber(input.currentValue, 0, LIMITS.MAX_AMOUNT),
      purchaseValue: clampNumber(input.purchaseValue, 0, LIMITS.MAX_AMOUNT),
      acquiredDate: ensureDate(input.acquiredDate),
      notes: clampString(input.notes || '', 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAsset(uid: string, assetId: string): Promise<void> {
  const path = `users/${uid}/assets/${assetId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'assets', assetId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface NetWorthSnapshotInput {
  month: string;
  walletsTotal: number;
  goalsTotal: number;
  customAssetsTotal: number;
  receivablesTotal: number;
  assetsTotal: number;
  liabilitiesTotal: number;
  netWorth: number;
}

export async function upsertNetWorthSnapshot(
  uid: string,
  input: NetWorthSnapshotInput,
  exists: boolean
): Promise<void> {
  const safeMonth = MONTH_PATTERN.test(input.month) ? input.month : getTodayISO().slice(0, 7);
  const path = `users/${uid}/netWorthSnapshots/${safeMonth}`;
  const metrics = {
    walletsTotal: clampNumber(input.walletsTotal, -LIMITS.MAX_AMOUNT, LIMITS.MAX_AMOUNT),
    goalsTotal: clampNumber(input.goalsTotal, 0, LIMITS.MAX_AMOUNT),
    customAssetsTotal: clampNumber(input.customAssetsTotal, 0, LIMITS.MAX_AMOUNT),
    receivablesTotal: clampNumber(input.receivablesTotal, 0, LIMITS.MAX_AMOUNT),
    assetsTotal: clampNumber(input.assetsTotal, -LIMITS.MAX_AMOUNT, LIMITS.MAX_AMOUNT * 4),
    liabilitiesTotal: clampNumber(input.liabilitiesTotal, 0, LIMITS.MAX_AMOUNT),
    netWorth: clampNumber(input.netWorth, -LIMITS.MAX_AMOUNT * 2, LIMITS.MAX_AMOUNT * 4),
    updatedAt: serverTimestamp(),
  };
  try {
    const ref = doc(db, 'users', uid, 'netWorthSnapshots', safeMonth);
    if (exists) {
      await updateDoc(ref, metrics);
    } else {
      await setDoc(ref, {
        ownerId: uid,
        month: safeMonth,
        ...metrics,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, exists ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteNetWorthSnapshot(uid: string, snapshotId: string): Promise<void> {
  const path = `users/${uid}/netWorthSnapshots/${snapshotId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'netWorthSnapshots', snapshotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

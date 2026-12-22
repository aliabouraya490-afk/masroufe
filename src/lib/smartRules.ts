import type { BudgetSpace, ExpenseBucket, TransactionType } from '../types';

export interface SmartRule {
  id: string;
  keyword: string;
  type: TransactionType;
  category: string;
  bucket: ExpenseBucket | 'income';
  space: BudgetSpace;
  walletId?: string;
}

function rulesKey(uid: string): string {
  return `mizan_smart_rules_${uid}`;
}

export function loadSmartRules(uid: string): SmartRule[] {
  try {
    const raw = window.localStorage.getItem(rulesKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (r): r is SmartRule =>
        typeof r === 'object' &&
        r !== null &&
        typeof (r as SmartRule).id === 'string' &&
        typeof (r as SmartRule).keyword === 'string' &&
        typeof (r as SmartRule).category === 'string'
    );
  } catch {
    return [];
  }
}

export function saveSmartRules(uid: string, rules: SmartRule[]): void {
  try {
    window.localStorage.setItem(rulesKey(uid), JSON.stringify(rules.slice(0, 80)));
  } catch {
    // ignore storage errors
  }
}

export function matchSmartRule(
  title: string,
  type: TransactionType,
  rules: SmartRule[]
): SmartRule | null {
  const clean = title.trim().toLowerCase();
  if (!clean) return null;
  let best: SmartRule | null = null;
  for (const rule of rules) {
    if (rule.type !== type) continue;
    const kw = rule.keyword.trim().toLowerCase();
    if (!kw) continue;
    if (clean.includes(kw)) {
      if (!best || kw.length > best.keyword.trim().length) {
        best = rule;
      }
    }
  }
  return best;
}

export const STARTER_SMART_RULES: Omit<SmartRule, 'id'>[] = [
  {
    keyword: 'وقود',
    type: 'expense',
    category: 'المواصلات والوقود',
    bucket: 'needs',
    space: 'personal',
  },
  {
    keyword: 'إيجار',
    type: 'expense',
    category: 'السكن والفواتير',
    bucket: 'needs',
    space: 'family',
  },
  {
    keyword: 'كهرباء',
    type: 'expense',
    category: 'السكن والفواتير',
    bucket: 'needs',
    space: 'family',
  },
  {
    keyword: 'مقاضي',
    type: 'expense',
    category: 'الطعام والمقاضي',
    bucket: 'needs',
    space: 'family',
  },
  {
    keyword: 'مطعم',
    type: 'expense',
    category: 'المطاعم والترفيه',
    bucket: 'wants',
    space: 'personal',
  },
  {
    keyword: 'قهوة',
    type: 'expense',
    category: 'المطاعم والترفيه',
    bucket: 'wants',
    space: 'personal',
  },
  {
    keyword: 'راتب',
    type: 'income',
    category: 'راتب شهري',
    bucket: 'income',
    space: 'personal',
  },
  {
    keyword: 'مشروع',
    type: 'income',
    category: 'عمل حر ومشاريع',
    bucket: 'income',
    space: 'work',
  },
];

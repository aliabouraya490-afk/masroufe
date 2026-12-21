import type { Lang } from '../i18n/translations';
import { formatMoney } from './formatters';
import type { CurrencyCode } from '../types';

export type WhatsAppEventKey =
  | 'expense'
  | 'income'
  | 'delete'
  | 'transfer'
  | 'wallet'
  | 'debt'
  | 'goal'
  | 'budget'
  | 'task';

export interface WhatsAppAlertEvents {
  expense: boolean;
  income: boolean;
  delete: boolean;
  transfer: boolean;
  wallet: boolean;
  debt: boolean;
  goal: boolean;
  budget: boolean;
  task: boolean;
}

export interface WhatsAppAlertsConfig {
  enabled: boolean;
  countryCode: string;
  phoneLocal: string;
  fullPhone: string; // digits only e.g. 2250701020304
  promptAfterAction: boolean;
  events: WhatsAppAlertEvents;
}

export interface WhatsAppAlertItem {
  id: string;
  event: WhatsAppEventKey;
  title: string;
  message: string;
  createdAt: string;
  read: boolean;
  delivery: 'ready' | 'sent' | 'failed';
}

export interface WhatsAppServerStatus {
  configured: boolean;
  provider: 'meta' | 'callmebot' | 'none';
}

export const COUNTRY_CODES = [
  { code: '225', label: '🇨🇮 +225' },
  { code: '221', label: '🇸🇳 +221' },
  { code: '223', label: '🇲🇱 +223' },
  { code: '226', label: '🇧🇫 +226' },
  { code: '212', label: '🇲🇦 +212' },
  { code: '213', label: '🇩🇿 +213' },
  { code: '216', label: '🇹🇳 +216' },
  { code: '20', label: '🇪🇬 +20' },
  { code: '966', label: '🇸🇦 +966' },
  { code: '971', label: '🇦🇪 +971' },
  { code: '961', label: '🇱🇧 +961' },
  { code: '962', label: '🇯🇴 +962' },
  { code: '33', label: '🇫🇷 +33' },
  { code: '1', label: '🇺🇸 +1' },
] as const;

export const DEFAULT_WHATSAPP_EVENTS: WhatsAppAlertEvents = {
  expense: true,
  income: true,
  delete: true,
  transfer: true,
  wallet: true,
  debt: true,
  goal: true,
  budget: true,
  task: true,
};

export const DEFAULT_WHATSAPP_CONFIG: WhatsAppAlertsConfig = {
  enabled: false,
  countryCode: '225',
  phoneLocal: '',
  fullPhone: '',
  promptAfterAction: true,
  events: { ...DEFAULT_WHATSAPP_EVENTS },
};

const MAX_LOG_ITEMS = 40;

function configKey(uid: string) {
  return `mizan_wa_cfg_${uid}`;
}

function logKey(uid: string) {
  return `mizan_wa_log_${uid}`;
}

export function normalizeDigits(raw: string): string {
  return raw.replace(/\D+/g, '');
}

export function buildFullPhone(countryCode: string, local: string): string {
  const cc = normalizeDigits(countryCode);
  let num = normalizeDigits(local);
  if (num.startsWith('00')) num = num.slice(2);
  if (cc && num.startsWith(cc) && num.length > cc.length + 5) {
    return num.slice(0, 15);
  }
  if (cc !== '225' && num.startsWith('0') && num.length > 6) {
    num = num.slice(1);
  }
  return `${cc}${num}`.slice(0, 15);
}

export function isValidWhatsAppPhone(fullPhone: string): boolean {
  const digits = normalizeDigits(fullPhone);
  return digits.length >= 8 && digits.length <= 15;
}

export function loadWhatsAppConfig(uid: string): WhatsAppAlertsConfig {
  try {
    const raw = window.localStorage.getItem(configKey(uid));
    if (!raw) return { ...DEFAULT_WHATSAPP_CONFIG, events: { ...DEFAULT_WHATSAPP_EVENTS } };
    const parsed = JSON.parse(raw) as Partial<WhatsAppAlertsConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      countryCode: typeof parsed.countryCode === 'string' && parsed.countryCode ? parsed.countryCode : '225',
      phoneLocal: typeof parsed.phoneLocal === 'string' ? parsed.phoneLocal : '',
      fullPhone: typeof parsed.fullPhone === 'string' ? normalizeDigits(parsed.fullPhone) : '',
      promptAfterAction: parsed.promptAfterAction !== false,
      events: {
        ...DEFAULT_WHATSAPP_EVENTS,
        ...(parsed.events ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_WHATSAPP_CONFIG, events: { ...DEFAULT_WHATSAPP_EVENTS } };
  }
}

export function saveWhatsAppConfig(uid: string, cfg: WhatsAppAlertsConfig): void {
  try {
    window.localStorage.setItem(configKey(uid), JSON.stringify(cfg));
  } catch {
    // ignore storage errors
  }
}

export function loadWhatsAppLog(uid: string): WhatsAppAlertItem[] {
  try {
    const raw = window.localStorage.getItem(logKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_LOG_ITEMS) as WhatsAppAlertItem[];
  } catch {
    return [];
  }
}

export function saveWhatsAppLog(uid: string, items: WhatsAppAlertItem[]): void {
  try {
    window.localStorage.setItem(logKey(uid), JSON.stringify(items.slice(0, MAX_LOG_ITEMS)));
  } catch {
    // ignore storage errors
  }
}

export function buildWaMeUrl(fullPhone: string, message: string): string | null {
  if (!isValidWhatsAppPhone(fullPhone)) return null;
  const digits = normalizeDigits(fullPhone);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function buildEventMessage(params: {
  lang: Lang;
  eventLabel: string;
  details: string;
  amount?: number;
  isPositive?: boolean;
  remainingCash: number;
  currency: CurrencyCode;
}): string {
  const { lang, eventLabel, details, amount, isPositive, remainingCash, currency } = params;
  const header = lang === 'en' ? `Mizan Alert — ${eventLabel}` : lang === 'fr' ? `Alerte Mizan — ${eventLabel}` : `تنبيه ميزان — ${eventLabel}`;
  const amountLine =
    typeof amount === 'number' && Number.isFinite(amount)
      ? lang === 'en'
        ? `Amount: ${isPositive ? '+' : '-'}${formatMoney(amount, currency)}`
        : lang === 'fr'
          ? `Montant : ${isPositive ? '+' : '-'}${formatMoney(amount, currency)}`
          : `المبلغ: ${isPositive ? '+' : '-'}${formatMoney(amount, currency)}`
      : '';
  const balanceLine =
    lang === 'en'
      ? `Remaining balance: ${formatMoney(remainingCash, currency)}`
      : lang === 'fr'
        ? `Solde restant : ${formatMoney(remainingCash, currency)}`
        : `المال المتبقي: ${formatMoney(remainingCash, currency)}`;
  const timeLine = new Date().toLocaleString(
    lang === 'en' ? 'en-US' : lang === 'fr' ? 'fr-FR' : 'ar-EG',
    { dateStyle: 'short', timeStyle: 'short' }
  );

  return [header, details, amountLine, balanceLine, timeLine].filter(Boolean).join('\n');
}

export function buildFullSummaryMessage(params: {
  lang: Lang;
  currency: CurrencyCode;
  displayName: string;
  baseMonthly: number;
  sideWorkIncome: number;
  monthExpense: number;
  monthSavings: number;
  remainingCash: number;
  todayExpense: number;
  todayIncome: number;
  overdueDebtsCount: number;
  overdueDebtsTotal: number;
  nearBudgetCount: number;
}): string {
  const {
    lang,
    currency,
    displayName,
    baseMonthly,
    sideWorkIncome,
    monthExpense,
    monthSavings,
    remainingCash,
    todayExpense,
    todayIncome,
    overdueDebtsCount,
    overdueDebtsTotal,
    nearBudgetCount,
  } = params;

  if (lang === 'en') {
    return [
      `Mizan Monthly Summary — ${displayName}`,
      `Remaining money: ${formatMoney(remainingCash, currency)}`,
      `Base income: ${formatMoney(baseMonthly, currency)}`,
      sideWorkIncome > 0 ? `Side work added: +${formatMoney(sideWorkIncome, currency)}` : '',
      `Month expenses: -${formatMoney(monthExpense, currency)}`,
      monthSavings > 0 ? `Savings: ${formatMoney(monthSavings, currency)}` : '',
      `Today: +${formatMoney(todayIncome, currency)} / -${formatMoney(todayExpense, currency)}`,
      overdueDebtsCount > 0 ? `Due/Overdue debts (${overdueDebtsCount}): ${formatMoney(overdueDebtsTotal, currency)}` : '',
      nearBudgetCount > 0 ? `Categories near/over cap: ${nearBudgetCount}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (lang === 'fr') {
    return [
      `Synthèse Mizan — ${displayName}`,
      `Argent restant : ${formatMoney(remainingCash, currency)}`,
      `Revenu de base : ${formatMoney(baseMonthly, currency)}`,
      sideWorkIncome > 0 ? `Revenus extra : +${formatMoney(sideWorkIncome, currency)}` : '',
      `Dépenses du mois : -${formatMoney(monthExpense, currency)}`,
      monthSavings > 0 ? `Épargne : ${formatMoney(monthSavings, currency)}` : '',
      `Aujourd’hui : +${formatMoney(todayIncome, currency)} / -${formatMoney(todayExpense, currency)}`,
      overdueDebtsCount > 0 ? `Dettes à échéance (${overdueDebtsCount}) : ${formatMoney(overdueDebtsTotal, currency)}` : '',
      nearBudgetCount > 0 ? `Plafonds proches/dépassés : ${nearBudgetCount}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `ملخص ميزان المالي — ${displayName}`,
    `المال المتبقي هذا الشهر: ${formatMoney(remainingCash, currency)}`,
    `الدخل الأساسي: ${formatMoney(baseMonthly, currency)}`,
    sideWorkIncome > 0 ? `العمل الخاص المضاف: +${formatMoney(sideWorkIncome, currency)}` : '',
    `مصاريف الشهر: -${formatMoney(monthExpense, currency)}`,
    monthSavings > 0 ? `الادخار: ${formatMoney(monthSavings, currency)}` : '',
    `اليوم: +${formatMoney(todayIncome, currency)} / -${formatMoney(todayExpense, currency)}`,
    overdueDebtsCount > 0 ? `ديون/أقساط قريبة أو متأخرة (${overdueDebtsCount}): ${formatMoney(overdueDebtsTotal, currency)}` : '',
    nearBudgetCount > 0 ? `فئات قريبة/متجاوزة للسقف: ${nearBudgetCount}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function fetchWhatsAppServerStatus(idToken: string): Promise<WhatsAppServerStatus> {
  try {
    const resp = await fetch('/api/whatsapp-status', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) return { configured: false, provider: 'none' };
    return (await resp.json()) as WhatsAppServerStatus;
  } catch {
    return { configured: false, provider: 'none' };
  }
}

export async function sendWhatsAppViaServer(
  idToken: string,
  phone: string,
  message: string
): Promise<{ sent: boolean; reason?: string }> {
  try {
    const resp = await fetch('/api/whatsapp-notify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ phone: normalizeDigits(phone), message }),
    });
    if (!resp.ok) return { sent: false, reason: 'HTTP_ERROR' };
    return (await resp.json()) as { sent: boolean; reason?: string };
  } catch {
    return { sent: false, reason: 'NETWORK_ERROR' };
  }
}

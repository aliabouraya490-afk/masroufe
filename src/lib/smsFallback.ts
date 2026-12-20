import type { BudgetBucket, BudgetSpace, TransactionType } from '../types';
import { getTodayISO } from './formatters';

export interface ParsedSMSResult {
  type: TransactionType;
  title: string;
  merchant: string;
  amount: number;
  fee: number;
  category: string;
  bucket: BudgetBucket;
  date: string;
  walletNameHint: string;
  space: BudgetSpace;
  notes: string;
  source?: 'ai' | 'local';
}

function parseCleanNumber(raw: string): number {
  const normalized = raw
    .replace(/\u00a0/g, ' ')
    .replace(/[\s,._](?=\d{3}(?:\D|$))/g, '')
    .replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) && num > 0 ? Math.round(num * 100) / 100 : 0;
}

export function parseSMSLocally(smsText: string): ParsedSMSResult {
  const text = smsText.trim();
  const lower = text.toLowerCase();

  const isIncome =
    /(re[cç]u|received|cr[eé]dit|d[eé]p[oô]t|est arrivé|vous avez recu|استلمت|إيداع|تم ايداع|حوالة واردة)/i.test(
      text
    );
  const type: TransactionType = isIncome ? 'income' : 'expense';

  let walletNameHint = '';
  if (lower.includes('wave')) walletNameHint = 'Wave';
  else if (lower.includes('orange')) walletNameHint = 'Orange Money';
  else if (lower.includes('mtn') || lower.includes('momo')) walletNameHint = 'MTN MoMo';
  else if (lower.includes('moov') || lower.includes('flooz')) walletNameHint = 'Moov Money';
  else if (/(ecobank|sgbci|sgci|nsia|bici|uba|boa|bank|بنك|banque)/i.test(text)) {
    walletNameHint = 'Bank';
  }

  const feeMatch = text.match(
    /(?:frais|fee|commission|الرسوم|رسوم)\s*[:=-]?\s*(\d[\d\s.,]*)\s*(?:f|fcfa|cfa|xof|فرنك)?/i
  );
  const fee = feeMatch ? parseCleanNumber(feeMatch[1]) : 0;

  const amountMatch =
    text.match(/(\d[\d\s.,]*)\s*(?:fcfa|cfa|xof|fr(?:ancs?)?|فرنك|f\b)/i) ||
    text.match(
      /(?:montant|amount|envoy[eé]|pay[eé]|re[cç]u|retrait|sent|paid|دفعت|مبلغ|حولت|استلمت)\s*[:=-]?\s*(\d[\d\s.,]*)/i
    );
  const amount = amountMatch ? parseCleanNumber(amountMatch[1]) : 0;

  const recipientMatch = text.match(
    /(?:à|a|vers|chez|to|from|de|إلى|الى|لـ|من)\s+([A-Za-zÀ-ÿ\u0600-\u06FF][A-Za-zÀ-ÿ\u0600-\u06FF0-9\s._-]{1,36}?)(?=\s*(?:\.|,|;|\n|le\s|on\s|frais|fee|solde|balance|id|réf|ref|تاريخ|برصيد|رسوم|$))/i
  );
  const merchant = recipientMatch ? recipientMatch[1].trim().slice(0, 60) : '';

  const isoMatch = text.match(/(\d{4})-(\d{2})-(\d{2})/);
  const dmyMatch = text.match(/(\d{2})[/-](\d{2})[/-](\d{4})/);
  let date = getTodayISO();
  if (isoMatch) {
    date = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  } else if (dmyMatch) {
    date = `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
  }

  let category = type === 'income' ? 'دخل إضافي' : 'أخرى';
  let bucket: BudgetBucket = type === 'income' ? 'income' : 'needs';
  if (type === 'expense') {
    if (/(cie|sodeci|canal|orange fibre|facture|كهرباء|ماء|إنترنت|ايجار|إيجار|loyer)/i.test(text)) {
      category = 'السكن والفواتير';
    } else if (/(yango|uber|taxi|station|essence|carburant|total|shell|بنزين|مواصلات)/i.test(text)) {
      category = 'المواصلات والوقود';
    } else if (/(carrefour|auchan|prosuma|supermarch|مقاضي|بقالة|طعام)/i.test(text)) {
      category = 'الطعام والمقاضي';
    } else if (/(pharmacie|clinique|hopital|صيدلية|مستشفى)/i.test(text)) {
      category = 'الصحة والتأمين';
    } else if (/(restaurant|café|cafe|مطعم|كافيه)/i.test(text)) {
      category = 'المطاعم والترفيه';
      bucket = 'wants';
    }
  }

  const refMatch = text.match(/(?:id|réf|ref|tx|المرجع)\s*[:#=-]?\s*([A-Za-z0-9_-]{4,24})/i);
  const notes = [
    walletNameHint ? `${walletNameHint}` : '',
    fee > 0 ? `Fee: ${fee}` : '',
    refMatch ? `Ref: ${refMatch[1]}` : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const title = merchant
    ? walletNameHint
      ? `${walletNameHint} · ${merchant}`
      : merchant
    : walletNameHint
      ? isIncome
        ? `${walletNameHint} Deposit`
        : `${walletNameHint} Payment`
      : text.slice(0, 48);

  return {
    type,
    title: title.slice(0, 120),
    merchant,
    amount,
    fee,
    category,
    bucket,
    date,
    walletNameHint,
    space: 'personal',
    notes: notes.slice(0, 260),
    source: 'local',
  };
}

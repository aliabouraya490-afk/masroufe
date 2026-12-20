import {
  CURRENCIES,
  type CurrencyCode,
  type SavingsGoal,
  type TransactionItem,
  type UserSettings,
  type WorkTask,
} from '../types';
import {
  BUCKET_TR,
  LANG_META,
  translateCategory,
  type Lang,
} from '../i18n/translations';

export function formatMoney(amount: number, currency: CurrencyCode): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const decimals = currency === 'XOF' ? 0 : 2;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safe));
  const symbol = CURRENCIES[currency]?.symbol ?? currency;
  return safe < 0 ? `-${formatted} ${symbol}` : `${formatted} ${symbol}`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 1,
  }).format(Number.isFinite(value) ? value : 0);
}

export function getTodayISO(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getCurrentMonthPrefix(): string {
  return getTodayISO().slice(0, 7);
}

export function getOffsetDateISO(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateISO(isoDate: string, daysDelta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + daysDelta);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatArabicDate(isoDate: string, lang: Lang = 'ar'): string {
  if (!isoDate || isoDate.length < 10) return isoDate;
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat(LANG_META[lang].locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function getMonthLabel(monthKey: string, lang: Lang = 'ar'): string {
  const [y, m] = monthKey.split('-').map(Number);
  const date = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat(LANG_META[lang].locale, {
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function exportTransactionsCSV(
  transactions: TransactionItem[],
  currency: CurrencyCode,
  lang: Lang = 'ar',
  filenameSuffix?: string
): void {
  const headers =
    lang === 'en'
      ? ['Date', 'Type', 'Description', 'Category', 'Bucket', `Amount (${currency})`, 'Recurring', 'Notes']
      : lang === 'fr'
        ? ['Date', 'Type', 'Description', 'Catégorie', 'Groupe', `Montant (${currency})`, 'Récurrent', 'Notes']
        : ['التاريخ', 'النوع', 'الوصف', 'الفئة', 'التصنيف المالي', `المبلغ (${currency})`, 'متكرر', 'ملاحظات'];
  const yes = lang === 'en' ? 'Yes' : lang === 'fr' ? 'Oui' : 'نعم';
  const no = lang === 'en' ? 'No' : lang === 'fr' ? 'Non' : 'لا';

  const rows = transactions.map((tx) => [
    tx.date,
    tx.type === 'income' ? BUCKET_TR.income[lang] : lang === 'en' ? 'Expense' : lang === 'fr' ? 'Dépense' : 'مصروف',
    `"${tx.title.replace(/"/g, '""')}"`,
    `"${translateCategory(tx.category, lang).replace(/"/g, '""')}"`,
    BUCKET_TR[tx.bucket][lang],
    tx.amount.toString(),
    tx.isRecurring ? yes : no,
    `"${(tx.notes || '').replace(/"/g, '""')}"`,
  ]);
  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', `mizan-${filenameSuffix || `transactions-${getTodayISO()}`}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export interface SmartInsight {
  id: string;
  severity: 'good' | 'warn' | 'alert';
  title: string;
  message: string;
}

export function generateInsights(
  settings: UserSettings | null,
  transactions: TransactionItem[],
  tasks: WorkTask[],
  goals: SavingsGoal[],
  lang: Lang = 'ar'
): SmartInsight[] {
  const insights: SmartInsight[] = [];
  const monthPrefix = getCurrentMonthPrefix();
  const monthTx = transactions.filter((t) => t.date.startsWith(monthPrefix));
  const income = monthTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const effectiveBase = income > 0 ? income : settings?.monthlyIncomeTarget ?? 0;

  const needs = monthTx.filter((t) => t.bucket === 'needs').reduce((s, t) => s + t.amount, 0);
  const wants = monthTx.filter((t) => t.bucket === 'wants').reduce((s, t) => s + t.amount, 0);
  const savings = monthTx.filter((t) => t.bucket === 'savings').reduce((s, t) => s + t.amount, 0);
  const recurring = monthTx.filter((t) => t.type === 'expense' && t.isRecurring);

  if (effectiveBase > 0 && settings) {
    const wantsPctActual = (wants / effectiveBase) * 100;
    const needsPctActual = (needs / effectiveBase) * 100;
    const savingsPctActual = (savings / effectiveBase) * 100;

    if (wantsPctActual > settings.wantsPct + 5) {
      insights.push({
        id: 'wants-high',
        severity: 'alert',
        title:
          lang === 'en'
            ? 'Wants spending above target'
            : lang === 'fr'
              ? 'Envies au-dessus du plafond'
              : 'تجاوز سقف الرغبات',
        message:
          lang === 'en'
            ? `Wants reached ${wantsPctActual.toFixed(0)}% vs your ${settings.wantsPct}% target. Try the 48-hour pause before non-essential purchases.`
            : lang === 'fr'
              ? `Les envies atteignent ${wantsPctActual.toFixed(0)}% contre ${settings.wantsPct}% prévus. Attendez 48h avant tout achat non essentiel.`
              : `إنفاق الرغبات بلغ ${wantsPctActual.toFixed(0)}% مقابل الحد المستهدف ${settings.wantsPct}%. طبّق قاعدة الانتظار 48 ساعة قبل أي شراء غير ضروري.`,
      });
    }
    if (needsPctActual > settings.needsPct + 8) {
      insights.push({
        id: 'needs-high',
        severity: 'warn',
        title:
          lang === 'en'
            ? 'High essential costs'
            : lang === 'fr'
              ? 'Charges essentielles élevées'
              : 'ارتفاع بند الأساسيات',
        message:
          lang === 'en'
            ? `Essentials take ${needsPctActual.toFixed(0)}% of your baseline income. Review fixed bills for potential savings.`
            : lang === 'fr'
              ? `Les essentiels absorbent ${needsPctActual.toFixed(0)}% de votre revenu. Révisez vos factures fixes.`
              : `الأساسيات تستهلك ${needsPctActual.toFixed(0)}% من دخلك المرجعي. راجع الفواتير الثابتة أو ابحث عن بدائل أقل كلفة.`,
      });
    }
    if (savingsPctActual >= settings.savingsPct) {
      insights.push({
        id: 'savings-good',
        severity: 'good',
        title:
          lang === 'en'
            ? 'Great savings discipline'
            : lang === 'fr'
              ? 'Excellente épargne ce mois-ci'
              : 'التزام ممتاز بالادخار',
        message:
          lang === 'en'
            ? `You reached ${savingsPctActual.toFixed(0)}% saved this month, meeting your ${settings.savingsPct}% target.`
            : lang === 'fr'
              ? `Vous avez épargné ${savingsPctActual.toFixed(0)}% ce mois-ci, au-delà de l’objectif de ${settings.savingsPct}%.`
              : `وصلت إلى ${savingsPctActual.toFixed(0)}% للادخار والاستثمار هذا الشهر، متجاوزاً هدفك البالغ ${settings.savingsPct}%.`,
      });
    }
  }

  if (recurring.length >= 3) {
    const recSum = recurring.reduce((s, t) => s + t.amount, 0);
    const amt = formatMoney(recSum, settings?.currency ?? 'XOF');
    insights.push({
      id: 'recurring-check',
      severity: 'warn',
      title:
        lang === 'en'
          ? 'Review recurring subscriptions'
          : lang === 'fr'
            ? 'Vérifiez vos abonnements'
            : 'مراجعة الاشتراكات المتكررة',
      message:
        lang === 'en'
          ? `You have ${recurring.length} recurring items totaling ${amt}. Cancel any you don't use weekly.`
          : lang === 'fr'
            ? `${recurring.length} charges récurrentes totalisant ${amt}. Supprimez celles inutilisées.`
            : `لديك ${recurring.length} التزامات واشتراكات شهرية بإجمالي ${amt}. راجع أي اشتراك لا تستخدمه أسبوعياً.`,
    });
  }

  const hasEmergency = goals.some((g) => g.category === 'emergency');
  if (!hasEmergency && (transactions.length > 0 || goals.length > 0)) {
    insights.push({
      id: 'no-emergency',
      severity: 'warn',
      title:
        lang === 'en'
          ? 'No emergency fund yet'
          : lang === 'fr'
            ? 'Aucun fonds d’urgence'
            : 'صندوق الطوارئ غير مضاف',
      message:
        lang === 'en'
          ? 'Add an emergency fund goal covering 3–6 months of essentials.'
          : lang === 'fr'
            ? 'Créez un fonds d’urgence couvrant 3 à 6 mois de dépenses essentielles.'
            : 'أضف هدف صندوق طوارئ يغطي 3 إلى 6 أشهر من أساسياتك لحماية خطتك المالية من أي ظرف مفاجئ.',
    });
  }

  const today = getTodayISO();
  const overdueUrgent = tasks.filter(
    (t) => t.status !== 'done' && t.quadrant === 'do' && t.dueDate < today
  );
  if (overdueUrgent.length > 0) {
    insights.push({
      id: 'overdue-tasks',
      severity: 'alert',
      title:
        lang === 'en'
          ? `${overdueUrgent.length} overdue urgent tasks`
          : lang === 'fr'
            ? `${overdueUrgent.length} tâches urgentes en retard`
            : `${overdueUrgent.length} مهام عاجلة متأخرة`,
      message:
        lang === 'en'
          ? 'Block a 50-minute deep focus session to clear your highest-priority item.'
          : lang === 'fr'
            ? 'Bloquez une session de 50 min pour traiter la priorité principale.'
            : 'خصص جلسة تركيز عميق مدتها 50 دقيقة لإنهاء أهم مهمة عاجلة.',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'steady',
      severity: 'good',
      title:
        lang === 'en'
          ? 'Balanced spending & routine'
          : lang === 'fr'
            ? 'Équilibre financier stable'
            : 'توازن مالي وعملي مستقر',
      message:
        lang === 'en'
          ? 'Keep recording daily expenses and review your category caps weekly.'
          : lang === 'fr'
            ? 'Continuez à saisir vos dépenses quotidiennes et suivez vos plafonds chaque semaine.'
            : 'استمر في تسجيل مصاريفك اليومية ومراجعة سقوف الفئات أسبوعياً.',
    });
  }

  return insights.slice(0, 3);
}

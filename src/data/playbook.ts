import type { Lang, TrText } from '../i18n/translations';

export type PlaybookDomain = 'finance' | 'work' | 'synergy';

export type PlaybookActionType =
  | 'apply_50_30_20'
  | 'apply_60_20_20'
  | 'apply_40_30_30'
  | 'create_emergency_goal'
  | 'create_weekly_review_task'
  | 'open_deep_timer';

export interface PlaybookFramework {
  id: string;
  order: string;
  domain: PlaybookDomain;
  title: TrText;
  summary: TrText;
  whyItWorks: TrText;
  steps: Record<Lang, string[]>;
  formula: TrText;
  actionLabel?: TrText;
  actionType?: PlaybookActionType;
}

export const PLAYBOOK_FRAMEWORKS: PlaybookFramework[] = [
  {
    id: 'rule-50-30-20',
    order: '01',
    domain: 'finance',
    title: {
      ar: 'قاعدة الميزانية الذكية 50 / 30 / 20',
      en: 'The 50 / 30 / 20 Budget Rule',
      fr: 'La règle budgétaire 50 / 30 / 20',
    },
    summary: {
      ar: 'تقسيم صافي دخلك الشهري تلقائياً إلى ثلاث حقائب واضحة تمنع العشوائية في الإنفاق.',
      en: 'Split your monthly net income into three clear buckets to stop random spending.',
      fr: 'Répartissez votre revenu net en trois enveloppes claires pour éviter les imprévus.',
    },
    whyItWorks: {
      ar: 'بدلاً من تتبع كل قرش بتوتر، تمنحك سقوفاً مرنة تحمي الادخار وتسمح بالاستمتاع بلا ذنب.',
      en: 'Instead of stressing over tiny receipts, flexible caps protect savings while allowing guilt-free fun.',
      fr: 'Plutôt que de tout micro-gérer, ces plafonds flexibles protègent votre épargne.',
    },
    formula: {
      ar: '50% أساسيات · 30% رغبات · 20% ادخار واستثمار',
      en: '50% Needs · 30% Wants · 20% Savings & Investing',
      fr: '50% Essentiels · 30% Envies · 20% Épargne',
    },
    steps: {
      ar: [
        'خصّص نصف الدخل للسكن والفواتير والطعام الأساسي والمواصلات.',
        'احصر المطاعم والترفيه والتسوق غير الضروري ضمن 30% كحد أقصى.',
        'حوّل 20% فوراً للادخار أو الاستثمار أو سداد الالتزامات ذات الفائدة.',
      ],
      en: [
        'Allocate half of your income to housing, bills, groceries, and transport.',
        'Keep dining, leisure, and non-essential shopping within 30%.',
        'Move 20% immediately to savings, investing, or debt payoff.',
      ],
      fr: [
        'Allouez 50% au logement, aux factures, aux courses et au transport.',
        'Limitez les sorties, loisirs et achats non essentiels à 30%.',
        'Transférez 20% vers l’épargne, l’investissement ou le remboursement de dettes.',
      ],
    },
    actionLabel: {
      ar: 'تطبيق 50/30/20 على ميزانيتي',
      en: 'Apply 50/30/20 to my budget',
      fr: 'Appliquer 50/30/20 à mon budget',
    },
    actionType: 'apply_50_30_20',
  },
  {
    id: 'pay-yourself-first',
    order: '02',
    domain: 'finance',
    title: {
      ar: 'نظام الدفع لنفسك أولاً (الادخار التلقائي)',
      en: 'Pay Yourself First',
      fr: 'Se payer en premier',
    },
    summary: {
      ar: 'اقلب المعادلة التقليدية: ادّخر أولاً ثم أنفق المتبقي، لا العكس.',
      en: 'Flip the old formula: save first, then spend what remains.',
      fr: 'Inversez la formule : épargnez d’abord, dépensez ensuite ce qu’il reste.',
    },
    whyItWorks: {
      ar: 'تزيل الاعتماد على قوة الإرادة نهاية الشهر، وتحوّل الادخار إلى التزام ثابت غير قابل للتأجيل.',
      en: 'Removes reliance on end-of-month willpower and turns saving into a non-negotiable habit.',
      fr: 'Supprime l’effort de volonté en fin de mois et automatise l’épargne.',
    },
    formula: {
      ar: 'الدخل − الادخار المستهدف = الميزانية المتاحة للإنفاق',
      en: 'Income − Target Savings = Available to Spend',
      fr: 'Revenu − Épargne cible = Reste à dépenser',
    },
    steps: {
      ar: [
        'اضبط تحويلاً آلياً في اليوم نفسه لنزول الراتب أو استلام دفعة العميل.',
        'ضع مبلغ الادخار في حساب منفصل بعيداً عن بطاقة الإنفاق اليومي.',
        'ابدأ بنسبة واقعية ولو 10% وارفعها 2% مع كل زيادة في الدخل.',
      ],
      en: [
        'Automate a transfer on the exact day your salary arrives.',
        'Keep savings in a separate account away from your daily card.',
        'Start realistically (even 10%) and raise by 2% with every income bump.',
      ],
      fr: [
        'Programmez un virement automatique le jour du salaire.',
        'Placez l’épargne sur un compte séparé de votre carte quotidienne.',
        'Commencez à 10% puis augmentez progressivement.',
      ],
    },
    actionLabel: {
      ar: 'تطبيق خطة تسريع الادخار 40/30/30',
      en: 'Apply fast-save plan 40/30/30',
      fr: 'Appliquer le plan accéléré 40/30/30',
    },
    actionType: 'apply_40_30_30',
  },
  {
    id: 'emergency-fund',
    order: '03',
    domain: 'finance',
    title: {
      ar: 'صندوق الطوارئ (درع الأمان المالي)',
      en: 'Emergency Fund Safety Net',
      fr: 'Fonds d’urgence',
    },
    summary: {
      ar: 'احتياطي نقدي سائل يغطي 3 إلى 6 أشهر من نفقاتك الأساسية فقط.',
      en: 'A liquid cash reserve covering 3 to 6 months of essential expenses.',
      fr: 'Une réserve liquide couvrant 3 à 6 mois de dépenses essentielles.',
    },
    whyItWorks: {
      ar: 'يحمي قراراتك المهنية ويمنعك من الاستدانة أو تسييل استثماراتك عند أي ظرف مفاجئ.',
      en: 'Prevents high-interest debt and protects long-term investments during surprises.',
      fr: 'Évite les dettes coûteuses et sécurise vos décisions en cas d’imprévu.',
    },
    formula: {
      ar: 'هدف الصندوق = مصاريفك الأساسية الشهرية × 3 إلى 6 أشهر',
      en: 'Target = Monthly Essential Costs × 3–6 months',
      fr: 'Objectif = Dépenses essentielles mensuelles × 3 à 6 mois',
    },
    steps: {
      ar: [
        'احسب متوسط مصاريفك الأساسية الشهرية (من دون الكماليات).',
        'ابدأ بهدف مرحلي يغطي شهراً واحداً، ثم توسع إلى 3 فـ 6 أشهر.',
        'لا يُستخدم هذا الصندوق إلا للطوارئ الحقيقية.',
      ],
      en: [
        'Calculate your average essential monthly expenses (excluding wants).',
        'Start with a 1-month milestone, then grow to 3–6 months.',
        'Reserve it strictly for genuine emergencies.',
      ],
      fr: [
        'Calculez vos dépenses essentielles moyennes hors loisirs.',
        'Visez d’abord 1 mois, puis montez à 3–6 mois.',
        'Utilisez cette réserve uniquement en cas d’urgence réelle.',
      ],
    },
    actionLabel: {
      ar: 'إنشاء هدف صندوق طوارئ تلقائياً',
      en: 'Create emergency fund goal',
      fr: 'Créer un fonds d’urgence',
    },
    actionType: 'create_emergency_goal',
  },
  {
    id: 'rule-48-hours',
    order: '04',
    domain: 'finance',
    title: {
      ar: 'قاعدة الانتظار 48 ساعة + تكلفة ساعات العمل',
      en: '48-Hour Rule & Work-Hour Cost',
      fr: 'Règle des 48h et coût en heures',
    },
    summary: {
      ar: 'فلتر نفسي قبل أي شراء ضمن بند الرغبات يتجاوز مبلغاً محدداً.',
      en: 'A simple cooling-off filter before any non-essential purchase.',
      fr: 'Un filtre simple avant tout achat plaisir non indispensable.',
    },
    whyItWorks: {
      ar: 'يُضعف الشراء العاطفي اللحظي ويحوّل السعر من رقم مجرّد إلى وقت حقيقي من حياتك.',
      en: 'Cuts impulse buying by converting price tags into real hours of your life.',
      fr: 'Réduit les achats impulsifs en convertissant le prix en heures travaillées.',
    },
    formula: {
      ar: 'ساعات العمل المطلوبة = سعر السلعة ÷ أجرك الفعلي للساعة',
      en: 'Hours Cost = Item Price ÷ Your Hourly Rate',
      fr: 'Coût en heures = Prix ÷ Taux horaire',
    },
    steps: {
      ar: [
        'أجّل أي شراء غير أساسي لمدة 48 ساعة قبل الدفع.',
        'احسب كم ساعة عمل ستبذلها مقابل هذا المنتج.',
        'راجع اشتراكاتك الشهرية وألغِ كل ما لا تستخدمه أسبوعياً.',
      ],
      en: [
        'Wait 48 hours before paying for non-essential items.',
        'Calculate how many hours of work the purchase costs.',
        'Audit monthly subscriptions and cancel unused ones.',
      ],
      fr: [
        'Attendez 48 heures avant tout achat non essentiel.',
        'Calculez le nombre d’heures de travail nécessaires.',
        'Résiliez les abonnements peu utilisés.',
      ],
    },
    actionLabel: {
      ar: 'اعتماد خطة متوازنة 60/20/20',
      en: 'Apply balanced plan 60/20/20',
      fr: 'Appliquer le plan 60/20/20',
    },
    actionType: 'apply_60_20_20',
  },
  {
    id: 'eisenhower-matrix',
    order: '05',
    domain: 'work',
    title: {
      ar: 'مصفوفة أيزنهاور لتفكيك ضغط العمل',
      en: 'Eisenhower Prioritization Matrix',
      fr: 'Matrice d’Eisenhower',
    },
    summary: {
      ar: 'فرز كل المهام وفق محورين فقط: الأهمية والأولوية الزمنية.',
      en: 'Sort tasks by just two axes: importance and urgency.',
      fr: 'Triez vos tâches selon deux axes : importance et urgence.',
    },
    whyItWorks: {
      ar: 'تمنعك من الخلط بين الانشغال الدائم والإنجاز الحقيقي ذي العائد المرتفع.',
      en: 'Stops confusing constant busyness with high-impact progress.',
      fr: 'Évite de confondre agitation quotidienne et vrai progrès.',
    },
    formula: {
      ar: 'عاجل+مهم = نفّذ · مهم فقط = جدوِل · عاجل فقط = فوّض · غير ذلك = احذف',
      en: 'Do · Schedule · Delegate · Eliminate',
      fr: 'Faire · Planifier · Déléguer · Éliminer',
    },
    steps: {
      ar: [
        'ابدأ يومك بمراجعة مربع «عاجل ومهم» واحصره في 1–3 مهام كحد أقصى.',
        'احجز أوقاتاً محمية لمربع «مهم وغير عاجل» لأنه يصنع نقلة في دخلك.',
        'جمّع الطلبات الصغيرة في نافذة واحدة يومياً.',
      ],
      en: [
        'Start each morning with max 1–3 Urgent & Important items.',
        'Protect calendar blocks for Important, Not Urgent growth work.',
        'Batch small routine requests once a day.',
      ],
      fr: [
        'Limitez le cadran urgent et important à 1–3 tâches par jour.',
        'Protégez des créneaux pour les tâches importantes de long terme.',
        'Regroupez les petites demandes en une seule plage horaire.',
      ],
    },
  },
  {
    id: 'deep-work-blocks',
    order: '06',
    domain: 'work',
    title: {
      ar: 'العمل العميق وقاعدة الأولويات الثلاث',
      en: 'Deep Work & Rule of 3',
      fr: 'Travail concentré et règle de 3',
    },
    summary: {
      ar: 'تخصيص كتل زمنية خالية من المشتتات لإنجاز أهم 3 مهام يومياً.',
      en: 'Reserve distraction-free time blocks for your top 3 daily wins.',
      fr: 'Réservez des blocs sans distraction pour vos 3 priorités du jour.',
    },
    whyItWorks: {
      ar: 'تقليل التنقل بين المهام يرفع جودة المخرجات ويختصر وقت التنفيذ إلى النصف.',
      en: 'Reducing context-switching raises quality and cuts execution time.',
      fr: 'Limiter le multitâche améliore la qualité et fait gagner du temps.',
    },
    formula: {
      ar: 'كتلتان يومياً × 50 دقيقة تركيز متواصل + 10 دقائق راحة',
      en: '2 blocks/day × 50 min focus + 10 min break',
      fr: '2 blocs/jour × 50 min focus + 10 min pause',
    },
    steps: {
      ar: [
        'حدد في المساء السابق أهم 3 مهام فقط تحسم نجاح الغد.',
        'شغّل مؤقت العمل العميق وأغلق الإشعارات طوال الكتلة.',
        'اربط كل جلسة تركيز بمهمة محددة لقياس ساعاتك الفعلية.',
      ],
      en: [
        'Pick tomorrow’s Top 3 outcomes the evening before.',
        'Run the timer and silence notifications for the full block.',
        'Link each session to a task to measure real effort.',
      ],
      fr: [
        'Choisissez les 3 résultats clés la veille au soir.',
        'Coupez les notifications pendant tout le bloc.',
        'Associez chaque session à une tâche pour mesurer vos heures.',
      ],
    },
    actionLabel: {
      ar: 'تشغيل مؤقت التركيز العميق الآن',
      en: 'Open focus timer now',
      fr: 'Ouvrir le minuteur',
    },
    actionType: 'open_deep_timer',
  },
  {
    id: 'pareto-roi',
    order: '07',
    domain: 'synergy',
    title: {
      ar: 'ربط الوقت بالعائد المالي (قاعدة 80/20)',
      en: 'Time-to-Revenue ROI (80/20)',
      fr: 'Temps et retour financier (80/20)',
    },
    summary: {
      ar: 'قياس العائد المالي المتوقع لكل مهمة أو مشروع لمعرفة أين يذهب جهدك.',
      en: 'Track expected value per task to see where real returns come from.',
      fr: 'Mesurez la valeur attendue de chaque tâche pour cibler l’essentiel.',
    },
    whyItWorks: {
      ar: 'غالباً ما تأتي 80% من نتائجك المالية والمهنية من 20% فقط من الأنشطة المركّزة.',
      en: 'Typically 80% of financial results stem from 20% of focused activities.',
      fr: '80% des résultats proviennent souvent de 20% des actions ciblées.',
    },
    formula: {
      ar: 'العائد الفعلي للساعة = القيمة المالية للمهمة ÷ الساعات الفعلية',
      en: 'Hourly Value = Task Value ÷ Actual Hours',
      fr: 'Valeur horaire = Valeur tâche ÷ Heures réelles',
    },
    steps: {
      ar: [
        'أضف «القيمة المالية المتوقعة» لكل مهمة عمل داخل التطبيق.',
        'بعد إنهاء الأسبوع، قارن الساعات المستغرقة بالقيمة المحققة.',
        'أتمت أو فوّض المهام منخفضة العائد.',
      ],
      en: [
        'Record expected financial value on key work tasks.',
        'Review actual hours vs payoff at the end of the week.',
        'Delegate or drop low-return tasks.',
      ],
      fr: [
        'Ajoutez la valeur estimée aux tâches clés.',
        'Comparez chaque semaine les heures passées aux gains.',
        'Déléguez les activités à faible valeur.',
      ],
    },
  },
  {
    id: 'weekly-review',
    order: '08',
    domain: 'synergy',
    title: {
      ar: 'طقس المراجعة الأسبوعية (30 دقيقة فقط)',
      en: 'Weekly 30-Minute Review',
      fr: 'Revue hebdomadaire (30 min)',
    },
    summary: {
      ar: 'اجتماع أسبوعي ثابت مع نفسك لضبط المال والعمل معاً قبل الأسبوع الجديد.',
      en: 'A recurring 30-minute check-in to reset both spending and tasks.',
      fr: 'Un rendez-vous de 30 minutes pour ajuster budget et tâches.',
    },
    whyItWorks: {
      ar: 'يمحو التشتت، يكشف تسرب المصاريف مبكراً، ويمنع تراكم المهام المتأخرة.',
      en: 'Catches budget leaks early and prevents overdue tasks from piling up.',
      fr: 'Détecte les écarts budgétaires tôt et évite l’accumulation.',
    },
    formula: {
      ar: '10 د مراجعة مالية · 10 د تصفية مهام · 10 د تخطيط أولويات الأسبوع',
      en: '10m finances · 10m cleanup · 10m next week plan',
      fr: '10m budget · 10m tri · 10m priorités',
    },
    steps: {
      ar: [
        'سجّل أي مصاريف غير مضافة وتحقق من سقوف الفئات.',
        'أغلق المهام المنجزة ونظّف مربع المهام العاجلة.',
        'اختر أهم 3 نتائج يجب تحقيقها الأسبوع القادم.',
      ],
      en: [
        'Log missed expenses and check your category caps.',
        'Close completed tasks and clear stale urgent items.',
        'Pick the top 3 outcomes for next week.',
      ],
      fr: [
        'Ajoutez les dépenses oubliées et vérifiez vos plafonds.',
        'Clôturez les tâches terminées.',
        'Fixez les 3 objectifs clés de la semaine suivante.',
      ],
    },
    actionLabel: {
      ar: 'إضافة مهمة المراجعة الأسبوعية لجدولي',
      en: 'Add weekly review task',
      fr: 'Ajouter la revue hebdomadaire',
    },
    actionType: 'create_weekly_review_task',
  },
];

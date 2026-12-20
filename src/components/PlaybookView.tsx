import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Layers } from 'lucide-react';
import {
  PLAYBOOK_FRAMEWORKS,
  type PlaybookActionType,
  type PlaybookDomain,
} from '../data/playbook';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

interface PlaybookViewProps {
  lang: Lang;
  onApplyAction: (action: PlaybookActionType) => Promise<string>;
}

const BALANCE_IMAGE = '/src/assets/images/playbook_balance_visual_1797680743788.jpg';

export function PlaybookView({ lang, onApplyAction }: PlaybookViewProps) {
  const [domain, setDomain] = useState<'all' | PlaybookDomain>('all');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const p = UI_COPY.playbook;
  const ArrowIcon = LANG_META[lang].dir === 'rtl' ? ArrowLeft : ArrowRight;

  const visible = PLAYBOOK_FRAMEWORKS.filter((item) =>
    domain === 'all' ? true : item.domain === domain
  );

  const handleAction = async (id: string, action: PlaybookActionType) => {
    setBusyAction(id);
    setFeedback(null);
    try {
      const msg = await onApplyAction(action);
      setFeedback(msg);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-8">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-7 p-7 sm:p-9 flex flex-col justify-center">
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400 mb-2">
            {p.kicker[lang]}
          </p>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-50 leading-snug mb-3">
            {p.title[lang]}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl mb-6">
            {p.subtitle[lang]}
          </p>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit text-xs">
            {(
              [
                ['all', UI_COPY.common.all[lang]],
                ['finance', p.filterFinance[lang]],
                ['work', p.filterWork[lang]],
                ['synergy', p.filterSynergy[lang]],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDomain(key)}
                className={`px-3.5 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                  domain === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-slate-100 dark:bg-slate-800">
          {!imageError ? (
            <img
              src={BALANCE_IMAGE}
              alt={p.title[lang]}
              referrerPolicy="no-referrer"
              onError={() => setImageError(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <Layers className="w-12 h-12 text-teal-700/40" />
            </div>
          )}
        </div>
      </section>

      {feedback && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 px-5 py-3.5 flex items-center gap-2.5 text-sm text-emerald-800 dark:text-emerald-300">
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {visible.map((item) => (
          <article
            key={item.id}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400 mb-2 font-mono-nums">
              {item.order} ·{' '}
              {item.domain === 'finance'
                ? p.filterFinance[lang]
                : item.domain === 'work'
                  ? p.filterWork[lang]
                  : p.filterSynergy[lang]}
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100 mb-2">
              {item.title[lang]}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-3">
              {item.summary[lang]}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed mb-4">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {p.whyWorks[lang]}{' '}
              </span>
              {item.whyItWorks[lang]}
            </p>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 px-4 py-2.5 text-xs font-medium text-teal-800 dark:text-teal-300 mb-4">
              {item.formula[lang]}
            </div>

            <ol className="space-y-2 text-xs text-slate-700 dark:text-slate-300 leading-relaxed mb-6 flex-1">
              {item.steps[lang].map((step, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="font-mono-nums text-slate-400 shrink-0">{i + 1}.</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {item.actionType && item.actionLabel && (
              <button
                type="button"
                disabled={busyAction === item.id}
                onClick={() => handleAction(item.id, item.actionType!)}
                className="mt-auto inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 text-xs font-semibold rounded-lg border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {busyAction === item.id ? p.applying[lang] : item.actionLabel[lang]}
                <ArrowIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </article>
        ))}
      </div>
    </div>
  );
}

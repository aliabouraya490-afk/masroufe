import { LANG_META, type Lang } from '../i18n/translations';

interface LanguageSwitcherProps {
  lang: Lang;
  onChange: (next: Lang) => void;
}

const ORDER: Lang[] = ['ar', 'en', 'fr'];

export function LanguageSwitcher({ lang, onChange }: LanguageSwitcherProps) {
  return (
    <div
      role="group"
      aria-label="Language"
      className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700/80 shrink-0"
    >
      {ORDER.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => onChange(code)}
          className={`px-2 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            lang === code
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          {LANG_META[code].short}
        </button>
      ))}
    </div>
  );
}

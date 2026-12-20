import { useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Clock, Layers, ShieldCheck, TrendingUp } from 'lucide-react';
import { PLAYBOOK_FRAMEWORKS } from '../data/playbook';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';
import { LanguageSwitcher } from './LanguageSwitcher';

interface LandingAuthProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  onSignIn: () => Promise<void>;
  signingIn: boolean;
  authError: string | null;
}

const HERO_IMAGE = '/src/assets/images/hero_workspace_finance_1797680737821.jpg';
const APP_ICON_URL = '/src/assets/images/mizan_app_icon_1797682989609.jpg';
const AMBIENT_BG_URL = '/src/assets/images/app_ambient_bg_1797682989949.jpg';

export function LandingAuth({
  lang,
  onChangeLang,
  onSignIn,
  signingIn,
  authError,
}: LandingAuthProps) {
  const [imageError, setImageError] = useState(false);
  const dir = LANG_META[lang].dir;
  const ArrowIcon = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const c = UI_COPY.landing;

  return (
    <div dir={dir} className="relative min-h-screen text-slate-900 dark:text-slate-100">
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        <img
          src={AMBIENT_BG_URL}
          alt=""
          className="w-full h-full object-cover scale-105"
        />
        <div className="absolute inset-0 bg-slate-50/76 dark:bg-slate-950/60 backdrop-blur-[2px]" />
      </div>

      {/* Top Bar Contract: Brand wordmark — Nav links — Primary action + Language Switcher */}
      <header className="sticky top-0 z-30 bg-white/80 dark:bg-slate-950/70 backdrop-blur-xl border-b border-slate-200/75 dark:border-slate-800/75">
        <div className="max-w-7xl mx-auto px-6 h-[74px] flex items-center justify-between gap-6">
          <a
            href="#top"
            className="flex items-center gap-3 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            <img
              src={APP_ICON_URL}
              alt={UI_COPY.brand[lang]}
              className="w-10 h-10 rounded-xl object-cover shadow-md ring-1 ring-amber-300/35 shrink-0"
            />
            <span className="bg-gradient-to-r from-teal-700 to-indigo-700 dark:from-teal-300 dark:to-amber-200 bg-clip-text text-transparent">
              {UI_COPY.brand[lang]}
            </span>
          </a>
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a href="#system" className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              {c.navSystem[lang]}
            </a>
            <a href="#ideas" className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              {c.navIdeas[lang]}
            </a>
            <a href="#security" className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0">
              {c.navSecurity[lang]}
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <LanguageSwitcher lang={lang} onChange={onChangeLang} />
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? c.signingIn[lang] : c.signInHeader[lang]}
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        <section className="max-w-7xl mx-auto px-6 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-medium text-teal-700 dark:text-teal-400 mb-4">
                {c.kicker[lang]}
              </p>
              <h1
                className="font-display font-bold text-slate-900 dark:text-slate-50 leading-[1.2] mb-6"
                style={{ fontSize: 'clamp(2.15rem, 3.8vw, 3.35rem)', textWrap: 'balance' }}
              >
                {c.heroTitle[lang]}
              </h1>
              <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl mb-8">
                {c.heroSubtitle[lang]}
              </p>

              {authError && (
                <div className="mb-5 p-3.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={signingIn}
                  className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {signingIn ? c.signingIn[lang] : c.heroCta[lang]}
                  <ArrowIcon className="w-4 h-4" />
                </button>
                <a
                  href="#ideas"
                  className="inline-flex items-center justify-center px-5 py-3 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
                >
                  {c.heroSecondary[lang]}
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-[420px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
              {!imageError ? (
                <img
                  src={HERO_IMAGE}
                  alt={c.heroTitle[lang]}
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover lg:h-full"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-200 via-teal-100/60 to-slate-100 dark:from-slate-900 dark:via-teal-950 dark:to-slate-900 flex items-center justify-center p-10">
                  <Layers className="w-16 h-16 text-teal-700/40 dark:text-teal-400/40" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-950/20 to-transparent" />
              <div className="absolute bottom-6 inset-x-6 text-white">
                <p className="text-xs text-slate-200 mb-1">{c.imageKicker[lang]}</p>
                <p className="font-display text-lg font-semibold leading-snug">
                  {c.imageCaption[lang]}
                </p>
              </div>
            </div>
          </div>

          <div
            id="system"
            className="mt-14 pt-10 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8"
          >
            <div>
              <TrendingUp className="w-5 h-5 text-teal-700 dark:text-teal-400 mb-3" />
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 mb-1.5">
                {c.f1Title[lang]}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {c.f1Desc[lang]}
              </p>
            </div>
            <div>
              <CheckCircle2 className="w-5 h-5 text-teal-700 dark:text-teal-400 mb-3" />
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 mb-1.5">
                {c.f2Title[lang]}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {c.f2Desc[lang]}
              </p>
            </div>
            <div>
              <Clock className="w-5 h-5 text-teal-700 dark:text-teal-400 mb-3" />
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 mb-1.5">
                {c.f3Title[lang]}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {c.f3Desc[lang]}
              </p>
            </div>
            <div>
              <ShieldCheck className="w-5 h-5 text-teal-700 dark:text-teal-400 mb-3" />
              <h2 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 mb-1.5">
                {c.f4Title[lang]}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {c.f4Desc[lang]}
              </p>
            </div>
          </div>
        </section>

        <section id="ideas" className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
          <div className="max-w-7xl mx-auto px-6 py-16">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium text-teal-700 dark:text-teal-400 mb-2">
                  {c.ideasKicker[lang]}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
                  {c.ideasTitle[lang]}
                </h2>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
                {c.ideasDesc[lang]}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10">
              {PLAYBOOK_FRAMEWORKS.map((item) => (
                <article
                  key={item.id}
                  className="border-t border-slate-200 dark:border-slate-800 pt-5 flex flex-col"
                >
                  <div className="text-xs text-slate-500 dark:text-slate-400 mb-2 font-mono-nums">
                    {item.order} ·{' '}
                    {item.domain === 'finance'
                      ? UI_COPY.playbook.filterFinance[lang]
                      : item.domain === 'work'
                        ? UI_COPY.playbook.filterWork[lang]
                        : UI_COPY.playbook.filterSynergy[lang]}
                  </div>
                  <h3 className="font-display font-semibold text-base text-slate-900 dark:text-slate-100 mb-2 leading-snug">
                    {item.title[lang]}
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-3 flex-1">
                    {item.summary[lang]}
                  </p>
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400 leading-relaxed">
                    {item.formula[lang]}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer
        id="security"
        className="border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950"
      >
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <span>{c.footerLeft[lang]}</span>
          <span>{c.footerRight[lang]}</span>
        </div>
      </footer>
    </div>
  );
}

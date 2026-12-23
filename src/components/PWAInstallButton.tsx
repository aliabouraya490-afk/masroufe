import { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

interface PWAInstallButtonProps {
  lang: Lang;
  variant?: 'sidebar' | 'header';
}

export function PWAInstallButton({ lang, variant = 'sidebar' }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const p = UI_COPY.pwa;
  const cm = UI_COPY.common;

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={
          variant === 'sidebar'
            ? 'w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 text-white shadow-sm transition-all cursor-pointer'
            : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap'
        }
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{p.installBtn[lang]}</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={
          variant === 'sidebar'
            ? 'w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-indigo-800 dark:text-indigo-200 hover:border-indigo-400 transition-colors cursor-pointer'
            : 'inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 cursor-pointer whitespace-nowrap'
        }
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>{isIOS ? p.iosBtn[lang] : p.guideBtn[lang]}</span>
      </button>

      {showGuide && (
        <div
          dir={LANG_META[lang].dir}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowGuide(false);
          }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-50">
                {p.iosTitle[lang]}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label={cm.close[lang]}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>{p.iosStep1[lang]}</p>
                <p>{p.iosStep2[lang]}</p>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                  <p className="font-bold text-slate-900 dark:text-slate-100">Android (Chrome)</p>
                  <p>{p.androidStep1[lang]}</p>
                  <p>{p.androidStep2[lang]}</p>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200/70 dark:border-slate-800 p-3 space-y-1.5 text-xs">
                  <p className="font-bold text-slate-900 dark:text-slate-100">iPhone (Safari)</p>
                  <p>{p.iosStep1[lang]}</p>
                  <p>{p.iosStep2[lang]}</p>
                </div>
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-3">
              {p.openInBrowserNote[lang]}
            </p>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 text-sm font-semibold rounded-xl bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              {cm.close[lang]}
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator({ lang }: { lang: Lang }) {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-6 start-6 z-50 print:hidden flex items-center gap-2 rounded-xl bg-amber-600 text-white px-4 py-2.5 text-xs font-semibold shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{UI_COPY.pwa.offlineBanner[lang]}</span>
    </div>
  );
}

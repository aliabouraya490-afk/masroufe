import { useCallback, useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock, LogOut, ShieldCheck } from 'lucide-react';
import {
  authenticateBiometric,
  COOLDOWN_MS,
  isBiometricSupported,
  MAX_FAILED_ATTEMPTS,
  verifyPin,
  type PrivacyLockConfig,
} from '../lib/privacyLock';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

const APP_ICON_URL = '/src/assets/images/mizan_app_icon_1797682989609.jpg';
const AMBIENT_BG_URL = '/src/assets/images/app_ambient_bg_1797682989949.jpg';

interface PrivacyLockScreenProps {
  lang: Lang;
  displayName: string;
  config: PrivacyLockConfig;
  onUpdateConfig: (next: PrivacyLockConfig) => void;
  onUnlock: () => void;
  onForgotReset: () => Promise<void>;
}

export function PrivacyLockScreen({
  lang,
  displayName,
  config,
  onUpdateConfig,
  onUnlock,
  onForgotReset,
}: PrivacyLockScreenProps) {
  const p = UI_COPY.privacy;
  const dir = LANG_META[lang].dir;

  const [digits, setDigits] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);
  const [bioLoading, setBioLoading] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [shake, setShake] = useState(false);

  const remainingCooldownSec = Math.max(0, Math.ceil((config.lockUntil - now) / 1000));
  const isCoolingDown = remainingCooldownSec > 0;

  useEffect(() => {
    let active = true;
    void isBiometricSupported().then((ok) => {
      if (active) setBioAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isCoolingDown) return;
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, 500);
    return () => window.clearInterval(id);
  }, [isCoolingDown]);

  const triggerShake = () => {
    setShake(true);
    window.setTimeout(() => setShake(false), 450);
  };

  const handleSubmitPin = useCallback(
    async (candidate: string) => {
      if (verifying || isCoolingDown) return;
      if (candidate.length !== config.pinLength) return;
      setVerifying(true);
      setError(null);
      try {
        const ok = await verifyPin(candidate, config);
        if (ok) {
          onUpdateConfig({ ...config, failedAttempts: 0, lockUntil: 0 });
          setDigits('');
          onUnlock();
          return;
        }
        const nextFailed = config.failedAttempts + 1;
        const lockUntil = nextFailed >= MAX_FAILED_ATTEMPTS ? Date.now() + COOLDOWN_MS : 0;
        onUpdateConfig({
          ...config,
          failedAttempts: nextFailed >= MAX_FAILED_ATTEMPTS ? 0 : nextFailed,
          lockUntil,
        });
        setNow(Date.now());
        setDigits('');
        triggerShake();
        setError(p.wrongPin[lang]);
      } finally {
        setVerifying(false);
      }
    },
    [config, isCoolingDown, lang, onUnlock, onUpdateConfig, p.wrongPin, verifying]
  );

  const handleDigit = useCallback(
    (d: string) => {
      if (verifying || isCoolingDown) return;
      setError(null);
      setDigits((prev) => {
        if (prev.length >= config.pinLength) return prev;
        const next = prev + d;
        if (next.length === config.pinLength) {
          void handleSubmitPin(next);
        }
        return next;
      });
    },
    [config.pinLength, handleSubmitPin, isCoolingDown, verifying]
  );

  const handleBackspace = useCallback(() => {
    if (verifying || isCoolingDown) return;
    setError(null);
    setDigits((prev) => prev.slice(0, -1));
  }, [isCoolingDown, verifying]);

  const handleClear = useCallback(() => {
    if (verifying || isCoolingDown) return;
    setError(null);
    setDigits('');
  }, [isCoolingDown, verifying]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleBackspace, handleClear, handleDigit]);

  const handleBiometricUnlock = async () => {
    if (!config.biometricEnabled || !config.credentialId || bioLoading) return;
    setBioLoading(true);
    setError(null);
    try {
      const ok = await authenticateBiometric(config.credentialId);
      if (ok) {
        onUpdateConfig({ ...config, failedAttempts: 0, lockUntil: 0 });
        onUnlock();
      } else {
        setError(p.biometricFailed[lang]);
      }
    } catch {
      setError(p.biometricFailed[lang]);
    } finally {
      setBioLoading(false);
    }
  };

  const canUseBiometric = Boolean(config.biometricEnabled && config.credentialId && bioAvailable);
  const keypadRows = [
    ['1', '2', '3'],
    ['4', '5', '6'],
    ['7', '8', '9'],
  ];

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950 text-slate-100 overflow-y-auto"
    >
      <img
        src={AMBIENT_BG_URL}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover opacity-50 scale-105 pointer-events-none"
      />
      <div className="fixed inset-0 bg-slate-950/72 backdrop-blur-xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-sm rounded-3xl border border-white/15 bg-slate-900/75 backdrop-blur-2xl shadow-2xl p-6 sm:p-8 flex flex-col items-center gap-5">
        <div className="relative">
          <img
            src={APP_ICON_URL}
            alt={UI_COPY.brand[lang]}
            className="w-16 h-16 rounded-2xl object-cover shadow-xl ring-2 ring-teal-400/40"
          />
          <span className="absolute -bottom-1.5 -end-1.5 w-7 h-7 rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-white flex items-center justify-center shadow-md ring-2 ring-slate-900">
            <Lock className="w-3.5 h-3.5" />
          </span>
        </div>

        <div className="text-center space-y-1">
          <h1 className="font-display text-xl font-bold text-white">{p.lockTitle[lang]}</h1>
          <p className="text-xs font-medium text-teal-300/90">{displayName}</p>
          <p className="text-xs text-slate-400 pt-1">
            {isCoolingDown
              ? `${p.cooldownMsg[lang]} ${remainingCooldownSec} ${p.seconds[lang]}`
              : verifying
                ? p.unlocking[lang]
                : p.enterPinPrompt[lang]}
          </p>
        </div>

        <div
          className={`flex items-center justify-center gap-3.5 py-2 transition-transform ${
            shake ? 'translate-x-2' : ''
          }`}
          dir="ltr"
          aria-live="polite"
        >
          {Array.from({ length: config.pinLength }).map((_, idx) => {
            const filled = idx < digits.length;
            return (
              <span
                key={idx}
                className={`w-4 h-4 rounded-full border-2 transition-all duration-150 ${
                  filled
                    ? 'bg-gradient-to-br from-teal-400 to-emerald-400 border-teal-300 scale-110 shadow-md shadow-teal-500/40'
                    : 'bg-transparent border-slate-500/70'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-300 text-center bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2 w-full">
            {error}
          </p>
        )}

        <div className="w-full space-y-2.5" dir="ltr">
          {keypadRows.map((row) => (
            <div key={row.join('')} className="grid grid-cols-3 gap-2.5">
              {row.map((num) => (
                <button
                  key={num}
                  type="button"
                  disabled={verifying || isCoolingDown}
                  onClick={() => handleDigit(num)}
                  className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-40 border border-white/10 text-xl font-mono-nums font-bold text-white transition-all cursor-pointer select-none"
                >
                  {num}
                </button>
              ))}
            </div>
          ))}
          <div className="grid grid-cols-3 gap-2.5">
            <button
              type="button"
              disabled={verifying || isCoolingDown || digits.length === 0}
              onClick={handleClear}
              className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-35 border border-white/10 text-xs font-semibold text-slate-300 transition-all cursor-pointer"
            >
              {p.clear[lang]}
            </button>
            <button
              type="button"
              disabled={verifying || isCoolingDown}
              onClick={() => handleDigit('0')}
              className="h-14 rounded-2xl bg-white/10 hover:bg-white/20 active:scale-95 disabled:opacity-40 border border-white/10 text-xl font-mono-nums font-bold text-white transition-all cursor-pointer select-none"
            >
              0
            </button>
            <button
              type="button"
              disabled={verifying || isCoolingDown || digits.length === 0}
              onClick={handleBackspace}
              aria-label="Backspace"
              className="h-14 rounded-2xl bg-white/5 hover:bg-white/15 active:scale-95 disabled:opacity-35 border border-white/10 flex items-center justify-center text-slate-200 transition-all cursor-pointer"
            >
              <Delete className="w-5 h-5" />
            </button>
          </div>
        </div>

        {canUseBiometric && (
          <button
            type="button"
            onClick={() => void handleBiometricUnlock()}
            disabled={bioLoading || verifying}
            className="w-full h-12 rounded-2xl bg-gradient-to-r from-teal-500 to-emerald-500 hover:from-teal-600 hover:to-emerald-600 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-teal-500/25 transition-all cursor-pointer"
          >
            <Fingerprint className="w-5 h-5" />
            {bioLoading ? p.unlocking[lang] : p.useBiometric[lang]}
          </button>
        )}

        <div className="w-full pt-3 border-t border-white/10 flex flex-col items-center gap-2">
          <p className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
            {p.deviceOnlyNote[lang]}
          </p>
          <button
            type="button"
            onClick={() => void onForgotReset()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300 hover:text-rose-300 transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            {p.forgotReset[lang]}
          </button>
        </div>
      </div>
    </div>
  );
}

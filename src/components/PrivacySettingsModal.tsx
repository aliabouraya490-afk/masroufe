import { useEffect, useState, type FormEvent } from 'react';
import {
  Clock,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  ShieldOff,
} from 'lucide-react';
import { ModalShell } from './Modals';
import {
  hashPin,
  isBiometricSupported,
  registerBiometric,
  verifyPin,
  type PrivacyLockConfig,
} from '../lib/privacyLock';
import { UI_COPY, type Lang } from '../i18n/translations';

interface PrivacySettingsModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  uid: string;
  displayName: string;
  config: PrivacyLockConfig;
  onUpdateConfig: (next: PrivacyLockConfig) => void;
  onLockNow: () => void;
  onNotify: (msg: string) => void;
}

type Mode = 'overview' | 'setup' | 'change' | 'disable';

export function PrivacySettingsModal({
  lang,
  open,
  onClose,
  uid,
  displayName,
  config,
  onUpdateConfig,
  onLockNow,
  onNotify,
}: PrivacySettingsModalProps) {
  const p = UI_COPY.privacy;
  const cm = UI_COPY.common;

  const [mode, setMode] = useState<Mode>('overview');
  const [pinLength, setPinLength] = useState<4 | 6>(config.pinLength);
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('overview');
    setPinLength(config.pinLength);
    setCurrentPin('');
    setNewPin('');
    setConfirmPin('');
    setError(null);
    let active = true;
    void isBiometricSupported().then((ok) => {
      if (active) setBioAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, [open, config.pinLength]);

  const sanitizeDigits = (val: string, maxLen: number) => val.replace(/\D/g, '').slice(0, maxLen);

  const handleEnableSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPin.length !== pinLength) {
      setError(p.pinDigitsOnly[lang]);
      return;
    }
    if (newPin !== confirmPin) {
      setError(p.pinMismatch[lang]);
      return;
    }
    setBusy(true);
    try {
      const { hashHex, saltHex } = await hashPin(newPin);
      onUpdateConfig({
        ...config,
        enabled: true,
        pinHash: hashHex,
        pinSalt: saltHex,
        pinLength,
        failedAttempts: 0,
        lockUntil: 0,
      });
      onNotify(p.enabledToast[lang]);
      setMode('overview');
      setNewPin('');
      setConfirmPin('');
    } finally {
      setBusy(false);
    }
  };

  const handleChangeSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (currentPin.length !== config.pinLength) {
      setError(p.wrongPin[lang]);
      return;
    }
    if (newPin.length !== pinLength) {
      setError(p.pinDigitsOnly[lang]);
      return;
    }
    if (newPin !== confirmPin) {
      setError(p.pinMismatch[lang]);
      return;
    }
    setBusy(true);
    try {
      const ok = await verifyPin(currentPin, config);
      if (!ok) {
        setError(p.wrongPin[lang]);
        return;
      }
      const { hashHex, saltHex } = await hashPin(newPin);
      onUpdateConfig({
        ...config,
        enabled: true,
        pinHash: hashHex,
        pinSalt: saltHex,
        pinLength,
        failedAttempts: 0,
        lockUntil: 0,
      });
      onNotify(p.updatedToast[lang]);
      setMode('overview');
      setCurrentPin('');
      setNewPin('');
      setConfirmPin('');
    } finally {
      setBusy(false);
    }
  };

  const handleDisableSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const ok = await verifyPin(currentPin, config);
      if (!ok) {
        setError(p.wrongPin[lang]);
        return;
      }
      onUpdateConfig({
        ...config,
        enabled: false,
        pinHash: '',
        pinSalt: '',
        biometricEnabled: false,
        credentialId: undefined,
        failedAttempts: 0,
        lockUntil: 0,
      });
      onNotify(p.disabledToast[lang]);
      setMode('overview');
      setCurrentPin('');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBiometric = async () => {
    setError(null);
    if (config.biometricEnabled) {
      onUpdateConfig({
        ...config,
        biometricEnabled: false,
        credentialId: undefined,
      });
      onNotify(p.biometricDisabledToast[lang]);
      return;
    }
    setBusy(true);
    try {
      const credentialId = await registerBiometric(uid, displayName);
      onUpdateConfig({
        ...config,
        biometricEnabled: true,
        credentialId,
      });
      onNotify(p.biometricEnabledToast[lang]);
    } catch {
      setError(p.biometricFailed[lang]);
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    'w-full px-3.5 py-2.5 text-center text-lg font-mono-nums tracking-[0.45em] rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-teal-600';

  return (
    <ModalShell
      open={open}
      onClose={onClose}
      title={p.modalTitle[lang]}
      closeLabel={cm.close[lang]}
    >
      <div className="space-y-5">
        <div
          className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${
            config.enabled
              ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/35'
              : 'border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                config.enabled
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
              }`}
            >
              {config.enabled ? <ShieldCheck className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {config.enabled ? p.statusOn[lang] : p.statusOff[lang]}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {p.deviceOnlyNote[lang]}
              </p>
            </div>
          </div>
          {config.enabled && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onLockNow();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 cursor-pointer shrink-0"
            >
              <Lock className="w-3.5 h-3.5" />
              {p.lockNow[lang]}
            </button>
          )}
        </div>

        {error && (
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        {mode === 'overview' && !config.enabled && (
          <div className="space-y-4">
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              {p.desc[lang]}
            </p>
            <button
              type="button"
              onClick={() => {
                setMode('setup');
                setError(null);
              }}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 hover:from-teal-700 hover:to-emerald-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-md shadow-teal-700/20 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              {p.setupTitle[lang]}
            </button>
          </div>
        )}

        {mode === 'overview' && config.enabled && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <Fingerprint className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {p.biometricTitle[lang]}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {p.biometricSub[lang]}
                    </p>
                  </div>
                </div>
                {bioAvailable && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleToggleBiometric()}
                    className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                      config.biometricEnabled ? 'bg-teal-600' : 'bg-slate-300 dark:bg-slate-700'
                    }`}
                    aria-pressed={config.biometricEnabled}
                    aria-label={p.biometricTitle[lang]}
                  >
                    <span
                      className={`absolute top-1 w-5 h-5 rounded-full bg-white shadow transition-transform ${
                        config.biometricEnabled ? 'start-6' : 'start-1'
                      }`}
                    />
                  </button>
                )}
              </div>
              {!bioAvailable && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg px-3 py-2">
                  {p.biometricUnavailable[lang]}
                </p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  {p.lockOnHideLabel[lang]}
                </span>
                <input
                  type="checkbox"
                  checked={config.lockOnHide}
                  onChange={(e) =>
                    onUpdateConfig({ ...config, lockOnHide: e.target.checked })
                  }
                  className="w-4 h-4 accent-teal-600 rounded"
                />
              </label>

              <div className="space-y-1.5">
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Clock className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  {p.autoLockLabel[lang]}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {([1, 5, 15, 0] as const).map((min) => {
                    const label =
                      min === 0
                        ? p.autoLock0[lang]
                        : min === 1
                          ? p.autoLock1[lang]
                          : min === 5
                            ? p.autoLock5[lang]
                            : p.autoLock15[lang];
                    const active = config.autoLockMinutes === min;
                    return (
                      <button
                        key={min}
                        type="button"
                        onClick={() => onUpdateConfig({ ...config, autoLockMinutes: min })}
                        className={`px-2 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMode('change');
                  setError(null);
                  setCurrentPin('');
                  setNewPin('');
                  setConfirmPin('');
                }}
                className="py-2.5 px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-teal-500 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {p.changePinTitle[lang]}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('disable');
                  setError(null);
                  setCurrentPin('');
                }}
                className="py-2.5 px-4 rounded-xl border border-rose-200 dark:border-rose-800/70 bg-rose-50/70 dark:bg-rose-950/30 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/60 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                {p.disablePinTitle[lang]}
              </button>
            </div>
          </div>
        )}

        {(mode === 'setup' || mode === 'change') && (
          <form
            onSubmit={mode === 'setup' ? handleEnableSubmit : handleChangeSubmit}
            className="space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {p.pinLengthLabel[lang]}
              </span>
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1 text-xs">
                {([4, 6] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => {
                      setPinLength(len);
                      setNewPin('');
                      setConfirmPin('');
                    }}
                    className={`px-3 py-1 rounded-md font-semibold cursor-pointer ${
                      pinLength === len
                        ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {len === 4 ? p.digits4[lang] : p.digits6[lang]}
                  </button>
                ))}
              </div>
            </div>

            {mode === 'change' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {p.currentPinLabel[lang]}
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  value={currentPin}
                  onChange={(e) => setCurrentPin(sanitizeDigits(e.target.value, config.pinLength))}
                  placeholder={'•'.repeat(config.pinLength)}
                  className={inputCls}
                  dir="ltr"
                  required
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {p.newPinLabel[lang]}
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={newPin}
                onChange={(e) => setNewPin(sanitizeDigits(e.target.value, pinLength))}
                placeholder={'•'.repeat(pinLength)}
                className={inputCls}
                dir="ltr"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {p.confirmPinLabel[lang]}
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={confirmPin}
                onChange={(e) => setConfirmPin(sanitizeDigits(e.target.value, pinLength))}
                placeholder={'•'.repeat(pinLength)}
                className={inputCls}
                dir="ltr"
                required
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode('overview');
                  setError(null);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white cursor-pointer"
              >
                {busy
                  ? p.unlocking[lang]
                  : mode === 'setup'
                    ? p.enableBtn[lang]
                    : p.updatePinBtn[lang]}
              </button>
            </div>
          </form>
        )}

        {mode === 'disable' && (
          <form onSubmit={handleDisableSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {p.currentPinLabel[lang]}
              </label>
              <input
                type="password"
                inputMode="numeric"
                autoComplete="off"
                value={currentPin}
                onChange={(e) => setCurrentPin(sanitizeDigits(e.target.value, config.pinLength))}
                placeholder={'•'.repeat(config.pinLength)}
                className={inputCls}
                dir="ltr"
                required
              />
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode('overview');
                  setError(null);
                }}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                {cm.cancel[lang]}
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white cursor-pointer"
              >
                {busy ? p.unlocking[lang] : p.disableBtn[lang]}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}

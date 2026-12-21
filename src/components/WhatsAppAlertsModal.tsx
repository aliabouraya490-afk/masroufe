import { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Check,
  CheckCheck,
  Copy,
  MessageCircle,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { UI_COPY, LANG_META, type Lang } from '../i18n/translations';
import {
  buildFullPhone,
  buildWaMeUrl,
  COUNTRY_CODES,
  isValidWhatsAppPhone,
  type WhatsAppAlertEvents,
  type WhatsAppAlertItem,
  type WhatsAppAlertsConfig,
  type WhatsAppServerStatus,
} from '../lib/whatsappAlerts';

interface WhatsAppAlertsModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  config: WhatsAppAlertsConfig;
  alerts: WhatsAppAlertItem[];
  serverStatus: WhatsAppServerStatus;
  liveSummaryMessage: string;
  onSaveConfig: (next: WhatsAppAlertsConfig) => void;
  onMarkAllRead: () => void;
  onClearLog: () => void;
  onSendAutoNow: (phone: string, message: string) => Promise<boolean>;
  onNotify: (msg: string) => void;
}

const EVENT_KEYS: Array<{
  key: keyof WhatsAppAlertEvents;
  labelKey:
    | 'evExpense'
    | 'evIncome'
    | 'evDelete'
    | 'evTransfer'
    | 'evWallet'
    | 'evDebt'
    | 'evGoal'
    | 'evBudget'
    | 'evTask';
}> = [
  { key: 'expense', labelKey: 'evExpense' },
  { key: 'income', labelKey: 'evIncome' },
  { key: 'delete', labelKey: 'evDelete' },
  { key: 'transfer', labelKey: 'evTransfer' },
  { key: 'wallet', labelKey: 'evWallet' },
  { key: 'debt', labelKey: 'evDebt' },
  { key: 'goal', labelKey: 'evGoal' },
  { key: 'budget', labelKey: 'evBudget' },
  { key: 'task', labelKey: 'evTask' },
];

export function WhatsAppAlertsModal({
  lang,
  open,
  onClose,
  config,
  alerts,
  serverStatus,
  liveSummaryMessage,
  onSaveConfig,
  onMarkAllRead,
  onClearLog,
  onSendAutoNow,
  onNotify,
}: WhatsAppAlertsModalProps) {
  const wa = UI_COPY.whatsapp;
  const cm = UI_COPY.common;
  const dir = LANG_META[lang].dir;

  const [tab, setTab] = useState<'settings' | 'log'>('settings');
  const [enabled, setEnabled] = useState(config.enabled);
  const [countryCode, setCountryCode] = useState(config.countryCode);
  const [phoneLocal, setPhoneLocal] = useState(config.phoneLocal);
  const [promptAfterAction, setPromptAfterAction] = useState(config.promptAfterAction);
  const [events, setEvents] = useState<WhatsAppAlertEvents>({ ...config.events });
  const [error, setError] = useState<string | null>(null);
  const [sendingTest, setSendingTest] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setEnabled(config.enabled);
      setCountryCode(config.countryCode);
      setPhoneLocal(config.phoneLocal);
      setPromptAfterAction(config.promptAfterAction);
      setEvents({ ...config.events });
      setError(null);
    }
  }, [open, config]);

  const computedFullPhone = useMemo(
    () => buildFullPhone(countryCode, phoneLocal),
    [countryCode, phoneLocal]
  );
  const phoneValid = isValidWhatsAppPhone(computedFullPhone);

  const testMessage =
    lang === 'en'
      ? `Mizan Test Alert: Your WhatsApp alerts number (+${computedFullPhone}) is connected successfully.`
      : lang === 'fr'
        ? `Test Mizan : votre numéro WhatsApp (+${computedFullPhone}) est bien configuré.`
        : `رسالة تجربة من تطبيق ميزان: تم ربط رقم واتساب (+${computedFullPhone}) لاستلام التنبيهات بنجاح.`;

  const testWaUrl = buildWaMeUrl(computedFullPhone, testMessage);
  const summaryWaUrl = buildWaMeUrl(computedFullPhone, liveSummaryMessage);
  const unreadCount = alerts.filter((a) => !a.read).length;

  if (!open) return null;

  const handleSave = () => {
    if (enabled && !phoneValid) {
      setError(wa.invalidPhone[lang]);
      return;
    }
    setError(null);
    onSaveConfig({
      enabled,
      countryCode,
      phoneLocal: phoneLocal.trim(),
      fullPhone: phoneValid ? computedFullPhone : '',
      promptAfterAction,
      events,
    });
    onNotify(wa.savedToast[lang]);
  };

  const handleAutoSendTest = async (msg: string) => {
    if (!phoneValid) {
      setError(wa.invalidPhone[lang]);
      return;
    }
    setSendingTest(true);
    try {
      const ok = await onSendAutoNow(computedFullPhone, msg);
      if (ok) onNotify(wa.testSentToast[lang]);
    } finally {
      setSendingTest(false);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      onNotify(wa.copiedToast[lang]);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-950/40 dark:to-teal-950/30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
                {wa.title[lang]}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                {wa.subtitle[lang]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={cm.close[lang]}
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`px-3.5 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === 'settings'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {wa.settingsTab[lang]}
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('log');
                if (unreadCount > 0) onMarkAllRead();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
                tab === 'log'
                  ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              {wa.logTab[lang]}
              {alerts.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono-nums bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                  {alerts.length}
                </span>
              )}
            </button>
          </div>
          <span
            className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
              serverStatus.configured
                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            {serverStatus.configured ? wa.autoActiveBadge[lang] : wa.directModeBadge[lang]}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {tab === 'settings' ? (
            <>
              {!serverStatus.configured && (
                <div className="rounded-xl border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
                  {wa.directModeNote[lang]}
                </div>
              )}

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 cursor-pointer">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {wa.enableLabel[lang]}
                </span>
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="w-5 h-5 accent-emerald-600 cursor-pointer"
                />
              </label>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {wa.phoneLabel[lang]}
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <select
                    value={countryCode}
                    onChange={(e) => setCountryCode(e.target.value)}
                    className="sm:w-36 px-3 py-2.5 text-sm font-mono-nums rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                    dir="ltr"
                  >
                    {COUNTRY_CODES.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    value={phoneLocal}
                    onChange={(e) => {
                      setPhoneLocal(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder={wa.phonePlaceholder[lang]}
                    dir="ltr"
                    className="flex-1 px-3.5 py-2.5 text-sm font-mono-nums rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:border-emerald-600"
                  />
                </div>
                {phoneValid && (
                  <p className="text-[11px] font-mono-nums text-emerald-700 dark:text-emerald-400" dir="ltr">
                    wa.me/{computedFullPhone}
                  </p>
                )}
                {error && (
                  <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
                )}
              </div>

              <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 px-4 py-3 cursor-pointer">
                <span className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                  {wa.promptToggle[lang]}
                </span>
                <input
                  type="checkbox"
                  checked={promptAfterAction}
                  onChange={(e) => setPromptAfterAction(e.target.checked)}
                  className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                />
              </label>

              <div className="space-y-2.5">
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  {wa.eventsHeading[lang]}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {EVENT_KEYS.map(({ key, labelKey }) => (
                    <label
                      key={key}
                      className="flex items-center gap-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/50 px-3 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer hover:border-emerald-400/70"
                    >
                      <input
                        type="checkbox"
                        checked={events[key]}
                        onChange={(e) =>
                          setEvents((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="w-4 h-4 accent-emerald-600 cursor-pointer shrink-0"
                      />
                      <span>{wa[labelKey][lang]}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSave}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm font-semibold shadow-sm cursor-pointer"
                >
                  <Check className="w-4 h-4" />
                  {wa.saveBtn[lang]}
                </button>

                {serverStatus.configured ? (
                  <button
                    type="button"
                    disabled={!phoneValid || sendingTest}
                    onClick={() => void handleAutoSendTest(testMessage)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {wa.testBtn[lang]}
                  </button>
                ) : (
                  testWaUrl && (
                    <a
                      href={testWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 text-xs font-semibold"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {wa.testBtn[lang]}
                    </a>
                  )
                )}

                {serverStatus.configured ? (
                  <button
                    type="button"
                    disabled={!phoneValid || sendingTest}
                    onClick={() => void handleAutoSendTest(liveSummaryMessage)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {wa.summaryBtn[lang]}
                  </button>
                ) : (
                  summaryWaUrl && (
                    <a
                      href={summaryWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-teal-300 dark:border-teal-700 bg-white dark:bg-slate-950 text-teal-800 dark:text-teal-300 hover:bg-teal-50 text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {wa.summaryBtn[lang]}
                    </a>
                  )
                )}
              </div>
            </>
          ) : (
            <div className="space-y-4">
              {alerts.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      {wa.markRead[lang]}
                    </button>
                    <button
                      type="button"
                      onClick={onClearLog}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-xs font-medium text-rose-700 dark:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {wa.clearLog[lang]}
                    </button>
                  </div>
                  {summaryWaUrl && (
                    <a
                      href={summaryWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {wa.summaryBtn[lang]}
                    </a>
                  )}
                </div>
              )}

              {alerts.length === 0 ? (
                <p className="text-center text-xs text-slate-500 dark:text-slate-400 py-10">
                  {wa.emptyLog[lang]}
                </p>
              ) : (
                <div className="space-y-3">
                  {alerts.map((item) => {
                    const waUrl = buildWaMeUrl(config.fullPhone || computedFullPhone, item.message);
                    return (
                      <div
                        key={item.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-4 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              item.delivery === 'sent'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : item.delivery === 'failed'
                                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                                  : 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                            }`}
                          >
                            {item.delivery === 'sent'
                              ? wa.statusSent[lang]
                              : item.delivery === 'failed'
                                ? wa.statusFailed[lang]
                                : wa.statusReady[lang]}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-line leading-relaxed">
                          {item.message}
                        </p>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] font-mono-nums text-slate-400">
                            {new Date(item.createdAt).toLocaleString(
                              lang === 'en' ? 'en-US' : lang === 'fr' ? 'fr-FR' : 'ar-EG',
                              { dateStyle: 'short', timeStyle: 'short' }
                            )}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void handleCopy(item.id, item.message)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer"
                            >
                              {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                              {wa.copyBtn[lang]}
                            </button>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold"
                              >
                                <MessageCircle className="w-3 h-3" />
                                {wa.sendNow[lang]}
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

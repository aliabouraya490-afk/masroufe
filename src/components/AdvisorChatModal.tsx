import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Loader2, Send, Sparkles, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import { LANG_META, UI_COPY, type Lang } from '../i18n/translations';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

interface AdvisorChatModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  snapshot: Record<string, unknown>;
  initialQuestion?: string | null;
  onInitialQuestionConsumed?: () => void;
}

export function AdvisorChatModal({
  open,
  onClose,
  lang,
  snapshot,
  initialQuestion,
  onInitialQuestionConsumed,
}: AdvisorChatModalProps) {
  const ac = UI_COPY.aiChat;
  const dir = LANG_META[lang].dir;

  const [messages, setMessages] = useState<ChatMessage[]>([
    { role: 'assistant', text: ac.welcome[lang] },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const lastAutoSentRef = useRef<string | null>(null);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].role === 'assistant'
        ? [{ role: 'assistant', text: ac.welcome[lang] }]
        : prev
    );
  }, [lang, ac.welcome]);

  useEffect(() => {
    if (open) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages, loading]);

  useEffect(() => {
    if (!open) {
      lastAutoSentRef.current = null;
      return;
    }
    const q = initialQuestion?.trim();
    if (q && lastAutoSentRef.current !== q && !loading) {
      lastAutoSentRef.current = q;
      onInitialQuestionConsumed?.();
      void sendQuestion(q);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuestion]);

  if (!open) return null;

  const quickQuestions = [ac.q1[lang], ac.q2[lang], ac.q3[lang], ac.q4[lang]];

  const formatAdvisorError = (code?: string, status?: number) => {
    if (code === 'GEMINI_KEY_MISSING' || status === 503) {
      return lang === 'ar'
        ? 'مفتاح خدمة المستشار الذكي غير مفعّل على الخادم حالياً.'
        : lang === 'fr'
          ? 'La clé du conseiller IA n’est pas configurée sur le serveur.'
          : 'The AI advisor key is not configured on the server yet.';
    }
    if (code === 'UNAUTHORIZED' || status === 401) {
      return lang === 'ar'
        ? 'انتهت صلاحية جلسة الدخول — سجّل خروجك ثم ادخل مجدداً وجرّب مرة أخرى.'
        : lang === 'fr'
          ? 'Session expirée — reconnectez-vous et réessayez.'
          : 'Session expired — please sign in again and retry.';
    }
    if (status === 404) {
      return lang === 'ar'
        ? 'خدمة المستشار الذكي غير متاحة على هذه النسخة — انشر التحديث الأخير (Publish) ثم أعد المحاولة.'
        : lang === 'fr'
          ? 'Route du conseiller indisponible — publiez la dernière version et réessayez.'
          : 'Advisor endpoint unavailable on this deployment — publish the latest build and retry.';
    }
    return ac.errorMsg[lang];
  };

  const sendQuestion = async (rawQuestion: string) => {
    const question = rawQuestion.trim();
    if (!question || loading) return;

    setError(null);
    const historyToSend = messages.slice(-8);
    setMessages((prev) => [...prev, { role: 'user', text: question }]);
    setInput('');
    setLoading(true);

    const postOnce = async (forceRefresh: boolean) => {
      const user = auth.currentUser;
      if (!user) return { ok: false, status: 401, data: { error: 'UNAUTHORIZED' } as { reply?: string; error?: string } };
      const token = await user.getIdToken(forceRefresh);
      const resp = await fetch('/api/advisor-chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question,
          history: historyToSend,
          snapshot,
          lang,
        }),
      });
      let data: { reply?: string; error?: string } = {};
      try {
        data = (await resp.json()) as { reply?: string; error?: string };
      } catch {
        data = {};
      }
      return { ok: resp.ok, status: resp.status, data };
    };

    try {
      let result = await postOnce(false);
      if (result.status === 401 && auth.currentUser) {
        result = await postOnce(true);
      }
      if (!result.ok || !result.data.reply) {
        setError(formatAdvisorError(result.data.error, result.status));
        return;
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: result.data.reply as string }]);
    } catch {
      setError(ac.errorMsg[lang]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <div
      dir={dir}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={ac.title[lang]}
    >
      <div className="w-full max-w-2xl h-[85vh] max-h-[720px] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-indigo-600/10 via-transparent to-teal-600/10">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
                {ac.title[lang]}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {ac.subtitle[lang]}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Questions */}
        <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800/70 flex flex-wrap gap-1.5 bg-slate-50/70 dark:bg-slate-950/40">
          {quickQuestions.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void sendQuestion(q)}
              className="px-3 py-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-800/60 bg-white dark:bg-slate-900 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 disabled:opacity-50 cursor-pointer"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs sm:text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-200/70 dark:border-slate-700/70'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 dark:bg-slate-800 px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                <span>{ac.thinking[lang]}</span>
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form
          onSubmit={handleSubmit}
          className="p-3 sm:p-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={ac.placeholder[lang]}
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-700 hover:to-teal-700 disabled:opacity-50 text-white px-4 py-2.5 text-xs sm:text-sm font-semibold shadow-sm cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
            <span className="hidden sm:inline">{ac.send[lang]}</span>
          </button>
        </form>
      </div>
    </div>
  );
}

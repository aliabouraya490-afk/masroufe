import { useEffect, useRef, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import type { FocusMode, WorkTask } from '../types';
import { UI_COPY, type Lang } from '../i18n/translations';
import { ModalShell } from './Modals';

interface FocusTimerModalProps {
  lang: Lang;
  open: boolean;
  onClose: () => void;
  tasks: WorkTask[];
  initialTaskId: string | null;
  onCompleteSession: (
    taskId: string,
    taskTitle: string,
    durationMinutes: number,
    mode: FocusMode,
    currentActualMinutes: number
  ) => Promise<void>;
}

export function FocusTimerModal({
  lang,
  open,
  onClose,
  tasks,
  initialTaskId,
  onCompleteSession,
}: FocusTimerModalProps) {
  const t = UI_COPY.timer;
  const cm = UI_COPY.common;

  const [mode, setMode] = useState<FocusMode>('deep');
  const [customMinutes, setCustomMinutes] = useState(30);
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [secondsLeft, setSecondsLeft] = useState(50 * 60);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const initialTotalRef = useRef(50 * 60);

  const activeTasks = tasks.filter((item) => item.status !== 'done');

  useEffect(() => {
    if (!open) return;
    if (initialTaskId) setSelectedTaskId(initialTaskId);
    else if (activeTasks.length > 0 && !selectedTaskId) setSelectedTaskId(activeTasks[0].id);
    setSavedNotice(null);
  }, [open, initialTaskId]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const selectMode = (nextMode: FocusMode) => {
    setRunning(false);
    setMode(nextMode);
    const mins =
      nextMode === 'pomodoro' ? 25 : nextMode === 'deep' ? 50 : Math.max(1, customMinutes);
    initialTotalRef.current = mins * 60;
    setSecondsLeft(mins * 60);
    setSavedNotice(null);
  };

  const handleReset = () => {
    setRunning(false);
    const mins = mode === 'pomodoro' ? 25 : mode === 'deep' ? 50 : Math.max(1, customMinutes);
    initialTotalRef.current = mins * 60;
    setSecondsLeft(mins * 60);
    setSavedNotice(null);
  };

  const handleLogSession = async () => {
    const elapsedSeconds = Math.max(0, initialTotalRef.current - secondsLeft);
    const plannedMinutes = Math.round(initialTotalRef.current / 60);
    const durationMinutes =
      secondsLeft === 0
        ? Math.max(1, plannedMinutes)
        : Math.max(1, Math.round(elapsedSeconds / 60) || plannedMinutes);
    const task = tasks.find((item) => item.id === selectedTaskId);

    setSaving(true);
    try {
      await onCompleteSession(
        task?.id ?? '',
        task?.title ?? t.generalSession[lang],
        durationMinutes,
        mode,
        task?.actualMinutes ?? 0
      );
      setSavedNotice(`${durationMinutes} min`);
      handleReset();
    } finally {
      setSaving(false);
    }
  };

  const minsDisplay = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secsDisplay = String(secondsLeft % 60).padStart(2, '0');
  const progress =
    initialTotalRef.current > 0
      ? ((initialTotalRef.current - secondsLeft) / initialTotalRef.current) * 100
      : 0;

  return (
    <ModalShell open={open} onClose={onClose} closeLabel={cm.close[lang]} title={t.title[lang]}>
      <div className="space-y-6">
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          {(
            [
              ['pomodoro', t.pomodoro[lang]],
              ['deep', t.deep[lang]],
              ['custom', t.custom[lang]],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => selectMode(key)}
              className={`py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                mode === key
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'custom' && (
          <div className="flex items-center justify-between gap-3">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t.durationMin[lang]}
            </label>
            <input
              type="number"
              min="1"
              max="240"
              value={customMinutes}
              onChange={(e) => {
                const v = Math.max(1, Math.min(240, Number(e.target.value || 1)));
                setCustomMinutes(v);
                if (!running) {
                  initialTotalRef.current = v * 60;
                  setSecondsLeft(v * 60);
                }
              }}
              className="w-24 px-3 py-1.5 text-sm font-mono-nums text-center rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
            />
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            {t.linkTask[lang]}
          </label>
          <select
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-slate-100"
          >
            <option value="">{t.generalSession[lang]}</option>
            {activeTasks.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
          </select>
        </div>

        <div className="py-6 text-center rounded-2xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div className="font-mono-nums text-6xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 mb-4">
            {minsDisplay}:{secsDisplay}
          </div>
          <div className="max-w-xs mx-auto h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-teal-600 transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        </div>

        {savedNotice && (
          <p className="text-xs text-center font-medium text-emerald-700 dark:text-emerald-400">
            {savedNotice}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => setRunning((prev) => !prev)}
            className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? t.pause[lang] : t.start[lang]}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            {t.reset[lang]}
          </button>
          <button
            type="button"
            onClick={handleLogSession}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            {saving ? cm.saving[lang] : t.logSession[lang]}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

import { useMemo, useState } from 'react';
import { Banknote, CheckCircle2, Circle, Clock, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import type {
  FocusSession,
  TaskQuadrant,
  TaskStatus,
  UserSettings,
  WorkTask,
} from '../types';
import { formatArabicDate, formatMoney, formatNumber } from '../lib/formatters';
import { QUADRANT_TR, STATUS_TR, UI_COPY, type Lang } from '../i18n/translations';

interface WorkViewProps {
  lang: Lang;
  settings: UserSettings;
  tasks: WorkTask[];
  focusSessions: FocusSession[];
  onOpenNewTask: (defaultQuadrant?: TaskQuadrant) => void;
  onEditTask: (task: WorkTask) => void;
  onDeleteTask: (taskId: string) => Promise<void>;
  onChangeStatus: (taskId: string, status: TaskStatus) => Promise<void>;
  onToggleTopThree: (taskId: string, isTopThree: boolean) => Promise<void>;
  onOpenFocusTimer: (taskId?: string) => void;
  onCollectTaskIncome: (task: WorkTask) => Promise<void>;
}

const QUADRANTS: TaskQuadrant[] = ['do', 'schedule', 'delegate', 'eliminate'];

export function WorkView({
  lang,
  settings,
  tasks,
  focusSessions,
  onOpenNewTask,
  onEditTask,
  onDeleteTask,
  onChangeStatus,
  onToggleTopThree,
  onOpenFocusTimer,
  onCollectTaskIncome,
}: WorkViewProps) {
  const w = UI_COPY.work;
  const cm = UI_COPY.common;
  const sw = UI_COPY.sideWork;

  const [viewMode, setViewMode] = useState<'matrix' | 'list'>('matrix');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'done'>('active');
  const [confirmCollectId, setConfirmCollectId] = useState<string | null>(null);
  const [collectingId, setCollectingId] = useState<string | null>(null);

  const handleConfirmCollect = async (task: WorkTask) => {
    setCollectingId(task.id);
    try {
      await onCollectTaskIncome(task);
      setConfirmCollectId(null);
    } finally {
      setCollectingId(null);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'active') return t.status !== 'done';
      if (statusFilter === 'done') return t.status === 'done';
      return true;
    });
  }, [tasks, statusFilter]);

  const totalFocusMinutes = focusSessions.reduce((s, f) => s + f.durationMinutes, 0);
  const potentialTotal = tasks
    .filter((t) => t.status !== 'done')
    .reduce((s, t) => s + t.potentialValue, 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-50">
            {w.title[lang]}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tasks.filter((t) => t.status !== 'done').length} {w.activeTasks[lang]} ·{' '}
            {w.totalFocus[lang]}{' '}
            <span className="font-mono-nums">{formatNumber(totalFocusMinutes / 60)}</span>{' '}
            {UI_COPY.overview.hourUnit[lang]}
            {potentialTotal > 0 && (
              <>
                {' '}
                · {w.expectedValue[lang]}{' '}
                <span className="font-mono-nums">
                  {formatMoney(potentialTotal, settings.currency)}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                viewMode === 'matrix'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {w.matrixView[lang]}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-md font-medium whitespace-nowrap cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {w.listView[lang]}
            </button>
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'done')}
            className="px-2.5 py-2 text-xs rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
          >
            <option value="active">{w.activeOnly[lang]}</option>
            <option value="all">{w.allTasks[lang]}</option>
            <option value="done">{w.doneOnly[lang]}</option>
          </select>

          <button
            type="button"
            onClick={() => onOpenFocusTimer()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            <Clock className="w-3.5 h-3.5" />
            {w.focusTimer[lang]}
          </button>

          <button
            type="button"
            onClick={() => onOpenNewTask('do')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            {w.newTask[lang]}
          </button>
        </div>
      </div>

      {viewMode === 'matrix' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {QUADRANTS.map((q) => {
            const meta = QUADRANT_TR[q];
            const qTasks = filteredTasks.filter((t) => t.quadrant === q);
            const accentTitle =
              q === 'do'
                ? 'text-red-700 dark:text-red-400'
                : q === 'schedule'
                  ? 'text-teal-700 dark:text-teal-400'
                  : q === 'delegate'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-slate-600 dark:text-slate-400';

            return (
              <section
                key={q}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col min-h-[260px]"
              >
                <div className="flex items-start justify-between gap-3 pb-3 mb-3 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <h3 className={`font-display text-sm font-bold ${accentTitle}`}>
                      {meta.title[lang]} ·{' '}
                      <span className="font-normal text-slate-500">{meta.action[lang]}</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {meta.subtitle[lang]} · <span className="font-mono-nums">{qTasks.length}</span>{' '}
                      {w.tasksCount[lang]}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenNewTask(q)}
                    aria-label={w.newTask[lang]}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                {qTasks.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-400 py-8">
                    {w.emptyQuadrant[lang]}
                  </div>
                ) : (
                  <ul className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
                    {qTasks.map((task) => {
                      const done = task.status === 'done';
                      return (
                        <li key={task.id} className="py-3 space-y-2">
                          <div className="flex items-start gap-2.5">
                          <button
                            type="button"
                            onClick={() => onChangeStatus(task.id, done ? 'todo' : 'done')}
                            aria-label="Toggle status"
                            className={`mt-0.5 shrink-0 cursor-pointer transition-colors ${
                              done
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-slate-400 hover:text-teal-700'
                            }`}
                          >
                            {done ? (
                              <CheckCircle2 className="w-4.5 h-4.5" />
                            ) : (
                              <Circle className="w-4.5 h-4.5" />
                            )}
                          </button>

                          <div className="flex-1 min-w-0">
                            <p
                              className={`text-sm font-medium leading-snug ${
                                done
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {task.title}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                              {task.project} · {formatArabicDate(task.dueDate, lang)}
                              {task.actualMinutes > 0 && (
                                <>
                                  {' '}
                                  · <span className="font-mono-nums">{task.actualMinutes}</span>{' '}
                                  {w.minUnit[lang]}
                                </>
                              )}
                              {task.potentialValue > 0 && (
                                <>
                                  {' '}
                                  ·{' '}
                                  <span className="font-mono-nums text-teal-700 dark:text-teal-400">
                                    {formatMoney(task.potentialValue, settings.currency)}
                                  </span>
                                </>
                              )}
                            </p>
                          </div>

                          <div className="flex items-center gap-0.5 shrink-0">
                            {task.potentialValue > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmCollectId((prev) => (prev === task.id ? null : task.id))
                                }
                                title={sw.collectBtn[lang]}
                                aria-label={sw.collectBtn[lang]}
                                className={`p-1.5 rounded-md cursor-pointer ${
                                  confirmCollectId === task.id
                                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                    : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                }`}
                              >
                                <Banknote className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onToggleTopThree(task.id, !task.isTopThree)}
                              className={`p-1.5 rounded-md cursor-pointer ${
                                task.isTopThree
                                  ? 'text-amber-500'
                                  : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'
                              }`}
                            >
                              <Star className="w-3.5 h-3.5" fill={task.isTopThree ? 'currentColor' : 'none'} />
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenFocusTimer(task.id)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              aria-label={cm.edit[lang]}
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task.id)}
                              aria-label={cm.delete[lang]}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          </div>
                          {confirmCollectId === task.id && (
                            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/80 dark:bg-emerald-950/40 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-emerald-900 dark:text-emerald-200 font-medium">
                                {sw.collectConfirm[lang]}{' '}
                                <span className="font-mono-nums font-bold">
                                  (+{formatMoney(task.potentialValue, settings.currency)})
                                </span>
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={collectingId === task.id}
                                  onClick={() => void handleConfirmCollect(task)}
                                  className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-semibold cursor-pointer"
                                >
                                  {collectingId === task.id ? cm.saving[lang] : sw.submitBtn[lang]}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmCollectId(null)}
                                  className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 cursor-pointer"
                                >
                                  {cm.cancel[lang]}
                                </button>
                              </div>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {filteredTasks.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {w.emptyList[lang]}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950/60 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="text-start font-medium px-6 py-3">{w.colTask[lang]}</th>
                    <th className="text-start font-medium px-4 py-3">{w.colPriority[lang]}</th>
                    <th className="text-start font-medium px-4 py-3">{w.colStatus[lang]}</th>
                    <th className="text-start font-medium px-4 py-3">{w.colTime[lang]}</th>
                    <th className="text-end font-medium px-4 py-3">{w.colRoi[lang]}</th>
                    <th className="text-end font-medium px-6 py-3">{UI_COPY.finance.colAction[lang]}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredTasks.map((task) => {
                    const hrs = task.actualMinutes / 60 || task.estimatedMinutes / 60;
                    const roi = hrs > 0 && task.potentialValue > 0 ? task.potentialValue / hrs : 0;
                    return (
                      <tr key={task.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="px-6 py-3.5">
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {task.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            {task.project} · {formatArabicDate(task.dueDate, lang)}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {QUADRANT_TR[task.quadrant].title[lang]}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <select
                            value={task.status}
                            onChange={(e) => onChangeStatus(task.id, e.target.value as TaskStatus)}
                            className="text-xs px-2 py-1 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300"
                          >
                            {(Object.keys(STATUS_TR) as TaskStatus[]).map((s) => (
                              <option key={s} value={s}>
                                {STATUS_TR[s][lang]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-mono-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {task.actualMinutes} / {task.estimatedMinutes} {w.minUnit[lang]}
                        </td>
                        <td className="px-4 py-3.5 text-end font-mono-nums text-xs text-teal-700 dark:text-teal-400 whitespace-nowrap">
                          {roi > 0 ? `${formatMoney(roi, settings.currency)} / h` : '—'}
                        </td>
                        <td className="px-6 py-3.5 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {task.potentialValue > 0 && (
                              <button
                                type="button"
                                disabled={collectingId === task.id}
                                onClick={() => void handleConfirmCollect(task)}
                                title={sw.collectBtn[lang]}
                                aria-label={sw.collectBtn[lang]}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70 hover:bg-emerald-100 cursor-pointer"
                              >
                                <Banknote className="w-3.5 h-3.5" />
                                {collectingId === task.id ? cm.saving[lang] : sw.badge[lang]}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onOpenFocusTimer(task.id)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditTask(task)}
                              aria-label={cm.edit[lang]}
                              className="p-1.5 rounded-md text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteTask(task.id)}
                              aria-label={cm.delete[lang]}
                              className="p-1.5 rounded-md text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {focusSessions.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 mb-4">
            {w.recentSessions[lang]}
          </h3>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {focusSessions.slice(0, 5).map((session) => (
              <div key={session.id} className="py-2.5 flex items-center justify-between text-xs gap-4">
                <span className="text-slate-800 dark:text-slate-200 font-medium truncate">
                  {session.taskTitle}
                </span>
                <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  <span className="font-mono-nums text-teal-700 dark:text-teal-400 font-medium">
                    {session.durationMinutes} {w.minUnit[lang]}
                  </span>{' '}
                  · {formatArabicDate(session.completedDate, lang)}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  HelpCircle,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  EXERCISE_CATALOG,
  EXERCISE_MAP,
  formatQuantityWithUnit,
} from '../data/exerciseCatalog';
import {
  getRoutineCategoryLabel,
  getRoutineScheduleLabel,
  isAERoutineSet,
} from '../data/individualTemplates';
import { useApp } from '../context/AppContext';
import {
  ALL_DAYS,
  addDays,
  formatDateMediumBR,
  formatDateShortBR,
  getDayLabel,
  getDayOfWeek,
  getDayShort,
  getWeekDates,
  hasConsecutiveDays,
} from '../services/dateService';
import {
  getAllSessionViews,
  getCurrentWeek,
  getPendingReviewWeeks,
} from '../services/selectors';
import { ExerciseIllustration } from '../components/ExerciseIllustration';
import { ExerciseDetailsSheet } from '../components/ExerciseDetailsSheet';
import { IndividualTemplateSheet } from '../components/IndividualTemplateSheet';
import { WeeklyReviewSection } from '../components/WeeklyReviewSection';
import {
  BottomSheet,
  Button,
  DaySelector,
  QuantityStepper,
  SessionStateLabel,
} from '../components/ui/Primitives';
import { DayOfWeek } from '../types/domain';

type ProgramSubTab = 'calendario' | 'rotinas' | 'revisao';

export const ProgramScreen: React.FC = () => {
  const {
    db,
    todayISO,
    rescheduleSession,
    markSessionMissed,
    updateRoutineConfig,
    updateProgramDays,
    applyIndividualTemplate,
  } = useApp();

  const pendingReviews = useMemo(
    () => getPendingReviewWeeks(db, todayISO),
    [db, todayISO]
  );

  const [subTab, setSubTab] = useState<ProgramSubTab>(() =>
    pendingReviews.length > 0 ? 'revisao' : 'calendario'
  );

  const sortedWeeks = useMemo(
    () => [...db.programWeeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [db.programWeeks]
  );
  const currentWeek = useMemo(() => getCurrentWeek(db, todayISO), [db, todayISO]);

  const [selectedWeekId, setSelectedWeekId] = useState<string>(
    () => currentWeek?.id ?? sortedWeeks[0]?.id ?? ''
  );

  const activeWeek = useMemo(
    () =>
      sortedWeeks.find((w) => w.id === selectedWeekId) ??
      currentWeek ??
      sortedWeeks[0] ??
      null,
    [currentWeek, selectedWeekId, sortedWeeks]
  );

  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const allViews = useMemo(() => getAllSessionViews(db), [db]);

  const weekDates = useMemo(
    () => (activeWeek ? getWeekDates(activeWeek.startDate) : []),
    [activeWeek]
  );

  const selectedDayView = useMemo(
    () => allViews.find((v) => v.session.scheduledDate === selectedDateISO) ?? null,
    [allViews, selectedDateISO]
  );

  const nextWeekWorkoutView = useMemo(() => {
    const inWeek = allViews.filter((v) =>
      weekDates.includes(v.session.scheduledDate)
    );
    return (
      inWeek.find((v) => v.session.scheduledDate >= todayISO) ?? inWeek[0] ?? null
    );
  }, [allViews, todayISO, weekDates]);

  const [rescheduleSessionId, setRescheduleSessionId] = useState<string | null>(null);
  const [rescheduleTargetDate, setRescheduleTargetDate] = useState<string>('');
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);

  const [editingRoutineId, setEditingRoutineId] = useState<string | null>(null);
  const [routineDraft, setRoutineDraft] = useState<
    Array<{
      id?: string;
      exerciseId: string;
      initialTarget: number;
      weeklyIncrement: number;
      suggestedSets: string;
      suggestedRest: string;
      status: 'active' | 'suspended';
    }>
  >([]);
  const [showAddCatalog, setShowAddCatalog] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [showTemplateSheet, setShowTemplateSheet] = useState(false);
  const [draftDays, setDraftDays] = useState<DayOfWeek[]>(
    () => db.program?.availableDays ?? ['mon', 'wed', 'fri']
  );

  const activeRoutines = useMemo(
    () =>
      db.routines
        .filter((r) => !r.isArchived)
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder),
    [db.routines]
  );
  const hasWeekdaySchedule = useMemo(
    () => activeRoutines.some((r) => Boolean(r.dayOfWeek)),
    [activeRoutines]
  );
  const isAEProgram = useMemo(() => isAERoutineSet(db.routines), [db.routines]);

  React.useEffect(() => {
    if (db.program) {
      setDraftDays(db.program.availableDays);
    }
  }, [db.program?.availableDays]);

  const toggleDraftDay = (day: DayOfWeek) => {
    setDraftDays((prev) => {
      if (prev.includes(day)) return prev.filter((d) => d !== day);
      const order = ALL_DAYS.map((d) => d.id);
      return [...prev, day].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    });
  };

  const daysChanged = Boolean(
    db.program &&
      JSON.stringify(draftDays) !== JSON.stringify(db.program.availableDays)
  );

  const moveDraftItem = (idx: number, direction: -1 | 1) => {
    setRoutineDraft((prev) => {
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const [detailExerciseId, setDetailExerciseId] = useState<string | null>(null);

  const activeWeekIdx = activeWeek
    ? sortedWeeks.findIndex((w) => w.id === activeWeek.id)
    : -1;

  const goToWeekIndex = (idx: number) => {
    const wk = sortedWeeks[idx];
    if (!wk) return;
    setSelectedWeekId(wk.id);
    if (todayISO >= wk.startDate && todayISO <= wk.endDate) {
      setSelectedDateISO(todayISO);
    } else {
      setSelectedDateISO(wk.startDate);
    }
  };

  const availableRescheduleDates = useMemo(() => {
    const occupied = new Set(db.workoutSessions.map((s) => s.scheduledDate));
    const anchor = activeWeek?.startDate ?? todayISO;
    const opts: string[] = [];
    for (let i = 0; i < 14; i++) {
      const candidate = addDays(anchor, i);
      if (candidate >= todayISO && !occupied.has(candidate)) {
        opts.push(candidate);
      }
    }
    return opts;
  }, [activeWeek?.startDate, db.workoutSessions, todayISO]);

  const openRescheduleSheet = (sessionId: string) => {
    setRescheduleSessionId(sessionId);
    setRescheduleTargetDate(availableRescheduleDates[0] ?? '');
    setRescheduleError(null);
  };

  const confirmReschedule = () => {
    if (!rescheduleSessionId || !rescheduleTargetDate) return;
    const res = rescheduleSession(rescheduleSessionId, rescheduleTargetDate);
    if (!res.ok) {
      setRescheduleError(res.error ?? 'Não foi possível reagendar.');
      return;
    }
    setSelectedDateISO(rescheduleTargetDate);
    setRescheduleSessionId(null);
  };

  const startEditingRoutine = (routineId: string) => {
    const items = db.routineExercises
      .filter((re) => re.routineId === routineId)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((re) => {
        const wt = currentWeek
          ? db.weeklyTargets.find(
              (t) =>
                t.programWeekId === currentWeek.id &&
                t.routineExerciseId === re.id
            )
          : undefined;
        return {
          id: re.id,
          exerciseId: re.exerciseId,
          initialTarget: wt ? wt.target : re.initialTarget,
          weeklyIncrement: wt ? wt.increment : re.weeklyIncrement,
          suggestedSets: re.suggestedSets,
          suggestedRest: re.suggestedRest,
          status: re.status,
        };
      });
    setRoutineDraft(items);
    setEditingRoutineId(routineId);
    setShowAddCatalog(false);
    setReplaceIndex(null);
  };

  const saveRoutineEdit = () => {
    if (!editingRoutineId || routineDraft.length === 0) return;
    updateRoutineConfig(editingRoutineId, routineDraft);
    setEditingRoutineId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#43474E]">
            Planejamento, rotinas alternadas e metas
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1A1C1E] mt-0.5 tracking-tight">
            Programa
          </h1>
        </div>

        <div
          role="tablist"
          aria-label="Seções do programa"
          className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 bg-[#EEEDF1] rounded-[12px]"
        >
          {(
            [
              { id: 'calendario', label: 'Calendário', shortLabel: 'Calendário' },
              { id: 'rotinas', label: 'Rotinas', shortLabel: 'Rotinas' },
              {
                id: 'revisao',
                label:
                  pendingReviews.length > 0
                    ? `Revisão (${pendingReviews.length})`
                    : 'Revisão semanal',
                shortLabel:
                  pendingReviews.length > 0
                    ? `Revisão (${pendingReviews.length})`
                    : 'Revisão',
              },
            ] as const
          ).map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`flex-1 sm:flex-none min-w-0 min-h-[40px] px-2 sm:px-3.5 rounded-[8px] text-xs sm:text-sm font-medium transition-colors duration-[120ms] whitespace-nowrap text-center cursor-pointer ${
                  active
                    ? 'bg-white text-blue-600 shadow-sm font-semibold'
                    : 'text-[#43474E] hover:text-[#1A1C1E]'
                }`}
              >
                <span className="sm:hidden">{t.shortLabel}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* WEEKLY CALENDAR & RESCHEDULING */}
      {subTab === 'calendario' && (
        <div className="space-y-6">
          {/* Active program bar — makes A-E selection immediately discoverable */}
          <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#43474E]">
                Programa ativo · {db.program?.availableDays.length ?? 0} dias por semana
              </p>
              <p className="text-sm font-semibold text-[#1A1C1E] mt-0.5 truncate">
                {activeRoutines.length > 0
                  ? activeRoutines.map((r) => r.name).join(' · ')
                  : 'Nenhuma rotina ativa configurada'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 shrink-0">
              <Button
                variant="secondary"
                className="w-full sm:w-auto"
                onClick={() => setSubTab('rotinas')}
              >
                <Edit3 className="w-4 h-4" />
                <span>Ver rotinas</span>
              </Button>
              <Button
                className="w-full sm:w-auto"
                onClick={() => setShowTemplateSheet(true)}
              >
                <ArrowLeftRight className="w-4 h-4" />
                <span>Trocar modelo (A–E)</span>
              </Button>
            </div>
          </div>

          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#1A1C1E]">
                  {activeWeek
                    ? `Semana ${activeWeek.weekNumber}`
                    : 'Calendário semanal'}
                </h2>
                {activeWeek && (
                  <p className="text-xs text-[#43474E] tabular-nums">
                    {formatDateShortBR(activeWeek.startDate)} –{' '}
                    {formatDateShortBR(activeWeek.endDate)}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={activeWeekIdx <= 0}
                  onClick={() => goToWeekIndex(activeWeekIdx - 1)}
                  aria-label="Semana anterior"
                  className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[#C4C6CF] flex items-center justify-center text-[#1A1C1E] hover:bg-[#F4F3F7] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={
                    activeWeekIdx === -1 || activeWeekIdx >= sortedWeeks.length - 1
                  }
                  onClick={() => goToWeekIndex(activeWeekIdx + 1)}
                  aria-label="Próxima semana"
                  className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[#C4C6CF] flex items-center justify-center text-[#1A1C1E] hover:bg-[#F4F3F7] disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDates.map((dateISO) => {
                const view = allViews.find(
                  (v) => v.session.scheduledDate === dateISO
                );
                const isSelected = selectedDateISO === dateISO;
                const isToday = todayISO === dateISO;
                const dayShort = getDayShort(getDayOfWeek(dateISO));

                const statusTone = !view
                  ? 'bg-[#F4F3F7] text-[#43474E]'
                  : view.derivedStatus === 'completed'
                  ? 'bg-[#DCFCE7] text-[#006E2D]'
                  : view.derivedStatus === 'partial'
                  ? 'bg-[#FEF3C7] text-[#904D00]'
                  : view.derivedStatus === 'missed'
                  ? 'bg-[#FEE2E2] text-[#BF0715]'
                  : view.derivedStatus === 'rescheduled'
                  ? 'bg-[#FFDAD4] text-[#410100]'
                  : 'bg-[#EEEDF1] text-[#1A1C1E]';

                return (
                  <button
                    key={dateISO}
                    type="button"
                    onClick={() => setSelectedDateISO(dateISO)}
                    aria-pressed={isSelected}
                    className={`min-h-[84px] p-2.5 rounded-[12px] border text-left sm:text-center flex sm:flex-col items-center justify-between gap-1.5 transition-colors cursor-pointer min-w-0 ${
                      isSelected
                        ? 'border-blue-500 ring-2 ring-blue-500/15 bg-blue-50/60'
                        : 'border-[#C4C6CF]/70 bg-white hover:bg-[#F4F3F7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#1A1C1E]">
                        {dayShort}
                        {isToday ? ' · Hoje' : ''}
                      </div>
                      <div className="text-[11px] text-[#43474E] tabular-nums">
                        {formatDateShortBR(dateISO)}
                      </div>
                    </div>

                    <div
                      className={`px-2 py-1 rounded-[6px] text-[11px] font-semibold leading-tight text-center max-w-full break-words ${statusTone}`}
                    >
                      {view ? getRoutineScheduleLabel(view.routine) : 'Descanso'}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-3 pt-2 border-t border-[#C4C6CF]/50 text-xs text-[#43474E]">
              <span className="text-[#1A1C1E] font-medium">Previsto</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#006E2D] font-medium">Concluído</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#904D00] font-medium">Parcial</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#BF0715] font-medium">Não realizado</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#AB3425] font-medium">Reagendado</span>
              <span aria-hidden="true">·</span>
              <span>Descanso</span>
            </div>
          </section>

          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-[#43474E]">
                  {getDayLabel(getDayOfWeek(selectedDateISO))} ·{' '}
                  {formatDateMediumBR(selectedDateISO)}
                </p>
                <h3 className="text-lg font-semibold text-[#1A1C1E] mt-0.5">
                  {selectedDayView
                    ? selectedDayView.routine.name
                    : 'Dia de descanso'}
                </h3>
              </div>
              <SessionStateLabel
                status={selectedDayView ? selectedDayView.derivedStatus : 'rest'}
              />
            </div>

            {!selectedDayView ? (
              <div className="space-y-3">
                <p className="text-sm text-[#43474E] leading-relaxed">
                  Nenhum treino programado para esta data. O descanso preserva a recuperação
                  entre as rotinas.
                </p>
                {nextWeekWorkoutView && (
                  <div className="rounded-[12px] bg-[#F4F3F7] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs text-[#43474E]">Treino desta semana</p>
                      <p className="text-sm font-semibold text-[#1A1C1E]">
                        {nextWeekWorkoutView.routine.name} ·{' '}
                        {getDayShort(getDayOfWeek(nextWeekWorkoutView.session.scheduledDate))},{' '}
                        {formatDateShortBR(nextWeekWorkoutView.session.scheduledDate)}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      className="w-full sm:w-auto shrink-0"
                      onClick={() =>
                        setSelectedDateISO(nextWeekWorkoutView.session.scheduledDate)
                      }
                    >
                      Ver exercícios
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {selectedDayView.session.rescheduleHistory.length > 0 && (
                  <div className="rounded-[10px] bg-[#FFDAD4]/60 p-3 text-xs text-[#410100]">
                    Sessão reagendada (data original:{' '}
                    {formatDateShortBR(
                      selectedDayView.session.originalScheduledDate
                    )}
                    ).
                  </div>
                )}

                <ul className="divide-y divide-[#C4C6CF]/40">
                  {selectedDayView.exercises.map((item) => (
                    <li
                      key={item.sessionExercise.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[#1A1C1E] truncate">
                          {item.exerciseName}
                        </p>
                        <p className="text-xs text-[#43474E] tabular-nums">
                          Meta:{' '}
                          {formatQuantityWithUnit(
                            item.sessionExercise.unitSnapshot,
                            item.sessionExercise.targetSnapshot
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-[#1A1C1E] tabular-nums">
                          {item.sessionExercise.status === 'suspended'
                            ? 'Suspenso'
                            : item.log
                            ? `Realizado: ${item.log.actualQuantity}`
                            : 'Pendente'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDetailExerciseId(item.sessionExercise.exerciseId)
                          }
                          aria-label={`Instruções de ${item.exerciseName}`}
                          className="min-h-[36px] min-w-[36px] rounded-[8px] flex items-center justify-center text-[#43474E] hover:bg-[#F4F3F7] cursor-pointer"
                        >
                          <HelpCircle className="w-4 h-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                {selectedDayView.derivedStatus !== 'completed' && (
                  <div className="pt-2 border-t border-[#C4C6CF]/50 flex flex-col sm:flex-row gap-2">
                    <Button
                      variant="secondary"
                      fullWidth
                      onClick={() => openRescheduleSheet(selectedDayView.session.id)}
                    >
                      <CalendarClock className="w-4 h-4" />
                      <span>Reagendar</span>
                    </Button>
                    {selectedDayView.derivedStatus !== 'missed' &&
                      selectedDayView.session.scheduledDate <= todayISO && (
                        <Button
                          variant="ghost"
                          fullWidth
                          onClick={() =>
                            markSessionMissed(selectedDayView.session.id)
                          }
                        >
                          <span>Marcar como não realizado</span>
                        </Button>
                      )}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ROUTINES */}
      {subTab === 'rotinas' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-[16px] border border-[#C4C6CF]/70 p-4 sm:p-5">
            <div>
              <h2 className="text-base font-semibold text-[#1A1C1E]">
                Modelo do treino individual
              </h2>
              <p className="text-xs text-[#43474E] mt-0.5">
                Escolha entre os treinos A–E, ABC alternado ou o modelo clássico A/B preservando seu histórico.
              </p>
            </div>
            <Button
              variant="secondary"
              className="w-full sm:w-auto shrink-0"
              onClick={() => setShowTemplateSheet(true)}
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>Trocar modelo de treino</span>
            </Button>
          </div>

          {activeRoutines.length === 0 && (
            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-6 text-center space-y-3">
              <p className="text-sm font-medium text-[#1A1C1E]">
                Nenhuma rotina ativa encontrada no seu programa.
              </p>
              <Button onClick={() => setShowTemplateSheet(true)}>
                <ArrowLeftRight className="w-4 h-4" />
                <span>Escolher modelo de treino (A–E)</span>
              </Button>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {activeRoutines.map((routine) => {
              const items = db.routineExercises
                .filter((re) => re.routineId === routine.id)
                .sort((a, b) => a.displayOrder - b.displayOrder);
              const categoryLabel = getRoutineCategoryLabel(routine.category);

              return (
                <section
                  key={routine.id}
                  className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-[#1A1C1E]">
                        {routine.name}
                      </h2>
                      <p className="text-xs text-[#43474E]">
                        {routine.dayOfWeek ? `${getDayShort(routine.dayOfWeek)} · ` : ''}
                        {categoryLabel ? `${categoryLabel} · ` : ''}
                        {items.length} exercício{items.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      className="w-full sm:w-auto"
                      onClick={() => startEditingRoutine(routine.id)}
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Editar rotina</span>
                    </Button>
                  </div>

                  <ul className="divide-y divide-[#C4C6CF]/40">
                    {items.map((re) => {
                      const ex = EXERCISE_MAP[re.exerciseId];
                      if (!ex) return null;
                      const currentWt = currentWeek
                        ? db.weeklyTargets.find(
                            (t) =>
                              t.programWeekId === currentWeek.id &&
                              t.routineExerciseId === re.id
                          )
                        : undefined;
                      const activeTarget = currentWt ? currentWt.target : re.initialTarget;

                      return (
                        <li
                          key={re.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <ExerciseIllustration
                              exerciseId={ex.id}
                              pose="thumb"
                              className="w-11 h-11"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-[#1A1C1E]">
                                {ex.name}
                              </p>
                              <p className="text-xs text-[#43474E] tabular-nums">
                                {formatQuantityWithUnit(ex.unit, activeTarget)}
                                {re.suggestedSets ? ` · ${re.suggestedSets}` : ''}
                                {re.status === 'suspended' ? ' · Suspenso' : ''}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailExerciseId(ex.id)}
                            aria-label={`Ver instruções de ${ex.name}`}
                            className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer shrink-0"
                          >
                            <HelpCircle className="w-4 h-4" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>

          {db.program && (
            <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[#1A1C1E]">
                  Dias de treino da semana
                </h2>
                <p className="text-xs text-[#43474E] mt-0.5">
                  {hasWeekdaySchedule
                    ? 'Seu modelo atual define uma rotina específica para cada dia ativo. Desmarque dias que preferir deixar como descanso ou use "Trocar modelo de treino" para reorganizar.'
                    : 'Alterações atualizam a agenda a partir de hoje, preservando treinos já iniciados ou registrados.'}
                </p>
              </div>
              <DaySelector selectedDays={draftDays} onToggleDay={toggleDraftDay} />
              {hasConsecutiveDays(draftDays) && !hasWeekdaySchedule && (
                <p className="text-xs text-[#904D00]">
                  Há dias consecutivos selecionados. Observe sinais de cansaço entre sessões.
                </p>
              )}
              {daysChanged && (
                <Button
                  fullWidth
                  disabled={draftDays.length === 0}
                  onClick={() => updateProgramDays(draftDays)}
                >
                  <Check className="w-4 h-4" />
                  <span>Salvar dias de treino</span>
                </Button>
              )}
            </section>
          )}

          <p className="text-xs text-[#43474E] bg-[#F4F3F7] rounded-[12px] p-4 leading-relaxed">
            {isAEProgram
              ? 'Você pode reduzir as repetições ou encerrar a sessão quando precisar, sem penalidade. Alterações nas rotinas se aplicam apenas a sessões futuras ainda não iniciadas.'
              : 'Alterações nas rotinas se aplicam apenas a sessões futuras ainda não iniciadas, preservando integralmente o histórico e metas anteriores.'}
          </p>
        </div>
      )}

      {/* WEEKLY REVIEW */}
      {subTab === 'revisao' && <WeeklyReviewSection />}

      {/* Reschedule Bottom Sheet */}
      <BottomSheet
        open={Boolean(rescheduleSessionId)}
        onClose={() => setRescheduleSessionId(null)}
        title="Reagendar sessão"
        subtitle="Não é permitido agendar duas sessões no mesmo dia"
      >
        <div className="space-y-4">
          {rescheduleError && (
            <p className="text-xs text-[#410002] bg-[#FEE2E2] rounded-[12px] p-3">
              {rescheduleError}
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {availableRescheduleDates.map((dateOpt) => {
              const selected = rescheduleTargetDate === dateOpt;
              const prevBusy = db.workoutSessions.some(
                (s) =>
                  s.id !== rescheduleSessionId &&
                  s.status !== 'missed' &&
                  (s.scheduledDate === addDays(dateOpt, -1) ||
                    s.scheduledDate === addDays(dateOpt, 1))
              );
              return (
                <button
                  key={dateOpt}
                  type="button"
                  onClick={() => {
                    setRescheduleTargetDate(dateOpt);
                    setRescheduleError(null);
                  }}
                  className={`min-h-[54px] px-3 py-2 rounded-[10px] border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : 'bg-white text-[#1A1C1E] border-[#C4C6CF]/80 hover:bg-[#F4F3F7]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold capitalize">
                      {getDayShort(getDayOfWeek(dateOpt))} · {formatDateShortBR(dateOpt)}
                    </div>
                    <div
                      className={`text-[11px] ${
                        selected
                          ? 'text-blue-600'
                          : prevBusy
                          ? 'text-[#904D00]'
                          : 'text-[#43474E]'
                      }`}
                    >
                      {prevBusy ? 'Dia consecutivo' : 'Com descanso'}
                    </div>
                  </div>
                  {selected && (
                    <Check
                      className="w-4 h-4 shrink-0 text-blue-500"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {availableRescheduleDates.length === 0 && (
            <p className="text-sm text-[#43474E]">
              Não há datas livres nos próximos dias desta janela.
            </p>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setRescheduleSessionId(null)}
            >
              Cancelar
            </Button>
            <Button
              fullWidth
              onClick={confirmReschedule}
              disabled={!rescheduleTargetDate}
            >
              Confirmar
            </Button>
          </div>
        </div>
      </BottomSheet>

      {/* Edit Routine Sheet */}
      <BottomSheet
        open={Boolean(editingRoutineId)}
        onClose={() => setEditingRoutineId(null)}
        title={`Editar ${
          db.routines.find((r) => r.id === editingRoutineId)?.name ?? 'Rotina'
        }`}
        subtitle="Alterações afetam somente sessões futuras ainda não iniciadas"
      >
        <div className="space-y-5">
          {routineDraft.map((item, idx) => {
            const ex = EXERCISE_MAP[item.exerciseId];
            if (!ex) return null;
            const unitShort = ex.unit === 'seconds' ? 'seg' : 'reps';
            const step = ex.unit === 'seconds' ? 5 : 1;

            return (
              <div
                key={`${item.exerciseId}-${idx}`}
                className="rounded-[12px] border border-[#C4C6CF]/80 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#1A1C1E]">{ex.name}</p>
                    <p className="text-xs text-[#43474E]">
                      {item.status === 'suspended' ? 'Suspenso' : 'Ativo'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDraftItem(idx, -1)}
                      aria-label={`Mover ${ex.name} para cima`}
                      className="min-h-[40px] min-w-[40px] rounded-[8px] flex items-center justify-center bg-[#F4F3F7] text-[#43474E] hover:bg-[#EEEDF1] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === routineDraft.length - 1}
                      onClick={() => moveDraftItem(idx, 1)}
                      aria-label={`Mover ${ex.name} para baixo`}
                      className="min-h-[40px] min-w-[40px] rounded-[8px] flex items-center justify-center bg-[#F4F3F7] text-[#43474E] hover:bg-[#EEEDF1] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplaceIndex(replaceIndex === idx ? null : idx);
                        setShowAddCatalog(false);
                      }}
                      aria-label={`Substituir ${ex.name}`}
                      className={`min-h-[40px] min-w-[40px] rounded-[8px] flex items-center justify-center transition-colors cursor-pointer ${
                        replaceIndex === idx
                          ? 'bg-blue-50 text-blue-600'
                          : 'bg-[#F4F3F7] text-[#43474E] hover:bg-[#EEEDF1]'
                      }`}
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                    {item.status === 'suspended' && (
                      <button
                        type="button"
                        onClick={() =>
                          setRoutineDraft((prev) =>
                            prev.map((it, i) =>
                              i === idx ? { ...it, status: 'active' } : it
                            )
                          )
                        }
                        className="inline-flex items-center gap-1 min-h-[40px] px-2.5 rounded-[8px] bg-blue-50 text-blue-700 text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reativar</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={routineDraft.length <= 1}
                      onClick={() => {
                        setRoutineDraft((prev) => prev.filter((_, i) => i !== idx));
                        setReplaceIndex(null);
                      }}
                      aria-label={`Remover ${ex.name}`}
                      className="min-h-[40px] min-w-[40px] rounded-[8px] flex items-center justify-center bg-[#FEE2E2]/70 text-[#BF0715] hover:bg-[#FEE2E2] disabled:opacity-35 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {replaceIndex === idx && (
                  <div className="rounded-[10px] bg-[#F4F3F7] p-3 space-y-1.5">
                    <div className="flex items-center justify-between mb-1">
                      <p className="text-xs font-semibold text-[#1A1C1E]">
                        Trocar por outro exercício
                      </p>
                      <button
                        type="button"
                        onClick={() => setReplaceIndex(null)}
                        className="text-xs text-[#43474E] underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                    {EXERCISE_CATALOG.filter(
                      (cand) =>
                        cand.id !== item.exerciseId &&
                        !routineDraft.some((d, i) => d.exerciseId === cand.id && i !== idx)
                    ).map((cand) => (
                      <button
                        key={cand.id}
                        type="button"
                        onClick={() => {
                          setRoutineDraft((prev) =>
                            prev.map((it, i) =>
                              i === idx
                                ? {
                                    exerciseId: cand.id,
                                    initialTarget: cand.defaultTarget,
                                    weeklyIncrement: 0,
                                    suggestedSets: cand.defaultSets,
                                    suggestedRest: cand.defaultRest,
                                    status: 'active',
                                  }
                                : it
                            )
                          );
                          setReplaceIndex(null);
                        }}
                        className="w-full min-h-[44px] px-3 py-2 rounded-[10px] bg-white border border-[#C4C6CF]/70 hover:bg-[#EEEDF1] flex items-center justify-between text-sm cursor-pointer"
                      >
                        <span className="font-medium text-[#1A1C1E]">{cand.name}</span>
                        <span className="text-xs text-[#43474E]">
                          {formatQuantityWithUnit(cand.unit, cand.defaultTarget)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#43474E] mb-1">
                      Meta futura
                    </label>
                    <QuantityStepper
                      value={item.initialTarget}
                      min={1}
                      max={300}
                      step={step}
                      unitLabel={unitShort}
                      onChange={(val) =>
                        setRoutineDraft((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, initialTarget: val } : it
                          )
                        )
                      }
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`sets-${idx}`}
                      className="block text-xs text-[#43474E] mb-1"
                    >
                      Séries sugeridas
                    </label>
                    <input
                      id={`sets-${idx}`}
                      type="text"
                      value={item.suggestedSets}
                      onChange={(e) =>
                        setRoutineDraft((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, suggestedSets: e.target.value } : it
                          )
                        )
                      }
                      placeholder="Ex.: 3×12"
                      className="w-full min-h-[48px] px-3.5 rounded-[10px] border border-[#C4C6CF] bg-[#F4F3F7] text-sm text-[#1A1C1E] focus:outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                </div>
              </div>
            );
          })}

          {!showAddCatalog ? (
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                setShowAddCatalog(true);
                setReplaceIndex(null);
              }}
            >
              <Plus className="w-4 h-4" />
              <span>Adicionar exercício</span>
            </Button>
          ) : (
            <div className="rounded-[12px] bg-[#F4F3F7] p-3 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#1A1C1E]">
                  Adicionar exercício
                </p>
                <button
                  type="button"
                  onClick={() => setShowAddCatalog(false)}
                  className="text-xs text-[#43474E] underline cursor-pointer"
                >
                  Fechar
                </button>
              </div>
              <div className="space-y-1.5">
                {EXERCISE_CATALOG.filter(
                  (ex) => !routineDraft.some((d) => d.exerciseId === ex.id)
                ).map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      setRoutineDraft((prev) => [
                        ...prev,
                        {
                          exerciseId: ex.id,
                          initialTarget: ex.defaultTarget,
                          weeklyIncrement: 0,
                          suggestedSets: ex.defaultSets,
                          suggestedRest: ex.defaultRest,
                          status: 'active',
                        },
                      ]);
                      setShowAddCatalog(false);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-[10px] bg-white border border-[#C4C6CF]/70 hover:bg-[#EEEDF1] flex items-center justify-between text-sm cursor-pointer"
                  >
                    <span className="font-medium text-[#1A1C1E]">{ex.name}</span>
                    <span className="text-xs text-[#43474E]">
                      {ex.muscleGroup} ·{' '}
                      {formatQuantityWithUnit(ex.unit, ex.defaultTarget)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setEditingRoutineId(null)}
            >
              Cancelar
            </Button>
            <Button fullWidth onClick={saveRoutineEdit} disabled={routineDraft.length === 0}>
              <Check className="w-4 h-4" />
              <span>Salvar alterações</span>
            </Button>
          </div>
        </div>
      </BottomSheet>

      <IndividualTemplateSheet
        open={showTemplateSheet}
        onClose={() => setShowTemplateSheet(false)}
        currentDays={db.program?.availableDays ?? ['mon', 'wed', 'fri']}
        onApply={applyIndividualTemplate}
      />

      <ExerciseDetailsSheet
        exerciseId={detailExerciseId}
        onClose={() => setDetailExerciseId(null)}
      />
    </div>
  );
};

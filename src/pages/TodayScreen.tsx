import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Coffee,
  Dumbbell,
  HelpCircle,
  Info,
  RotateCcw,
  SlidersHorizontal,
  X,
  XCircle,
} from 'lucide-react';
import { EXERCISE_MAP, formatQuantityWithUnit } from '../data/exerciseCatalog';
import { getRoutineCategoryLabel } from '../data/individualTemplates';
import { useApp } from '../context/AppContext';
import {
  addDays,
  formatDateLongBR,
  formatDateMediumBR,
  formatDateShortBR,
  getDayLabel,
  getDayOfWeek,
  getDayShort,
  getWeekBounds,
  getWeekDates,
} from '../services/dateService';
import {
  getAllSessionViews,
  getCurrentWeek,
  getNextScheduledSession,
  getPastMissedOrUnrecordedSessions,
  getPendingReviewWeeks,
} from '../services/selectors';
import { ExerciseIllustration } from '../components/ExerciseIllustration';
import { ExerciseDetailsSheet } from '../components/ExerciseDetailsSheet';
import {
  BottomSheet,
  Button,
  ExerciseStateLabel,
  ProgressBar,
  QuantityStepper,
  SessionStateLabel,
} from '../components/ui/Primitives';

export const TodayScreen: React.FC = () => {
  const {
    db,
    todayISO,
    setActiveTab,
    quickRecordExercise,
    saveExerciseQuantity,
    markSessionMissed,
    rescheduleSession,
  } = useApp();

  const [adjustingTarget, setAdjustingTarget] = useState<{
    sessionExerciseId: string;
    exerciseName: string;
    target: number;
    unit: 'reps' | 'seconds';
    currentValue: number;
  } | null>(null);
  const [draftQty, setDraftQty] = useState<number>(0);

  const [detailContext, setDetailContext] = useState<{
    exerciseId: string;
    target: number;
    sets?: string;
  } | null>(null);

  const [rescheduleTargetSessionId, setRescheduleTargetSessionId] = useState<string | null>(
    null
  );
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [rescheduleFeedback, setRescheduleFeedback] = useState<{
    error?: string;
    warning?: string;
  } | null>(null);

  const [legendOpen, setLegendOpen] = useState(false);
  const legendRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!legendOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (legendRef.current && !legendRef.current.contains(e.target as Node)) {
        setLegendOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLegendOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [legendOpen]);

  const [selectedDateISO, setSelectedDateISO] = useState<string>(todayISO);
  const currentWeek = useMemo(() => getCurrentWeek(db, todayISO), [db, todayISO]);
  const allViews = useMemo(() => getAllSessionViews(db), [db]);

  const sessionByDate = useMemo(
    () => new Map(allViews.map((v) => [v.session.scheduledDate, v])),
    [allViews]
  );

  const selectedSessionView = useMemo(
    () => sessionByDate.get(selectedDateISO) ?? null,
    [sessionByDate, selectedDateISO]
  );

  const isViewingToday = selectedDateISO === todayISO;
  const isSelectedPast = selectedDateISO < todayISO;

  const weekDates = useMemo(() => {
    const start = currentWeek
      ? currentWeek.startDate
      : getWeekBounds(todayISO).startDate;
    return getWeekDates(start);
  }, [currentWeek, todayISO]);

  const nextSessionView = useMemo(
    () =>
      getNextScheduledSession(db, selectedDateISO) ??
      (selectedDateISO < todayISO ? getNextScheduledSession(db, todayISO) : null),
    [db, selectedDateISO, todayISO]
  );

  const pendingReviews = useMemo(
    () => getPendingReviewWeeks(db, todayISO),
    [db, todayISO]
  );

  const pastUnresolvedSessions = useMemo(
    () => getPastMissedOrUnrecordedSessions(db, todayISO),
    [db, todayISO]
  );

  const availableRescheduleDates = useMemo(() => {
    const occupied = new Set(db.workoutSessions.map((s) => s.scheduledDate));
    const options: string[] = [];
    for (let i = 0; i <= 10; i++) {
      const candidate = addDays(todayISO, i);
      if (!occupied.has(candidate)) {
        options.push(candidate);
      }
    }
    return options;
  }, [db.workoutSessions, todayISO]);

  const openAdjustSheet = (item: NonNullable<typeof selectedSessionView>['exercises'][number]) => {
    setDraftQty(item.log ? item.log.actualQuantity : item.sessionExercise.targetSnapshot);
    setAdjustingTarget({
      sessionExerciseId: item.sessionExercise.id,
      exerciseName: item.exerciseName,
      target: item.sessionExercise.targetSnapshot,
      unit: item.sessionExercise.unitSnapshot,
      currentValue: item.log ? item.log.actualQuantity : item.sessionExercise.targetSnapshot,
    });
  };

  const openReschedule = (sessionId: string) => {
    setRescheduleTargetSessionId(sessionId);
    setRescheduleDate(availableRescheduleDates[0] ?? todayISO);
    setRescheduleFeedback(null);
  };

  const handleConfirmReschedule = () => {
    if (!rescheduleTargetSessionId || !rescheduleDate) return;
    const isSelectedSession =
      selectedSessionView?.session.id === rescheduleTargetSessionId;
    const res = rescheduleSession(rescheduleTargetSessionId, rescheduleDate);
    if (!res.ok) {
      setRescheduleFeedback({ error: res.error });
      return;
    }
    if (isSelectedSession && weekDates.includes(rescheduleDate)) {
      setSelectedDateISO(rescheduleDate);
    }
    setRescheduleTargetSessionId(null);
  };

  const isCompletedSelected =
    selectedSessionView !== null && selectedSessionView.derivedStatus === 'completed';

  const pendingReviewNotice = pendingReviews.length > 0 && (
    <div className="bg-white border border-[#C4C6CF]/80 rounded-[16px] p-4 sm:p-5 flex flex-col gap-3">
      <div>
        <p className="text-sm font-semibold text-[#1A1C1E]">
          Sua revisão semanal está disponível
        </p>
        <p className="text-xs text-[#1A1C1E]/80 mt-0.5">
          A Semana {pendingReviews[0].weekNumber} foi encerrada. Avalie como foi a
          execução para confirmar as metas seguintes.
        </p>
      </div>
      <Button variant="primary" fullWidth onClick={() => setActiveTab('programa')}>
        <span>Revisar semana</span>
        <ArrowRight className="w-4 h-4" />
      </Button>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Page Title & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1A1C1E] tracking-tight">
            {isViewingToday
              ? selectedSessionView
                ? 'Treino de hoje'
                : 'Hoje'
              : getDayLabel(getDayOfWeek(selectedDateISO))}
          </h1>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!isViewingToday && (
            <button
              type="button"
              onClick={() => setSelectedDateISO(todayISO)}
              className="min-h-[36px] px-2.5 rounded-[8px] bg-blue-50 text-blue-600 hover:bg-blue-100 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Voltar para hoje</span>
            </button>
          )}
          {selectedSessionView && (
            <SessionStateLabel status={selectedSessionView.derivedStatus} />
          )}
        </div>
      </div>

      {/* Date & Week Overview */}
      <section
        aria-label="Resumo da data e semana"
        className="space-y-3.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            {currentWeek && (
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex items-center px-2 py-0.5 rounded-[6px] bg-[#EEEDF1] text-[11px] font-semibold text-[#1A1C1E] tabular-nums">
                  Semana {currentWeek.weekNumber}
                </span>
                {isViewingToday && (
                  <span className="text-[11px] font-medium text-[#43474E]">
                    Hoje
                  </span>
                )}
              </div>
            )}
            <p className="text-sm sm:text-base font-semibold text-[#1A1C1E] leading-snug">
              {formatDateLongBR(selectedDateISO)}
            </p>
            {currentWeek && (
              <p className="text-xs text-[#43474E] tabular-nums mt-0.5">
                {formatDateShortBR(currentWeek.startDate)} –{' '}
                {formatDateShortBR(currentWeek.endDate)}
              </p>
            )}
          </div>

          <div ref={legendRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setLegendOpen((v) => !v)}
              aria-expanded={legendOpen}
              aria-haspopup="dialog"
              aria-label="Legenda dos ícones"
              className="min-h-[40px] min-w-[40px] px-2.5 rounded-[10px] bg-blue-50 text-blue-600 hover:bg-blue-100 inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Info className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Legenda</span>
            </button>

            {legendOpen && (
              <div
                role="dialog"
                aria-label="Legenda dos ícones da semana"
                className="absolute right-0 top-full mt-2 z-20 w-56 rounded-[12px] bg-white border border-[#C4C6CF]/80 shadow-lg p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#EEEDF1]">
                  <span className="text-xs font-semibold text-[#1A1C1E]">
                    Legenda
                  </span>
                  <button
                    type="button"
                    onClick={() => setLegendOpen(false)}
                    aria-label="Fechar legenda"
                    className="w-6 h-6 rounded-[6px] flex items-center justify-center text-[#43474E] hover:bg-[#F4F3F7] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <ul className="space-y-2 text-xs text-[#43474E]">
                  <li className="flex items-center gap-2.5">
                    <Dumbbell aria-hidden="true" className="w-3.5 h-3.5 text-[#1A1C1E] shrink-0" />
                    <span>Treino previsto</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Coffee aria-hidden="true" className="w-3.5 h-3.5 text-[#74777F] shrink-0" />
                    <span>Descanso</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5 text-[#006E2D] shrink-0" />
                    <span>Concluído</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <Dumbbell aria-hidden="true" className="w-3.5 h-3.5 text-[#904D00] shrink-0" />
                    <span>Parcial</span>
                  </li>
                  <li className="flex items-center gap-2.5">
                    <AlertCircle aria-hidden="true" className="w-3.5 h-3.5 text-[#BF0715] shrink-0" />
                    <span>Não registrado</span>
                  </li>
                </ul>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 pt-3 border-t border-[#C4C6CF]/50">
          {weekDates.map((dISO) => {
            const isToday = dISO === todayISO;
            const isSelected = dISO === selectedDateISO;
            const isPast = dISO < todayISO;
            const ses = sessionByDate.get(dISO);
            const dayNum = Number(dISO.slice(8, 10));
            const dayShort = getDayShort(getDayOfWeek(dISO));

            const isUnrecorded =
              Boolean(ses) &&
              (ses!.derivedStatus === 'missed' ||
                (isPast && ses!.positiveLoggedCount === 0));
            const isCompleted = ses?.derivedStatus === 'completed';
            const isPartial = ses?.derivedStatus === 'partial';
            const useDarkSurface = isToday && isSelected;

            let baseTone = 'text-[#74777F] border border-transparent hover:bg-[#EEEDF1]/70';
            if (useDarkSurface) {
              baseTone = 'bg-[#1A1C1E] text-white border border-[#1A1C1E]';
            } else if (!ses) {
              baseTone = isSelected
                ? 'bg-blue-50/70 text-[#1A1C1E] border border-blue-500 ring-2 ring-blue-500/20'
                : isToday
                ? 'bg-[#1A1C1E]/8 text-[#1A1C1E] border border-[#1A1C1E]/45 hover:bg-[#1A1C1E]/12'
                : 'bg-transparent text-[#74777F] border border-transparent hover:bg-[#EEEDF1]/70';
            } else if (isUnrecorded) {
              baseTone = isSelected
                ? 'bg-[#FEF2F2] text-[#1A1C1E] border border-blue-500 ring-2 ring-blue-500/20'
                : isToday
                ? 'bg-[#FEF2F2] text-[#1A1C1E] border border-[#1A1C1E]/55 hover:bg-[#FEE2E2]/70'
                : 'bg-[#FEF2F2] border border-[#BF0715]/20 text-[#1A1C1E] hover:border-[#BF0715]/45';
            } else if (isCompleted) {
              baseTone = isSelected
                ? 'bg-[#ECFDF5] text-[#1A1C1E] border border-blue-500 ring-2 ring-blue-500/20'
                : isToday
                ? 'bg-[#ECFDF5] text-[#1A1C1E] border border-[#1A1C1E]/55 hover:bg-[#DCFCE7]'
                : 'bg-[#ECFDF5] border border-[#006E2D]/20 text-[#1A1C1E] hover:border-[#006E2D]/45';
            } else if (isPartial) {
              baseTone = isSelected
                ? 'bg-[#FFFBEB] text-[#1A1C1E] border border-blue-500 ring-2 ring-blue-500/20'
                : isToday
                ? 'bg-[#FFFBEB] text-[#1A1C1E] border border-[#1A1C1E]/55 hover:bg-[#FEF3C7]'
                : 'bg-[#FFFBEB] border border-[#904D00]/20 text-[#1A1C1E] hover:border-[#904D00]/45';
            } else {
              baseTone = isSelected
                ? 'bg-blue-50/70 text-[#1A1C1E] border border-blue-500 ring-2 ring-blue-500/20'
                : isToday
                ? 'bg-white text-[#1A1C1E] border border-[#1A1C1E]/55 hover:bg-[#F4F3F7]'
                : 'bg-white border border-[#C4C6CF]/60 text-[#1A1C1E] hover:bg-[#F4F3F7]';
            }

            let statusIcon: React.ReactNode;
            let statusLabel: string;

            if (!ses) {
              statusLabel = 'descanso';
              statusIcon = (
                <Coffee
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${useDarkSurface ? 'text-white/75' : 'text-[#74777F]'}`}
                />
              );
            } else if (isUnrecorded) {
              statusLabel = `${ses.routine.name}, treino não registrado`;
              statusIcon = (
                <AlertCircle
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${useDarkSurface ? 'text-[#FCA5A5]' : 'text-[#BF0715]'}`}
                />
              );
            } else if (isCompleted) {
              statusLabel = `${ses.routine.name}, concluído`;
              statusIcon = (
                <CheckCircle2
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${useDarkSurface ? 'text-[#6EE7B7]' : 'text-[#006E2D]'}`}
                />
              );
            } else if (isPartial) {
              statusLabel = `${ses.routine.name}, parcial`;
              statusIcon = (
                <Dumbbell
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${useDarkSurface ? 'text-[#FCD34D]' : 'text-[#904D00]'}`}
                />
              );
            } else {
              statusLabel = `${ses.routine.name}, treino previsto`;
              statusIcon = (
                <Dumbbell
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ${useDarkSurface ? 'text-white' : 'text-[#1A1C1E]'}`}
                />
              );
            }

            return (
              <button
                key={dISO}
                type="button"
                onClick={() => setSelectedDateISO(dISO)}
                aria-pressed={isSelected}
                aria-current={isToday ? 'date' : undefined}
                aria-label={`${getDayLabel(getDayOfWeek(dISO))}, dia ${dayNum}${isToday ? ' (hoje)' : ''}, ${statusLabel}`}
                className={`min-h-[68px] flex flex-col items-center justify-center py-2.5 rounded-[10px] gap-1.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${baseTone}`}
              >
                <span
                  className={`text-[11px] font-medium leading-none ${
                    useDarkSurface ? 'text-white/80' : ''
                  }`}
                >
                  {dayShort}
                </span>
                <span className="text-sm font-semibold tabular-nums leading-none">
                  {dayNum}
                </span>
                {statusIcon}
              </button>
            );
          })}
        </div>
      </section>

      {/* Past Unrecorded / Missed Session Handling */}
      {pastUnresolvedSessions.length > 0 &&
        selectedSessionView?.session.id !== pastUnresolvedSessions[0].session.id && (
        <div className="bg-[#FEF3C7] border border-[#904D00]/20 rounded-[16px] p-4 sm:p-5 space-y-3">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#904D00] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-[#2F1500]">
                Sessão anterior sem conclusão ({pastUnresolvedSessions[0].routine.name} ·{' '}
                {formatDateShortBR(pastUnresolvedSessions[0].session.scheduledDate)})
              </p>
              <p className="text-xs text-[#2F1500]/85 mt-0.5 leading-relaxed">
                Treinos anteriores não são acumulados no treino de hoje. Você pode
                reagendá-lo para um dia livre ou registrá-lo como não realizado para
                seguir no seu ritmo.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => openReschedule(pastUnresolvedSessions[0].session.id)}
            >
              <CalendarClock className="w-4 h-4" />
              <span>Reagendar</span>
            </Button>
            <Button
              variant="ghost"
              fullWidth
              onClick={() => markSessionMissed(pastUnresolvedSessions[0].session.id)}
            >
              <XCircle className="w-4 h-4" />
              <span>Registrar como não realizado</span>
            </Button>
          </div>
        </div>
      )}

      {/* Main Content: Workout Day OR Rest Day */}
      {!selectedSessionView ? (
        <div className="space-y-4">
          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-3">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-[12px] bg-[#EEEDF1] flex items-center justify-center text-[#43474E] shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <SessionStateLabel status="rest" />
                <h2 className="text-lg sm:text-xl font-semibold text-[#1A1C1E] leading-tight mt-0.5">
                  {isViewingToday
                    ? 'Hoje é dia de recuperação'
                    : isSelectedPast
                    ? 'Foi dia de recuperação'
                    : 'Dia previsto de recuperação'}
                </h2>
              </div>
            </div>
            <p className="text-sm text-[#43474E] leading-relaxed">
              {isViewingToday
                ? 'Não há sessão programada para hoje. Os intervalos entre treinos fazem parte do seu planejamento para que você retome a próxima rotina com disposição.'
                : isSelectedPast
                ? 'Não houve sessão programada para este dia. Os intervalos entre treinos ajudam na recuperação muscular.'
                : 'Não há sessão programada para este dia. Os intervalos entre treinos fazem parte do seu planejamento.'}
            </p>
          </section>

          {/* Pending Weekly Review Contextual Notice */}
          {pendingReviewNotice}

          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6">
            <p className="text-xs font-medium text-[#43474E]">Próximo treino</p>
            {nextSessionView ? (
              <div className="mt-2 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-base sm:text-lg font-semibold text-[#1A1C1E] truncate">
                    {nextSessionView.routine.name}
                  </p>
                  <p className="text-xs text-[#43474E] mt-0.5">
                    {nextSessionView.activeCount} exercícios previstos
                  </p>
                </div>
                <div className="rounded-[10px] bg-[#F4F3F7] px-3 py-2 text-right shrink-0">
                  <p className="text-xs font-semibold text-[#1A1C1E]">
                    {getDayLabel(getDayOfWeek(nextSessionView.session.scheduledDate))}
                  </p>
                  <p className="text-xs text-[#43474E] tabular-nums mt-0.5">
                    {formatDateShortBR(nextSessionView.session.scheduledDate)}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-sm text-[#43474E] mt-1.5">
                Nenhuma sessão futura gerada nesta semana.
              </p>
            )}
          </section>

          <Button variant="secondary" fullWidth onClick={() => setActiveTab('programa')}>
            <Calendar className="w-4 h-4" />
            <span>Ver calendário do programa</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingReviewNotice}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left/Main Column: Summary + Exercise Checklist */}
            <div className="lg:col-span-8 space-y-4">
            {/* Workout Summary Card */}
            <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-[#43474E]">
                    {getRoutineCategoryLabel(selectedSessionView.routine.category) ??
                      'Rotina prevista'}
                  </p>
                  <h2 className="text-xl font-semibold text-[#1A1C1E]">
                    {selectedSessionView.routine.name}
                  </h2>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-[#1A1C1E] tabular-nums">
                    {selectedSessionView.positiveLoggedCount} de{' '}
                    {selectedSessionView.activeCount} registrados
                  </p>
                  <p className="text-xs text-[#43474E] tabular-nums">
                    {selectedSessionView.dailyProgressPercent}% do treino
                  </p>
                </div>
              </div>

              <ProgressBar
                value={selectedSessionView.dailyProgressPercent}
                label={isViewingToday ? 'Progresso do treino de hoje' : 'Progresso da sessão selecionada'}
              />

              {selectedSessionView.routine.category && (
                <p className="text-xs text-[#43474E]">
                  Você pode reduzir as repetições ou encerrar a sessão quando precisar, sem penalidade.
                </p>
              )}

              {selectedSessionView.derivedStatus === 'missed' && (
                <div className="rounded-[12px] bg-[#FEE2E2] p-3.5 flex flex-col gap-3 text-xs text-[#410002]">
                  <span>Esta sessão foi marcada como não realizada.</span>
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => openReschedule(selectedSessionView.session.id)}
                  >
                    Reagendar sessão
                  </Button>
                </div>
              )}

              {isCompletedSelected && (
                <div className="rounded-[12px] bg-[#DCFCE7] border border-[#006E2D]/20 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-[#006E2D] font-semibold text-sm">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <span>
                      {isViewingToday
                        ? 'Você registrou mais um treino'
                        : 'Treino registrado com sucesso'}
                    </span>
                  </div>
                  <p className="text-sm text-[#002109]">
                    Você atingiu{' '}
                    <strong className="tabular-nums">
                      {selectedSessionView.targetsMetCount} de {selectedSessionView.activeCount}
                    </strong>{' '}
                    {isViewingToday ? 'metas de hoje.' : 'metas desta sessão.'}
                    {selectedSessionView.targetsMetCount < selectedSessionView.activeCount
                      ? ' Mesmo quando nem todas as metas são alcançadas, registrar sua execução real mantém seu acompanhamento fiel.'
                      : ' Todas as metas previstas para esta sessão foram alcançadas.'}
                  </p>
                  {nextSessionView && (
                    <p className="text-xs text-[#002109]/80">
                      Próximo treino: {nextSessionView.routine.name} em{' '}
                      {formatDateMediumBR(nextSessionView.session.scheduledDate)}.
                    </p>
                  )}
                </div>
              )}
            </section>

            {/* Exercise List */}
            <section aria-label="Lista de exercícios da sessão" className="space-y-3">
              {selectedSessionView.exercises.map((item) => {
                const { sessionExercise: se, log, exerciseStatus } = item;
                const ex = EXERCISE_MAP[se.exerciseId];
                const isSuspended = exerciseStatus === 'suspended';
                const isPositiveLogged = Boolean(log && log.actualQuantity > 0);
                const isZeroLogged = Boolean(log && log.actualQuantity === 0);

                return (
                  <article
                    key={se.id}
                    className={`bg-white rounded-[16px] border overflow-hidden transition-colors duration-[120ms] ${
                      isSuspended
                        ? 'border-[#BF0715]/30 bg-[#FEE2E2]/35'
                        : isPositiveLogged
                        ? 'border-[#006E2D]/30'
                        : 'border-[#C4C6CF]/70'
                    }`}
                  >
                    <div className="grid grid-cols-[96px_minmax(0,1fr)] sm:grid-cols-[140px_minmax(0,1fr)] items-stretch">
                      <div
                        className={`self-stretch flex items-center justify-center p-2.5 sm:p-4 border-r border-[#C4C6CF]/50 ${
                          isSuspended ? 'bg-[#FEE2E2]/50' : 'bg-[#F4F3F7]'
                        }`}
                      >
                        <ExerciseIllustration
                          exerciseId={se.exerciseId}
                          pose="thumb"
                          unstyled
                          className="w-full max-w-[120px] aspect-square"
                        />
                      </div>

                      <div className="min-w-0 p-4 sm:p-5 flex flex-col justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-base font-semibold text-[#1A1C1E]">
                                {item.exerciseName}
                              </h3>
                              <p className="text-sm font-medium text-[#43474E] tabular-nums mt-0.5">
                                Meta:{' '}
                                {formatQuantityWithUnit(se.unitSnapshot, se.targetSnapshot)}
                                {log && (
                                  <span className="text-[#43474E] font-normal">
                                    {' '}
                                    · Realizado:{' '}
                                    <strong className="text-[#1A1C1E] tabular-nums">
                                      {formatQuantityWithUnit(
                                        se.unitSnapshot,
                                        log.actualQuantity
                                      )}
                                    </strong>
                                  </span>
                                )}
                              </p>
                            </div>

                            <ExerciseStateLabel status={exerciseStatus} />
                          </div>

                          <p className="text-xs text-[#43474E] mt-1.5">
                            {se.suggestedSetsSnapshot
                              ? `${se.suggestedSetsSnapshot} — execução sugerida`
                              : ex?.defaultSets}
                            {item.isUnilateral
                              ? ` · ${item.measurementConvention}`
                              : ''}
                          </p>
                        </div>

                        {isSuspended ? (
                          <p className="text-xs text-[#410002]">
                            {item.routineExercise?.suspendedReason ??
                              'Exercício suspenso após relato de dor ou desconforto. Não registre novas execuções até revisão.'}
                          </p>
                        ) : (
                          <div className="flex flex-col gap-2 w-full">
                            <button
                              type="button"
                              onClick={() => quickRecordExercise(se.id)}
                              aria-pressed={isPositiveLogged}
                              className={`w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-[10px] text-sm font-semibold transition-colors duration-[120ms] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                                isPositiveLogged
                                  ? 'bg-[#DCFCE7] text-[#006E2D] border border-[#006E2D]/30 hover:bg-[#BBF7D0]'
                                  : isZeroLogged
                                  ? 'bg-[#EEEDF1] text-[#1A1C1E] hover:bg-[#E9E7EB]'
                                  : 'bg-blue-500 text-white hover:bg-blue-600 active:bg-blue-700'
                              }`}
                            >
                              <Check className="w-4 h-4 shrink-0" />
                              <span>
                                {isPositiveLogged
                                  ? 'Registrado'
                                  : 'Registrar'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => openAdjustSheet(item)}
                              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-[10px] text-sm font-medium text-[#1A1C1E] bg-[#F4F3F7] hover:bg-[#EEEDF1] border border-[#C4C6CF]/70 cursor-pointer"
                            >
                              <SlidersHorizontal className="w-4 h-4 shrink-0 text-[#43474E]" />
                              <span>Ajustar quantidade</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                setDetailContext({
                                  exerciseId: se.exerciseId,
                                  target: se.targetSnapshot,
                                  sets: se.suggestedSetsSnapshot,
                                })
                              }
                              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-[10px] text-sm font-medium bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer"
                            >
                              <HelpCircle className="w-4 h-4 shrink-0" />
                              <span>Instruções</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          </div>

          {/* Right/Secondary Column on Desktop */}
          <aside className="lg:col-span-4 space-y-4">
            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
              <h3 className="text-sm font-semibold text-[#1A1C1E]">
                Sobre esta sessão
              </h3>
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#43474E]">Rotina</dt>
                  <dd className="font-medium text-[#1A1C1E]">
                    {selectedSessionView.routine.name}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#43474E]">
                    {isViewingToday ? 'Metas atingidas hoje' : 'Metas atingidas'}
                  </dt>
                  <dd className="font-medium text-[#1A1C1E] tabular-nums">
                    {selectedSessionView.targetsMetCount} de {selectedSessionView.activeCount}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[#43474E]">Próximo treino</dt>
                  <dd className="font-medium text-[#1A1C1E]">
                    {nextSessionView
                      ? `${nextSessionView.routine.name} (${formatDateShortBR(
                          nextSessionView.session.scheduledDate
                        )})`
                      : 'A gerar'}
                  </dd>
                </div>
              </dl>

              {!isCompletedSelected && selectedSessionView.derivedStatus !== 'missed' && (
                <div className="pt-3 border-t border-[#C4C6CF]/50 flex flex-col gap-2">
                  <Button
                    variant="secondary"
                    fullWidth
                    onClick={() => openReschedule(selectedSessionView.session.id)}
                  >
                    <CalendarClock className="w-4 h-4" />
                    <span>Reagendar para outro dia</span>
                  </Button>
                  <Button
                    variant="ghost"
                    fullWidth
                    onClick={() => markSessionMissed(selectedSessionView.session.id)}
                  >
                    <span>Registrar como não realizado</span>
                  </Button>
                </div>
              )}
            </div>

            <div className="rounded-[12px] bg-[#F4F3F7] p-4 text-xs text-[#43474E] leading-relaxed">
              O registro rápido preenche a meta prevista com um toque. Use{' '}
              <strong className="text-[#1A1C1E]">Ajustar quantidade</strong> sempre que
              realizar um número diferente ou zero.
            </div>
          </aside>
          </div>
        </div>
      )}

      {/* Quantitative Adjustment Bottom Sheet */}
      <BottomSheet
        open={Boolean(adjustingTarget)}
        onClose={() => setAdjustingTarget(null)}
        title={adjustingTarget?.exerciseName ?? 'Ajustar quantidade'}
        subtitle={
          adjustingTarget
            ? `Meta prevista: ${formatQuantityWithUnit(
                adjustingTarget.unit,
                adjustingTarget.target
              )}`
            : undefined
        }
      >
        {adjustingTarget && (
          <div className="space-y-5">
            <div>
              <label
                htmlFor="qty-input"
                className="block text-sm font-medium text-[#1A1C1E] mb-2"
              >
                Quantidade realizada
              </label>
              <QuantityStepper
                inputId="qty-input"
                value={draftQty}
                onChange={setDraftQty}
                min={0}
                max={999}
                step={1}
                unitLabel={adjustingTarget.unit === 'seconds' ? 'segundos' : 'repetições'}
              />
              <p className="text-xs text-[#43474E] mt-2">
                {draftQty === 0
                  ? 'Valor 0 registra o exercício como não realizado (não conta como meta cumprida).'
                  : draftQty < adjustingTarget.target
                  ? 'Será registrado como realizado abaixo da meta.'
                  : draftQty === adjustingTarget.target
                  ? 'Meta prevista atingida.'
                  : 'Meta superada neste exercício.'}
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5">
              <Button variant="secondary" fullWidth onClick={() => setAdjustingTarget(null)}>
                Cancelar
              </Button>
              <Button
                fullWidth
                onClick={() => {
                  saveExerciseQuantity(adjustingTarget.sessionExerciseId, draftQty);
                  setAdjustingTarget(null);
                }}
              >
                Salvar registro
              </Button>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Reschedule Bottom Sheet */}
      <BottomSheet
        open={Boolean(rescheduleTargetSessionId)}
        onClose={() => setRescheduleTargetSessionId(null)}
        title="Reagendar sessão"
        subtitle="Escolha uma data disponível sem outro treino agendado"
      >
        <div className="space-y-4">
          {rescheduleFeedback?.error && (
            <p className="text-xs text-[#410002] bg-[#FEE2E2] rounded-[12px] p-3">
              {rescheduleFeedback.error}
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {availableRescheduleDates.map((dateOpt) => {
              const selected = rescheduleDate === dateOpt;
              return (
                <button
                  key={dateOpt}
                  type="button"
                  onClick={() => {
                    setRescheduleDate(dateOpt);
                    setRescheduleFeedback(null);
                  }}
                  className={`min-h-[48px] px-3 py-2 rounded-[10px] border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    selected
                      ? 'bg-blue-50 text-blue-800 border-blue-300'
                      : 'bg-white text-[#1A1C1E] border-[#C4C6CF]/80 hover:bg-[#F4F3F7]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-semibold capitalize">
                      {getDayLabel(getDayOfWeek(dateOpt)).split('-')[0]}
                    </div>
                    <div
                      className={`text-xs tabular-nums ${
                        selected ? 'text-blue-600' : 'text-[#43474E]'
                      }`}
                    >
                      {formatDateShortBR(dateOpt)}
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
          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
            <Button
              variant="secondary"
              fullWidth
              onClick={() => setRescheduleTargetSessionId(null)}
            >
              Cancelar
            </Button>
            <Button fullWidth onClick={handleConfirmReschedule} disabled={!rescheduleDate}>
              Confirmar reagendamento
            </Button>
          </div>
        </div>
      </BottomSheet>

      <ExerciseDetailsSheet
        exerciseId={detailContext?.exerciseId ?? null}
        currentTargetOverride={detailContext?.target}
        suggestedSetsOverride={detailContext?.sets}
        onClose={() => setDetailContext(null)}
      />
    </div>
  );
};

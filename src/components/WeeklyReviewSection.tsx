import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  CheckCircle2,
  Flame,
  History,
  Minus,
  Plus,
  Smile,
  ThumbsUp,
} from 'lucide-react';
import { EXERCISE_MAP, formatQuantityWithUnit } from '../data/exerciseCatalog';
import { ReviewDecisionInput, useApp } from '../context/AppContext';
import { formatDateShortBR } from '../services/dateService';
import {
  checkWeekRecoveryInsufficient,
  evaluateExerciseProgression,
} from '../services/progressionEngine';
import { getAllSessionViews, getPendingReviewWeeks } from '../services/selectors';
import { EffortLevel, ProgramWeek } from '../types/domain';
import { Button } from './ui/Primitives';

interface DraftExerciseReview {
  effort: EffortLevel;
  confirmedTarget: number;
  customized: boolean;
}

export const WeeklyReviewSection: React.FC = () => {
  const { db, todayISO, confirmWeeklyReview } = useApp();

  const pendingWeeks = useMemo(
    () => getPendingReviewWeeks(db, todayISO),
    [db, todayISO]
  );

  const pastReviews = useMemo(() => {
    return [...db.weeklyReviews]
      .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt))
      .map((rev) => ({
        review: rev,
        week: db.programWeeks.find((w) => w.id === rev.programWeekId),
        items: db.weeklyReviewItems.filter((i) => i.weeklyReviewId === rev.id),
      }));
  }, [db.programWeeks, db.weeklyReviewItems, db.weeklyReviews]);

  const activeReviewWeek: ProgramWeek | null = pendingWeeks[0] ?? null;

  const allSessionViews = useMemo(() => getAllSessionViews(db), [db]);

  const weekSummary = useMemo(() => {
    if (!activeReviewWeek) return null;
    const views = allSessionViews.filter(
      (v) => v.session.programWeekId === activeReviewWeek.id
    );
    const planned = views.length;
    const completed = views.filter((v) => v.derivedStatus === 'completed').length;
    const partial = views.filter((v) => v.derivedStatus === 'partial').length;
    let totalActiveTargets = 0;
    let totalMetTargets = 0;
    for (const v of views) {
      totalActiveTargets += v.activeCount;
      totalMetTargets += v.targetsMetCount;
    }
    const recoveryInsufficient = checkWeekRecoveryInsufficient(
      views.map((v) => v.session)
    );
    return {
      views,
      planned,
      completed,
      partial,
      totalActiveTargets,
      totalMetTargets,
      recoveryInsufficient,
    };
  }, [activeReviewWeek, allSessionViews]);

  const exerciseStats = useMemo(() => {
    if (!activeReviewWeek || !weekSummary) return [];
    const weekTargets = db.weeklyTargets.filter(
      (wt) => wt.programWeekId === activeReviewWeek.id
    );

    const activeRoutineIds = new Set(
      db.routines.filter((r) => !r.isArchived).map((r) => r.id)
    );

    return db.routineExercises
      .filter((re) => activeRoutineIds.has(re.routineId))
      .map((re) => {
      const ex = EXERCISE_MAP[re.exerciseId];
      const routine = db.routines.find((r) => r.id === re.routineId);
      const wt = weekTargets.find((t) => t.routineExerciseId === re.id);
      const currentTarget = wt ? wt.target : re.initialTarget;
      const increment = wt ? wt.increment : re.weeklyIncrement;

      let plannedCount = 0;
      let recordedPositiveCount = 0;
      let targetsMetCount = 0;

      for (const v of weekSummary.views) {
        for (const item of v.exercises) {
          if (item.sessionExercise.routineExerciseId === re.id) {
            if (item.sessionExercise.status === 'active') {
              plannedCount += 1;
              if (item.log && item.log.actualQuantity > 0) {
                recordedPositiveCount += 1;
              }
              if (item.log && item.log.actualQuantity >= item.sessionExercise.targetSnapshot) {
                targetsMetCount += 1;
              }
            }
          }
        }
      }

      return {
        routineExercise: re,
        routineName: routine?.name ?? 'Rotina',
        exercise: ex,
        currentTarget,
        increment,
        plannedCount,
        recordedPositiveCount,
        targetsMetCount,
      };
    });
  }, [activeReviewWeek, db.routineExercises, db.routines, db.weeklyTargets, weekSummary]);

  const [drafts, setDrafts] = useState<Record<string, DraftExerciseReview>>({});
  const [confirmSubmitted, setConfirmSubmitted] = useState(false);

  useEffect(() => {
    if (!activeReviewWeek) {
      setDrafts({});
      setConfirmSubmitted(false);
      return;
    }
    const next: Record<string, DraftExerciseReview> = {};
    for (const stat of exerciseStats) {
      const defaultEffort: EffortLevel =
        stat.routineExercise.status === 'suspended'
          ? 'pain'
          : stat.recordedPositiveCount === 0
          ? 'insufficient'
          : 'adequate';

      const evalRes = evaluateExerciseProgression({
        routineExerciseId: stat.routineExercise.id,
        currentTarget: stat.currentTarget,
        increment: stat.increment,
        isSuspended: stat.routineExercise.status === 'suspended',
        plannedSessionsCount: stat.plannedCount,
        recordedPositiveCount: stat.recordedPositiveCount,
        targetsMetCount: stat.targetsMetCount,
        effort: defaultEffort,
        hasInsufficientRecovery: weekSummary?.recoveryInsufficient ?? false,
      });

      next[stat.routineExercise.id] = {
        effort: defaultEffort,
        confirmedTarget: evalRes.suggestedTarget,
        customized: false,
      };
    }
    setDrafts(next);
    setConfirmSubmitted(false);
  }, [activeReviewWeek?.id]);

  const updateEffort = (reId: string, effort: EffortLevel) => {
    const stat = exerciseStats.find((s) => s.routineExercise.id === reId);
    if (!stat) return;
    setDrafts((prev) => {
      const currentEffort = prev[reId]?.effort ?? 'insufficient';
      const nextEffort: EffortLevel =
        currentEffort === effort ? 'insufficient' : effort;

      const evalRes = evaluateExerciseProgression({
        routineExerciseId: reId,
        currentTarget: stat.currentTarget,
        increment: stat.increment,
        isSuspended: stat.routineExercise.status === 'suspended',
        plannedSessionsCount: stat.plannedCount,
        recordedPositiveCount: stat.recordedPositiveCount,
        targetsMetCount: stat.targetsMetCount,
        effort: nextEffort,
        hasInsufficientRecovery: weekSummary?.recoveryInsufficient ?? false,
      });

      return {
        ...prev,
        [reId]: {
          effort: nextEffort,
          confirmedTarget: evalRes.suggestedTarget,
          customized: false,
        },
      };
    });
  };

  const adjustTarget = (reId: string, delta: number) => {
    const stat = exerciseStats.find((s) => s.routineExercise.id === reId);
    if (!stat) return;
    setDrafts((prev) => {
      const cur = prev[reId];
      if (!cur) return prev;
      if (cur.effort === 'pain' || stat.routineExercise.status === 'suspended') {
        return prev;
      }
      const nextVal = Math.max(1, cur.confirmedTarget + delta);
      return {
        ...prev,
        [reId]: {
          ...cur,
          confirmedTarget: nextVal,
          customized: true,
        },
      };
    });
  };

  const handleConfirmAll = () => {
    if (!activeReviewWeek || confirmSubmitted) return;
    setConfirmSubmitted(true);

    const decisions: ReviewDecisionInput[] = exerciseStats.map((stat) => {
      const draft = drafts[stat.routineExercise.id];
      const effort = draft?.effort ?? 'insufficient';
      const evalRes = evaluateExerciseProgression({
        routineExerciseId: stat.routineExercise.id,
        currentTarget: stat.currentTarget,
        increment: stat.increment,
        isSuspended: stat.routineExercise.status === 'suspended',
        plannedSessionsCount: stat.plannedCount,
        recordedPositiveCount: stat.recordedPositiveCount,
        targetsMetCount: stat.targetsMetCount,
        effort,
        hasInsufficientRecovery: weekSummary?.recoveryInsufficient ?? false,
      });

      const confirmedTarget =
        effort === 'pain' || stat.routineExercise.status === 'suspended'
          ? stat.currentTarget
          : draft?.confirmedTarget ?? evalRes.suggestedTarget;

      let action = evalRes.action;
      if (action !== 'suspend') {
        if (confirmedTarget > stat.currentTarget) action = 'increment';
        else if (confirmedTarget < stat.currentTarget) action = 'reduce';
        else action = 'maintain';
      }

      return {
        routineExerciseId: stat.routineExercise.id,
        effort,
        confirmedTarget,
        action,
      };
    });

    confirmWeeklyReview(activeReviewWeek.id, decisions);
  };

  return (
    <div className="space-y-6">
      {activeReviewWeek && weekSummary ? (
        <section className="space-y-5">
          <div className="bg-white rounded-[16px] border border-[#C4C6CF]/80 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#43474E]">
                  Revisão semanal assistida disponível
                </p>
                <h2 className="text-xl font-semibold text-[#1A1C1E] mt-0.5">
                  Semana {activeReviewWeek.weekNumber} (
                  {formatDateShortBR(activeReviewWeek.startDate)} –{' '}
                  {formatDateShortBR(activeReviewWeek.endDate)})
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                <p className="text-xs text-[#43474E]">Treinos previstos</p>
                <p className="text-lg font-bold text-[#1A1C1E] tabular-nums">
                  {weekSummary.planned}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                <p className="text-xs text-[#43474E]">Concluídos</p>
                <p className="text-lg font-bold text-[#006E2D] tabular-nums">
                  {weekSummary.completed}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                <p className="text-xs text-[#43474E]">Parciais</p>
                <p className="text-lg font-bold text-[#904D00] tabular-nums">
                  {weekSummary.partial}
                </p>
              </div>
              <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                <p className="text-xs text-[#43474E]">Metas atingidas</p>
                <p className="text-lg font-bold text-[#1A1C1E] tabular-nums">
                  {weekSummary.totalMetTargets} de {weekSummary.totalActiveTargets}
                </p>
              </div>
            </div>

            {weekSummary.recoveryInsufficient && (
              <div className="rounded-[12px] bg-[#FEF3C7] border border-[#904D00]/20 p-3.5 flex items-start gap-2.5 text-xs text-[#2F1500]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#904D00]" />
                <span>
                  Foram detectados treinos em dias consecutivos nesta semana. O motor de
                  progressão mantém as metas para priorizar recuperação.
                </span>
              </div>
            )}
          </div>

          <div className="space-y-4">
            {exerciseStats.map((stat) => {
              const ex = stat.exercise;
              if (!ex) return null;
              const draft = drafts[stat.routineExercise.id];
              const effort: EffortLevel = draft?.effort ?? 'insufficient';
              const evalRes = evaluateExerciseProgression({
                routineExerciseId: stat.routineExercise.id,
                currentTarget: stat.currentTarget,
                increment: stat.increment,
                isSuspended: stat.routineExercise.status === 'suspended',
                plannedSessionsCount: stat.plannedCount,
                recordedPositiveCount: stat.recordedPositiveCount,
                targetsMetCount: stat.targetsMetCount,
                effort,
                hasInsufficientRecovery: weekSummary.recoveryInsufficient,
              });

              const confirmedTarget = draft?.confirmedTarget ?? evalRes.suggestedTarget;
              const isPainOrSuspended =
                effort === 'pain' || stat.routineExercise.status === 'suspended';
              const stepSize = ex.unit === 'seconds' ? 5 : 1;

              const effortOptions: Array<{
                id: EffortLevel;
                label: string;
                icon: React.ReactNode;
              }> = [
                {
                  id: 'easy',
                  label: 'Fácil',
                  icon: <Smile className="w-4 h-4 shrink-0" aria-hidden="true" />,
                },
                {
                  id: 'adequate',
                  label: 'Adequado',
                  icon: <ThumbsUp className="w-4 h-4 shrink-0" aria-hidden="true" />,
                },
                {
                  id: 'hard',
                  label: 'Difícil',
                  icon: <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />,
                },
                {
                  id: 'pain',
                  label: 'Senti dor',
                  icon: <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />,
                },
              ];

              return (
                <article
                  key={stat.routineExercise.id}
                  className={`bg-white rounded-[16px] border p-5 space-y-4 ${
                    isPainOrSuspended
                      ? 'border-[#BF0715]/35 bg-[#FEE2E2]/25'
                      : 'border-[#C4C6CF]/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-[#43474E]">{stat.routineName}</p>
                      <h3 className="text-base font-semibold text-[#1A1C1E]">
                        {ex.name}
                      </h3>
                      <p className="text-xs text-[#43474E] mt-0.5 tabular-nums">
                        {stat.routineExercise.status === 'suspended'
                          ? 'Exercício suspenso nesta semana'
                          : `Meta atingida em ${stat.targetsMetCount} de ${stat.plannedCount} sessões`}
                      </p>
                    </div>
                    <div className="text-right shrink-0 whitespace-nowrap">
                      <p className="text-xs text-[#43474E]">Meta atual</p>
                      <p className="text-sm font-bold text-[#1A1C1E] tabular-nums">
                        {formatQuantityWithUnit(ex.unit, stat.currentTarget)}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-medium text-[#1A1C1E] mb-2">
                      Como foi executar este exercício nesta semana?
                    </p>
                    {stat.recordedPositiveCount === 0 && (
                      <p className="text-xs text-[#43474E] mb-2">
                        Sem registros suficientes nesta semana; não presumimos esforço adequado automaticamente.
                      </p>
                    )}
                    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
                      {effortOptions.map((opt) => {
                        const selected = effort === opt.id;
                        const isPainOpt = opt.id === 'pain';
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              updateEffort(stat.routineExercise.id, opt.id)
                            }
                            aria-pressed={selected}
                            className={`min-h-[56px] sm:min-h-[44px] px-1.5 sm:px-3 py-2 rounded-[10px] border text-[11px] sm:text-xs text-center flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                              selected
                                ? isPainOpt
                                  ? 'bg-[#FBEAEA] text-[#9A1B22] border-[#C98287] font-semibold'
                                  : 'bg-blue-50 text-blue-700 border-blue-300 font-semibold'
                                : 'bg-[#F4F3F7] text-[#1A1C1E] border-[#C4C6CF]/70 hover:bg-[#EEEDF1] font-medium'
                            }`}
                          >
                            {opt.icon}
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="rounded-[12px] bg-[#F4F3F7] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        {isPainOrSuspended && (
                          <Ban className="w-4 h-4 text-[#BF0715] shrink-0" />
                        )}
                        <p className="text-sm font-semibold text-[#1A1C1E] tabular-nums">
                          {isPainOrSuspended
                            ? 'Sugestão: suspender exercício (aumento bloqueado)'
                            : `Meta sugerida: ${formatQuantityWithUnit(
                                ex.unit,
                                evalRes.suggestedTarget
                              )}`}
                        </p>
                      </div>
                      <p className="text-xs text-[#43474E] leading-relaxed">
                        <strong className="font-medium text-[#1A1C1E]">Motivo:</strong>{' '}
                        {evalRes.recommendationReason}
                      </p>
                    </div>

                    {!isPainOrSuspended && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => adjustTarget(stat.routineExercise.id, -stepSize)}
                          disabled={confirmedTarget <= 1}
                          aria-label={`Diminuir nova meta de ${ex.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[#C4C6CF] bg-white hover:bg-[#EEEDF1] disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <div className="min-w-[92px] text-center px-2">
                          <p className="text-[11px] text-[#43474E]">Confirmar</p>
                          <p className="text-sm font-bold text-[#1A1C1E] tabular-nums">
                            {formatQuantityWithUnit(ex.unit, confirmedTarget)}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => adjustTarget(stat.routineExercise.id, stepSize)}
                          aria-label={`Aumentar nova meta de ${ex.name}`}
                          className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[#C4C6CF] bg-white hover:bg-[#EEEDF1] flex items-center justify-center cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 flex flex-col gap-3">
            <p className="text-xs text-[#43474E] leading-relaxed">
              Ao confirmar, as novas metas passam a valer apenas para sessões futuras ainda
              não iniciadas. O histórico anterior permanece preservado.
            </p>
            <Button fullWidth onClick={handleConfirmAll} disabled={confirmSubmitted}>
              <Check className="w-4 h-4" />
              <span>Confirmar todas as metas</span>
            </Button>
          </div>
        </section>
      ) : (
        <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-6 text-center space-y-2">
          <CheckCircle2 className="w-7 h-7 text-[#006E2D] mx-auto" />
          <h3 className="text-base font-semibold text-[#1A1C1E]">
            Nenhuma semana pendente de revisão
          </h3>
          <p className="text-sm text-[#43474E] max-w-md mx-auto">
            Quando a semana atual for encerrada, a revisão assistida ficará disponível aqui
            para você avaliar o esforço e ajustar as próximas metas.
          </p>
        </section>
      )}

      {pastReviews.length > 0 && (
        <section className="space-y-3 pt-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1A1C1E]">
            <History className="w-4 h-4 text-[#43474E]" />
            <span>Revisões anteriores confirmadas</span>
          </div>

          <div className="space-y-3">
            {pastReviews.map(({ review, week, items }) => (
              <div
                key={review.id}
                className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-[#1A1C1E]">
                    Semana {week?.weekNumber ?? '—'}{' '}
                    {week
                      ? `(${formatDateShortBR(week.startDate)} – ${formatDateShortBR(
                          week.endDate
                        )})`
                      : ''}
                  </h4>
                  <span className="text-xs text-[#006E2D] font-medium">
                    Confirmada em {formatDateShortBR(review.confirmedAt.slice(0, 10))}
                  </span>
                </div>
                <ul className="divide-y divide-[#C4C6CF]/40 text-xs">
                  {items.map((item) => {
                    const re = db.routineExercises.find(
                      (r) => r.id === item.routineExerciseId
                    );
                    const ex = re ? EXERCISE_MAP[re.exerciseId] : undefined;
                    if (!ex) return null;
                    return (
                      <li
                        key={item.id}
                        className="py-2 flex flex-wrap items-center justify-between gap-2"
                      >
                        <span className="font-medium text-[#1A1C1E]">{ex.name}</span>
                        <span className="text-[#43474E] tabular-nums">
                          {item.action === 'suspend'
                            ? 'Suspenso por relato de dor'
                            : `${item.previousTarget} → ${formatQuantityWithUnit(
                                ex.unit,
                                item.confirmedTarget
                              )}`}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};

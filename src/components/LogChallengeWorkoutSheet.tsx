import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2 } from 'lucide-react';
import { formatUnitLabel } from '../data/exerciseCatalog';
import { getDayPlanCategoryLabel } from '../data/workoutsAE';
import { Challenge, ChallengeDayPlan, ChallengeSession, DayOfWeek } from '../types/domain';
import { getDayOfWeek, getDayShort } from '../services/dateService';
import { useApp } from '../context/AppContext';
import { useChallenges } from '../context/ChallengeContext';
import {
  buildChallengeSessionResults,
  groupChallengeExercises,
  inferSessionRoutineName,
} from '../services/challengeScoring';
import { BottomSheet, Button, ErrorNotice, QuantityStepper } from './ui/Primitives';

interface LogChallengeWorkoutSheetProps {
  open: boolean;
  onClose: () => void;
  challenge: Challenge;
  editingSession?: ChallengeSession | null;
  lastRoutineName?: string | null;
}

export const LogChallengeWorkoutSheet: React.FC<LogChallengeWorkoutSheetProps> = ({
  open,
  onClose,
  challenge,
  editingSession,
  lastRoutineName,
}) => {
  const { todayISO } = useApp();
  const { logSharedWorkoutSession } = useChallenges();

  const weeklyPlan = challenge.sharedWorkout.weeklyPlan;
  const hasWeeklyPlan = Boolean(weeklyPlan && weeklyPlan.length > 0);

  const activeWeeklyDays = useMemo(
    () =>
      (weeklyPlan ?? []).filter(
        (d) => d.category !== 'descanso' && d.exercises.length > 0
      ),
    [weeklyPlan]
  );

  const workoutGroups = useMemo(
    () => groupChallengeExercises(challenge.sharedWorkout.exercises),
    [challenge.sharedWorkout.exercises]
  );
  const isMultiWorkout = !hasWeeklyPlan && workoutGroups.length > 1;

  const maxAllowedDate =
    todayISO < challenge.endDate ? todayISO : challenge.endDate;
  const defaultDate =
    editingSession?.date ??
    (todayISO >= challenge.startDate && todayISO <= challenge.endDate
      ? todayISO
      : challenge.endDate);

  const [selectedDayKey, setSelectedDayKey] = useState<DayOfWeek>('mon');
  const [selectedRoutineName, setSelectedRoutineName] = useState<string>(
    workoutGroups[0]?.name ?? 'Treino'
  );
  const [date, setDate] = useState(defaultDate);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const scheduledPlanForDate: ChallengeDayPlan | null = useMemo(() => {
    if (!hasWeeklyPlan || !weeklyPlan) return null;
    const dow = getDayOfWeek(date);
    return weeklyPlan.find((d) => d.day === dow) ?? null;
  }, [date, hasWeeklyPlan, weeklyPlan]);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setDate(defaultDate);

    if (hasWeeklyPlan && weeklyPlan) {
      const targetDow = getDayOfWeek(defaultDate);
      const exactDay = weeklyPlan.find(
        (d) => d.day === targetDow && d.category !== 'descanso' && d.exercises.length > 0
      );
      if (editingSession) {
        const matchByFocus = activeWeeklyDays.find(
          (d) => d.focus === editingSession.sessionFocus
        );
        setSelectedDayKey(
          matchByFocus?.day ?? exactDay?.day ?? activeWeeklyDays[0]?.day ?? 'mon'
        );
      } else {
        setSelectedDayKey(exactDay?.day ?? activeWeeklyDays[0]?.day ?? 'mon');
      }
    } else if (isMultiWorkout) {
      let initialRoutine = workoutGroups[0]?.name ?? 'Treino';
      if (editingSession) {
        const inferred = inferSessionRoutineName(editingSession);
        if (inferred && workoutGroups.some((g) => g.name === inferred)) {
          initialRoutine = inferred;
        } else {
          const matchingGroup = workoutGroups.find((g) =>
            editingSession.exercises.some((se) =>
              g.exercises.some((ge) => ge.exerciseId === se.exerciseId)
            )
          );
          if (matchingGroup) initialRoutine = matchingGroup.name;
        }
      } else if (lastRoutineName) {
        const lastIdx = workoutGroups.findIndex((g) => g.name === lastRoutineName);
        if (lastIdx >= 0) {
          initialRoutine = workoutGroups[(lastIdx + 1) % workoutGroups.length].name;
        }
      }
      setSelectedRoutineName(initialRoutine);
    }

    const initial: Record<string, number> = {};
    for (const ex of challenge.sharedWorkout.exercises) {
      const existingEx = editingSession?.exercises.find(
        (item) => item.exerciseId === ex.exerciseId
      );
      initial[ex.exerciseId] = existingEx ? existingEx.actualQuantity : 0;
    }
    if (editingSession) {
      for (const existingEx of editingSession.exercises) {
        initial[existingEx.exerciseId] = existingEx.actualQuantity;
      }
    }
    setQuantities(initial);
  }, [
    activeWeeklyDays,
    challenge.sharedWorkout.exercises,
    defaultDate,
    editingSession,
    hasWeeklyPlan,
    isMultiWorkout,
    lastRoutineName,
    open,
    weeklyPlan,
    workoutGroups,
  ]);

  // Automatically sync session selection when the user changes date on a weekly plan
  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (hasWeeklyPlan && weeklyPlan && !editingSession) {
      const dow = getDayOfWeek(nextDate);
      const exactDay = weeklyPlan.find(
        (d) => d.day === dow && d.category !== 'descanso' && d.exercises.length > 0
      );
      if (exactDay) {
        setSelectedDayKey(exactDay.day);
      }
    }
  };

  const selectedDayPlan: ChallengeDayPlan | null = useMemo(() => {
    if (!hasWeeklyPlan) return null;
    return (
      activeWeeklyDays.find((d) => d.day === selectedDayKey) ??
      activeWeeklyDays[0] ??
      null
    );
  }, [activeWeeklyDays, hasWeeklyPlan, selectedDayKey]);

  const activeExercises = useMemo(() => {
    if (hasWeeklyPlan && selectedDayPlan) {
      return selectedDayPlan.exercises;
    }
    if (!isMultiWorkout) return challenge.sharedWorkout.exercises;
    const found = workoutGroups.find((g) => g.name === selectedRoutineName);
    return found ? found.exercises : workoutGroups[0]?.exercises ?? [];
  }, [
    challenge.sharedWorkout.exercises,
    hasWeeklyPlan,
    isMultiWorkout,
    selectedDayPlan,
    selectedRoutineName,
    workoutGroups,
  ]);

  const preview = useMemo(
    () =>
      buildChallengeSessionResults(
        challenge.sharedWorkout,
        quantities,
        isMultiWorkout ? selectedRoutineName : undefined,
        hasWeeklyPlan && selectedDayPlan ? selectedDayPlan.exercises : undefined
      ),
    [
      challenge.sharedWorkout,
      hasWeeklyPlan,
      isMultiWorkout,
      quantities,
      selectedDayPlan,
      selectedRoutineName,
    ]
  );

  const handleSetAllTargets = () => {
    setQuantities((prev) => {
      const next = { ...prev };
      for (const ex of activeExercises) {
        next[ex.exerciseId] = ex.target;
      }
      return next;
    });
    setError(null);
  };

  const handleSave = async () => {
    setError(null);
    setSaving(true);
    const res = await logSharedWorkoutSession({
      challenge,
      date,
      quantitiesByExerciseId: quantities,
      editingSessionId: editingSession?.id,
      selectedRoutineName: isMultiWorkout ? selectedRoutineName : undefined,
      dayPlanExercises: selectedDayPlan?.exercises,
      sessionFocus: selectedDayPlan?.focus,
      sessionCategory:
        selectedDayPlan && selectedDayPlan.category !== 'descanso'
          ? selectedDayPlan.category
          : undefined,
    });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? 'Não foi possível salvar o treino.');
      return;
    }
    onClose();
  };

  const isScheduledRestDay = scheduledPlanForDate?.category === 'descanso';
  const isRecoveryOrMobility =
    selectedDayPlan?.category === 'recuperacao_ativa' ||
    selectedDayPlan?.category === 'mobilidade';

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={editingSession ? 'Editar sessão do desafio' : 'Registrar sessão'}
      subtitle={`${challenge.sharedWorkout.name} · Visível para os dois participantes.`}
    >
      <div className="space-y-5">
        {error && <ErrorNotice message={error} />}

        {hasWeeklyPlan && activeWeeklyDays.length > 0 && (
          <div className="space-y-2">
            <label
              htmlFor="challenge-day-plan-select"
              className="text-xs font-semibold uppercase tracking-wide text-[#43474E]"
            >
              Sessão da agenda semanal
            </label>
            <select
              id="challenge-day-plan-select"
              value={selectedDayPlan?.day ?? selectedDayKey}
              onChange={(e) => {
                setSelectedDayKey(e.target.value as DayOfWeek);
                setError(null);
              }}
              className="w-full min-h-[44px] px-3 rounded-[10px] border border-[#C4C6CF] bg-white text-sm font-medium text-[#1A1C1E] focus:outline-none focus:border-blue-500"
            >
              {activeWeeklyDays.map((d) => (
                <option key={d.day} value={d.day}>
                  {getDayShort(d.day)} · {d.focus} ({getDayPlanCategoryLabel(d.category)})
                </option>
              ))}
            </select>
            {isScheduledRestDay && (
              <p className="text-xs text-[#783F00] bg-[#FFF8EB] border border-[#F0D39A] rounded-[9px] px-3 py-2 leading-relaxed">
                Esta data está marcada como descanso na agenda. Se preferir treinar ou
                adiantar outra sessão hoje, escolha acima normalmente.
              </p>
            )}
            {!isScheduledRestDay && isRecoveryOrMobility && (
              <p className="text-xs text-[#006E2D] bg-[#F0FDF4] border border-[#006E2D]/20 rounded-[9px] px-3 py-2 leading-relaxed">
                Sessão leve de {getDayPlanCategoryLabel(selectedDayPlan.category).toLowerCase()}:
                conta normalmente para constância e sequência.
              </p>
            )}
          </div>
        )}

        {isMultiWorkout && (
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
              Qual treino você fez?
            </label>
            <div className="flex flex-wrap gap-1.5 p-1 rounded-[12px] bg-[#EEEDF1]">
              {workoutGroups.map((group) => {
                const active = selectedRoutineName === group.name;
                return (
                  <button
                    key={group.name}
                    type="button"
                    onClick={() => {
                      setSelectedRoutineName(group.name);
                      setError(null);
                    }}
                    aria-pressed={active}
                    className={`flex-1 min-w-[100px] min-h-[42px] px-3 rounded-[9px] text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-blue-600 shadow-sm'
                        : 'text-[#43474E] hover:text-[#1A1C1E]'
                    }`}
                  >
                    {group.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-end justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            <label
              htmlFor="challenge-session-date"
              className="text-xs font-semibold uppercase tracking-wide text-[#43474E]"
            >
              Data
            </label>
            <input
              id="challenge-session-date"
              type="date"
              min={challenge.startDate}
              max={maxAllowedDate}
              value={date}
              onChange={(e) => handleDateChange(e.target.value)}
              className="min-h-[44px] px-3 rounded-[10px] border border-[#C4C6CF] bg-white text-sm text-[#1A1C1E]"
            />
          </div>

          <button
            type="button"
            onClick={handleSetAllTargets}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-3 text-sm font-semibold text-blue-600 hover:bg-blue-50 rounded-[10px] cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>Preencher com metas</span>
          </button>
        </div>

        <p className="text-xs text-[#43474E] leading-relaxed">
          Você pode reduzir as repetições ou encerrar a sessão quando precisar, sem
          penalidade.
        </p>

        <div className="space-y-3">
          {activeExercises.map((ex) => {
            const val = quantities[ex.exerciseId] ?? 0;
            const met = val >= ex.target;
            return (
              <div
                key={ex.exerciseId}
                className="rounded-[12px] border border-[#C4C6CF]/70 p-3.5 bg-[#FAF9FC] space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#1A1C1E]">{ex.name}</p>
                    <p className="text-xs text-[#43474E] mt-0.5 tabular-nums">
                      Meta: {ex.target} {formatUnitLabel(ex.unit, ex.target)} ·{' '}
                      {ex.suggestedSets}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantities((prev) => ({
                        ...prev,
                        [ex.exerciseId]: met ? 0 : ex.target,
                      }))
                    }
                    className={`min-h-[36px] px-2.5 rounded-[8px] text-xs font-semibold border cursor-pointer transition-colors shrink-0 ${
                      met
                        ? 'bg-[#DCFCE7] text-[#006E2D] border-[#006E2D]/20'
                        : 'bg-white text-blue-600 border-[#C4C6CF] hover:bg-blue-50'
                    }`}
                  >
                    {met ? 'Meta batida' : 'Bateu meta'}
                  </button>
                </div>

                <QuantityStepper
                  value={val}
                  onChange={(next) =>
                    setQuantities((prev) => ({ ...prev, [ex.exerciseId]: next }))
                  }
                  min={0}
                  max={10000}
                  step={ex.unit === 'seconds' ? 5 : 1}
                  unitLabel={ex.unit === 'seconds' ? 'seg' : 'reps'}
                />
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#C4C6CF]/50 text-sm">
          <span className="text-[#43474E]">
            {preview.hasAnyPositive
              ? preview.status === 'completed'
                ? 'Sessão concluída'
                : 'Sessão parcial'
              : 'Preencha ao menos 1 exercício'}
          </span>
          <span className="font-bold text-[#1A1C1E] tabular-nums">
            +{preview.pointsEarned} pts
          </span>
        </div>

        <Button
          fullWidth
          disabled={saving || !preview.hasAnyPositive}
          onClick={() => void handleSave()}
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{editingSession ? 'Salvar alterações' : 'Salvar sessão'}</span>
        </Button>
      </div>
    </BottomSheet>
  );
};

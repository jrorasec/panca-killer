import React, { useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import {
  buildClassicABDraftRoutines,
  buildWeeklyPlanForIndividualTemplate,
  INDIVIDUAL_TEMPLATES,
  IndividualDraftRoutine,
  IndividualTemplateId,
  weeklyPlanToIndividualRoutines,
} from '../data/individualTemplates';
import {
  getAlternativeGroupForExercise,
  getDayPlanCategoryLabel,
  toChallengeExerciseConfig,
} from '../data/workoutsAE';
import { EXERCISE_MAP, formatQuantityWithUnit } from '../data/exerciseCatalog';
import { analyzeWeeklyPlanMuscleBalance } from '../services/muscleBalance';
import { getDayShort } from '../services/dateService';
import { ChallengeDayPlan, DayOfWeek } from '../types/domain';
import { MuscleBalanceCard } from './MuscleBalanceCard';
import { BottomSheet, Button } from './ui/Primitives';

interface IndividualTemplateSheetProps {
  open: boolean;
  onClose: () => void;
  currentDays: DayOfWeek[];
  onApply: (
    availableDays: DayOfWeek[],
    routines: IndividualDraftRoutine[],
    templateTitle: string
  ) => void;
}

export const IndividualTemplateSheet: React.FC<IndividualTemplateSheetProps> = ({
  open,
  onClose,
  currentDays,
  onApply,
}) => {
  const [selectedId, setSelectedId] = useState<IndividualTemplateId>('D');
  const [includeRecovery, setIncludeRecovery] = useState(true);
  const [weeklyPlan, setWeeklyPlan] = useState<ChallengeDayPlan[]>(() =>
    buildWeeklyPlanForIndividualTemplate('D', true)
  );
  const [expandedDay, setExpandedDay] = useState<DayOfWeek | null>('mon');

  const selectedMeta =
    INDIVIDUAL_TEMPLATES.find((t) => t.id === selectedId) ?? INDIVIDUAL_TEMPLATES[0];

  const handleSelectTemplate = (id: IndividualTemplateId, recovery = includeRecovery) => {
    setSelectedId(id);
    const nextPlan = buildWeeklyPlanForIndividualTemplate(id, recovery);
    setWeeklyPlan(nextPlan);
    const firstActive = nextPlan.find((d) => d.category !== 'descanso');
    setExpandedDay(firstActive?.day ?? null);
  };

  const handleToggleRecovery = (nextVal: boolean) => {
    setIncludeRecovery(nextVal);
    setWeeklyPlan(buildWeeklyPlanForIndividualTemplate(selectedId, nextVal));
  };

  const handleSwapExercise = (
    day: DayOfWeek,
    exIndex: number,
    nextExerciseId: string
  ) => {
    setWeeklyPlan((prev) =>
      prev.map((d) => {
        if (d.day !== day) return d;
        const currentEx = d.exercises[exIndex];
        if (!currentEx || currentEx.exerciseId === nextExerciseId) return d;
        const replacement = toChallengeExerciseConfig(
          nextExerciseId,
          currentEx.routineName,
          undefined,
          currentEx.routineId
        );
        if (!replacement) return d;
        const nextExercises = [...d.exercises];
        nextExercises[exIndex] = replacement;
        return { ...d, exercises: nextExercises };
      })
    );
  };

  const muscleBalance = useMemo(
    () => analyzeWeeklyPlanMuscleBalance(weeklyPlan),
    [weeklyPlan]
  );

  const activeDaysCount = useMemo(
    () => weeklyPlan.filter((d) => d.category !== 'descanso').length,
    [weeklyPlan]
  );

  const handleConfirm = () => {
    if (selectedId === 'AB_CLASSIC') {
      const days = currentDays.length > 0 ? currentDays : (['mon', 'wed', 'fri'] as DayOfWeek[]);
      onApply(days, buildClassicABDraftRoutines(), selectedMeta.title);
      onClose();
      return;
    }

    const { availableDays, routines } = weeklyPlanToIndividualRoutines(
      weeklyPlan,
      selectedId
    );
    if (availableDays.length === 0 || routines.length === 0) return;
    onApply(availableDays, routines, selectedMeta.title);
    onClose();
  };

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Trocar modelo de treino"
      subtitle="A mudança vale de hoje em diante e preserva todo o seu histórico."
    >
      <div className="space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
            Escolha um programa
          </p>
          <div className="grid grid-cols-1 gap-2">
            {INDIVIDUAL_TEMPLATES.map((tpl) => {
              const selected = selectedId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.id)}
                  aria-pressed={selected}
                  className={`w-full min-h-[56px] p-3.5 rounded-[12px] border text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    selected
                      ? 'border-blue-500 bg-blue-50/70'
                      : 'border-[#C4C6CF]/70 bg-white hover:bg-[#F4F3F7]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-semibold text-[#1A1C1E]">
                        {tpl.title}
                      </span>
                      <span className="text-[11px] font-medium text-[#43474E]">
                        · {tpl.badge} · {tpl.durationLabel}
                      </span>
                    </div>
                    <p className="text-xs text-[#43474E] mt-0.5 leading-relaxed">
                      {tpl.subtitle}
                    </p>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                      selected
                        ? 'border-blue-500 bg-blue-500 text-white'
                        : 'border-[#C4C6CF] bg-white'
                    }`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {selectedMeta.hasRecoveryOption && (
          <label className="flex items-start gap-3 p-3.5 rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/60 cursor-pointer">
            <input
              type="checkbox"
              checked={includeRecovery}
              onChange={(e) => handleToggleRecovery(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-blue-500 cursor-pointer"
            />
            <span className="text-xs text-[#1A1C1E] leading-relaxed">
              Incluir dias de <strong>recuperação ativa e mobilidade</strong> nos intervalos
              entre os dias de fortalecimento.
            </span>
          </label>
        )}

        {selectedMeta.isAE && (
          <>
            <MuscleBalanceCard
              balance={muscleBalance}
              sessionsPerWeek={activeDaysCount}
              variant="embedded"
              mode="weekly_plan"
            />

            <div className="space-y-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
                Agenda semanal prevista ({activeDaysCount} dias ativos)
              </p>
              <div className="space-y-2">
                {weeklyPlan.map((dayPlan) => {
                  const isRest = dayPlan.category === 'descanso';
                  const isExpanded = expandedDay === dayPlan.day && !isRest;
                  return (
                    <div
                      key={dayPlan.day}
                      className="rounded-[12px] border border-[#C4C6CF]/60 bg-white overflow-hidden"
                    >
                      <button
                        type="button"
                        disabled={isRest}
                        onClick={() =>
                          setExpandedDay((prev) =>
                            prev === dayPlan.day ? null : dayPlan.day
                          )
                        }
                        className={`w-full min-h-[48px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left ${
                          isRest ? 'opacity-65 cursor-default' : 'cursor-pointer hover:bg-[#FAF9FC]'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#1A1C1E] uppercase mr-2">
                            {getDayShort(dayPlan.day)}
                          </span>
                          <span className="text-sm font-medium text-[#1A1C1E]">
                            {dayPlan.focus}
                          </span>
                          {!isRest && (
                            <span className="text-xs text-[#43474E] ml-2">
                              · {getDayPlanCategoryLabel(dayPlan.category)}
                            </span>
                          )}
                        </div>
                        {!isRest &&
                          (isExpanded ? (
                            <ChevronUp className="w-4 h-4 text-[#43474E] shrink-0" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#43474E] shrink-0" />
                          ))}
                      </button>

                      {isExpanded && (
                        <div className="px-3.5 pb-3 pt-1 border-t border-[#C4C6CF]/40 space-y-2.5 bg-[#FAF9FC]">
                          {dayPlan.exercises.map((ex, exIdx) => {
                            const altGroup = getAlternativeGroupForExercise(ex.exerciseId);
                            const meta = EXERCISE_MAP[ex.exerciseId];
                            return (
                              <div key={`${dayPlan.day}-${ex.exerciseId}-${exIdx}`} className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="font-semibold text-[#1A1C1E]">
                                    {ex.name}
                                  </span>
                                  <span className="text-[#43474E] tabular-nums shrink-0">
                                    {formatQuantityWithUnit(ex.unit, ex.target)}
                                  </span>
                                </div>
                                {meta && (
                                  <p className="text-[11px] text-[#43474E]">
                                    {meta.muscleGroup}
                                  </p>
                                )}
                                {altGroup && altGroup.options.length > 1 && (
                                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                                    {altGroup.options.map((optId) => {
                                      const optEx = EXERCISE_MAP[optId];
                                      if (!optEx) return null;
                                      const isCurrent = optId === ex.exerciseId;
                                      return (
                                        <button
                                          key={optId}
                                          type="button"
                                          onClick={() =>
                                            handleSwapExercise(dayPlan.day, exIdx, optId)
                                          }
                                          className={`min-h-[32px] px-2.5 rounded-[8px] border text-[11px] font-medium cursor-pointer transition-colors ${
                                            isCurrent
                                              ? 'border-blue-500 bg-blue-50 text-blue-700'
                                              : 'border-[#C4C6CF]/70 bg-white text-[#43474E] hover:bg-[#F4F3F7]'
                                          }`}
                                        >
                                          {optEx.name}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <p className="text-xs text-[#43474E] bg-[#F4F3F7] rounded-[12px] p-3.5 leading-relaxed">
              Você pode reduzir as repetições ou encerrar a sessão quando precisar, sem penalidade.
            </p>
          </>
        )}

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <Button variant="secondary" fullWidth onClick={onClose}>
            Cancelar
          </Button>
          <Button fullWidth onClick={handleConfirm}>
            <Check className="w-4 h-4" />
            <span>Aplicar modelo</span>
          </Button>
        </div>
      </div>
    </BottomSheet>
  );
};

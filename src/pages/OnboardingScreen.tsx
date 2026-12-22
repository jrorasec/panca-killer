import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Check,
  HelpCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  EXERCISE_CATALOG,
  EXERCISE_MAP,
  formatQuantityWithUnit,
} from '../data/exerciseCatalog';
import {
  buildClassicABDraftRoutines,
  buildWeeklyPlanForIndividualTemplate,
  getRoutineCategoryLabel,
  INDIVIDUAL_TEMPLATES,
  IndividualDraftRoutine,
  IndividualTemplateId,
  weeklyPlanToIndividualRoutines,
} from '../data/individualTemplates';
import {
  getAlternativeGroupForExercise,
  toChallengeExerciseConfig,
} from '../data/workoutsAE';
import { OnboardingDraftRoutineItem, useApp } from '../context/AppContext';
import {
  ALL_DAYS,
  getDayShort,
  hasConsecutiveDays,
} from '../services/dateService';
import { analyzeWeeklyPlanMuscleBalance } from '../services/muscleBalance';
import { ChallengeDayPlan, DayOfWeek } from '../types/domain';
import { ExerciseIllustration } from '../components/ExerciseIllustration';
import { MuscleBalanceCard } from '../components/MuscleBalanceCard';
import {
  BottomSheet,
  Button,
  DaySelector,
  QuantityStepper,
  StepIndicator,
} from '../components/ui/Primitives';
import { ExerciseDetailsContent } from '../components/ExerciseDetailsSheet';

export const OnboardingScreen: React.FC = () => {
  const { completeOnboarding, signOut } = useApp();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<IndividualTemplateId>('D');
  const [includeRecovery, setIncludeRecovery] = useState(true);

  const initialBuild = useMemo(() => {
    const plan = buildWeeklyPlanForIndividualTemplate('D', true);
    return weeklyPlanToIndividualRoutines(plan, 'D');
  }, []);

  const [availableDays, setAvailableDays] = useState<DayOfWeek[]>(
    () => initialBuild.availableDays
  );
  const [draftRoutines, setDraftRoutines] = useState<IndividualDraftRoutine[]>(
    () => initialBuild.routines
  );

  const [detailExerciseId, setDetailExerciseId] = useState<string | null>(null);
  const [pickerContext, setPickerContext] = useState<{
    routineKey: string;
    replaceIndex?: number;
  } | null>(null);

  const selectedMeta =
    INDIVIDUAL_TEMPLATES.find((t) => t.id === selectedTemplateId) ??
    INDIVIDUAL_TEMPLATES[0];

  const applyTemplateChoice = (
    templateId: IndividualTemplateId,
    recovery = includeRecovery
  ) => {
    setSelectedTemplateId(templateId);
    if (templateId === 'AB_CLASSIC') {
      setAvailableDays(['mon', 'wed', 'fri']);
      setDraftRoutines(buildClassicABDraftRoutines());
      return;
    }
    const plan = buildWeeklyPlanForIndividualTemplate(templateId, recovery);
    const built = weeklyPlanToIndividualRoutines(plan, templateId);
    setAvailableDays(built.availableDays);
    setDraftRoutines(built.routines);
  };

  const handleToggleRecovery = (nextVal: boolean) => {
    setIncludeRecovery(nextVal);
    applyTemplateChoice(selectedTemplateId, nextVal);
  };

  const toggleDay = (day: DayOfWeek) => {
    setAvailableDays((prev) => {
      if (prev.includes(day)) {
        return prev.filter((d) => d !== day);
      }
      const order = ALL_DAYS.map((d) => d.id);
      return [...prev, day].sort((a, b) => order.indexOf(a) - order.indexOf(b));
    });
  };

  const muscleBalancePlan: ChallengeDayPlan[] = useMemo(() => {
    if (!selectedMeta.isAE) return [];
    const byDay = new Map<DayOfWeek, IndividualDraftRoutine>();
    for (const r of draftRoutines) {
      if (r.dayOfWeek) byDay.set(r.dayOfWeek, r);
    }
    return ALL_DAYS.map((d) => {
      const match = byDay.get(d.id);
      if (!match || !availableDays.includes(d.id)) {
        return {
          day: d.id,
          type: 'descanso' as const,
          focus: 'Descanso',
          category: 'descanso' as const,
          exercises: [],
        };
      }
      return {
        day: d.id,
        type: 'custom' as const,
        focus: match.name,
        category: match.category ?? 'fortalecimento',
        exercises: match.items
          .map((it) =>
            toChallengeExerciseConfig(it.exerciseId, match.name, it.initialTarget, match.code)
          )
          .filter((x): x is NonNullable<typeof x> => x !== null),
      };
    });
  }, [availableDays, draftRoutines, selectedMeta.isAE]);

  const muscleBalance = useMemo(
    () => analyzeWeeklyPlanMuscleBalance(muscleBalancePlan),
    [muscleBalancePlan]
  );

  const handleSelectCatalogExercise = (exerciseId: string) => {
    if (!pickerContext) return;
    const ex = EXERCISE_MAP[exerciseId];
    if (!ex) return;

    const newItem: OnboardingDraftRoutineItem = {
      exerciseId: ex.id,
      initialTarget: ex.defaultTarget,
      weeklyIncrement: selectedMeta.isAE ? 0 : ex.defaultIncrement,
      suggestedSets: ex.defaultSets,
      suggestedRest: ex.defaultRest,
    };

    setDraftRoutines((prev) =>
      prev.map((rt) => {
        if (rt.key !== pickerContext.routineKey) return rt;
        if (pickerContext.replaceIndex !== undefined) {
          return {
            ...rt,
            items: rt.items.map((it, idx) =>
              idx === pickerContext.replaceIndex ? newItem : it
            ),
          };
        }
        if (rt.items.some((it) => it.exerciseId === ex.id)) return rt;
        return { ...rt, items: [...rt.items, newItem] };
      })
    );
    setPickerContext(null);
  };

  const handleSwapOfficialAlternative = (
    routineKey: string,
    index: number,
    nextExerciseId: string
  ) => {
    const ex = EXERCISE_MAP[nextExerciseId];
    if (!ex) return;
    setDraftRoutines((prev) =>
      prev.map((rt) => {
        if (rt.key !== routineKey) return rt;
        return {
          ...rt,
          items: rt.items.map((it, idx) =>
            idx === index
              ? {
                  exerciseId: ex.id,
                  initialTarget: ex.defaultTarget,
                  weeklyIncrement: 0,
                  suggestedSets: ex.defaultSets,
                  suggestedRest: ex.defaultRest,
                }
              : it
          ),
        };
      })
    );
  };

  const removeRoutineItem = (routineKey: string, index: number) => {
    setDraftRoutines((prev) =>
      prev.map((rt) =>
        rt.key === routineKey
          ? { ...rt, items: rt.items.filter((_, idx) => idx !== index) }
          : rt
      )
    );
  };

  const updateDraftItem = (
    routineKey: string,
    index: number,
    patch: Partial<OnboardingDraftRoutineItem>
  ) => {
    setDraftRoutines((prev) =>
      prev.map((rt) =>
        rt.key === routineKey
          ? {
              ...rt,
              items: rt.items.map((it, idx) =>
                idx === index ? { ...it, ...patch } : it
              ),
            }
          : rt
      )
    );
  };

  const consecutiveWarning = !selectedMeta.isAE && hasConsecutiveDays(availableDays);
  const canProceedStep1 = availableDays.length > 0 && draftRoutines.length > 0;
  const canProceedStep2 = draftRoutines.every((rt) => rt.items.length > 0);

  const handleFinish = () => {
    if (!canProceedStep1 || !canProceedStep2) return;
    if (selectedTemplateId === 'AB_CLASSIC') {
      completeOnboarding({
        availableDays,
        routineAItems: draftRoutines[0]?.items ?? [],
        routineBItems: draftRoutines[1]?.items ?? [],
      });
      return;
    }
    completeOnboarding({
      availableDays,
      routineAItems: [],
      routineBItems: [],
      customRoutines: draftRoutines,
    });
  };

  const pickerRoutine = pickerContext
    ? draftRoutines.find((r) => r.key === pickerContext.routineKey)
    : undefined;

  return (
    <div className="min-h-screen bg-[#FAF9FC] flex flex-col">
      <header className="bg-white border-b border-[#C4C6CF]/60 px-4 sm:px-8 py-4">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-4">
          <span className="text-lg font-bold text-[#1A1C1E]">
            Pança Killer
          </span>
          <button
            type="button"
            onClick={signOut}
            className="text-xs font-medium text-[#43474E] hover:text-[#1A1C1E] min-h-[44px] px-2 cursor-pointer"
          >
            Sair
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-10 space-y-6">
        <StepIndicator
          currentStep={step}
          totalSteps={3}
          labels={[
            'Modelo e dias',
            'Programa sugerido',
            'Metas iniciais',
          ]}
        />

        {step === 1 && (
          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-7 space-y-6">
            <div>
              <h1 className="text-2xl font-semibold text-[#1A1C1E]">
                Escolha seu programa de treino
              </h1>
              <p className="text-sm text-[#43474E] mt-1.5 leading-relaxed">
                Comece com um dos treinos oficiais A–E (com mobilidade e recuperação ativa)
                ou com o modelo clássico alternado A/B.
              </p>
            </div>

            <div className="space-y-2.5">
              {INDIVIDUAL_TEMPLATES.map((tpl) => {
                const selected = selectedTemplateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplateChoice(tpl.id)}
                    aria-pressed={selected}
                    className={`w-full min-h-[58px] p-3.5 rounded-[12px] border text-left transition-colors cursor-pointer flex items-start justify-between gap-3 ${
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
                        <span className="text-xs text-[#43474E]">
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

            {selectedMeta.hasRecoveryOption && (
              <label className="flex items-start gap-3 p-3.5 rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/60 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeRecovery}
                  onChange={(e) => handleToggleRecovery(e.target.checked)}
                  className="mt-0.5 w-4 h-4 accent-blue-500 cursor-pointer"
                />
                <span className="text-xs text-[#1A1C1E] leading-relaxed">
                  Incluir dias de <strong>recuperação ativa e mobilidade</strong> nos
                  intervalos entre os treinos de fortalecimento.
                </span>
              </label>
            )}

            <div className="space-y-3 pt-2 border-t border-[#C4C6CF]/50">
              <div>
                <h2 className="text-base font-semibold text-[#1A1C1E]">
                  Dias ativos da semana
                </h2>
                <p className="text-xs text-[#43474E] mt-0.5">
                  {selectedMeta.isAE
                    ? 'Os dias do modelo selecionado já vêm marcados. Você pode ajustar se preferir descansar em algum dia.'
                    : 'Sugerimos três dias intercalados para favorecer a recuperação.'}
                </p>
              </div>
              <DaySelector selectedDays={availableDays} onToggleDay={toggleDay} />
            </div>

            {selectedMeta.isAE && (
              <MuscleBalanceCard
                balance={muscleBalance}
                sessionsPerWeek={availableDays.length}
                variant="embedded"
                mode="weekly_plan"
              />
            )}

            {consecutiveWarning && (
              <div
                role="status"
                className="rounded-[12px] bg-[#FEF3C7] border border-[#904D00]/20 p-4 flex items-start gap-3 text-sm text-[#2F1500]"
              >
                <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-[#904D00]" />
                <div>
                  <p className="font-semibold">Atenção à recuperação</p>
                  <p className="mt-0.5 leading-relaxed">
                    Sua seleção inclui dias consecutivos de treino. Observe sinais de
                    fadiga muscular entre as sessões.
                  </p>
                </div>
              </div>
            )}

            {!canProceedStep1 && (
              <p className="text-xs text-[#BF0715]">
                Selecione pelo menos um dia da semana para continuar.
              </p>
            )}

            <div className="pt-2">
              <Button fullWidth disabled={!canProceedStep1} onClick={() => setStep(2)}>
                <span>Avançar para exercícios</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="space-y-5">
            <div className="pt-1">
              <h1 className="text-xl font-semibold text-[#1A1C1E]">
                {selectedMeta.title}
              </h1>
              <p className="text-sm text-[#43474E] mt-1">
                Revise os exercícios de cada sessão. Você pode trocar por alternativas
                oficiais ou ajustar livremente.
              </p>
            </div>

            {draftRoutines.map((rt) => {
              const catLabel = getRoutineCategoryLabel(rt.category);
              return (
                <div
                  key={rt.key}
                  className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-[#1A1C1E]">{rt.name}</h2>
                      <p className="text-xs text-[#43474E]">
                        {rt.dayOfWeek ? `${getDayShort(rt.dayOfWeek)} · ` : ''}
                        {catLabel ? `${catLabel} · ` : ''}
                        {rt.items.length} exercício{rt.items.length === 1 ? '' : 's'}
                      </p>
                    </div>
                    <Button
                      variant="secondary"
                      className="w-full sm:w-auto"
                      onClick={() => setPickerContext({ routineKey: rt.key })}
                    >
                      <Plus className="w-4 h-4" />
                      <span>Adicionar exercício</span>
                    </Button>
                  </div>

                  {rt.items.length === 0 ? (
                    <p className="text-sm text-[#BF0715] bg-[#FEE2E2] rounded-[12px] p-3">
                      Adicione pelo menos um exercício a {rt.name} para prosseguir.
                    </p>
                  ) : (
                    <ul className="space-y-3">
                      {rt.items.map((item, idx) => {
                        const ex = EXERCISE_MAP[item.exerciseId];
                        if (!ex) return null;
                        const altGroup = selectedMeta.isAE
                          ? getAlternativeGroupForExercise(ex.id)
                          : null;
                        return (
                          <li
                            key={`${rt.key}-${item.exerciseId}-${idx}`}
                            className="rounded-[12px] border border-[#C4C6CF]/60 bg-white overflow-hidden grid grid-cols-[88px_minmax(0,1fr)] sm:grid-cols-[104px_minmax(0,1fr)] items-stretch"
                          >
                            <div className="self-stretch bg-[#F4F3F7] border-r border-[#C4C6CF]/50 flex items-center justify-center p-2.5">
                              <ExerciseIllustration
                                exerciseId={ex.id}
                                pose="thumb"
                                unstyled
                                className="w-full max-w-[76px] aspect-square"
                              />
                            </div>

                            <div className="min-w-0 p-3.5 flex flex-col justify-between gap-2.5">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#1A1C1E] leading-snug">
                                  {ex.name}
                                </p>
                                <p className="text-xs font-medium text-[#1A1C1E] tabular-nums mt-0.5">
                                  {formatQuantityWithUnit(ex.unit, item.initialTarget)}
                                  {item.suggestedSets ? ` · ${item.suggestedSets}` : ''}
                                </p>
                                <p className="text-xs text-[#43474E] mt-0.5 leading-relaxed">
                                  {ex.muscleGroup}
                                  {ex.isUnilateral ? ` · ${ex.measurementConvention}` : ''}
                                </p>

                                {altGroup && altGroup.options.length > 1 && (
                                  <div className="flex flex-wrap gap-1.5 mt-2">
                                    {altGroup.options.map((optId) => {
                                      const optEx = EXERCISE_MAP[optId];
                                      if (!optEx) return null;
                                      const isCurrent = optId === ex.id;
                                      return (
                                        <button
                                          key={optId}
                                          type="button"
                                          onClick={() =>
                                            handleSwapOfficialAlternative(
                                              rt.key,
                                              idx,
                                              optId
                                            )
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

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setDetailExerciseId(ex.id)}
                                  aria-label={`Ver instruções de ${ex.name}`}
                                  className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center bg-blue-50 text-blue-600 hover:bg-blue-100 transition-colors cursor-pointer"
                                >
                                  <HelpCircle className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPickerContext({
                                      routineKey: rt.key,
                                      replaceIndex: idx,
                                    })
                                  }
                                  aria-label={`Substituir ${ex.name}`}
                                  className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center bg-[#F4F3F7] text-[#43474E] hover:bg-[#EEEDF1] transition-colors cursor-pointer"
                                >
                                  <ArrowLeftRight className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeRoutineItem(rt.key, idx)}
                                  disabled={rt.items.length <= 1}
                                  aria-label={`Remover ${ex.name}`}
                                  className="min-h-[44px] min-w-[44px] rounded-[10px] flex items-center justify-center bg-[#FEE2E2]/70 text-[#BF0715] hover:bg-[#FEE2E2] disabled:opacity-35 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              );
            })}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
              <Button variant="secondary" fullWidth onClick={() => setStep(1)}>
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </Button>
              <Button fullWidth disabled={!canProceedStep2} onClick={() => setStep(3)}>
                <span>Avançar</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </section>
        )}

        {step === 3 && (
          <section className="space-y-5">
            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-7 space-y-2">
              <h1 className="text-2xl font-semibold text-[#1A1C1E]">
                Metas iniciais
              </h1>
              <p className="text-sm text-[#43474E] leading-relaxed">
                Defina a quantidade inicial de cada exercício. Você poderá ajustar depois
                a qualquer momento.
              </p>
              {selectedMeta.isAE && (
                <p className="text-xs text-[#43474E] bg-[#F4F3F7] rounded-[10px] p-3">
                  Você pode reduzir as repetições ou encerrar a sessão quando precisar,
                  sem penalidade.
                </p>
              )}
            </div>

            {draftRoutines.map((rt) => (
              <div
                key={rt.key}
                className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-5"
              >
                <h2 className="text-lg font-semibold text-[#1A1C1E]">
                  {rt.dayOfWeek ? `${getDayShort(rt.dayOfWeek)} · ` : ''}
                  {rt.name}
                </h2>
                <div className="space-y-5 divide-y divide-[#C4C6CF]/40">
                  {rt.items.map((item, idx) => {
                    const ex = EXERCISE_MAP[item.exerciseId];
                    if (!ex) return null;
                    const unitWord = ex.unit === 'reps' ? 'reps' : 'seg';
                    const stepSize = ex.unit === 'seconds' ? 5 : 1;

                    return (
                      <div
                        key={`${rt.key}-${item.exerciseId}-${idx}`}
                        className={idx > 0 ? 'pt-5 space-y-3' : 'space-y-3'}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold text-[#1A1C1E]">
                              {ex.name}
                            </p>
                            <p className="text-xs text-[#43474E]">
                              Divisão sugerida: {item.suggestedSets}
                            </p>
                          </div>
                          <span className="text-xs font-semibold text-[#1A1C1E] tabular-nums">
                            {formatQuantityWithUnit(ex.unit, item.initialTarget)}
                          </span>
                        </div>

                        <div>
                          <label className="block text-xs font-medium text-[#43474E] mb-1">
                            Meta inicial
                          </label>
                          <QuantityStepper
                            value={item.initialTarget}
                            min={1}
                            max={200}
                            step={stepSize}
                            unitLabel={unitWord}
                            onChange={(val) =>
                              updateDraftItem(rt.key, idx, { initialTarget: val })
                            }
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-2">
              <Button variant="secondary" fullWidth onClick={() => setStep(2)}>
                <ArrowLeft className="w-4 h-4" />
                <span>Voltar</span>
              </Button>
              <Button fullWidth onClick={handleFinish}>
                <Check className="w-4 h-4" />
                <span>Criar meu programa</span>
              </Button>
            </div>
          </section>
        )}
      </main>

      <BottomSheet
        open={Boolean(pickerContext)}
        onClose={() => setPickerContext(null)}
        title={
          pickerContext?.replaceIndex !== undefined
            ? `Substituir exercício em ${pickerRoutine?.name ?? 'rotina'}`
            : `Incluir exercício em ${pickerRoutine?.name ?? 'rotina'}`
        }
        subtitle="Catálogo completo de peso corporal, mobilidade e movimento leve"
      >
        <ul className="divide-y divide-[#C4C6CF]/40">
          {EXERCISE_CATALOG.map((ex) => {
            const currentList = pickerRoutine?.items ?? [];
            const alreadyInRoutine = currentList.some(
              (it, i) =>
                it.exerciseId === ex.id && i !== pickerContext?.replaceIndex
            );
            return (
              <li
                key={ex.id}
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
                    <p className="text-xs text-[#43474E]">
                      {ex.muscleGroup} ·{' '}
                      {formatQuantityWithUnit(ex.unit, ex.defaultTarget)}
                    </p>
                  </div>
                </div>
                <Button
                  variant={alreadyInRoutine ? 'ghost' : 'secondary'}
                  disabled={alreadyInRoutine}
                  onClick={() => handleSelectCatalogExercise(ex.id)}
                >
                  {alreadyInRoutine ? 'Já incluído' : 'Selecionar'}
                </Button>
              </li>
            );
          })}
        </ul>
      </BottomSheet>

      <BottomSheet
        open={Boolean(detailExerciseId)}
        onClose={() => setDetailExerciseId(null)}
        title={
          detailExerciseId
            ? EXERCISE_MAP[detailExerciseId]?.name ?? 'Detalhes do exercício'
            : ''
        }
        subtitle={
          detailExerciseId
            ? EXERCISE_MAP[detailExerciseId]?.muscleGroup
            : undefined
        }
      >
        {detailExerciseId && (
          <ExerciseDetailsContent exerciseId={detailExerciseId} />
        )}
      </BottomSheet>
    </div>
  );
};

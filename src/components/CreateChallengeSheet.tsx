import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Link2,
  Loader2,
  Mail,
  Share2,
} from 'lucide-react';
import {
  buildBalancedABCWeeklyPlan,
  buildDayPlan,
  buildWeeklyPlanFromTemplate,
  DAY_PLAN_OPTIONS,
  getAlternativeGroupForExercise,
  getDayPlanCategoryLabel,
  summarizeUniqueExercisesFromWeeklyPlan,
  toChallengeExerciseConfig,
  WORKOUT_AE_EXERCISE_MAP,
} from '../data/workoutsAE';
import {
  ChallengeDayPlan,
  ChallengeDayPlanType,
  ChallengeInviteMethod,
  ChallengePeriodType,
  DayOfWeek,
  SharedWorkout,
} from '../types/domain';
import { getDayShort } from '../services/dateService';
import {
  buildInviteShareUrl,
  useChallenges,
} from '../context/ChallengeContext';
import { useApp } from '../context/AppContext';
import { analyzeWeeklyPlanMuscleBalance } from '../services/muscleBalance';
import { MuscleBalanceCard } from './MuscleBalanceCard';
import { BottomSheet, Button, ErrorNotice } from './ui/Primitives';

export interface ChallengePreset {
  periodType?: ChallengePeriodType;
  sharedWorkout?: SharedWorkout;
  opponentEmail?: string;
}

interface CreateChallengeSheetProps {
  open: boolean;
  onClose: () => void;
  preset?: ChallengePreset | null;
  onCreated?: (challengeId: string) => void;
  onOpenActiveChallenge?: () => void;
  onRequestFinishActive?: () => void;
}

type TemplateKey = 'D' | 'E' | 'ABC' | 'A' | 'B' | 'C' | 'custom';

const TEMPLATE_CARDS: Array<{
  key: Exclude<TemplateKey, 'custom'>;
  title: string;
  subtitle: string;
  defaultName: string;
}> = [
  {
    key: 'D',
    title: 'Treino D · Despertar',
    subtitle: 'Iniciante · Seg/Qua/Sex força · Ter/Qui mob. · Sáb recup. · Dom descanso',
    defaultName: 'Treino D · Despertar',
  },
  {
    key: 'E',
    title: 'Treino E · Evolução',
    subtitle: 'Em evolução · 3 dias força · 3 dias recup. ativa · Dom descanso',
    defaultName: 'Treino E · Evolução',
  },
  {
    key: 'ABC',
    title: 'ABC alternado',
    subtitle: 'Treinos A, B e C intercalados com recup. ativa, mob. e descanso',
    defaultName: 'Desafio ABC alternado',
  },
  {
    key: 'A',
    title: 'Treino A · Pernas e glúteos',
    subtitle: 'Seg/Qua/Sex pernas · Ter/Qui/Sáb recup. ativa · Dom descanso',
    defaultName: 'Treino A · Pernas e glúteos',
  },
  {
    key: 'B',
    title: 'Treino B · Membros superiores',
    subtitle: 'Seg/Qua/Sex superiores · Ter/Qui/Sáb recup. ativa · Dom descanso',
    defaultName: 'Treino B · Membros superiores',
  },
  {
    key: 'C',
    title: 'Treino C · Abdômen e estabilidade',
    subtitle: 'Seg/Qua/Sex abdômen · Ter/Qui/Sáb recup. ativa · Dom descanso',
    defaultName: 'Treino C · Abdômen e estabilidade',
  },
];

function buildPlanByTemplateKey(key: Exclude<TemplateKey, 'custom'>): ChallengeDayPlan[] {
  if (key === 'ABC') return buildBalancedABCWeeklyPlan();
  return buildWeeklyPlanFromTemplate(key);
}

function getCategoryStyleText(category: ChallengeDayPlan['category']): string {
  if (category === 'fortalecimento') return 'text-[#006E2D]';
  if (category === 'descanso') return 'text-[#74777F]';
  return 'text-[#43474E]';
}

export const CreateChallengeSheet: React.FC<CreateChallengeSheetProps> = ({
  open,
  onClose,
  preset,
  onCreated,
  onOpenActiveChallenge,
  onRequestFinishActive,
}) => {
  const { showToast } = useApp();
  const { activeChallenge, createChallenge, setSelectedChallengeId } = useChallenges();

  const [periodType, setPeriodType] = useState<ChallengePeriodType>('week');
  const [templateKey, setTemplateKey] = useState<TemplateKey>('D');
  const [workoutName, setWorkoutName] = useState('Treino D · Despertar');
  const [nameManuallyEdited, setNameManuallyEdited] = useState(false);
  const [weeklyPlan, setWeeklyPlan] = useState<ChallengeDayPlan[]>(() =>
    buildWeeklyPlanFromTemplate('D')
  );
  const [expandedDay, setExpandedDay] = useState<DayOfWeek | null>(null);

  const [inviteMethod, setInviteMethod] = useState<ChallengeInviteMethod>('email');
  const [opponentEmail, setOpponentEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFoundEmail, setNotFoundEmail] = useState(false);

  const [createdShareLink, setCreatedShareLink] = useState<string | null>(null);
  const [createdChallengeId, setCreatedChallengeId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setNotFoundEmail(false);
    setCreatedShareLink(null);
    setCreatedChallengeId(null);
    setCopied(false);
    setExpandedDay(null);
    setNameManuallyEdited(false);

    if (preset?.sharedWorkout?.weeklyPlan && preset.sharedWorkout.weeklyPlan.length > 0) {
      setPeriodType(preset.periodType ?? 'week');
      const code = preset.sharedWorkout.templateCode;
      setTemplateKey(
        code === 'A' || code === 'B' || code === 'C' || code === 'D' || code === 'E'
          ? code
          : 'custom'
      );
      setWorkoutName(preset.sharedWorkout.name);
      setNameManuallyEdited(true);
      setWeeklyPlan(
        preset.sharedWorkout.weeklyPlan.map((d) => ({
          ...d,
          exercises: d.exercises.map((e) => ({ ...e })),
        }))
      );
      setInviteMethod(preset.opponentEmail ? 'email' : 'link');
      setOpponentEmail(preset.opponentEmail ?? '');
      return;
    }

    setPeriodType('week');
    setTemplateKey('D');
    setWorkoutName('Treino D · Despertar');
    setWeeklyPlan(buildWeeklyPlanFromTemplate('D'));
    setInviteMethod(preset?.opponentEmail ? 'email' : 'email');
    setOpponentEmail(preset?.opponentEmail ?? '');
  }, [open, preset]);

  const activeDays = useMemo(
    () => weeklyPlan.filter((d) => d.category !== 'descanso' && d.exercises.length > 0),
    [weeklyPlan]
  );

  const summaryCounts = useMemo(() => {
    let strengthening = 0;
    let recoveryOrMobility = 0;
    let rest = 0;
    for (const d of weeklyPlan) {
      if (d.category === 'fortalecimento') strengthening += 1;
      else if (d.category === 'descanso') rest += 1;
      else recoveryOrMobility += 1;
    }
    return { strengthening, recoveryOrMobility, rest };
  }, [weeklyPlan]);

  const muscleBalance = useMemo(
    () => analyzeWeeklyPlanMuscleBalance(weeklyPlan),
    [weeklyPlan]
  );

  const handleSelectTemplate = (key: Exclude<TemplateKey, 'custom'>) => {
    setError(null);
    setTemplateKey(key);
    setWeeklyPlan(buildPlanByTemplateKey(key));
    setExpandedDay(null);
    if (!nameManuallyEdited) {
      const card = TEMPLATE_CARDS.find((c) => c.key === key);
      if (card) setWorkoutName(card.defaultName);
    }
  };

  const handleDayTypeChange = (day: DayOfWeek, nextType: ChallengeDayPlanType) => {
    setError(null);
    if (nextType === 'custom') return;
    setWeeklyPlan((prev) =>
      prev.map((d) => (d.day === day ? buildDayPlan(day, nextType) : d))
    );
    setTemplateKey('custom');
    if (nextType === 'descanso' && expandedDay === day) {
      setExpandedDay(null);
    }
  };

  const handleTargetChange = (
    day: DayOfWeek,
    exerciseId: string,
    rawValue: string
  ) => {
    const clean = rawValue.replace(/[^\d]/g, '');
    const num = clean === '' ? 1 : Math.max(1, Math.min(10000, parseInt(clean, 10)));
    setWeeklyPlan((prev) =>
      prev.map((d) => {
        if (d.day !== day) return d;
        return {
          ...d,
          exercises: d.exercises.map((e) =>
            e.exerciseId === exerciseId ? { ...e, target: num } : e
          ),
        };
      })
    );
    setTemplateKey('custom');
  };

  const handleSwapAlternative = (
    day: DayOfWeek,
    currentExerciseId: string,
    nextExerciseId: string
  ) => {
    if (currentExerciseId === nextExerciseId) return;
    setWeeklyPlan((prev) =>
      prev.map((d) => {
        if (d.day !== day) return d;
        const alreadyHasNext = d.exercises.some(
          (e) => e.exerciseId === nextExerciseId
        );
        if (alreadyHasNext) {
          // Do not stack variants in the same session
          return d;
        }
        return {
          ...d,
          exercises: d.exercises.map((ex) => {
            if (ex.exerciseId !== currentExerciseId) return ex;
            const replacement = toChallengeExerciseConfig(
              nextExerciseId,
              ex.routineName,
              ex.unit === (WORKOUT_AE_EXERCISE_MAP[nextExerciseId]?.unidade === 'segundos' ? 'seconds' : 'reps')
                ? ex.target
                : undefined,
              ex.routineId
            );
            return replacement ?? ex;
          }),
        };
      })
    );
    setTemplateKey('custom');
  };

  const handleSubmit = async (overrideMethod?: ChallengeInviteMethod) => {
    const method = overrideMethod ?? inviteMethod;
    setError(null);
    setNotFoundEmail(false);

    if (activeDays.length === 0) {
      setError('Defina pelo menos 1 dia com treino, mobilidade ou recuperação ativa.');
      return;
    }

    const scheduledDays = activeDays.map((d) => d.day);
    const uniqueExercises = summarizeUniqueExercisesFromWeeklyPlan(weeklyPlan, 30);

    const templateCode: SharedWorkout['templateCode'] =
      templateKey === 'A' ||
      templateKey === 'B' ||
      templateKey === 'C' ||
      templateKey === 'D' ||
      templateKey === 'E'
        ? templateKey
        : 'custom';

    const sharedWorkout: SharedWorkout = {
      name: workoutName.trim() || 'Desafio personalizado',
      sessionsPerWeek: Math.max(1, Math.min(7, scheduledDays.length)),
      scheduledDays,
      templateCode,
      weeklyPlan,
      exercises: uniqueExercises,
    };

    setSubmitting(true);
    const res = await createChallenge({
      inviteMethod: method,
      opponentEmail: method === 'email' ? opponentEmail : undefined,
      periodType,
      sharedWorkout,
    });
    setSubmitting(false);

    if (!res.ok) {
      setError(res.error ?? 'Não foi possível criar o desafio.');
      setNotFoundEmail(Boolean(res.notFoundEmail));
      return;
    }

    if (method === 'link' && res.invite && res.challenge) {
      setCreatedShareLink(buildInviteShareUrl(res.invite.id));
      setCreatedChallengeId(res.challenge.id);
      return;
    }

    if (res.challenge && onCreated) {
      onCreated(res.challenge.id);
    }
    onClose();
  };

  const handleCopyLink = async () => {
    if (!createdShareLink) return;
    try {
      await navigator.clipboard.writeText(createdShareLink);
      setCopied(true);
      showToast('Link de convite copiado.', 'success');
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      showToast('Copie o link manualmente no campo abaixo.', 'info');
    }
  };

  const handleShareNative = async () => {
    if (!createdShareLink) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Desafio no Pança Killer',
          text: `Te desafio no Pança Killer! Vamos fazer juntos "${workoutName}" (${
            periodType === 'week' ? '7 dias' : '30 dias'
          }).`,
          url: createdShareLink,
        });
      } catch {
        // user cancelled share sheet
      }
      return;
    }
    await handleCopyLink();
  };

  const isBlockedByActive = Boolean(activeChallenge) && !createdShareLink;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={
        createdShareLink
          ? 'Link pronto para enviar'
          : isBlockedByActive
          ? 'Desafio em andamento'
          : 'Novo desafio'
      }
      subtitle={
        createdShareLink
          ? 'Envie para o seu amigo. O desafio começa assim que ele aceitar.'
          : isBlockedByActive
          ? 'Você pode participar de apenas 1 desafio ativo por vez.'
          : 'Escolha um modelo (A–E) e personalize o treino, recuperação ativa ou descanso de cada dia.'
      }
    >
      {isBlockedByActive && activeChallenge ? (
        <div className="space-y-5">
          <div className="rounded-[12px] border border-[#F0D39A] bg-[#FFF8EB] p-4 flex items-start gap-3 text-sm text-[#783F00] leading-relaxed">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold text-[#1A1C1E]">
                {activeChallenge.sharedWorkout.name}
              </p>
              <p className="text-xs">
                Finalize ou saia do desafio atual (encerrando pelo placar vigente para
                os dois participantes) antes de criar um novo desafio.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button
              fullWidth
              onClick={() => {
                if (onOpenActiveChallenge) {
                  onOpenActiveChallenge();
                } else {
                  setSelectedChallengeId(activeChallenge.id);
                }
                onClose();
              }}
            >
              Ver desafio atual
            </Button>
            {onRequestFinishActive && (
              <Button
                variant="secondary"
                fullWidth
                onClick={() => {
                  onClose();
                  onRequestFinishActive();
                }}
              >
                Encerrar desafio atual
              </Button>
            )}
          </div>
        </div>
      ) : createdShareLink ? (
        <div className="space-y-5">
          <div className="rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/70 p-4 space-y-2">
            <p className="text-xs font-medium text-[#43474E]">Link de convite</p>
            <p className="text-sm font-mono-num text-[#1A1C1E] break-all select-all">
              {createdShareLink}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Button fullWidth onClick={handleShareNative}>
              <Share2 className="w-4 h-4" />
              <span>Compartilhar</span>
            </Button>
            <Button variant="secondary" fullWidth onClick={handleCopyLink}>
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#006E2D]" />
                  <span>Copiado</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copiar link</span>
                </>
              )}
            </Button>
          </div>

          <Button
            variant="ghost"
            fullWidth
            onClick={() => {
              if (createdChallengeId && onCreated) {
                onCreated(createdChallengeId);
              }
              onClose();
            }}
          >
            Ir para o desafio
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          {error && (
            <ErrorNotice
              message={error}
              actionLabel={notFoundEmail ? 'Gerar link agora' : undefined}
              onAction={
                notFoundEmail
                  ? () => {
                      setInviteMethod('link');
                      void handleSubmit('link');
                    }
                  : undefined
              }
            />
          )}

          {/* 1. Duração */}
          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
              Duração do desafio
            </label>
            <div className="grid grid-cols-2 p-1 rounded-[12px] bg-[#EEEDF1]">
              {(
                [
                  { id: 'week', label: 'Semana · 7 dias' },
                  { id: 'month', label: 'Mês · 30 dias' },
                ] as const
              ).map((opt) => {
                const active = periodType === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPeriodType(opt.id)}
                    aria-pressed={active}
                    className={`min-h-[44px] rounded-[9px] text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'bg-white text-blue-600 shadow-sm'
                        : 'text-[#43474E] hover:text-[#1A1C1E]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Modelo base (Treinos A–E) */}
          <div className="space-y-2.5">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
              Modelo base (Treinos A–E)
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {TEMPLATE_CARDS.map((card) => {
                const active = templateKey === card.key;
                return (
                  <button
                    key={card.key}
                    type="button"
                    onClick={() => handleSelectTemplate(card.key)}
                    aria-pressed={active}
                    className={`min-h-[56px] px-3.5 py-2.5 rounded-[12px] border text-left flex items-start justify-between gap-2.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-blue-50/70 border-blue-500'
                        : 'bg-white border-[#C4C6CF]/80 hover:bg-[#F4F3F7]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A1C1E] leading-snug">
                        {card.title}
                      </p>
                      <p className="text-[11px] text-[#43474E] mt-0.5 leading-snug">
                        {card.subtitle}
                      </p>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                        active
                          ? 'border-blue-500 bg-blue-500'
                          : 'border-[#C4C6CF] bg-white'
                      }`}
                    >
                      {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-1.5 pt-2">
              <label
                htmlFor="challenge-workout-name"
                className="block text-xs font-medium text-[#43474E]"
              >
                Nome do desafio
              </label>
              <input
                id="challenge-workout-name"
                type="text"
                maxLength={80}
                value={workoutName}
                onChange={(e) => {
                  setNameManuallyEdited(true);
                  setWorkoutName(e.target.value);
                }}
                placeholder="Ex.: Despertar com amigos"
                className="w-full min-h-[44px] px-3.5 rounded-[10px] border border-[#C4C6CF] bg-white text-sm text-[#1A1C1E] focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {/* 3. Agenda da semana (personalização por dia) */}
          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
                Agenda da semana (personalize por dia)
              </label>
              <p className="text-xs text-[#43474E] tabular-nums">
                {summaryCounts.strengthening} fortalecimento ·{' '}
                {summaryCounts.recoveryOrMobility} mob./recup. ativa ·{' '}
                {summaryCounts.rest} descanso
              </p>
            </div>

            <div className="border border-[#C4C6CF]/70 rounded-[12px] divide-y divide-[#C4C6CF]/50 overflow-hidden bg-white">
              {weeklyPlan.map((dayPlan) => {
                const isRest = dayPlan.category === 'descanso';
                const isExpanded = expandedDay === dayPlan.day;
                const previewText = isRest
                  ? 'Dia livre para recuperação muscular'
                  : dayPlan.exercises.map((e) => e.name).join(', ');
                const hasCustomOption =
                  dayPlan.type === 'custom' &&
                  !DAY_PLAN_OPTIONS.some((o) => o.type === dayPlan.type);

                return (
                  <div key={dayPlan.day} className="p-3 space-y-2.5">
                    <div className="grid grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-2.5">
                      <span className="text-xs font-bold text-[#1A1C1E] uppercase">
                        {getDayShort(dayPlan.day)}
                      </span>

                      <select
                        aria-label={`Tipo de treino para ${getDayShort(dayPlan.day)}`}
                        value={dayPlan.type}
                        onChange={(e) =>
                          handleDayTypeChange(
                            dayPlan.day,
                            e.target.value as ChallengeDayPlanType
                          )
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-[8px] border border-[#C4C6CF] bg-[#FAF9FC] text-sm font-medium text-[#1A1C1E] focus:outline-none focus:border-blue-500"
                      >
                        {hasCustomOption && (
                          <option value="custom">
                            {dayPlan.focus} ({getDayPlanCategoryLabel(dayPlan.category)})
                          </option>
                        )}
                        {DAY_PLAN_OPTIONS.map((opt) => (
                          <option key={opt.type} value={opt.type}>
                            {opt.label}
                          </option>
                        ))}
                      </select>

                      {!isRest ? (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedDay(isExpanded ? null : dayPlan.day)
                          }
                          aria-expanded={isExpanded}
                          aria-label={`Ajustar exercícios de ${getDayShort(dayPlan.day)}`}
                          className="inline-flex items-center gap-1 min-h-[40px] px-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-[8px] cursor-pointer shrink-0"
                        >
                          <span className="hidden sm:inline">
                            {isExpanded ? 'Fechar' : 'Ajustar'}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </button>
                      ) : (
                        <span className="w-8 sm:w-[68px]" aria-hidden="true" />
                      )}
                    </div>

                    <div className="pl-[50px] flex items-baseline justify-between gap-2">
                      <p className="text-xs text-[#43474E] truncate">{previewText}</p>
                      <span
                        className={`text-[11px] font-medium shrink-0 ${getCategoryStyleText(
                          dayPlan.category
                        )}`}
                      >
                        {getDayPlanCategoryLabel(dayPlan.category)}
                      </span>
                    </div>

                    {!isRest && isExpanded && (
                      <div className="pl-[50px] pt-1 space-y-2">
                        {dayPlan.exercises.map((ex) => {
                          const altGroup = getAlternativeGroupForExercise(ex.exerciseId);
                          return (
                            <div
                              key={ex.exerciseId}
                              className="rounded-[10px] border border-[#C4C6CF]/60 bg-[#FAF9FC] p-2.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-[#1A1C1E] truncate">
                                    {ex.name}
                                  </p>
                                  <p className="text-[11px] text-[#43474E]">
                                    {ex.muscleGroup} · {ex.suggestedRest}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 bg-white rounded-[8px] px-2 h-9 border border-[#C4C6CF]/80 shrink-0">
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    aria-label={`Meta de ${ex.name} em ${getDayShort(
                                      dayPlan.day
                                    )}`}
                                    value={ex.target}
                                    onChange={(e) =>
                                      handleTargetChange(
                                        dayPlan.day,
                                        ex.exerciseId,
                                        e.target.value
                                      )
                                    }
                                    className="w-10 text-center text-xs font-semibold tabular-nums bg-transparent text-[#1A1C1E] focus:outline-none"
                                  />
                                  <span className="text-[11px] text-[#43474E]">
                                    {ex.unit === 'seconds' ? 's' : 'reps'}
                                  </span>
                                </div>
                              </div>

                              {altGroup && altGroup.options.length > 1 && (
                                <div className="flex items-center gap-2">
                                  <label className="text-[11px] text-[#43474E] shrink-0">
                                    Alternativa:
                                  </label>
                                  <select
                                    aria-label={`Substituir ${ex.name}`}
                                    value={ex.exerciseId}
                                    onChange={(e) =>
                                      handleSwapAlternative(
                                        dayPlan.day,
                                        ex.exerciseId,
                                        e.target.value
                                      )
                                    }
                                    className="flex-1 min-h-[34px] px-2 rounded-[7px] border border-[#C4C6CF] bg-white text-xs text-[#1A1C1E]"
                                  >
                                    {altGroup.options.map((optId) => {
                                      const optEx = WORKOUT_AE_EXERCISE_MAP[optId];
                                      if (!optEx) return null;
                                      return (
                                        <option key={optId} value={optId}>
                                          {optEx.nome}
                                        </option>
                                      );
                                    })}
                                  </select>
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

            <MuscleBalanceCard
              variant="embedded"
              mode="weekly_plan"
              balance={muscleBalance}
              sessionsPerWeek={activeDays.length}
              scheduledDays={activeDays.map((d) => d.day)}
            />
          </div>

          {/* 4. Convite */}
          <div className="space-y-3">
            <label className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
              Como convidar seu amigo
            </label>
            <div className="grid grid-cols-2 p-1 rounded-[12px] bg-[#EEEDF1]">
              <button
                type="button"
                onClick={() => {
                  setInviteMethod('email');
                  setError(null);
                  setNotFoundEmail(false);
                }}
                aria-pressed={inviteMethod === 'email'}
                className={`min-h-[44px] rounded-[9px] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  inviteMethod === 'email'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-[#43474E] hover:text-[#1A1C1E]'
                }`}
              >
                <Mail className="w-4 h-4" />
                <span>E-mail exato</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setInviteMethod('link');
                  setError(null);
                  setNotFoundEmail(false);
                }}
                aria-pressed={inviteMethod === 'link'}
                className={`min-h-[44px] rounded-[9px] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  inviteMethod === 'link'
                    ? 'bg-white text-blue-600 shadow-sm'
                    : 'text-[#43474E] hover:text-[#1A1C1E]'
                }`}
              >
                <Link2 className="w-4 h-4" />
                <span>Link de convite</span>
              </button>
            </div>

            {inviteMethod === 'email' ? (
              <div className="space-y-1.5">
                <input
                  type="email"
                  value={opponentEmail}
                  onChange={(e) => {
                    setOpponentEmail(e.target.value);
                    setNotFoundEmail(false);
                  }}
                  placeholder="amigo@email.com"
                  className="w-full min-h-[44px] px-3.5 rounded-[10px] border border-[#C4C6CF] bg-white text-sm text-[#1A1C1E] focus:outline-none focus:border-blue-500"
                />
                <p className="text-xs text-[#43474E]">
                  Informe o e-mail exato usado pelo seu amigo no Pança Killer.
                </p>
              </div>
            ) : (
              <p className="text-xs text-[#43474E] leading-relaxed bg-[#F4F3F7] rounded-[10px] p-3">
                Um link exclusivo será gerado com a agenda semanal do desafio. Envie pelo
                WhatsApp ou onde preferir.
              </p>
            )}
          </div>

          {/* Pontuação */}
          <div className="pt-3 border-t border-[#C4C6CF]/50 space-y-1">
            <p className="text-xs font-semibold text-[#1A1C1E]">Regra de pontuação</p>
            <p className="text-xs text-[#43474E] leading-relaxed tabular-nums">
              Treino concluído +10 pts · Parcial +5 pts · Meta atingida +2 pts por
              exercício · Sequência +5 pts a partir do 2º dia. Recuperação ativa e
              mobilidade contam para constância. É permitido reduzir ou interromper sem
              penalidade.
            </p>
          </div>

          <Button
            fullWidth
            disabled={submitting || activeDays.length === 0}
            onClick={() => void handleSubmit()}
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {inviteMethod === 'link' ? 'Criar e gerar link' : 'Enviar convite'}
            </span>
          </Button>
        </div>
      )}
    </BottomSheet>
  );
};

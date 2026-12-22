import React, { useMemo, useState } from 'react';
import { AlertTriangle, Loader2, Trophy } from 'lucide-react';
import { formatUnitLabel } from '../data/exerciseCatalog';
import { getDayPlanCategoryLabel } from '../data/workoutsAE';
import { getDayShort } from '../services/dateService';
import { useApp } from '../context/AppContext';
import { useChallenges } from '../context/ChallengeContext';
import { groupChallengeExercises } from '../services/challengeScoring';
import { BottomSheet, Button } from './ui/Primitives';

export const AcceptInviteModal: React.FC = () => {
  const { setActiveTab } = useApp();
  const {
    pendingInvitePreview,
    activeChallenge,
    setSelectedChallengeId,
    acceptChallengeByInvite,
    dismissInvitePreview,
  } = useChallenges();
  const [submitting, setSubmitting] = useState(false);

  const workoutGroups = useMemo(
    () =>
      pendingInvitePreview
        ? groupChallengeExercises(pendingInvitePreview.exercises)
        : [],
    [pendingInvitePreview]
  );

  if (!pendingInvitePreview) return null;

  const invite = pendingInvitePreview;
  const periodLabel = invite.periodType === 'week' ? 'Semana · 7 dias' : 'Mês · 30 dias';
  const hasWeeklyPlan = Boolean(invite.weeklyPlan && invite.weeklyPlan.length > 0);
  const isMultiWorkout = !hasWeeklyPlan && workoutGroups.length > 1;

  const handleAccept = async () => {
    setSubmitting(true);
    await acceptChallengeByInvite(
      invite,
      invite.opponentId === '' ? 'link' : 'email'
    );
    setSubmitting(false);
  };

  return (
    <BottomSheet
      open={Boolean(invite)}
      onClose={dismissInvitePreview}
      title="Você recebeu um desafio"
      subtitle={`${invite.creatorName} quer treinar junto com você.`}
    >
      <div className="space-y-5">
        <div className="flex items-start gap-3 p-4 rounded-[12px] bg-[#FAF9FC] border border-[#C4C6CF]/70">
          <div className="w-10 h-10 rounded-[10px] bg-white border border-[#C4C6CF]/70 flex items-center justify-center shrink-0 text-[#E05A47]">
            <Trophy className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#1A1C1E]">
              {invite.sharedWorkoutName}
            </p>
            <p className="text-xs text-[#43474E] mt-0.5 tabular-nums">
              {periodLabel} · {invite.sessionsPerWeek}x por semana
              {isMultiWorkout ? ` · ${workoutGroups.length} treinos` : ''} ·{' '}
              {invite.exerciseCount}{' '}
              {invite.exerciseCount === 1 ? 'exercício' : 'exercícios'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-[#43474E]">
            {hasWeeklyPlan
              ? 'Agenda semanal'
              : isMultiWorkout
              ? 'Programa compartilhado'
              : 'Treino compartilhado'}
          </p>
          {hasWeeklyPlan && invite.weeklyPlan ? (
            <div className="divide-y divide-[#C4C6CF]/50 border border-[#C4C6CF]/70 rounded-[12px] overflow-hidden">
              {invite.weeklyPlan.map((d) => {
                const isRest = d.category === 'descanso';
                return (
                  <div
                    key={d.day}
                    className="px-3.5 py-2.5 bg-white flex items-start justify-between gap-3 text-sm"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span className="text-xs font-bold uppercase text-[#1A1C1E] w-8 shrink-0 pt-0.5">
                        {getDayShort(d.day)}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-[#1A1C1E] text-sm">
                          {d.focus}
                        </p>
                        <p className="text-xs text-[#43474E] truncate">
                          {isRest
                            ? 'Descanso'
                            : d.exercises.map((e) => e.name).join(', ')}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-medium shrink-0 pt-0.5 ${
                        d.category === 'fortalecimento'
                          ? 'text-[#006E2D]'
                          : d.category === 'descanso'
                          ? 'text-[#74777F]'
                          : 'text-[#43474E]'
                      }`}
                    >
                      {getDayPlanCategoryLabel(d.category)}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : isMultiWorkout ? (
            <div className="space-y-2.5">
              {workoutGroups.map((group) => (
                <div
                  key={group.name}
                  className="border border-[#C4C6CF]/70 rounded-[12px] overflow-hidden"
                >
                  <div className="px-3.5 py-2 bg-[#F4F3F7] border-b border-[#C4C6CF]/50 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1A1C1E]">
                      {group.name}
                    </span>
                    <span className="text-[11px] text-[#43474E] tabular-nums">
                      {group.exercises.length}{' '}
                      {group.exercises.length === 1 ? 'exercício' : 'exercícios'}
                    </span>
                  </div>
                  <div className="divide-y divide-[#C4C6CF]/50">
                    {group.exercises.map((ex) => (
                      <div
                        key={ex.exerciseId}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white text-sm"
                      >
                        <span className="font-medium text-[#1A1C1E]">{ex.name}</span>
                        <span className="text-xs font-semibold text-[#43474E] tabular-nums shrink-0">
                          {ex.target} {formatUnitLabel(ex.unit, ex.target)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#C4C6CF]/50 border border-[#C4C6CF]/70 rounded-[12px] overflow-hidden">
              {invite.exercises.map((ex) => (
                <div
                  key={ex.exerciseId}
                  className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white text-sm"
                >
                  <span className="font-medium text-[#1A1C1E]">{ex.name}</span>
                  <span className="text-xs font-semibold text-[#43474E] tabular-nums shrink-0">
                    {ex.target} {formatUnitLabel(ex.unit, ex.target)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {activeChallenge ? (
          <>
            <div className="rounded-[10px] border border-[#F0D39A] bg-[#FFF8EB] p-3.5 flex items-start gap-2.5 text-xs text-[#783F00] leading-relaxed">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                Você já está no desafio{' '}
                <span className="font-semibold">
                  {activeChallenge.sharedWorkout.name}
                </span>
                . Encerre o desafio atual pelo placar vigente antes de aceitar este
                convite.
              </p>
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5">
              <Button variant="secondary" fullWidth onClick={dismissInvitePreview}>
                Agora não
              </Button>
              <Button
                fullWidth
                onClick={() => {
                  dismissInvitePreview();
                  setSelectedChallengeId(activeChallenge.id);
                  setActiveTab('desafios');
                }}
              >
                Ver desafio atual
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs text-[#43474E] leading-relaxed">
              Ao aceitar, o período começa hoje e os dois participantes poderão ver os
              treinos registrados um do outro dentro deste desafio.
            </p>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5">
              <Button
                variant="secondary"
                fullWidth
                disabled={submitting}
                onClick={dismissInvitePreview}
              >
                Agora não
              </Button>
              <Button fullWidth disabled={submitting} onClick={() => void handleAccept()}>
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Aceitar desafio</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </BottomSheet>
  );
};

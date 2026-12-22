import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  Flame,
  Flag,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import { formatUnitLabel } from '../data/exerciseCatalog';
import { getDayPlanCategoryLabel } from '../data/workoutsAE';
import { auth } from '../services/firebase';
import { TEST_USER_ID } from '../services/testMode';
import {
  formatDateMediumBR,
  formatDateShortBR,
  getDayOfWeek,
  getDayShort,
} from '../services/dateService';
import {
  computeChallengeAchievements,
  getChallengeDates,
  getChallengeDaysRemaining,
  groupChallengeExercises,
  inferSessionRoutineName,
} from '../services/challengeScoring';
import { useApp } from '../context/AppContext';
import {
  buildInviteShareUrl,
  useChallenges,
} from '../context/ChallengeContext';
import { Challenge, ChallengeProgress, ChallengeSession } from '../types/domain';
import {
  ChallengePreset,
  CreateChallengeSheet,
} from '../components/CreateChallengeSheet';
import {
  analyzeConsecutiveSessionConflicts,
  analyzeProgramMuscleBalance,
  analyzeWeeklyPlanMuscleBalance,
} from '../services/muscleBalance';
import { MuscleBalanceCard } from '../components/MuscleBalanceCard';
import { LogChallengeWorkoutSheet } from '../components/LogChallengeWorkoutSheet';
import {
  Button,
  ConfirmModal,
  EmptyState,
  ErrorNotice,
} from '../components/ui/Primitives';

type ChallengeListFilter = 'active' | 'pending' | 'finished';
type SessionAuthorFilter = 'all' | 'me' | 'friend';

function getParticipantNames(challenge: Challenge, myUid: string) {
  const isCreator = challenge.creatorId === myUid;
  const myName = isCreator ? challenge.creatorName : challenge.opponentName || 'Você';
  const friendName = isCreator
    ? challenge.opponentName || 'Aguardando amigo'
    : challenge.creatorName;
  const friendUid = isCreator ? challenge.opponentId : challenge.creatorId;
  return { isCreator, myName, friendName, friendUid };
}

function getParticipantProgress(
  list: ChallengeProgress[],
  myUid: string,
  friendUid: string
) {
  const my = list.find((p) => p.userId === myUid);
  const friend = friendUid ? list.find((p) => p.userId === friendUid) : undefined;
  return { my, friend };
}

const DuelComparativeBar: React.FC<{
  myPoints: number;
  friendPoints: number;
}> = ({ myPoints, friendPoints }) => {
  const total = myPoints + friendPoints;
  const myPct = total === 0 ? 50 : Math.round((myPoints / total) * 100);
  const friendPct = total === 0 ? 50 : 100 - myPct;

  return (
    <div
      className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#E9E7EB]"
      aria-label={`Comparativo: ${myPoints} pontos vs ${friendPoints} pontos`}
    >
      <div
        className={`h-full transition-[width] duration-300 ease-out ${
          total === 0 ? 'bg-[#C4C6CF]' : 'bg-[#006E2D]'
        }`}
        style={{ width: `${myPct}%` }}
      />
      <div
        className={`h-full transition-[width] duration-300 ease-out ${
          total === 0 ? 'bg-[#E2E1E6]' : 'bg-[#E05A47]'
        }`}
        style={{ width: `${friendPct}%` }}
      />
    </div>
  );
};

export const ChallengesScreen: React.FC = () => {
  const { todayISO, isTestMode, showToast } = useApp();
  const {
    challenges,
    progressByChallengeId,
    sessionsByChallengeId,
    loadingChallenges,
    loadingDetailsId,
    challengesError,
    activeChallenge,
    hasActiveChallenge,
    selectedChallengeId,
    setSelectedChallengeId,
    refreshChallenges,
    loadChallengeDetails,
    acceptIncomingEmailChallenge,
    declineChallenge,
    finishActiveChallenge,
    deleteSharedWorkoutSession,
  } = useChallenges();

  const myUid = isTestMode ? TEST_USER_ID : (auth.currentUser?.uid ?? '');

  const [listFilter, setListFilter] = useState<ChallengeListFilter>('active');
  const [createOpen, setCreateOpen] = useState(false);
  const [createPreset, setCreatePreset] = useState<ChallengePreset | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<ChallengeSession | null>(null);
  const [sessionFilter, setSessionFilter] = useState<SessionAuthorFilter>('all');
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [confirmDeleteSession, setConfirmDeleteSession] =
    useState<ChallengeSession | null>(null);
  const [confirmCancelChallenge, setConfirmCancelChallenge] =
    useState<Challenge | null>(null);
  const [confirmFinishChallenge, setConfirmFinishChallenge] =
    useState<Challenge | null>(null);
  const [actingInviteId, setActingInviteId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const autoOpenedActiveRef = useRef(false);

  const selectedChallenge = useMemo(
    () => challenges.find((c) => c.id === selectedChallengeId) ?? null,
    [challenges, selectedChallengeId]
  );

  // Open the active duel directly upon entering the Desafios tab
  useEffect(() => {
    if (autoOpenedActiveRef.current) return;
    if (loadingChallenges) return;
    if (selectedChallengeId) {
      autoOpenedActiveRef.current = true;
      return;
    }
    if (activeChallenge) {
      autoOpenedActiveRef.current = true;
      setSelectedChallengeId(activeChallenge.id);
    } else if (challenges.length > 0) {
      autoOpenedActiveRef.current = true;
    }
  }, [activeChallenge, challenges.length, loadingChallenges, selectedChallengeId, setSelectedChallengeId]);

  useEffect(() => {
    if (selectedChallengeId) {
      void loadChallengeDetails(selectedChallengeId);
      setSessionFilter('all');
      setExpandedSessionId(null);
    }
  }, [loadChallengeDetails, selectedChallengeId]);

  const activeChallenges = useMemo(
    () => challenges.filter((c) => c.status === 'active'),
    [challenges]
  );
  const pendingChallenges = useMemo(
    () => challenges.filter((c) => c.status === 'pending'),
    [challenges]
  );
  const finishedChallenges = useMemo(
    () => challenges.filter((c) => c.status === 'finished'),
    [challenges]
  );

  const visibleList =
    listFilter === 'active'
      ? activeChallenges
      : listFilter === 'pending'
      ? pendingChallenges
      : finishedChallenges;

  const incomingCount = useMemo(
    () =>
      pendingChallenges.filter(
        (c) => c.inviteMethod === 'email' && c.opponentId === myUid
      ).length,
    [myUid, pendingChallenges]
  );

  const handleCopyInvite = async (challenge: Challenge) => {
    const url = buildInviteShareUrl(challenge.inviteCode);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(challenge.id);
      showToast('Link de convite copiado.', 'success');
      window.setTimeout(() => setCopiedId(null), 2200);
    } catch {
      showToast(`Link: ${url}`, 'info');
    }
  };

  const handleShareInvite = async (challenge: Challenge) => {
    const url = buildInviteShareUrl(challenge.inviteCode);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Desafio no Pança Killer',
          text: `Vamos fazer juntos "${challenge.sharedWorkout.name}" (${
            challenge.periodType === 'week' ? '7 dias' : '30 dias'
          }) no Pança Killer!`,
          url,
        });
        return;
      } catch {
        // cancelled
      }
    }
    await handleCopyInvite(challenge);
  };

  const openNewChallenge = (preset?: ChallengePreset) => {
    setCreatePreset(preset ?? null);
    setCreateOpen(true);
  };

  // =========================================================================
  // DETAIL VIEW: Dashboard do Duelo
  // =========================================================================
  if (selectedChallenge) {
    const ch = selectedChallenge;
    const { myName, friendName, friendUid } = getParticipantNames(ch, myUid);
    const pList = progressByChallengeId[ch.id] ?? [];
    const { my, friend } = getParticipantProgress(pList, myUid, friendUid);
    const myPoints = my?.points ?? 0;
    const friendPoints = friend?.points ?? 0;
    const delta = myPoints - friendPoints;
    const daysLeft = getChallengeDaysRemaining(ch.endDate, todayISO);
    const periodDates = getChallengeDates(ch.startDate, ch.endDate);
    const myActiveSet = new Set(my?.activeDates ?? []);
    const friendActiveSet = new Set(friend?.activeDates ?? []);
    const sessions = sessionsByChallengeId[ch.id] ?? [];
    const filteredSessions = sessions.filter((s) => {
      if (sessionFilter === 'me') return s.userId === myUid;
      if (sessionFilter === 'friend') return s.userId !== myUid;
      return true;
    });
    const achievements = computeChallengeAchievements(my, friend);
    const isFinished = ch.status === 'finished';
    const isActive = ch.status === 'active';
    const isLoadingDetails = loadingDetailsId === ch.id;
    const weeklyPlan = ch.sharedWorkout.weeklyPlan;
    const hasWeeklyPlan = Boolean(weeklyPlan && weeklyPlan.length > 0);
    const todayDow = getDayOfWeek(todayISO);
    const workoutGroups = groupChallengeExercises(ch.sharedWorkout.exercises);
    const isMultiWorkout = !hasWeeklyPlan && workoutGroups.length > 1;
    const myLastSession = sessions.find((s) => s.userId === myUid);
    const myLastRoutineName = myLastSession
      ? inferSessionRoutineName(myLastSession)
      : null;
    const muscleBalance = hasWeeklyPlan && weeklyPlan
      ? analyzeWeeklyPlanMuscleBalance(weeklyPlan)
      : analyzeProgramMuscleBalance({
          exercises: ch.sharedWorkout.exercises,
          sessionsPerWeek: ch.sharedWorkout.sessionsPerWeek,
          scheduledDays: ch.sharedWorkout.scheduledDays,
        });
    const mySessionConflicts = analyzeConsecutiveSessionConflicts(sessions, myUid);

    const leaderHeadline = isFinished
      ? delta > 0
        ? `Você venceu por ${delta} pts`
        : delta < 0
        ? `${friendName} venceu por ${Math.abs(delta)} pts`
        : 'Empate ao final do desafio'
      : delta > 0
      ? `Você lidera por ${delta} pts`
      : delta < 0
      ? `${friendName} lidera por ${Math.abs(delta)} pts`
      : myPoints === 0
      ? 'Placar zerado — registre o primeiro treino'
      : 'Empate técnico no placar';

    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedChallengeId(null)}
              aria-label="Voltar para lista de desafios"
              className="min-h-[44px] min-w-[44px] -ml-2 rounded-[10px] flex items-center justify-center text-[#43474E] hover:bg-[#EEEDF1] cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1C1E] truncate">
                {ch.sharedWorkout.name}
              </h1>
              <p className="text-sm text-[#43474E] mt-0.5 tabular-nums">
                {ch.periodType === 'week' ? 'Semana' : 'Mês'} ·{' '}
                {formatDateShortBR(ch.startDate)} a {formatDateShortBR(ch.endDate)} ·{' '}
                {isFinished
                  ? 'Encerrado'
                  : daysLeft === 1
                  ? 'Último dia'
                  : `${daysLeft} dias restantes`}
                {isActive && pendingChallenges.length > 0 && (
                  <>
                    {' '}
                    ·{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedChallengeId(null);
                        setListFilter('pending');
                      }}
                      className="font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      {incomingCount > 0
                        ? `Convites (${incomingCount} novo)`
                        : `Convites (${pendingChallenges.length})`}
                    </button>
                  </>
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadChallengeDetails(ch.id)}
              disabled={isLoadingDetails}
              aria-label="Atualizar placar"
              className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[#C4C6CF] bg-white hover:bg-[#F4F3F7] flex items-center justify-center text-[#43474E] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoadingDetails ? 'animate-spin' : ''}`}
              />
            </button>
            {isActive && (
              <Button
                onClick={() => {
                  setEditingSession(null);
                  setLogOpen(true);
                }}
              >
                <Plus className="w-4 h-4" />
                <span>Registrar treino</span>
              </Button>
            )}
            {isFinished && (
              <Button
                onClick={() =>
                  openNewChallenge({
                    periodType: ch.periodType,
                    sharedWorkout: ch.sharedWorkout,
                  })
                }
              >
                <RotateCcw className="w-4 h-4" />
                <span>Revanche</span>
              </Button>
            )}
          </div>
        </div>

        {/* Placar Principal (Single Dominant Visual Anchor) */}
        <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-5">
          <div className="grid grid-cols-2 gap-4 items-end">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span
                  className="w-2.5 h-2.5 rounded-full bg-[#006E2D] shrink-0"
                  aria-hidden="true"
                />
                <p className="text-sm font-medium text-[#43474E] truncate">
                  Você ({myName})
                </p>
              </div>
              <p className="text-4xl sm:text-5xl font-bold tracking-tight text-[#1A1C1E] tabular-nums">
                {myPoints}
                <span className="text-base font-medium text-[#74777F] ml-1.5">pts</span>
              </p>
            </div>

            <div className="space-y-1 text-right">
              <div className="flex items-center justify-end gap-2">
                <p className="text-sm font-medium text-[#43474E] truncate">
                  {friendName}
                </p>
                <span
                  className="w-2.5 h-2.5 rounded-full bg-[#E05A47] shrink-0"
                  aria-hidden="true"
                />
              </div>
              <p className="text-4xl sm:text-5xl font-bold tracking-tight text-[#1A1C1E] tabular-nums">
                {friendPoints}
                <span className="text-base font-medium text-[#74777F] ml-1.5">pts</span>
              </p>
            </div>
          </div>

          <DuelComparativeBar myPoints={myPoints} friendPoints={friendPoints} />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm">
            <p className="font-semibold text-[#1A1C1E]">{leaderHeadline}</p>
            <p className="text-xs text-[#43474E] tabular-nums">
              Concluído +10 · Parcial +5 · Meta +2 · Sequência +5
            </p>
          </div>
        </section>

        {/* Resumo Comparativo */}
        <section className="grid grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              label: 'Treinos',
              myVal: `${my?.completedWorkouts ?? 0}/${my?.plannedWorkouts ?? ch.sharedWorkout.sessionsPerWeek}`,
              frVal: `${friend?.completedWorkouts ?? 0}/${friend?.plannedWorkouts ?? ch.sharedWorkout.sessionsPerWeek}`,
            },
            {
              label: 'Metas batidas',
              myVal: `${my?.targetsMet ?? 0}`,
              frVal: `${friend?.targetsMet ?? 0}`,
            },
            {
              label: 'Sequência',
              myVal: `${my?.currentStreak ?? 0}`,
              frVal: `${friend?.currentStreak ?? 0}`,
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-3.5 sm:p-4 space-y-2"
            >
              <p className="text-xs font-medium text-[#43474E]">{stat.label}</p>
              <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 tabular-nums">
                <span className="text-lg font-bold text-[#006E2D]">{stat.myVal}</span>
                <span className="text-xs text-[#74777F] hidden sm:inline">vs</span>
                <span className="text-lg font-bold text-[#E05A47]">{stat.frVal}</span>
              </div>
            </div>
          ))}
        </section>

        {/* Desktop 2-col layout: Calendário + Conquistas | Treino Compartilhado */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Calendário de Constância */}
          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold text-[#1A1C1E]">
                Calendário de constância
              </h2>
              <div className="flex items-center gap-3 text-xs text-[#43474E]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#006E2D]" /> Você
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#E05A47]" />{' '}
                  {friendName.split(' ')[0]}
                </span>
              </div>
            </div>

            <div
              className={`grid gap-1.5 ${
                ch.periodType === 'week' ? 'grid-cols-7' : 'grid-cols-6 sm:grid-cols-7'
              }`}
            >
              {periodDates.map((dateISO) => {
                const isToday = dateISO === todayISO;
                const myDone = myActiveSet.has(dateISO);
                const frDone = friendActiveSet.has(dateISO);
                const dayNum = dateISO.slice(8, 10);
                return (
                  <div
                    key={dateISO}
                    className={`rounded-[10px] border p-2 flex flex-col items-center justify-center gap-1.5 ${
                      isToday
                        ? 'border-blue-500 bg-blue-50/40'
                        : 'border-[#C4C6CF]/60 bg-[#FAF9FC]'
                    }`}
                  >
                    <span className="text-[10px] font-medium text-[#74777F]">
                      {ch.periodType === 'week'
                        ? getDayShort(getDayOfWeek(dateISO))
                        : dayNum}
                    </span>
                    {ch.periodType === 'week' && (
                      <span className="text-xs font-semibold text-[#1A1C1E] tabular-nums leading-none">
                        {dayNum}
                      </span>
                    )}
                    <div className="flex items-center gap-1">
                      <span
                        title={myDone ? 'Você treinou' : 'Você não registrou'}
                        className={`w-2.5 h-2.5 rounded-full ${
                          myDone ? 'bg-[#006E2D]' : 'bg-[#E2E1E6]'
                        }`}
                      />
                      <span
                        title={
                          frDone
                            ? `${friendName} treinou`
                            : `${friendName} não registrou`
                        }
                        className={`w-2.5 h-2.5 rounded-full ${
                          frDone ? 'bg-[#E05A47]' : 'bg-[#E2E1E6]'
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Conquistas do Duelo */}
          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
            <h2 className="text-base font-semibold text-[#1A1C1E]">
              Conquistas do duelo
            </h2>
            {achievements.length === 0 ? (
              <p className="text-sm text-[#43474E] leading-relaxed">
                As conquistas desbloqueiam conforme vocês registram os treinos do
                desafio (primeiro passo, líder, sequência de 3 e meta cheia).
              </p>
            ) : (
              <div className="divide-y divide-[#C4C6CF]/50">
                {achievements.map((ach) => {
                  const icon =
                    ach.id === 'leader' ? (
                      <Trophy className="w-4 h-4 text-[#006E2D]" />
                    ) : ach.id === 'streak_3' ? (
                      <Flame className="w-4 h-4 text-[#E05A47]" />
                    ) : ach.id === 'full_targets' ? (
                      <Target className="w-4 h-4 text-[#006E2D]" />
                    ) : (
                      <Award className="w-4 h-4 text-[#1A1C1E]" />
                    );
                  const ownerText =
                    ach.owner === 'both'
                      ? 'Ambos'
                      : ach.owner === 'me'
                      ? 'Você'
                      : friendName.split(' ')[0];
                  return (
                    <div
                      key={ach.id}
                      className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-[10px] bg-[#F4F3F7] flex items-center justify-center shrink-0">
                          {icon}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1A1C1E]">
                            {ach.label}
                          </p>
                          <p className="text-xs text-[#43474E] mt-0.5">
                            {ach.description}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs font-medium text-[#43474E] shrink-0">
                        {ownerText}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Agenda semanal (quando usar Treinos A-E / plano por dia) */}
        {hasWeeklyPlan && weeklyPlan && (
          <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
              <h2 className="text-base font-semibold text-[#1A1C1E]">
                Agenda da semana
              </h2>
              <p className="text-xs text-[#43474E] tabular-nums">
                {weeklyPlan.filter((d) => d.category === 'fortalecimento').length}{' '}
                fortalecimento ·{' '}
                {
                  weeklyPlan.filter(
                    (d) =>
                      d.category === 'mobilidade' ||
                      d.category === 'recuperacao_ativa'
                  ).length
                }{' '}
                mob./recup. ativa ·{' '}
                {weeklyPlan.filter((d) => d.category === 'descanso').length} descanso
              </p>
            </div>

            <div className="divide-y divide-[#C4C6CF]/50 border border-[#C4C6CF]/70 rounded-[12px] overflow-hidden">
              {weeklyPlan.map((d) => {
                const isToday = d.day === todayDow;
                const isRest = d.category === 'descanso';
                return (
                  <div
                    key={d.day}
                    className={`px-4 py-3 flex items-start justify-between gap-3 ${
                      isToday ? 'bg-blue-50/45' : 'bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <span
                        className={`text-xs font-bold uppercase w-9 shrink-0 pt-0.5 ${
                          isToday ? 'text-blue-600' : 'text-[#1A1C1E]'
                        }`}
                      >
                        {getDayShort(d.day)}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#1A1C1E]">
                          {d.focus}
                          {isToday && (
                            <span className="ml-1.5 text-xs font-medium text-blue-600">
                              · Hoje
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#43474E] mt-0.5">
                          {isRest
                            ? 'Dia livre para recuperação muscular'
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
          </section>
        )}

        {/* Treino / Programa Compartilhado + Volume Acumulado Lado a Lado */}
        <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
            <h2 className="text-base font-semibold text-[#1A1C1E]">
              {hasWeeklyPlan
                ? 'Volume por exercício'
                : isMultiWorkout
                ? 'Programa compartilhado'
                : 'Treino compartilhado'}
            </h2>
            <p className="text-xs text-[#43474E] tabular-nums">
              {isMultiWorkout ? `${workoutGroups.length} treinos · ` : ''}
              Meta igual para os dois · {ch.sharedWorkout.sessionsPerWeek}x por semana
            </p>
          </div>

          {isMultiWorkout ? (
            <div className="space-y-4">
              {workoutGroups.map((group) => (
                <div
                  key={group.name}
                  className="border border-[#C4C6CF]/70 rounded-[12px] overflow-hidden"
                >
                  <div className="px-4 py-2 bg-[#F4F3F7] border-b border-[#C4C6CF]/50 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1A1C1E]">
                      {group.name}
                    </span>
                    <span className="text-[11px] text-[#43474E] tabular-nums">
                      {group.exercises.length}{' '}
                      {group.exercises.length === 1 ? 'exercício' : 'exercícios'}
                    </span>
                  </div>
                  <div className="divide-y divide-[#C4C6CF]/50 px-4">
                    {group.exercises.map((ex) => {
                      const myTotal = my?.exerciseTotals?.[ex.exerciseId] ?? 0;
                      const frTotal = friend?.exerciseTotals?.[ex.exerciseId] ?? 0;
                      const unitShort = ex.unit === 'seconds' ? 's' : 'reps';
                      return (
                        <div
                          key={ex.exerciseId}
                          className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[#1A1C1E]">
                              {ex.name}
                            </p>
                            <p className="text-xs text-[#43474E] tabular-nums">
                              Meta por treino: {ex.target}{' '}
                              {formatUnitLabel(ex.unit, ex.target)} · {ex.suggestedSets}{' '}
                              · descanso {ex.suggestedRest}
                            </p>
                          </div>
                          <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                            <span className="font-semibold text-[#006E2D]">
                              Você: {myTotal} {unitShort}
                            </span>
                            <span className="text-[#C4C6CF]">·</span>
                            <span className="font-semibold text-[#E05A47]">
                              {friendName.split(' ')[0]}: {frTotal} {unitShort}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-[#C4C6CF]/50">
              {ch.sharedWorkout.exercises.map((ex) => {
                const myTotal = my?.exerciseTotals?.[ex.exerciseId] ?? 0;
                const frTotal = friend?.exerciseTotals?.[ex.exerciseId] ?? 0;
                const unitShort = ex.unit === 'seconds' ? 's' : 'reps';
                return (
                  <div
                    key={ex.exerciseId}
                    className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#1A1C1E]">{ex.name}</p>
                      <p className="text-xs text-[#43474E] tabular-nums">
                        Meta por treino: {ex.target}{' '}
                        {formatUnitLabel(ex.unit, ex.target)} · {ex.suggestedSets} ·
                        descanso {ex.suggestedRest}
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-xs tabular-nums shrink-0">
                      <span className="font-semibold text-[#006E2D]">
                        Você: {myTotal} {unitShort}
                      </span>
                      <span className="text-[#C4C6CF]">·</span>
                      <span className="font-semibold text-[#E05A47]">
                        {friendName.split(' ')[0]}: {frTotal} {unitShort}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Equilíbrio muscular e descanso */}
        <MuscleBalanceCard
          variant="section"
          mode={hasWeeklyPlan ? 'weekly_plan' : 'program'}
          balance={muscleBalance}
          sessionConflicts={mySessionConflicts}
          sessionsPerWeek={ch.sharedWorkout.sessionsPerWeek}
          scheduledDays={ch.sharedWorkout.scheduledDays}
        />

        {/* Histórico Aberto: Treinos Registrados dos Dois */}
        <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#1A1C1E]">
                Treinos registrados
              </h2>
              <p className="text-xs text-[#43474E] mt-0.5">
                Visível para os dois participantes com detalhes por exercício.
              </p>
            </div>

            <div className="grid grid-cols-3 p-1 rounded-[10px] bg-[#EEEDF1] w-full sm:w-auto">
              {(
                [
                  { id: 'all', label: 'Todos' },
                  { id: 'me', label: 'Meus' },
                  { id: 'friend', label: 'Do amigo' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSessionFilter(opt.id)}
                  className={`min-h-[36px] px-3 rounded-[7px] text-xs font-semibold cursor-pointer transition-colors ${
                    sessionFilter === opt.id
                      ? 'bg-white text-blue-600 shadow-sm'
                      : 'text-[#43474E] hover:text-[#1A1C1E]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {isLoadingDetails && sessions.length === 0 ? (
            <div className="py-8 flex items-center justify-center gap-2 text-sm text-[#43474E]">
              <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
              <span>Carregando treinos do desafio...</span>
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="py-8 text-center space-y-3">
              <p className="text-sm text-[#43474E]">
                {sessionFilter === 'friend'
                  ? `${friendName} ainda não registrou treinos neste desafio.`
                  : 'Nenhum treino registrado ainda neste filtro.'}
              </p>
              {isActive && sessionFilter !== 'friend' && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setEditingSession(null);
                    setLogOpen(true);
                  }}
                >
                  Registrar meu primeiro treino
                </Button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#C4C6CF]/50">
              {filteredSessions.map((ses) => {
                const isMine = ses.userId === myUid;
                const expanded = expandedSessionId === ses.id;
                const metCount = ses.exercises.filter(
                  (e) => e.status === 'target_met' || e.status === 'target_exceeded'
                ).length;
                const sesRoutineName = ses.sessionFocus
                  ? ses.sessionFocus
                  : isMultiWorkout
                  ? inferSessionRoutineName(ses)
                  : null;
                const sesCategoryText =
                  ses.sessionCategory === 'recuperacao_ativa'
                    ? 'Recuperação ativa'
                    : ses.sessionCategory === 'mobilidade'
                    ? 'Mobilidade'
                    : null;

                return (
                  <div key={ses.id} className="py-3.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSessionId(expanded ? null : ses.id)
                      }
                      aria-expanded={expanded}
                      className="w-full flex items-center justify-between gap-3 text-left cursor-pointer min-h-[44px]"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${
                            isMine ? 'bg-[#006E2D]' : 'bg-[#E05A47]'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1A1C1E] truncate">
                            {isMine ? 'Você' : ses.displayName} ·{' '}
                            {formatDateMediumBR(ses.date)}
                          </p>
                          <p className="text-xs text-[#43474E] mt-0.5 tabular-nums">
                            {sesRoutineName ? `${sesRoutineName} · ` : ''}
                            {sesCategoryText && sesCategoryText !== sesRoutineName
                              ? `${sesCategoryText} · `
                              : ''}
                            {ses.status === 'completed' ? 'Concluído' : 'Parcial'} ·{' '}
                            {metCount}/{ses.exercises.length} metas batidas
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-sm font-bold text-[#1A1C1E] tabular-nums">
                          +{ses.pointsEarned} pts
                        </span>
                        {expanded ? (
                          <ChevronUp className="w-4 h-4 text-[#74777F]" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-[#74777F]" />
                        )}
                      </div>
                    </button>

                    {expanded && (
                      <div className="mt-3 pl-5.5 space-y-3">
                        <div className="rounded-[10px] bg-[#FAF9FC] border border-[#C4C6CF]/60 divide-y divide-[#C4C6CF]/40">
                          {ses.exercises.map((ex) => {
                            const statusLabel =
                              ex.status === 'target_exceeded'
                                ? 'Meta superada'
                                : ex.status === 'target_met'
                                ? 'Meta atingida'
                                : ex.status === 'below_target'
                                ? 'Abaixo da meta'
                                : 'Não feito';
                            const statusColor =
                              ex.status === 'target_exceeded' ||
                              ex.status === 'target_met'
                                ? 'text-[#006E2D]'
                                : ex.status === 'below_target'
                                ? 'text-[#904D00]'
                                : 'text-[#BF0715]';
                            const unitShort = ex.unit === 'seconds' ? 's' : 'reps';
                            return (
                              <div
                                key={ex.exerciseId}
                                className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="font-medium text-[#1A1C1E]">
                                  {ex.name}
                                </span>
                                <span className="tabular-nums text-right">
                                  <span className="font-semibold text-[#1A1C1E]">
                                    {ex.actualQuantity} / {ex.target} {unitShort}
                                  </span>
                                  <span className={`ml-2 font-medium ${statusColor}`}>
                                    {statusLabel}
                                  </span>
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {isMine && isActive && (
                          <div className="flex items-center gap-4 text-xs font-semibold">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSession(ses);
                                setLogOpen(true);
                              }}
                              className="inline-flex items-center gap-1.5 text-blue-600 hover:underline min-h-[36px] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteSession(ses)}
                              className="inline-flex items-center gap-1.5 text-[#BF0715] hover:underline min-h-[36px] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Remover</span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Encerrar desafio vigente */}
        {isActive && (
          <section className="pt-4 border-t border-[#C4C6CF]/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#43474E] leading-relaxed">
              Precisa iniciar outro desafio? Encerre o atual pelo placar vigente para os
              dois participantes.
            </p>
            <Button
              variant="secondary"
              onClick={() => setConfirmFinishChallenge(ch)}
              className="shrink-0"
            >
              <Flag className="w-4 h-4" />
              <span>Encerrar desafio</span>
            </Button>
          </section>
        )}

        <LogChallengeWorkoutSheet
          open={logOpen}
          onClose={() => {
            setLogOpen(false);
            setEditingSession(null);
          }}
          challenge={ch}
          editingSession={editingSession}
          lastRoutineName={myLastRoutineName}
        />

        <CreateChallengeSheet
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          preset={createPreset}
          onCreated={() => {
            setSelectedChallengeId(null);
            setListFilter('pending');
          }}
          onOpenActiveChallenge={() => {
            if (activeChallenge) setSelectedChallengeId(activeChallenge.id);
          }}
          onRequestFinishActive={() => {
            if (activeChallenge) setConfirmFinishChallenge(activeChallenge);
          }}
        />

        <ConfirmModal
          open={Boolean(confirmDeleteSession)}
          title="Remover treino do desafio?"
          description="Este treino será apagado e a sua pontuação no desafio será recalculada automaticamente."
          confirmLabel="Remover treino"
          danger
          onCancel={() => setConfirmDeleteSession(null)}
          onConfirm={() => {
            if (!confirmDeleteSession) return;
            const target = confirmDeleteSession;
            setConfirmDeleteSession(null);
            void deleteSharedWorkoutSession(ch, target.id);
          }}
        />

        <ConfirmModal
          open={Boolean(confirmFinishChallenge)}
          title="Encerrar desafio atual?"
          description={
            confirmFinishChallenge
              ? `O desafio "${confirmFinishChallenge.sharedWorkout.name}" será encerrado pelo placar atual (${myPoints} × ${friendPoints} pts) para você e ${friendName}. O resultado fica salvo em Encerrados e você poderá iniciar ou aceitar outro desafio.`
              : ''
          }
          confirmLabel="Encerrar desafio"
          danger
          onCancel={() => setConfirmFinishChallenge(null)}
          onConfirm={() => {
            if (!confirmFinishChallenge) return;
            const target = confirmFinishChallenge;
            setConfirmFinishChallenge(null);
            void finishActiveChallenge(target).then((ok) => {
              if (ok) {
                setListFilter('finished');
              }
            });
          }}
        />
      </div>
    );
  }

  // =========================================================================
  // LIST VIEW: Aba Desafios
  // =========================================================================
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1A1C1E]">
            Desafios
          </h1>
          <p className="text-sm text-[#43474E] mt-0.5">
            Treine o mesmo protocolo com amigos e acompanhe o placar juntos.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshChallenges()}
            disabled={loadingChallenges}
            aria-label="Atualizar desafios"
            className="min-h-[44px] min-w-[44px] rounded-[10px] border border-[#C4C6CF] bg-white hover:bg-[#F4F3F7] flex items-center justify-center text-[#43474E] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 ${loadingChallenges ? 'animate-spin' : ''}`}
            />
          </button>
          <Button onClick={() => openNewChallenge()}>
            <Plus className="w-4 h-4" />
            <span>Novo desafio</span>
          </Button>
        </div>
      </div>

      {challengesError && (
        <ErrorNotice
          message={challengesError}
          actionLabel="Tentar novamente"
          onAction={() => void refreshChallenges()}
        />
      )}

      {/* Segmented Filter Bar */}
      <div className="grid grid-cols-3 p-1 rounded-[12px] bg-[#EEEDF1] w-full sm:max-w-md">
        {(
          [
            { id: 'active', label: `Ativo (${activeChallenges.length})` },
            {
              id: 'pending',
              label:
                incomingCount > 0
                  ? `Convites (${pendingChallenges.length} · ${incomingCount} novo)`
                  : `Convites (${pendingChallenges.length})`,
            },
            { id: 'finished', label: `Encerrados (${finishedChallenges.length})` },
          ] as const
        ).map((tab) => {
          const active = listFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setListFilter(tab.id)}
              aria-pressed={active}
              className={`min-h-[44px] px-2 rounded-[9px] text-xs sm:text-sm font-semibold transition-colors cursor-pointer truncate ${
                active
                  ? 'bg-white text-blue-600 shadow-sm'
                  : 'text-[#43474E] hover:text-[#1A1C1E]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {hasActiveChallenge && activeChallenge && listFilter === 'pending' && (
        <div className="rounded-[12px] border border-[#F0D39A] bg-[#FFF8EB] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#783F00]">
          <p className="leading-relaxed">
            Você já está no desafio{' '}
            <span className="font-semibold">{activeChallenge.sharedWorkout.name}</span>.
            Encerre-o pelo placar atual para aceitar outro convite.
          </p>
          <button
            type="button"
            onClick={() => setSelectedChallengeId(activeChallenge.id)}
            className="font-semibold text-blue-600 hover:underline whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            Ver desafio atual
          </button>
        </div>
      )}

      {/* Loading */}
      {loadingChallenges && challenges.length === 0 ? (
        <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-10 flex items-center justify-center gap-2 text-sm text-[#43474E]">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          <span>Carregando desafios...</span>
        </div>
      ) : visibleList.length === 0 ? (
        <EmptyState
          title={
            listFilter === 'active'
              ? 'Nenhum desafio ativo no momento'
              : listFilter === 'pending'
              ? 'Nenhum convite pendente'
              : 'Nenhum desafio encerrado ainda'
          }
          description={
            listFilter === 'active'
              ? 'Você pode participar de 1 desafio ativo por vez. Escolha um ou mais treinos, defina 1 semana ou 1 mês e convide um amigo.'
              : listFilter === 'pending'
              ? 'Quando você enviar ou receber convites de desafio, eles aparecerão aqui.'
              : 'Desafios concluídos ficam salvos aqui com placar final e opção de revanche.'
          }
          actionLabel={listFilter === 'active' ? 'Criar meu primeiro desafio' : undefined}
          onAction={listFilter === 'active' ? () => openNewChallenge() : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleList.map((ch) => {
            const { isCreator, friendName, friendUid } = getParticipantNames(ch, myUid);
            const isIncomingEmail =
              ch.status === 'pending' &&
              ch.inviteMethod === 'email' &&
              ch.opponentId === myUid;
            const pList = progressByChallengeId[ch.id] ?? [];
            const { my, friend } = getParticipantProgress(pList, myUid, friendUid);
            const myPoints = my?.points ?? 0;
            const friendPoints = friend?.points ?? 0;
            const daysLeft = getChallengeDaysRemaining(ch.endDate, todayISO);
            const delta = myPoints - friendPoints;

            if (ch.status === 'pending') {
              return (
                <div
                  key={ch.id}
                  className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-semibold text-[#1A1C1E]">
                        {ch.sharedWorkout.name}
                      </h3>
                      <span className="text-xs font-medium text-[#904D00] shrink-0">
                        {isIncomingEmail ? 'Convite recebido' : 'Aguardando amigo'}
                      </span>
                    </div>
                    <p className="text-sm text-[#43474E]">
                      {isIncomingEmail
                        ? `${ch.creatorName} desafiou você`
                        : ch.inviteMethod === 'link'
                        ? 'Convite por link compartilhável'
                        : `Enviado para ${ch.opponentName}`}
                    </p>
                    <p className="text-xs text-[#74777F] tabular-nums">
                      {ch.periodType === 'week' ? 'Semana · 7 dias' : 'Mês · 30 dias'} ·{' '}
                      {(() => {
                        const grpCount = groupChallengeExercises(
                          ch.sharedWorkout.exercises
                        ).length;
                        return grpCount > 1 ? `${grpCount} treinos · ` : '';
                      })()}
                      {ch.sharedWorkout.exercises.length} exercícios ·{' '}
                      {ch.sharedWorkout.sessionsPerWeek}x por semana
                    </p>
                  </div>

                  {isIncomingEmail ? (
                    <div className="space-y-2">
                      <div className="flex gap-2.5">
                        <Button
                          variant="secondary"
                          fullWidth
                          disabled={actingInviteId === ch.id}
                          onClick={() => {
                            setActingInviteId(ch.id);
                            void declineChallenge(ch).finally(() =>
                              setActingInviteId(null)
                            );
                          }}
                        >
                          Recusar
                        </Button>
                        <Button
                          fullWidth
                          disabled={actingInviteId === ch.id || hasActiveChallenge}
                          onClick={() => {
                            setActingInviteId(ch.id);
                            void acceptIncomingEmailChallenge(ch).finally(() =>
                              setActingInviteId(null)
                            );
                          }}
                        >
                          Aceitar
                        </Button>
                      </div>
                      {hasActiveChallenge && (
                        <p className="text-[11px] text-[#783F00]">
                          Encerre seu desafio atual para aceitar este convite.
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="flex gap-2.5">
                      {ch.inviteMethod === 'link' ? (
                        <>
                          <Button
                            variant="secondary"
                            fullWidth
                            onClick={() => void handleCopyInvite(ch)}
                          >
                            {copiedId === ch.id ? (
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
                          <Button
                            fullWidth
                            onClick={() => void handleShareInvite(ch)}
                          >
                            <Share2 className="w-4 h-4" />
                            <span>Enviar</span>
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="secondary"
                          fullWidth
                          onClick={() => setConfirmCancelChallenge(ch)}
                        >
                          Cancelar convite
                        </Button>
                      )}
                    </div>
                  )}
                  {isCreator && ch.inviteMethod === 'link' && (
                    <button
                      type="button"
                      onClick={() => setConfirmCancelChallenge(ch)}
                      className="text-xs font-medium text-[#74777F] hover:text-[#BF0715] self-start cursor-pointer"
                    >
                      Cancelar convite
                    </button>
                  )}
                </div>
              );
            }

            const statusText =
              ch.status === 'finished'
                ? delta > 0
                  ? `Vitória por ${delta} pts`
                  : delta < 0
                  ? `${friendName.split(' ')[0]} venceu`
                  : 'Empate'
                : delta > 0
                ? `Você lidera (+${delta})`
                : delta < 0
                ? `${friendName.split(' ')[0]} lidera (+${Math.abs(delta)})`
                : 'Empatado';

            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChallengeId(ch.id)}
                className="bg-white rounded-[16px] border border-[#C4C6CF]/70 hover:border-blue-400 p-5 text-left space-y-4 transition-colors cursor-pointer"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-[#1A1C1E] truncate">
                      {ch.sharedWorkout.name}
                    </h3>
                    <p className="text-xs text-[#43474E] mt-0.5 tabular-nums">
                      vs {friendName} · {ch.periodType === 'week' ? 'Semana' : 'Mês'} ·{' '}
                      {ch.status === 'finished'
                        ? 'Encerrado'
                        : daysLeft === 1
                        ? 'Último dia'
                        : `${daysLeft}d restantes`}
                    </p>
                  </div>
                  <Trophy
                    className={`w-4 h-4 shrink-0 ${
                      delta > 0 ? 'text-[#006E2D]' : 'text-[#74777F]'
                    }`}
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline justify-between tabular-nums">
                    <span className="text-2xl font-bold text-[#1A1C1E]">
                      {myPoints}{' '}
                      <span className="text-sm font-medium text-[#74777F]">×</span>{' '}
                      {friendPoints}
                      <span className="text-xs font-medium text-[#74777F] ml-1">
                        pts
                      </span>
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        delta > 0
                          ? 'text-[#006E2D]'
                          : delta < 0
                          ? 'text-[#E05A47]'
                          : 'text-[#43474E]'
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                  <DuelComparativeBar
                    myPoints={myPoints}
                    friendPoints={friendPoints}
                  />
                </div>
              </button>
            );
          })}
        </div>
      )}

      <CreateChallengeSheet
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        preset={createPreset}
        onCreated={(id) => {
          setListFilter('pending');
          setSelectedChallengeId(null);
          void id;
        }}
        onOpenActiveChallenge={() => {
          if (activeChallenge) setSelectedChallengeId(activeChallenge.id);
        }}
        onRequestFinishActive={() => {
          if (activeChallenge) setConfirmFinishChallenge(activeChallenge);
        }}
      />

      <ConfirmModal
        open={Boolean(confirmCancelChallenge)}
        title="Cancelar este convite?"
        description="O link ou convite deixará de funcionar e o desafio será encerrado."
        confirmLabel="Cancelar convite"
        danger
        onCancel={() => setConfirmCancelChallenge(null)}
        onConfirm={() => {
          if (!confirmCancelChallenge) return;
          const target = confirmCancelChallenge;
          setConfirmCancelChallenge(null);
          void declineChallenge(target);
        }}
      />

      <ConfirmModal
        open={Boolean(confirmFinishChallenge)}
        title="Encerrar desafio atual?"
        description={
          confirmFinishChallenge
            ? `O desafio "${confirmFinishChallenge.sharedWorkout.name}" será encerrado pelo placar atual para os dois participantes. O resultado fica salvo em Encerrados e você poderá iniciar ou aceitar outro desafio.`
            : ''
        }
        confirmLabel="Encerrar desafio"
        danger
        onCancel={() => setConfirmFinishChallenge(null)}
        onConfirm={() => {
          if (!confirmFinishChallenge) return;
          const target = confirmFinishChallenge;
          setConfirmFinishChallenge(null);
          void finishActiveChallenge(target).then((ok) => {
            if (ok) {
              setListFilter('finished');
            }
          });
        }}
      />
    </div>
  );
};

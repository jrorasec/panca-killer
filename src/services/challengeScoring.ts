import {
  Challenge,
  ChallengeExerciseConfig,
  ChallengePeriodType,
  ChallengeProgress,
  ChallengeSession,
  ChallengeSessionExerciseResult,
  DayOfWeek,
  SharedWorkout,
} from '../types/domain';
import { addDays, diffDays, getDayOfWeek } from './dateService';

export const SCORING_RULES = {
  completedWorkout: 10,
  partialWorkout: 5,
  targetMet: 2,
  streakStepBonus: 5,
} as const;

export interface ChallengeAchievement {
  id: string;
  label: string;
  description: string;
  owner: 'me' | 'friend' | 'both';
}

export function buildChallengePeriodDates(
  periodType: ChallengePeriodType,
  startDateISO: string
): { startDate: string; endDate: string; totalDays: number } {
  const totalDays = periodType === 'week' ? 7 : 30;
  return {
    startDate: startDateISO,
    endDate: addDays(startDateISO, totalDays - 1),
    totalDays,
  };
}

export function getPlannedWorkoutsCount(
  periodType: ChallengePeriodType,
  sessionsPerWeek: number
): number {
  const clamped = Math.max(1, Math.min(7, Math.round(sessionsPerWeek)));
  if (periodType === 'week') return clamped;
  return Math.min(30, Math.max(1, Math.round((clamped * 30) / 7)));
}

export function getChallengeDaysRemaining(
  endDateISO: string,
  todayISO: string
): number {
  const remaining = diffDays(todayISO, endDateISO) + 1;
  return Math.max(0, remaining);
}

export function getChallengeDates(
  startDateISO: string,
  endDateISO: string
): string[] {
  const total = Math.max(1, Math.min(31, diffDays(startDateISO, endDateISO) + 1));
  return Array.from({ length: total }, (_, idx) => addDays(startDateISO, idx));
}

export function evaluateChallengeExerciseStatus(
  actualQuantity: number,
  target: number
): ChallengeSessionExerciseResult['status'] {
  if (actualQuantity <= 0) return 'not_done';
  if (actualQuantity > target) return 'target_exceeded';
  if (actualQuantity === target) return 'target_met';
  return 'below_target';
}

export interface ChallengeWorkoutGroup {
  name: string;
  exercises: ChallengeExerciseConfig[];
}

export function groupChallengeExercises(
  exercises: ChallengeExerciseConfig[]
): ChallengeWorkoutGroup[] {
  const groups: ChallengeWorkoutGroup[] = [];
  const indexByName = new Map<string, number>();
  for (const ex of exercises) {
    const label = ex.routineName?.trim() || 'Treino';
    const existingIdx = indexByName.get(label);
    if (existingIdx !== undefined) {
      groups[existingIdx].exercises.push(ex);
    } else {
      indexByName.set(label, groups.length);
      groups.push({ name: label, exercises: [ex] });
    }
  }
  return groups;
}

export function inferSessionRoutineName(session: ChallengeSession): string | null {
  const firstWithName = session.exercises.find((e) => Boolean(e.routineName?.trim()));
  return firstWithName?.routineName?.trim() ?? null;
}

export function buildChallengeSessionResults(
  sharedWorkout: SharedWorkout,
  quantitiesByExerciseId: Record<string, number>,
  selectedRoutineName?: string,
  explicitExercises?: ChallengeExerciseConfig[]
): {
  exercises: ChallengeSessionExerciseResult[];
  status: 'completed' | 'partial';
  pointsEarned: number;
  hasAnyPositive: boolean;
} {
  let targetList: ChallengeExerciseConfig[];
  if (explicitExercises && explicitExercises.length > 0) {
    targetList = explicitExercises;
  } else {
    const groups = groupChallengeExercises(sharedWorkout.exercises);
    const activeGroup =
      groups.length > 1 && selectedRoutineName
        ? groups.find((g) => g.name === selectedRoutineName) ?? groups[0]
        : null;
    targetList = activeGroup ? activeGroup.exercises : sharedWorkout.exercises;
  }

  const exercises: ChallengeSessionExerciseResult[] = targetList.map(
    (cfg: ChallengeExerciseConfig) => {
      const raw = quantitiesByExerciseId[cfg.exerciseId] ?? 0;
      const actualQuantity = Math.max(0, Math.min(100000, Math.floor(raw)));
      return {
        exerciseId: cfg.exerciseId,
        name: cfg.name,
        unit: cfg.unit,
        target: cfg.target,
        actualQuantity,
        status: evaluateChallengeExerciseStatus(actualQuantity, cfg.target),
        ...(cfg.routineName ? { routineName: cfg.routineName } : {}),
      };
    }
  );

  const positiveCount = exercises.filter((e) => e.actualQuantity > 0).length;
  const targetsMetCount = exercises.filter(
    (e) => e.status === 'target_met' || e.status === 'target_exceeded'
  ).length;
  const status: 'completed' | 'partial' =
    positiveCount === exercises.length && exercises.length > 0
      ? 'completed'
      : 'partial';
  const basePoints =
    status === 'completed'
      ? SCORING_RULES.completedWorkout
      : SCORING_RULES.partialWorkout;
  const pointsEarned =
    positiveCount === 0 ? 0 : basePoints + targetsMetCount * SCORING_RULES.targetMet;

  return {
    exercises,
    status,
    pointsEarned,
    hasAnyPositive: positiveCount > 0,
  };
}

function getEffectiveScheduledDates(
  startDateISO: string,
  endDateISO: string,
  scheduledDays: DayOfWeek[] | undefined,
  cutoffDateISO: string
): string[] {
  if (!scheduledDays || scheduledDays.length === 0) return [];
  const all = getChallengeDates(startDateISO, endDateISO);
  return all.filter(
    (d) => d <= cutoffDateISO && scheduledDays.includes(getDayOfWeek(d))
  );
}

export function computeChallengeProgress(
  challenge: Challenge,
  userId: string,
  displayName: string,
  allChallengeSessions: ChallengeSession[],
  todayISO: string
): ChallengeProgress {
  const periodDates = getChallengeDates(challenge.startDate, challenge.endDate);
  const dateSet = new Set(periodDates);

  // Deduplicate by date keeping the latest updated session for that day
  const byDate = new Map<string, ChallengeSession>();
  for (const ses of allChallengeSessions) {
    if (ses.userId !== userId) continue;
    if (!dateSet.has(ses.date)) continue;
    const prev = byDate.get(ses.date);
    if (!prev || ses.updatedAt >= prev.updatedAt) {
      byDate.set(ses.date, ses);
    }
  }

  const sessions = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  let completedWorkouts = 0;
  let partialWorkouts = 0;
  let targetsMet = 0;
  let totalTargets = 0;
  const exerciseTotals: Record<string, number> = {};

  for (const ex of challenge.sharedWorkout.exercises) {
    exerciseTotals[ex.exerciseId] = 0;
  }

  for (const ses of sessions) {
    if (ses.status === 'completed') {
      completedWorkouts += 1;
    } else {
      partialWorkouts += 1;
    }
    for (const ex of ses.exercises) {
      totalTargets += 1;
      if (ex.status === 'target_met' || ex.status === 'target_exceeded') {
        targetsMet += 1;
      }
      exerciseTotals[ex.exerciseId] =
        (exerciseTotals[ex.exerciseId] ?? 0) + ex.actualQuantity;
    }
  }

  const activeDates = sessions.map((s) => s.date).slice(0, 31);
  const activeDateSet = new Set(activeDates);

  // Streak calculation preserving rest days
  let currentStreak = 0;
  let bestStreak = 0;
  let streakBonusPoints = 0;

  const scheduledDays = challenge.sharedWorkout.scheduledDays;
  const cutoffDate = todayISO < challenge.endDate ? todayISO : challenge.endDate;

  if (scheduledDays && scheduledDays.length > 0) {
    // Walk through challenge dates in order:
    // - On scheduled days: if trained, increment streak; if past without training, break streak.
    // - On rest days: if trained (extra/rescheduled), increment streak; otherwise preserve streak.
    const scheduledPastOrToday = new Set(
      getEffectiveScheduledDates(
        challenge.startDate,
        challenge.endDate,
        scheduledDays,
        cutoffDate
      )
    );
    let running = 0;
    for (const d of periodDates) {
      if (d > cutoffDate && !activeDateSet.has(d)) continue;
      if (activeDateSet.has(d)) {
        running += 1;
        if (running >= 2) streakBonusPoints += SCORING_RULES.streakStepBonus;
        if (running > bestStreak) bestStreak = running;
      } else if (d < todayISO && scheduledPastOrToday.has(d)) {
        running = 0;
      }
    }
    currentStreak = running;
  } else {
    // Flexible frequency: count consecutive recorded workouts without missing a full week's quota
    let running = 0;
    const weekBuckets: string[][] = [];
    for (let i = 0; i < periodDates.length; i += 7) {
      weekBuckets.push(periodDates.slice(i, i + 7));
    }
    for (const bucket of weekBuckets) {
      const bucketEnd = bucket[bucket.length - 1];
      let bucketTrained = 0;
      for (const d of bucket) {
        if (activeDateSet.has(d)) {
          bucketTrained += 1;
          running += 1;
          if (running >= 2) streakBonusPoints += SCORING_RULES.streakStepBonus;
          if (running > bestStreak) bestStreak = running;
        }
      }
      const bucketTarget =
        bucket.length < 7
          ? Math.max(
              1,
              Math.round((challenge.sharedWorkout.sessionsPerWeek * bucket.length) / 7)
            )
          : challenge.sharedWorkout.sessionsPerWeek;
      if (bucketEnd < todayISO && bucketTrained < bucketTarget) {
        running = 0;
      }
    }
    currentStreak = running;
  }

  const plannedWorkouts = getPlannedWorkoutsCount(
    challenge.periodType,
    challenge.sharedWorkout.sessionsPerWeek
  );

  const points =
    completedWorkouts * SCORING_RULES.completedWorkout +
    partialWorkouts * SCORING_RULES.partialWorkout +
    targetsMet * SCORING_RULES.targetMet +
    streakBonusPoints;

  return {
    id: userId,
    challengeId: challenge.id,
    userId,
    displayName,
    points,
    completedWorkouts,
    partialWorkouts,
    plannedWorkouts,
    targetsMet,
    totalTargets,
    currentStreak,
    bestStreak,
    activeDates,
    exerciseTotals,
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyChallengeProgress(
  challenge: Challenge,
  userId: string,
  displayName: string
): ChallengeProgress {
  const exerciseTotals: Record<string, number> = {};
  for (const ex of challenge.sharedWorkout.exercises) {
    exerciseTotals[ex.exerciseId] = 0;
  }
  return {
    id: userId,
    challengeId: challenge.id,
    userId,
    displayName,
    points: 0,
    completedWorkouts: 0,
    partialWorkouts: 0,
    plannedWorkouts: getPlannedWorkoutsCount(
      challenge.periodType,
      challenge.sharedWorkout.sessionsPerWeek
    ),
    targetsMet: 0,
    totalTargets: 0,
    currentStreak: 0,
    bestStreak: 0,
    activeDates: [],
    exerciseTotals,
    updatedAt: new Date().toISOString(),
  };
}

export function computeChallengeAchievements(
  myProgress: ChallengeProgress | undefined,
  friendProgress: ChallengeProgress | undefined
): ChallengeAchievement[] {
  const achievements: ChallengeAchievement[] = [];
  const my = myProgress;
  const fr = friendProgress;

  if (my && fr) {
    if (my.points > fr.points && my.points > 0) {
      achievements.push({
        id: 'leader',
        label: 'Líder da rodada',
        description: `${my.displayName} está na frente por ${my.points - fr.points} pts`,
        owner: 'me',
      });
    } else if (fr.points > my.points && fr.points > 0) {
      achievements.push({
        id: 'leader',
        label: 'Líder da rodada',
        description: `${fr.displayName} está na frente por ${fr.points - my.points} pts`,
        owner: 'friend',
      });
    }
  }

  const myStreak = (my?.bestStreak ?? 0) >= 3;
  const frStreak = (fr?.bestStreak ?? 0) >= 3;
  if (myStreak || frStreak) {
    achievements.push({
      id: 'streak_3',
      label: 'Sequência de 3',
      description: 'Manteve 3 treinos seguidos sem falhar',
      owner: myStreak && frStreak ? 'both' : myStreak ? 'me' : 'friend',
    });
  }

  const myPerfect = Boolean(
    my && my.totalTargets > 0 && my.targetsMet === my.totalTargets
  );
  const frPerfect = Boolean(
    fr && fr.totalTargets > 0 && fr.targetsMet === fr.totalTargets
  );
  if (myPerfect || frPerfect) {
    achievements.push({
      id: 'full_targets',
      label: 'Meta cheia',
      description: 'Atingiu 100% das metas nos exercícios registrados',
      owner: myPerfect && frPerfect ? 'both' : myPerfect ? 'me' : 'friend',
    });
  }

  const myGoal = Boolean(
    my && my.plannedWorkouts > 0 && my.completedWorkouts >= my.plannedWorkouts
  );
  const frGoal = Boolean(
    fr && fr.plannedWorkouts > 0 && fr.completedWorkouts >= fr.plannedWorkouts
  );
  if (myGoal || frGoal) {
    achievements.push({
      id: 'undefeated',
      label: 'Meta do período',
      description: 'Completou todos os treinos previstos no desafio',
      owner: myGoal && frGoal ? 'both' : myGoal ? 'me' : 'friend',
    });
  }

  const myFirst = Boolean(
    my && my.completedWorkouts + my.partialWorkouts >= 1
  );
  const frFirst = Boolean(
    fr && fr.completedWorkouts + fr.partialWorkouts >= 1
  );
  if (myFirst || frFirst) {
    achievements.push({
      id: 'first_step',
      label: 'Primeiro passo',
      description: 'Primeiro treino compartilhado registrado',
      owner: myFirst && frFirst ? 'both' : myFirst ? 'me' : 'friend',
    });
  }

  return achievements;
}

export async function hashEmail(email: string): Promise<string> {
  const normalized = email.trim().toLowerCase();
  const encoder = new TextEncoder();
  const data = encoder.encode(normalized);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

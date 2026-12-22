import { EXERCISE_MAP } from '../data/exerciseCatalog';
import {
  WEEK_DAYS_ORDER,
  WORKOUT_AE_EXERCISE_MAP,
} from '../data/workoutsAE';
import {
  ChallengeDayPlan,
  ChallengeExerciseConfig,
  ChallengeSession,
  DayOfWeek,
} from '../types/domain';
import { groupChallengeExercises } from './challengeScoring';
import {
  diffDays,
  getDayIsoIndex,
  getDayShort,
} from './dateService';

export interface MuscleGroupCoverage {
  name: string;
  exerciseCount: number;
  routineNames: string[];
  isRepeatedAcrossRoutines: boolean;
}

export interface ConsecutiveDayPair {
  from: DayOfWeek;
  to: DayOfWeek;
  label: string;
  overlappingGroups?: string[];
}

export interface SessionMuscleConflict {
  firstDate: string;
  secondDate: string;
  overlappingGroups: string[];
}

export interface ProgramMuscleBalance {
  status: 'empty' | 'balanced' | 'overlap';
  totalRoutines: number;
  groups: MuscleGroupCoverage[];
  overlappingGroups: MuscleGroupCoverage[];
  consecutiveDayPairs: ConsecutiveDayPair[];
  hasHighFlexibleFrequency: boolean;
  suggestedAlternatingDays: DayOfWeek[] | null;
  maxExercisesInGroup: number;
}

const NON_FATIGUE_GROUPS = new Set(['Mobilidade', 'Movimento leve']);

export function isFatigueMuscleGroup(group: string): boolean {
  return !NON_FATIGUE_GROUPS.has(group.trim());
}

export function resolveExerciseMuscleGroup(
  exerciseId: string,
  fallback?: string
): string {
  const fromAE = WORKOUT_AE_EXERCISE_MAP[exerciseId]?.muscleGroup?.trim();
  if (fromAE) return fromAE;
  const fromCatalog = EXERCISE_MAP[exerciseId]?.muscleGroup?.trim();
  if (fromCatalog) return fromCatalog;
  if (fallback && fallback.trim()) return fallback.trim();
  return 'Geral';
}

export function formatMuscleGroupListPT(names: string[]): string {
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} e ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

export function formatRoutineMuscleAreas(
  exercises: ChallengeExerciseConfig[]
): string {
  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const ex of exercises) {
    const group = resolveExerciseMuscleGroup(ex.exerciseId, ex.muscleGroup);
    if (!seen.has(group)) {
      seen.add(group);
      ordered.push(group);
    }
  }
  return ordered.join(' · ');
}

export function getConsecutiveDayPairs(
  days: DayOfWeek[] | undefined
): ConsecutiveDayPair[] {
  if (!days || days.length <= 1) return [];
  const unique = Array.from(new Set(days)).sort(
    (a, b) => getDayIsoIndex(a) - getDayIsoIndex(b)
  );
  const pairs: ConsecutiveDayPair[] = [];
  for (let i = 0; i < unique.length - 1; i++) {
    const a = unique[i];
    const b = unique[i + 1];
    if (getDayIsoIndex(b) - getDayIsoIndex(a) === 1) {
      pairs.push({
        from: a,
        to: b,
        label: `${getDayShort(a)} e ${getDayShort(b)}`,
      });
    }
  }
  if (unique.includes('sun') && unique.includes('mon')) {
    pairs.push({
      from: 'sun',
      to: 'mon',
      label: `${getDayShort('sun')} e ${getDayShort('mon')}`,
    });
  }
  return pairs;
}

export function suggestAlternatingDays(count: number): DayOfWeek[] | null {
  if (count <= 0 || count > 3) {
    if (count === 4) return ['mon', 'wed', 'fri', 'sat'];
    return null;
  }
  if (count === 1) return ['mon'];
  if (count === 2) return ['mon', 'thu'];
  return ['mon', 'wed', 'fri'];
}

export function analyzeWeeklyPlanMuscleBalance(
  weeklyPlan: ChallengeDayPlan[]
): ProgramMuscleBalance {
  const activeDays = weeklyPlan.filter(
    (d) => d.category !== 'descanso' && d.exercises.length > 0
  );
  if (activeDays.length === 0) {
    return {
      status: 'empty',
      totalRoutines: 0,
      groups: [],
      overlappingGroups: [],
      consecutiveDayPairs: [],
      hasHighFlexibleFrequency: false,
      suggestedAlternatingDays: null,
      maxExercisesInGroup: 1,
    };
  }

  const byDay = new Map<DayOfWeek, ChallengeDayPlan>();
  for (const d of weeklyPlan) {
    byDay.set(d.day, d);
  }

  const strengtheningDays = activeDays.filter(
    (d) => d.category === 'fortalecimento'
  );

  // Detect adjacent strengthening days (including Sunday -> Monday wrap-around)
  const consecutiveDayPairs: ConsecutiveDayPair[] = [];
  const overlappingMuscleNames = new Set<string>();
  const overlapRoutinesByMuscle = new Map<string, Set<string>>();

  for (let i = 0; i < WEEK_DAYS_ORDER.length; i++) {
    const aDay = WEEK_DAYS_ORDER[i];
    const bDay = WEEK_DAYS_ORDER[(i + 1) % WEEK_DAYS_ORDER.length];
    const aPlan = byDay.get(aDay);
    const bPlan = byDay.get(bDay);
    if (!aPlan || !bPlan) continue;
    if (
      aPlan.category !== 'fortalecimento' ||
      bPlan.category !== 'fortalecimento'
    ) {
      continue;
    }

    const aGroups = new Set<string>();
    for (const ex of aPlan.exercises) {
      const g = resolveExerciseMuscleGroup(ex.exerciseId, ex.muscleGroup);
      if (isFatigueMuscleGroup(g)) aGroups.add(g);
    }
    const shared: string[] = [];
    const seenShared = new Set<string>();
    for (const ex of bPlan.exercises) {
      const g = resolveExerciseMuscleGroup(ex.exerciseId, ex.muscleGroup);
      if (isFatigueMuscleGroup(g) && aGroups.has(g) && !seenShared.has(g)) {
        seenShared.add(g);
        shared.push(g);
        overlappingMuscleNames.add(g);
        let rSet = overlapRoutinesByMuscle.get(g);
        if (!rSet) {
          rSet = new Set();
          overlapRoutinesByMuscle.set(g, rSet);
        }
        rSet.add(getDayShort(aDay));
        rSet.add(getDayShort(bDay));
      }
    }

    consecutiveDayPairs.push({
      from: aDay,
      to: bDay,
      label: `${getDayShort(aDay)} e ${getDayShort(bDay)}`,
      overlappingGroups: shared.sort((x, y) => x.localeCompare(y, 'pt-BR')),
    });
  }

  // Coverage across the week (all active days)
  const byMuscle = new Map<
    string,
    { exerciseCount: number; dayLabels: string[]; daySet: Set<string> }
  >();
  for (const dayPlan of activeDays) {
    const dayLabel = getDayShort(dayPlan.day);
    for (const ex of dayPlan.exercises) {
      const muscle = resolveExerciseMuscleGroup(ex.exerciseId, ex.muscleGroup);
      let entry = byMuscle.get(muscle);
      if (!entry) {
        entry = { exerciseCount: 0, dayLabels: [], daySet: new Set() };
        byMuscle.set(muscle, entry);
      }
      entry.exerciseCount += 1;
      if (!entry.daySet.has(dayLabel)) {
        entry.daySet.add(dayLabel);
        entry.dayLabels.push(dayLabel);
      }
    }
  }

  const groups: MuscleGroupCoverage[] = Array.from(byMuscle.entries())
    .map(([name, info]) => ({
      name,
      exerciseCount: info.exerciseCount,
      routineNames: overlapRoutinesByMuscle.has(name)
        ? Array.from(overlapRoutinesByMuscle.get(name)!)
        : info.dayLabels,
      isRepeatedAcrossRoutines: overlappingMuscleNames.has(name),
    }))
    .sort((a, b) => {
      if (a.isRepeatedAcrossRoutines !== b.isRepeatedAcrossRoutines) {
        return a.isRepeatedAcrossRoutines ? -1 : 1;
      }
      const aFatigue = isFatigueMuscleGroup(a.name);
      const bFatigue = isFatigueMuscleGroup(b.name);
      if (aFatigue !== bFatigue) return aFatigue ? -1 : 1;
      return (
        b.exerciseCount - a.exerciseCount ||
        a.name.localeCompare(b.name, 'pt-BR')
      );
    });

  const overlappingGroups = groups.filter((g) => g.isRepeatedAcrossRoutines);
  const status: ProgramMuscleBalance['status'] =
    overlappingGroups.length > 0 || consecutiveDayPairs.length > 0
      ? 'overlap'
      : 'balanced';

  const maxExercisesInGroup = Math.max(
    1,
    ...groups.map((g) => g.exerciseCount)
  );

  return {
    status,
    totalRoutines: strengtheningDays.length,
    groups,
    overlappingGroups,
    consecutiveDayPairs,
    hasHighFlexibleFrequency: false,
    suggestedAlternatingDays: null,
    maxExercisesInGroup,
  };
}

export function analyzeProgramMuscleBalance(input: {
  exercises: ChallengeExerciseConfig[];
  sessionsPerWeek: number;
  scheduledDays?: DayOfWeek[];
}): ProgramMuscleBalance {
  const { exercises, sessionsPerWeek, scheduledDays } = input;
  if (exercises.length === 0) {
    return {
      status: 'empty',
      totalRoutines: 0,
      groups: [],
      overlappingGroups: [],
      consecutiveDayPairs: [],
      hasHighFlexibleFrequency: false,
      suggestedAlternatingDays: null,
      maxExercisesInGroup: 1,
    };
  }

  const routineGroups = groupChallengeExercises(exercises);
  const totalRoutines = routineGroups.length;

  const byMuscle = new Map<
    string,
    { exerciseCount: number; routineSet: Set<string>; routineNames: string[] }
  >();

  for (const rGroup of routineGroups) {
    for (const ex of rGroup.exercises) {
      const muscle = resolveExerciseMuscleGroup(ex.exerciseId, ex.muscleGroup);
      let entry = byMuscle.get(muscle);
      if (!entry) {
        entry = { exerciseCount: 0, routineSet: new Set(), routineNames: [] };
        byMuscle.set(muscle, entry);
      }
      entry.exerciseCount += 1;
      if (!entry.routineSet.has(rGroup.name)) {
        entry.routineSet.add(rGroup.name);
        entry.routineNames.push(rGroup.name);
      }
    }
  }

  const groups: MuscleGroupCoverage[] = Array.from(byMuscle.entries())
    .map(([name, info]) => ({
      name,
      exerciseCount: info.exerciseCount,
      routineNames: info.routineNames,
      isRepeatedAcrossRoutines:
        isFatigueMuscleGroup(name) &&
        totalRoutines > 1 &&
        info.routineNames.length > 1,
    }))
    .sort(
      (a, b) =>
        b.routineNames.length - a.routineNames.length ||
        b.exerciseCount - a.exerciseCount ||
        a.name.localeCompare(b.name, 'pt-BR')
    );

  const overlappingGroups = groups.filter((g) => g.isRepeatedAcrossRoutines);
  const hasFixedDays = Boolean(scheduledDays && scheduledDays.length > 0);
  const consecutiveDayPairs = hasFixedDays
    ? getConsecutiveDayPairs(scheduledDays)
    : [];
  const hasHighFlexibleFrequency = !hasFixedDays && sessionsPerWeek >= 4;

  const hasDayConflict =
    consecutiveDayPairs.length > 0 || hasHighFlexibleFrequency;
  const status: ProgramMuscleBalance['status'] =
    overlappingGroups.length > 0 || hasDayConflict ? 'overlap' : 'balanced';

  const suggestedDays =
    hasFixedDays &&
    scheduledDays &&
    consecutiveDayPairs.length > 0 &&
    scheduledDays.length <= 3
      ? suggestAlternatingDays(scheduledDays.length)
      : null;

  const maxExercisesInGroup = Math.max(
    1,
    ...groups.map((g) => g.exerciseCount)
  );

  return {
    status,
    totalRoutines,
    groups,
    overlappingGroups,
    consecutiveDayPairs,
    hasHighFlexibleFrequency,
    suggestedAlternatingDays: suggestedDays,
    maxExercisesInGroup,
  };
}

export function analyzeConsecutiveSessionConflicts(
  sessions: ChallengeSession[],
  userId: string
): SessionMuscleConflict[] {
  if (!userId || sessions.length <= 1) return [];

  const byDate = new Map<string, ChallengeSession>();
  for (const ses of sessions) {
    if (ses.userId !== userId) continue;
    // Active recovery and mobility do not cause consecutive-day fatigue conflicts
    if (
      ses.sessionCategory === 'mobilidade' ||
      ses.sessionCategory === 'recuperacao_ativa'
    ) {
      continue;
    }
    const prev = byDate.get(ses.date);
    if (!prev || ses.updatedAt >= prev.updatedAt) {
      byDate.set(ses.date, ses);
    }
  }

  const ordered = Array.from(byDate.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const conflicts: SessionMuscleConflict[] = [];
  for (let i = 0; i < ordered.length - 1; i++) {
    const prev = ordered[i];
    const curr = ordered[i + 1];
    if (diffDays(prev.date, curr.date) !== 1) continue;

    const prevGroups = new Set<string>();
    for (const ex of prev.exercises) {
      if (ex.actualQuantity <= 0) continue;
      const g = resolveExerciseMuscleGroup(ex.exerciseId);
      if (isFatigueMuscleGroup(g)) prevGroups.add(g);
    }

    const overlapSet = new Set<string>();
    for (const ex of curr.exercises) {
      if (ex.actualQuantity <= 0) continue;
      const group = resolveExerciseMuscleGroup(ex.exerciseId);
      if (isFatigueMuscleGroup(group) && prevGroups.has(group)) {
        overlapSet.add(group);
      }
    }

    if (overlapSet.size > 0) {
      conflicts.push({
        firstDate: prev.date,
        secondDate: curr.date,
        overlappingGroups: Array.from(overlapSet).sort((a, b) =>
          a.localeCompare(b, 'pt-BR')
        ),
      });
    }
  }

  return conflicts.reverse();
}

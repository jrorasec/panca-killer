import { EXERCISE_MAP } from '../data/exerciseCatalog';
import {
  AppDatabase,
  ExerciseLog,
  ProgramWeek,
  Routine,
  RoutineExercise,
  SessionExercise,
  SessionStatus,
  WorkoutSession,
} from '../types/domain';
import { getWeekBounds } from './dateService';
import {
  computeDerivedSessionStatus,
  getExerciseSessionStatus,
} from './progressionEngine';

export interface DerivedSessionView {
  session: WorkoutSession;
  routine: Routine;
  week: ProgramWeek;
  derivedStatus: SessionStatus;
  exercises: Array<{
    sessionExercise: SessionExercise;
    routineExercise?: RoutineExercise;
    exerciseName: string;
    muscleGroup: string;
    measurementConvention: string;
    isUnilateral: boolean;
    log?: ExerciseLog;
    exerciseStatus: ReturnType<typeof getExerciseSessionStatus>;
  }>;
  activeCount: number;
  positiveLoggedCount: number;
  targetsMetCount: number;
  dailyProgressPercent: number;
}

export function buildLogsMap(logs: ExerciseLog[]): Record<string, ExerciseLog> {
  const map: Record<string, ExerciseLog> = {};
  for (const l of logs) {
    map[l.sessionExerciseId] = l;
  }
  return map;
}

export function getSessionView(
  db: AppDatabase,
  sessionId: string
): DerivedSessionView | null {
  const session = db.workoutSessions.find((s) => s.id === sessionId);
  if (!session) return null;
  const routine = db.routines.find((r) => r.id === session.routineId);
  const week = db.programWeeks.find((w) => w.id === session.programWeekId);
  if (!routine || !week) return null;

  const logsMap = buildLogsMap(db.exerciseLogs);
  const sesEx = db.sessionExercises.filter((se) => se.workoutSessionId === session.id);

  // Order by routineExercise displayOrder if available
  const orderMap = new Map(db.routineExercises.map((re) => [re.id, re.displayOrder]));
  sesEx.sort((a, b) => (orderMap.get(a.routineExerciseId) ?? 99) - (orderMap.get(b.routineExerciseId) ?? 99));

  const derivedStatus = computeDerivedSessionStatus(session, sesEx, logsMap);

  let activeCount = 0;
  let positiveLoggedCount = 0;
  let targetsMetCount = 0;

  const exercises = sesEx.map((se) => {
    const ex = EXERCISE_MAP[se.exerciseId];
    const re = db.routineExercises.find((r) => r.id === se.routineExerciseId);
    const log = logsMap[se.id];
    const exerciseStatus = getExerciseSessionStatus(se, log);

    if (se.status === 'active') {
      activeCount += 1;
      if (log && log.actualQuantity > 0) {
        positiveLoggedCount += 1;
      }
      if (log && log.actualQuantity >= se.targetSnapshot) {
        targetsMetCount += 1;
      }
    }

    return {
      sessionExercise: se,
      routineExercise: re,
      exerciseName: ex?.name ?? se.exerciseId,
      muscleGroup: ex?.muscleGroup ?? 'Corpo inteiro',
      measurementConvention: ex?.measurementConvention ?? '',
      isUnilateral: ex?.isUnilateral ?? false,
      log,
      exerciseStatus,
    };
  });

  const dailyProgressPercent =
    activeCount > 0 ? Math.round((positiveLoggedCount / activeCount) * 100) : 0;

  return {
    session,
    routine,
    week,
    derivedStatus,
    exercises,
    activeCount,
    positiveLoggedCount,
    targetsMetCount,
    dailyProgressPercent,
  };
}

export function getAllSessionViews(db: AppDatabase): DerivedSessionView[] {
  return db.workoutSessions
    .map((s) => getSessionView(db, s.id))
    .filter((v): v is DerivedSessionView => v !== null)
    .sort((a, b) => a.session.scheduledDate.localeCompare(b.session.scheduledDate));
}

export function getCurrentWeek(db: AppDatabase, todayISO: string): ProgramWeek | null {
  const { startDate } = getWeekBounds(todayISO);
  const match = db.programWeeks.find((w) => w.startDate === startDate);
  if (match) return match;
  if (db.programWeeks.length === 0) return null;
  const sorted = [...db.programWeeks].sort((a, b) => a.weekNumber - b.weekNumber);
  return sorted[sorted.length - 1];
}

export function getPendingReviewWeeks(db: AppDatabase, todayISO: string): ProgramWeek[] {
  const { startDate: currentWeekStart } = getWeekBounds(todayISO);
  return db.programWeeks
    .filter((w) => w.endDate < todayISO && w.startDate < currentWeekStart && w.reviewStatus !== 'reviewed')
    .sort((a, b) => a.weekNumber - b.weekNumber);
}

export type PeriodFilter = 'this_week' | 'last_4_weeks' | 'all_time';

export interface EvolutionIndicators {
  completedWorkouts: number;
  plannedElapsedWorkouts: number;
  regularityPercent: number | null; // null when denominator === 0
  targetsMetCount: number;
  plannedElapsedTargetsCount: number;
  goalCompletionPercent: number | null; // null when denominator === 0
  currentWeekNumber: number | null;
}

export function filterSessionsByPeriod(
  views: DerivedSessionView[],
  period: PeriodFilter,
  todayISO: string,
  currentWeek: ProgramWeek | null
): DerivedSessionView[] {
  if (period === 'this_week') {
    if (!currentWeek) return [];
    return views.filter((v) => v.session.programWeekId === currentWeek.id);
  }
  if (period === 'last_4_weeks') {
    const currentNum = currentWeek?.weekNumber ?? 999;
    const minWeek = Math.max(1, currentNum - 3);
    return views.filter(
      (v) => v.week.weekNumber >= minWeek && v.week.weekNumber <= currentNum
    );
  }
  return views.filter((v) => v.session.scheduledDate <= todayISO || v.derivedStatus === 'completed');
}

export function computeEvolutionIndicators(
  views: DerivedSessionView[],
  todayISO: string,
  currentWeek: ProgramWeek | null
): EvolutionIndicators {
  // Exclude future uncompleted sessions from denominator ("treinos previstos já decorridos")
  const elapsed = views.filter(
    (v) => v.session.scheduledDate <= todayISO || v.derivedStatus === 'completed'
  );

  const plannedElapsedWorkouts = elapsed.length;
  const completedWorkouts = elapsed.filter((v) => v.derivedStatus === 'completed').length;

  const regularityPercent =
    plannedElapsedWorkouts > 0
      ? Math.round((completedWorkouts / plannedElapsedWorkouts) * 100)
      : null;

  let plannedElapsedTargetsCount = 0;
  let targetsMetCount = 0;

  for (const v of elapsed) {
    plannedElapsedTargetsCount += v.activeCount;
    targetsMetCount += v.targetsMetCount;
  }

  const goalCompletionPercent =
    plannedElapsedTargetsCount > 0
      ? Math.round((targetsMetCount / plannedElapsedTargetsCount) * 100)
      : null;

  return {
    completedWorkouts,
    plannedElapsedWorkouts,
    regularityPercent,
    targetsMetCount,
    plannedElapsedTargetsCount,
    goalCompletionPercent,
    currentWeekNumber: currentWeek?.weekNumber ?? null,
  };
}

export interface ExerciseEvolutionSeriesPoint {
  weekNumber: number;
  weekLabel: string;
  target: number | null;
  averageActual: number | null;
  totalVolume: number;
  validLogCount: number;
}

export interface ExerciseEvolutionSummary {
  exerciseId: string;
  exerciseName: string;
  unit: 'reps' | 'seconds';
  measurementConvention: string;
  initialTarget: number | null;
  currentTarget: number | null;
  targetDelta: number | null;
  targetEvolutionPercent: number | null;
  averageActual: number | null;
  totalVolume: number;
  validLogCount: number;
  weeklySeries: ExerciseEvolutionSeriesPoint[];
}

export function computeExerciseEvolution(
  db: AppDatabase,
  exerciseId: string,
  period: PeriodFilter,
  todayISO: string,
  currentWeek: ProgramWeek | null
): ExerciseEvolutionSummary {
  const ex = EXERCISE_MAP[exerciseId];
  const allViews = getAllSessionViews(db);
  const filteredViews = filterSessionsByPeriod(allViews, period, todayISO, currentWeek);

  const matchingRe = db.routineExercises.find((re) => re.exerciseId === exerciseId);
  const initialTarget = matchingRe ? matchingRe.initialTarget : null;

  // Current target from currentWeek WeeklyTarget or routineExercise
  let currentTarget = initialTarget;
  if (matchingRe && currentWeek) {
    const wt = db.weeklyTargets.find(
      (t) => t.programWeekId === currentWeek.id && t.routineExerciseId === matchingRe.id
    );
    if (wt) currentTarget = wt.target;
  } else if (matchingRe && db.weeklyTargets.length > 0) {
    const latestWt = [...db.weeklyTargets]
      .reverse()
      .find((t) => t.routineExerciseId === matchingRe.id);
    if (latestWt) currentTarget = latestWt.target;
  }

  const targetDelta =
    initialTarget !== null && currentTarget !== null ? currentTarget - initialTarget : null;

  const targetEvolutionPercent =
    initialTarget !== null && initialTarget > 0 && targetDelta !== null
      ? Math.round((targetDelta / initialTarget) * 100)
      : null;

  let sumActual = 0;
  let validLogCount = 0;

  for (const v of filteredViews) {
    for (const item of v.exercises) {
      if (item.sessionExercise.exerciseId === exerciseId && item.log) {
        sumActual += item.log.actualQuantity;
        validLogCount += 1;
      }
    }
  }

  const averageActual =
    validLogCount > 0 ? Math.round((sumActual / validLogCount) * 10) / 10 : null;

  // Build weekly series across relevant weeks
  const weeksSorted = [...db.programWeeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const relevantWeeks =
    period === 'this_week' && currentWeek
      ? weeksSorted.filter((w) => w.id === currentWeek.id)
      : period === 'last_4_weeks' && currentWeek
      ? weeksSorted.filter(
          (w) =>
            w.weekNumber >= Math.max(1, currentWeek.weekNumber - 3) &&
            w.weekNumber <= currentWeek.weekNumber
        )
      : weeksSorted.filter((w) => w.startDate <= todayISO);

  const weeklySeries: ExerciseEvolutionSeriesPoint[] = relevantWeeks.map((w) => {
    const wt = matchingRe
      ? db.weeklyTargets.find(
          (t) => t.programWeekId === w.id && t.routineExerciseId === matchingRe.id
        )
      : undefined;

    const weekViews = allViews.filter((v) => v.session.programWeekId === w.id);
    let wkSum = 0;
    let wkCount = 0;
    let wkSnapshotTarget: number | null = wt ? wt.target : null;

    for (const v of weekViews) {
      for (const item of v.exercises) {
        if (item.sessionExercise.exerciseId === exerciseId) {
          if (wkSnapshotTarget === null) {
            wkSnapshotTarget = item.sessionExercise.targetSnapshot;
          }
          if (item.log) {
            wkSum += item.log.actualQuantity;
            wkCount += 1;
          }
        }
      }
    }

    return {
      weekNumber: w.weekNumber,
      weekLabel: `Sem ${w.weekNumber}`,
      target: wkSnapshotTarget,
      averageActual: wkCount > 0 ? Math.round((wkSum / wkCount) * 10) / 10 : null,
      totalVolume: wkSum,
      validLogCount: wkCount,
    };
  });

  return {
    exerciseId,
    exerciseName: ex?.name ?? exerciseId,
    unit: ex?.unit ?? 'reps',
    measurementConvention: ex?.measurementConvention ?? '',
    initialTarget,
    currentTarget,
    targetDelta,
    targetEvolutionPercent,
    averageActual,
    totalVolume: sumActual,
    validLogCount,
    weeklySeries,
  };
}

export function getNextScheduledSession(
  db: AppDatabase,
  afterDateISO: string
): DerivedSessionView | null {
  const views = getAllSessionViews(db);
  return (
    views.find(
      (v) =>
        v.session.scheduledDate > afterDateISO &&
        v.derivedStatus !== 'completed' &&
        v.derivedStatus !== 'missed'
    ) ?? null
  );
}

export function getPastMissedOrUnrecordedSessions(
  db: AppDatabase,
  todayISO: string
): DerivedSessionView[] {
  const views = getAllSessionViews(db);
  return views.filter(
    (v) =>
      v.session.scheduledDate < todayISO &&
      (v.derivedStatus === 'scheduled' ||
        v.derivedStatus === 'rescheduled' ||
        v.derivedStatus === 'partial')
  );
}

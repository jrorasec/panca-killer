import {
  EffortLevel,
  ExerciseLog,
  ExerciseSessionStatus,
  Program,
  ProgramWeek,
  ProgressionAction,
  Routine,
  RoutineCode,
  RoutineExercise,
  SessionExercise,
  SessionStatus,
  WeeklyTarget,
  WorkoutSession,
} from '../types/domain';
import {
  addDays,
  getDayOfWeek,
  getWeekBounds,
  getWeekDates,
  hasConsecutiveDates,
} from './dateService';

export function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getExerciseSessionStatus(
  se: SessionExercise,
  log: ExerciseLog | undefined
): ExerciseSessionStatus {
  if (se.status === 'suspended') {
    return 'suspended';
  }
  if (!log) {
    return 'unrecorded';
  }
  if (log.actualQuantity === 0) {
    return 'not_done';
  }
  if (log.actualQuantity < se.targetSnapshot) {
    return 'below_target';
  }
  if (log.actualQuantity === se.targetSnapshot) {
    return 'target_met';
  }
  return 'target_exceeded';
}

export function computeDerivedSessionStatus(
  session: WorkoutSession,
  sessionExercises: SessionExercise[],
  logsBySeId: Record<string, ExerciseLog>
): SessionStatus {
  const activeExercises = sessionExercises.filter((se) => se.status === 'active');
  if (activeExercises.length === 0) {
    return session.status;
  }

  let positiveCount = 0;
  let zeroCount = 0;

  for (const se of activeExercises) {
    const log = logsBySeId[se.id];
    if (log) {
      if (log.actualQuantity > 0) {
        positiveCount += 1;
      } else {
        zeroCount += 1;
      }
    }
  }

  if (positiveCount === activeExercises.length) {
    return 'completed';
  }

  if (positiveCount > 0) {
    return 'partial';
  }

  if (zeroCount === activeExercises.length) {
    return 'missed';
  }

  if (session.status === 'missed') {
    return 'missed';
  }

  if (session.rescheduleHistory.length > 0) {
    return 'rescheduled';
  }

  return 'scheduled';
}

export interface GenerateWeekInput {
  program: Program;
  routines: Routine[];
  routineExercises: RoutineExercise[];
  weekNumber: number;
  weekStartDate: string; // Monday YYYY-MM-DD
  startingRoutineCode: RoutineCode;
  previousWeeklyTargets?: WeeklyTarget[];
  minDateInclusive?: string; // If program starts mid-week, do not generate sessions before startDate
}

export interface GenerateWeekOutput {
  week: ProgramWeek;
  weeklyTargets: WeeklyTarget[];
  sessions: WorkoutSession[];
  sessionExercises: SessionExercise[];
  nextRoutineCode: RoutineCode;
}

export function generateWeekBundle(input: GenerateWeekInput): GenerateWeekOutput {
  const {
    program,
    routines,
    routineExercises,
    weekNumber,
    weekStartDate,
    startingRoutineCode,
    previousWeeklyTargets,
    minDateInclusive,
  } = input;

  const { startDate, endDate } = getWeekBounds(weekStartDate);
  const weekId = makeId('wk');

  const week: ProgramWeek = {
    id: weekId,
    programId: program.id,
    weekNumber,
    startDate,
    endDate,
    reviewStatus: 'open',
  };

  const activeRoutines = routines
    .filter((r) => !r.isArchived)
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  const activeRoutineIds = new Set(activeRoutines.map((r) => r.id));

  const weeklyTargets: WeeklyTarget[] = routineExercises
    .filter((re) => activeRoutineIds.has(re.routineId))
    .map((re) => {
      const prev = previousWeeklyTargets?.find((wt) => wt.routineExerciseId === re.id);
      return {
        id: makeId('wt'),
        programWeekId: weekId,
        routineExerciseId: re.id,
        target: prev ? prev.target : re.initialTarget,
        increment: re.weeklyIncrement,
        unit: prev ? prev.unit : 'reps',
        status: re.status,
      };
    });

  const hasWeekdaySchedule = activeRoutines.some((r) => Boolean(r.dayOfWeek));
  const routineByDay = new Map<string, Routine>();
  if (hasWeekdaySchedule) {
    for (const r of activeRoutines) {
      if (r.dayOfWeek) routineByDay.set(r.dayOfWeek, r);
    }
  }

  const dates = getWeekDates(startDate);
  const sessions: WorkoutSession[] = [];
  const sessionExercises: SessionExercise[] = [];
  let currentIdx = activeRoutines.findIndex((r) => r.code === startingRoutineCode);
  if (currentIdx < 0) currentIdx = 0;

  for (const dateISO of dates) {
    const day = getDayOfWeek(dateISO);
    if (!program.availableDays.includes(day)) continue;
    if (minDateInclusive && dateISO < minDateInclusive) continue;

    let routine: Routine | undefined;
    if (hasWeekdaySchedule) {
      routine = routineByDay.get(day);
      if (!routine) continue;
    } else {
      routine = activeRoutines[currentIdx];
      if (!routine) continue;
      currentIdx = (currentIdx + 1) % activeRoutines.length;
    }

    const sessionId = makeId('ses');
    sessions.push({
      id: sessionId,
      programWeekId: weekId,
      routineId: routine.id,
      scheduledDate: dateISO,
      originalScheduledDate: dateISO,
      status: 'scheduled',
      rescheduleHistory: [],
    });

    const items = routineExercises
      .filter((re) => re.routineId === routine.id)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    for (const re of items) {
      const wt = weeklyTargets.find((t) => t.routineExerciseId === re.id);
      sessionExercises.push({
        id: makeId('se'),
        workoutSessionId: sessionId,
        routineExerciseId: re.id,
        exerciseId: re.exerciseId,
        targetSnapshot: wt ? wt.target : re.initialTarget,
        unitSnapshot: wt ? wt.unit : 'reps',
        suggestedSetsSnapshot: re.suggestedSets,
        status: re.status,
      });
    }
  }

  return {
    week,
    weeklyTargets,
    sessions,
    sessionExercises,
    nextRoutineCode: activeRoutines[currentIdx]?.code ?? 'A',
  };
}

export interface ExerciseProgressionInput {
  routineExerciseId: string;
  currentTarget: number;
  increment: number;
  isSuspended: boolean;
  plannedSessionsCount: number;
  recordedPositiveCount: number;
  targetsMetCount: number;
  effort: EffortLevel;
  hasInsufficientRecovery: boolean;
}

export interface ExerciseProgressionResult {
  routineExerciseId: string;
  previousTarget: number;
  suggestedTarget: number;
  action: ProgressionAction;
  recommendationReason: string;
  canIncrease: boolean;
}

export function evaluateExerciseProgression(
  input: ExerciseProgressionInput
): ExerciseProgressionResult {
  const {
    routineExerciseId,
    currentTarget,
    increment,
    isSuspended,
    plannedSessionsCount,
    recordedPositiveCount,
    targetsMetCount,
    effort,
    hasInsufficientRecovery,
  } = input;

  // Priority 1: Pain or abnormal discomfort (or already suspended)
  if (effort === 'pain' || isSuspended) {
    return {
      routineExerciseId,
      previousTarget: currentTarget,
      suggestedTarget: currentTarget,
      action: 'suspend',
      recommendationReason:
        effort === 'pain'
          ? 'Relato de dor ou desconforto anormal. Sugerimos suspender este exercício, interromper sua execução e buscar orientação profissional.'
          : 'Exercício atualmente suspenso. Não há sugestão de aumento enquanto permanecer suspenso.',
      canIncrease: false,
    };
  }

  // Priority 2: Insufficient data
  if (
    plannedSessionsCount === 0 ||
    recordedPositiveCount === 0 ||
    effort === 'insufficient'
  ) {
    return {
      routineExerciseId,
      previousTarget: currentTarget,
      suggestedTarget: currentTarget,
      action: 'maintain',
      recommendationReason:
        plannedSessionsCount === 0
          ? 'Nenhuma sessão prevista para este exercício nesta semana. Meta anterior mantida.'
          : 'Dados insuficientes na semana para avaliar progressão. Meta anterior mantida.',
      canIncrease: true,
    };
  }

  // Priority 3: Target not met in all planned sessions
  if (targetsMetCount < plannedSessionsCount) {
    return {
      routineExerciseId,
      previousTarget: currentTarget,
      suggestedTarget: currentTarget,
      action: 'maintain',
      recommendationReason: `Meta atingida em ${targetsMetCount} de ${plannedSessionsCount} sessões previstas. Meta mantida para consolidar (redução opcional disponível).`,
      canIncrease: true,
    };
  }

  // Priority 4: Targets met, but effort reported as hard
  if (effort === 'hard') {
    return {
      routineExerciseId,
      previousTarget: currentTarget,
      suggestedTarget: currentTarget,
      action: 'maintain',
      recommendationReason:
        'Todas as metas foram atingidas, porém o esforço foi percebido como difícil. Meta mantida (ou reduza se desejar).',
      canIncrease: true,
    };
  }

  // Priority 5: Targets met, easy/adequate effort, check recovery
  if (hasInsufficientRecovery) {
    return {
      routineExerciseId,
      previousTarget: currentTarget,
      suggestedTarget: currentTarget,
      action: 'maintain',
      recommendationReason:
        'Metas atingidas, mas houve treinos em dias consecutivos sem pausa de recuperação. Meta mantida por cautela.',
      canIncrease: true,
    };
  }

  const nextTarget = currentTarget + increment;
  return {
    routineExerciseId,
    previousTarget: currentTarget,
    suggestedTarget: nextTarget,
    action: 'increment',
    recommendationReason: `Todas as metas atingidas (${targetsMetCount} de ${plannedSessionsCount}) com esforço ${
      effort === 'easy' ? 'fácil' : 'adequado'
    } e boa recuperação. Incremento fixo de +${increment} sugerido.`,
    canIncrease: true,
  };
}

export function checkWeekRecoveryInsufficient(sessions: WorkoutSession[]): boolean {
  const activeDates = sessions
    .filter((s) => s.status !== 'missed')
    .map((s) => s.scheduledDate);
  return hasConsecutiveDates(activeDates);
}

export function getNextRoutineCodeAfterSessions(
  sessions: WorkoutSession[],
  routines: Routine[]
): RoutineCode {
  const activeRoutines = routines
    .filter((r) => !r.isArchived)
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);
  if (activeRoutines.length === 0) return 'A';
  if (sessions.length === 0) return activeRoutines[0].code;
  const sorted = [...sessions].sort((a, b) =>
    a.scheduledDate.localeCompare(b.scheduledDate)
  );
  const last = sorted[sorted.length - 1];
  const lastIdx = activeRoutines.findIndex((r) => r.id === last.routineId);
  if (lastIdx < 0) return activeRoutines[0].code;
  return activeRoutines[(lastIdx + 1) % activeRoutines.length].code;
}

export function ensureWeekExistsForDate(
  dateISO: string,
  program: Program,
  routines: Routine[],
  routineExercises: RoutineExercise[],
  existingWeeks: ProgramWeek[],
  existingWeeklyTargets: WeeklyTarget[],
  existingSessions: WorkoutSession[],
  unitByExerciseId: Record<string, 'reps' | 'seconds'>
): {
  week: ProgramWeek;
  weeklyTargets: WeeklyTarget[];
  sessions: WorkoutSession[];
  sessionExercises: SessionExercise[];
} | null {
  const { startDate } = getWeekBounds(dateISO);
  if (existingWeeks.some((w) => w.startDate === startDate)) {
    return null;
  }

  const sortedWeeks = [...existingWeeks].sort((a, b) => a.weekNumber - b.weekNumber);
  const lastWeek = sortedWeeks[sortedWeeks.length - 1];
  const weekNumber = lastWeek ? lastWeek.weekNumber + 1 : 1;

  // Ensure we only generate if dateISO >= program.startDate's week
  const programWeek1Bounds = getWeekBounds(program.startDate);
  if (startDate < programWeek1Bounds.startDate) {
    return null;
  }

  const prevTargets = lastWeek
    ? existingWeeklyTargets.filter((wt) => wt.programWeekId === lastWeek.id)
    : undefined;

  const startingCode = getNextRoutineCodeAfterSessions(existingSessions, routines);

  const generated = generateWeekBundle({
    program,
    routines,
    routineExercises,
    weekNumber,
    weekStartDate: startDate,
    startingRoutineCode: startingCode,
    previousWeeklyTargets: prevTargets,
    minDateInclusive: weekNumber === 1 ? program.startDate : undefined,
  });

  // Fix units accurately from catalog
  generated.weeklyTargets = generated.weeklyTargets.map((wt) => {
    const re = routineExercises.find((r) => r.id === wt.routineExerciseId);
    const unit = re ? unitByExerciseId[re.exerciseId] ?? 'reps' : 'reps';
    return { ...wt, unit };
  });

  generated.sessionExercises = generated.sessionExercises.map((se) => ({
    ...se,
    unitSnapshot: unitByExerciseId[se.exerciseId] ?? se.unitSnapshot,
  }));

  return {
    week: generated.week,
    weeklyTargets: generated.weeklyTargets,
    sessions: generated.sessions,
    sessionExercises: generated.sessionExercises,
  };
}

export function getPendingWeekBoundaryDate(currentStartDate: string): string {
  return addDays(currentStartDate, 7);
}

// TEMPORARY TEST MODE — Delete this file and remove references to testMode when launching.
import { EXERCISE_MAP, INITIAL_ROUTINE_A_CONFIG, INITIAL_ROUTINE_B_CONFIG } from '../data/exerciseCatalog';
import {
  AppDatabase,
  Challenge,
  ChallengeProgress,
  ChallengeSession,
  ExerciseLog,
  RoutineExercise,
  SharedWorkout,
} from '../types/domain';
import { addDays, getWeekBounds } from './dateService';
import { generateWeekBundle, makeId } from './progressionEngine';
import {
  buildChallengePeriodDates,
  buildChallengeSessionResults,
  computeChallengeProgress,
} from './challengeScoring';
import {
  buildWeeklyPlanFromTemplate,
  summarizeUniqueExercisesFromWeeklyPlan,
} from '../data/workoutsAE';

export const TEST_MODE_STORAGE_KEY = 'panca_killer_test_mode';
export const TEST_USER_ID = 'test_user_local';
export const TEST_USER_NAME = 'Atleta Teste';
export const TEST_USER_EMAIL = 'teste@pancakiller.local';
export const TEST_FRIEND_ID = 'test_friend_local';
export const TEST_FRIEND_NAME = 'Mariana Costa';

export function isTestModeStored(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(TEST_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTestModeStored(active: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (active) {
      window.sessionStorage.setItem(TEST_MODE_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(TEST_MODE_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function buildTestDatabase(todayISO: string): AppDatabase {
  const weekBounds = getWeekBounds(todayISO);
  const programId = 'test_prg_1';
  const routineAId = 'test_rtn_a';
  const routineBId = 'test_rtn_b';
  const nowIso = new Date().toISOString();

  const routines = [
    { id: routineAId, programId, name: 'Treino A', code: 'A' as const, sequenceOrder: 1 },
    { id: routineBId, programId, name: 'Treino B', code: 'B' as const, sequenceOrder: 2 },
  ];

  const routineExercises: RoutineExercise[] = [
    ...INITIAL_ROUTINE_A_CONFIG.map((cfg, idx) => ({
      id: `test_rea_${idx + 1}`,
      routineId: routineAId,
      exerciseId: cfg.exerciseId,
      displayOrder: idx + 1,
      initialTarget: cfg.initialTarget,
      weeklyIncrement: cfg.weeklyIncrement,
      suggestedSets: cfg.suggestedSets,
      suggestedRest: cfg.suggestedRest,
      status: 'active' as const,
    })),
    ...INITIAL_ROUTINE_B_CONFIG.map((cfg, idx) => ({
      id: `test_reb_${idx + 1}`,
      routineId: routineBId,
      exerciseId: cfg.exerciseId,
      displayOrder: idx + 1,
      initialTarget: cfg.initialTarget,
      weeklyIncrement: cfg.weeklyIncrement,
      suggestedSets: cfg.suggestedSets,
      suggestedRest: cfg.suggestedRest,
      status: 'active' as const,
    })),
  ];

  const program = {
    id: programId,
    userId: TEST_USER_ID,
    startDate: weekBounds.startDate,
    availableDays: ['mon', 'wed', 'fri'] as Array<'mon' | 'wed' | 'fri'>,
    status: 'active' as const,
    disclaimerAcceptedAt: nowIso,
  };

  const wk1 = generateWeekBundle({
    program,
    routines,
    routineExercises,
    weekNumber: 1,
    weekStartDate: weekBounds.startDate,
    startingRoutineCode: 'A',
  });

  // Pre-complete sessions strictly before today so the app looks alive immediately
  const logs: ExerciseLog[] = [];
  const sessions = wk1.sessions.map((ses) => {
    if (ses.scheduledDate >= todayISO) return ses;
    const sesExs = wk1.sessionExercises.filter((se) => se.workoutSessionId === ses.id);
    for (const se of sesExs) {
      logs.push({
        id: makeId('tlog'),
        sessionExerciseId: se.id,
        actualQuantity: se.targetSnapshot,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
    return {
      ...ses,
      status: 'completed' as const,
      completedAt: nowIso,
    };
  });

  return {
    schemaVersion: 2,
    simulatedDateOverride: null,
    authSessionActive: true,
    user: {
      id: TEST_USER_ID,
      name: TEST_USER_NAME,
      email: TEST_USER_EMAIL,
      authMethod: 'email_link',
      createdAt: nowIso,
      onboardingCompleted: true,
    },
    program,
    routines,
    routineExercises,
    programWeeks: [wk1.week],
    weeklyTargets: wk1.weeklyTargets,
    workoutSessions: sessions,
    sessionExercises: wk1.sessionExercises,
    exerciseLogs: logs,
    weeklyReviews: [],
    weeklyReviewItems: [],
  };
}

function makeSharedExercise(id: string, target: number, sets: string, rest: string) {
  const ex = EXERCISE_MAP[id];
  return {
    exerciseId: id,
    name: ex?.name ?? id,
    muscleGroup: ex?.muscleGroup ?? 'Corpo inteiro',
    unit: ex?.unit ?? ('reps' as const),
    target,
    suggestedSets: sets,
    suggestedRest: rest,
  };
}

export function buildTestChallengesSeed(todayISO: string): {
  challenges: Challenge[];
  progressByChallengeId: Record<string, ChallengeProgress[]>;
  sessionsByChallengeId: Record<string, ChallengeSession[]>;
} {
  const nowIso = new Date().toISOString();

  // 1. Active weekly duel using official Treino D · Despertar (7-day plan)
  const activeStart = addDays(todayISO, -3);
  const activeBounds = buildChallengePeriodDates('week', activeStart);
  const despertarPlan = buildWeeklyPlanFromTemplate('D');
  const activeWorkout: SharedWorkout = {
    name: 'Treino D · Despertar',
    sessionsPerWeek: 6,
    scheduledDays: despertarPlan
      .filter((d) => d.category !== 'descanso')
      .map((d) => d.day),
    templateCode: 'D',
    weeklyPlan: despertarPlan,
    exercises: summarizeUniqueExercisesFromWeeklyPlan(despertarPlan, 30),
  };

  const activeChallenge: Challenge = {
    id: 'test_chl_active',
    creatorId: TEST_USER_ID,
    creatorName: TEST_USER_NAME,
    opponentId: TEST_FRIEND_ID,
    opponentName: TEST_FRIEND_NAME,
    participantIds: [TEST_USER_ID, TEST_FRIEND_ID],
    periodType: 'week',
    startDate: activeBounds.startDate,
    endDate: activeBounds.endDate,
    inviteCode: 'TESTWEEK01',
    inviteMethod: 'email',
    status: 'active',
    sharedWorkout: activeWorkout,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const monPlan = despertarPlan.find((d) => d.day === 'mon')!;
  const tuePlan = despertarPlan.find((d) => d.day === 'tue')!;
  const wedPlan = despertarPlan.find((d) => d.day === 'wed')!;

  const mySes1Eval = buildChallengeSessionResults(
    activeWorkout,
    {
      agachamento_com_apoio: 5,
      ponte_de_gluteos: 6,
      elevacao_de_panturrilhas: 5,
      marcha_estacionaria: 20,
    },
    undefined,
    monPlan.exercises
  );
  const mySes2Eval = buildChallengeSessionResults(
    activeWorkout,
    {
      rotacao_de_ombros: 5,
      mobilidade_de_tornozelos: 5,
      rotacao_de_tronco: 5,
      caminhada_leve: 25,
    },
    undefined,
    tuePlan.exercises
  );
  const frSes1Eval = buildChallengeSessionResults(
    activeWorkout,
    {
      agachamento_com_apoio: 5,
      ponte_de_gluteos: 5,
      elevacao_de_panturrilhas: 6,
      marcha_estacionaria: 20,
    },
    undefined,
    monPlan.exercises
  );
  const frSes2Eval = buildChallengeSessionResults(
    activeWorkout,
    {
      flexao_na_parede: 5,
      elevacao_de_bracos: 5,
      retracao_escapular: 5,
      alongamento_peitoral: 20,
    },
    undefined,
    wedPlan.exercises
  );

  const activeSessions: ChallengeSession[] = [
    {
      id: 'test_cses_fr_2',
      challengeId: activeChallenge.id,
      userId: TEST_FRIEND_ID,
      displayName: TEST_FRIEND_NAME,
      date: addDays(todayISO, -1),
      status: frSes2Eval.status,
      exercises: frSes2Eval.exercises,
      pointsEarned: frSes2Eval.pointsEarned,
      sessionFocus: wedPlan.focus,
      sessionCategory: 'fortalecimento',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'test_cses_me_2',
      challengeId: activeChallenge.id,
      userId: TEST_USER_ID,
      displayName: TEST_USER_NAME,
      date: addDays(todayISO, -1),
      status: mySes2Eval.status,
      exercises: mySes2Eval.exercises,
      pointsEarned: mySes2Eval.pointsEarned,
      sessionFocus: tuePlan.focus,
      sessionCategory: 'mobilidade',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'test_cses_me_1',
      challengeId: activeChallenge.id,
      userId: TEST_USER_ID,
      displayName: TEST_USER_NAME,
      date: addDays(todayISO, -2),
      status: mySes1Eval.status,
      exercises: mySes1Eval.exercises,
      pointsEarned: mySes1Eval.pointsEarned,
      sessionFocus: monPlan.focus,
      sessionCategory: 'fortalecimento',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'test_cses_fr_1',
      challengeId: activeChallenge.id,
      userId: TEST_FRIEND_ID,
      displayName: TEST_FRIEND_NAME,
      date: addDays(todayISO, -3),
      status: frSes1Eval.status,
      exercises: frSes1Eval.exercises,
      pointsEarned: frSes1Eval.pointsEarned,
      sessionFocus: monPlan.focus,
      sessionCategory: 'fortalecimento',
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];

  const activeMyProgress = computeChallengeProgress(
    activeChallenge,
    TEST_USER_ID,
    TEST_USER_NAME,
    activeSessions,
    todayISO
  );
  const activeFrProgress = computeChallengeProgress(
    activeChallenge,
    TEST_FRIEND_ID,
    TEST_FRIEND_NAME,
    activeSessions,
    todayISO
  );

  // 2. Incoming email invite (so badge shows "1" and user can test accepting!)
  const pendingBounds = buildChallengePeriodDates('week', todayISO);
  const pendingChallenge: Challenge = {
    id: 'test_chl_pending',
    creatorId: TEST_FRIEND_ID,
    creatorName: TEST_FRIEND_NAME,
    opponentId: TEST_USER_ID,
    opponentName: TEST_USER_NAME,
    participantIds: [TEST_FRIEND_ID, TEST_USER_ID],
    periodType: 'week',
    startDate: pendingBounds.startDate,
    endDate: pendingBounds.endDate,
    inviteCode: 'TESTCORE02',
    inviteMethod: 'email',
    status: 'pending',
    sharedWorkout: {
      name: 'Desafio do Core',
      sessionsPerWeek: 3,
      exercises: [
        makeSharedExercise('abdominal', 15, '2 séries', '45s'),
        makeSharedExercise('abdominal-reverso', 12, '2 séries', '45s'),
        makeSharedExercise('prancha-frontal', 30, '2 blocos', '45s'),
      ],
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // 3. Finished monthly challenge (so user can test Encerrados + Revanche!)
  const finEnd = addDays(todayISO, -2);
  const finStart = addDays(finEnd, -29);
  const finishedChallenge: Challenge = {
    id: 'test_chl_finished',
    creatorId: TEST_FRIEND_ID,
    creatorName: TEST_FRIEND_NAME,
    opponentId: TEST_USER_ID,
    opponentName: TEST_USER_NAME,
    participantIds: [TEST_FRIEND_ID, TEST_USER_ID],
    periodType: 'month',
    startDate: finStart,
    endDate: finEnd,
    inviteCode: 'TESTDONE03',
    inviteMethod: 'link',
    status: 'finished',
    sharedWorkout: {
      name: 'Resistência Total',
      sessionsPerWeek: 3,
      exercises: [
        makeSharedExercise('agachamento', 15, '3 séries de 5', '45s'),
        makeSharedExercise('polichinelo', 25, '2 séries', '45s'),
        makeSharedExercise('ponte-gluteos', 12, '2 séries', '45s'),
      ],
    },
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const finMyProgress: ChallengeProgress = {
    id: TEST_USER_ID,
    challengeId: finishedChallenge.id,
    userId: TEST_USER_ID,
    displayName: TEST_USER_NAME,
    points: 184,
    completedWorkouts: 10,
    partialWorkouts: 1,
    plannedWorkouts: 13,
    targetsMet: 28,
    totalTargets: 33,
    currentStreak: 4,
    bestStreak: 5,
    activeDates: [
      addDays(finStart, 1),
      addDays(finStart, 3),
      addDays(finStart, 6),
      addDays(finStart, 9),
      addDays(finStart, 12),
      addDays(finStart, 15),
      addDays(finStart, 18),
      addDays(finStart, 21),
      addDays(finStart, 24),
      addDays(finStart, 26),
      addDays(finStart, 28),
    ],
    exerciseTotals: { agachamento: 165, polichinelo: 270, 'ponte-gluteos': 132 },
    updatedAt: nowIso,
  };

  const finFrProgress: ChallengeProgress = {
    id: TEST_FRIEND_ID,
    challengeId: finishedChallenge.id,
    userId: TEST_FRIEND_ID,
    displayName: TEST_FRIEND_NAME,
    points: 162,
    completedWorkouts: 9,
    partialWorkouts: 1,
    plannedWorkouts: 13,
    targetsMet: 24,
    totalTargets: 30,
    currentStreak: 2,
    bestStreak: 4,
    activeDates: [
      addDays(finStart, 2),
      addDays(finStart, 5),
      addDays(finStart, 8),
      addDays(finStart, 11),
      addDays(finStart, 14),
      addDays(finStart, 17),
      addDays(finStart, 20),
      addDays(finStart, 23),
      addDays(finStart, 25),
      addDays(finStart, 27),
    ],
    exerciseTotals: { agachamento: 145, polichinelo: 240, 'ponte-gluteos': 118 },
    updatedAt: nowIso,
  };

  return {
    challenges: [activeChallenge, pendingChallenge, finishedChallenge],
    progressByChallengeId: {
      [activeChallenge.id]: [activeMyProgress, activeFrProgress],
      [pendingChallenge.id]: [],
      [finishedChallenge.id]: [finMyProgress, finFrProgress],
    },
    sessionsByChallengeId: {
      [activeChallenge.id]: activeSessions,
      [pendingChallenge.id]: [],
      [finishedChallenge.id]: [],
    },
  };
}

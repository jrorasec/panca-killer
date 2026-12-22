import {
  collection,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  Timestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Challenge,
  ChallengeDayPlan,
  ChallengeExerciseConfig,
  ChallengeInvite,
  ChallengeInviteMethod,
  ChallengePeriodType,
  ChallengeProgress,
  ChallengeSession,
  ChallengeSessionCategory,
  DayOfWeek,
  SharedWorkout,
} from '../types/domain';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  buildChallengePeriodDates,
  createEmptyChallengeProgress,
  generateInviteCode,
  getPlannedWorkoutsCount,
  hashEmail,
} from './challengeScoring';
import { makeId } from './progressionEngine';

function tsToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function mapChallenge(id: string, d: DocumentData): Challenge {
  const sw = d.sharedWorkout as DocumentData;
  const sharedWorkout: SharedWorkout = {
    name: String(sw?.name ?? 'Treino do desafio'),
    sessionsPerWeek: Number(sw?.sessionsPerWeek ?? 3),
    ...(Array.isArray(sw?.scheduledDays) && sw.scheduledDays.length > 0
      ? { scheduledDays: sw.scheduledDays as DayOfWeek[] }
      : {}),
    ...(typeof sw?.templateCode === 'string'
      ? { templateCode: sw.templateCode as SharedWorkout['templateCode'] }
      : {}),
    ...(Array.isArray(sw?.weeklyPlan) && sw.weeklyPlan.length > 0
      ? { weeklyPlan: sw.weeklyPlan as ChallengeDayPlan[] }
      : {}),
    exercises: Array.isArray(sw?.exercises)
      ? (sw.exercises as ChallengeExerciseConfig[])
      : [],
  };

  return {
    id,
    creatorId: String(d.creatorId ?? ''),
    creatorName: String(d.creatorName ?? 'Participante'),
    opponentId: String(d.opponentId ?? ''),
    opponentName: String(d.opponentName ?? ''),
    participantIds: Array.isArray(d.participantIds)
      ? (d.participantIds as string[])
      : [],
    periodType: (d.periodType as ChallengePeriodType) ?? 'week',
    startDate: String(d.startDate ?? ''),
    endDate: String(d.endDate ?? ''),
    inviteCode: String(d.inviteCode ?? ''),
    inviteMethod: (d.inviteMethod as ChallengeInviteMethod) ?? 'link',
    status: (d.status as Challenge['status']) ?? 'pending',
    sharedWorkout,
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

function mapChallengeInvite(id: string, d: DocumentData): ChallengeInvite {
  return {
    id,
    challengeId: String(d.challengeId ?? ''),
    creatorId: String(d.creatorId ?? ''),
    creatorName: String(d.creatorName ?? 'Participante'),
    opponentId: String(d.opponentId ?? ''),
    periodType: (d.periodType as ChallengePeriodType) ?? 'week',
    startDate: String(d.startDate ?? ''),
    endDate: String(d.endDate ?? ''),
    sharedWorkoutName: String(d.sharedWorkoutName ?? 'Treino do desafio'),
    exerciseCount: Number(d.exerciseCount ?? 0),
    sessionsPerWeek: Number(d.sessionsPerWeek ?? 3),
    exercises: Array.isArray(d.exercises)
      ? (d.exercises as ChallengeExerciseConfig[])
      : [],
    ...(Array.isArray(d.weeklyPlan) && d.weeklyPlan.length > 0
      ? { weeklyPlan: d.weeklyPlan as ChallengeDayPlan[] }
      : {}),
    status: (d.status as ChallengeInvite['status']) ?? 'pending',
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

function mapChallengeProgress(id: string, d: DocumentData): ChallengeProgress {
  return {
    id,
    challengeId: String(d.challengeId ?? ''),
    userId: String(d.userId ?? id),
    displayName: String(d.displayName ?? 'Participante'),
    points: Number(d.points ?? 0),
    completedWorkouts: Number(d.completedWorkouts ?? 0),
    partialWorkouts: Number(d.partialWorkouts ?? 0),
    plannedWorkouts: Number(d.plannedWorkouts ?? 1),
    targetsMet: Number(d.targetsMet ?? 0),
    totalTargets: Number(d.totalTargets ?? 0),
    currentStreak: Number(d.currentStreak ?? 0),
    bestStreak: Number(d.bestStreak ?? 0),
    activeDates: Array.isArray(d.activeDates) ? (d.activeDates as string[]) : [],
    exerciseTotals:
      d.exerciseTotals && typeof d.exerciseTotals === 'object'
        ? (d.exerciseTotals as Record<string, number>)
        : {},
    updatedAt: tsToIso(d.updatedAt),
  };
}

function mapChallengeSession(id: string, d: DocumentData): ChallengeSession {
  return {
    id,
    challengeId: String(d.challengeId ?? ''),
    userId: String(d.userId ?? ''),
    displayName: String(d.displayName ?? 'Participante'),
    date: String(d.date ?? ''),
    status: d.status === 'completed' ? 'completed' : 'partial',
    exercises: Array.isArray(d.exercises) ? d.exercises : [],
    pointsEarned: Number(d.pointsEarned ?? 0),
    ...(typeof d.sessionFocus === 'string' && d.sessionFocus.trim()
      ? { sessionFocus: d.sessionFocus.trim() }
      : {}),
    ...(typeof d.sessionCategory === 'string'
      ? { sessionCategory: d.sessionCategory as ChallengeSessionCategory }
      : {}),
    createdAt: tsToIso(d.createdAt),
    updatedAt: tsToIso(d.updatedAt),
  };
}

function sanitizeExerciseConfigForFirestore(ex: ChallengeExerciseConfig): DocumentData {
  return {
    exerciseId: ex.exerciseId,
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    unit: ex.unit,
    target: Math.max(1, Math.min(10000, Math.round(ex.target))),
    suggestedSets: ex.suggestedSets.trim().slice(0, 40) || '1 série',
    suggestedRest: ex.suggestedRest.trim().slice(0, 40) || '45s',
    ...(ex.routineId ? { routineId: String(ex.routineId).slice(0, 64) } : {}),
    ...(ex.routineName
      ? { routineName: String(ex.routineName).trim().slice(0, 60) }
      : {}),
  };
}

function sanitizeWeeklyPlanForFirestore(
  weeklyPlan: ChallengeDayPlan[]
): ChallengeDayPlan[] {
  return weeklyPlan.slice(0, 7).map((d) => ({
    day: d.day,
    type: d.type,
    focus: d.focus.trim().slice(0, 60) || 'Treino',
    category: d.category,
    exercises:
      d.category === 'descanso'
        ? []
        : (d.exercises.slice(0, 12).map(sanitizeExerciseConfigForFirestore) as ChallengeExerciseConfig[]),
  }));
}

function sanitizeSharedWorkoutForFirestore(w: SharedWorkout): DocumentData {
  const payload: DocumentData = {
    name: w.name.trim().slice(0, 80) || 'Treino do desafio',
    sessionsPerWeek: Math.max(1, Math.min(7, Math.round(w.sessionsPerWeek))),
    exercises: w.exercises.slice(0, 30).map(sanitizeExerciseConfigForFirestore),
  };
  if (w.scheduledDays && w.scheduledDays.length > 0) {
    payload.scheduledDays = w.scheduledDays.slice(0, 7);
  }
  if (w.templateCode) {
    payload.templateCode = w.templateCode;
  }
  if (w.weeklyPlan && w.weeklyPlan.length > 0) {
    payload.weeklyPlan = sanitizeWeeklyPlanForFirestore(w.weeklyPlan);
  }
  return payload;
}

export async function upsertEmailDirectoryEntry(
  userId: string,
  email: string,
  displayName: string
): Promise<void> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return;
  const emailHash = await hashEmail(cleanEmail);
  const cleanName = displayName.trim().slice(0, 120) || 'Atleta';
  const ref = doc(db, 'emailDirectory', emailHash);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const batch = writeBatch(db);
      batch.set(ref, {
        id: emailHash,
        userId,
        displayName: cleanName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return;
    }
    const existing = snap.data();
    if (existing.userId === userId && existing.displayName !== cleanName) {
      const batch = writeBatch(db);
      batch.update(ref, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    }
  } catch (error) {
    // Do not crash app startup if directory rules aren't deployed yet on manual console
    console.warn('Email directory sync skipped:', error);
  }
}

export async function lookupUserByEmail(
  email: string
): Promise<{ userId: string; displayName: string } | null> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return null;
  }
  const emailHash = await hashEmail(cleanEmail);
  const ref = doc(db, 'emailDirectory', emailHash);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      userId: String(data.userId),
      displayName: String(data.displayName ?? 'Atleta'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `emailDirectory/${emailHash}`);
  }
}

export async function loadChallengeInviteByCode(
  rawCode: string
): Promise<ChallengeInvite | null> {
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 8 || code.length > 32) return null;
  const ref = doc(db, 'challengeInvites', code);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    return mapChallengeInvite(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `challengeInvites/${code}`);
  }
}

export interface CreateChallengeBundleInput {
  creatorId: string;
  creatorName: string;
  inviteMethod: ChallengeInviteMethod;
  opponent?: { userId: string; displayName: string };
  periodType: ChallengePeriodType;
  startDateISO: string;
  sharedWorkout: SharedWorkout;
}

export async function createChallengeBundle(
  input: CreateChallengeBundleInput
): Promise<{ challenge: Challenge; invite: ChallengeInvite; progress: ChallengeProgress }> {
  const challengeId = makeId('chl');
  const inviteCode = generateInviteCode();
  const bounds = buildChallengePeriodDates(input.periodType, input.startDateISO);
  const cleanWorkout = sanitizeSharedWorkoutForFirestore(input.sharedWorkout) as SharedWorkout;
  const opponentId =
    input.inviteMethod === 'email' && input.opponent ? input.opponent.userId : '';
  const opponentName =
    input.inviteMethod === 'email' && input.opponent ? input.opponent.displayName : '';
  const participantIds =
    opponentId !== '' ? [input.creatorId, opponentId] : [input.creatorId];

  const nowIso = new Date().toISOString();
  const challenge: Challenge = {
    id: challengeId,
    creatorId: input.creatorId,
    creatorName: input.creatorName.trim().slice(0, 120) || 'Atleta',
    opponentId,
    opponentName,
    participantIds,
    periodType: input.periodType,
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    inviteCode,
    inviteMethod: input.inviteMethod,
    status: 'pending',
    sharedWorkout: cleanWorkout,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const invite: ChallengeInvite = {
    id: inviteCode,
    challengeId,
    creatorId: challenge.creatorId,
    creatorName: challenge.creatorName,
    opponentId,
    periodType: challenge.periodType,
    startDate: challenge.startDate,
    endDate: challenge.endDate,
    sharedWorkoutName: cleanWorkout.name,
    exerciseCount: cleanWorkout.exercises.length,
    sessionsPerWeek: cleanWorkout.sessionsPerWeek,
    exercises: cleanWorkout.exercises,
    ...(cleanWorkout.weeklyPlan && cleanWorkout.weeklyPlan.length > 0
      ? { weeklyPlan: cleanWorkout.weeklyPlan }
      : {}),
    status: 'pending',
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const progress = createEmptyChallengeProgress(
    challenge,
    challenge.creatorId,
    challenge.creatorName
  );

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'challenges', challengeId), {
      id: challenge.id,
      creatorId: challenge.creatorId,
      creatorName: challenge.creatorName,
      opponentId: challenge.opponentId,
      opponentName: challenge.opponentName,
      participantIds: challenge.participantIds,
      periodType: challenge.periodType,
      startDate: challenge.startDate,
      endDate: challenge.endDate,
      inviteCode: challenge.inviteCode,
      inviteMethod: challenge.inviteMethod,
      status: 'pending',
      sharedWorkout: cleanWorkout,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'challengeInvites', inviteCode), {
      id: invite.id,
      challengeId: invite.challengeId,
      creatorId: invite.creatorId,
      creatorName: invite.creatorName,
      opponentId: invite.opponentId,
      periodType: invite.periodType,
      startDate: invite.startDate,
      endDate: invite.endDate,
      sharedWorkoutName: invite.sharedWorkoutName,
      exerciseCount: invite.exerciseCount,
      sessionsPerWeek: invite.sessionsPerWeek,
      exercises: invite.exercises,
      ...(invite.weeklyPlan && invite.weeklyPlan.length > 0
        ? { weeklyPlan: invite.weeklyPlan }
        : {}),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'challenges', challengeId, 'progress', challenge.creatorId), {
      id: progress.id,
      challengeId: progress.challengeId,
      userId: progress.userId,
      displayName: progress.displayName,
      points: 0,
      completedWorkouts: 0,
      partialWorkouts: 0,
      plannedWorkouts: progress.plannedWorkouts,
      targetsMet: 0,
      totalTargets: 0,
      currentStreak: 0,
      bestStreak: 0,
      activeDates: [],
      exerciseTotals: progress.exerciseTotals,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { challenge, invite, progress };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `challenges/${challengeId}`);
  }
}

export async function loadUserChallenges(userId: string): Promise<Challenge[]> {
  try {
    const q = query(
      collection(db, 'challenges'),
      where('participantIds', 'array-contains', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapChallenge(d.id, d.data()))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'challenges');
  }
}

export async function loadChallengeProgressList(
  challengeId: string
): Promise<ChallengeProgress[]> {
  try {
    const q = query(
      collection(db, 'challenges', challengeId, 'progress'),
      limit(2)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapChallengeProgress(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `challenges/${challengeId}/progress`
    );
  }
}

export async function loadChallengeSessions(
  challengeId: string
): Promise<ChallengeSession[]> {
  try {
    const q = query(
      collection(db, 'challenges', challengeId, 'sessions'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapChallengeSession(d.id, d.data()))
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.LIST,
      `challenges/${challengeId}/sessions`
    );
  }
}

export async function acceptChallengeFromInvite(input: {
  invite: ChallengeInvite;
  inviteMethod: ChallengeInviteMethod;
  userId: string;
  displayName: string;
  todayISO: string;
}): Promise<void> {
  const { invite, inviteMethod, userId, todayISO } = input;
  const cleanName = input.displayName.trim().slice(0, 120) || 'Atleta';
  const bounds = buildChallengePeriodDates(invite.periodType, todayISO);
  const exerciseTotals: Record<string, number> = {};
  for (const ex of invite.exercises) {
    exerciseTotals[ex.exerciseId] = 0;
  }

  try {
    const batch = writeBatch(db);
    const challengeRef = doc(db, 'challenges', invite.challengeId);
    if (inviteMethod === 'link') {
      batch.update(challengeRef, {
        status: 'active',
        opponentId: userId,
        opponentName: cleanName,
        participantIds: [invite.creatorId, userId],
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(challengeRef, {
        status: 'active',
        opponentName: cleanName,
        startDate: bounds.startDate,
        endDate: bounds.endDate,
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'challengeInvites', invite.id), {
      status: 'active',
      startDate: bounds.startDate,
      endDate: bounds.endDate,
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'challenges', invite.challengeId, 'progress', userId), {
      id: userId,
      challengeId: invite.challengeId,
      userId,
      displayName: cleanName,
      points: 0,
      completedWorkouts: 0,
      partialWorkouts: 0,
      plannedWorkouts: getPlannedWorkoutsCount(
        invite.periodType,
        invite.sessionsPerWeek
      ),
      targetsMet: 0,
      totalTargets: 0,
      currentStreak: 0,
      bestStreak: 0,
      activeDates: [],
      exerciseTotals,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `challenges/${invite.challengeId}`
    );
  }
}

export async function declineChallengeRecord(input: {
  challengeId: string;
  inviteCode: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'challenges', input.challengeId), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'challengeInvites', input.inviteCode), {
      status: 'declined',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `challenges/${input.challengeId}`
    );
  }
}

export async function finishChallengeRecord(input: {
  challengeId: string;
  inviteCode: string;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'challenges', input.challengeId), {
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'challengeInvites', input.inviteCode), {
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `challenges/${input.challengeId}`
    );
  }
}

export async function saveChallengeSessionAndProgress(input: {
  challengeId: string;
  session: ChallengeSession;
  isNew: boolean;
  progress: ChallengeProgress;
}): Promise<void> {
  const { challengeId, session, isNew, progress } = input;
  try {
    const batch = writeBatch(db);
    const sessionRef = doc(db, 'challenges', challengeId, 'sessions', session.id);
    if (isNew) {
      batch.set(sessionRef, {
        id: session.id,
        challengeId: session.challengeId,
        userId: session.userId,
        displayName: session.displayName,
        date: session.date,
        status: session.status,
        exercises: session.exercises,
        pointsEarned: session.pointsEarned,
        ...(session.sessionFocus ? { sessionFocus: session.sessionFocus.slice(0, 60) } : {}),
        ...(session.sessionCategory ? { sessionCategory: session.sessionCategory } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(sessionRef, {
        displayName: session.displayName,
        date: session.date,
        status: session.status,
        exercises: session.exercises,
        pointsEarned: session.pointsEarned,
        ...(session.sessionFocus ? { sessionFocus: session.sessionFocus.slice(0, 60) } : {}),
        ...(session.sessionCategory ? { sessionCategory: session.sessionCategory } : {}),
        updatedAt: serverTimestamp(),
      });
    }

    batch.update(doc(db, 'challenges', challengeId, 'progress', progress.userId), {
      displayName: progress.displayName,
      points: progress.points,
      completedWorkouts: progress.completedWorkouts,
      partialWorkouts: progress.partialWorkouts,
      plannedWorkouts: progress.plannedWorkouts,
      targetsMet: progress.targetsMet,
      totalTargets: progress.totalTargets,
      currentStreak: progress.currentStreak,
      bestStreak: progress.bestStreak,
      activeDates: progress.activeDates.slice(0, 31),
      exerciseTotals: progress.exerciseTotals,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `challenges/${challengeId}/sessions/${session.id}`
    );
  }
}

export async function deleteChallengeSessionAndProgress(input: {
  challengeId: string;
  sessionId: string;
  progress: ChallengeProgress;
}): Promise<void> {
  const { challengeId, sessionId, progress } = input;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'challenges', challengeId, 'sessions', sessionId));
    batch.update(doc(db, 'challenges', challengeId, 'progress', progress.userId), {
      displayName: progress.displayName,
      points: progress.points,
      completedWorkouts: progress.completedWorkouts,
      partialWorkouts: progress.partialWorkouts,
      plannedWorkouts: progress.plannedWorkouts,
      targetsMet: progress.targetsMet,
      totalTargets: progress.totalTargets,
      currentStreak: progress.currentStreak,
      bestStreak: progress.bestStreak,
      activeDates: progress.activeDates.slice(0, 31),
      exerciseTotals: progress.exerciseTotals,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `challenges/${challengeId}/sessions/${sessionId}`
    );
  }
}

import { User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  DocumentData,
  DocumentReference,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  WriteBatch,
} from 'firebase/firestore';
import {
  AppDatabase,
  DayOfWeek,
  ExerciseLog,
  Program,
  ProgramWeek,
  Routine,
  RoutineCategory,
  RoutineCode,
  RoutineExercise,
  SessionExercise,
  SessionStatus,
  User,
  WeeklyReview,
  WeeklyReviewItem,
  WeeklyTarget,
  WorkoutSession,
} from '../types/domain';
import { db, handleFirestoreError, OperationType } from './firebase';

const MAX_BATCH_OPS = 380;

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

function tsToISO(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function optionalTsToISO(val: unknown): string | undefined {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return undefined;
}

function deriveUserName(firebaseUser: FirebaseUser): string {
  const fromProfile = firebaseUser.displayName?.trim();
  if (fromProfile) return clampStr(fromProfile, 120);
  const email = firebaseUser.email?.trim() ?? '';
  const namePart = email.split('@')[0]?.replace(/[._-]+/g, ' ').trim();
  if (!namePart) return 'Participante';
  const formatted = namePart
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
  return clampStr(formatted || 'Participante', 120);
}

export function createEmptyAppDatabase(): AppDatabase {
  return {
    schemaVersion: 2,
    user: null,
    program: null,
    routines: [],
    routineExercises: [],
    programWeeks: [],
    weeklyTargets: [],
    workoutSessions: [],
    sessionExercises: [],
    exerciseLogs: [],
    weeklyReviews: [],
    weeklyReviewItems: [],
  };
}

class BatchQueue {
  private batches: WriteBatch[] = [];
  private currentOps = 0;

  private getCurrent(): WriteBatch {
    if (this.batches.length === 0 || this.currentOps >= MAX_BATCH_OPS) {
      this.batches.push(writeBatch(db));
      this.currentOps = 0;
    }
    this.currentOps += 1;
    return this.batches[this.batches.length - 1];
  }

  set(ref: DocumentReference<DocumentData>, data: DocumentData) {
    this.getCurrent().set(ref, data);
  }

  update(ref: DocumentReference<DocumentData>, data: DocumentData) {
    this.getCurrent().update(ref, data);
  }

  delete(ref: DocumentReference<DocumentData>) {
    this.getCurrent().delete(ref);
  }

  async commit() {
    for (const batch of this.batches) {
      await batch.commit();
    }
  }
}

function userDocRef(uid: string) {
  return doc(db, 'users', uid);
}

function subCol(uid: string, name: string) {
  return collection(db, 'users', uid, name);
}

function subDoc(uid: string, name: string, id: string) {
  return doc(db, 'users', uid, name, id);
}

async function listUserSubcollection<T>(
  uid: string,
  subcollectionName: string,
  maxDocs: number
): Promise<T[]> {
  const path = `users/${uid}/${subcollectionName}`;
  try {
    const q = query(
      subCol(uid, subcollectionName),
      where('userId', '==', uid),
      limit(maxDocs)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function ensureUserProfile(
  firebaseUser: FirebaseUser,
  authMethod: 'google' | 'email_link'
): Promise<User> {
  const uid = firebaseUser.uid;
  const path = `users/${uid}`;
  const email = clampStr(firebaseUser.email ?? '', 254).toLowerCase();
  const displayName = deriveUserName(firebaseUser);

  try {
    const snap = await getDoc(userDocRef(uid));
    if (!snap.exists()) {
      await setDoc(userDocRef(uid), {
        id: uid,
        name: displayName,
        email,
        authMethod,
        onboardingCompleted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        id: uid,
        name: displayName,
        email,
        authMethod,
        createdAt: new Date().toISOString(),
        onboardingCompleted: false,
      };
    }

    const data = snap.data();
    const existingName = typeof data.name === 'string' ? data.name : displayName;
    const existingMethod =
      data.authMethod === 'google' || data.authMethod === 'email_link'
        ? data.authMethod
        : authMethod;
    const onboardingCompleted = Boolean(data.onboardingCompleted);

    // Only write when profile fields actually changed (skip no-op writes)
    if (existingName !== displayName || existingMethod !== authMethod) {
      await updateDoc(userDocRef(uid), {
        name: displayName,
        authMethod,
        updatedAt: serverTimestamp(),
      });
    }

    return {
      id: uid,
      name: displayName,
      email: typeof data.email === 'string' ? data.email : email,
      authMethod,
      createdAt: tsToISO(data.createdAt),
      onboardingCompleted,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserDatabase(uid: string, user: User): Promise<AppDatabase> {
  const [
    rawPrograms,
    rawRoutines,
    rawRoutineExercises,
    rawProgramWeeks,
    rawWeeklyTargets,
    rawWorkoutSessions,
    rawSessionExercises,
    rawExerciseLogs,
    rawWeeklyReviews,
    rawWeeklyReviewItems,
  ] = await Promise.all([
    listUserSubcollection<Record<string, unknown>>(uid, 'programs', 5),
    listUserSubcollection<Record<string, unknown>>(uid, 'routines', 50),
    listUserSubcollection<Record<string, unknown>>(uid, 'routineExercises', 300),
    listUserSubcollection<Record<string, unknown>>(uid, 'programWeeks', 120),
    listUserSubcollection<Record<string, unknown>>(uid, 'weeklyTargets', 1000),
    listUserSubcollection<Record<string, unknown>>(uid, 'workoutSessions', 500),
    listUserSubcollection<Record<string, unknown>>(uid, 'sessionExercises', 2000),
    listUserSubcollection<Record<string, unknown>>(uid, 'exerciseLogs', 2000),
    listUserSubcollection<Record<string, unknown>>(uid, 'weeklyReviews', 120),
    listUserSubcollection<Record<string, unknown>>(uid, 'weeklyReviewItems', 1000),
  ]);

  const rawProgram = rawPrograms.find((p) => p.status === 'active') ?? rawPrograms[0];
  const program: Program | null = rawProgram
    ? {
        id: String(rawProgram.id),
        userId: String(rawProgram.userId),
        startDate: String(rawProgram.startDate),
        availableDays: Array.isArray(rawProgram.availableDays)
          ? (rawProgram.availableDays as DayOfWeek[])
          : [],
        status: rawProgram.status === 'paused' ? 'paused' : 'active',
        disclaimerAcceptedAt: optionalTsToISO(rawProgram.disclaimerAcceptedAt),
      }
    : null;

  const VALID_ROUTINE_CODES = new Set<RoutineCode>(['A', 'B', 'C', 'D', 'E', 'M', 'R', 'X']);
  const VALID_DAYS = new Set<DayOfWeek>(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']);
  const VALID_CATEGORIES = new Set<RoutineCategory>(['fortalecimento', 'mobilidade', 'recuperacao_ativa']);

  const routines: Routine[] = rawRoutines
    .map((r) => {
      const rawCode = String(r.code) as RoutineCode;
      const code: RoutineCode = VALID_ROUTINE_CODES.has(rawCode) ? rawCode : 'A';
      const rawDay = typeof r.dayOfWeek === 'string' ? (r.dayOfWeek as DayOfWeek) : undefined;
      const rawCat = typeof r.category === 'string' ? (r.category as RoutineCategory) : undefined;
      return {
        id: String(r.id),
        programId: String(r.programId),
        name: String(r.name),
        code,
        sequenceOrder: Number(r.sequenceOrder),
        ...(r.isArchived === true ? { isArchived: true } : {}),
        ...(rawDay && VALID_DAYS.has(rawDay) ? { dayOfWeek: rawDay } : {}),
        ...(rawCat && VALID_CATEGORIES.has(rawCat) ? { category: rawCat } : {}),
      };
    })
    .sort((a, b) => a.sequenceOrder - b.sequenceOrder);

  const routineExercises: RoutineExercise[] = rawRoutineExercises
    .map((re) => ({
      id: String(re.id),
      routineId: String(re.routineId),
      exerciseId: String(re.exerciseId),
      displayOrder: Number(re.displayOrder),
      initialTarget: Number(re.initialTarget),
      weeklyIncrement: Number(re.weeklyIncrement),
      suggestedSets: String(re.suggestedSets),
      suggestedRest: String(re.suggestedRest),
      status: (re.status === 'suspended' ? 'suspended' : 'active') as RoutineExercise['status'],
      ...(typeof re.suspendedReason === 'string' && re.suspendedReason.length > 0
        ? { suspendedReason: re.suspendedReason }
        : {}),
    }))
    .sort((a, b) => a.displayOrder - b.displayOrder);

  const programWeeks: ProgramWeek[] = rawProgramWeeks
    .map((w) => ({
      id: String(w.id),
      programId: String(w.programId),
      weekNumber: Number(w.weekNumber),
      startDate: String(w.startDate),
      endDate: String(w.endDate),
      reviewStatus: (
        w.reviewStatus === 'reviewed' || w.reviewStatus === 'pending_review'
          ? w.reviewStatus
          : 'open'
      ) as ProgramWeek['reviewStatus'],
    }))
    .sort((a, b) => a.weekNumber - b.weekNumber);

  const weeklyTargets: WeeklyTarget[] = rawWeeklyTargets.map((wt) => ({
    id: String(wt.id),
    programWeekId: String(wt.programWeekId),
    routineExerciseId: String(wt.routineExerciseId),
    target: Number(wt.target),
    increment: Number(wt.increment),
    unit: (wt.unit === 'seconds' ? 'seconds' : 'reps') as WeeklyTarget['unit'],
    status: (wt.status === 'suspended' ? 'suspended' : 'active') as WeeklyTarget['status'],
  }));

  const workoutSessions: WorkoutSession[] = rawWorkoutSessions
    .map((ses) => ({
      id: String(ses.id),
      programWeekId: String(ses.programWeekId),
      routineId: String(ses.routineId),
      scheduledDate: String(ses.scheduledDate),
      originalScheduledDate: String(ses.originalScheduledDate),
      status: String(ses.status) as SessionStatus,
      rescheduleHistory: Array.isArray(ses.rescheduleHistory)
        ? (ses.rescheduleHistory as WorkoutSession['rescheduleHistory'])
        : [],
      ...(optionalTsToISO(ses.completedAt)
        ? { completedAt: optionalTsToISO(ses.completedAt) }
        : {}),
    }))
    .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));

  const sessionExercises: SessionExercise[] = rawSessionExercises.map((se) => ({
    id: String(se.id),
    workoutSessionId: String(se.workoutSessionId),
    routineExerciseId: String(se.routineExerciseId),
    exerciseId: String(se.exerciseId),
    targetSnapshot: Number(se.targetSnapshot),
    unitSnapshot: (se.unitSnapshot === 'seconds' ? 'seconds' : 'reps') as SessionExercise['unitSnapshot'],
    ...(typeof se.suggestedSetsSnapshot === 'string' && se.suggestedSetsSnapshot.length > 0
      ? { suggestedSetsSnapshot: se.suggestedSetsSnapshot }
      : {}),
    status: (se.status === 'suspended' ? 'suspended' : 'active') as SessionExercise['status'],
  }));

  const exerciseLogs: ExerciseLog[] = rawExerciseLogs.map((l) => ({
    id: String(l.id),
    sessionExerciseId: String(l.sessionExerciseId),
    actualQuantity: Number(l.actualQuantity),
    createdAt: tsToISO(l.createdAt),
    updatedAt: tsToISO(l.updatedAt),
  }));

  const weeklyReviews: WeeklyReview[] = rawWeeklyReviews.map((r) => ({
    id: String(r.id),
    programWeekId: String(r.programWeekId),
    status: 'confirmed',
    confirmedAt: tsToISO(r.confirmedAt),
  }));

  const weeklyReviewItems: WeeklyReviewItem[] = rawWeeklyReviewItems.map((i) => ({
    id: String(i.id),
    weeklyReviewId: String(i.weeklyReviewId),
    routineExerciseId: String(i.routineExerciseId),
    previousTarget: Number(i.previousTarget),
    suggestedTarget: Number(i.suggestedTarget),
    confirmedTarget: Number(i.confirmedTarget),
    effort: String(i.effort) as WeeklyReviewItem['effort'],
    action: String(i.action) as WeeklyReviewItem['action'],
    recommendationReason: String(i.recommendationReason),
  }));

  return {
    schemaVersion: 2,
    user,
    program,
    routines,
    routineExercises,
    programWeeks,
    weeklyTargets,
    workoutSessions,
    sessionExercises,
    exerciseLogs,
    weeklyReviews,
    weeklyReviewItems,
  };
}

function formatRoutineWrite(uid: string, r: Routine) {
  return {
    id: r.id,
    userId: uid,
    programId: r.programId,
    name: clampStr(r.name, 80),
    code: r.code,
    sequenceOrder: clampNum(Math.floor(r.sequenceOrder), 1, 30),
    ...(r.isArchived !== undefined ? { isArchived: r.isArchived } : {}),
    ...(r.dayOfWeek !== undefined ? { dayOfWeek: r.dayOfWeek } : {}),
    ...(r.category !== undefined ? { category: r.category } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function formatRoutineExerciseWrite(uid: string, re: RoutineExercise) {
  return {
    id: re.id,
    userId: uid,
    routineId: re.routineId,
    exerciseId: re.exerciseId,
    displayOrder: clampNum(Math.floor(re.displayOrder), 1, 100),
    initialTarget: clampNum(Math.floor(re.initialTarget), 1, 10000),
    weeklyIncrement: clampNum(Math.floor(re.weeklyIncrement), 0, 1000),
    suggestedSets: clampStr(re.suggestedSets || '3 séries', 40),
    suggestedRest: clampStr(re.suggestedRest || '60s', 40),
    status: re.status,
    ...(re.suspendedReason !== undefined
      ? { suspendedReason: clampStr(re.suspendedReason, 300) }
      : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function formatWeekWrite(uid: string, w: ProgramWeek) {
  return {
    id: w.id,
    userId: uid,
    programId: w.programId,
    weekNumber: clampNum(Math.floor(w.weekNumber), 1, 5200),
    startDate: w.startDate,
    endDate: w.endDate,
    reviewStatus: w.reviewStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function formatWeeklyTargetWrite(uid: string, wt: WeeklyTarget) {
  return {
    id: wt.id,
    userId: uid,
    programWeekId: wt.programWeekId,
    routineExerciseId: wt.routineExerciseId,
    target: clampNum(Math.floor(wt.target), 1, 10000),
    increment: clampNum(Math.floor(wt.increment), 0, 1000),
    unit: wt.unit,
    status: wt.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function formatSessionWrite(uid: string, ses: WorkoutSession) {
  return {
    id: ses.id,
    userId: uid,
    programWeekId: ses.programWeekId,
    routineId: ses.routineId,
    scheduledDate: ses.scheduledDate,
    originalScheduledDate: ses.originalScheduledDate,
    status: ses.status,
    rescheduleHistory: ses.rescheduleHistory.slice(-30),
    ...(ses.completedAt ? { completedAt: serverTimestamp() } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function formatSessionExerciseWrite(uid: string, se: SessionExercise) {
  return {
    id: se.id,
    userId: uid,
    workoutSessionId: se.workoutSessionId,
    routineExerciseId: se.routineExerciseId,
    exerciseId: se.exerciseId,
    targetSnapshot: clampNum(Math.floor(se.targetSnapshot), 1, 10000),
    unitSnapshot: se.unitSnapshot,
    ...(se.suggestedSetsSnapshot
      ? { suggestedSetsSnapshot: clampStr(se.suggestedSetsSnapshot, 40) }
      : {}),
    status: se.status,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function commitOnboardingBundle(
  uid: string,
  payload: {
    program: Program;
    routines: Routine[];
    routineExercises: RoutineExercise[];
    week: ProgramWeek;
    weeklyTargets: WeeklyTarget[];
    sessions: WorkoutSession[];
    sessionExercises: SessionExercise[];
  }
): Promise<void> {
  const path = `users/${uid}/programs/${payload.program.id}`;
  try {
    const q = new BatchQueue();
    q.update(userDocRef(uid), {
      onboardingCompleted: true,
      updatedAt: serverTimestamp(),
    });
    q.set(subDoc(uid, 'programs', payload.program.id), {
      id: payload.program.id,
      userId: uid,
      startDate: payload.program.startDate,
      availableDays: payload.program.availableDays.slice(0, 7),
      status: payload.program.status,
      disclaimerAcceptedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const r of payload.routines) {
      q.set(subDoc(uid, 'routines', r.id), formatRoutineWrite(uid, r));
    }
    for (const re of payload.routineExercises) {
      q.set(subDoc(uid, 'routineExercises', re.id), formatRoutineExerciseWrite(uid, re));
    }
    q.set(subDoc(uid, 'programWeeks', payload.week.id), formatWeekWrite(uid, payload.week));
    for (const wt of payload.weeklyTargets) {
      q.set(subDoc(uid, 'weeklyTargets', wt.id), formatWeeklyTargetWrite(uid, wt));
    }
    for (const ses of payload.sessions) {
      q.set(subDoc(uid, 'workoutSessions', ses.id), formatSessionWrite(uid, ses));
    }
    for (const se of payload.sessionExercises) {
      q.set(subDoc(uid, 'sessionExercises', se.id), formatSessionExerciseWrite(uid, se));
    }
    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistWeekBundle(
  uid: string,
  bundle: {
    week: ProgramWeek;
    weeklyTargets: WeeklyTarget[];
    sessions: WorkoutSession[];
    sessionExercises: SessionExercise[];
  }
): Promise<void> {
  const path = `users/${uid}/programWeeks/${bundle.week.id}`;
  try {
    const q = new BatchQueue();
    q.set(subDoc(uid, 'programWeeks', bundle.week.id), formatWeekWrite(uid, bundle.week));
    for (const wt of bundle.weeklyTargets) {
      q.set(subDoc(uid, 'weeklyTargets', wt.id), formatWeeklyTargetWrite(uid, wt));
    }
    for (const ses of bundle.sessions) {
      q.set(subDoc(uid, 'workoutSessions', ses.id), formatSessionWrite(uid, ses));
    }
    for (const se of bundle.sessionExercises) {
      q.set(subDoc(uid, 'sessionExercises', se.id), formatSessionExerciseWrite(uid, se));
    }
    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistLogAndSession(
  uid: string,
  params: {
    logAction: 'create' | 'update' | 'delete';
    log: ExerciseLog;
    sessionId: string;
    sessionStatus: SessionStatus;
    markCompletedAt: boolean;
    clearCompletedAt: boolean;
  }
): Promise<void> {
  const path = `users/${uid}/exerciseLogs/${params.log.id}`;
  try {
    const q = new BatchQueue();
    const logRef = subDoc(uid, 'exerciseLogs', params.log.id);
    if (params.logAction === 'create') {
      q.set(logRef, {
        id: params.log.id,
        userId: uid,
        sessionExerciseId: params.log.sessionExerciseId,
        actualQuantity: clampNum(Math.floor(params.log.actualQuantity), 0, 100000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (params.logAction === 'update') {
      q.update(logRef, {
        actualQuantity: clampNum(Math.floor(params.log.actualQuantity), 0, 100000),
        updatedAt: serverTimestamp(),
      });
    } else {
      q.delete(logRef);
    }

    const sessionUpdate: Record<string, unknown> = {
      status: params.sessionStatus,
      updatedAt: serverTimestamp(),
    };
    if (params.markCompletedAt) {
      sessionUpdate.completedAt = serverTimestamp();
    } else if (params.clearCompletedAt) {
      sessionUpdate.completedAt = deleteField();
    }
    q.update(subDoc(uid, 'workoutSessions', params.sessionId), sessionUpdate);
    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistSessionStatus(
  uid: string,
  sessionId: string,
  status: SessionStatus
): Promise<void> {
  const path = `users/${uid}/workoutSessions/${sessionId}`;
  try {
    await updateDoc(subDoc(uid, 'workoutSessions', sessionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistLogRestore(
  uid: string,
  log: ExerciseLog
): Promise<void> {
  const path = `users/${uid}/exerciseLogs/${log.id}`;
  try {
    await setDoc(subDoc(uid, 'exerciseLogs', log.id), {
      id: log.id,
      userId: uid,
      sessionExerciseId: log.sessionExerciseId,
      actualQuantity: clampNum(Math.floor(log.actualQuantity), 0, 100000),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistLogDelete(uid: string, logId: string): Promise<void> {
  const path = `users/${uid}/exerciseLogs/${logId}`;
  try {
    await deleteDoc(subDoc(uid, 'exerciseLogs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistSessionReschedule(
  uid: string,
  session: WorkoutSession
): Promise<void> {
  const path = `users/${uid}/workoutSessions/${session.id}`;
  try {
    await updateDoc(subDoc(uid, 'workoutSessions', session.id), {
      programWeekId: session.programWeekId,
      scheduledDate: session.scheduledDate,
      status: 'rescheduled',
      rescheduleHistory: session.rescheduleHistory.slice(-30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistRoutineConfigChanges(
  uid: string,
  diff: {
    upsertRoutineExercises: RoutineExercise[];
    existingRoutineExerciseIds: Set<string>;
    deletedRoutineExerciseIds: string[];
    upsertTargets: WeeklyTarget[];
    existingTargetIds: Set<string>;
    deletedSessionExerciseIds: string[];
    createdSessionExercises: SessionExercise[];
  }
): Promise<void> {
  const path = `users/${uid}/routineExercises`;
  try {
    const q = new BatchQueue();

    for (const re of diff.upsertRoutineExercises) {
      const ref = subDoc(uid, 'routineExercises', re.id);
      if (diff.existingRoutineExerciseIds.has(re.id)) {
        q.update(ref, {
          exerciseId: re.exerciseId,
          displayOrder: clampNum(Math.floor(re.displayOrder), 1, 100),
          initialTarget: clampNum(Math.floor(re.initialTarget), 1, 10000),
          weeklyIncrement: clampNum(Math.floor(re.weeklyIncrement), 0, 1000),
          suggestedSets: clampStr(re.suggestedSets || '3 séries', 40),
          suggestedRest: clampStr(re.suggestedRest || '60s', 40),
          status: re.status,
          suspendedReason:
            re.suspendedReason !== undefined
              ? clampStr(re.suspendedReason, 300)
              : deleteField(),
          updatedAt: serverTimestamp(),
        });
      } else {
        q.set(ref, formatRoutineExerciseWrite(uid, re));
      }
    }

    for (const delId of diff.deletedRoutineExerciseIds) {
      q.delete(subDoc(uid, 'routineExercises', delId));
    }

    for (const wt of diff.upsertTargets) {
      const ref = subDoc(uid, 'weeklyTargets', wt.id);
      if (diff.existingTargetIds.has(wt.id)) {
        q.update(ref, {
          target: clampNum(Math.floor(wt.target), 1, 10000),
          increment: clampNum(Math.floor(wt.increment), 0, 1000),
          unit: wt.unit,
          status: wt.status,
          updatedAt: serverTimestamp(),
        });
      } else {
        q.set(ref, formatWeeklyTargetWrite(uid, wt));
      }
    }

    for (const seId of diff.deletedSessionExerciseIds) {
      q.delete(subDoc(uid, 'sessionExercises', seId));
    }

    for (const se of diff.createdSessionExercises) {
      q.set(subDoc(uid, 'sessionExercises', se.id), formatSessionExerciseWrite(uid, se));
    }

    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistProgramDaysUpdate(
  uid: string,
  diff: {
    programId: string;
    availableDays: DayOfWeek[];
    removedSessionIds: string[];
    removedSessionExerciseIds: string[];
    newWeek?: ProgramWeek;
    newWeeklyTargets?: WeeklyTarget[];
    createdSessions: WorkoutSession[];
    createdSessionExercises: SessionExercise[];
  }
): Promise<void> {
  const path = `users/${uid}/programs/${diff.programId}`;
  try {
    const q = new BatchQueue();

    q.update(subDoc(uid, 'programs', diff.programId), {
      availableDays: diff.availableDays.slice(0, 7),
      updatedAt: serverTimestamp(),
    });

    for (const seId of diff.removedSessionExerciseIds) {
      q.delete(subDoc(uid, 'sessionExercises', seId));
    }
    for (const sesId of diff.removedSessionIds) {
      q.delete(subDoc(uid, 'workoutSessions', sesId));
    }

    if (diff.newWeek) {
      q.set(subDoc(uid, 'programWeeks', diff.newWeek.id), formatWeekWrite(uid, diff.newWeek));
    }
    if (diff.newWeeklyTargets) {
      for (const wt of diff.newWeeklyTargets) {
        q.set(subDoc(uid, 'weeklyTargets', wt.id), formatWeeklyTargetWrite(uid, wt));
      }
    }

    for (const ses of diff.createdSessions) {
      q.set(subDoc(uid, 'workoutSessions', ses.id), formatSessionWrite(uid, ses));
    }
    for (const se of diff.createdSessionExercises) {
      q.set(subDoc(uid, 'sessionExercises', se.id), formatSessionExerciseWrite(uid, se));
    }

    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistProgramTemplateSwitch(
  uid: string,
  payload: {
    programId: string;
    availableDays: DayOfWeek[];
    archivedRoutineIds: string[];
    createdRoutines: Routine[];
    createdRoutineExercises: RoutineExercise[];
    removedSessionIds: string[];
    removedSessionExerciseIds: string[];
    newWeek?: ProgramWeek;
    createdWeeklyTargets: WeeklyTarget[];
    createdSessions: WorkoutSession[];
    createdSessionExercises: SessionExercise[];
  }
): Promise<void> {
  const path = `users/${uid}/programs/${payload.programId}`;
  try {
    const q = new BatchQueue();

    q.update(subDoc(uid, 'programs', payload.programId), {
      availableDays: payload.availableDays.slice(0, 7),
      updatedAt: serverTimestamp(),
    });

    for (const oldId of payload.archivedRoutineIds) {
      q.update(subDoc(uid, 'routines', oldId), {
        isArchived: true,
        updatedAt: serverTimestamp(),
      });
    }

    for (const r of payload.createdRoutines) {
      q.set(subDoc(uid, 'routines', r.id), formatRoutineWrite(uid, r));
    }

    for (const re of payload.createdRoutineExercises) {
      q.set(subDoc(uid, 'routineExercises', re.id), formatRoutineExerciseWrite(uid, re));
    }

    for (const seId of payload.removedSessionExerciseIds) {
      q.delete(subDoc(uid, 'sessionExercises', seId));
    }
    for (const sesId of payload.removedSessionIds) {
      q.delete(subDoc(uid, 'workoutSessions', sesId));
    }

    if (payload.newWeek) {
      q.set(subDoc(uid, 'programWeeks', payload.newWeek.id), formatWeekWrite(uid, payload.newWeek));
    }

    for (const wt of payload.createdWeeklyTargets) {
      q.set(subDoc(uid, 'weeklyTargets', wt.id), formatWeeklyTargetWrite(uid, wt));
    }

    for (const ses of payload.createdSessions) {
      q.set(subDoc(uid, 'workoutSessions', ses.id), formatSessionWrite(uid, ses));
    }
    for (const se of payload.createdSessionExercises) {
      q.set(subDoc(uid, 'sessionExercises', se.id), formatSessionExerciseWrite(uid, se));
    }

    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistWeeklyReviewConfirmation(
  uid: string,
  payload: {
    weekId: string;
    review: WeeklyReview;
    reviewItems: WeeklyReviewItem[];
    updatedRoutineExercises: Array<{
      id: string;
      status: 'active' | 'suspended';
      suspendedReason?: string;
    }>;
    updatedWeeklyTargets: Array<{
      id: string;
      target: number;
      status: 'active' | 'suspended';
    }>;
    updatedSessionExercises: Array<{
      id: string;
      targetSnapshot: number;
      status: 'active' | 'suspended';
    }>;
  }
): Promise<void> {
  const path = `users/${uid}/weeklyReviews/${payload.review.id}`;
  try {
    const q = new BatchQueue();

    q.update(subDoc(uid, 'programWeeks', payload.weekId), {
      reviewStatus: 'reviewed',
      updatedAt: serverTimestamp(),
    });

    q.set(subDoc(uid, 'weeklyReviews', payload.review.id), {
      id: payload.review.id,
      userId: uid,
      programWeekId: payload.review.programWeekId,
      status: 'confirmed',
      confirmedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (const item of payload.reviewItems) {
      q.set(subDoc(uid, 'weeklyReviewItems', item.id), {
        id: item.id,
        userId: uid,
        weeklyReviewId: item.weeklyReviewId,
        routineExerciseId: item.routineExerciseId,
        previousTarget: clampNum(Math.floor(item.previousTarget), 1, 10000),
        suggestedTarget: clampNum(Math.floor(item.suggestedTarget), 1, 10000),
        confirmedTarget: clampNum(Math.floor(item.confirmedTarget), 1, 10000),
        effort: item.effort,
        action: item.action,
        recommendationReason: clampStr(item.recommendationReason || 'Meta mantida.', 500),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const re of payload.updatedRoutineExercises) {
      q.update(subDoc(uid, 'routineExercises', re.id), {
        status: re.status,
        suspendedReason:
          re.suspendedReason !== undefined
            ? clampStr(re.suspendedReason, 300)
            : deleteField(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const wt of payload.updatedWeeklyTargets) {
      q.update(subDoc(uid, 'weeklyTargets', wt.id), {
        target: clampNum(Math.floor(wt.target), 1, 10000),
        status: wt.status,
        updatedAt: serverTimestamp(),
      });
    }

    for (const se of payload.updatedSessionExercises) {
      q.update(subDoc(uid, 'sessionExercises', se.id), {
        targetSnapshot: clampNum(Math.floor(se.targetSnapshot), 1, 10000),
        status: se.status,
        updatedAt: serverTimestamp(),
      });
    }

    await q.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

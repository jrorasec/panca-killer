import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  isSignInWithEmailLink,
  onAuthStateChanged,
  sendSignInLinkToEmail,
  signInWithEmailLink as firebaseSignInWithEmailLink,
  signInWithPopup,
  signOut as firebaseSignOut,
  User as FirebaseUser,
} from 'firebase/auth';
import { EXERCISE_MAP } from '../data/exerciseCatalog';
import {
  AppDatabase,
  DayOfWeek,
  EffortLevel,
  ExerciseLog,
  PrimaryTab,
  ProgressionAction,
  Routine,
  RoutineCode,
  RoutineExercise,
  SessionExercise,
  SessionStatus,
  WeeklyReview,
  WeeklyReviewItem,
  WeeklyTarget,
  WorkoutSession,
} from '../types/domain';
import { IndividualDraftRoutine } from '../data/individualTemplates';
import {
  addDays,
  getDayOfWeek,
  getTimestampNow,
  getTodayISO,
  getWeekBounds,
  getWeekDates,
} from '../services/dateService';
import {
  ensureWeekExistsForDate,
  evaluateExerciseProgression,
  generateWeekBundle,
  makeId,
} from '../services/progressionEngine';
import { auth, googleProvider } from '../services/firebase';
import {
  commitOnboardingBundle,
  createEmptyAppDatabase,
  ensureUserProfile,
  loadUserDatabase,
  persistLogAndSession,
  persistProgramDaysUpdate,
  persistProgramTemplateSwitch,
  persistRoutineConfigChanges,
  persistSessionReschedule,
  persistSessionStatus,
  persistWeekBundle,
  persistWeeklyReviewConfirmation,
} from '../services/firestoreRepository';
import {
  buildTestDatabase,
  isTestModeStored,
  setTestModeStored,
  TEST_USER_ID,
} from '../services/testMode';

const EMAIL_LINK_STORAGE_KEY = 'panca_killer_email_for_signin';

export interface ToastState {
  id: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

export interface OnboardingDraftRoutineItem {
  exerciseId: string;
  initialTarget: number;
  weeklyIncrement: number;
  suggestedSets: string;
  suggestedRest: string;
}

export interface OnboardingPayload {
  availableDays: DayOfWeek[];
  routineAItems: OnboardingDraftRoutineItem[];
  routineBItems: OnboardingDraftRoutineItem[];
  customRoutines?: IndividualDraftRoutine[];
}

export interface ReviewDecisionInput {
  routineExerciseId: string;
  effort: EffortLevel;
  confirmedTarget: number;
  action: ProgressionAction;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface AppContextValue {
  db: AppDatabase;
  todayISO: string;
  authReady: boolean;
  dataLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  pendingEmailLinkPrompt: boolean;
  isAuthenticated: boolean;
  isTestMode: boolean;
  needsOnboarding: boolean;
  activeTab: PrimaryTab;
  setActiveTab: (tab: PrimaryTab) => void;
  storageCorruptedError: string | null;
  toast: ToastState | null;
  showToast: (
    message: string,
    tone?: ToastState['tone'],
    undoLabel?: string,
    onUndo?: () => void
  ) => void;
  dismissToast: () => void;

  // Auth
  signInWithGoogle: () => Promise<AuthActionResult>;
  sendEmailSignInLink: (email: string) => Promise<AuthActionResult>;
  completeEmailLinkSignIn: (email: string) => Promise<AuthActionResult>;
  cancelPendingEmailLink: () => void;
  enterTestMode: () => void;
  signOut: () => Promise<void>;

  // Onboarding
  completeOnboarding: (payload: OnboardingPayload) => boolean;

  // Today / Logging
  quickRecordExercise: (sessionExerciseId: string) => void;
  saveExerciseQuantity: (sessionExerciseId: string, quantity: number) => void;
  markSessionMissed: (sessionId: string) => void;
  rescheduleSession: (sessionId: string, targetDateISO: string) => { ok: boolean; error?: string; warning?: string };

  // Routine management
  updateRoutineConfig: (
    routineId: string,
    items: Array<{
      id?: string;
      exerciseId: string;
      initialTarget: number;
      weeklyIncrement: number;
      suggestedSets: string;
      suggestedRest: string;
      status: 'active' | 'suspended';
    }>
  ) => void;
  updateProgramDays: (days: DayOfWeek[]) => void;
  applyIndividualTemplate: (
    availableDays: DayOfWeek[],
    draftRoutines: IndividualDraftRoutine[],
    templateTitle: string
  ) => void;

  // Weekly Review
  confirmWeeklyReview: (weekId: string, decisions: ReviewDecisionInput[]) => { ok: boolean; message: string };

  // App recovery
  resetAppData: () => void;
  clearStorageCorruptionNotice: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const UNIT_MAP: Record<string, 'reps' | 'seconds'> = Object.fromEntries(
  Object.values(EXERCISE_MAP).map((e) => [e.id, e.unit])
);

function mapAuthErrorToMessage(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Login cancelado antes de concluir.';
    case 'auth/cancelled-popup-request':
      return 'A solicitação anterior foi substituída. Tente novamente.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente novamente.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      return host
        ? `O domínio "${host}" ainda não está autorizado no Firebase Authentication (projeto panca-killer-11af7). Adicione-o em Authentication > Settings > Authorized domains.`
        : 'Este domínio ainda não está autorizado no Firebase Authentication. Adicione-o em Authentication > Settings > Authorized domains.';
    }
    case 'auth/operation-not-allowed':
      return 'O acesso por link de e-mail ainda não está ativado no Firebase Console. Ative em Authentication > Sign-in method.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'Este link de acesso expirou ou já foi utilizado. Solicite um novo link.';
    case 'auth/network-request-failed':
      return 'Sem conexão com a internet no momento. Verifique sua rede e tente novamente.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas em sequência. Aguarde alguns minutos e tente novamente.';
    default:
      return 'Não foi possível concluir o acesso agora. Tente novamente.';
  }
}

function resolveAuthMethod(firebaseUser: FirebaseUser): 'google' | 'email_link' {
  const hasGoogle = firebaseUser.providerData.some((p) => p.providerId === 'google.com');
  return hasGoogle ? 'google' : 'email_link';
}

function stripEmailLinkParams() {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState({}, document.title, window.location.pathname);
  } catch {
    // ignore history errors
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => createEmptyAppDatabase());
  const dbRef = useRef<AppDatabase>(db);
  dbRef.current = db;

  const [authReady, setAuthReady] = useState(false);
  const [dataLoading, setDataLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [pendingEmailLinkPrompt, setPendingEmailLinkPrompt] = useState(false);
  const [storageCorruptedError, setStorageCorruptedError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PrimaryTab>('hoje');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [isTestMode, setIsTestMode] = useState<boolean>(() => isTestModeStored());
  const isTestModeRef = useRef<boolean>(isTestMode);
  isTestModeRef.current = isTestMode;

  const todayISO = getTodayISO(null);

  const showToast = useCallback(
    (
      message: string,
      tone: ToastState['tone'] = 'success',
      undoLabel?: string,
      onUndo?: () => void
    ) => {
      const id = makeId('tst');
      setToast({ id, message, tone, undoLabel, onUndo });
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);
  const clearAuthError = useCallback(() => setAuthError(null), []);

  const syncFailedToast = useCallback(
    (err: unknown) => {
      const text = err instanceof Error ? err.message : String(err);
      if (text.includes('Quota exceeded')) {
        showToast(
          'Limite diário do banco de dados atingido. As alterações serão retomadas amanhã.',
          'error'
        );
      } else if (text.includes('the client is offline') || text.includes('network')) {
        showToast(
          'Sem conexão com a nuvem no momento. Verifique sua internet e tente novamente.',
          'warning'
        );
      } else if (
        text.includes('permission-denied') ||
        text.includes('Missing or insufficient permissions')
      ) {
        showToast(
          'Permissão recusada no Firebase. Republique o firestore.rules atualizado no console.',
          'error'
        );
      } else {
        showToast(
          'Não foi possível salvar suas alterações na nuvem. Recarregue a página.',
          'error'
        );
      }
    },
    [showToast]
  );

  const loadAuthenticatedUser = useCallback(
    async (firebaseUser: FirebaseUser) => {
      setDataLoading(true);
      setStorageCorruptedError(null);
      try {
        const authMethod = resolveAuthMethod(firebaseUser);
        const profile = await ensureUserProfile(firebaseUser, authMethod);
        let loaded = await loadUserDatabase(firebaseUser.uid, profile);

        // Automatic week rollover: generate missing current week if user returns in a new week
        if (loaded.program && loaded.routines.length > 0 && loaded.routineExercises.length > 0) {
          const generated = ensureWeekExistsForDate(
            todayISO,
            loaded.program,
            loaded.routines,
            loaded.routineExercises,
            loaded.programWeeks,
            loaded.weeklyTargets,
            loaded.workoutSessions,
            UNIT_MAP
          );
          if (generated) {
            await persistWeekBundle(firebaseUser.uid, generated);
            loaded = {
              ...loaded,
              programWeeks: [...loaded.programWeeks, generated.week],
              weeklyTargets: [...loaded.weeklyTargets, ...generated.weeklyTargets],
              workoutSessions: [...loaded.workoutSessions, ...generated.sessions].sort((a, b) =>
                a.scheduledDate.localeCompare(b.scheduledDate)
              ),
              sessionExercises: [...loaded.sessionExercises, ...generated.sessionExercises],
            };
          }
        }

        setDb(loaded);
      } catch (err) {
        console.error('Failed to load user data from Firestore:', err);
        const msg =
          err instanceof Error && err.message.includes('Quota exceeded')
            ? 'Limite diário do banco de dados atingido. Tente novamente amanhã.'
            : 'Não foi possível carregar seus treinos da nuvem. Verifique sua conexão e tente novamente.';
        setStorageCorruptedError(msg);
      } finally {
        setDataLoading(false);
        setAuthReady(true);
      }
    },
    [todayISO]
  );

  // Check Email Link callback + subscribe to Firebase Auth state
  useEffect(() => {
    let active = true;

    const handlePossibleEmailLink = async () => {
      if (typeof window === 'undefined') return;
      if (!isSignInWithEmailLink(auth, window.location.href)) return;
      const savedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
      if (!savedEmail) {
        if (active) setPendingEmailLinkPrompt(true);
        return;
      }
      try {
        await firebaseSignInWithEmailLink(auth, savedEmail, window.location.href);
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        stripEmailLinkParams();
        if (active) setPendingEmailLinkPrompt(false);
      } catch (err) {
        if (active) {
          setAuthError(mapAuthErrorToMessage(err));
          setPendingEmailLinkPrompt(false);
        }
        stripEmailLinkParams();
      }
    };

    void handlePossibleEmailLink();

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (!active) return;
      if (isTestModeRef.current) {
        setDb((prev) => (prev.user ? prev : buildTestDatabase(todayISO)));
        setDataLoading(false);
        setAuthReady(true);
        return;
      }
      if (firebaseUser) {
        setAuthError(null);
        void loadAuthenticatedUser(firebaseUser);
      } else {
        setDb(createEmptyAppDatabase());
        setDataLoading(false);
        setAuthReady(true);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [loadAuthenticatedUser, todayISO]);

  const isAuthenticated = Boolean((auth.currentUser || isTestMode) && db.user);
  const needsOnboarding = isAuthenticated && (!db.user?.onboardingCompleted || !db.program);

  const signInWithGoogle = useCallback(async (): Promise<AuthActionResult> => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setActiveTab('hoje');
      showToast('Acesso com Google realizado.', 'success');
      return { ok: true };
    } catch (err) {
      const msg = mapAuthErrorToMessage(err);
      setAuthError(msg);
      return { ok: false, error: msg };
    }
  }, [showToast]);

  const sendEmailSignInLink = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const msg = 'Informe um endereço de e-mail válido.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      try {
        const actionCodeSettings = {
          url: `${window.location.origin}${window.location.pathname}`,
          handleCodeInApp: true,
        };
        await sendSignInLinkToEmail(auth, cleanEmail, actionCodeSettings);
        window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
        showToast('Link de acesso enviado para seu e-mail.', 'info');
        return { ok: true };
      } catch (err) {
        const msg = mapAuthErrorToMessage(err);
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const completeEmailLinkSignIn = useCallback(
    async (email: string): Promise<AuthActionResult> => {
      setAuthError(null);
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        const msg = 'Informe o mesmo e-mail usado para pedir o link.';
        setAuthError(msg);
        return { ok: false, error: msg };
      }
      try {
        await firebaseSignInWithEmailLink(auth, cleanEmail, window.location.href);
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        stripEmailLinkParams();
        setPendingEmailLinkPrompt(false);
        setActiveTab('hoje');
        showToast('Acesso confirmado com sucesso.', 'success');
        return { ok: true };
      } catch (err) {
        const msg = mapAuthErrorToMessage(err);
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  const cancelPendingEmailLink = useCallback(() => {
    setPendingEmailLinkPrompt(false);
    setAuthError(null);
    stripEmailLinkParams();
  }, []);

  const enterTestMode = useCallback(() => {
    setAuthError(null);
    setStorageCorruptedError(null);
    setTestModeStored(true);
    setIsTestMode(true);
    isTestModeRef.current = true;
    setDb(buildTestDatabase(todayISO));
    setActiveTab('hoje');
    setDataLoading(false);
    setAuthReady(true);
    showToast('Modo de teste local ativado.', 'info');
  }, [showToast, todayISO]);

  const signOut = useCallback(async () => {
    if (isTestModeRef.current) {
      setTestModeStored(false);
      setIsTestMode(false);
      isTestModeRef.current = false;
      setDb(createEmptyAppDatabase());
      setActiveTab('hoje');
      showToast('Você saiu do modo de teste.', 'info');
      return;
    }
    try {
      await firebaseSignOut(auth);
      setDb(createEmptyAppDatabase());
      setActiveTab('hoje');
      showToast('Você saiu da sua conta.', 'info');
    } catch (err) {
      showToast('Não foi possível sair da conta agora.', 'error');
      console.error('Sign out error:', err);
    }
  }, [showToast]);

  const completeOnboarding = useCallback(
    (payload: OnboardingPayload): boolean => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid || !dbRef.current.user) return false;

      const startDate = todayISO;
      const weekBounds = getWeekBounds(startDate);
      const programId = makeId('prg');
      const routines: Routine[] = [];
      const routineExercises: RoutineExercise[] = [];

      if (payload.customRoutines && payload.customRoutines.length > 0) {
        payload.customRoutines.forEach((draft, idx) => {
          const rId = makeId(`rtn${draft.code}`);
          routines.push({
            id: rId,
            programId,
            name: draft.name,
            code: draft.code,
            sequenceOrder: idx + 1,
            ...(draft.dayOfWeek ? { dayOfWeek: draft.dayOfWeek } : {}),
            ...(draft.category ? { category: draft.category } : {}),
          });
          draft.items.forEach((item, exIdx) => {
            routineExercises.push({
              id: makeId('re'),
              routineId: rId,
              exerciseId: item.exerciseId,
              displayOrder: exIdx + 1,
              initialTarget: item.initialTarget,
              weeklyIncrement: item.weeklyIncrement,
              suggestedSets: item.suggestedSets,
              suggestedRest: item.suggestedRest,
              status: 'active',
            });
          });
        });
      } else {
        const routineAId = makeId('rtnA');
        const routineBId = makeId('rtnB');
        routines.push(
          {
            id: routineAId,
            programId,
            name: 'Treino A',
            code: 'A',
            sequenceOrder: 1,
          },
          {
            id: routineBId,
            programId,
            name: 'Treino B',
            code: 'B',
            sequenceOrder: 2,
          }
        );
        payload.routineAItems.forEach((item, idx) => {
          routineExercises.push({
            id: makeId('rea'),
            routineId: routineAId,
            exerciseId: item.exerciseId,
            displayOrder: idx + 1,
            initialTarget: item.initialTarget,
            weeklyIncrement: item.weeklyIncrement,
            suggestedSets: item.suggestedSets,
            suggestedRest: item.suggestedRest,
            status: 'active',
          });
        });
        payload.routineBItems.forEach((item, idx) => {
          routineExercises.push({
            id: makeId('reb'),
            routineId: routineBId,
            exerciseId: item.exerciseId,
            displayOrder: idx + 1,
            initialTarget: item.initialTarget,
            weeklyIncrement: item.weeklyIncrement,
            suggestedSets: item.suggestedSets,
            suggestedRest: item.suggestedRest,
            status: 'active',
          });
        });
      }

      const program = {
        id: programId,
        userId: uid,
        startDate,
        availableDays: payload.availableDays,
        status: 'active' as const,
        disclaimerAcceptedAt: getTimestampNow(),
      };

      const wk1 = generateWeekBundle({
        program,
        routines,
        routineExercises,
        weekNumber: 1,
        weekStartDate: weekBounds.startDate,
        startingRoutineCode: routines[0]?.code ?? 'A',
        minDateInclusive: startDate,
      });

      wk1.weeklyTargets = wk1.weeklyTargets.map((wt) => {
        const re = routineExercises.find((r) => r.id === wt.routineExerciseId);
        return { ...wt, unit: re ? UNIT_MAP[re.exerciseId] ?? 'reps' : 'reps' };
      });
      wk1.sessionExercises = wk1.sessionExercises.map((se) => ({
        ...se,
        unitSnapshot: UNIT_MAP[se.exerciseId] ?? 'reps',
      }));

      const prevSnap = dbRef.current;
      setDb((prev) => ({
        ...prev,
        user: prev.user ? { ...prev.user, onboardingCompleted: true } : null,
        program,
        routines,
        routineExercises,
        programWeeks: [wk1.week],
        weeklyTargets: wk1.weeklyTargets,
        workoutSessions: wk1.sessions,
        sessionExercises: wk1.sessionExercises,
        exerciseLogs: [],
        weeklyReviews: [],
        weeklyReviewItems: [],
      }));
      setActiveTab('hoje');
      showToast('Programa inicial configurado. Bom treino!', 'success');

      if (!isTestModeRef.current) {
        void commitOnboardingBundle(uid, {
          program,
          routines,
          routineExercises,
          week: wk1.week,
          weeklyTargets: wk1.weeklyTargets,
          sessions: wk1.sessions,
          sessionExercises: wk1.sessionExercises,
        }).catch((err) => {
          setDb(prevSnap);
          syncFailedToast(err);
        });
      }

      return true;
    },
    [showToast, syncFailedToast, todayISO]
  );

  const computeSessionStatusForLogs = (
    ses: WorkoutSession,
    sessionExercises: SessionExercise[],
    logs: ExerciseLog[]
  ): { status: SessionStatus; keepCompletedAt: boolean } => {
    const activeItems = sessionExercises.filter(
      (s) => s.workoutSessionId === ses.id && s.status === 'active'
    );
    const allPositive =
      activeItems.length > 0 &&
      activeItems.every((item) =>
        logs.some((l) => l.sessionExerciseId === item.id && l.actualQuantity > 0)
      );
    if (allPositive) {
      return { status: 'completed', keepCompletedAt: true };
    }
    const anyPositive = activeItems.some((item) =>
      logs.some((l) => l.sessionExerciseId === item.id && l.actualQuantity > 0)
    );
    if (anyPositive) {
      return { status: 'partial', keepCompletedAt: false };
    }
    return {
      status: ses.rescheduleHistory.length > 0 ? 'rescheduled' : 'scheduled',
      keepCompletedAt: false,
    };
  };

  const upsertLogInternal = useCallback(
    (sessionExerciseId: string, quantity: number, toastText: string) => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return;

      const prev = dbRef.current;
      const se = prev.sessionExercises.find((s) => s.id === sessionExerciseId);
      if (!se || se.status === 'suspended') return;
      const targetSession = prev.workoutSessions.find((s) => s.id === se.workoutSessionId);
      if (!targetSession) return;

      const cleanQty = Math.max(0, Math.floor(quantity));
      const existingIndex = prev.exerciseLogs.findIndex(
        (l) => l.sessionExerciseId === sessionExerciseId
      );
      const previousLogSnapshot =
        existingIndex >= 0 ? prev.exerciseLogs[existingIndex] : undefined;
      const now = getTimestampNow();
      const logAction: 'create' | 'update' = previousLogSnapshot ? 'update' : 'create';
      const nextLog: ExerciseLog = previousLogSnapshot
        ? { ...previousLogSnapshot, actualQuantity: cleanQty, updatedAt: now }
        : {
            id: makeId('log'),
            sessionExerciseId,
            actualQuantity: cleanQty,
            createdAt: now,
            updatedAt: now,
          };

      const nextLogs = previousLogSnapshot
        ? prev.exerciseLogs.map((l) =>
            l.sessionExerciseId === sessionExerciseId ? nextLog : l
          )
        : [...prev.exerciseLogs, nextLog];

      const { status: nextStatus, keepCompletedAt } = computeSessionStatusForLogs(
        targetSession,
        prev.sessionExercises,
        nextLogs
      );

      const nextSessions = prev.workoutSessions.map((ses) => {
        if (ses.id !== targetSession.id) return ses;
        return {
          ...ses,
          status: nextStatus,
          completedAt: keepCompletedAt ? ses.completedAt ?? now : undefined,
        };
      });

      setDb({ ...prev, exerciseLogs: nextLogs, workoutSessions: nextSessions });

      if (!isTestModeRef.current) {
        void persistLogAndSession(uid, {
          logAction,
          log: nextLog,
          sessionId: targetSession.id,
          sessionStatus: nextStatus,
          markCompletedAt: keepCompletedAt && !targetSession.completedAt,
          clearCompletedAt: !keepCompletedAt && Boolean(targetSession.completedAt),
        }).catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }

      showToast(toastText, 'success', 'Desfazer', () => {
        const current = dbRef.current;
        const curSes = current.workoutSessions.find((s) => s.id === targetSession.id);
        if (!curSes) return;

        const restoredLogs = previousLogSnapshot
          ? current.exerciseLogs.map((l) =>
              l.sessionExerciseId === sessionExerciseId ? previousLogSnapshot : l
            )
          : current.exerciseLogs.filter((l) => l.sessionExerciseId !== sessionExerciseId);

        const undoRes = computeSessionStatusForLogs(
          curSes,
          current.sessionExercises,
          restoredLogs
        );
        const restoredSessions = current.workoutSessions.map((ses) =>
          ses.id === curSes.id
            ? {
                ...ses,
                status: undoRes.status,
                completedAt: undoRes.keepCompletedAt ? ses.completedAt : undefined,
              }
            : ses
        );

        setDb({ ...current, exerciseLogs: restoredLogs, workoutSessions: restoredSessions });
        if (!isTestModeRef.current) {
          void persistLogAndSession(uid, {
            logAction: previousLogSnapshot ? 'update' : 'delete',
            log: previousLogSnapshot ?? nextLog,
            sessionId: curSes.id,
            sessionStatus: undoRes.status,
            markCompletedAt: undoRes.keepCompletedAt && !curSes.completedAt,
            clearCompletedAt: !undoRes.keepCompletedAt && Boolean(curSes.completedAt),
          }).catch((err) => {
            setDb(current);
            syncFailedToast(err);
          });
        }
        showToast('Registro desfeito.', 'info');
      });
    },
    [showToast, syncFailedToast]
  );

  const quickRecordExercise = useCallback(
    (sessionExerciseId: string) => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return;
      const prev = dbRef.current;
      const se = prev.sessionExercises.find((s) => s.id === sessionExerciseId);
      if (!se || se.status === 'suspended') return;
      const ex = EXERCISE_MAP[se.exerciseId];
      const existing = prev.exerciseLogs.find((l) => l.sessionExerciseId === sessionExerciseId);
      const targetSession = prev.workoutSessions.find((s) => s.id === se.workoutSessionId);

      if (existing && existing.actualQuantity > 0 && targetSession) {
        const nextLogs = prev.exerciseLogs.filter(
          (l) => l.sessionExerciseId !== sessionExerciseId
        );
        const res = computeSessionStatusForLogs(
          targetSession,
          prev.sessionExercises,
          nextLogs
        );
        const nextSessions = prev.workoutSessions.map((ses) =>
          ses.id === targetSession.id
            ? { ...ses, status: res.status, completedAt: undefined }
            : ses
        );
        setDb({ ...prev, exerciseLogs: nextLogs, workoutSessions: nextSessions });

        if (!isTestModeRef.current) {
          void persistLogAndSession(uid, {
            logAction: 'delete',
            log: existing,
            sessionId: targetSession.id,
            sessionStatus: res.status,
            markCompletedAt: false,
            clearCompletedAt: Boolean(targetSession.completedAt),
          }).catch((err) => {
            setDb(prev);
            syncFailedToast(err);
          });
        }

        showToast(`Registro de ${ex?.name ?? 'exercício'} removido.`, 'info', 'Desfazer', () => {
          const current = dbRef.current;
          const curSes = current.workoutSessions.find((s) => s.id === targetSession.id);
          if (!curSes) return;
          const restoredLogs = [...current.exerciseLogs, existing];
          const restoreRes = computeSessionStatusForLogs(
            curSes,
            current.sessionExercises,
            restoredLogs
          );
          const restoredSessions = current.workoutSessions.map((ses) =>
            ses.id === curSes.id
              ? {
                  ...ses,
                  status: restoreRes.status,
                  completedAt: restoreRes.keepCompletedAt
                    ? ses.completedAt ?? getTimestampNow()
                    : undefined,
                }
              : ses
          );
          setDb({ ...current, exerciseLogs: restoredLogs, workoutSessions: restoredSessions });
          if (!isTestModeRef.current) {
            void persistLogAndSession(uid, {
              logAction: 'create',
              log: existing,
              sessionId: curSes.id,
              sessionStatus: restoreRes.status,
              markCompletedAt: restoreRes.keepCompletedAt && !curSes.completedAt,
              clearCompletedAt: false,
            }).catch((err) => {
              setDb(current);
              syncFailedToast(err);
            });
          }
        });
        return;
      }

      upsertLogInternal(
        sessionExerciseId,
        se.targetSnapshot,
        `${ex?.name ?? 'Exercício'} registrado com a meta prevista (${se.targetSnapshot}).`
      );
    },
    [showToast, syncFailedToast, upsertLogInternal]
  );

  const saveExerciseQuantity = useCallback(
    (sessionExerciseId: string, quantity: number) => {
      const se = dbRef.current.sessionExercises.find((s) => s.id === sessionExerciseId);
      if (!se || se.status === 'suspended') return;
      const ex = EXERCISE_MAP[se.exerciseId];
      const clean = Math.max(0, Math.floor(quantity));
      const msg =
        clean === 0
          ? `${ex?.name ?? 'Exercício'} registrado como não realizado (0).`
          : `${ex?.name ?? 'Exercício'} atualizado para ${clean}.`;
      upsertLogInternal(sessionExerciseId, clean, msg);
    },
    [upsertLogInternal]
  );

  const markSessionMissed = useCallback(
    (sessionId: string) => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return;
      const prev = dbRef.current;
      const prevStatus = prev.workoutSessions.find((s) => s.id === sessionId)?.status;
      if (!prevStatus) return;

      setDb({
        ...prev,
        workoutSessions: prev.workoutSessions.map((ses) =>
          ses.id === sessionId ? { ...ses, status: 'missed' as const } : ses
        ),
      });

      if (!isTestModeRef.current) {
        void persistSessionStatus(uid, sessionId, 'missed').catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }

      showToast('Treino registrado como não realizado.', 'info', 'Desfazer', () => {
        const current = dbRef.current;
        setDb({
          ...current,
          workoutSessions: current.workoutSessions.map((ses) =>
            ses.id === sessionId ? { ...ses, status: prevStatus } : ses
          ),
        });
        if (!isTestModeRef.current) {
          void persistSessionStatus(uid, sessionId, prevStatus).catch((err) => {
            setDb(current);
            syncFailedToast(err);
          });
        }
      });
    },
    [showToast, syncFailedToast]
  );

  const rescheduleSession = useCallback(
    (
      sessionId: string,
      targetDateISO: string
    ): { ok: boolean; error?: string; warning?: string } => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return { ok: false, error: 'Sessão de usuário expirada.' };

      const prev = dbRef.current;
      const session = prev.workoutSessions.find((s) => s.id === sessionId);
      if (!session) return { ok: false, error: 'Sessão não encontrada.' };
      if (session.scheduledDate === targetDateISO) {
        return { ok: false, error: 'Escolha uma data diferente da atual.' };
      }

      const conflict = prev.workoutSessions.find(
        (s) => s.id !== sessionId && s.scheduledDate === targetDateISO
      );
      if (conflict) {
        return {
          ok: false,
          error: 'Já existe outro treino agendado nessa data. Escolha um dia de descanso.',
        };
      }

      const prevDay = addDays(targetDateISO, -1);
      const nextDay = addDays(targetDateISO, 1);
      const hasAdjacent = prev.workoutSessions.some(
        (s) =>
          s.id !== sessionId &&
          s.status !== 'missed' &&
          (s.scheduledDate === prevDay || s.scheduledDate === nextDay)
      );

      let targetWeekId = session.programWeekId;
      const targetBounds = getWeekBounds(targetDateISO);
      const existingTargetWeek = prev.programWeeks.find(
        (w) => w.startDate === targetBounds.startDate
      );
      if (existingTargetWeek) {
        targetWeekId = existingTargetWeek.id;
      }

      const updatedSession: WorkoutSession = {
        ...session,
        programWeekId: targetWeekId,
        scheduledDate: targetDateISO,
        status: 'rescheduled',
        rescheduleHistory: [
          ...session.rescheduleHistory,
          {
            fromDate: session.scheduledDate,
            toDate: targetDateISO,
            rescheduledAt: getTimestampNow(),
          },
        ].slice(-30),
      };

      setDb({
        ...prev,
        workoutSessions: prev.workoutSessions.map((ses) =>
          ses.id === sessionId ? updatedSession : ses
        ),
      });

      if (!isTestModeRef.current) {
        void persistSessionReschedule(uid, updatedSession).catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }

      const warning = hasAdjacent
        ? 'Atenção: há outro treino em dia consecutivo. Observe sinais de cansaço e priorize recuperação.'
        : undefined;

      showToast(
        warning
          ? 'Treino reagendado com aviso de recuperação.'
          : 'Treino reagendado com sucesso.',
        warning ? 'warning' : 'success'
      );

      return { ok: true, warning };
    },
    [showToast, syncFailedToast]
  );

  const updateRoutineConfig = useCallback(
    (
      routineId: string,
      items: Array<{
        id?: string;
        exerciseId: string;
        initialTarget: number;
        weeklyIncrement: number;
        suggestedSets: string;
        suggestedRest: string;
        status: 'active' | 'suspended';
      }>
    ) => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return;
      if (items.length === 0) {
        showToast('Uma rotina não pode ficar sem exercícios.', 'error');
        return;
      }

      const prev = dbRef.current;
      const otherRoutineExercises = prev.routineExercises.filter(
        (re) => re.routineId !== routineId
      );
      const prevForRoutine = prev.routineExercises.filter(
        (re) => re.routineId === routineId
      );
      const existingReIds = new Set(prevForRoutine.map((r) => r.id));

      const updatedForRoutine: RoutineExercise[] = items.map((item, idx) => {
        const existingRe = item.id
          ? prev.routineExercises.find((r) => r.id === item.id)
          : undefined;
        return {
          id: item.id ?? makeId('re'),
          routineId,
          exerciseId: item.exerciseId,
          displayOrder: idx + 1,
          initialTarget: existingRe
            ? existingRe.initialTarget
            : Math.max(1, Math.floor(item.initialTarget)),
          weeklyIncrement: Math.max(0, Math.floor(item.weeklyIncrement)),
          suggestedSets: item.suggestedSets,
          suggestedRest: item.suggestedRest,
          status: item.status,
          ...(item.status === 'suspended' && existingRe?.suspendedReason
            ? { suspendedReason: existingRe.suspendedReason }
            : {}),
        };
      });

      const keptReIds = new Set(updatedForRoutine.map((r) => r.id));
      const deletedRoutineExerciseIds = prevForRoutine
        .filter((r) => !keptReIds.has(r.id))
        .map((r) => r.id);

      const futureTargetByReId = new Map(
        updatedForRoutine.map((re, idx) => [
          re.id,
          Math.max(1, Math.floor(items[idx].initialTarget)),
        ])
      );

      const allNextRe = [...otherRoutineExercises, ...updatedForRoutine];

      const loggedSessionExerciseIds = new Set(
        prev.exerciseLogs.map((l) => l.sessionExerciseId)
      );

      const futureSessionIds = new Set(
        prev.workoutSessions
          .filter((ses) => {
            if (ses.routineId !== routineId) return false;
            if (ses.status === 'completed' || ses.status === 'missed') return false;
            if (ses.scheduledDate < todayISO) return false;
            const hasLogs = prev.sessionExercises.some(
              (se) =>
                se.workoutSessionId === ses.id && loggedSessionExerciseIds.has(se.id)
            );
            return !hasLogs;
          })
          .map((ses) => ses.id)
      );

      const deletedSessionExerciseIds = prev.sessionExercises
        .filter((se) => futureSessionIds.has(se.workoutSessionId))
        .map((se) => se.id);
      const preservedSessionEx = prev.sessionExercises.filter(
        (se) => !futureSessionIds.has(se.workoutSessionId)
      );

      const rebuiltFutureSessionEx: SessionExercise[] = Array.from(futureSessionIds).flatMap(
        (sesId) =>
          updatedForRoutine.map((re) => ({
            id: makeId('se'),
            workoutSessionId: sesId,
            routineExerciseId: re.id,
            exerciseId: re.exerciseId,
            targetSnapshot: futureTargetByReId.get(re.id) ?? re.initialTarget,
            unitSnapshot: UNIT_MAP[re.exerciseId] ?? 'reps',
            suggestedSetsSnapshot: re.suggestedSets,
            status: re.status,
          }))
      );

      const openWeekIds = new Set(
        prev.programWeeks
          .filter((w) => w.reviewStatus !== 'reviewed' && w.endDate >= todayISO)
          .map((w) => w.id)
      );

      const keptTargets = prev.weeklyTargets.filter(
        (wt) =>
          !openWeekIds.has(wt.programWeekId) ||
          otherRoutineExercises.some((o) => o.id === wt.routineExerciseId)
      );

      const existingTargetIds = new Set(prev.weeklyTargets.map((t) => t.id));
      const rebuiltTargets: WeeklyTarget[] = [];
      for (const wkId of openWeekIds) {
        for (const re of updatedForRoutine) {
          const prevWt = prev.weeklyTargets.find(
            (t) => t.programWeekId === wkId && t.routineExerciseId === re.id
          );
          rebuiltTargets.push({
            id: prevWt?.id ?? makeId('wt'),
            programWeekId: wkId,
            routineExerciseId: re.id,
            target: futureTargetByReId.get(re.id) ?? re.initialTarget,
            increment: re.weeklyIncrement,
            unit: UNIT_MAP[re.exerciseId] ?? 'reps',
            status: re.status,
          });
        }
      }

      setDb({
        ...prev,
        routineExercises: allNextRe,
        weeklyTargets: [...keptTargets, ...rebuiltTargets],
        sessionExercises: [...preservedSessionEx, ...rebuiltFutureSessionEx],
      });
      showToast('Rotina atualizada para sessões futuras.', 'success');

      if (!isTestModeRef.current) {
        void persistRoutineConfigChanges(uid, {
          upsertRoutineExercises: updatedForRoutine,
          existingRoutineExerciseIds: existingReIds,
          deletedRoutineExerciseIds,
          upsertTargets: rebuiltTargets,
          existingTargetIds,
          deletedSessionExerciseIds,
          createdSessionExercises: rebuiltFutureSessionEx,
        }).catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }
    },
    [showToast, syncFailedToast, todayISO]
  );

  const updateProgramDays = useCallback(
    (days: DayOfWeek[]) => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return;
      if (days.length === 0) {
        showToast('Selecione pelo menos um dia disponível.', 'error');
        return;
      }

      const prev = dbRef.current;
      if (!prev.program) return;
      const nextProgram = { ...prev.program, availableDays: days };

      const activeRoutines = prev.routines
        .filter((r) => !r.isArchived)
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder);
      if (activeRoutines.length === 0) return;

      const hasWeekdaySchedule = activeRoutines.some((r) => Boolean(r.dayOfWeek));
      const routineByDay = new Map<DayOfWeek, Routine>();
      if (hasWeekdaySchedule) {
        for (const r of activeRoutines) {
          if (r.dayOfWeek) routineByDay.set(r.dayOfWeek, r);
        }
      }

      const logsBySessionExId = new Set(prev.exerciseLogs.map((l) => l.sessionExerciseId));
      const sessionsWithLogs = new Set(
        prev.sessionExercises
          .filter((se) => logsBySessionExId.has(se.id))
          .map((se) => se.workoutSessionId)
      );

      const editableWeekIds = new Set(
        prev.programWeeks.filter((w) => w.endDate >= todayISO).map((w) => w.id)
      );

      const protectedSessions: WorkoutSession[] = [];
      const removedSessionIds = new Set<string>();

      for (const ses of prev.workoutSessions) {
        const isMutable =
          editableWeekIds.has(ses.programWeekId) &&
          ses.scheduledDate >= todayISO &&
          ses.status === 'scheduled' &&
          !sessionsWithLogs.has(ses.id);
        if (isMutable) {
          removedSessionIds.add(ses.id);
        } else {
          protectedSessions.push(ses);
        }
      }

      const removedSessionExerciseIds = prev.sessionExercises
        .filter((se) => removedSessionIds.has(se.workoutSessionId))
        .map((se) => se.id);
      const keptSessionExercises = prev.sessionExercises.filter(
        (se) => !removedSessionIds.has(se.workoutSessionId)
      );

      const priorProtected = protectedSessions
        .filter((s) => s.scheduledDate < todayISO && s.status !== 'missed')
        .sort((a, b) => b.scheduledDate.localeCompare(a.scheduledDate));
      const lastPriorIdx = priorProtected[0]
        ? activeRoutines.findIndex((r) => r.id === priorProtected[0].routineId)
        : -1;
      let currentIdx =
        lastPriorIdx >= 0 ? (lastPriorIdx + 1) % activeRoutines.length : 0;

      const protectedByDate = new Map<string, WorkoutSession>();
      for (const ses of protectedSessions) {
        protectedByDate.set(ses.scheduledDate, ses);
      }

      const sortedEditableWeeks = prev.programWeeks
        .filter((w) => editableWeekIds.has(w.id))
        .sort((a, b) => a.startDate.localeCompare(b.startDate));

      const rebuiltSessions: WorkoutSession[] = [];
      const rebuiltSessionExercises: SessionExercise[] = [];

      const appendSessionForDate = (
        weekId: string,
        dateISO: string,
        routineId: string
      ) => {
        const sessionId = makeId('ses');
        rebuiltSessions.push({
          id: sessionId,
          programWeekId: weekId,
          routineId,
          scheduledDate: dateISO,
          originalScheduledDate: dateISO,
          status: 'scheduled',
          rescheduleHistory: [],
        });

        const items = prev.routineExercises
          .filter((re) => re.routineId === routineId)
          .sort((a, b) => a.displayOrder - b.displayOrder);

        for (const re of items) {
          const wt = prev.weeklyTargets.find(
            (t) => t.programWeekId === weekId && t.routineExerciseId === re.id
          );
          rebuiltSessionExercises.push({
            id: makeId('se'),
            workoutSessionId: sessionId,
            routineExerciseId: re.id,
            exerciseId: re.exerciseId,
            targetSnapshot: wt ? wt.target : re.initialTarget,
            unitSnapshot: wt ? wt.unit : UNIT_MAP[re.exerciseId] ?? 'reps',
            suggestedSetsSnapshot: re.suggestedSets,
            status: re.status,
          });
        }
      };

      for (const week of sortedEditableWeeks) {
        const weekDates = getWeekDates(week.startDate);
        for (const dateISO of weekDates) {
          if (dateISO < todayISO) continue;
          const existing = protectedByDate.get(dateISO);
          if (existing) {
            const existingIdx = activeRoutines.findIndex(
              (r) => r.id === existing.routineId
            );
            if (existingIdx >= 0 && existing.status !== 'missed') {
              currentIdx = (existingIdx + 1) % activeRoutines.length;
            }
            continue;
          }
          const day = getDayOfWeek(dateISO);
          if (!days.includes(day)) continue;
          let routine: Routine | undefined;
          if (hasWeekdaySchedule) {
            routine = routineByDay.get(day);
          } else {
            routine = activeRoutines[currentIdx];
            currentIdx = (currentIdx + 1) % activeRoutines.length;
          }
          if (!routine) continue;
          appendSessionForDate(week.id, dateISO, routine.id);
        }
      }

      const currentBounds = getWeekBounds(todayISO);
      const hasCurrentWeek = prev.programWeeks.some(
        (w) => w.startDate === currentBounds.startDate
      );
      let nextProgramWeeks = prev.programWeeks;
      let nextWeeklyTargets = prev.weeklyTargets;
      let newWeek: typeof prev.programWeeks[number] | undefined;
      let newWeeklyTargets: WeeklyTarget[] | undefined;

      if (!hasCurrentWeek && activeRoutines.length > 0) {
        const sortedAllWeeks = [...prev.programWeeks].sort(
          (a, b) => a.weekNumber - b.weekNumber
        );
        const lastWeek = sortedAllWeeks[sortedAllWeeks.length - 1];
        const prevTargets = lastWeek
          ? prev.weeklyTargets.filter((wt) => wt.programWeekId === lastWeek.id)
          : undefined;
        const bundle = generateWeekBundle({
          program: nextProgram,
          routines: prev.routines,
          routineExercises: prev.routineExercises,
          weekNumber: (lastWeek?.weekNumber ?? 0) + 1,
          weekStartDate: currentBounds.startDate,
          startingRoutineCode: activeRoutines[currentIdx]?.code ?? 'A',
          previousWeeklyTargets: prevTargets,
          minDateInclusive: todayISO,
        });
        bundle.weeklyTargets = bundle.weeklyTargets.map((wt) => {
          const re = prev.routineExercises.find((r) => r.id === wt.routineExerciseId);
          return { ...wt, unit: re ? UNIT_MAP[re.exerciseId] ?? 'reps' : wt.unit };
        });
        bundle.sessionExercises = bundle.sessionExercises.map((se) => ({
          ...se,
          unitSnapshot: UNIT_MAP[se.exerciseId] ?? se.unitSnapshot,
        }));
        newWeek = bundle.week;
        newWeeklyTargets = bundle.weeklyTargets;
        nextProgramWeeks = [...prev.programWeeks, bundle.week];
        nextWeeklyTargets = [...prev.weeklyTargets, ...bundle.weeklyTargets];
        rebuiltSessions.push(...bundle.sessions);
        rebuiltSessionExercises.push(...bundle.sessionExercises);
      }

      setDb({
        ...prev,
        program: nextProgram,
        programWeeks: nextProgramWeeks,
        weeklyTargets: nextWeeklyTargets,
        workoutSessions: [...protectedSessions, ...rebuiltSessions].sort((a, b) =>
          a.scheduledDate.localeCompare(b.scheduledDate)
        ),
        sessionExercises: [...keptSessionExercises, ...rebuiltSessionExercises],
      });
      showToast('Dias de treino atualizados a partir de hoje.', 'success');

      if (!isTestModeRef.current) {
        void persistProgramDaysUpdate(uid, {
          programId: nextProgram.id,
          availableDays: days,
          removedSessionIds: Array.from(removedSessionIds),
          removedSessionExerciseIds,
          newWeek,
          newWeeklyTargets,
          createdSessions: rebuiltSessions,
          createdSessionExercises: rebuiltSessionExercises,
        }).catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }
    },
    [showToast, syncFailedToast, todayISO]
  );

  const applyIndividualTemplate = useCallback(
    (
      availableDays: DayOfWeek[],
      draftRoutines: IndividualDraftRoutine[],
      templateTitle: string
    ) => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return;
      const prev = dbRef.current;
      if (!prev.program) return;
      if (availableDays.length === 0 || draftRoutines.length === 0) {
        showToast('Selecione um modelo válido com pelo menos um dia ativo.', 'error');
        return;
      }

      const programId = prev.program.id;
      const nextProgram = { ...prev.program, availableDays };

      const archivedRoutineIds = prev.routines
        .filter((r) => !r.isArchived)
        .map((r) => r.id);

      const archivedRoutines = prev.routines.map((r) =>
        r.isArchived ? r : { ...r, isArchived: true }
      );

      const createdRoutines: Routine[] = [];
      const createdRoutineExercises: RoutineExercise[] = [];

      draftRoutines.forEach((draft, idx) => {
        const rId = makeId(`rtn${draft.code}`);
        createdRoutines.push({
          id: rId,
          programId,
          name: draft.name,
          code: draft.code,
          sequenceOrder: idx + 1,
          ...(draft.dayOfWeek ? { dayOfWeek: draft.dayOfWeek } : {}),
          ...(draft.category ? { category: draft.category } : {}),
        });
        draft.items.forEach((item, exIdx) => {
          createdRoutineExercises.push({
            id: makeId('re'),
            routineId: rId,
            exerciseId: item.exerciseId,
            displayOrder: exIdx + 1,
            initialTarget: item.initialTarget,
            weeklyIncrement: item.weeklyIncrement,
            suggestedSets: item.suggestedSets,
            suggestedRest: item.suggestedRest,
            status: 'active',
          });
        });
      });

      const allNextRoutines = [...archivedRoutines, ...createdRoutines];
      const allNextRoutineExercises = [
        ...prev.routineExercises,
        ...createdRoutineExercises,
      ];

      const logsBySessionExId = new Set(prev.exerciseLogs.map((l) => l.sessionExerciseId));
      const sessionsWithLogs = new Set(
        prev.sessionExercises
          .filter((se) => logsBySessionExId.has(se.id))
          .map((se) => se.workoutSessionId)
      );

      const editableWeekIds = new Set(
        prev.programWeeks.filter((w) => w.endDate >= todayISO).map((w) => w.id)
      );

      const protectedSessions: WorkoutSession[] = [];
      const removedSessionIds = new Set<string>();

      for (const ses of prev.workoutSessions) {
        const isMutable =
          editableWeekIds.has(ses.programWeekId) &&
          ses.scheduledDate >= todayISO &&
          ses.status === 'scheduled' &&
          !sessionsWithLogs.has(ses.id);
        if (isMutable) {
          removedSessionIds.add(ses.id);
        } else {
          protectedSessions.push(ses);
        }
      }

      const removedSessionExerciseIds = prev.sessionExercises
        .filter((se) => removedSessionIds.has(se.workoutSessionId))
        .map((se) => se.id);
      const keptSessionExercises = prev.sessionExercises.filter(
        (se) => !removedSessionIds.has(se.workoutSessionId)
      );

      const protectedByDate = new Map<string, WorkoutSession>();
      for (const ses of protectedSessions) {
        protectedByDate.set(ses.scheduledDate, ses);
      }

      const sortedEditableWeeks = prev.programWeeks
        .filter((w) => editableWeekIds.has(w.id))
        .sort((a, b) => a.startDate.localeCompare(b.startDate));

      const createdWeeklyTargets: WeeklyTarget[] = [];
      const createdSessions: WorkoutSession[] = [];
      const createdSessionExercises: SessionExercise[] = [];

      const hasWeekdaySchedule = createdRoutines.some((r) => Boolean(r.dayOfWeek));
      const routineByDay = new Map<DayOfWeek, Routine>();
      if (hasWeekdaySchedule) {
        for (const r of createdRoutines) {
          if (r.dayOfWeek) routineByDay.set(r.dayOfWeek, r);
        }
      }

      let currentIdx = 0;

      for (const week of sortedEditableWeeks) {
        for (const re of createdRoutineExercises) {
          createdWeeklyTargets.push({
            id: makeId('wt'),
            programWeekId: week.id,
            routineExerciseId: re.id,
            target: re.initialTarget,
            increment: re.weeklyIncrement,
            unit: UNIT_MAP[re.exerciseId] ?? 'reps',
            status: re.status,
          });
        }

        const weekDates = getWeekDates(week.startDate);
        for (const dateISO of weekDates) {
          if (dateISO < todayISO) continue;
          if (protectedByDate.has(dateISO)) continue;
          const day = getDayOfWeek(dateISO);
          if (!availableDays.includes(day)) continue;
          let routine: Routine | undefined;
          if (hasWeekdaySchedule) {
            routine = routineByDay.get(day);
          } else {
            routine = createdRoutines[currentIdx];
            currentIdx = (currentIdx + 1) % createdRoutines.length;
          }
          if (!routine) continue;

          const sessionId = makeId('ses');
          createdSessions.push({
            id: sessionId,
            programWeekId: week.id,
            routineId: routine.id,
            scheduledDate: dateISO,
            originalScheduledDate: dateISO,
            status: 'scheduled',
            rescheduleHistory: [],
          });

          const items = createdRoutineExercises
            .filter((re) => re.routineId === routine.id)
            .sort((a, b) => a.displayOrder - b.displayOrder);

          for (const re of items) {
            createdSessionExercises.push({
              id: makeId('se'),
              workoutSessionId: sessionId,
              routineExerciseId: re.id,
              exerciseId: re.exerciseId,
              targetSnapshot: re.initialTarget,
              unitSnapshot: UNIT_MAP[re.exerciseId] ?? 'reps',
              suggestedSetsSnapshot: re.suggestedSets,
              status: re.status,
            });
          }
        }
      }

      const currentBounds = getWeekBounds(todayISO);
      const hasCurrentWeek = prev.programWeeks.some(
        (w) => w.startDate === currentBounds.startDate
      );
      let nextProgramWeeks = prev.programWeeks;
      let newWeek: typeof prev.programWeeks[number] | undefined;

      if (!hasCurrentWeek) {
        const sortedAllWeeks = [...prev.programWeeks].sort(
          (a, b) => a.weekNumber - b.weekNumber
        );
        const lastWeek = sortedAllWeeks[sortedAllWeeks.length - 1];
        const bundle = generateWeekBundle({
          program: nextProgram,
          routines: allNextRoutines,
          routineExercises: allNextRoutineExercises,
          weekNumber: (lastWeek?.weekNumber ?? 0) + 1,
          weekStartDate: currentBounds.startDate,
          startingRoutineCode: createdRoutines[0]?.code ?? 'A',
          minDateInclusive: todayISO,
        });
        bundle.weeklyTargets = bundle.weeklyTargets.map((wt) => {
          const re = createdRoutineExercises.find((r) => r.id === wt.routineExerciseId);
          return { ...wt, unit: re ? UNIT_MAP[re.exerciseId] ?? 'reps' : wt.unit };
        });
        bundle.sessionExercises = bundle.sessionExercises.map((se) => ({
          ...se,
          unitSnapshot: UNIT_MAP[se.exerciseId] ?? se.unitSnapshot,
        }));
        newWeek = bundle.week;
        nextProgramWeeks = [...prev.programWeeks, bundle.week];
        createdWeeklyTargets.push(...bundle.weeklyTargets);
        createdSessions.push(...bundle.sessions);
        createdSessionExercises.push(...bundle.sessionExercises);
      }

      setDb({
        ...prev,
        program: nextProgram,
        routines: allNextRoutines,
        routineExercises: allNextRoutineExercises,
        programWeeks: nextProgramWeeks,
        weeklyTargets: [...prev.weeklyTargets, ...createdWeeklyTargets],
        workoutSessions: [...protectedSessions, ...createdSessions].sort((a, b) =>
          a.scheduledDate.localeCompare(b.scheduledDate)
        ),
        sessionExercises: [...keptSessionExercises, ...createdSessionExercises],
      });

      showToast(`Programa alterado para ${templateTitle}. Histórico preservado.`, 'success');

      if (!isTestModeRef.current) {
        void persistProgramTemplateSwitch(uid, {
          programId,
          availableDays,
          archivedRoutineIds,
          createdRoutines,
          createdRoutineExercises,
          removedSessionIds: Array.from(removedSessionIds),
          removedSessionExerciseIds,
          newWeek,
          createdWeeklyTargets,
          createdSessions,
          createdSessionExercises,
        }).catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }
    },
    [showToast, syncFailedToast, todayISO]
  );

  const confirmWeeklyReview = useCallback(
    (
      weekId: string,
      decisions: ReviewDecisionInput[]
    ): { ok: boolean; message: string } => {
      const uid = isTestModeRef.current ? TEST_USER_ID : auth.currentUser?.uid;
      if (!uid) return { ok: false, message: 'Sessão de usuário expirada.' };

      const prev = dbRef.current;
      const week = prev.programWeeks.find((w) => w.id === weekId);
      if (!week) {
        return { ok: false, message: 'Semana não encontrada.' };
      }

      const alreadyReviewed =
        week.reviewStatus === 'reviewed' ||
        prev.weeklyReviews.some((r) => r.programWeekId === weekId);
      if (alreadyReviewed) {
        return {
          ok: true,
          message: 'Esta revisão semanal já foi confirmada anteriormente.',
        };
      }

      const reviewId = makeId('rev');
      const now = getTimestampNow();
      const weekTargets = prev.weeklyTargets.filter((wt) => wt.programWeekId === weekId);
      const weekSessions = prev.workoutSessions.filter((s) => s.programWeekId === weekId);

      const reviewItems: WeeklyReviewItem[] = [];
      const updatedTargetsByReId = new Map<
        string,
        { target: number; status: 'active' | 'suspended' }
      >();

      for (const dec of decisions) {
        const re = prev.routineExercises.find((r) => r.id === dec.routineExerciseId);
        if (!re) continue;
        const wt = weekTargets.find((t) => t.routineExerciseId === re.id);
        const currentTarget = wt ? wt.target : re.initialTarget;

        const sesIdsForRoutine = new Set(
          weekSessions.filter((s) => s.routineId === re.routineId).map((s) => s.id)
        );
        const sesExForRe = prev.sessionExercises.filter(
          (se) =>
            sesIdsForRoutine.has(se.workoutSessionId) &&
            se.routineExerciseId === re.id &&
            se.status === 'active'
        );
        let recordedPos = 0;
        let metCount = 0;
        for (const se of sesExForRe) {
          const log = prev.exerciseLogs.find((l) => l.sessionExerciseId === se.id);
          if (log && log.actualQuantity > 0) recordedPos += 1;
          if (log && log.actualQuantity >= se.targetSnapshot) metCount += 1;
        }

        const evalRes = evaluateExerciseProgression({
          routineExerciseId: re.id,
          currentTarget,
          increment: wt?.increment ?? re.weeklyIncrement,
          isSuspended: re.status === 'suspended',
          plannedSessionsCount: sesExForRe.length,
          recordedPositiveCount: recordedPos,
          targetsMetCount: metCount,
          effort: dec.effort,
          hasInsufficientRecovery: false,
        });

        const isPainOrSuspended =
          dec.effort === 'pain' || re.status === 'suspended' || dec.action === 'suspend';
        const finalTarget = isPainOrSuspended
          ? currentTarget
          : Math.max(1, Math.floor(dec.confirmedTarget));

        const nextStatus: 'active' | 'suspended' = isPainOrSuspended
          ? 'suspended'
          : 'active';

        updatedTargetsByReId.set(re.id, { target: finalTarget, status: nextStatus });

        reviewItems.push({
          id: makeId('rvi'),
          weeklyReviewId: reviewId,
          routineExerciseId: re.id,
          previousTarget: currentTarget,
          suggestedTarget: evalRes.suggestedTarget,
          confirmedTarget: finalTarget,
          effort: dec.effort,
          action: isPainOrSuspended ? 'suspend' : dec.action,
          recommendationReason: evalRes.recommendationReason,
        });
      }

      const review: WeeklyReview = {
        id: reviewId,
        programWeekId: weekId,
        status: 'confirmed',
        confirmedAt: now,
      };

      const updatedRoutineExercisesList: Array<{
        id: string;
        status: 'active' | 'suspended';
        suspendedReason?: string;
      }> = [];

      const nextRe = prev.routineExercises.map((re) => {
        const upd = updatedTargetsByReId.get(re.id);
        if (!upd) return re;
        const reason =
          upd.status === 'suspended'
            ? re.suspendedReason ??
              'Suspenso na revisão semanal por relato de dor ou desconforto.'
            : undefined;
        updatedRoutineExercisesList.push({
          id: re.id,
          status: upd.status,
          suspendedReason: reason,
        });
        return { ...re, status: upd.status, suspendedReason: reason };
      });

      const nextWeeks = prev.programWeeks.map((w) =>
        w.id === weekId ? { ...w, reviewStatus: 'reviewed' as const } : w
      );

      const subsequentWeekIds = new Set(
        nextWeeks.filter((w) => w.weekNumber > week.weekNumber).map((w) => w.id)
      );

      const updatedWeeklyTargetsList: Array<{
        id: string;
        target: number;
        status: 'active' | 'suspended';
      }> = [];

      const nextWeeklyTargets = prev.weeklyTargets.map((wt) => {
        if (!subsequentWeekIds.has(wt.programWeekId)) return wt;
        const upd = updatedTargetsByReId.get(wt.routineExerciseId);
        if (!upd) return wt;
        updatedWeeklyTargetsList.push({
          id: wt.id,
          target: upd.target,
          status: upd.status,
        });
        return { ...wt, target: upd.target, status: upd.status };
      });

      const loggedSeIds = new Set(prev.exerciseLogs.map((l) => l.sessionExerciseId));
      const unstartedFutureSessionIds = new Set(
        prev.workoutSessions
          .filter(
            (s) =>
              subsequentWeekIds.has(s.programWeekId) &&
              s.status !== 'completed' &&
              s.status !== 'missed' &&
              !prev.sessionExercises.some(
                (se) => se.workoutSessionId === s.id && loggedSeIds.has(se.id)
              )
          )
          .map((s) => s.id)
      );

      const updatedSessionExercisesList: Array<{
        id: string;
        targetSnapshot: number;
        status: 'active' | 'suspended';
      }> = [];

      const nextSessionExercises = prev.sessionExercises.map((se) => {
        if (!unstartedFutureSessionIds.has(se.workoutSessionId)) return se;
        const upd = updatedTargetsByReId.get(se.routineExerciseId);
        if (!upd) return se;
        updatedSessionExercisesList.push({
          id: se.id,
          targetSnapshot: upd.target,
          status: upd.status,
        });
        return { ...se, targetSnapshot: upd.target, status: upd.status };
      });

      setDb({
        ...prev,
        routineExercises: nextRe,
        programWeeks: nextWeeks,
        weeklyTargets: nextWeeklyTargets,
        sessionExercises: nextSessionExercises,
        weeklyReviews: [...prev.weeklyReviews, review],
        weeklyReviewItems: [...prev.weeklyReviewItems, ...reviewItems],
      });

      if (!isTestModeRef.current) {
        void persistWeeklyReviewConfirmation(uid, {
          weekId,
          review,
          reviewItems,
          updatedRoutineExercises: updatedRoutineExercisesList,
          updatedWeeklyTargets: updatedWeeklyTargetsList,
          updatedSessionExercises: updatedSessionExercisesList,
        }).catch((err) => {
          setDb(prev);
          syncFailedToast(err);
        });
      }

      showToast('Revisão semanal confirmada e metas atualizadas.', 'success');
      return { ok: true, message: 'Revisão semanal confirmada.' };
    },
    [showToast, syncFailedToast]
  );

  const resetAppData = useCallback(() => {
    setStorageCorruptedError(null);
    if (isTestModeRef.current) {
      setDb(buildTestDatabase(todayISO));
    } else if (auth.currentUser) {
      void loadAuthenticatedUser(auth.currentUser);
    } else {
      window.location.reload();
    }
  }, [loadAuthenticatedUser, todayISO]);

  const clearStorageCorruptionNotice = useCallback(() => {
    setStorageCorruptedError(null);
  }, []);

  const value: AppContextValue = {
    db,
    todayISO,
    authReady,
    dataLoading,
    authError,
    clearAuthError,
    pendingEmailLinkPrompt,
    isAuthenticated,
    isTestMode,
    needsOnboarding,
    activeTab,
    setActiveTab,
    storageCorruptedError,
    toast,
    showToast,
    dismissToast,
    signInWithGoogle,
    sendEmailSignInLink,
    completeEmailLinkSignIn,
    cancelPendingEmailLink,
    enterTestMode,
    signOut,
    completeOnboarding,
    quickRecordExercise,
    saveExerciseQuantity,
    markSessionMissed,
    rescheduleSession,
    updateRoutineConfig,
    updateProgramDays,
    applyIndividualTemplate,
    confirmWeeklyReview,
    resetAppData,
    clearStorageCorruptionNotice,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

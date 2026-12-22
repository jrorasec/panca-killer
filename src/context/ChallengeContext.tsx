import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  Challenge,
  ChallengeExerciseConfig,
  ChallengeInvite,
  ChallengeInviteMethod,
  ChallengePeriodType,
  ChallengeProgress,
  ChallengeSession,
  ChallengeSessionCategory,
  SharedWorkout,
} from '../types/domain';
import { auth } from '../services/firebase';
import {
  acceptChallengeFromInvite,
  createChallengeBundle,
  declineChallengeRecord,
  deleteChallengeSessionAndProgress,
  finishChallengeRecord,
  loadChallengeInviteByCode,
  loadChallengeProgressList,
  loadChallengeSessions,
  loadUserChallenges,
  lookupUserByEmail,
  saveChallengeSessionAndProgress,
  upsertEmailDirectoryEntry,
} from '../services/challengeRepository';
import {
  buildChallengePeriodDates,
  buildChallengeSessionResults,
  computeChallengeProgress,
  createEmptyChallengeProgress,
  generateInviteCode,
} from '../services/challengeScoring';
import {
  buildTestChallengesSeed,
  TEST_USER_ID,
} from '../services/testMode';
import { makeId } from '../services/progressionEngine';
import { useApp } from './AppContext';

const PENDING_INVITE_KEY = 'panca_killer_pending_invite';

export interface CreateChallengeInput {
  inviteMethod: ChallengeInviteMethod;
  opponentEmail?: string;
  periodType: ChallengePeriodType;
  sharedWorkout: SharedWorkout;
}

export interface CreateChallengeResult {
  ok: boolean;
  error?: string;
  notFoundEmail?: boolean;
  challenge?: Challenge;
  invite?: ChallengeInvite;
}

interface ChallengeContextValue {
  challenges: Challenge[];
  progressByChallengeId: Record<string, ChallengeProgress[]>;
  sessionsByChallengeId: Record<string, ChallengeSession[]>;
  loadingChallenges: boolean;
  loadingDetailsId: string | null;
  challengesError: string | null;
  pendingInvitePreview: ChallengeInvite | null;
  pendingIncomingInvitesCount: number;
  activeChallenge: Challenge | null;
  hasActiveChallenge: boolean;
  selectedChallengeId: string | null;
  setSelectedChallengeId: (id: string | null) => void;
  refreshChallenges: () => Promise<void>;
  loadChallengeDetails: (challengeId: string) => Promise<void>;
  createChallenge: (input: CreateChallengeInput) => Promise<CreateChallengeResult>;
  acceptChallengeByInvite: (invite: ChallengeInvite, method: ChallengeInviteMethod) => Promise<boolean>;
  acceptIncomingEmailChallenge: (challenge: Challenge) => Promise<boolean>;
  declineChallenge: (challenge: Challenge) => Promise<boolean>;
  finishActiveChallenge: (challenge: Challenge) => Promise<boolean>;
  dismissInvitePreview: () => void;
  logSharedWorkoutSession: (input: {
    challenge: Challenge;
    date: string;
    quantitiesByExerciseId: Record<string, number>;
    editingSessionId?: string;
    selectedRoutineName?: string;
    dayPlanExercises?: ChallengeExerciseConfig[];
    sessionFocus?: string;
    sessionCategory?: ChallengeSessionCategory;
  }) => Promise<{ ok: boolean; error?: string }>;
  deleteSharedWorkoutSession: (challenge: Challenge, sessionId: string) => Promise<boolean>;
}

const ChallengeContext = createContext<ChallengeContextValue | null>(null);

function extractInviteCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('convite');
  if (!code) return null;
  const clean = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  return clean.length >= 8 && clean.length <= 32 ? clean : null;
}

function stripInviteParamFromUrl() {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('convite')) return;
    url.searchParams.delete('convite');
    const nextSearch = url.searchParams.toString();
    const nextUrl = `${url.pathname}${nextSearch ? `?${nextSearch}` : ''}${url.hash}`;
    window.history.replaceState({}, document.title, nextUrl);
  } catch {
    // ignore history errors
  }
}

export function buildInviteShareUrl(inviteCode: string): string {
  if (typeof window === 'undefined') return `?convite=${inviteCode}`;
  return `${window.location.origin}${window.location.pathname}?convite=${encodeURIComponent(inviteCode)}`;
}

function mapChallengeError(err: unknown, fallback: string): string {
  const text = err instanceof Error ? err.message : String(err);
  if (text.includes('permission-denied') || text.includes('Missing or insufficient permissions')) {
    return 'Permissão negada no banco de dados. Confirme se as regras atualizadas de firestore.rules foram publicadas no projeto panca-killer-11af7.';
  }
  if (text.includes('Quota exceeded')) {
    return 'Limite diário do banco de dados atingido. Tente novamente amanhã.';
  }
  if (text.includes('offline') || text.includes('network')) {
    return 'Sem conexão com a internet no momento. Verifique sua rede e tente novamente.';
  }
  return fallback;
}

export const ChallengeProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { db, isAuthenticated, isTestMode, todayISO, setActiveTab, showToast } = useApp();
  const userId = isTestMode ? TEST_USER_ID : (auth.currentUser?.uid ?? null);
  const userName = db.user?.name ?? auth.currentUser?.displayName ?? 'Atleta';
  const userEmail = db.user?.email ?? auth.currentUser?.email ?? '';

  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [progressByChallengeId, setProgressByChallengeId] = useState<
    Record<string, ChallengeProgress[]>
  >({});
  const [sessionsByChallengeId, setSessionsByChallengeId] = useState<
    Record<string, ChallengeSession[]>
  >({});
  const [loadingChallenges, setLoadingChallenges] = useState(false);
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null);
  const [challengesError, setChallengesError] = useState<string | null>(null);
  const [pendingInvitePreview, setPendingInvitePreview] =
    useState<ChallengeInvite | null>(null);
  const [selectedChallengeId, setSelectedChallengeId] = useState<string | null>(
    null
  );

  const syncedDirectoryRef = useRef<string | null>(null);
  const checkedInviteRef = useRef(false);

  // Capture ?convite=CODE even before login so it opens right after authentication
  useEffect(() => {
    const urlCode = extractInviteCodeFromUrl();
    if (urlCode) {
      try {
        window.sessionStorage.setItem(PENDING_INVITE_KEY, urlCode);
      } catch {
        // ignore storage errors
      }
      stripInviteParamFromUrl();
    }
  }, []);

  const refreshChallenges = useCallback(async () => {
    if (!userId) return;
    if (isTestMode) {
      setChallengesError(null);
      return;
    }
    setLoadingChallenges(true);
    setChallengesError(null);
    try {
      const list = await loadUserChallenges(userId);

      // Automatically transition expired active challenges to 'finished'
      const normalized: Challenge[] = [];
      for (const ch of list) {
        if (ch.status === 'active' && ch.endDate < todayISO) {
          try {
            await finishChallengeRecord({
              challengeId: ch.id,
              inviteCode: ch.inviteCode,
            });
            normalized.push({ ...ch, status: 'finished' });
          } catch {
            normalized.push(ch);
          }
        } else {
          normalized.push(ch);
        }
      }

      setChallenges(normalized);

      // Load scoreboard progress for active/finished/pending challenges
      const progressEntries = await Promise.all(
        normalized
          .filter((ch) => ch.status !== 'declined')
          .slice(0, 20)
          .map(async (ch) => {
            try {
              const pList = await loadChallengeProgressList(ch.id);
              return [ch.id, pList] as const;
            } catch {
              return [ch.id, [] as ChallengeProgress[]] as const;
            }
          })
      );
      setProgressByChallengeId((prev) => {
        const next = { ...prev };
        for (const [id, pList] of progressEntries) {
          next[id] = pList;
        }
        return next;
      });
    } catch (err) {
      setChallengesError(
        mapChallengeError(err, 'Não foi possível carregar seus desafios agora.')
      );
    } finally {
      setLoadingChallenges(false);
    }
  }, [isTestMode, todayISO, userId]);

  const loadChallengeDetails = useCallback(
    async (challengeId: string) => {
      if (!userId || isTestMode) return;
      setLoadingDetailsId(challengeId);
      try {
        const [pList, sList] = await Promise.all([
          loadChallengeProgressList(challengeId),
          loadChallengeSessions(challengeId),
        ]);
        setProgressByChallengeId((prev) => ({ ...prev, [challengeId]: pList }));
        setSessionsByChallengeId((prev) => ({ ...prev, [challengeId]: sList }));
      } catch (err) {
        showToast(
          mapChallengeError(err, 'Não foi possível atualizar os detalhes do desafio.'),
          'error'
        );
      } finally {
        setLoadingDetailsId(null);
      }
    },
    [isTestMode, showToast, userId]
  );

  // Sync email directory entry and load challenges on auth
  useEffect(() => {
    if (!isAuthenticated || !userId) {
      setChallenges([]);
      setProgressByChallengeId({});
      setSessionsByChallengeId({});
      setChallengesError(null);
      setSelectedChallengeId(null);
      syncedDirectoryRef.current = null;
      checkedInviteRef.current = false;
      return;
    }

    if (isTestMode) {
      const seed = buildTestChallengesSeed(todayISO);
      setChallenges(seed.challenges);
      setProgressByChallengeId(seed.progressByChallengeId);
      setSessionsByChallengeId(seed.sessionsByChallengeId);
      setChallengesError(null);
      return;
    }

    const dirKey = `${userId}:${userName}`;
    if (userEmail && syncedDirectoryRef.current !== dirKey) {
      syncedDirectoryRef.current = dirKey;
      void upsertEmailDirectoryEntry(userId, userEmail, userName);
    }

    void refreshChallenges();
  }, [isAuthenticated, isTestMode, refreshChallenges, todayISO, userEmail, userId, userName]);

  // Open pending link invite preview once authenticated
  useEffect(() => {
    if (!isAuthenticated || !userId || isTestMode || checkedInviteRef.current) return;
    checkedInviteRef.current = true;

    let savedCode: string | null = null;
    try {
      savedCode = window.sessionStorage.getItem(PENDING_INVITE_KEY);
      if (savedCode) window.sessionStorage.removeItem(PENDING_INVITE_KEY);
    } catch {
      savedCode = null;
    }
    if (!savedCode) return;

    void (async () => {
      try {
        const invite = await loadChallengeInviteByCode(savedCode);
        if (!invite) {
          showToast('Convite não encontrado ou link inválido.', 'warning');
          return;
        }
        if (invite.creatorId === userId) {
          showToast('Este link de convite foi criado por você mesmo.', 'info');
          setActiveTab('desafios');
          return;
        }
        if (invite.status !== 'pending') {
          showToast('Este convite já foi aceito ou encerrado.', 'info');
          setActiveTab('desafios');
          return;
        }
        if (invite.opponentId !== '' && invite.opponentId !== userId) {
          showToast('Este convite é exclusivo para outro usuário.', 'warning');
          return;
        }
        setPendingInvitePreview(invite);
      } catch (err) {
        showToast(
          mapChallengeError(err, 'Não foi possível abrir o convite agora.'),
          'error'
        );
      }
    })();
  }, [isAuthenticated, setActiveTab, showToast, userId]);

  const pendingIncomingInvitesCount = useMemo(() => {
    if (!userId) return 0;
    return challenges.filter(
      (c) =>
        c.status === 'pending' &&
        c.inviteMethod === 'email' &&
        c.opponentId === userId
    ).length;
  }, [challenges, userId]);

  const activeChallenge = useMemo(
    () => challenges.find((c) => c.status === 'active') ?? null,
    [challenges]
  );

  const hasActiveChallenge = Boolean(activeChallenge);

  const createChallenge = useCallback(
    async (input: CreateChallengeInput): Promise<CreateChallengeResult> => {
      if (!userId) {
        return { ok: false, error: 'Sessão expirada. Entre novamente.' };
      }
      if (hasActiveChallenge) {
        return {
          ok: false,
          error:
            'Você já está em um desafio ativo. Encerre o desafio atual para criar outro.',
        };
      }
      if (input.sharedWorkout.exercises.length === 0) {
        return { ok: false, error: 'Adicione pelo menos 1 exercício ao treino do desafio.' };
      }
      if (!isTestMode) {
        try {
          const latest = await loadUserChallenges(userId);
          const alreadyActive = latest.find(
            (c) => c.status === 'active' && c.endDate >= todayISO
          );
          if (alreadyActive) {
            setChallenges(latest);
            return {
              ok: false,
              error:
                'Você já tem um desafio ativo em andamento. Encerre-o antes de criar outro.',
            };
          }
        } catch {
          // proceed and let batch write report any connectivity issue
        }
      }

      let opponent: { userId: string; displayName: string } | undefined;
      if (input.inviteMethod === 'email') {
        const cleanEmail = (input.opponentEmail ?? '').trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return { ok: false, error: 'Informe um endereço de e-mail válido.' };
        }
        if (userEmail && cleanEmail === userEmail.trim().toLowerCase()) {
          return { ok: false, error: 'Você não pode desafiar seu próprio e-mail.' };
        }
        if (isTestMode) {
          const namePart = cleanEmail.split('@')[0] || 'Amigo';
          opponent = {
            userId: `test_opp_${Date.now()}`,
            displayName: namePart.charAt(0).toUpperCase() + namePart.slice(1),
          };
        } else {
          try {
            const found = await lookupUserByEmail(cleanEmail);
            if (!found) {
              return {
                ok: false,
                notFoundEmail: true,
                error:
                  'Não encontramos uma conta com esse e-mail ainda. Você pode gerar um link de convite e enviar diretamente.',
              };
            }
            if (found.userId === userId) {
              return { ok: false, error: 'Você não pode desafiar a si mesmo.' };
            }
            opponent = found;
          } catch (err) {
            return {
              ok: false,
              error: mapChallengeError(err, 'Erro ao consultar o e-mail informado.'),
            };
          }
        }
      }

      if (isTestMode) {
        const challengeId = makeId('tchl');
        const inviteCode = generateInviteCode();
        const bounds = buildChallengePeriodDates(input.periodType, todayISO);
        const nowIso = new Date().toISOString();
        const challenge: Challenge = {
          id: challengeId,
          creatorId: userId,
          creatorName: userName,
          opponentId: opponent?.userId ?? '',
          opponentName: opponent?.displayName ?? '',
          participantIds: opponent ? [userId, opponent.userId] : [userId],
          periodType: input.periodType,
          startDate: bounds.startDate,
          endDate: bounds.endDate,
          inviteCode,
          inviteMethod: input.inviteMethod,
          status: 'pending',
          sharedWorkout: input.sharedWorkout,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const invite: ChallengeInvite = {
          id: inviteCode,
          challengeId,
          creatorId: userId,
          creatorName: userName,
          opponentId: opponent?.userId ?? '',
          periodType: input.periodType,
          startDate: bounds.startDate,
          endDate: bounds.endDate,
          sharedWorkoutName: input.sharedWorkout.name,
          exerciseCount: input.sharedWorkout.exercises.length,
          sessionsPerWeek: input.sharedWorkout.sessionsPerWeek,
          exercises: input.sharedWorkout.exercises,
          ...(input.sharedWorkout.weeklyPlan &&
          input.sharedWorkout.weeklyPlan.length > 0
            ? { weeklyPlan: input.sharedWorkout.weeklyPlan }
            : {}),
          status: 'pending',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const progress = createEmptyChallengeProgress(challenge, userId, userName);
        setChallenges((prev) => [challenge, ...prev]);
        setProgressByChallengeId((prev) => ({ ...prev, [challengeId]: [progress] }));
        setSessionsByChallengeId((prev) => ({ ...prev, [challengeId]: [] }));
        showToast(
          input.inviteMethod === 'email'
            ? `Convite simulado enviado para ${opponent?.displayName ?? 'seu amigo'}.`
            : 'Desafio simulado criado com link de teste.',
          'success'
        );
        return { ok: true, challenge, invite };
      }

      try {
        const result = await createChallengeBundle({
          creatorId: userId,
          creatorName: userName,
          inviteMethod: input.inviteMethod,
          opponent,
          periodType: input.periodType,
          startDateISO: todayISO,
          sharedWorkout: input.sharedWorkout,
        });

        setChallenges((prev) => [result.challenge, ...prev]);
        setProgressByChallengeId((prev) => ({
          ...prev,
          [result.challenge.id]: [result.progress],
        }));
        setSessionsByChallengeId((prev) => ({
          ...prev,
          [result.challenge.id]: [],
        }));

        showToast(
          input.inviteMethod === 'email'
            ? `Convite enviado para ${opponent?.displayName ?? 'seu amigo'}.`
            : 'Desafio criado! Compartilhe o link com seu amigo.',
          'success'
        );

        return { ok: true, challenge: result.challenge, invite: result.invite };
      } catch (err) {
        return {
          ok: false,
          error: mapChallengeError(err, 'Não foi possível criar o desafio agora.'),
        };
      }
    },
    [hasActiveChallenge, isTestMode, showToast, todayISO, userEmail, userId, userName]
  );

  const acceptChallengeByInvite = useCallback(
    async (
      invite: ChallengeInvite,
      method: ChallengeInviteMethod
    ): Promise<boolean> => {
      if (!userId) return false;
      if (hasActiveChallenge) {
        showToast(
          'Você já está em um desafio ativo. Encerre o desafio atual para aceitar este convite.',
          'warning'
        );
        return false;
      }
      if (!isTestMode) {
        try {
          const latest = await loadUserChallenges(userId);
          const alreadyActive = latest.find(
            (c) => c.status === 'active' && c.endDate >= todayISO
          );
          if (alreadyActive) {
            setChallenges(latest);
            showToast(
              'Você já tem um desafio ativo em andamento. Encerre-o para aceitar este convite.',
              'warning'
            );
            return false;
          }
        } catch {
          // proceed to normal accept call
        }
      }
      if (isTestMode) {
        const bounds = buildChallengePeriodDates(invite.periodType, todayISO);
        setChallenges((prev) =>
          prev.map((c) =>
            c.id === invite.challengeId
              ? {
                  ...c,
                  status: 'active',
                  opponentId: c.opponentId || userId,
                  opponentName: c.opponentName || userName,
                  startDate: bounds.startDate,
                  endDate: bounds.endDate,
                }
              : c
          )
        );
        const matched = challenges.find((c) => c.id === invite.challengeId);
        if (matched) {
          const activeCopy: Challenge = {
            ...matched,
            status: 'active',
            startDate: bounds.startDate,
            endDate: bounds.endDate,
          };
          setProgressByChallengeId((prev) => ({
            ...prev,
            [invite.challengeId]: [
              createEmptyChallengeProgress(activeCopy, userId, userName),
              createEmptyChallengeProgress(
                activeCopy,
                matched.creatorId,
                matched.creatorName
              ),
            ],
          }));
        }
        setPendingInvitePreview(null);
        setSelectedChallengeId(invite.challengeId);
        setActiveTab('desafios');
        showToast('Desafio aceito (modo de teste).', 'success');
        return true;
      }
      try {
        await acceptChallengeFromInvite({
          invite,
          inviteMethod: method,
          userId,
          displayName: userName,
          todayISO,
        });
        setPendingInvitePreview(null);
        await refreshChallenges();
        setSelectedChallengeId(invite.challengeId);
        await loadChallengeDetails(invite.challengeId);
        setActiveTab('desafios');
        showToast('Desafio aceito! O placar já começou.', 'success');
        return true;
      } catch (err) {
        showToast(
          mapChallengeError(err, 'Não foi possível aceitar este desafio.'),
          'error'
        );
        return false;
      }
    },
    [challenges, hasActiveChallenge, isTestMode, loadChallengeDetails, refreshChallenges, setActiveTab, showToast, todayISO, userId, userName]
  );

  const acceptIncomingEmailChallenge = useCallback(
    async (challenge: Challenge): Promise<boolean> => {
      const invite: ChallengeInvite = {
        id: challenge.inviteCode,
        challengeId: challenge.id,
        creatorId: challenge.creatorId,
        creatorName: challenge.creatorName,
        opponentId: challenge.opponentId,
        periodType: challenge.periodType,
        startDate: challenge.startDate,
        endDate: challenge.endDate,
        sharedWorkoutName: challenge.sharedWorkout.name,
        exerciseCount: challenge.sharedWorkout.exercises.length,
        sessionsPerWeek: challenge.sharedWorkout.sessionsPerWeek,
        exercises: challenge.sharedWorkout.exercises,
        ...(challenge.sharedWorkout.weeklyPlan &&
        challenge.sharedWorkout.weeklyPlan.length > 0
          ? { weeklyPlan: challenge.sharedWorkout.weeklyPlan }
          : {}),
        status: challenge.status,
        createdAt: challenge.createdAt,
        updatedAt: challenge.updatedAt,
      };
      return acceptChallengeByInvite(invite, 'email');
    },
    [acceptChallengeByInvite]
  );

  const declineChallenge = useCallback(
    async (challenge: Challenge): Promise<boolean> => {
      if (isTestMode) {
        setChallenges((prev) =>
          prev.map((c) => (c.id === challenge.id ? { ...c, status: 'declined' } : c))
        );
        if (selectedChallengeId === challenge.id) setSelectedChallengeId(null);
        showToast('Convite recusado (modo de teste).', 'info');
        return true;
      }
      try {
        await declineChallengeRecord({
          challengeId: challenge.id,
          inviteCode: challenge.inviteCode,
        });
        setChallenges((prev) =>
          prev.map((c) => (c.id === challenge.id ? { ...c, status: 'declined' } : c))
        );
        if (selectedChallengeId === challenge.id) {
          setSelectedChallengeId(null);
        }
        showToast('Convite recusado.', 'info');
        return true;
      } catch (err) {
        showToast(
          mapChallengeError(err, 'Não foi possível recusar o convite.'),
          'error'
        );
        return false;
      }
    },
    [isTestMode, selectedChallengeId, showToast]
  );

  const finishActiveChallenge = useCallback(
    async (challenge: Challenge): Promise<boolean> => {
      if (challenge.status !== 'active') return false;
      const nowIso = new Date().toISOString();
      if (isTestMode) {
        setChallenges((prev) =>
          prev.map((c) =>
            c.id === challenge.id
              ? { ...c, status: 'finished', updatedAt: nowIso }
              : c
          )
        );
        if (selectedChallengeId === challenge.id) {
          setSelectedChallengeId(null);
        }
        showToast(
          'Desafio encerrado pelo placar atual. Agora você pode iniciar ou aceitar outro.',
          'success'
        );
        return true;
      }
      try {
        await finishChallengeRecord({
          challengeId: challenge.id,
          inviteCode: challenge.inviteCode,
        });
        setChallenges((prev) =>
          prev.map((c) =>
            c.id === challenge.id
              ? { ...c, status: 'finished', updatedAt: nowIso }
              : c
          )
        );
        if (selectedChallengeId === challenge.id) {
          setSelectedChallengeId(null);
        }
        showToast(
          'Desafio encerrado pelo placar atual. Agora você pode iniciar ou aceitar outro.',
          'success'
        );
        return true;
      } catch (err) {
        showToast(
          mapChallengeError(err, 'Não foi possível encerrar o desafio agora.'),
          'error'
        );
        return false;
      }
    },
    [isTestMode, selectedChallengeId, showToast]
  );

  const dismissInvitePreview = useCallback(() => {
    setPendingInvitePreview(null);
  }, []);

  const logSharedWorkoutSession = useCallback(
    async (input: {
      challenge: Challenge;
      date: string;
      quantitiesByExerciseId: Record<string, number>;
      editingSessionId?: string;
      selectedRoutineName?: string;
      dayPlanExercises?: ChallengeExerciseConfig[];
      sessionFocus?: string;
      sessionCategory?: ChallengeSessionCategory;
    }): Promise<{ ok: boolean; error?: string }> => {
      if (!userId) return { ok: false, error: 'Sessão expirada.' };
      const {
        challenge,
        date,
        quantitiesByExerciseId,
        editingSessionId,
        selectedRoutineName,
        dayPlanExercises,
        sessionFocus,
        sessionCategory,
      } = input;
      if (challenge.status !== 'active') {
        return { ok: false, error: 'Só é possível registrar treinos em desafios ativos.' };
      }
      if (date < challenge.startDate || date > challenge.endDate) {
        return { ok: false, error: 'A data selecionada está fora do período do desafio.' };
      }

      const evaluated = buildChallengeSessionResults(
        challenge.sharedWorkout,
        quantitiesByExerciseId,
        selectedRoutineName,
        dayPlanExercises
      );
      if (!evaluated.hasAnyPositive) {
        return {
          ok: false,
          error: 'Informe pelo menos 1 repetição ou segundo em um exercício.',
        };
      }

      const existingSessions = sessionsByChallengeId[challenge.id] ?? [];
      const existingBySameDate = editingSessionId
        ? existingSessions.find((s) => s.id === editingSessionId && s.userId === userId)
        : existingSessions.find((s) => s.userId === userId && s.date === date);

      const nowIso = new Date().toISOString();
      const cleanFocus = sessionFocus?.trim() || undefined;
      const session: ChallengeSession = existingBySameDate
        ? {
            ...existingBySameDate,
            displayName: userName,
            date,
            status: evaluated.status,
            exercises: evaluated.exercises,
            pointsEarned: evaluated.pointsEarned,
            ...(cleanFocus ? { sessionFocus: cleanFocus } : {}),
            ...(sessionCategory ? { sessionCategory } : {}),
            updatedAt: nowIso,
          }
        : {
            id: makeId('cses'),
            challengeId: challenge.id,
            userId,
            displayName: userName,
            date,
            status: evaluated.status,
            exercises: evaluated.exercises,
            pointsEarned: evaluated.pointsEarned,
            ...(cleanFocus ? { sessionFocus: cleanFocus } : {}),
            ...(sessionCategory ? { sessionCategory } : {}),
            createdAt: nowIso,
            updatedAt: nowIso,
          };

      const nextSessions = existingBySameDate
        ? existingSessions.map((s) => (s.id === session.id ? session : s))
        : [session, ...existingSessions];

      const nextProgress = computeChallengeProgress(
        challenge,
        userId,
        userName,
        nextSessions,
        todayISO
      );

      try {
        if (!isTestMode) {
          await saveChallengeSessionAndProgress({
            challengeId: challenge.id,
            session,
            isNew: !existingBySameDate,
            progress: nextProgress,
          });
        }

        setSessionsByChallengeId((prev) => ({
          ...prev,
          [challenge.id]: [...nextSessions].sort(
            (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
          ),
        }));
        setProgressByChallengeId((prev) => {
          const curList = prev[challenge.id] ?? [];
          const others = curList.filter((p) => p.userId !== userId);
          return {
            ...prev,
            [challenge.id]: [...others, nextProgress],
          };
        });

        const label =
          sessionCategory === 'recuperacao_ativa'
            ? 'Recuperação ativa'
            : sessionCategory === 'mobilidade'
            ? 'Mobilidade'
            : 'Treino';
        showToast(
          existingBySameDate
            ? `${label} atualizado (+${session.pointsEarned} pts na sessão).`
            : `${label} registrado! +${session.pointsEarned} pts para constância.`,
          'success'
        );
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: mapChallengeError(err, 'Não foi possível salvar o treino do desafio.'),
        };
      }
    },
    [isTestMode, sessionsByChallengeId, showToast, todayISO, userId, userName]
  );

  const deleteSharedWorkoutSession = useCallback(
    async (challenge: Challenge, sessionId: string): Promise<boolean> => {
      if (!userId) return false;
      const existingSessions = sessionsByChallengeId[challenge.id] ?? [];
      const nextSessions = existingSessions.filter((s) => s.id !== sessionId);
      const nextProgress = computeChallengeProgress(
        challenge,
        userId,
        userName,
        nextSessions,
        todayISO
      );
      try {
        if (!isTestMode) {
          await deleteChallengeSessionAndProgress({
            challengeId: challenge.id,
            sessionId,
            progress: nextProgress,
          });
        }
        setSessionsByChallengeId((prev) => ({
          ...prev,
          [challenge.id]: nextSessions,
        }));
        setProgressByChallengeId((prev) => {
          const curList = prev[challenge.id] ?? [];
          const others = curList.filter((p) => p.userId !== userId);
          return {
            ...prev,
            [challenge.id]: [...others, nextProgress],
          };
        });
        showToast('Treino removido do desafio.', 'info');
        return true;
      } catch (err) {
        showToast(
          mapChallengeError(err, 'Não foi possível remover o treino.'),
          'error'
        );
        return false;
      }
    },
    [isTestMode, sessionsByChallengeId, showToast, todayISO, userId, userName]
  );

  const value: ChallengeContextValue = {
    challenges,
    progressByChallengeId,
    sessionsByChallengeId,
    loadingChallenges,
    loadingDetailsId,
    challengesError,
    pendingInvitePreview,
    pendingIncomingInvitesCount,
    activeChallenge,
    hasActiveChallenge,
    selectedChallengeId,
    setSelectedChallengeId,
    refreshChallenges,
    loadChallengeDetails,
    createChallenge,
    acceptChallengeByInvite,
    acceptIncomingEmailChallenge,
    declineChallenge,
    finishActiveChallenge,
    dismissInvitePreview,
    logSharedWorkoutSession,
    deleteSharedWorkoutSession,
  };

  return (
    <ChallengeContext.Provider value={value}>
      {children}
    </ChallengeContext.Provider>
  );
};

export function useChallenges(): ChallengeContextValue {
  const ctx = useContext(ChallengeContext);
  if (!ctx) {
    throw new Error('useChallenges must be used inside ChallengeProvider');
  }
  return ctx;
}

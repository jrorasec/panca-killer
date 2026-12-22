export type DayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export type ExerciseUnit = 'reps' | 'seconds';

export type RoutineCode = 'A' | 'B' | 'C' | 'D' | 'E' | 'M' | 'R' | 'X';

export type RoutineCategory =
  | 'fortalecimento'
  | 'mobilidade'
  | 'recuperacao_ativa';

export type RoutineExerciseStatus = 'active' | 'suspended';

export type SessionStatus =
  | 'scheduled'
  | 'in_progress'
  | 'partial'
  | 'completed'
  | 'missed'
  | 'rescheduled';

export type ExerciseSessionStatus =
  | 'unrecorded'
  | 'below_target'
  | 'target_met'
  | 'target_exceeded'
  | 'not_done'
  | 'suspended';

export type EffortLevel = 'easy' | 'adequate' | 'hard' | 'pain' | 'insufficient';

export type ProgressionAction = 'increment' | 'maintain' | 'reduce' | 'suspend';

export type PrimaryTab = 'hoje' | 'programa' | 'evolucao' | 'desafios';

export interface User {
  id: string;
  name: string;
  email: string;
  authMethod: 'google' | 'email_link';
  createdAt: string;
  onboardingCompleted: boolean;
}

export interface Exercise {
  id: string;
  name: string;
  description: string;
  muscleGroup: string;
  unit: ExerciseUnit;
  measurementConvention: string;
  isUnilateral: boolean;
  instructions: string[];
  precautions: string[];
  defaultTarget: number;
  defaultIncrement: number;
  defaultSets: string;
  defaultRest: string;
}

export interface Program {
  id: string;
  userId: string;
  startDate: string; // YYYY-MM-DD
  availableDays: DayOfWeek[];
  status: 'active' | 'paused';
  disclaimerAcceptedAt?: string;
}

export interface Routine {
  id: string;
  programId: string;
  name: string;
  code: RoutineCode;
  sequenceOrder: number;
  isArchived?: boolean;
  dayOfWeek?: DayOfWeek;
  category?: RoutineCategory;
}

export interface RoutineExercise {
  id: string;
  routineId: string;
  exerciseId: string;
  displayOrder: number;
  initialTarget: number;
  weeklyIncrement: number;
  suggestedSets: string;
  suggestedRest: string;
  status: RoutineExerciseStatus;
  suspendedReason?: string;
}

export interface ProgramWeek {
  id: string;
  programId: string;
  weekNumber: number;
  startDate: string; // Monday YYYY-MM-DD
  endDate: string;   // Sunday YYYY-MM-DD
  reviewStatus: 'open' | 'pending_review' | 'reviewed';
}

export interface WeeklyTarget {
  id: string;
  programWeekId: string;
  routineExerciseId: string;
  target: number;
  increment: number;
  unit: ExerciseUnit;
  status: RoutineExerciseStatus;
}

export interface RescheduleRecord {
  fromDate: string;
  toDate: string;
  rescheduledAt: string;
}

export interface WorkoutSession {
  id: string;
  programWeekId: string;
  routineId: string;
  scheduledDate: string; // YYYY-MM-DD
  originalScheduledDate: string; // YYYY-MM-DD
  status: SessionStatus;
  rescheduleHistory: RescheduleRecord[];
  completedAt?: string;
}

export interface SessionExercise {
  id: string;
  workoutSessionId: string;
  routineExerciseId: string;
  exerciseId: string;
  targetSnapshot: number;
  unitSnapshot: ExerciseUnit;
  suggestedSetsSnapshot?: string;
  status: RoutineExerciseStatus;
}

export interface ExerciseLog {
  id: string;
  sessionExerciseId: string;
  actualQuantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyReview {
  id: string;
  programWeekId: string;
  status: 'confirmed';
  confirmedAt: string;
}

export interface WeeklyReviewItem {
  id: string;
  weeklyReviewId: string;
  routineExerciseId: string;
  previousTarget: number;
  suggestedTarget: number;
  confirmedTarget: number;
  effort: EffortLevel;
  action: ProgressionAction;
  recommendationReason: string;
}

export interface AppDatabase {
  schemaVersion: number;
  simulatedDateOverride?: string | null;
  authSessionActive?: boolean;
  user: User | null;
  program: Program | null;
  routines: Routine[];
  routineExercises: RoutineExercise[];
  programWeeks: ProgramWeek[];
  weeklyTargets: WeeklyTarget[];
  workoutSessions: WorkoutSession[];
  sessionExercises: SessionExercise[];
  exerciseLogs: ExerciseLog[];
  weeklyReviews: WeeklyReview[];
  weeklyReviewItems: WeeklyReviewItem[];
}

export type ChallengePeriodType = 'week' | 'month';

export type ChallengeStatus = 'pending' | 'active' | 'declined' | 'finished';

export type ChallengeInviteMethod = 'email' | 'link';

export type ChallengeExerciseResultStatus =
  | 'target_exceeded'
  | 'target_met'
  | 'below_target'
  | 'not_done';

export interface ChallengeExerciseConfig {
  exerciseId: string;
  name: string;
  muscleGroup: string;
  unit: ExerciseUnit;
  target: number;
  suggestedSets: string;
  suggestedRest: string;
  routineId?: string;
  routineName?: string;
}

export type ChallengeDayPlanType =
  | 'A'
  | 'B'
  | 'C'
  | 'mobilidade'
  | 'recuperacao_ativa'
  | 'descanso'
  | 'custom';

export type ChallengeSessionCategory =
  | 'fortalecimento'
  | 'mobilidade'
  | 'recuperacao_ativa';

export interface ChallengeDayPlan {
  day: DayOfWeek;
  type: ChallengeDayPlanType;
  focus: string;
  category: ChallengeSessionCategory | 'descanso';
  exercises: ChallengeExerciseConfig[];
}

export interface SharedWorkout {
  name: string;
  sessionsPerWeek: number;
  scheduledDays?: DayOfWeek[];
  exercises: ChallengeExerciseConfig[];
  weeklyPlan?: ChallengeDayPlan[];
  templateCode?: 'A' | 'B' | 'C' | 'D' | 'E' | 'custom';
}

export interface Challenge {
  id: string;
  creatorId: string;
  creatorName: string;
  opponentId: string; // '' while pending link invite
  opponentName: string; // '' while pending link invite
  participantIds: string[]; // 1..2 UIDs
  periodType: ChallengePeriodType;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  inviteCode: string;
  inviteMethod: ChallengeInviteMethod;
  status: ChallengeStatus;
  sharedWorkout: SharedWorkout;
  createdAt: string;
  updatedAt: string;
}

export interface ChallengeInvite {
  id: string; // inviteCode
  challengeId: string;
  creatorId: string;
  creatorName: string;
  opponentId: string; // '' for link invites, target UID for email invites
  periodType: ChallengePeriodType;
  startDate: string;
  endDate: string;
  sharedWorkoutName: string;
  exerciseCount: number;
  sessionsPerWeek: number;
  exercises: ChallengeExerciseConfig[];
  weeklyPlan?: ChallengeDayPlan[];
  status: ChallengeStatus;
  createdAt: string;
  updatedAt: string;
}

export interface ChallengeSessionExerciseResult {
  exerciseId: string;
  name: string;
  unit: ExerciseUnit;
  target: number;
  actualQuantity: number;
  status: ChallengeExerciseResultStatus;
  routineName?: string;
}

export interface ChallengeSession {
  id: string;
  challengeId: string;
  userId: string;
  displayName: string;
  date: string; // YYYY-MM-DD
  status: 'completed' | 'partial';
  exercises: ChallengeSessionExerciseResult[];
  pointsEarned: number;
  sessionFocus?: string;
  sessionCategory?: ChallengeSessionCategory;
  createdAt: string;
  updatedAt: string;
}

export interface ChallengeProgress {
  id: string; // userId
  challengeId: string;
  userId: string;
  displayName: string;
  points: number;
  completedWorkouts: number;
  partialWorkouts: number;
  plannedWorkouts: number;
  targetsMet: number;
  totalTargets: number;
  currentStreak: number;
  bestStreak: number;
  activeDates: string[];
  exerciseTotals: Record<string, number>;
  updatedAt: string;
}

export interface EmailDirectoryEntry {
  id: string; // sha-256 hex of lowercased trimmed email
  userId: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}


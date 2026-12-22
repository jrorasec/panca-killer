import {
  ChallengeDayPlan,
  ChallengeDayPlanType,
  ChallengeExerciseConfig,
  DayOfWeek,
  ExerciseUnit,
} from '../types/domain';

export const WORKOUTS_AE_VERSION = '1.1';

export type WorkoutAECategory = 'fortalecimento' | 'mobilidade' | 'movimento_leve';
export type WorkoutAECountMode = 'total' | 'por_lado';

export interface WorkoutAEExercise {
  id: string;
  nome: string;
  categoria: WorkoutAECategory;
  unidade: 'repeticoes' | 'segundos';
  contagem?: WorkoutAECountMode;
  muscleGroup: string;
  defaultTarget: number;
  defaultSets: string;
  defaultRest: string;
}

export interface WorkoutAEAlternative {
  exercicioBase: string;
  opcoes: string[];
}

export interface WorkoutAESpecificTemplate {
  id: 'A' | 'B' | 'C';
  nome: string;
  nivel: 'sedentario_iniciante' | 'iniciante_em_evolucao';
  tipoTreino: 'especifico';
  duracaoMin: number;
  duracaoMax: number;
  series: number;
  repsDefault: number;
  segundosDefault: number;
  foco: string;
  tipo: 'fortalecimento';
  exercicios: string[];
  alternativas: WorkoutAEAlternative[];
}

export interface WorkoutAEWeeklyDay {
  dia: DayOfWeek;
  foco: string;
  tipo: 'fortalecimento' | 'mobilidade' | 'recuperacao_ativa' | 'descanso';
  exercicios: string[];
}

export interface WorkoutAEWeeklyTemplate {
  id: 'D' | 'E';
  nome: string;
  nivel: 'sedentario_iniciante' | 'iniciante_em_evolucao';
  tipoTreino: 'integrado_semanal';
  duracaoMin: number;
  duracaoMax: number;
  series: number;
  repsDefault: number;
  segundosDefault: number;
  dias: WorkoutAEWeeklyDay[];
}

export const WORKOUT_AE_RULES = {
  permitirReduzirOuInterromperSessaoSemPenalidade: true,
  recuperacaoAtivaContaParaConsistencia: true,
  evitarAcumuloDeCargaEntreDesafios: true,
  prescricaoSujeitaAValidacaoProfissional: true,
  alternativasSubstituemExercicioBase: true,
  naoAcumularVariantesNaMesmaSessao: true,
  frequenciaTreinosEspecificosAConfirmar: true,
} as const;

export const WORKOUT_AE_CATALOG: WorkoutAEExercise[] = [
  { id: 'agachamento_com_apoio', nome: 'Agachamento com apoio', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros inferiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'agachamento', nome: 'Agachamento', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros inferiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'ponte_de_gluteos', nome: 'Ponte de glúteos', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Cadeia posterior', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'elevacao_de_panturrilhas', nome: 'Elevação de panturrilhas', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros inferiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'afundo_com_apoio', nome: 'Afundo com apoio', categoria: 'fortalecimento', unidade: 'repeticoes', contagem: 'total', muscleGroup: 'Membros inferiores', defaultTarget: 5, defaultSets: '1 série de 5 (total)', defaultRest: '45s' },
  { id: 'flexao_na_parede', nome: 'Flexão na parede', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros superiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'flexao_inclinada', nome: 'Flexão inclinada', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros superiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'elevacao_de_bracos', nome: 'Elevação de braços', categoria: 'mobilidade', unidade: 'repeticoes', muscleGroup: 'Mobilidade', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '30s' },
  { id: 'retracao_escapular', nome: 'Retração escapular', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros superiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'abdominal_adaptado', nome: 'Abdominal adaptado', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Abdômen', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'abdominal_reverso_adaptado', nome: 'Abdominal reverso adaptado', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Abdômen', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'prancha_frontal_adaptada', nome: 'Prancha frontal adaptada', categoria: 'fortalecimento', unidade: 'segundos', muscleGroup: 'Core', defaultTarget: 15, defaultSets: '1 sustentação', defaultRest: '45s' },
  { id: 'elevacao_alternada_de_joelhos_sentado', nome: 'Elevação alternada de joelhos sentado', categoria: 'fortalecimento', unidade: 'repeticoes', contagem: 'total', muscleGroup: 'Membros inferiores', defaultTarget: 5, defaultSets: '1 série de 5 (total)', defaultRest: '45s' },
  { id: 'marcha_estacionaria', nome: 'Marcha estacionária', categoria: 'movimento_leve', unidade: 'segundos', muscleGroup: 'Movimento leve', defaultTarget: 15, defaultSets: '1 bloco contínuo', defaultRest: '30s' },
  { id: 'marcha_leve', nome: 'Marcha leve', categoria: 'movimento_leve', unidade: 'segundos', muscleGroup: 'Movimento leve', defaultTarget: 20, defaultSets: '1 bloco contínuo', defaultRest: '30s' },
  { id: 'caminhada_leve', nome: 'Caminhada leve', categoria: 'movimento_leve', unidade: 'segundos', muscleGroup: 'Movimento leve', defaultTarget: 30, defaultSets: '1 bloco contínuo', defaultRest: '30s' },
  { id: 'rotacao_de_ombros', nome: 'Rotação de ombros', categoria: 'mobilidade', unidade: 'repeticoes', muscleGroup: 'Mobilidade', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '30s' },
  { id: 'rotacao_de_tronco', nome: 'Rotação de tronco', categoria: 'mobilidade', unidade: 'repeticoes', contagem: 'por_lado', muscleGroup: 'Mobilidade', defaultTarget: 5, defaultSets: '1 série de 5 por lado', defaultRest: '30s' },
  { id: 'mobilidade_de_tornozelos', nome: 'Mobilidade de tornozelos', categoria: 'mobilidade', unidade: 'repeticoes', contagem: 'por_lado', muscleGroup: 'Mobilidade', defaultTarget: 5, defaultSets: '1 série de 5 por lado', defaultRest: '30s' },
  { id: 'alongamento_peitoral', nome: 'Alongamento peitoral', categoria: 'mobilidade', unidade: 'segundos', muscleGroup: 'Mobilidade', defaultTarget: 15, defaultSets: '1 sustentação', defaultRest: '30s' },
  { id: 'afundo', nome: 'Afundo', categoria: 'fortalecimento', unidade: 'repeticoes', contagem: 'total', muscleGroup: 'Membros inferiores', defaultTarget: 5, defaultSets: '1 série de 5 (total)', defaultRest: '45s' },
  { id: 'flexao_de_bracos', nome: 'Flexão de braços', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Membros superiores', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '60s' },
  { id: 'abdominal', nome: 'Abdominal', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Abdômen', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'abdominal_reverso', nome: 'Abdominal reverso', categoria: 'fortalecimento', unidade: 'repeticoes', muscleGroup: 'Abdômen', defaultTarget: 5, defaultSets: '1 série de 5', defaultRest: '45s' },
  { id: 'prancha_frontal', nome: 'Prancha frontal', categoria: 'fortalecimento', unidade: 'segundos', muscleGroup: 'Core', defaultTarget: 15, defaultSets: '1 sustentação', defaultRest: '45s' },
  { id: 'prancha_lateral', nome: 'Prancha lateral', categoria: 'fortalecimento', unidade: 'segundos', contagem: 'por_lado', muscleGroup: 'Core', defaultTarget: 15, defaultSets: '1 sustentação por lado', defaultRest: '45s' },
  { id: 'prancha_lateral_adaptada', nome: 'Prancha lateral adaptada', categoria: 'fortalecimento', unidade: 'segundos', contagem: 'por_lado', muscleGroup: 'Core', defaultTarget: 15, defaultSets: '1 sustentação por lado', defaultRest: '45s' },
];

export const WORKOUT_AE_EXERCISE_MAP: Record<string, WorkoutAEExercise> =
  Object.fromEntries(WORKOUT_AE_CATALOG.map((ex) => [ex.id, ex]));

export const WORKOUT_AE_SPECIFIC_TEMPLATES: WorkoutAESpecificTemplate[] = [
  {
    id: 'A',
    nome: 'Pernas e glúteos',
    nivel: 'sedentario_iniciante',
    tipoTreino: 'especifico',
    duracaoMin: 2,
    duracaoMax: 5,
    series: 1,
    repsDefault: 5,
    segundosDefault: 15,
    foco: 'Pernas e glúteos',
    tipo: 'fortalecimento',
    exercicios: [
      'agachamento_com_apoio',
      'ponte_de_gluteos',
      'elevacao_de_panturrilhas',
      'marcha_estacionaria',
    ],
    alternativas: [
      {
        exercicioBase: 'agachamento_com_apoio',
        opcoes: ['agachamento', 'afundo_com_apoio', 'afundo'],
      },
    ],
  },
  {
    id: 'B',
    nome: 'Membros superiores',
    nivel: 'sedentario_iniciante',
    tipoTreino: 'especifico',
    duracaoMin: 2,
    duracaoMax: 5,
    series: 1,
    repsDefault: 5,
    segundosDefault: 15,
    foco: 'Membros superiores',
    tipo: 'fortalecimento',
    exercicios: [
      'flexao_na_parede',
      'elevacao_de_bracos',
      'retracao_escapular',
      'alongamento_peitoral',
    ],
    alternativas: [
      {
        exercicioBase: 'flexao_na_parede',
        opcoes: ['flexao_inclinada', 'flexao_de_bracos'],
      },
    ],
  },
  {
    id: 'C',
    nome: 'Abdômen e estabilidade',
    nivel: 'sedentario_iniciante',
    tipoTreino: 'especifico',
    duracaoMin: 2,
    duracaoMax: 5,
    series: 1,
    repsDefault: 5,
    segundosDefault: 15,
    foco: 'Abdômen e estabilidade',
    tipo: 'fortalecimento',
    exercicios: [
      'abdominal_adaptado',
      'abdominal_reverso_adaptado',
      'prancha_frontal_adaptada',
      'prancha_lateral_adaptada',
    ],
    alternativas: [
      { exercicioBase: 'abdominal_adaptado', opcoes: ['abdominal'] },
      { exercicioBase: 'abdominal_reverso_adaptado', opcoes: ['abdominal_reverso'] },
      { exercicioBase: 'prancha_frontal_adaptada', opcoes: ['prancha_frontal'] },
      { exercicioBase: 'prancha_lateral_adaptada', opcoes: ['prancha_lateral'] },
    ],
  },
];

export const WORKOUT_AE_WEEKLY_TEMPLATES: WorkoutAEWeeklyTemplate[] = [
  {
    id: 'D',
    nome: 'Despertar',
    nivel: 'sedentario_iniciante',
    tipoTreino: 'integrado_semanal',
    duracaoMin: 3,
    duracaoMax: 5,
    series: 1,
    repsDefault: 5,
    segundosDefault: 20,
    dias: [
      { dia: 'mon', foco: 'Pernas', tipo: 'fortalecimento', exercicios: ['agachamento_com_apoio', 'ponte_de_gluteos', 'elevacao_de_panturrilhas', 'marcha_estacionaria'] },
      { dia: 'tue', foco: 'Mobilidade', tipo: 'mobilidade', exercicios: ['rotacao_de_ombros', 'mobilidade_de_tornozelos', 'rotacao_de_tronco', 'caminhada_leve'] },
      { dia: 'wed', foco: 'Superiores', tipo: 'fortalecimento', exercicios: ['flexao_na_parede', 'elevacao_de_bracos', 'retracao_escapular', 'alongamento_peitoral'] },
      { dia: 'thu', foco: 'Mobilidade', tipo: 'mobilidade', exercicios: ['rotacao_de_tronco', 'rotacao_de_ombros', 'mobilidade_de_tornozelos', 'caminhada_leve'] },
      { dia: 'fri', foco: 'Abdômen', tipo: 'fortalecimento', exercicios: ['abdominal_adaptado', 'ponte_de_gluteos', 'elevacao_alternada_de_joelhos_sentado', 'marcha_estacionaria'] },
      { dia: 'sat', foco: 'Recuperação ativa', tipo: 'recuperacao_ativa', exercicios: ['caminhada_leve', 'alongamento_peitoral', 'rotacao_de_tronco', 'mobilidade_de_tornozelos'] },
      { dia: 'sun', foco: 'Descanso', tipo: 'descanso', exercicios: [] },
    ],
  },
  {
    id: 'E',
    nome: 'Evolução',
    nivel: 'iniciante_em_evolucao',
    tipoTreino: 'integrado_semanal',
    duracaoMin: 5,
    duracaoMax: 8,
    series: 1,
    repsDefault: 6,
    segundosDefault: 20,
    dias: [
      { dia: 'mon', foco: 'Pernas e glúteos', tipo: 'fortalecimento', exercicios: ['agachamento', 'ponte_de_gluteos', 'afundo_com_apoio', 'elevacao_de_panturrilhas'] },
      { dia: 'tue', foco: 'Recuperação ativa', tipo: 'recuperacao_ativa', exercicios: ['caminhada_leve', 'rotacao_de_ombros', 'rotacao_de_tronco', 'mobilidade_de_tornozelos'] },
      { dia: 'wed', foco: 'Superiores e abdômen', tipo: 'fortalecimento', exercicios: ['flexao_inclinada', 'retracao_escapular', 'abdominal_adaptado', 'prancha_frontal_adaptada'] },
      { dia: 'thu', foco: 'Recuperação ativa', tipo: 'recuperacao_ativa', exercicios: ['marcha_leve', 'alongamento_peitoral', 'rotacao_de_tronco', 'mobilidade_de_tornozelos'] },
      { dia: 'fri', foco: 'Corpo inteiro', tipo: 'fortalecimento', exercicios: ['agachamento', 'flexao_inclinada', 'ponte_de_gluteos', 'abdominal_reverso_adaptado'] },
      { dia: 'sat', foco: 'Recuperação ativa', tipo: 'recuperacao_ativa', exercicios: ['caminhada_leve', 'rotacao_de_ombros', 'alongamento_peitoral', 'mobilidade_de_tornozelos'] },
      { dia: 'sun', foco: 'Descanso', tipo: 'descanso', exercicios: [] },
    ],
  },
];

export const ACTIVE_RECOVERY_EXERCISE_IDS = [
  'caminhada_leve',
  'alongamento_peitoral',
  'rotacao_de_tronco',
  'mobilidade_de_tornozelos',
];

export const MOBILITY_EXERCISE_IDS = [
  'rotacao_de_ombros',
  'mobilidade_de_tornozelos',
  'rotacao_de_tronco',
  'caminhada_leve',
];

export const WEEK_DAYS_ORDER: DayOfWeek[] = [
  'mon',
  'tue',
  'wed',
  'thu',
  'fri',
  'sat',
  'sun',
];

export const DAY_PLAN_OPTIONS: Array<{
  type: ChallengeDayPlanType;
  label: string;
  shortLabel: string;
  category: ChallengeDayPlan['category'];
}> = [
  { type: 'A', label: 'Treino A · Pernas e glúteos', shortLabel: 'Treino A', category: 'fortalecimento' },
  { type: 'B', label: 'Treino B · Membros superiores', shortLabel: 'Treino B', category: 'fortalecimento' },
  { type: 'C', label: 'Treino C · Abdômen e estabilidade', shortLabel: 'Treino C', category: 'fortalecimento' },
  { type: 'mobilidade', label: 'Mobilidade', shortLabel: 'Mobilidade', category: 'mobilidade' },
  { type: 'recuperacao_ativa', label: 'Recuperação ativa', shortLabel: 'Recup. ativa', category: 'recuperacao_ativa' },
  { type: 'descanso', label: 'Descanso', shortLabel: 'Descanso', category: 'descanso' },
];

export function getAlternativesForBase(exerciseId: string): string[] {
  for (const tpl of WORKOUT_AE_SPECIFIC_TEMPLATES) {
    const found = tpl.alternativas.find((a) => a.exercicioBase === exerciseId);
    if (found) return found.opcoes;
  }
  return [];
}

export function getAlternativeGroupForExercise(
  exerciseId: string
): { baseId: string; options: string[] } | null {
  for (const tpl of WORKOUT_AE_SPECIFIC_TEMPLATES) {
    for (const alt of tpl.alternativas) {
      if (alt.exercicioBase === exerciseId || alt.opcoes.includes(exerciseId)) {
        return {
          baseId: alt.exercicioBase,
          options: [alt.exercicioBase, ...alt.opcoes],
        };
      }
    }
  }
  return null;
}

export function toChallengeExerciseConfig(
  exerciseId: string,
  routineName?: string,
  targetOverride?: number,
  routineId?: string
): ChallengeExerciseConfig | null {
  const ex = WORKOUT_AE_EXERCISE_MAP[exerciseId];
  if (!ex) return null;
  const unit: ExerciseUnit = ex.unidade === 'segundos' ? 'seconds' : 'reps';
  return {
    exerciseId: ex.id,
    name: ex.nome,
    muscleGroup: ex.muscleGroup,
    unit,
    target: targetOverride ?? ex.defaultTarget,
    suggestedSets: ex.defaultSets,
    suggestedRest: ex.defaultRest,
    ...(routineId ? { routineId } : {}),
    ...(routineName ? { routineName } : {}),
  };
}

export function buildDayPlan(
  day: DayOfWeek,
  type: ChallengeDayPlanType,
  routineLabelOverride?: string,
  customExerciseIds?: string[],
  repsOverride?: number,
  secondsOverride?: number
): ChallengeDayPlan {
  if (type === 'descanso') {
    return {
      day,
      type: 'descanso',
      focus: 'Descanso',
      category: 'descanso',
      exercises: [],
    };
  }

  let ids: string[] = [];
  let focus = 'Treino personalizado';
  let category: ChallengeDayPlan['category'] = 'fortalecimento';

  if (type === 'A' || type === 'B' || type === 'C') {
    const tpl = WORKOUT_AE_SPECIFIC_TEMPLATES.find((t) => t.id === type)!;
    ids = customExerciseIds ?? tpl.exercicios;
    focus = routineLabelOverride ?? `Treino ${type} · ${tpl.nome}`;
    category = 'fortalecimento';
  } else if (type === 'mobilidade') {
    ids = customExerciseIds ?? MOBILITY_EXERCISE_IDS;
    focus = routineLabelOverride ?? 'Mobilidade';
    category = 'mobilidade';
  } else if (type === 'recuperacao_ativa') {
    ids = customExerciseIds ?? ACTIVE_RECOVERY_EXERCISE_IDS;
    focus = routineLabelOverride ?? 'Recuperação ativa';
    category = 'recuperacao_ativa';
  } else {
    ids = customExerciseIds ?? [];
    focus = routineLabelOverride ?? 'Treino personalizado';
    category = 'fortalecimento';
  }

  const exercises = ids
    .map((id) => {
      const ex = WORKOUT_AE_EXERCISE_MAP[id];
      if (!ex) return null;
      const target =
        ex.unidade === 'segundos'
          ? secondsOverride ?? ex.defaultTarget
          : repsOverride ?? ex.defaultTarget;
      return toChallengeExerciseConfig(id, focus, target, type);
    })
    .filter((item): item is ChallengeExerciseConfig => item !== null);

  return {
    day,
    type,
    focus,
    category,
    exercises,
  };
}

export function buildWeeklyPlanFromTemplate(
  templateId: 'A' | 'B' | 'C' | 'D' | 'E'
): ChallengeDayPlan[] {
  if (templateId === 'D' || templateId === 'E') {
    const tpl = WORKOUT_AE_WEEKLY_TEMPLATES.find((t) => t.id === templateId)!;
    return tpl.dias.map((d) => {
      const type: ChallengeDayPlanType =
        d.tipo === 'descanso'
          ? 'descanso'
          : d.tipo === 'mobilidade'
          ? 'mobilidade'
          : d.tipo === 'recuperacao_ativa'
          ? 'recuperacao_ativa'
          : 'custom';
      return buildDayPlan(
        d.dia,
        type,
        d.foco,
        d.exercicios,
        tpl.repsDefault,
        tpl.segundosDefault
      );
    });
  }

  // Specific workout (A, B, or C) starts on Mon/Wed/Fri with active recovery on Tue/Thu/Sat and rest on Sun
  return WEEK_DAYS_ORDER.map((day) => {
    if (day === 'mon' || day === 'wed' || day === 'fri') {
      return buildDayPlan(day, templateId);
    }
    if (day === 'sun') {
      return buildDayPlan(day, 'descanso');
    }
    return buildDayPlan(day, 'recuperacao_ativa');
  });
}

export function buildBalancedABCWeeklyPlan(): ChallengeDayPlan[] {
  return [
    buildDayPlan('mon', 'A'),
    buildDayPlan('tue', 'recuperacao_ativa'),
    buildDayPlan('wed', 'B'),
    buildDayPlan('thu', 'recuperacao_ativa'),
    buildDayPlan('fri', 'C'),
    buildDayPlan('sat', 'mobilidade'),
    buildDayPlan('sun', 'descanso'),
  ];
}

export function summarizeUniqueExercisesFromWeeklyPlan(
  weeklyPlan: ChallengeDayPlan[],
  maxItems = 30
): ChallengeExerciseConfig[] {
  const seen = new Set<string>();
  const unique: ChallengeExerciseConfig[] = [];
  for (const dayPlan of weeklyPlan) {
    if (dayPlan.category === 'descanso') continue;
    for (const ex of dayPlan.exercises) {
      if (seen.has(ex.exerciseId)) continue;
      seen.add(ex.exerciseId);
      unique.push(ex);
      if (unique.length >= maxItems) return unique;
    }
  }
  return unique;
}

export function getDayPlanCategoryLabel(
  category: ChallengeDayPlan['category']
): string {
  if (category === 'fortalecimento') return 'Fortalecimento';
  if (category === 'mobilidade') return 'Mobilidade';
  if (category === 'recuperacao_ativa') return 'Recuperação ativa';
  return 'Descanso';
}

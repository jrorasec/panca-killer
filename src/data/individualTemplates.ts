import {
  ChallengeDayPlan,
  DayOfWeek,
  Routine,
  RoutineCategory,
  RoutineCode,
} from '../types/domain';
import {
  buildBalancedABCWeeklyPlan,
  buildDayPlan,
  buildWeeklyPlanFromTemplate,
  WEEK_DAYS_ORDER,
} from './workoutsAE';
import {
  INITIAL_ROUTINE_A_CONFIG,
  INITIAL_ROUTINE_B_CONFIG,
} from './exerciseCatalog';

export type IndividualTemplateId =
  | 'D'
  | 'E'
  | 'ABC'
  | 'A'
  | 'B'
  | 'C'
  | 'AB_CLASSIC';

export interface IndividualTemplateMeta {
  id: IndividualTemplateId;
  title: string;
  badge: string;
  subtitle: string;
  durationLabel: string;
  hasRecoveryOption: boolean;
  isAE: boolean;
}

export const INDIVIDUAL_TEMPLATES: IndividualTemplateMeta[] = [
  {
    id: 'D',
    title: 'Treino D · Despertar',
    badge: 'Iniciante',
    subtitle: 'Seg a sáb com fortalecimento leve, mobilidade e recuperação ativa.',
    durationLabel: '3–5 min/dia',
    hasRecoveryOption: false,
    isAE: true,
  },
  {
    id: 'E',
    title: 'Treino E · Evolução',
    badge: 'Em evolução',
    subtitle: 'Seg a sáb intercalando fortalecimento e recuperação ativa.',
    durationLabel: '5–8 min/dia',
    hasRecoveryOption: false,
    isAE: true,
  },
  {
    id: 'ABC',
    title: 'ABC alternado',
    badge: 'Equilibrado',
    subtitle: 'Pernas (A), Superiores (B) e Abdômen (C) com dias leves nos intervalos.',
    durationLabel: '2–5 min/dia',
    hasRecoveryOption: true,
    isAE: true,
  },
  {
    id: 'A',
    title: 'Treino A · Pernas e glúteos',
    badge: 'Específico',
    subtitle: 'Foco em membros inferiores e glúteos com apoio opcional.',
    durationLabel: '2–5 min/dia',
    hasRecoveryOption: true,
    isAE: true,
  },
  {
    id: 'B',
    title: 'Treino B · Membros superiores',
    badge: 'Específico',
    subtitle: 'Flexão na parede, postura e mobilidade de ombros.',
    durationLabel: '2–5 min/dia',
    hasRecoveryOption: true,
    isAE: true,
  },
  {
    id: 'C',
    title: 'Treino C · Abdômen e estabilidade',
    badge: 'Específico',
    subtitle: 'Abdominal adaptado e pranchas para fortalecer o core.',
    durationLabel: '2–5 min/dia',
    hasRecoveryOption: true,
    isAE: true,
  },
  {
    id: 'AB_CLASSIC',
    title: 'Clássico A / B',
    badge: 'Original',
    subtitle: 'Duas rotinas alternadas (A e B) nos dias que você escolher.',
    durationLabel: 'Livre',
    hasRecoveryOption: false,
    isAE: false,
  },
];

export interface IndividualDraftRoutine {
  key: string;
  name: string;
  code: RoutineCode;
  dayOfWeek?: DayOfWeek;
  category?: RoutineCategory;
  items: Array<{
    exerciseId: string;
    initialTarget: number;
    weeklyIncrement: number;
    suggestedSets: string;
    suggestedRest: string;
  }>;
}

export function buildWeeklyPlanForIndividualTemplate(
  templateId: IndividualTemplateId,
  includeRecovery = true
): ChallengeDayPlan[] {
  if (templateId === 'D' || templateId === 'E') {
    return buildWeeklyPlanFromTemplate(templateId);
  }
  if (templateId === 'ABC') {
    if (includeRecovery) {
      return buildBalancedABCWeeklyPlan();
    }
    return WEEK_DAYS_ORDER.map((day) => {
      if (day === 'mon') return buildDayPlan(day, 'A');
      if (day === 'wed') return buildDayPlan(day, 'B');
      if (day === 'fri') return buildDayPlan(day, 'C');
      return buildDayPlan(day, 'descanso');
    });
  }
  if (templateId === 'A' || templateId === 'B' || templateId === 'C') {
    if (includeRecovery) {
      return buildWeeklyPlanFromTemplate(templateId);
    }
    return WEEK_DAYS_ORDER.map((day) => {
      if (day === 'mon' || day === 'wed' || day === 'fri') {
        return buildDayPlan(day, templateId);
      }
      return buildDayPlan(day, 'descanso');
    });
  }
  // AB_CLASSIC fallback preview
  return WEEK_DAYS_ORDER.map((day) => {
    if (day === 'mon' || day === 'fri') {
      return buildDayPlan(day, 'custom', 'Treino A', INITIAL_ROUTINE_A_CONFIG.map((i) => i.exerciseId));
    }
    if (day === 'wed') {
      return buildDayPlan(day, 'custom', 'Treino B', INITIAL_ROUTINE_B_CONFIG.map((i) => i.exerciseId));
    }
    return buildDayPlan(day, 'descanso');
  });
}

function dayPlanToRoutineCode(
  plan: ChallengeDayPlan,
  templateId: IndividualTemplateId
): RoutineCode {
  if (plan.type === 'A' || plan.type === 'B' || plan.type === 'C') {
    return plan.type;
  }
  if (plan.category === 'mobilidade') return 'M';
  if (plan.category === 'recuperacao_ativa') return 'R';
  if (templateId === 'D') return 'D';
  if (templateId === 'E') return 'E';
  return 'X';
}

export function weeklyPlanToIndividualRoutines(
  weeklyPlan: ChallengeDayPlan[],
  templateId: IndividualTemplateId
): { availableDays: DayOfWeek[]; routines: IndividualDraftRoutine[] } {
  const activePlans = weeklyPlan.filter(
    (p) => p.category !== 'descanso' && p.exercises.length > 0
  );
  const availableDays = activePlans.map((p) => p.day);
  const routines: IndividualDraftRoutine[] = activePlans.map((plan) => ({
    key: `${templateId}-${plan.day}`,
    name: plan.focus,
    code: dayPlanToRoutineCode(plan, templateId),
    dayOfWeek: plan.day,
    category: plan.category === 'descanso' ? undefined : plan.category,
    items: plan.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      initialTarget: ex.target,
      weeklyIncrement: 0,
      suggestedSets: ex.suggestedSets,
      suggestedRest: ex.suggestedRest,
    })),
  }));
  return { availableDays, routines };
}

export function buildClassicABDraftRoutines(): IndividualDraftRoutine[] {
  return [
    {
      key: 'classic-A',
      name: 'Treino A',
      code: 'A',
      category: 'fortalecimento',
      items: INITIAL_ROUTINE_A_CONFIG.map((i) => ({ ...i })),
    },
    {
      key: 'classic-B',
      name: 'Treino B',
      code: 'B',
      category: 'fortalecimento',
      items: INITIAL_ROUTINE_B_CONFIG.map((i) => ({ ...i })),
    },
  ];
}

export function getRoutineScheduleLabel(routine: Routine): string {
  if (routine.category === 'mobilidade' || routine.code === 'M') {
    return 'Mobilidade';
  }
  if (routine.category === 'recuperacao_ativa' || routine.code === 'R') {
    return 'Recup. ativa';
  }
  if (routine.code === 'D' || routine.code === 'E' || routine.code === 'X') {
    return routine.name.length > 16 ? routine.name.split('·')[0].trim() : routine.name;
  }
  return `Treino ${routine.code}`;
}

export function getRoutineCompactCode(routine: Routine): string {
  if (routine.category === 'mobilidade' || routine.code === 'M') return 'Mob';
  if (routine.category === 'recuperacao_ativa' || routine.code === 'R') return 'Rec';
  return routine.code;
}

export function getRoutineCategoryLabel(category?: RoutineCategory): string | null {
  if (category === 'fortalecimento') return 'Fortalecimento';
  if (category === 'mobilidade') return 'Mobilidade';
  if (category === 'recuperacao_ativa') return 'Recuperação ativa';
  return null;
}

export function isAERoutineSet(routines: Routine[]): boolean {
  return routines.some(
    (r) =>
      !r.isArchived &&
      (Boolean(r.dayOfWeek) ||
        r.code === 'C' ||
        r.code === 'D' ||
        r.code === 'E' ||
        r.code === 'M' ||
        r.code === 'R' ||
        r.code === 'X')
  );
}

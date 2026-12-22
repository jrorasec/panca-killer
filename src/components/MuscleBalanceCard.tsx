import React from 'react';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { DayOfWeek } from '../types/domain';
import { formatDateShortBR, getDayShort } from '../services/dateService';
import {
  formatMuscleGroupListPT,
  isFatigueMuscleGroup,
  ProgramMuscleBalance,
  SessionMuscleConflict,
} from '../services/muscleBalance';

interface MuscleBalanceCardProps {
  balance: ProgramMuscleBalance;
  sessionConflicts?: SessionMuscleConflict[];
  sessionsPerWeek: number;
  scheduledDays?: DayOfWeek[];
  onApplySuggestedDays?: (days: DayOfWeek[]) => void;
  variant?: 'embedded' | 'section';
  mode?: 'program' | 'weekly_plan';
}

export const MuscleBalanceCard: React.FC<MuscleBalanceCardProps> = ({
  balance,
  sessionConflicts = [],
  sessionsPerWeek,
  scheduledDays,
  onApplySuggestedDays,
  variant = 'section',
  mode = 'program',
}) => {
  if (balance.status === 'empty') return null;

  const isWeeklyPlan = mode === 'weekly_plan';
  const hasProgramOverlap = balance.overlappingGroups.length > 0;
  const hasConsecutivePlannedDays = balance.consecutiveDayPairs.length > 0;
  const hasSessionConflicts = sessionConflicts.length > 0;
  const hasAnyWarning =
    hasProgramOverlap ||
    hasConsecutivePlannedDays ||
    balance.hasHighFlexibleFrequency ||
    hasSessionConflicts;

  const statusLabel = hasSessionConflicts
    ? 'Dias seguidos'
    : hasProgramOverlap
    ? 'Sobreposição'
    : hasConsecutivePlannedDays || balance.hasHighFlexibleFrequency
    ? 'Atenção ao descanso'
    : 'Equilibrado';

  const containerClasses =
    variant === 'section'
      ? 'bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4'
      : 'rounded-[12px] border border-[#C4C6CF]/70 bg-[#FAF9FC] p-4 space-y-3.5';

  const suggestedLabel = balance.suggestedAlternatingDays
    ? balance.suggestedAlternatingDays.map(getDayShort).join(', ')
    : null;

  const latestSessionConflict = sessionConflicts[0];

  return (
    <section className={containerClasses} aria-label="Equilíbrio muscular">
      <div className="flex items-center justify-between gap-2">
        <h3
          className={
            variant === 'section'
              ? 'text-base font-semibold text-[#1A1C1E]'
              : 'text-xs font-semibold uppercase tracking-wide text-[#43474E]'
          }
        >
          Equilíbrio muscular
        </h3>
        <span
          className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
            hasAnyWarning ? 'text-[#904D00]' : 'text-[#006E2D]'
          }`}
        >
          {hasAnyWarning ? (
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{statusLabel}</span>
        </span>
      </div>

      {/* Cobertura por área muscular */}
      <div className="divide-y divide-[#C4C6CF]/40">
        {balance.groups.map((group) => {
          const widthPct = Math.max(
            18,
            Math.round((group.exerciseCount / balance.maxExercisesInGroup) * 100)
          );
          const isLightGroup = !isFatigueMuscleGroup(group.name);
          const countMeta = isWeeklyPlan
            ? `${group.exerciseCount} ex. na semana`
            : balance.totalRoutines > 1
            ? `${group.routineNames.length} ${
                group.routineNames.length === 1 ? 'treino' : 'treinos'
              } · ${group.exerciseCount} ex.`
            : `${group.exerciseCount} ${
                group.exerciseCount === 1 ? 'exercício' : 'exercícios'
              }`;

          return (
            <div
              key={group.name}
              className="py-2 first:pt-0 last:pb-0 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.2fr)_auto_100px] items-center gap-x-3 gap-y-1.5"
            >
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#1A1C1E] truncate">
                  {group.name}
                </p>
                {group.isRepeatedAcrossRoutines && (
                  <p className="text-[11px] text-[#904D00] truncate">
                    {isWeeklyPlan
                      ? `Em dias seguidos (${formatMuscleGroupListPT(group.routineNames)})`
                      : `Em ${formatMuscleGroupListPT(group.routineNames)}`}
                  </p>
                )}
                {!group.isRepeatedAcrossRoutines && isWeeklyPlan && isLightGroup && (
                  <p className="text-[11px] text-[#43474E] truncate">
                    Não gera conflito de descanso
                  </p>
                )}
              </div>

              <span className="text-xs text-[#43474E] tabular-nums whitespace-nowrap text-right">
                {countMeta}
              </span>

              <div
                className="col-span-2 sm:col-span-1 h-1.5 rounded-full bg-[#E9E7EB] overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className={`h-full rounded-full transition-opacity ${
                    group.isRepeatedAcrossRoutines
                      ? 'bg-[#D97706]'
                      : isLightGroup
                      ? 'bg-[#6F7987]'
                      : 'bg-[#006E2D]'
                  }`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Avisos orientativos (não bloqueantes) */}
      {hasAnyWarning ? (
        <div className="rounded-[10px] border border-[#F0D39A] bg-[#FFF8EB] p-3.5 space-y-2 text-xs text-[#783F00] leading-relaxed">
          {hasSessionConflicts && latestSessionConflict && (
            <p>
              <span className="font-semibold">Treinos em dias seguidos:</span>{' '}
              {formatMuscleGroupListPT(latestSessionConflict.overlappingGroups)}{' '}
              {latestSessionConflict.overlappingGroups.length === 1
                ? 'foi trabalhado'
                : 'foram trabalhados'}{' '}
              em {formatDateShortBR(latestSessionConflict.firstDate)} e{' '}
              {formatDateShortBR(latestSessionConflict.secondDate)}. Considere 1 dia
              de descanso ou recuperação ativa antes da próxima sessão.
            </p>
          )}

          {isWeeklyPlan && hasConsecutivePlannedDays && (
            <div className="space-y-1.5">
              {balance.consecutiveDayPairs.map((pair) => (
                <p key={`${pair.from}-${pair.to}`}>
                  <span className="font-semibold">{pair.label}:</span>{' '}
                  {pair.overlappingGroups && pair.overlappingGroups.length > 0
                    ? `fortalecimento em dias seguidos trabalhando ${formatMuscleGroupListPT(
                        pair.overlappingGroups
                      )}. Considere trocar um dos dias por recuperação ativa, mobilidade ou descanso.`
                    : 'dois dias seguidos de fortalecimento. Apesar de focos diferentes, intercalar recuperação ativa ajuda na constância.'}
                </p>
              ))}
            </div>
          )}

          {!isWeeklyPlan && hasProgramOverlap && (
            <p>
              <span className="font-semibold">Sobreposição no programa:</span>{' '}
              {formatMuscleGroupListPT(balance.overlappingGroups.map((g) => g.name))}{' '}
              {balance.overlappingGroups.length === 1 ? 'aparece' : 'aparecem'} em mais
              de um treino. Intercale ao menos 1 dia de descanso entre eles para
              favorecer a recuperação.
            </p>
          )}

          {!isWeeklyPlan && hasConsecutivePlannedDays && scheduledDays && (
            <div className="space-y-2">
              <p>
                <span className="font-semibold">Dias fixos consecutivos:</span>{' '}
                {balance.consecutiveDayPairs.map((p) => p.label).join(', ')} não têm
                intervalo de descanso entre si.
              </p>
              {onApplySuggestedDays &&
                balance.suggestedAlternatingDays &&
                suggestedLabel && (
                  <button
                    type="button"
                    onClick={() =>
                      onApplySuggestedDays(balance.suggestedAlternatingDays!)
                    }
                    className="inline-flex items-center min-h-[36px] text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                  >
                    Sugerir dias alternados ({suggestedLabel})
                  </button>
                )}
            </div>
          )}

          {!isWeeklyPlan && !hasConsecutivePlannedDays && balance.hasHighFlexibleFrequency && (
            <p>
              <span className="font-semibold">Frequência alta ({sessionsPerWeek}x/semana):</span>{' '}
              como a semana tem 7 dias, haverá treinos em dias seguidos. Evite repetir
              o mesmo treino em dois dias consecutivos.
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-[#43474E] leading-relaxed">
          {isWeeklyPlan
            ? 'Nenhuma área de fortalecimento se repete em dias seguidos. Mobilidade, recuperação ativa e descanso estão bem distribuídos.'
            : balance.totalRoutines > 1
            ? 'Nenhuma área muscular se repete entre os treinos selecionados e há intervalo adequado de descanso.'
            : scheduledDays && scheduledDays.length > 0
            ? 'Os dias fixos mantêm descanso entre as sessões deste treino.'
            : 'Com essa frequência semanal, procure manter pelo menos 1 dia de descanso entre os treinos.'}
        </p>
      )}
    </section>
  );
};

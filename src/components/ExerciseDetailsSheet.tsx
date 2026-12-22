import React from 'react';
import { AlertTriangle, Clock, Layers } from 'lucide-react';
import { EXERCISE_MAP, formatQuantityWithUnit } from '../data/exerciseCatalog';
import { useApp } from '../context/AppContext';
import { computeExerciseEvolution, getCurrentWeek } from '../services/selectors';
import { ExerciseIllustration } from './ExerciseIllustration';
import { BottomSheet } from './ui/Primitives';

interface ExerciseDetailsContentProps {
  exerciseId: string;
  currentTargetOverride?: number;
  suggestedSetsOverride?: string;
}

export const ExerciseDetailsContent: React.FC<ExerciseDetailsContentProps> = ({
  exerciseId,
  currentTargetOverride,
  suggestedSetsOverride,
}) => {
  const { db, todayISO } = useApp();
  const exercise = EXERCISE_MAP[exerciseId];
  if (!exercise) return null;

  const currentWeek = getCurrentWeek(db, todayISO);
  const evolution = db.program
    ? computeExerciseEvolution(db, exerciseId, 'all_time', todayISO, currentWeek)
    : null;

  const targetValue =
    currentTargetOverride ?? evolution?.currentTarget ?? exercise.defaultTarget;
  const setsText = suggestedSetsOverride ?? exercise.defaultSets;

  return (
    <div className="space-y-6">
      {/* Start & End Position Illustrations */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/60 p-3 text-center">
          <ExerciseIllustration
            exerciseId={exercise.id}
            pose="start"
            className="w-24 h-24 mx-auto bg-white"
          />
          <p className="text-xs font-medium text-[#43474E] mt-2">Posição inicial</p>
        </div>
        <div className="rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/60 p-3 text-center">
          <ExerciseIllustration
            exerciseId={exercise.id}
            pose="end"
            className="w-24 h-24 mx-auto bg-white"
          />
          <p className="text-xs font-medium text-[#43474E] mt-2">Posição final</p>
        </div>
      </div>

      {/* Current Target, Sets & Rest */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-[12px] bg-[#EEEDF1] p-3.5">
          <p className="text-xs text-[#43474E] font-medium">Meta atual</p>
          <p className="text-base font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
            {formatQuantityWithUnit(exercise.unit, targetValue)}
          </p>
        </div>
        <div className="rounded-[12px] bg-[#F4F3F7] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-[#43474E] font-medium">
            <Layers className="w-3.5 h-3.5" />
            <span>Séries sugeridas</span>
          </div>
          <p className="text-sm font-semibold text-[#1A1C1E] mt-0.5">{setsText}</p>
        </div>
        <div className="rounded-[12px] bg-[#F4F3F7] p-3.5">
          <div className="flex items-center gap-1.5 text-xs text-[#43474E] font-medium">
            <Clock className="w-3.5 h-3.5" />
            <span>Descanso sugerido</span>
          </div>
          <p className="text-sm font-semibold text-[#1A1C1E] mt-0.5">
            {exercise.defaultRest}
          </p>
        </div>
      </div>

      {exercise.isUnilateral && (
        <div className="rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/70 px-3.5 py-2.5 text-xs text-[#1A1C1E]">
          <strong className="font-semibold">Convenção de registro:</strong>{' '}
          {exercise.measurementConvention}.
        </div>
      )}

      {/* Execution Steps */}
      <div>
        <h3 className="text-sm font-semibold text-[#1A1C1E] mb-2.5">
          Como executar
        </h3>
        <ol className="space-y-2">
          {exercise.instructions.map((stepText, idx) => (
            <li key={idx} className="flex items-start gap-2.5 text-sm text-[#1A1C1E]">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#1A1C1E] text-white text-xs font-semibold shrink-0 mt-0.5 tabular-nums">
                {idx + 1}
              </span>
              <span className="leading-relaxed text-[#1A1C1E]/90">{stepText}</span>
            </li>
          ))}
        </ol>
      </div>

      {/* Precautions */}
      <div className="rounded-[12px] bg-[#FEF3C7] border border-[#904D00]/20 p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#2F1500] mb-2">
          <AlertTriangle className="w-4 h-4 text-[#904D00] shrink-0" />
          <span>Cuidados</span>
        </div>
        <ul className="space-y-1.5 text-sm text-[#2F1500]/90">
          {exercise.precautions.map((c, idx) => (
            <li key={idx} className="leading-relaxed">
              • {c}
            </li>
          ))}
        </ul>
      </div>

      {/* Recent Evolution */}
      <div className="pt-2 border-t border-[#C4C6CF]/50">
        <h3 className="text-sm font-semibold text-[#1A1C1E] mb-2">
          Evolução recente
        </h3>
        {evolution && evolution.validLogCount > 0 ? (
          <div className="grid grid-cols-3 gap-2.5 text-center">
            <div className="rounded-[12px] bg-[#F4F3F7] p-3">
              <p className="text-xs text-[#43474E]">Meta inicial</p>
              <p className="text-sm font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                {evolution.initialTarget ?? '—'}
              </p>
            </div>
            <div className="rounded-[12px] bg-[#F4F3F7] p-3">
              <p className="text-xs text-[#43474E]">Média realizada</p>
              <p className="text-sm font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                {evolution.averageActual ?? '—'}
              </p>
            </div>
            <div className="rounded-[12px] bg-[#F4F3F7] p-3">
              <p className="text-xs text-[#43474E]">Registros</p>
              <p className="text-sm font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                {evolution.validLogCount}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[#43474E]">
            Ainda não há registros concluídos para este exercício no seu histórico.
          </p>
        )}
      </div>
    </div>
  );
};

export const ExerciseDetailsSheet: React.FC<{
  exerciseId: string | null;
  currentTargetOverride?: number;
  suggestedSetsOverride?: string;
  onClose: () => void;
}> = ({ exerciseId, currentTargetOverride, suggestedSetsOverride, onClose }) => {
  const ex = exerciseId ? EXERCISE_MAP[exerciseId] : null;
  return (
    <BottomSheet
      open={Boolean(ex)}
      onClose={onClose}
      title={ex?.name ?? ''}
      subtitle={ex ? `${ex.muscleGroup} · ${ex.description}` : undefined}
    >
      {ex && (
        <ExerciseDetailsContent
          exerciseId={ex.id}
          currentTargetOverride={currentTargetOverride}
          suggestedSetsOverride={suggestedSetsOverride}
        />
      )}
    </BottomSheet>
  );
};

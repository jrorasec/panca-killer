import React, { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
} from 'lucide-react';
import { EXERCISE_MAP, formatQuantityWithUnit } from '../data/exerciseCatalog';
import { getRoutineCompactCode } from '../data/individualTemplates';
import { useApp } from '../context/AppContext';
import {
  formatDateMediumBR,
  formatDateShortBR,
  getDayOfWeek,
  getDayShort,
  getWeekDates,
} from '../services/dateService';
import {
  PeriodFilter,
  computeEvolutionIndicators,
  computeExerciseEvolution,
  filterSessionsByPeriod,
  getAllSessionViews,
  getCurrentWeek,
} from '../services/selectors';
import { EvolutionChart } from '../components/EvolutionChart';
import {
  BottomSheet,
  Button,
  EmptyState,
  ExerciseStateLabel,
  QuantityStepper,
  SessionStateLabel,
} from '../components/ui/Primitives';

export const EvolutionScreen: React.FC = () => {
  const { db, todayISO, setActiveTab, saveExerciseQuantity } = useApp();

  const [period, setPeriod] = useState<PeriodFilter>('all_time');
  const currentWeek = useMemo(() => getCurrentWeek(db, todayISO), [db, todayISO]);
  const allViews = useMemo(() => getAllSessionViews(db), [db]);

  const sortedWeeks = useMemo(
    () => [...db.programWeeks].sort((a, b) => a.weekNumber - b.weekNumber),
    [db.programWeeks]
  );

  const [compactWeekIdx, setCompactWeekIdx] = useState<number>(() =>
    Math.max(0, sortedWeeks.length - 1)
  );
  const compactWeek = sortedWeeks[compactWeekIdx] ?? currentWeek;

  const availableExerciseIds = useMemo(() => {
    const ids = new Set<string>();
    db.routineExercises.forEach((re) => ids.add(re.exerciseId));
    db.sessionExercises.forEach((se) => ids.add(se.exerciseId));
    return Array.from(ids);
  }, [db.routineExercises, db.sessionExercises]);

  const [selectedExerciseId, setSelectedExerciseId] = useState<string>(
    () => availableExerciseIds[0] ?? 'agachamento'
  );

  const effectiveExerciseId = availableExerciseIds.includes(selectedExerciseId)
    ? selectedExerciseId
    : availableExerciseIds[0] ?? 'agachamento';

  const periodViews = useMemo(
    () => filterSessionsByPeriod(allViews, period, todayISO, currentWeek),
    [allViews, currentWeek, period, todayISO]
  );

  const indicators = useMemo(
    () => computeEvolutionIndicators(periodViews, todayISO, currentWeek),
    [currentWeek, periodViews, todayISO]
  );

  const exerciseEvolution = useMemo(
    () =>
      computeExerciseEvolution(
        db,
        effectiveExerciseId,
        period,
        todayISO,
        currentWeek
      ),
    [currentWeek, db, effectiveExerciseId, period, todayISO]
  );

  const historyViews = useMemo(
    () =>
      [...periodViews]
        .filter(
          (v) =>
            v.session.scheduledDate <= todayISO ||
            v.derivedStatus === 'completed' ||
            v.positiveLoggedCount > 0
        )
        .sort((a, b) =>
          b.session.scheduledDate.localeCompare(a.session.scheduledDate)
        ),
    [periodViews, todayISO]
  );

  const [inspectSessionId, setInspectSessionId] = useState<string | null>(null);
  const inspectedView = useMemo(
    () => allViews.find((v) => v.session.id === inspectSessionId) ?? null,
    [allViews, inspectSessionId]
  );

  const [editingLogItem, setEditingLogItem] = useState<{
    sessionExerciseId: string;
    exerciseName: string;
    target: number;
    unit: 'reps' | 'seconds';
    value: number;
  } | null>(null);

  const hasAnyLogsOrElapsed =
    db.exerciseLogs.length > 0 || indicators.plannedElapsedWorkouts > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#43474E]">
            Indicadores calculados a partir dos seus registros reais
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1A1C1E] mt-0.5 tracking-tight">
            Evolução
          </h1>
        </div>

        <div
          role="group"
          aria-label="Filtro de período"
          className="flex w-full sm:w-auto sm:inline-flex items-center gap-1 p-1 bg-[#EEEDF1] rounded-[12px]"
        >
          {(
            [
              { id: 'this_week', label: 'Esta semana', shortLabel: 'Semana' },
              {
                id: 'last_4_weeks',
                label: 'Últimas 4 semanas',
                shortLabel: '4 semanas',
              },
              { id: 'all_time', label: 'Todo o período', shortLabel: 'Tudo' },
            ] as const
          ).map((opt) => {
            const active = period === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={active}
                onClick={() => setPeriod(opt.id)}
                className={`flex-1 sm:flex-none min-w-0 min-h-[40px] px-2 sm:px-3 rounded-[8px] text-xs font-medium transition-colors duration-[120ms] whitespace-nowrap text-center cursor-pointer ${
                  active
                    ? 'bg-white text-blue-600 shadow-sm font-semibold'
                    : 'text-[#43474E] hover:text-[#1A1C1E]'
                }`}
              >
                <span className="sm:hidden">{opt.shortLabel}</span>
                <span className="hidden sm:inline">{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {!hasAnyLogsOrElapsed ? (
        <EmptyState
          title="Nenhum registro histórico disponível ainda"
          description="Assim que você registrar seus primeiros exercícios ou concluir uma sessão, seus indicadores de regularidade e evolução aparecerão aqui."
          actionLabel="Ir para o treino de hoje"
          onAction={() => setActiveTab('hoje')}
        />
      ) : (
        <>
          <section
            aria-label="Resumo de indicadores"
            className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
          >
            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-4 sm:p-5">
              <p className="text-xs text-[#43474E]">Treinos concluídos</p>
              <p className="text-2xl font-bold text-[#1A1C1E] mt-1 tabular-nums">
                {indicators.completedWorkouts}
                <span className="text-sm font-normal text-[#43474E]">
                  {' '}
                  / {indicators.plannedElapsedWorkouts}
                </span>
              </p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-4 sm:p-5">
              <p className="text-xs text-[#43474E]">Regularidade</p>
              <p className="text-2xl font-bold text-[#1A1C1E] mt-1 tabular-nums">
                {indicators.regularityPercent !== null
                  ? `${indicators.regularityPercent}%`
                  : 'Sem dados'}
              </p>
              <p className="text-[11px] text-[#74777F] mt-0.5">
                Exclui dias de descanso e sessões futuras
              </p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-4 sm:p-5">
              <p className="text-xs text-[#43474E]">Cumprimento de metas</p>
              <p className="text-2xl font-bold text-[#006E2D] mt-1 tabular-nums">
                {indicators.goalCompletionPercent !== null
                  ? `${indicators.goalCompletionPercent}%`
                  : 'Sem dados'}
              </p>
              <p className="text-[11px] text-[#74777F] mt-0.5 tabular-nums">
                {indicators.plannedElapsedTargetsCount > 0
                  ? `${indicators.targetsMetCount} de ${indicators.plannedElapsedTargetsCount} metas`
                  : 'Sem metas decorridas'}
              </p>
            </div>

            <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-4 sm:p-5">
              <p className="text-xs text-[#43474E]">Semana do programa</p>
              <p className="text-2xl font-bold text-[#1A1C1E] mt-1 tabular-nums">
                {indicators.currentWeekNumber
                  ? `Semana ${indicators.currentWeekNumber}`
                  : '—'}
              </p>
            </div>
          </section>

          {compactWeek && (
            <section className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#1A1C1E]">
                    Regularidade semanal · Semana {compactWeek.weekNumber}
                  </h2>
                  <p className="text-xs text-[#43474E] tabular-nums">
                    {formatDateShortBR(compactWeek.startDate)} –{' '}
                    {formatDateShortBR(compactWeek.endDate)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={compactWeekIdx <= 0}
                    onClick={() => setCompactWeekIdx((i) => Math.max(0, i - 1))}
                    aria-label="Semana anterior"
                    className="min-h-[40px] min-w-[40px] rounded-[10px] border border-[#C4C6CF] flex items-center justify-center hover:bg-[#F4F3F7] disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={compactWeekIdx >= sortedWeeks.length - 1}
                    onClick={() =>
                      setCompactWeekIdx((i) =>
                        Math.min(sortedWeeks.length - 1, i + 1)
                      )
                    }
                    aria-label="Próxima semana"
                    className="min-h-[40px] min-w-[40px] rounded-[10px] border border-[#C4C6CF] flex items-center justify-center hover:bg-[#F4F3F7] disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
                {getWeekDates(compactWeek.startDate).map((dISO) => {
                  const view = allViews.find(
                    (v) => v.session.scheduledDate === dISO
                  );
                  const shortDay = getDayShort(getDayOfWeek(dISO));

                  const tone = !view
                    ? 'bg-[#F4F3F7] text-[#74777F]'
                    : view.derivedStatus === 'completed'
                    ? 'bg-[#DCFCE7] text-[#006E2D] border-[#006E2D]/25'
                    : view.derivedStatus === 'partial'
                    ? 'bg-[#FEF3C7] text-[#904D00] border-[#904D00]/25'
                    : view.derivedStatus === 'missed'
                    ? 'bg-[#FEE2E2] text-[#BF0715] border-[#BF0715]/25'
                    : 'bg-[#F4F3F7] text-[#1A1C1E] border-[#C4C6CF]/70';

                  return (
                    <div
                      key={dISO}
                      className={`rounded-[10px] border border-transparent p-2 text-center ${tone}`}
                    >
                      <div className="text-[11px] font-semibold">{shortDay}</div>
                      <div className="text-[10px] tabular-nums opacity-80">
                        {formatDateShortBR(dISO)}
                      </div>
                      <div className="text-[11px] font-bold mt-1">
                        {view ? getRoutineCompactCode(view.routine) : '—'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className="lg:col-span-7 bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#1A1C1E]">
                    Evolução por exercício
                  </h2>
                  <p className="text-xs text-[#43474E]">
                    Indicadores calculados na unidade própria do exercício (sem somar
                    segundos com repetições)
                  </p>
                </div>

                <select
                  aria-label="Selecionar exercício"
                  value={effectiveExerciseId}
                  onChange={(e) => setSelectedExerciseId(e.target.value)}
                  className="min-h-[44px] px-3.5 rounded-[10px] border border-[#C4C6CF] bg-[#F4F3F7] text-sm font-medium text-[#1A1C1E] focus:outline-none focus:border-blue-500"
                >
                  {availableExerciseIds.map((exId) => (
                    <option key={exId} value={exId}>
                      {EXERCISE_MAP[exId]?.name ?? exId}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                  <p className="text-xs text-[#43474E]">Meta inicial</p>
                  <p className="text-base font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                    {exerciseEvolution.initialTarget !== null
                      ? formatQuantityWithUnit(
                          exerciseEvolution.unit,
                          exerciseEvolution.initialTarget
                        )
                      : '—'}
                  </p>
                </div>

                <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                  <p className="text-xs text-[#43474E]">Meta atual</p>
                  <p className="text-base font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                    {exerciseEvolution.currentTarget !== null
                      ? formatQuantityWithUnit(
                          exerciseEvolution.unit,
                          exerciseEvolution.currentTarget
                        )
                      : '—'}
                  </p>
                </div>

                <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                  <p className="text-xs text-[#43474E]">Evolução da meta</p>
                  <p className="text-base font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                    {exerciseEvolution.targetDelta !== null
                      ? `${exerciseEvolution.targetDelta >= 0 ? '+' : ''}${
                          exerciseEvolution.targetDelta
                        }`
                      : '—'}
                    {exerciseEvolution.targetEvolutionPercent !== null
                      ? ` (${
                          exerciseEvolution.targetEvolutionPercent >= 0 ? '+' : ''
                        }${exerciseEvolution.targetEvolutionPercent}%)`
                      : ''}
                  </p>
                  <p className="text-[10px] text-[#74777F]">
                    Variação da meta planejada
                  </p>
                </div>

                <div className="rounded-[12px] bg-[#F4F3F7] p-3">
                  <p className="text-xs text-[#43474E]">Média realizada</p>
                  <p className="text-base font-bold text-[#1A1C1E] mt-0.5 tabular-nums">
                    {exerciseEvolution.averageActual !== null
                      ? `${exerciseEvolution.averageActual} ${
                          exerciseEvolution.unit === 'seconds' ? 'seg' : 'reps'
                        }`
                      : 'Sem dados'}
                  </p>
                  <p className="text-[10px] text-[#74777F] tabular-nums">
                    Volume: {exerciseEvolution.totalVolume}{' '}
                    {exerciseEvolution.unit === 'seconds' ? 'seg' : 'reps'}
                  </p>
                </div>
              </div>

              <EvolutionChart
                series={exerciseEvolution.weeklySeries}
                unit={exerciseEvolution.unit}
              />
            </section>

            <section className="lg:col-span-5 bg-white rounded-[16px] border border-[#C4C6CF]/70 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-semibold text-[#1A1C1E]">
                  Histórico de sessões
                </h2>
                <p className="text-xs text-[#43474E]">
                  Ordem cronológica decrescente · Toque para consultar ou corrigir
                  registros
                </p>
              </div>

              {historyViews.length === 0 ? (
                <p className="text-sm text-[#43474E] py-4">
                  Nenhuma sessão encontrada neste filtro de período.
                </p>
              ) : (
                <ul className="divide-y divide-[#C4C6CF]/40">
                  {historyViews.map((v) => (
                    <li key={v.session.id} className="py-3">
                      <button
                        type="button"
                        onClick={() => setInspectSessionId(v.session.id)}
                        className="w-full text-left flex items-center justify-between gap-3 rounded-[10px] p-2 -mx-2 hover:bg-[#F4F3F7] transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1A1C1E]">
                            {v.routine.name} ·{' '}
                            <span className="font-normal text-[#43474E]">
                              {formatDateMediumBR(v.session.scheduledDate)}
                            </span>
                          </p>
                          <p className="text-xs text-[#43474E] mt-0.5 tabular-nums">
                            Semana {v.week.weekNumber} · {v.positiveLoggedCount} de{' '}
                            {v.activeCount} exercícios registrados
                          </p>
                        </div>
                        <SessionStateLabel status={v.derivedStatus} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}

      <BottomSheet
        open={Boolean(inspectedView)}
        onClose={() => setInspectSessionId(null)}
        title={
          inspectedView
            ? `${inspectedView.routine.name} · ${formatDateMediumBR(
                inspectedView.session.scheduledDate
              )}`
            : ''
        }
        subtitle={
          inspectedView
            ? `Semana ${inspectedView.week.weekNumber} · Correções atualizam indicadores sem alterar progressões já confirmadas`
            : undefined
        }
      >
        {inspectedView && (
          <div className="space-y-4">
            <ul className="divide-y divide-[#C4C6CF]/40">
              {inspectedView.exercises.map((item) => (
                <li
                  key={item.sessionExercise.id}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#1A1C1E]">
                      {item.exerciseName}
                    </p>
                    <p className="text-xs text-[#43474E] tabular-nums">
                      Meta na data:{' '}
                      {formatQuantityWithUnit(
                        item.sessionExercise.unitSnapshot,
                        item.sessionExercise.targetSnapshot
                      )}{' '}
                      · Realizado:{' '}
                      <strong className="text-[#1A1C1E]">
                        {item.log
                          ? formatQuantityWithUnit(
                              item.sessionExercise.unitSnapshot,
                              item.log.actualQuantity
                            )
                          : 'Não registrado'}
                      </strong>
                    </p>
                    <div className="mt-1">
                      <ExerciseStateLabel status={item.exerciseStatus} />
                    </div>
                  </div>

                  {item.sessionExercise.status !== 'suspended' && (
                    <Button
                      variant="secondary"
                      onClick={() =>
                        setEditingLogItem({
                          sessionExerciseId: item.sessionExercise.id,
                          exerciseName: item.exerciseName,
                          target: item.sessionExercise.targetSnapshot,
                          unit: item.sessionExercise.unitSnapshot,
                          value: item.log
                            ? item.log.actualQuantity
                            : item.sessionExercise.targetSnapshot,
                        })
                      }
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Corrigir</span>
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </BottomSheet>

      <BottomSheet
        open={Boolean(editingLogItem)}
        onClose={() => setEditingLogItem(null)}
        title={`Corrigir ${editingLogItem?.exerciseName ?? ''}`}
        subtitle={
          editingLogItem
            ? `Meta prevista na sessão: ${formatQuantityWithUnit(
                editingLogItem.unit,
                editingLogItem.target
              )}`
            : undefined
        }
      >
        {editingLogItem && (
          <div className="space-y-5">
            <QuantityStepper
              value={editingLogItem.value}
              min={0}
              max={999}
              step={1}
              unitLabel={
                editingLogItem.unit === 'seconds' ? 'segundos' : 'repetições'
              }
              onChange={(val) =>
                setEditingLogItem((prev) =>
                  prev ? { ...prev, value: val } : null
                )
              }
            />
            <div className="flex flex-col-reverse sm:flex-row gap-2.5">
              <Button
                variant="secondary"
                fullWidth
                onClick={() => setEditingLogItem(null)}
              >
                Cancelar
              </Button>
              <Button
                fullWidth
                onClick={() => {
                  saveExerciseQuantity(
                    editingLogItem.sessionExerciseId,
                    editingLogItem.value
                  );
                  setEditingLogItem(null);
                }}
              >
                Salvar correção
              </Button>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};

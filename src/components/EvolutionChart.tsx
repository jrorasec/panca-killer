import React from 'react';
import { ExerciseEvolutionSeriesPoint } from '../services/selectors';

interface EvolutionChartProps {
  series: ExerciseEvolutionSeriesPoint[];
  unit: 'reps' | 'seconds';
}

export const EvolutionChart: React.FC<EvolutionChartProps> = ({ series, unit }) => {
  const hasAnyLogs = series.some((pt) => pt.averageActual !== null);

  if (series.length === 0 || !hasAnyLogs) {
    return (
      <div className="rounded-[12px] bg-[#F4F3F7] border border-[#C4C6CF]/60 p-6 text-center">
        <p className="text-sm font-medium text-[#1A1C1E]">
          Sem registros suficientes no período selecionado
        </p>
        <p className="text-xs text-[#43474E] mt-1">
          Registre suas execuções na aba Hoje para visualizar a comparação entre meta
          prevista e média realizada.
        </p>
      </div>
    );
  }

  const width = 560;
  const height = 220;
  const padLeft = 44;
  const padRight = 24;
  const padTop = 20;
  const padBottom = 36;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const allValues: number[] = [];
  for (const pt of series) {
    if (pt.target !== null) allValues.push(pt.target);
    if (pt.averageActual !== null) allValues.push(pt.averageActual);
  }

  const minVal = Math.max(0, Math.floor(Math.min(...allValues) * 0.75));
  const maxVal = Math.max(minVal + 4, Math.ceil(Math.max(...allValues) * 1.15));

  const xForIndex = (idx: number) => {
    if (series.length === 1) return padLeft + plotW / 2;
    return padLeft + (idx / (series.length - 1)) * plotW;
  };

  const yForValue = (val: number) => {
    const ratio = (val - minVal) / (maxVal - minVal);
    return padTop + plotH - ratio * plotH;
  };

  const targetPoints = series
    .map((pt, idx) =>
      pt.target !== null ? `${xForIndex(idx)},${yForValue(pt.target)}` : null
    )
    .filter((s): s is string => s !== null);

  const actualPoints = series
    .map((pt, idx) =>
      pt.averageActual !== null
        ? `${xForIndex(idx)},${yForValue(pt.averageActual)}`
        : null
    )
    .filter((s): s is string => s !== null);

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];
  const unitShort = unit === 'seconds' ? 's' : 'reps';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5 text-[#1A1C1E] font-medium">
            <span className="w-4 h-0.5 bg-[#43474E] inline-block" />
            <span>Meta prevista ({unitShort})</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#1A1C1E] font-medium">
            <span className="w-4 h-0.5 bg-[#E05A47] inline-block" />
            <span>Média realizada ({unitShort})</span>
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto min-w-[320px]"
          role="img"
          aria-label="Gráfico de evolução semanal comparando meta prevista e média realizada"
        >
          {yTicks.map((tick) => {
            const y = yForValue(tick);
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E9E7EB"
                  strokeDasharray="3 3"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#43474E] text-[11px]"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {targetPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="#43474E"
              strokeWidth="2.5"
              strokeDasharray="5 4"
              points={targetPoints.join(' ')}
            />
          )}

          {actualPoints.length > 1 && (
            <polyline
              fill="none"
              stroke="#E05A47"
              strokeWidth="2.8"
              points={actualPoints.join(' ')}
            />
          )}

          {series.map((pt, idx) => {
            const cx = xForIndex(idx);
            return (
              <g key={pt.weekNumber}>
                {pt.target !== null && (
                  <circle
                    cx={cx}
                    cy={yForValue(pt.target)}
                    r="4.5"
                    fill="#FFFFFF"
                    stroke="#43474E"
                    strokeWidth="2.2"
                  />
                )}
                {pt.averageActual !== null && (
                  <circle
                    cx={cx}
                    cy={yForValue(pt.averageActual)}
                    r="5"
                    fill="#E05A47"
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                  />
                )}
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  className="fill-[#43474E] text-[11px] font-medium"
                >
                  {pt.weekLabel}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

import React, { useEffect } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CalendarClock,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Minus,
  Plus,
  Undo2,
  X,
  XCircle,
} from 'lucide-react';
import { ALL_DAYS } from '../../services/dateService';
import {
  DayOfWeek,
  ExerciseSessionStatus,
  SessionStatus,
} from '../../types/domain';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  fullWidth = false,
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-[10px] font-semibold text-sm transition-colors duration-[120ms] ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary: 'bg-blue-500 text-white hover:bg-blue-600 active:bg-blue-700',
    accent: 'bg-[#E05A47] text-[#1E1E1E] hover:bg-[#D24E3B] font-semibold',
    secondary:
      'bg-white text-[#1A1C1E] border border-[#C4C6CF] hover:bg-[#F4F3F7] active:bg-[#EEEDF1]',
    ghost: 'bg-transparent text-blue-600 hover:bg-blue-50',
    danger: 'bg-[#BF0715] text-white hover:bg-[#9D0611]',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${fullWidth ? 'w-full min-w-0' : 'shrink-0'} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

export const ProgressBar: React.FC<{
  value: number;
  label?: string;
}> = ({ value, label }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className="w-full">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={clamped}
        aria-label={label ?? 'Progresso'}
        className="h-2.5 w-full rounded-full bg-[#E9E7EB] overflow-hidden"
      >
        <div
          className="h-full rounded-full bg-[#E05A47] transition-[width] duration-200 ease-out"
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
};

export const ExerciseStateLabel: React.FC<{ status: ExerciseSessionStatus }> = ({
  status,
}) => {
  const map: Record<
    ExerciseSessionStatus,
    { label: string; icon: React.ReactNode; color: string }
  > = {
    unrecorded: {
      label: 'Não registrado',
      icon: <Circle className="w-4 h-4 shrink-0" />,
      color: 'text-[#43474E]',
    },
    below_target: {
      label: 'Abaixo da meta',
      icon: <Check className="w-4 h-4 shrink-0" />,
      color: 'text-[#904D00]',
    },
    target_met: {
      label: 'Meta atingida',
      icon: <CheckCircle2 className="w-4 h-4 shrink-0" />,
      color: 'text-[#006E2D]',
    },
    target_exceeded: {
      label: 'Meta superada',
      icon: <ArrowUpRight className="w-4 h-4 shrink-0" />,
      color: 'text-[#006E2D]',
    },
    not_done: {
      label: 'Não realizado',
      icon: <XCircle className="w-4 h-4 shrink-0" />,
      color: 'text-[#BF0715]',
    },
    suspended: {
      label: 'Suspenso',
      icon: <Ban className="w-4 h-4 shrink-0" />,
      color: 'text-[#BF0715]',
    },
  };

  const info = map[status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${info.color}`}>
      {info.icon}
      <span>{info.label}</span>
    </span>
  );
};

export const SessionStateLabel: React.FC<{
  status: SessionStatus | 'rest';
}> = ({ status }) => {
  const map: Record<
    SessionStatus | 'rest',
    { label: string; icon?: React.ReactNode; color: string; bg: string }
  > = {
    scheduled: {
      label: 'Previsto',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
      color: 'text-[#1A1C1E]',
      bg: 'bg-[#EEEDF1]',
    },
    in_progress: {
      label: 'Em andamento',
      icon: <Clock className="w-3.5 h-3.5 shrink-0" />,
      color: 'text-[#1A1C1E]',
      bg: 'bg-[#EEEDF1]',
    },
    partial: {
      label: 'Parcialmente realizado',
      icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />,
      color: 'text-[#904D00]',
      bg: 'bg-[#FEF3C7]',
    },
    completed: {
      label: 'Concluído',
      icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />,
      color: 'text-[#006E2D]',
      bg: 'bg-[#DCFCE7]',
    },
    missed: {
      label: 'Não realizado',
      icon: <XCircle className="w-3.5 h-3.5 shrink-0" />,
      color: 'text-[#BF0715]',
      bg: 'bg-[#FEE2E2]',
    },
    rescheduled: {
      label: 'Reagendado',
      icon: <CalendarClock className="w-3.5 h-3.5 shrink-0" />,
      color: 'text-[#410100]',
      bg: 'bg-[#FFDAD4]',
    },
    rest: {
      label: 'Descanso',
      color: 'text-[#43474E]',
      bg: 'bg-[#EEEDF1]',
    },
  };

  const info = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[6px] text-xs font-medium ${info.color} ${info.bg}`}
    >
      {info.icon}
      <span>{info.label}</span>
    </span>
  );
};

export const StepIndicator: React.FC<{
  currentStep: number;
  totalSteps: number;
  labels: string[];
}> = ({ currentStep, totalSteps, labels }) => {
  return (
    <nav aria-label="Progresso da configuração" className="w-full">
      <div className="flex items-center justify-between text-xs text-[#43474E] mb-2">
        <span className="font-semibold text-[#1A1C1E]">
          Etapa {currentStep} de {totalSteps}
        </span>
        <span>{labels[currentStep - 1]}</span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {Array.from({ length: totalSteps }, (_, idx) => {
          const stepNum = idx + 1;
          const active = stepNum <= currentStep;
          return (
            <div
              key={stepNum}
              className={`h-1.5 rounded-full transition-colors duration-[120ms] ease-out ${
                active ? 'bg-[#1A1C1E]' : 'bg-[#E9E7EB]'
              }`}
            />
          );
        })}
      </div>
    </nav>
  );
};

export const DaySelector: React.FC<{
  selectedDays: DayOfWeek[];
  onToggleDay: (day: DayOfWeek) => void;
}> = ({ selectedDays, onToggleDay }) => {
  return (
    <div className="flex flex-col gap-2">
      {ALL_DAYS.map((day) => {
        const selected = selectedDays.includes(day.id);
        return (
          <button
            key={day.id}
            type="button"
            onClick={() => onToggleDay(day.id)}
            aria-pressed={selected}
            className={`w-full min-h-[48px] px-4 py-3 rounded-[12px] border flex items-center justify-between gap-4 text-left transition-colors duration-[120ms] ease-out cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
              selected
                ? 'bg-blue-50 text-blue-800 border-blue-300'
                : 'bg-white text-[#1A1C1E] border-[#C4C6CF]/80 hover:bg-[#F4F3F7]'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <span
                aria-hidden="true"
                className={`w-4.5 h-4.5 rounded-[5px] border flex items-center justify-center shrink-0 transition-colors duration-[120ms] ${
                  selected
                    ? 'bg-blue-500 border-blue-500 text-white'
                    : 'bg-white border-[#C4C6CF]'
                }`}
              >
                {selected && <Check className="w-3 h-3" strokeWidth={3} />}
              </span>
              <span className="text-sm font-semibold truncate">{day.label}</span>
            </span>
            <span
              className={`text-xs shrink-0 ${
                selected ? 'text-blue-600 font-semibold' : 'text-[#43474E] font-medium'
              }`}
            >
              {selected ? 'Treino' : 'Descanso'}
            </span>
          </button>
        );
      })}
    </div>
  );
};

export const QuantityStepper: React.FC<{
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unitLabel: string;
  inputId?: string;
}> = ({ value, onChange, min = 0, max = 999, step = 1, unitLabel, inputId }) => {
  const handleInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/[^\d]/g, '');
    if (raw === '') {
      onChange(min);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (!Number.isNaN(parsed)) {
      onChange(Math.max(min, Math.min(max, parsed)));
    }
  };

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        aria-label={`Diminuir ${unitLabel}`}
        className="min-h-[48px] min-w-[48px] rounded-[10px] border border-[#C4C6CF] bg-white hover:bg-[#F4F3F7] disabled:opacity-40 flex items-center justify-center text-[#1A1C1E] cursor-pointer"
      >
        <Minus className="w-5 h-5" />
      </button>

      <div className="flex-1 flex items-center justify-center gap-2 bg-[#F4F3F7] border border-[#C4C6CF] rounded-[10px] px-3 min-h-[48px]">
        <input
          id={inputId}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          value={value}
          onChange={handleInput}
          aria-label={`Quantidade em ${unitLabel}`}
          className="w-16 text-center text-xl font-bold font-mono-num bg-transparent text-[#1A1C1E] focus:outline-none"
        />
        <span className="text-sm text-[#43474E]">{unitLabel}</span>
      </div>

      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        aria-label={`Aumentar ${unitLabel}`}
        className="min-h-[48px] min-w-[48px] rounded-[10px] border border-[#C4C6CF] bg-white hover:bg-[#F4F3F7] disabled:opacity-40 flex items-center justify-center text-[#1A1C1E] cursor-pointer"
      >
        <Plus className="w-5 h-5" />
      </button>
    </div>
  );
};

export const BottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheet-title"
    >
      <div
        className="fixed inset-0 bg-[#1A1C1E]/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full sm:max-w-lg max-h-[90vh] bg-white rounded-t-[24px] sm:rounded-[16px] border border-[#C4C6CF]/70 shadow-lg flex flex-col overflow-hidden">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1.5 rounded-full bg-[#C4C6CF]" />
        </div>
        <div className="flex items-start justify-between gap-4 px-5 pt-3 pb-4 border-b border-[#C4C6CF]/50">
          <div className="min-w-0">
            <h2
              id="sheet-title"
              className="text-lg font-semibold text-[#1A1C1E] leading-snug"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-sm text-[#43474E] mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 rounded-[10px] flex items-center justify-center text-[#43474E] hover:bg-[#F4F3F7] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
};

export const ConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = false,
  onConfirm,
  onCancel,
}) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-title"
      aria-describedby="confirm-desc"
    >
      <div
        className="fixed inset-0 bg-[#1A1C1E]/40 backdrop-blur-[2px]"
        onClick={onCancel}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-md bg-white rounded-[16px] p-6 shadow-lg border border-[#C4C6CF]">
        <h2 id="confirm-title" className="text-lg font-semibold text-[#1A1C1E]">
          {title}
        </h2>
        <p id="confirm-desc" className="text-sm text-[#43474E] mt-2 leading-relaxed">
          {description}
        </p>
        <div className="flex flex-col-reverse sm:flex-row gap-2.5 mt-6">
          <Button variant="secondary" fullWidth onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            fullWidth
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

export const ToastBanner: React.FC<{
  message: string;
  tone: 'success' | 'info' | 'warning' | 'error';
  undoLabel?: string;
  onUndo?: () => void;
  onDismiss: () => void;
}> = ({ message, tone, undoLabel, onUndo, onDismiss }) => {
  useEffect(() => {
    const timer = window.setTimeout(onDismiss, onUndo ? 6000 : 4000);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss, onUndo]);

  const toneStyle: Record<typeof tone, string> = {
    success: 'bg-[#1A1C1E] text-white',
    info: 'bg-[#1A1C1E] text-white',
    warning: 'bg-[#904D00] text-white',
    error: 'bg-[#BF0715] text-white',
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 md:bottom-6 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-40"
    >
      <div
        className={`flex items-center justify-between gap-3 px-4 py-3 rounded-[12px] shadow-md ${toneStyle[tone]}`}
      >
        <p className="text-sm font-medium leading-snug">{message}</p>
        <div className="flex items-center gap-1 shrink-0">
          {onUndo && (
            <button
              type="button"
              onClick={() => {
                onUndo();
                onDismiss();
              }}
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-[8px] bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{undoLabel ?? 'Desfazer'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar aviso"
            className="min-h-[36px] min-w-[36px] rounded-[8px] hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ title, description, actionLabel, onAction }) => (
  <div className="bg-white rounded-[16px] border border-[#C4C6CF]/70 p-8 text-center max-w-lg mx-auto">
    <h3 className="text-base font-semibold text-[#1A1C1E]">{title}</h3>
    <p className="text-sm text-[#43474E] mt-1.5 leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <div className="mt-5">
        <Button fullWidth onClick={onAction}>{actionLabel}</Button>
      </div>
    )}
  </div>
);

export const ErrorNotice: React.FC<{
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ message, actionLabel, onAction }) => (
  <div
    role="alert"
    className="bg-[#FEE2E2] border border-[#BF0715]/25 rounded-[12px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
  >
    <div className="flex items-start gap-2.5 text-[#410002]">
      <AlertCircle className="w-5 h-5 shrink-0 mt-0.5 text-[#BF0715]" />
      <p className="text-sm">{message}</p>
    </div>
    {actionLabel && onAction && (
      <Button variant="secondary" className="w-full sm:w-auto" onClick={onAction}>
        {actionLabel}
      </Button>
    )}
  </div>
);

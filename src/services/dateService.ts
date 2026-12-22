import { DayOfWeek } from '../types/domain';

export const APP_TIMEZONE = 'America/Sao_Paulo';

export const ALL_DAYS: { id: DayOfWeek; short: string; label: string; isoIndex: number }[] = [
  { id: 'mon', short: 'Seg', label: 'Segunda-feira', isoIndex: 1 },
  { id: 'tue', short: 'Ter', label: 'Terça-feira', isoIndex: 2 },
  { id: 'wed', short: 'Qua', label: 'Quarta-feira', isoIndex: 3 },
  { id: 'thu', short: 'Qui', label: 'Quinta-feira', isoIndex: 4 },
  { id: 'fri', short: 'Sex', label: 'Sexta-feira', isoIndex: 5 },
  { id: 'sat', short: 'Sáb', label: 'Sábado', isoIndex: 6 },
  { id: 'sun', short: 'Dom', label: 'Domingo', isoIndex: 7 },
];

export const DEFAULT_AVAILABLE_DAYS: DayOfWeek[] = ['mon', 'wed', 'fri'];

export function getRealTodayISO(): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date());
}

export function getTodayISO(simulatedDateOverride: string | null): string {
  if (simulatedDateOverride && /^\d{4}-\d{2}-\d{2}$/.test(simulatedDateOverride)) {
    return simulatedDateOverride;
  }
  return getRealTodayISO();
}

export function parseISODateUTC(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
}

export function formatISODateUTC(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(dateISO: string, days: number): string {
  const dt = parseISODateUTC(dateISO);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatISODateUTC(dt);
}

export function diffDays(fromISO: string, toISO: string): number {
  const from = parseISODateUTC(fromISO).getTime();
  const to = parseISODateUTC(toISO).getTime();
  return Math.round((to - from) / (24 * 60 * 60 * 1000));
}

export function getDayOfWeek(dateISO: string): DayOfWeek {
  const utcDay = parseISODateUTC(dateISO).getUTCDay(); // 0=Sun, 1=Mon...
  const map: Record<number, DayOfWeek> = {
    0: 'sun',
    1: 'mon',
    2: 'tue',
    3: 'wed',
    4: 'thu',
    5: 'fri',
    6: 'sat',
  };
  return map[utcDay];
}

export function getDayIsoIndex(day: DayOfWeek): number {
  const found = ALL_DAYS.find((d) => d.id === day);
  return found ? found.isoIndex : 1;
}

export function getWeekBounds(dateISO: string): { startDate: string; endDate: string } {
  const day = getDayOfWeek(dateISO);
  const isoIndex = getDayIsoIndex(day); // 1=Mon .. 7=Sun
  const startDate = addDays(dateISO, -(isoIndex - 1));
  const endDate = addDays(startDate, 6);
  return { startDate, endDate };
}

export function getWeekDates(startDateISO: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(startDateISO, i));
}

export function formatDateLongBR(dateISO: string): string {
  const dt = parseISODateUTC(dateISO);
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(dt);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function formatDateShortBR(dateISO: string): string {
  const dt = parseISODateUTC(dateISO);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: '2-digit',
    month: '2-digit',
  }).format(dt);
}

export function formatDateMediumBR(dateISO: string): string {
  const dt = parseISODateUTC(dateISO);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
  }).format(dt);
}

export function getDayLabel(day: DayOfWeek): string {
  return ALL_DAYS.find((d) => d.id === day)?.label ?? day;
}

export function getDayShort(day: DayOfWeek): string {
  return ALL_DAYS.find((d) => d.id === day)?.short ?? day;
}

export function hasConsecutiveDays(days: DayOfWeek[]): boolean {
  if (days.length <= 1) return false;
  const indices = days.map(getDayIsoIndex).sort((a, b) => a - b);
  for (let i = 0; i < indices.length - 1; i++) {
    if (indices[i + 1] - indices[i] === 1) return true;
  }
  // Check Sunday (7) + Monday (1) wrap-around
  if (indices.includes(1) && indices.includes(7)) return true;
  return false;
}

export function hasConsecutiveDates(datesISO: string[]): boolean {
  if (datesISO.length <= 1) return false;
  const sorted = [...datesISO].sort();
  for (let i = 0; i < sorted.length - 1; i++) {
    if (diffDays(sorted[i], sorted[i + 1]) === 1) return true;
  }
  return false;
}

export function getTimestampNow(): string {
  return new Date().toISOString();
}

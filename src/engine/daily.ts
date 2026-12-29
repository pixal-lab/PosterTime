/**
 * Utilidades puras del Modo Diario (V1.0).
 * Todas las fechas se manejan como texto `YYYY-MM-DD` en la zona horaria local
 * del jugador, igual que otros juegos diarios (el reto cambia a medianoche local).
 */

/** Fecha del reto #1. Cambiarla reinicia la numeración pública de los retos. */
export const DAILY_EPOCH = '2026-12-29';

const MS_PER_DAY = 86_400_000;
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function isValidDateIso(dateIso: string): boolean {
  if (!ISO_DATE_PATTERN.test(dateIso)) return false;
  const parsed = new Date(`${dateIso}T00:00:00Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === dateIso
  );
}

function isoToUtcMs(dateIso: string): number {
  if (!isValidDateIso(dateIso)) {
    throw new RangeError(`Fecha inválida para el Modo Diario: "${dateIso}".`);
  }
  return Date.UTC(
    Number(dateIso.slice(0, 4)),
    Number(dateIso.slice(5, 7)) - 1,
    Number(dateIso.slice(8, 10)),
  );
}

/** Convierte un `Date` a `YYYY-MM-DD` usando la zona horaria local. */
export function toLocalDateIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

/** Suma (o resta) días calendario a una fecha `YYYY-MM-DD`. */
export function addDaysIso(dateIso: string, days: number): string {
  return new Date(isoToUtcMs(dateIso) + days * MS_PER_DAY)
    .toISOString()
    .slice(0, 10);
}

/** Diferencia en días calendario `to - from`. */
export function diffDaysIso(fromIso: string, toIso: string): number {
  return Math.round((isoToUtcMs(toIso) - isoToUtcMs(fromIso)) / MS_PER_DAY);
}

/** Número público del reto (#1 el día de `DAILY_EPOCH`). */
export function getDailyNumber(dateIso: string, epoch = DAILY_EPOCH): number {
  return diffDaysIso(epoch, dateIso) + 1;
}

/** Milisegundos que faltan para la próxima medianoche local. */
export function msUntilNextLocalDay(now: Date): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, next.getTime() - now.getTime());
}

/** Formato compacto `Xh Ym` para la cuenta regresiva del próximo reto. */
export function formatCountdown(ms: number): string {
  const totalMinutes = Math.max(0, Math.ceil(ms / 60_000));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

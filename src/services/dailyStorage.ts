import { addDaysIso } from '@/engine/daily';
import type { DailyStats, GameSessionState } from '@/types/game';
import type { GameMode } from '@/types/media';

/**
 * Persistencia local (sin cuentas) del Modo Diario: progreso del reto del día
 * y estadísticas de racha/aciertos por modo. Nunca lanza excepciones: si
 * `localStorage` no está disponible (modo privado, cuota llena) el juego sigue.
 */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const KEY_PREFIX = 'postertime:daily';
/** Cartas pendientes que se guardan de un reto en curso (sobra para 10 aciertos + errores + pósteres rotos). */
const MAX_PERSISTED_UPCOMING = 30;

const statsKey = (mode: GameMode) => `${KEY_PREFIX}:stats:${mode}`;
const sessionKey = (mode: GameMode) => `${KEY_PREFIX}:session:${mode}`;

export const EMPTY_DAILY_STATS: DailyStats = {
  played: 0,
  wins: 0,
  currentStreak: 0,
  maxStreak: 0,
  lastPlayedDate: null,
  totalHits: 0,
  totalTurns: 0,
};

export function getDefaultStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage
      : null;
  } catch {
    return null;
  }
}

function readJson(storage: StorageLike | null, key: string): unknown {
  if (!storage) return null;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function writeJson(storage: StorageLike | null, key: string, value: unknown) {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Cuota llena o almacenamiento bloqueado: se ignora silenciosamente
  }
}

function toCount(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

function parseStats(raw: unknown): DailyStats {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_DAILY_STATS };
  const r = raw as Record<string, unknown>;
  return {
    played: toCount(r.played),
    wins: toCount(r.wins),
    currentStreak: toCount(r.currentStreak),
    maxStreak: toCount(r.maxStreak),
    lastPlayedDate:
      typeof r.lastPlayedDate === 'string' ? r.lastPlayedDate : null,
    totalHits: toCount(r.totalHits),
    totalTurns: toCount(r.totalTurns),
  };
}

/**
 * Lee las estadísticas del modo. La racha actual se muestra en 0 si el jugador
 * no completó ni el reto de hoy ni el de ayer (racha rota).
 */
export function loadDailyStats(
  mode: GameMode,
  todayIso: string,
  storage: StorageLike | null = getDefaultStorage(),
): DailyStats {
  const stats = parseStats(readJson(storage, statsKey(mode)));
  const alive =
    stats.lastPlayedDate === todayIso ||
    stats.lastPlayedDate === addDaysIso(todayIso, -1);
  return alive ? stats : { ...stats, currentStreak: 0 };
}

/**
 * Registra el resultado de un reto diario terminado. Es idempotente: registrar
 * dos veces el mismo día no altera las estadísticas.
 */
export function recordDailyResult(
  session: GameSessionState,
  storage: StorageLike | null = getDefaultStorage(),
): DailyStats {
  const date = session.dailyDate;
  if (session.variant !== 'daily' || !date || session.status === 'playing') {
    throw new Error('Solo se pueden registrar retos diarios terminados.');
  }

  const prev = parseStats(readJson(storage, statsKey(session.mode)));
  if (prev.lastPlayedDate === date) return prev;

  const continuesStreak = prev.lastPlayedDate === addDaysIso(date, -1);
  const currentStreak = continuesStreak ? prev.currentStreak + 1 : 1;

  const next: DailyStats = {
    played: prev.played + 1,
    wins: prev.wins + (session.status === 'won' ? 1 : 0),
    currentStreak,
    maxStreak: Math.max(prev.maxStreak, currentStreak),
    lastPlayedDate: date,
    totalHits: prev.totalHits + session.score,
    totalTurns: prev.totalTurns + session.history.length,
  };

  writeJson(storage, statsKey(session.mode), next);
  return next;
}

/** Porcentaje de aciertos histórico (0–100, entero). */
export function computeDailyAccuracy(stats: DailyStats): number {
  return stats.totalTurns > 0
    ? Math.round((stats.totalHits / stats.totalTurns) * 100)
    : 0;
}

/** Guarda el reto del día (en curso o terminado) para retomarlo o ver su resultado. */
export function saveDailySession(
  session: GameSessionState,
  storage: StorageLike | null = getDefaultStorage(),
): void {
  if (session.variant !== 'daily' || !session.dailyDate) return;
  const compact: GameSessionState = {
    ...session,
    upcomingDeck:
      session.status === 'playing'
        ? session.upcomingDeck.slice(0, MAX_PERSISTED_UPCOMING)
        : [],
  };
  writeJson(storage, sessionKey(session.mode), compact);
}

/** Devuelve el reto guardado del modo solo si corresponde a la fecha pedida. */
export function loadDailySession(
  mode: GameMode,
  dateIso: string,
  storage: StorageLike | null = getDefaultStorage(),
): GameSessionState | null {
  const raw = readJson(storage, sessionKey(mode));
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<GameSessionState>;
  const looksValid =
    s.variant === 'daily' &&
    s.dailyDate === dateIso &&
    s.mode === mode &&
    (s.status === 'playing' || s.status === 'won' || s.status === 'lost') &&
    Array.isArray(s.timeline) &&
    Array.isArray(s.history) &&
    Array.isArray(s.turns) &&
    Array.isArray(s.upcomingDeck);
  return looksValid ? (s as GameSessionState) : null;
}

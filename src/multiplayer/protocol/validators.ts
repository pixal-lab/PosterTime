import {
  DECADE_OPTIONS,
  GENRE_OPTIONS,
  DEMOGRAPHIC_OPTIONS,
} from '../../engine/filters';
import type { GameFilters } from '../../engine/filters';
import type { GameMode } from '../../types/media';
import { ERROR_CODES, type ErrorCode } from './errorCodes';
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_PAYLOAD_BYTES,
  MIN_DISPLAY_NAME_LENGTH,
  PROTOCOL_VERSION,
  ROOM_CODE_REGEX,
  type ClientMessage,
  type RoomConfig,
} from './messages';

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: ErrorCode; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isValidStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function normalizeDisplayName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function isValidRoomCode(value: unknown): value is string {
  return typeof value === 'string' && ROOM_CODE_REGEX.test(value.toUpperCase());
}

export function validateFiltersForCategory(
  raw: unknown,
  category: GameMode,
): ValidationResult<GameFilters | null> {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (!isRecord(raw)) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_CONFIG,
      message: 'Los filtros deben ser un objeto válido o null.',
    };
  }
  const decades = raw.decades ?? [];
  const genres = raw.genres ?? [];
  const demographics = raw.demographics ?? [];

  if (
    !isValidStringArray(decades) ||
    !isValidStringArray(genres) ||
    !isValidStringArray(demographics)
  ) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_CONFIG,
      message: 'Los filtros deben contener arreglos de texto.',
    };
  }

  const allowedDecades = new Set<string>(
    DECADE_OPTIONS[category].map((d) => d.key),
  );
  const allowedGenres = new Set<string>(GENRE_OPTIONS[category]);
  const allowedDemographics = new Set<string>(DEMOGRAPHIC_OPTIONS);

  const sanitizedDecades = decades.filter((d) =>
    allowedDecades.has(d),
  ) as GameFilters['decades'];
  const sanitizedGenres = genres.filter((g) => allowedGenres.has(g));
  const sanitizedDemographics =
    category === 'anime'
      ? demographics.filter((d) => allowedDemographics.has(d))
      : [];

  if (
    sanitizedDecades.length === 0 &&
    sanitizedGenres.length === 0 &&
    sanitizedDemographics.length === 0
  ) {
    return { ok: true, value: null };
  }

  return {
    ok: true,
    value: {
      decades: sanitizedDecades,
      genres: sanitizedGenres,
      demographics: sanitizedDemographics,
    },
  };
}

export function validateConfigPatch(
  raw: unknown,
  currentCategory: GameMode,
): ValidationResult<Partial<RoomConfig>> {
  if (!isRecord(raw)) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_CONFIG,
      message: 'La configuración debe ser un objeto válido.',
    };
  }

  const patch: Partial<RoomConfig> = {};
  let effectiveCategory: GameMode = currentCategory;

  if (raw.modeId !== undefined) {
    if (raw.modeId !== 'party') {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'Modo multijugador no soportado.',
      };
    }
    patch.modeId = raw.modeId;
  }

  if (raw.category !== undefined) {
    if (raw.category !== 'movies' && raw.category !== 'anime') {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'Categoría inválida (usa "movies" o "anime").',
      };
    }
    patch.category = raw.category;
    effectiveCategory = raw.category;
  }

  if (raw.difficulty !== undefined) {
    if (raw.difficulty !== 'popular' && raw.difficulty !== 'all') {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'Dificultad inválida (usa "popular" o "all").',
      };
    }
    patch.difficulty = raw.difficulty;
  }

  if (raw.targetScore !== undefined) {
    if (
      typeof raw.targetScore !== 'number' ||
      !Number.isInteger(raw.targetScore) ||
      raw.targetScore < 1 ||
      raw.targetScore > 50
    ) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'La meta de cartas debe ser un entero entre 1 y 50.',
      };
    }
    patch.targetScore = raw.targetScore;
  }

  if (raw.turnTimerSeconds !== undefined) {
    if (
      typeof raw.turnTimerSeconds !== 'number' ||
      !Number.isInteger(raw.turnTimerSeconds) ||
      raw.turnTimerSeconds < 0 ||
      raw.turnTimerSeconds > 300
    ) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'El temporizador de turno debe estar entre 0 y 300 segundos.',
      };
    }
    patch.turnTimerSeconds = raw.turnTimerSeconds;
  }

  if (raw.stealEnabled !== undefined) {
    if (typeof raw.stealEnabled !== 'boolean') {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'stealEnabled debe ser booleano.',
      };
    }
    patch.stealEnabled = raw.stealEnabled;
  }

  if (raw.stealWindowSeconds !== undefined) {
    if (
      typeof raw.stealWindowSeconds !== 'number' ||
      !Number.isInteger(raw.stealWindowSeconds) ||
      raw.stealWindowSeconds < 2 ||
      raw.stealWindowSeconds > 30
    ) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'La ventana de robo debe estar entre 2 y 30 segundos.',
      };
    }
    patch.stealWindowSeconds = raw.stealWindowSeconds;
  }

  if (raw.initialTokens !== undefined) {
    if (
      typeof raw.initialTokens !== 'number' ||
      !Number.isInteger(raw.initialTokens) ||
      raw.initialTokens < 0 ||
      raw.initialTokens > 10
    ) {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_CONFIG,
        message: 'Las fichas iniciales deben estar entre 0 y 10.',
      };
    }
    patch.initialTokens = raw.initialTokens;
  }

  if (raw.filters !== undefined) {
    const validatedFilters = validateFiltersForCategory(
      raw.filters,
      effectiveCategory,
    );
    if (!validatedFilters.ok) {
      return validatedFilters;
    }
    patch.filters = validatedFilters.value;
  }

  return { ok: true, value: patch };
}

/**
 * Valida un mensaje crudo (texto JSON o ya parseado) recibido desde un cliente WebSocket.
 */
export function parseAndValidateClientMessage(
  raw: string | unknown,
): ValidationResult<ClientMessage> {
  let parsed: unknown = raw;

  if (typeof raw === 'string') {
    if (raw.length > MAX_PAYLOAD_BYTES) {
      return {
        ok: false,
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        message: `El mensaje excede el límite de ${MAX_PAYLOAD_BYTES} bytes.`,
      };
    }
    try {
      parsed = JSON.parse(raw);
    } catch {
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE,
        message: 'JSON inválido.',
      };
    }
  }

  if (!isRecord(parsed)) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE,
      message: 'El mensaje debe ser un objeto JSON.',
    };
  }

  if (parsed.v !== PROTOCOL_VERSION) {
    return {
      ok: false,
      code: ERROR_CODES.UNSUPPORTED_VERSION,
      message: `Versión de protocolo no soportada. Se espera v=${PROTOCOL_VERSION}.`,
    };
  }

  if (typeof parsed.type !== 'string') {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE,
      message: 'Falta el campo "type".',
    };
  }

  if (typeof parsed.ts !== 'number' || !Number.isFinite(parsed.ts)) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE,
      message: 'Falta o es inválido el campo "ts".',
    };
  }

  const requestId =
    parsed.requestId === undefined
      ? undefined
      : typeof parsed.requestId === 'string' && parsed.requestId.length <= 64
        ? parsed.requestId
        : null;

  if (requestId === null) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE,
      message: 'El campo "requestId" debe ser un texto de hasta 64 caracteres.',
    };
  }

  const payload = parsed.payload;
  if (!isRecord(payload)) {
    return {
      ok: false,
      code: ERROR_CODES.INVALID_MESSAGE,
      message: 'El campo "payload" debe ser un objeto.',
    };
  }

  const base = {
    v: PROTOCOL_VERSION,
    ts: parsed.ts,
    ...(requestId !== undefined ? { requestId } : {}),
  };

  switch (parsed.type) {
    case 'room:join': {
      if (!isValidRoomCode(payload.roomCode)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: 'El código de sala debe tener entre 4 y 6 caracteres alfanuméricos.',
        };
      }
      if (typeof payload.displayName !== 'string') {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: 'Falta el apodo (displayName).',
        };
      }
      const displayName = normalizeDisplayName(payload.displayName);
      if (
        displayName.length < MIN_DISPLAY_NAME_LENGTH ||
        displayName.length > MAX_DISPLAY_NAME_LENGTH
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: `El apodo debe tener entre ${MIN_DISPLAY_NAME_LENGTH} y ${MAX_DISPLAY_NAME_LENGTH} caracteres.`,
        };
      }
      if (
        payload.sessionToken !== undefined &&
        (typeof payload.sessionToken !== 'string' ||
          payload.sessionToken.length < 8 ||
          payload.sessionToken.length > 128)
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: 'Token de sesión inválido.',
        };
      }
      if (
        payload.asSpectator !== undefined &&
        typeof payload.asSpectator !== 'boolean'
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: 'asSpectator debe ser booleano.',
        };
      }
      return {
        ok: true,
        value: {
          ...base,
          type: 'room:join',
          payload: {
            roomCode: payload.roomCode.toUpperCase(),
            displayName,
            ...(payload.sessionToken !== undefined
              ? { sessionToken: payload.sessionToken }
              : {}),
            ...(payload.asSpectator !== undefined
              ? { asSpectator: payload.asSpectator }
              : {}),
          },
        },
      };
    }

    case 'room:update_config': {
      if (!isRecord(payload.config)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: 'Falta el objeto config.',
        };
      }
      return {
        ok: true,
        value: {
          ...base,
          type: 'room:update_config',
          payload: {
            config: payload.config as Partial<RoomConfig>,
          },
        },
      };
    }

    case 'room:start':
      return { ok: true, value: { ...base, type: 'room:start', payload: {} } };

    case 'room:rematch':
      return { ok: true, value: { ...base, type: 'room:rematch', payload: {} } };

    case 'room:kick': {
      if (
        typeof payload.targetPlayerId !== 'string' ||
        payload.targetPlayerId.length === 0 ||
        payload.targetPlayerId.length > 64
      ) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_MESSAGE,
          message: 'targetPlayerId inválido.',
        };
      }
      return {
        ok: true,
        value: {
          ...base,
          type: 'room:kick',
          payload: { targetPlayerId: payload.targetPlayerId },
        },
      };
    }

    case 'party:place_card': {
      if (!isNonNegativeInt(payload.attemptedIndex)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_INDEX,
          message: 'attemptedIndex debe ser un entero >= 0.',
        };
      }
      return {
        ok: true,
        value: {
          ...base,
          type: 'party:place_card',
          payload: { attemptedIndex: payload.attemptedIndex },
        },
      };
    }

    case 'party:skip_card':
      return {
        ok: true,
        value: { ...base, type: 'party:skip_card', payload: {} },
      };

    case 'party:steal': {
      if (!isNonNegativeInt(payload.proposedIndex)) {
        return {
          ok: false,
          code: ERROR_CODES.INVALID_INDEX,
          message: 'proposedIndex debe ser un entero >= 0.',
        };
      }
      return {
        ok: true,
        value: {
          ...base,
          type: 'party:steal',
          payload: { proposedIndex: payload.proposedIndex },
        },
      };
    }

    case 'ping':
      return { ok: true, value: { ...base, type: 'ping', payload: {} } };

    default:
      return {
        ok: false,
        code: ERROR_CODES.INVALID_MESSAGE,
        message: `Tipo de mensaje desconocido: "${parsed.type}".`,
      };
  }
}

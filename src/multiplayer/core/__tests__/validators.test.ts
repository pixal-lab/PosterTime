import { describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@/multiplayer/protocol/errorCodes';
import {
  MAX_PAYLOAD_BYTES,
  PROTOCOL_VERSION,
} from '@/multiplayer/protocol/messages';
import {
  parseAndValidateClientMessage,
  validateConfigPatch,
} from '@/multiplayer/protocol/validators';

const NOW = 1_700_000_000_000;

describe('multiplayer protocol validators', () => {
  it('accepts valid room:join and normalizes roomCode & displayName', () => {
    const result = parseAndValidateClientMessage(
      JSON.stringify({
        v: PROTOCOL_VERSION,
        type: 'room:join',
        ts: NOW,
        payload: {
          roomCode: 'ab12',
          displayName: '   Ana   Pérez  ',
        },
      }),
    );

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.type).toBe('room:join');
      if (result.value.type === 'room:join') {
        expect(result.value.payload.roomCode).toBe('AB12');
        expect(result.value.payload.displayName).toBe('Ana Pérez');
      }
    }
  });

  it('rejects unsupported protocol version', () => {
    const result = parseAndValidateClientMessage({
      v: 99,
      type: 'ping',
      ts: NOW,
      payload: {},
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ERROR_CODES.UNSUPPORTED_VERSION);
    }
  });

  it('rejects oversized payload', () => {
    const huge = 'x'.repeat(MAX_PAYLOAD_BYTES + 10);
    const result = parseAndValidateClientMessage(huge);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ERROR_CODES.PAYLOAD_TOO_LARGE);
    }
  });

  it('rejects negative or non-integer attemptedIndex', () => {
    const negative = parseAndValidateClientMessage({
      v: PROTOCOL_VERSION,
      type: 'party:place_card',
      ts: NOW,
      payload: { attemptedIndex: -1 },
    });
    expect(negative.ok).toBe(false);
    if (!negative.ok) {
      expect(negative.code).toBe(ERROR_CODES.INVALID_INDEX);
    }

    const floatIdx = parseAndValidateClientMessage({
      v: PROTOCOL_VERSION,
      type: 'party:place_card',
      ts: NOW,
      payload: { attemptedIndex: 1.5 },
    });
    expect(floatIdx.ok).toBe(false);
  });

  it('sanitizes invalid filters when switching category', () => {
    const res = validateConfigPatch(
      {
        category: 'movies',
        filters: {
          decades: ['1990s', 'pre2000'],
          genres: ['Acción', 'Mecha'],
          demographics: ['Shonen'],
        },
      },
      'anime',
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.filters).toEqual({
        decades: ['1990s'],
        genres: ['Acción'],
        demographics: [],
      });
    }
  });

  it('rejects unknown message type', () => {
    const result = parseAndValidateClientMessage({
      v: PROTOCOL_VERSION,
      type: 'party:cheat',
      ts: NOW,
      payload: {},
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(ERROR_CODES.INVALID_MESSAGE);
    }
  });
});

const DISPLAY_NAME_KEY = 'postertime.mp.displayName';
const SESSION_TOKEN_PREFIX = 'postertime.mp.token.';

function getSafeStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadSavedDisplayName(): string {
  const storage = getSafeStorage();
  if (!storage) return '';
  return storage.getItem(DISPLAY_NAME_KEY) ?? '';
}

export function saveDisplayName(displayName: string): void {
  const storage = getSafeStorage();
  if (!storage) return;
  storage.setItem(DISPLAY_NAME_KEY, displayName.trim());
}

export function loadRoomSessionToken(roomCode: string): string | undefined {
  const storage = getSafeStorage();
  if (!storage) return undefined;
  const value = storage.getItem(
    `${SESSION_TOKEN_PREFIX}${roomCode.toUpperCase()}`,
  );
  return value && value.length >= 8 ? value : undefined;
}

export function saveRoomSessionToken(roomCode: string, token: string): void {
  const storage = getSafeStorage();
  if (!storage) return;
  storage.setItem(`${SESSION_TOKEN_PREFIX}${roomCode.toUpperCase()}`, token);
}

export function clearRoomSessionToken(roomCode: string): void {
  const storage = getSafeStorage();
  if (!storage) return;
  storage.removeItem(`${SESSION_TOKEN_PREFIX}${roomCode.toUpperCase()}`);
}

export function readRoomCodeFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room')?.trim().toUpperCase() ?? '';
  return /^[A-Z0-9]{4,6}$/.test(code) ? code : null;
}

export function buildRoomInviteUrl(roomCode: string): string {
  if (typeof window === 'undefined') {
    return `https://postertime.pahumada.cl/?room=${roomCode.toUpperCase()}`;
  }
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode.toUpperCase());
  return url.toString();
}

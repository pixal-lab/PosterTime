import { useState } from 'react';
import { Eye, Loader2, LogIn, Plus, Users, X } from 'lucide-react';
import {
  loadSavedDisplayName,
  readRoomCodeFromUrl,
} from '../client/identity';
import { MAX_DISPLAY_NAME_LENGTH } from '../protocol/messages';

export interface MultiplayerModalProps {
  isBusy: boolean;
  errorMessage: string | null;
  onCreateRoom: (displayName: string) => void;
  onJoinRoom: (roomCode: string, displayName: string, asSpectator: boolean) => void;
  onClose: () => void;
}

export function MultiplayerModal({
  isBusy,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onClose,
}: MultiplayerModalProps) {
  const urlRoom = readRoomCodeFromUrl();
  const [tab, setTab] = useState<'create' | 'join'>(urlRoom ? 'join' : 'create');
  const [displayName, setDisplayName] = useState(() => loadSavedDisplayName());
  const [roomCode, setRoomCode] = useState(() => urlRoom ?? '');
  const [asSpectator, setAsSpectator] = useState(false);

  const cleanName = displayName.trim();
  const cleanCode = roomCode.trim().toUpperCase();
  const canCreate = cleanName.length >= 1 && !isBusy;
  const canJoin =
    cleanName.length >= 1 && /^[A-Z0-9]{4,6}$/.test(cleanCode) && !isBusy;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === 'create' && canCreate) {
      onCreateRoom(cleanName);
    } else if (tab === 'join' && canJoin) {
      onJoinRoom(cleanCode, cleanName, asSpectator);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mp-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md max-h-[92dvh] flex flex-col overflow-hidden rounded-3xl border border-slate-800 bg-slate-900 p-4 sm:p-5 shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar modal multijugador"
          className="absolute top-4 right-4 rounded-xl p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2.5 mb-4">
          <div className="rounded-xl bg-fuchsia-500/20 p-2 text-fuchsia-300">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2
              id="mp-modal-title"
              className="text-lg font-extrabold text-white leading-tight"
            >
              Multijugador Party
            </h2>
            <p className="text-xs text-slate-400">
              Salas privadas con turnos, robos y comodines
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-800 bg-slate-950/80 p-1 mb-4">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'create'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plus className="h-3.5 w-3.5" />
            Crear sala
          </button>
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition-colors cursor-pointer ${
              tab === 'join'
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Unirse
          </button>
        </div>

        <form onSubmit={handleSubmit} className="no-scrollbar flex-1 min-h-0 overflow-y-auto space-y-3">
          <div>
            <label
              htmlFor="mp-nickname"
              className="block text-xs font-semibold text-slate-300 mb-1"
            >
              Tu apodo
            </label>
            <input
              id="mp-nickname"
              type="text"
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Ej: Sofía"
              autoFocus
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-fuchsia-400 focus:outline-none"
            />
          </div>

          {tab === 'join' && (
            <>
              <div>
                <label
                  htmlFor="mp-room-code"
                  className="block text-xs font-semibold text-slate-300 mb-1"
                >
                  Código de sala
                </label>
                <input
                  id="mp-room-code"
                  type="text"
                  maxLength={6}
                  value={roomCode}
                  onChange={(e) =>
                    setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                  }
                  placeholder="ABCD"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-mono tracking-widest uppercase text-white placeholder-slate-500 focus:border-fuchsia-400 focus:outline-none"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={asSpectator}
                  onChange={(e) => setAsSpectator(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 accent-fuchsia-500"
                />
                <Eye className="h-3.5 w-3.5 text-slate-400" />
                <span>Entrar como espectador</span>
              </label>
            </>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          <button
            type="submit"
            disabled={tab === 'create' ? !canCreate : !canJoin}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-fuchsia-600 to-indigo-600 hover:from-fuchsia-500 hover:to-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed px-5 py-3 text-sm font-extrabold text-white shadow-lg transition-all cursor-pointer"
          >
            {isBusy ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Conectando…</span>
              </>
            ) : tab === 'create' ? (
              <>
                <Plus className="h-4 w-4" />
                <span>Crear sala nueva</span>
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" />
                <span>Entrar a {cleanCode || 'sala'}</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}

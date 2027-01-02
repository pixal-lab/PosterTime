import { isValidRoomCode } from '@/multiplayer/protocol';
import type { WorkerEnv } from './cfTypes';
import {
  buildCorsHeaders,
  generateRoomCode,
  isOriginAllowed,
  jsonResponse,
  parseAllowedOrigins,
} from './httpHelpers';

export { RoomDurableObject } from './roomDurableObject';

const MAX_CREATE_ROOM_ATTEMPTS = 5;

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    const corsHeaders = buildCorsHeaders(origin, allowedOrigins);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (!isOriginAllowed(origin, allowedOrigins)) {
      return jsonResponse(
        { error: 'Origin not allowed' },
        403,
        corsHeaders,
      );
    }

    // Health check
    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse(
        {
          ok: true,
          service: 'postertime-multiplayer',
          ts: Date.now(),
        },
        200,
        corsHeaders,
      );
    }

    // Crear nueva sala con código corto único
    if (request.method === 'POST' && url.pathname === '/rooms') {
      let bodyText = '{}';
      try {
        const raw = await request.text();
        if (raw.trim().length > 0) bodyText = raw;
      } catch {
        bodyText = '{}';
      }

      for (let attempt = 0; attempt < MAX_CREATE_ROOM_ATTEMPTS; attempt += 1) {
        const code = generateRoomCode(4);
        const stub = env.ROOM_DO.get(env.ROOM_DO.idFromName(code));
        const initRes = await stub.fetch(
          `https://room.internal/init?code=${code}`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Room-Code': code,
            },
            body: bodyText,
          },
        );

        if (initRes.status === 201) {
          const payload = await initRes.json();
          return jsonResponse(payload, 201, corsHeaders);
        }
        if (initRes.status !== 409) {
          const errorPayload = await initRes.text();
          return new Response(errorPayload, {
            status: initRes.status,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              ...corsHeaders,
            },
          });
        }
      }

      return jsonResponse(
        { error: 'Could not allocate unique room code, retry.' },
        503,
        corsHeaders,
      );
    }

    // Estado ligero de una sala existente
    const statusMatch = url.pathname.match(/^\/rooms\/([A-Za-z0-9]{4,6})$/);
    if (request.method === 'GET' && statusMatch) {
      const code = statusMatch[1].toUpperCase();
      if (!isValidRoomCode(code)) {
        return jsonResponse({ error: 'Invalid room code' }, 400, corsHeaders);
      }
      const stub = env.ROOM_DO.get(env.ROOM_DO.idFromName(code));
      const statusRes = await stub.fetch(
        `https://room.internal/status?code=${code}`,
        {
          method: 'GET',
          headers: { 'X-Room-Code': code },
        },
      );
      const text = await statusRes.text();
      return new Response(text, {
        status: statusRes.status,
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          ...corsHeaders,
        },
      });
    }

    // Upgrade WebSocket por código de sala
    const wsMatch = url.pathname.match(/^\/ws\/([A-Za-z0-9]{4,6})$/);
    if (wsMatch) {
      const code = wsMatch[1].toUpperCase();
      if (!isValidRoomCode(code)) {
        return jsonResponse({ error: 'Invalid room code' }, 400, corsHeaders);
      }
      const stub = env.ROOM_DO.get(env.ROOM_DO.idFromName(code));
      const doUrl = new URL(request.url);
      doUrl.pathname = '/ws';
      doUrl.searchParams.set('code', code);

      const headers = new Headers(request.headers);
      headers.set('X-Room-Code', code);

      return stub.fetch(
        new Request(doUrl.toString(), {
          method: request.method,
          headers,
        }),
      );
    }

    return jsonResponse({ error: 'Not found' }, 404, corsHeaders);
  },
};

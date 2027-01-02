# PosterTime Multiplayer Worker (Cloudflare Workers + Durable Objects)

Adaptador delgado que conecta el núcleo agnóstico (`src/multiplayer/core/`) con **Cloudflare Workers + Durable Objects**.

El objetivo es mantener **cero lógica de juego acoplada a Cloudflare**: toda la validación, turnos, robos, comodines y timers viven en `src/multiplayer/`. Para migrar a un servidor propio (Node.js / Bun / Docker), basta con escribir un nuevo adaptador implementando `RoomStore`, `TimerScheduler` y `ConnectionHub`.

## Endpoints

| Método | Ruta | Descripción |
| :--- | :--- | :--- |
| `GET` | `/health` | Comprobación de salud del servicio. |
| `POST` | `/rooms` | Crea una nueva sala con código corto único (ej. `ABCD`). |
| `GET` | `/rooms/:code` | Consulta si una sala existe, su fase y cantidad de jugadores. |
| `GET` (WS) | `/ws/:code` | Actualiza la conexión a WebSocket dentro del Durable Object de la sala. |

## Desarrollo local

Con [Wrangler](https://developers.cloudflare.com/workers/wrangler/) instalado globalmente o vía `npx`:

```bash
cd worker
npx wrangler dev
```

Esto levanta el servidor en `http://127.0.0.1:8787` (`ws://127.0.0.1:8787/ws/ABCD`).

## Despliegue a Cloudflare

```bash
cd worker
npx wrangler login
npx wrangler deploy
```

Para usar el subdominio propio `postertime-api.pahumada.cl` (1 nivel bajo `pahumada.cl`, cubierto por Universal SSL gratuito de Cloudflare):
1. Descomenta el bloque `routes` en `worker/wrangler.toml`.
2. Ejecuta `npx wrangler deploy`.
3. Configura `VITE_MULTIPLAYER_WS_URL=wss://postertime-api.pahumada.cl` en el entorno de build del frontend.

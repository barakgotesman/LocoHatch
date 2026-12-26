import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { loadEnv } from './config/env.js';
import { registerSocketHandlers } from './routes/socket.js';
import type { GameServer } from './routes/socket.js';
import { RoomService } from './services/rooms.js';

const env = loadEnv(process.env);
const rooms = new RoomService({ now: Date.now, random: Math.random });

/** Plain HTTP handler: only the health check. */
const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.store.size }));
    return;
  }
  res.writeHead(404).end();
});

// Small payload cap: every client message is a tiny intent.
// CORS does not apply to websockets, so the origin is checked here too. Only once
// ALLOWED_ORIGINS is set explicitly: in dev, phones on the LAN come from unpredictable addresses.
const restrictOrigins = process.env.ALLOWED_ORIGINS !== undefined;
const io: GameServer = new Server(http, {
  cors: { origin: env.ALLOWED_ORIGINS },
  maxHttpBufferSize: 4_096,
  allowRequest: (req, decide) => {
    const origin = req.headers.origin;
    decide(null, !restrictOrigins || origin === undefined || env.ALLOWED_ORIGINS.includes(origin));
  },
});
registerSocketHandlers(io, { rooms, now: Date.now, seed: () => randomInt(2 ** 31), trustProxy: env.TRUST_PROXY });

http.listen(env.PORT, () => console.log(`api listening on :${env.PORT}`));

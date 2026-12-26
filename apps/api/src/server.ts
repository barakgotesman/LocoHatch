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
const io: GameServer = new Server(http, { cors: { origin: env.ALLOWED_ORIGINS }, maxHttpBufferSize: 4_096 });
registerSocketHandlers(io, { rooms, now: Date.now, seed: () => randomInt(2 ** 31) });

http.listen(env.PORT, () => console.log(`api listening on :${env.PORT}`));

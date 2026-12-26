import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { loadEnv } from './config/env.js';

const env = loadEnv(process.env);

/** Plain HTTP handler: only the health check for now. */
const http = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }
  res.writeHead(404).end();
});

// Socket handlers arrive with co-op (M3); the server is only wired here.
new Server(http, { cors: { origin: env.ALLOWED_ORIGINS } });

http.listen(env.PORT, () => console.log(`api listening on :${env.PORT}`));

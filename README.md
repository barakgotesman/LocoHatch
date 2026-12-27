# Loco Hatch

Mobile-first co-op cooking game in a food truck. Design: [docs/spec.md](docs/spec.md). Working rules: [CLAUDE.md](CLAUDE.md).

## Setup
```
npm install
cp .env.example .env
```

## Commands
| Command | What |
|---|---|
| `npm run dev` | web app on http://localhost:5173 (also on your LAN, for phone testing) |
| `npm run dev:api` | Socket.IO server on :3001, `/health` |
| `npm run dev:lan` | web + co-op server together; prints the LAN address to open on every phone (same Wi-Fi). Allow Node.js through the Windows firewall if a phone cannot connect |
| `npm run typecheck` | TypeScript across all packages |
| `npm run lint` | ESLint (includes the engine purity rules) |
| `npm test` / `npm run test:fast` | Vitest, all projects / engine only |
| `npm run e2e` | Playwright on a Pixel 7 viewport, using your installed Chrome (no browser download). Screenshots land in `test-results/` |
| `npm run build` | production build |

## Testing on a phone
`npm run dev` serves on your LAN (`vite --host`). Open `http://<your-PC-IP>:5173` on a phone on the same Wi-Fi. Allow Node through the Windows firewall if prompted.

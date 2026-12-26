# Loco Hatch

Mobile-first co-op cooking game in a food truck. Design: [docs/spec.md](docs/spec.md). Working rules: [CLAUDE.md](CLAUDE.md).

## Setup
```
npm i -g pnpm      # once
pnpm install
cp .env.example .env
```

## Commands
| Command | What |
|---|---|
| `pnpm dev` | web app on http://localhost:5173 (also on your LAN, for phone testing) |
| `pnpm dev:api` | Socket.IO server on :3001, `/health` |
| `pnpm typecheck` | TypeScript across all packages |
| `pnpm lint` | ESLint (includes the engine purity rules) |
| `pnpm test` / `pnpm test:fast` | Vitest, all projects / engine only |
| `pnpm e2e` | Playwright on a Pixel 7 viewport, using your installed Chrome (no browser download). Screenshots land in `test-results/` |
| `pnpm build` | production build |

## Testing on a phone
`pnpm dev` serves on your LAN (`vite --host`). Open `http://<your-PC-IP>:5173` on a phone on the same Wi-Fi. Allow Node through the Windows firewall if prompted.

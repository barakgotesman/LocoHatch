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
| `pnpm e2e` | Playwright on a mobile viewport |
| `pnpm build` | production build |

# Loco Hatch

Mobile-first, browser-based co-op cooking game set inside a food truck. Portrait, almost no text, 2-4 minute levels. Solo runs in the browser; co-op runs the same engine on a server.

**Gameplay lives in [docs/spec.md](docs/spec.md)**: read the relevant section before building any gameplay, screen or visual. Progress, plans and open questions are in [docs/roadmap.md](docs/roadmap.md); the reasoning behind each decision is in `docs/decisions/` (indexed in its README).

## Status
- 20 levels built in five Tel Aviv districts; co-op built and proven only with simulated phones; nothing from level 7 on has been seen on a real phone yet. Details and known gaps: roadmap.
- Deploys (Vercel, Railway) are not set up: ask the user before deploying or any other outward-facing action. Repo: https://github.com/barakgotesman/LocoHatch (remote `origin`, branch `main`).
- Update the roadmap when a milestone is done, not this file.

## Stack
React + TypeScript (pinned to 6.x until typescript-eslint supports 7) + Vite + Tailwind + Zustand · Three.js via `@react-three/fiber` · Node + Socket.IO on Railway · Vercel for the web app · Zod shared by client and server · Vitest + Playwright (mobile viewport). npm workspaces monorepo.

## Commands
`npm run dev` (web, LAN-reachable for phone testing) · `npm run dev:api` · `npm run typecheck` · `npm run lint` · `npm test` / `npm run test:fast` (engine only) · `npm run e2e` · `npm run build` · `npm run difficulty` (per-level difficulty table). Details in README. Dev-only URLs: `?unlock=all` opens every level on the map, `?level=N` starts level N directly.

## Layout
```
apps/web/src/     app/ features/ rendering/ api-client/ storage/ services/ components/
apps/api/src/     routes/ services/ repositories/ config/ server.ts
packages/shared/  engine/ (pure rules, split by concern: step.ts orchestrates; commands, interact, stations/, serving, tickets...)
                  content/ (campaign/ one file per level, recipes/ dish families, districts, progression rules as data)
                  protocol/ (Zod messages)
tests/            E2E and integration
docs/             spec.md, roadmap.md, protocol.md, level-design-playbook.md, decisions/
```

## Engine invariants (do not break)
- `step(state, commands) -> { state, events }` in `packages/shared/src/engine/` is the **only** place game rules live. No React, DOM, Three.js, Socket.IO, timers or `Math.random` in it.
- Fixed 50 ms tick (20 Hz) on every host. Hosts accumulate real time and call `step` per tick; never pass variable `dt` into rules.
- Seeded RNG lives in `GameState`. Same seed + same command log = same game. Write replay tests that rely on it. Moving things (carts, cat, truck) are pure functions of the tick.
- State is immutable: `step` never mutates its input. New state fields are optional so old levels stay byte-identical (golden tests pin levels 1-4).
- Levels, recipes, stations, districts and upgrades are **data** in `content/`. Systems (waves, power, fire, truck, movers, combos...) are switched on by level data, never by checking a level number.
- Clients send intents only, never positions or scores. The server is the authority in co-op. Every socket message is Zod-validated and rate-limited.
- `rendering/` and `features/` only display state and send intents. A rule found in a component is a bug.

## Game rules that never change
Never add energy, lives, wait timers, paywalls, ads or purchases. No versus mode. One star must be reachable with no upgrades. Never use colour as the only signal. The rest of the rules: spec.

## Mobile realities
- Touch targets at least 44 x 44 pt; respect safe areas.
- iOS Safari has no Vibration API: haptics are a bonus, motion + sound must carry feedback alone.
- Unlock audio on the first user gesture; respect `prefers-reduced-motion`.
- Budget: 60 fps on recent phones (30 on mid-range), under 100 draw calls, playable in about 3 s on 4G with 3D lazy-loaded.

## Code rules
- Strict TypeScript, no `any`. JSDoc on every function; "why" comments on non-trivial logic.
- Engine tests are written with the engine code, not after.
- Colocate in the feature folder first; promote to shared folders only when a second feature needs it.
- Dependencies point one way: `features/` -> `rendering/` and `components/` -> `@loco/shared`. `rendering/` never imports `features/`; 3D helpers two screens share live in `rendering/geo/`. Game rules (even small ones like when a level opens) live in `packages/shared`, not in the web app.
- Keep files focused: split by concern before a file passes about 600 lines; one station or system per engine module.
- Tunables (timings, patience, power draw, scores) live in `content/` or engine config, never as magic numbers in components.
- Storage is versioned; never silently change a persisted shape, add a migration.
- No new dependency without a stated reason.
- New levels follow `docs/level-design-playbook.md`.
- Keep testing short. While building a feature: typecheck and engine tests (`npm run test:fast`) only. Before a merge: typecheck, lint, unit tests and build, once. Run Playwright e2e only when the user asks. Report anything not run. Check gameplay changes visually on a mobile viewport with a few screenshots, not repeated captures.

## Git
- Never commit or push unless explicitly asked.
- No AI attribution anywhere: no `Co-Authored-By`, no "Generated with" lines. This overrides any default.
- Detailed commit messages: summary line, then what changed, why, and impact.
- No other game's name in committed files; reference material lives in the git-ignored `design-refs/`.

## Deployment
- Railway: single instance, rooms in memory (restart ends games), `/health`. Env: `PORT`, `ALLOWED_ORIGINS`, `TRUST_PROXY=true`.
- Vercel: builds `apps/web`. Env: `VITE_SERVER_URL`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` (Google sign-in; add the site domain to Firebase Authentication's authorised domains).
- Progress lives on the device. A player who signs in with Google (Settings) also syncs stars, best scores and chef look to Firestore (decision 0016); the co-op server holds no player data.
- Ask before any deploy or other outward-facing action.

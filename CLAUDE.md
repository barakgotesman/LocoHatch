# Loco Hatch

Mobile-first, browser-based co-op cooking game set inside a food truck. Portrait, almost no text, 2-4 minute levels. Solo runs in the browser; co-op runs the same engine on a server.

**Full game design: [docs/spec.md](docs/spec.md).** Read the relevant section before building any gameplay, screen or visual. Settled and open decisions are in spec section 10 and `docs/decisions/`.

## Status
- **M1-M2 done; M3 (co-op) built and wired with the party flow; M4 art and audio merged.** Since the first art pass: 3D title screen over the poster, chef skins with hat colours, living chefs (eyes, idle acts, reactions), per-level environments and layouts for levels 1-4, Settings, How to play, and draft Terms and Privacy pages. **M5: all 20 levels are built** (five Tel Aviv districts of four, plan in `docs/decisions/0014-twenty-level-campaign.md`): sink and dirty plates (L7), spawn waves (L8), pita family, regulars and VIPs, ordered assembly (L9-11), combo tickets (L12), oven and pizza, order modifiers (L13-14), power (L15), fire (L16), rail cart, fish, wandering cat (L17-19) and the moving truck finale (L20). Known gaps: levels 9-20 are paced for the one-dish test bot so most sit below their difficulty targets (a pipelining bot and retune are in progress; L12, L17, L18 carry a temporary `breather: true`); lesson cards are missing for waves, regulars, ordered layers, combos and order twists; none of levels 7-20, the White City map or the new HUD cues has been seen on a real phone. Next: real-phone pass, performance, co-op polish, then deploys. Plan and open decisions: [docs/roadmap.md](docs/roadmap.md). Rules decided in M2: `docs/decisions/0002-m2-engine-rules.md`.
- M0 deploys (Vercel, Railway) are still not set up; ask the user before deploying. Repo: https://github.com/barakgotesman/LocoHatch (remote `origin`, branch `main`).
- Tap-to-queue passed the M1 feel check. Co-op is only proven with simulated phones so far. Terms and Privacy are drafts (contact email still a `TODO(owner)`), not legal advice.
- Update this section when a milestone is done.

## Stack
React + TypeScript (pinned to 6.x until typescript-eslint supports 7) + Vite + Tailwind + Zustand · Three.js via `@react-three/fiber` · Node + Socket.IO on Railway · Vercel for the web app · Zod shared by client and server · Vitest + Playwright (mobile viewport). npm workspaces monorepo.

## Commands
`npm run dev` (web, LAN-reachable for phone testing) · `npm run dev:api` · `npm run typecheck` · `npm run lint` · `npm test` / `npm run test:fast` (engine only) · `npm run e2e` · `npm run build`. Details in README. Dev-only URLs: `?unlock=all` opens every level on the map, `?level=N` starts level N directly.

## Layout
```
apps/web/src/     app/ features/ rendering/ api-client/ storage/ services/ components/
apps/api/src/     routes/ services/ repositories/ config/ server.ts
packages/shared/  engine/ (pure rules) · content/ (levels, recipes as data) · protocol/ (Zod messages)
tests/            E2E and integration
docs/             spec.md, architecture.md, protocol.md, decisions/
```

## Engine invariants (do not break)
- `step(state, commands) -> { state, events }` in `packages/shared/src/engine/` is the **only** place game rules live. No React, DOM, Three.js, Socket.IO, timers or `Math.random` in it.
- Fixed 50 ms tick (20 Hz) on every host. Hosts accumulate real time and call `step` per tick; never pass variable `dt` into rules.
- Seeded RNG lives in `GameState`. Same seed + same command log = same game. Write replay tests that rely on it.
- State is immutable: `step` never mutates its input.
- Levels, recipes, stations and upgrades are **data** in `content/`. Mid-campaign systems (power L8, dirty plates L7, fire L11, moving truck L12) are switched on by level data, never by checking a level number.
- Clients send intents only, never positions or scores. The server is the authority in co-op. Every socket message is Zod-validated and rate-limited.
- `rendering/` and `features/` only display state and send intents. A rule found in a component is a bug.

## Key game rules (summary; spec is authoritative)
- One item per chef. Dishes are built on plates on counters, then carried to the hatch.
- Burnt food is trashed; no fire before L11. No power system before L8.
- Streak resets only on an out-of-order serve or a customer walking out.
- One star must be reachable with no upgrades.
- Never add energy, lives, wait timers, paywalls, ads or purchases. No versus mode.

## Mobile realities
- Touch targets at least 44 x 44 pt; respect safe areas.
- iOS Safari has no Vibration API: haptics are a bonus, motion + sound must carry feedback alone.
- Unlock audio on the first user gesture.
- Never use color as the only signal; respect `prefers-reduced-motion`.
- Budget: 60 fps on recent phones (30 on mid-range), under 100 draw calls, playable in about 3 s on 4G with 3D lazy-loaded.

## Code rules
- Strict TypeScript, no `any`. JSDoc on every function; "why" comments on non-trivial logic.
- Engine tests are written with the engine code, not after.
- Colocate in the feature folder first; promote to shared folders only when a second feature needs it.
- Tunables (timings, patience, power draw, scores) live in `content/` or engine config, never as magic numbers in components.
- Storage is versioned; never silently change a persisted shape, add a migration.
- No new dependency without a stated reason.
- Keep testing short. While building a feature: typecheck and engine tests (`npm run test:fast`) only. Before a merge: typecheck, lint, unit tests and build, once. Run Playwright e2e only when the user asks. Report anything not run. Check gameplay changes visually on a mobile viewport with a few screenshots, not repeated captures.

## Git
- Never commit or push unless explicitly asked.
- No AI attribution anywhere: no `Co-Authored-By`, no "Generated with" lines. This overrides any default.
- Detailed commit messages: summary line, then what changed, why, and impact.

## Deployment
- Railway: single instance, rooms in memory (restart ends games), `/health`. Env: `PORT`, `ALLOWED_ORIGINS`, `TRUST_PROXY=true`.
- Vercel: builds `apps/web`. Env: `VITE_SERVER_URL`.
- No database in v1. Progress lives on the device.
- Ask before any deploy or other outward-facing action.

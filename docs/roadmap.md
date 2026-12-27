# Roadmap

**As of 2026-12-26.** Milestones follow `docs/spec.md` section 8. This file says where we are and what comes next; the spec stays authoritative for design.

## Where we are

| M | Deliverable | State |
|---|---|---|
| 0 | Repo, tooling, empty deploys | Repo and tooling done. **Vercel and Railway not set up** (needs the owner's go-ahead). |
| 1 | Grey-box solo | Done. Tap-to-queue passed the phone feel check. |
| 2 | Engine for levels 1-4 | Done: chopping, cheeseburger variants, fryer, dash, scoring, bot-based balance tests, per-level intro tutorials. See `docs/decisions/0002-m2-engine-rules.md`. |
| 3 | Co-op (2 players) | Built and wired: protocol, rooms, server game loop, party flow (Together holds the party, host picks the level on the map), remote host. Proven with two simulated phones in a browser test. **Not yet tried on two real phones.** |
| 4 | Art and audio pass | First full pass merged: rich 3D map with clouds and unlock reveal, redesigned kitchen, UI kit with Home, HUD, pause, results and lobby, original music and 29 sound effects. **Not yet judged on a real phone.** |
| 5 | Levels 5-12, Chill mode, upgrades | Not started. |
| 6 | Polish, onboarding, 3-4 player playtest | Not started. |

## Next: stabilise (first)
1. **Real-phone pass (owner).** Solo and, with the co-op server running, two phones. Note speed, sound, controls and anything that looks off. Everything below is reprioritised by what this finds.
2. **Performance.** The map and kitchen draw many triangles (about 100k-190k). Trim geometry, then measure on a mid-range phone against the budget: 60 fps (30 on mid-range), under 100 draw calls.
3. **Visual fixes already known:** calmer kitchen floor and rug pattern; combo flame icon reads as a droplet; empty map star slots look dark purple; tickets vanish without an exit animation; food needs a rim light or outline; customers and plated dishes still unchecked on screen.
4. **Flaky browser test:** the intro "rewatch" spec fails now and then when the machine is busy.

## Then: finish co-op (M3)
Done: chef colours, skins and hats in `game:start`; the party flow (Together holds the party, the host picks the level on the map, everyone starts together, the room returns to the party after a level and can play again); host promotion, close party, floating party bubble, "rejoining" state, share link.
- Still to do: quick emotes UI, QR code, server hardening review (rate limits, room cleanup) before it is public.
- Co-op results and coins for everyone (spec 6).
- Open: keep a party across a page reload (needs a versioned stored room code); let a phone join a game in progress as a spectator; unlock rules for guests who have not opened the host's level.

## Then: deploy (M0, needs a go-ahead)
Vercel for `apps/web` (`VITE_SERVER_URL`), Railway for `apps/api` (`PORT`, `ALLOWED_ORIGINS`, `/health`). Never deploy without asking first.

## Then: finish the art pass (M4)
Level fly-in, juice (screen shake, particles, score pops), per-stop themes for the kitchen (Beach, Night Market, Festival) and per-stop music, shadows on the map, motion polish across the UI, self-hosting the title font if wanted.

## Then: content (M5)
Each mid-campaign system is switched on by level data, never by checking a level number (`CLAUDE.md`).

| Level | New element | Engine work |
|---|---|---|
| 5 | Drink tap, lemonade | Two-item tickets |
| 6 | Blender, shakes | Combining ingredients |
| 7 | Sink | Dirty plates return and must be washed |
| 8 | Generator and fuse box | Power system (a level flag), power meter |
| 9 | Tacos, tortilla press, sauces | New assembly order |
| 10 | Combo meals | Multi-dish tickets |
| 11 | Fire and extinguisher | Fire (a level flag) |
| 12 | The truck drives | Unsecured items slide on turns |

Each level also needs: a layout, tutorial lesson data (the intro modal derives "what's new" from level data and a test fails if a lesson is missing), balance-test coverage, and its stop theme. Also in M5: Chill mode, truck upgrades and coins.

## Then: polish and release candidate (M6)
Onboarding, a 3-4 player crowding playtest, accessibility audit (reduced motion, never colour alone, touch targets), mid-range device performance, domain and trademark checks for the name.

## Decisions waiting for the owner
- Go-ahead to set up Vercel and Railway.
- Chill mode: does the fuse still blow, or is power disabled? (spec section 10, open question 2)
- Scoring and star thresholds: tune after real playtests.
- Title font: keep loading from Google Fonts, or bundle it.

## Working agreements
- Fast checks per feature (engine tests, typecheck); the full suite (lint, build, browser tests) once per milestone.
- One commit per feature, detailed message, no AI attribution lines.
- Subagents work in their own worktree and branch and are merged after the owner has seen screenshots.
- Never name another game in the repo. Reference images and style notes live in the git-ignored `design-refs/` folder.
- Ask before any deploy or other outward-facing action.

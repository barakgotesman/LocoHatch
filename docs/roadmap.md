# Roadmap

**As of 2026-12-28.** Milestones follow `docs/spec.md` section 8. This file says where we are and what comes next; the spec stays authoritative for design.

## Where we are

| M | Deliverable | State |
|---|---|---|
| 0 | Repo, tooling, empty deploys | Repo and tooling done. **Vercel and Railway not set up** (needs the owner's go-ahead). |
| 1 | Grey-box solo | Done. Tap-to-queue passed the phone feel check. |
| 2 | Engine for levels 1-4 | Done: chopping, cheeseburger variants, fryer, dash, scoring, bot-based balance tests, per-level intro tutorials. See `docs/decisions/0002-m2-engine-rules.md`. |
| 3 | Co-op (2 players) | Built and wired: protocol, rooms, server game loop, party flow (Together holds the party, host picks the level on the map), remote host. Proven with two simulated phones in a browser test. **Not yet tried on two real phones.** |
| 4 | Art and audio pass | Merged: rich 3D map with clouds and unlock reveal, redesigned kitchen, UI kit, original music and 29 sound effects, a 3D title screen over the poster (3D logo and truck, wide-window layout), 9 chef skins with hat colours, living chefs (moving eyes, idle acts, reactions; see `docs/decisions/0004-chef-animation-layers.md`), per-level environments and layouts for levels 1-4 (`docs/decisions/0003-level-environments-and-layouts.md`), Settings, How to play, Terms and Privacy drafts. **Not yet judged on a real phone.** |
| 5 | 20 levels, Chill mode, upgrades | **20 levels built** (see "Then: content"). Chill mode, truck upgrades and coins not started. |
| 6 | Polish, onboarding, 3-4 player playtest | Not started. |

## Next session: start here (handoff, 2026-12-28)
State: all 20 levels are merged on `main`; typecheck, lint, 541 tests and build pass. **22 commits are not pushed** (push only when the owner says so; `origin/main` is at the earlier merge). Nothing is deployed.

To do, in this order:
1. **Ask the owner about pushing `main`** (the new README is the public landing page).
2. **Look at it on a phone** (owner): `npm run dev:lan`, then `?unlock=all`. Never seen yet: levels 7-20, the White City map region, the combo ticket, and the wave, fire, power, truck and cart cues. Fix what is wrong; everything else below is reprioritised by it.
3. **Lesson cards and ticket UI** for regulars/VIPs (L10: a face or name on the ticket, a VIP cue, a results line) and order twists (L14: a ticket badge for extra / hold / well done). Cards exist for stations, ingredients, waves, combos, ordered dishes and the truck.
4. **Difficulty of levels 12-20**: structural changes (bigger menus, layouts, extra twists), not tighter timers (see "Then: content"). Re-derive stars for 18-20 with the pipelined bot. Remove the temporary `breather: true` on levels 12 and 18 when the numbers allow.
5. **Housekeeping**: move levels 1-6 from `content/levels.ts` into `content/campaign/level0N.ts` (golden tests prove nothing changed); add a sign or guide entry for the `cart` station; decide on shooing the cat (needs a protocol command).
6. **Git cleanup**: about 27 stale agent worktrees and `worktree-agent-*` branches are left over (all merged). Remove them with `git worktree remove` and `git branch -d` after checking nothing is unmerged.
7. Then the older list below: performance, co-op polish, deploys (ask first), art pass, Chill mode and upgrades.

Decisions waiting for the owner are listed further down; the postcard-name question (names now follow the district, so levels 2 and 3 changed emblem) is new.

## Next: stabilise (first)
1. **Real-phone pass (owner).** Solo and, with the co-op server running, two phones. Note speed, sound, controls and anything that looks off. Everything below is reprioritised by what this finds.
2. **Performance.** The map and kitchen draw many triangles (about 110k-190k), and a 4-chef co-op kitchen is at 97 draw calls on level 2 (budget 100), so the kitchen has no headroom left; each chef costs 6 calls. Trim geometry, then measure on a mid-range phone against the budget: 60 fps (30 on mid-range), under 100 draw calls.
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
- Postcard: a shareable picture of the truck, chefs and stars, made on the device (decision 0008). Built; needs a real-phone check of the share sheet on iOS Safari and Android Chrome.

## Then: content (M5)
All 20 levels are built and merged (five Tel Aviv districts of four; plan and per-level table in `docs/decisions/0014-twenty-level-campaign.md`, summary in spec section 4). Systems are switched on by level data, never by level number (`CLAUDE.md`).

Known gaps, in the order to fix them:
1. **Difficulty.** A pipelining bot (`engine/testing/pipelineBot.ts`) now plays every level with 0 burnt food and 0 walk-outs, and the old one-dish bot is kept as the floor (a beginner must still reach 1 star). Levels 9-17 were retuned with it and their stars re-derived; levels 18-20 were not. Scores now (target in brackets): 9: 78 (98), 10: 96 (110), 11: 94 (118), 12: 88 (130), 13: 80 (120), 14: 104 (128), 15: 102 (138), 16: 102 (150), 17: 84 (135), 18: 75 (148), 19: 89 (160), 20: 117 (175). The targets cannot be reached by pacing alone (customers walk out first); they need structural changes (a bigger menu, layout, extra twists). Levels 12 and 18 keep a temporary `breather: true`. Levels 10, 11 and 20 lose a customer on some extra seeds (6-8), so they are tight.
2. **Menus.** Done: level 14 has falafel pita and a removable topping (hummus); level 16 has falafel pita and shakshuka.
3. **Lessons and ticket UI.** Cards exist for stations, ingredients, waves, combos, ordered dishes and the truck. Regulars and VIPs (L10) and order twists (L14) have no card and no ticket face or badge yet.
4. **Real-phone pass for levels 7-20**, the White City map region, and the wave, fire, power, truck and cart cues: none has been seen on a phone, and co-op use of the rail cart is only tested on one engine.
5. **Housekeeping.** Move levels 1-6 into `content/campaign/` so the folder holds every level; the movers system has no shooing the cat (needs a protocol command); postcard names now follow the district (levels 2-3 changed emblem); a server-to-client content-version announcement is not built (see `docs/protocol.md`).

Also in M5: Chill mode, truck upgrades and coins.

## Then: polish and release candidate (M6)
Onboarding, a 3-4 player crowding playtest, accessibility audit (reduced motion, never colour alone, touch targets), mid-range device performance, domain and trademark checks for the name.

## Decisions waiting for the owner
- Go-ahead to set up Vercel and Railway.
- Chill mode: does the fuse still blow, or is power disabled? (spec section 10, open question 2)
- Scoring and star thresholds: tune after real playtests.
- Title font: keep loading from Google Fonts, or bundle it.
- Party flow: leaving a running game from the pause menu also leaves the party (alternative: back to the party screen); joining a party that is mid-level is refused (alternatives: wait for the next level, or spectate); a page reload drops the party (needs a stored room code); the host may pick any level they have open, even one a guest has not unlocked.
- Terms and Privacy: review the drafts and fill the contact email (`TODO(owner)` in `apps/web/src/content/legal.ts`); a lawyer's review if the game is ever monetised or aimed at children.
- Level environments: only a thin strip of scenery shows beside the truck; a taller camera shows more but shrinks the kitchen.

## Working agreements
- Fast checks per feature (engine tests, typecheck); the full suite (lint, build, browser tests) once per milestone.
- One commit per feature, detailed message, no AI attribution lines.
- Subagents work in their own worktree and branch and are merged after the owner has seen screenshots.
- Never name another game in the repo. Reference images and style notes live in the git-ignored `design-refs/` folder.
- Ask before any deploy or other outward-facing action.

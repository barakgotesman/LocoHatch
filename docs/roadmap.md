# Roadmap

**As of 2026-12-27.** Milestones follow `docs/spec.md` section 8. This file says where we are and what comes next; the spec stays authoritative for design.

## Where we are

| M | Deliverable | State |
|---|---|---|
| 0 | Repo, tooling, empty deploys | Repo and tooling done. **Vercel and Railway not set up** (needs the owner's go-ahead). |
| 1 | Grey-box solo | Done. Tap-to-queue passed the phone feel check. |
| 2 | Engine for levels 1-4 | Done: chopping, cheeseburger variants, fryer, dash, scoring, bot-based balance tests, per-level intro tutorials. See `docs/decisions/0002-m2-engine-rules.md`. |
| 3 | Co-op (2 players) | Built and wired: protocol, rooms, server game loop, party flow (Together holds the party, host picks the level on the map), remote host. Proven with two simulated phones in a browser test. **Not yet tried on two real phones.** |
| 4 | Art and audio pass | Merged: rich 3D map with clouds and unlock reveal, redesigned kitchen, UI kit, original music and 29 sound effects, a 3D title screen over the poster (3D logo and truck, wide-window layout), 9 chef skins with hat colours, living chefs (moving eyes, idle acts, reactions; see `docs/decisions/0004-chef-animation-layers.md`), per-level environments and layouts for levels 1-4 (`docs/decisions/0003-level-environments-and-layouts.md`), Settings, How to play, Terms and Privacy drafts. **Not yet judged on a real phone.** |
| 5 | Levels 5-20, Chill mode, upgrades | Started: multi-step engine (chains, combine machines, toaster, sauce), levels 5-6, difficulty table. Plan for 7-20 (`docs/decisions/0014-twenty-level-campaign.md`) and the per-level playbook: `docs/decisions/0009-multi-step-recipes-and-level-plan.md`, `docs/level-design-playbook.md`. |
| 6 | Polish, onboarding, 3-4 player playtest | Not started. |

## Next: stabilise (first)
1. **Real-phone pass (owner).** Solo and, with the co-op server running, two phones. Note speed, sound, controls and anything that looks off. Everything below is reprioritised by what this finds.
2. **Performance.** The map and kitchen draw many triangles (about 110k-190k), and a 4-chef co-op kitchen is at 97 draw calls on level 2 (budget 100), so the kitchen has no headroom left; each chef costs 6 calls. Trim geometry, then measure on a mid-range phone against the budget: 60 fps (30 on mid-range), under 100 draw calls.
3. **Visual fixes already known:** calmer kitchen floor and rug pattern; combo flame icon reads as a droplet; empty map star slots look dark purple; tickets vanish without an exit animation; food needs a rim light or outline; customers and plated dishes still unchecked on screen.
4. **Flaky browser test:** the intro "rewatch" spec fails now and then when the machine is busy.

## Task: documentation cleanup (owner request, 2026-12-28)
Why: there are 27 markdown files (about 1,800 lines), and CLAUDE.md has grown a long status paragraph that belongs here, not there. Rule going forward: **CLAUDE.md is the architect's view** (what the system is, the invariants, the layout, the commands, the code rules). **docs/spec.md is the only place that explains the gameplay.** Progress and plans live here in the roadmap. Decisions are history.
1. CLAUDE.md: cut the Status section to three lines (milestone, deploy state, a pointer to this roadmap); move the M5 level list and the known-gaps list into this file; keep Stack, Commands, Layout, Engine invariants, Mobile realities, Code rules, Git and Deployment; shrink "Key game rules" to the few rules an engineer must never break and point to the spec for the rest.
2. docs/spec.md: bring section 4 (campaign) and the dish, station and twist tables in line with ADR 0014 and ADR 0009 so the spec alone explains the gameplay; drop duplicated rules from the ADRs.
3. docs/decisions: add a one-line-per-ADR index (`docs/decisions/README.md`); mark superseded parts (the level table in 0009 and the backlog in the playbook are superseded by 0014); fold the tiny ADRs (0002 into 0009, 0013 and 0015 are short enough to stay) only if nothing links to them.
4. docs/level-design-playbook.md: refresh the current difficulty table and delete the stale backlog; docs/art/level-design-proposals.md (199 lines, written before the levels existed): archive or delete after checking what still applies; check that design-refs/ stays git-ignored and out of the repo docs.
5. Check every link between the files after the move (a search for each moved filename), then run the lint and tests once.
Done when: CLAUDE.md fits on one screen of rules, the spec explains all 20 levels, and every ADR is listed in the index.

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
Each mid-campaign system is switched on by level data, never by checking a level number (`CLAUDE.md`).

| Level | New element | Engine work |
|---|---|---|
| 5 | Drink tap, lemonade | Built (combine machines; two things on one plate) |
| 6 | Blender, shakes, toaster, steak, salad | Built (unattended machine) |
| 7 | Dish Pit: sink | Dirty plates return and must be washed (plate limit built, decision 0011; the dirty path is one extension point, `recyclePlate`) |
| 8 | Sunset Rush: waves | Spawn waves (a level flag; touches `updateTickets`) |
| 9 | Pita Kiosk: pita family | Pita, falafel, hummus; an arrival level and a breather |
| 10 | Cafe Dizengoff: regulars and VIPs | `regulars` twist (decision 0006) |
| 11 | Sabich Stand: ordered assembly | Recipe flag: layers must go on in order |
| 12 | Habima Interval: combo tickets | Multi-dish tickets in a rush; district gate |
| 13 | Carmel Pizza: oven | Long unattended machine; an arrival level and a breather |
| 14 | Shuk Slices: modifiers and slices | `modifiers` twist (decision 0005) plus slice orders |
| 15 | Allenby Wiring: power | Power system (a level flag), power meter, fuse box |
| 16 | Florentin Flames: fire | Fire (a level flag), extinguisher; district gate |
| 17 | Flea Market: rail cart | First moving obstacle; positions are a pure function of the tick |
| 18 | Old Port Fish: fish and chips | Fish on the fryer |
| 19 | Clock Tower Cats: wandering cat | Obstacle that opens and closes routes |
| 20 | Drive to the Festival: the truck drives | Unsecured items slide on turns; finale remix |

Plan, difficulty targets, co-op hooks, obstacle rules, the content bank and replay modes: `docs/decisions/0014-twenty-level-campaign.md`. Releases: R1 levels 1-12, R2 13-16, R3 17-20. Built so far for the map: district data, the White City region and an environment for every id 1-20.

Each level also needs: a layout, tutorial lesson data (the intro modal derives "what's new" from level data and a test fails if a lesson is missing), balance-test coverage, and its stop theme. Also in M5: Chill mode, truck upgrades and coins.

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

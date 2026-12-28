# 0014: The 20-level campaign

**Date:** 2026-12-28
**Status:** accepted as the plan. Levels 1-6 are built; 7-20 are specified here and built one at a time with `docs/level-design-playbook.md`. District data, the map region for the White City and the environments for 7-20 are built (see "What is already in the repo").

## Context
The first plan had 12 levels in 4 stops. The owner wants a longer road trip along the Tel Aviv coast: 20 levels in 5 districts of 4, released in three drops. The district is the unit of art, music, light and pacing; each district has one "arrival" level that teaches, a build-up, and a "gate" level that tests what the district taught. The ground rules of `CLAUDE.md` stay: one new element per level, systems switched on by level data (never a level number), one star reachable without upgrades, no energy, lives, timers that block play, ads or purchases.

## Decision 1: districts and levels

| District (region, light) | # | Level | New element | Cost | Menu | Target | Role |
|---|---|---|---|---|---|---|---|
| **Office Park** (office, noon) | 1 | Lunch | Classic burger: bun and grilled patty | built | burger | 50 | teach |
| | 2 | Salad Days | Cutting board | built | burger, salad bits | 59 | teach |
| | 3 | Say Cheese | Cheeseburger variants | built | cheeseburger | 59 | test |
| | 4 | Fry Day | Fryer | built | burger, fries | 59 | gate |
| **Gordon Beach** (beach, afternoon to sunset) | 5 | Lemonade Stand | Drink tap | built | burger, fries, lemonade | 73 | arrival |
| | 6 | Shake Shack | Blender, toaster, steak, salad | built | plus shakes, steak, salad | 87 | build-up |
| | 7 | Dish Pit | **Sink**: dirty plates return and must be washed | M | level 6 menu | 95 | build-up |
| | 8 | Sunset Rush | **Waves**: a calm gap, then a burst | M | level 6-7 menu | 104 | gate |
| **White City** (whiteCity, golden hour to early evening) | 9 | Pita Kiosk | **Pita family**: pita, falafel, hummus, salad in a pita | M | pita, falafel pita, lemonade | 98 | arrival, breather |
| | 10 | Cafe Dizengoff | **Regulars and VIPs** (`regulars`) | M | pita, coffee drinks, toast | 110 | build-up |
| | 11 | Sabich Stand | **Ordered assembly**: layers must go on in order | M | sabich, pita | 118 | build-up |
| | 12 | Habima Interval | **Combo tickets**: several dishes per ticket, in a theatre-break rush | M | combos of earlier dishes | 130 | gate |
| **Carmel Market** (market, dusk to night) | 13 | Carmel Pizza | **Oven**: a long unattended machine | L | pizza, salad, drinks | 120 | arrival, breather |
| | 14 | Shuk Slices | **Order modifiers** and **slices** (half and quarter orders) | M | pizza by the slice, modifiers | 128 | build-up |
| | 15 | Allenby Wiring | **Power**: generator, fuse box, brown-out (`power`) | L | level 13-14 menu | 138 | build-up |
| | 16 | Florentin Flames | **Fire** and extinguisher (`fire`) | L | grill-heavy menu | 150 | gate |
| **Jaffa Port** (festival, sunset to festival night) | 17 | Flea Market | **Rail cart**: the first moving obstacle | L | a mix of the earlier menus | 135 | arrival |
| | 18 | Old Port Fish | **Fish and chips** on the fryer | M | fish, chips, lemonade | 148 | build-up |
| | 19 | Clock Tower Cats | **Wandering cat** obstacle | M | level 18 menu plus drinks | 160 | build-up |
| | 20 | Drive to the Festival | **The truck drives**: items slide on turns; finale remix | L | remix of every menu | 175 | finale |

Cost is engine and content work: S (data only), M (an extension point and tests), L (a new system with state, co-op rules and balance-bot support).

Power, fire and the moving truck moved on purpose from levels 8, 11 and 12 to levels 15, 16 and 20. They are the three systems that change how the whole kitchen works, so the player should have the full menu, the sink, waves and combos mastered before the kitchen starts to fight back. Waves (was 13) and the sink (was 7) now come first because they are cheap and teach pressure.

## Decision 2: pacing rules
- **Sawtooth per district.** The arrival level drops 8-15 % below the previous district's gate (9 is 98 against 8 at 104; 13 is 120 against 12 at 130; 17 is 135 against 16 at 150). Then a build-up of 5-10 % per level, then the gate.
- **Soft ceiling near 190-200** on `npm run difficulty`. Level 20 targets 175; the headroom is for the replay modes and for future districts, not for a steeper campaign.
- One new element per level; never two engine systems in one level; teach levels are followed by test levels.
- **Co-op hook per district:** Gordon Beach (hand a plate across the sink), White City (one chef on the pass, one on the kiosk: VIPs and combos need two voices), Carmel Market (one chef keeps the fuse box and the extinguisher), Jaffa Port (one chef steadies cargo on the moving truck). A hook is a layout and ticket-mix choice first; a new co-op rule only where a level needs it.
- **Upgrade per system** (truck upgrades are bought with coins, never needed for one star): sink gets a faster tap; waves get a bigger rest between bursts; pita gets a second press; regulars get a longer patience bonus; the oven gets a second tray; power gets a bigger fuse; fire gets a wall sprinkler; the moving truck gets tie-down straps.

## Decision 3: moving obstacles (levels 17, 19, 20)
Moving things must never make the game unfair or unreadable:
1. **Positions are a pure function of the tick** (`position = f(level data, tick)`). No random walk, no per-client state. Same seed and command log still give the same game, and co-op clients can draw obstacles from the server's tick alone.
2. **Never move a tap target.** Stations, plates and the hatch do not move. Obstacles occupy floor cells only, so a tap on a station always means the same station.
3. **Never block the only route for longer than about 2 seconds.** A cart, cat or crate may close a lane briefly; it must always reopen.
4. **A CI test checks reachability on every tick of the cycle**: for each level with obstacles, every station is reachable from every chef start cell on every tick of the obstacle cycle, and the longest continuous closure of any route is at most 40 ticks (2 s at 20 Hz). A level that fails does not merge.
5. Obstacles are data in the level (path, period, phase). The moving truck (20) is the same rule applied to the kitchen itself: unsecured items slide on turns, and turns are scheduled by data.

## Decision 4: releases
- **R1: levels 1-12** (four districts and the White City). Needs: sink, waves, pita family, regulars and VIPs, ordered assembly and combo tickets. Most of these already have engine groundwork (modifiers, regulars, plate limit).
- **R2: levels 13-16** (Carmel Market). Needs the oven, modifiers with slices, power and fire.
- **R3: levels 17-20** (Jaffa Port). Needs obstacles, the fish dishes and the moving truck.
Slots past the built levels show as "coming soon" under clouds on the map. A co-op room whose phones were built from different content refuses to start (`contentMismatch`, content version in the handshake; `docs/protocol.md`), so a release never strands half a party.

## Decision 5: the content bank for future districts
Not scheduled. Each line is one future "new element".
- **Machines:** coffee grinder and espresso machine, ice-cream machine, juicer, rotisserie, tandoor, dough mixer and proofing drawer, waffle iron.
- **Heat stations:** griddle with two zones, deep fryer basket pairs, steamer, wok.
- **Mechanics:** a prep fridge hand-off between chefs, a delivery crate that arrives on a timer, a stock-out (a crate empties and needs refilling), a to-go bag step, tip jar and coins.
- **Moving obstacles:** a ferry deck that tilts, a delivery scooter that crosses the lane, a tide that floods one floor cell.
- **Customers:** tourists (slow, generous), regulars with a favourite, critics (one hard ticket, big bonus), kids with simple orders, a queue that grows when ignored.
- **Dishes:** burek, shakshuka, malabi, kanafeh, grilled fish, halva ice cream, a seasonal set per district.

## Decision 6: replay modes
After the campaign, levels stay playable in modes that use the same engine and data:
- **Daily Shift:** one seeded level per day from the campaign pool (same seed for everyone, so a result is comparable); no streak pressure, nothing lost by skipping.
- **Endless Rush:** one kitchen, tickets that ramp until the player stops; best score kept on the device.
- **Remix:** the campaign's dishes and twists combined by a seed (level 20 is the first one).
- **Mastery stars:** optional challenges per level (no burnt food, no walkouts, a combo target). They add stars to the map but never gate a level, and one star stays reachable with no upgrades.
None of them adds energy, lives, wait timers, ads or purchases.

## What is already in the repo
- `packages/shared/src/content/districts.ts`: the five districts as data (region id, level ids, time of day, teaser). The web map builds its stops from it; adding a district is a data entry plus a region look and dresser (`apps/web/src/features/map`).
- A White City map region (roundabout fountain at the gate, Bauhaus and balcony blocks, kiosks, palms, cats, a bike lane) and Tel Aviv street-sign plates for its level pads.
- `LEVEL_ENVS` has an environment for every id 1-20, with a test. Only the existing four scenery sets are used; dedicated beach and port sets are a rendering task.
- `CONTENT_VERSION` and the optional `contentVersion` in `room:create` / `room:join`.

## Not done
- Levels 7-20 themselves (other work is adding them one by one).
- A server-to-client version announcement, so a phone could warn before its first create or join (open item in `docs/protocol.md`).
- The obstacle reachability test and the obstacle data model, until level 17 is built.
- A real-phone check of the new map region.

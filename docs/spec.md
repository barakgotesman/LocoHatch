# Loco Hatch: Game Spec v0.2

A mobile-first, browser-based co-op cooking game set inside a food truck.
Orders come in at the hatch. You prep ingredients, build the dish, serve it.

- **Platform:** mobile browser, portrait first. Desktop works too.
- **Players:** 1 solo, or online co-op. Tuned for 2 at launch; the engine and protocol support up to 4 (see section 10).
- **Session:** 2-4 minutes per level.
- **Language:** English, with almost no text. Icons, color, motion and sound carry the meaning.
- **Business model:** free. No ads, no purchases in v1. Do not build hooks for monetization.

Changes from v0.1 are recorded in [decisions/0001-spec-v0.2.md](decisions/0001-spec-v0.2.md).

---

## 1. What makes it fun

Goal: "one more round". Every system below serves that.

| Hook | How it works in the game | Why the player stays |
|---|---|---|
| Instant feedback | Every tap answers with motion and sound within 100 ms, plus a light haptic where the device supports it | Acting feels good on its own |
| Flow | Orders arrive slightly faster as you improve; short calm gaps between waves | Busy, but never hopeless |
| Combo streak | Consecutive in-order serves raise the multiplier (x2, x3, x4) with rising music | Something precious to protect |
| Perfect timing | Pull food inside a short golden window for a bonus | Skill keeps growing after the recipe is learned |
| Almost there | Results show the exact gap to the next star; retry is one tap | "I was so close" |
| Visible growth | Coins buy truck upgrades: faster grill, extra burner, bigger plate rack, lights and paint; more power once the generator exists (L15+) | The truck becomes yours |
| Something new | Each level adds one dish or tool; the next one is teased on the map | Curiosity |
| Rush hour | Last 30 seconds: more orders, double tips | Every level ends on a peak |
| Regulars | Recurring customers with a favorite order; a rare VIP with a big tip | Faces to recognize and please |
| Team moments | Shared combo, flick-pass saves, end-of-level awards ("fastest chopper", "fire hero") | Stories to laugh about with a friend |

**Fairness rules**
- A mistake is cheap to fix: trash the item and carry on. Trashing never breaks the streak.
- One star is always reachable without upgrades. Upgrades make three stars easier.
- No energy, no lives, no waiting timers, no paywalls.

---

## 2. Core loop

```
Ticket appears -> Gather -> Prep (chop / grill / fry / blend) -> Plate -> Serve at hatch -> Score + tip
```

### Controls
| Gesture | Result |
|---|---|
| Tap a station | Chef walks there and does the obvious action (take, drop, chop, plate, serve) |
| Tap an empty floor tile | Chef walks there (useful for positioning and getting out of the way) |
| Tap several targets | Actions queue (up to 3), shown as numbered dots. A 4th tap is rejected with a small shake. |
| Swipe from your chef to a teammate or counter | **Flick pass**: toss a raw ingredient |
| Long-press your chef | Clear the queue |
| Double-tap the floor | Dash there |

Haptics use the Vibration API, which iOS Safari does not support. On iOS, motion and sound must carry the feedback alone.

### Carrying and plates
- A chef holds **exactly one thing**: an ingredient, a cooked item, or a plate.
- Dishes are built **on a plate sitting on a counter**: drop ingredients onto it one by one. A plate in hand can also receive an item from a station (e.g. tap the grill holding a plate to plate the patty).
- The finished plate is carried to the hatch and served.
- **Plates are limited** (decision 0011). Each level has a fixed number of plates in one shared pool (generous in levels 1-6: open orders + 1 per chef). Tapping a rack with empty hands takes one; if the pool is empty the tap is blocked (shake). Tapping a rack while holding an **empty** plate puts it back; a plate with food cannot be returned (trash or serve it).
- **Levels 1-6:** a served or trashed plate returns to the pool at once.
- **Level 7+:** served plates come back dirty to a return slot and must be washed at the sink before reuse. The bigger-rack upgrade adds plates.

### Rules
- Chopping progresses only while a chef stays at the board.
- Grilling and frying continue unattended. Too long means **burnt**: the item must be trashed.
- **Fire** (from level 16): a burnt item left on the heat catches fire, which spreads to neighboring stations until put out with the extinguisher. Before L16 there is no fire; this is a per-level flag, not hardcoded.
- A dish is accepted only if it matches an open ticket. Wrong or burnt food goes to the trash.
- **Streak:** serving the **oldest open ticket** raises the multiplier. It resets when you serve any other ticket, or when a customer walks out. Trashing, burning and fuse blows do not reset it.
- Faster service means a bigger tip.
- Each level introduces its new element with an animated ghost hand, without text.

### Dishes and stations
| Family | Dishes | Made with |
|---|---|---|
| Burgers | burger, lettuce / tomato / onion / cheese variants, deluxe, special, steak burger | crates, grill, board, toaster (steak burger bun), sauce |
| Sides | fries, falafel | fryer |
| Drinks | lemonade, strawberry and chocolate shakes | tap (attended), blender (unattended) |
| Pita | hummus pita, falafel pita, sabich (layers in order) | toaster, hummus and tahini dispensers, fryer, grill |
| Pizza | margherita, pepperoni, veggie, hawaiian, and the same cut into slices | pizza table, oven (slow, unattended), board |
| Fish | fish and chips, fish pita | fryer |
| Salad | salad | board only |
Stations: crate, sauce dispenser, plate rack, counter, board, grill, fryer, toaster, oven, tap, blender, pizza table, sink, generator, fuse box, extinguisher, rail cart, trash, hatch. Levels, recipes and stations are data (`packages/shared/src/content/`).

### Systems a level can switch on
Each is a flag in the level's data, never a check on the level number, and each is introduced by one level (decision 0014).
- **Waves** (L8): customers arrive in bursts with a calm gap; a rising tone and chevrons warn 3 s ahead.
- **Dirty plates and the sink** (L7): used plates return dirty and are washed at the sink.
- **Regulars and VIPs** (L10): returning customers who tip for their favourite dish, and a rare impatient VIP.
- **Ordered assembly** (L11): a dish whose layers must go on in the order the ticket stacks them.
- **Combo tickets** (L12): one ticket asking for 2-3 dishes, served plate by plate, one shared timer, a bonus for finishing all.
- **Order modifiers** (L14): "extra", "hold the topping", "well done" and "special" on a ticket.
- **Power** (L15): see below.
- **Fire** (L16): see Rules.
- **Moving obstacles** (L17, L19): a rail cart that carries a station between two halves of the kitchen, and a wandering cat that blocks tiles. Their positions are a pure function of the tick, so they are identical on every phone; a cart is only usable while it waits at a stop, and nothing may cut a station off for long.
- **The moving truck** (L20): at scheduled turns, loose items on counters slide one tile; nothing is lost or burnt, and items in hands, on stations and in racks are safe.

### Signature mechanic: the generator (level 15+)
The truck has limited power. Each appliance draws a number of power units. Switch on too much and the **fuse blows**: everything stops until someone runs to the fuse box. It turns cooking into a planning puzzle and gives co-op a natural "power manager" role.

Before level 15 there is no power system at all: no meter, no fuse box, no power upgrade.

---

## 3. Modes

| Mode | Pressure | Customers | Goal |
|---|---|---|---|
| **Chill** | No timers, nothing burns | Wait forever, never angry | Relax, learn recipes |
| **Rush** (campaign) | Level timer | Patience ring; they leave when it empties | 1-3 stars |

Version 2 ideas: endless mode, daily challenge with a leaderboard (seeded orders make this cheap).

A competitive versus mode was considered and dropped (see decisions).

---

## 4. Campaign: a road trip in 5 districts, 20 levels

Each level adds **one** dish or tool. Five districts of four levels each; the full plan (costs, menus, difficulty targets, co-op hooks, moving-obstacle rules, releases, replay modes) is `docs/decisions/0014-twenty-level-campaign.md`, and the districts themselves are data in `packages/shared/src/content/districts.ts`.

| # | District | New element | Teaches |
|---|---|---|---|
| 1 | Office Park (lunch) | Classic burger: bun + grilled patty | Tap, grill, plate, serve |
| 2 | Office Park | Cutting board: lettuce, tomato | Chopping |
| 3 | Office Park | Cheeseburger variants | Reading tickets |
| 4 | Office Park | Fryer: fries | Two timers at once |
| 5 | Gordon Beach | Drink tap: lemonade | Two-item tickets |
| 6 | Gordon Beach | Blender: shakes (also toaster, steak, salad) | Combining ingredients |
| 7 | Gordon Beach | Dish Pit: sink, dirty plates must be washed | A chore that blocks service |
| 8 | Gordon Beach | Sunset Rush: **waves** of customers | Pacing, recovering after a burst |
| 9 | White City | Pita Kiosk: the pita family | A fresh start (arrival, breather) |
| 10 | White City | Cafe Dizengoff: regulars and VIPs | Priorities |
| 11 | White City | Sabich Stand: ordered assembly | Building in the right order |
| 12 | White City | Habima Interval: combo tickets | Coordinating several stations |
| 13 | Carmel Market | Carmel Pizza: **oven** (long unattended machine) | Juggling a slow machine (arrival, breather) |
| 14 | Carmel Market | Shuk Slices: order modifiers and slices | Reading special orders |
| 15 | Carmel Market | Allenby Wiring: **generator and fuse box** | Power planning |
| 16 | Carmel Market | Florentin Flames: **fire and extinguisher** | Crisis handling |
| 17 | Jaffa Port | Flea Market: rail cart, the first moving obstacle | Timing around a moving thing (arrival) |
| 18 | Jaffa Port | Old Port Fish: fish and chips on the fryer | Reusing a station for a new dish |
| 19 | Jaffa Port | Clock Tower Cats: a wandering cat obstacle | Routes that open and close |
| 20 | Jaffa Port | Drive to the Festival: **the truck drives**, unsecured items slide on turns | Finale (remix) |

Power, fire and the moving truck moved from levels 8, 11 and 12 to levels 15, 16 and 20 on purpose: they change how the whole kitchen works, so the player meets them only after the full menu, the sink, waves and combos are familiar. Each district opens with an easier "arrival" level and ends on a "gate" test (a difficulty sawtooth).

**Scaling by player count:** order frequency and star thresholds scale with player count (1-2 at launch, data ready for 3-4). Level layouts for 2+ players split some stations to the two ends of the truck, so passing matters.

**Ticket patience starting point (to be tuned in playtests):** 60s for one-step dishes, 90s for combos.

---

## 5. Visual and audio direction

**Brief:** a food truck you want to hang out in. Stylized, not realistic, not childish, readable on a phone at a glance.

### Design rules (apply to any palette)
| Rule | Target |
|---|---|
| Color has jobs | Environment is calm; food and things you can tap are the most saturated objects on screen |
| Readability first | Value contrast separates chef, station and floor even in grayscale |
| Never color alone | Every state has a shape or icon too (ring, flame, check) |
| Contrast | Text at least 4.5:1, large text and HUD icons at least 3:1 |
| Touch targets | At least 44 x 44 pt. A 7-column truck on a 390 pt wide phone gives about 55 pt per cell |
| Safe areas | HUD respects notches and the home indicator |
| Silhouettes | Each ingredient is recognizable by outline alone |

### The look: a soft-lit miniature diorama
Reference: the approved [3D look test](https://claude.ai/artifact/Ma8iCQ9Us2Dj8pHQCrZwhv). It sets the principles; detail will be added on top of them.

**Shapes**
- Real 3D, built from rounded boxes, cylinders, spheres and capsules. Every edge is beveled; nothing is razor sharp.
- Chunky, slightly oversized food and tools, so each station reads from above.
- Ingredients are shown physically (patties on the grill, fries in the basket, tomatoes on the board), not as flat icons.

**Materials and light**
- `MeshStandardMaterial` with soft environment reflections. Matte for most surfaces, metal for steel counters. No outlines, no cel shading.
- One sun or moon light with soft shadows, a sky/ground fill light, and warm point lights inside the truck.
- Filmic tone mapping with a light bloom, only on real light sources (bulbs, neon, embers, gauges).

**Composition**
- Portrait frame, truck running top to bottom: serving hatch at the top, cab at the bottom.
- Truck walls are low so the whole kitchen is visible.
- Stations line both side walls, with a prep island in the middle that creates walking routes.
- A patterned two-tone floor gives a sense of the grid and of distance.
- Beyond the hatch: striped awning, neon sign, the customer queue with patience rings.
- Around the truck: string lights, umbrellas, tables and crates, so the world continues past the screen edges.

**Life**
- Something always moves: steam, chefs bobbing while working, customers shifting in line.

**Characters**
- Compact stylized adults: capsule body, cap, small dot eyes; chefs wear aprons. Each has a distinct color.
- No giant cartoon eyes, no animal mascots.

**HUD**
- White ticket cards at the top with food icons and a patience bar; score, combo and timer pills below them.
- Power meter at the bottom, shown only in levels with a generator (L15+). No text where an icon works.

### Color themes
One scene, swappable themes. Night is the default; the others serve as level moods and truck paint jobs.

| Role | Night market | Painted truck | Golden hour |
|---|---|---|---|
| Sky | `#141128` | `#9FC4EE` | `#F2A27F` |
| Truck body | `#1F8A91` | `#2547C9` | `#6FC3A4` |
| Trim | `#FFC857` | `#F4A81D` | `#F7B32B` |
| Accent | `#FF4F81` | `#E8432E` | `#E4472F` |
| Floor (two tones) | `#CFC8E0` / `#6D648F` | `#F5F7F6` / `#E8432E` | `#EEF0F2` / `#8EA3B8` |
| Street | `#242040` | `#8D93A6` | `#B9735F` |

Colors are set per role, never per object, so a new theme is one table entry.

### Detail backlog (art milestone)
- Richer character models and animation: walking, chopping, carrying.
- Station states: cooking progress, burning, smoke, fire.
- More truck detail: utensils, shelves, labels, wear.
- Serve, combo and coin effects.
- Sound and haptics. Audio must be unlocked by the first user gesture (mobile autoplay rules).

### Level intro: the fly-in
| Time | Shot | What the player sees |
|---|---|---|
| 0.0 - 2.0 s | **Top-down overview**: the truck with its roof on, the street, lights | Customers popping into the queue, a big counter of how many are expected, icons of the dishes on tonight's menu |
| 2.0 - 3.6 s | **Zoom in**: the camera swoops down and the roof slides away | The kitchen is revealed, a new station gets a spotlight |
| 3.6 - 5.1 s | **Settle** into the play angle | 3, 2, 1, the hatch opens, the HUD appears, the timer starts |

- A tap skips to the countdown. On a retry the intro is shortened to about 1.5 s.
- With *reduced motion* on, the swoop becomes a simple crossfade.
- In co-op the server sets one start time, so everyone begins together; skipping needs all players.
- The customer count comes from the level data and scales with the number of players.
- The level timer and patience rings do not run until the countdown ends.

### Screen layout (portrait)
```
+---------------------------+
|  ticket  ticket  ticket   |  icons + patience ring
|  score        timer       |
|                           |
|      [ serving hatch ]    |
|   [station]     [station] |
|   [station]  o  [station] |  3D truck interior
|   [station]     [station] |
|                           |
|  power meter     pause    |  thumb zone (power meter L15+)
+---------------------------+
```

**Text budget:** mode names, room code, and a few buttons. Recipes are icon strips. Station states are shown as progress rings, always paired with a shape so color is never the only signal.

---

## 6. Screens and multiplayer flow

Solo: `Home -> Mode -> Level map (the road) -> Truck upgrades -> Play -> Results`
Co-op: same, with `Lobby` before `Play`.

In co-op the host's truck and upgrades are used; every player earns coins.

- Host taps **Create** and gets a 4-letter room code (no ambiguous letters like O/I), a share link and a QR code.
- Friends join without an account. Nobody picks a colour beforehand: the host starts as red and a guest is given the first free colour. Once in the party each player chooses their chef colour (only free ones) and taps ready.
- A dropped player has 30 seconds to reconnect; meanwhile the chef stands idle.
- Quick emotes replace chat ("need bun", "fire!", "mine").

---

## 7. Architecture

### Stack
| Layer | Choice |
|---|---|
| Web | React, TypeScript, Vite, Tailwind, Zustand |
| 3D | Three.js via `@react-three/fiber` |
| Server | Node.js + Socket.IO on **Railway** |
| Frontend hosting | **Vercel** |
| Validation | Zod, shared by client and server |
| Tests | Vitest, Playwright (mobile viewport) |

### Key decision: one simulation, two hosts
The game rules live in a pure, framework-free package:

```ts
step(state: GameState, commands: Command[]): { state: GameState; events: GameEvent[] }
```

- The engine advances in **fixed 50 ms ticks** (20 Hz) on every host. Hosts accumulate real time and call `step` once per tick. A fixed step keeps the simulation deterministic and identical between solo and server.
- **Solo:** runs in the browser. No server needed.
- **Co-op:** the same code runs on the server, which is the only authority.
- Randomness is seeded and lives in `GameState`, so a given seed + command log always replays the same game. Tests rely on this.

### Networking
- Clients send **intents** only ("go to station 4"), never positions or scores.
- Server ticks at 20 Hz and broadcasts snapshots at 10 Hz plus discrete events.
- Clients interpolate movement and show the tap marker immediately, so lag is hidden.
- Every message is validated with Zod and rate-limited.

```
Phone A --intent-->  Railway room (engine)  <--intent-- Phone B
Phone A <--snapshot + events--      --snapshot + events--> Phone B
```

### Repository layout
```
apps/
  web/src/
    app/            shell, routing, providers
    features/       home, level-map, garage, lobby, play, results
    rendering/      three.js scene, models, effects (no game rules)
    api-client/     the only socket code
    storage/        progress + settings (localStorage, versioned)
    services/       audio, haptics, share
    components/     shared UI
  api/src/
    routes/         health, socket handlers (validate, delegate)
    services/       room lifecycle, game loop, matchmaking by code
    repositories/   in-memory room store
    config/         typed env
    server.ts       wiring only
packages/
  shared/src/
    engine/         pure simulation, pathfinding, scoring
    content/        recipes, stations, levels, upgrades (data, not code)
    protocol/       message schemas and types
tests/              E2E and integration
docs/               spec.md, roadmap.md, protocol.md, level-design-playbook.md, decisions/
```

Levels and recipes are **data**. Adding a level should not require changing the engine. Features that arrive mid-campaign (power, fire, dirty plates, the moving truck) are switched on by level data.

### Data and deployment
- **No database in v1.** Progress, coins and upgrades are stored on the device; rooms live in server memory. A database arrives only with accounts or leaderboards.
- **Railway:** a single instance (rooms are in memory, so a restart ends active games). `/health` endpoint. Env: `PORT`, `ALLOWED_ORIGINS`.
- **Vercel:** builds `apps/web`. Env: `VITE_SERVER_URL`.

### Code quality
- Strict TypeScript, no `any`.
- JSDoc on every function; "why" comments on non-trivial logic.
- Rules only in `engine/`; React and Three.js only render state.
- Engine tests written alongside the code.

### Performance targets
- 60 fps on recent phones, at least 30 on mid-range ones.
- Under 100 draw calls (instancing, shared materials).
- Playable within about 3 seconds on 4G, with 3D assets lazy-loaded.

---

## 8. Milestones

| M | Deliverable | Done when |
|---|---|---|
| 0 | Repo, tooling, `CLAUDE.md`, empty deploys | Both deploys are live |
| 1 | **Grey-box solo**: level 1 with simple shapes | Tapping feels good on a real phone |
| 2 | Engine complete for levels 1-4 + tests | Stations, plates, tickets and scoring covered |
| 3 | Multiplayer co-op (2 players) | Two phones finish a level together |
| 4 | Art and audio pass, level fly-in | Look matches the look test, plus detail, juice and camera intro |
| 5 | Levels 5-20 (released in three drops), Chill mode, upgrades and coins | Full campaign playable |
| 6 | Polish, onboarding, 3-4 player playtest | Release candidate |

M1 is the go/no-go point: if tap-to-queue is not fun, we change controls before building more.

---

## 9. Name

**Loco Hatch**: "loco" for the kitchen chaos, "hatch" for the food truck's serving window. Check domain, app stores and trademarks before a public launch.

---

## 10. Decisions

### Settled (2026-12-26)
| Topic | Decision |
|---|---|
| Fire | Only from level 16. Earlier levels: food burns, no fire. |
| Power | No power system before level 15 (no meter, fuse or power upgrade). |
| Carrying | One item per chef; dishes are built on plates. |
| Plates | Limited shared pool per level (generous in L1-6); return an empty plate to the rack; serve or trash gives the plate back at once in L1-6; washing from L7. |
| Streak | Resets on out-of-order serve or a customer walking out. Nothing else. |
| Floor tap | Walk there. Double-tap = dash. |
| Co-op size | Tune for 2 at launch; engine and protocol support 4; 3-4 unlocked after a crowding playtest (M6). |
| Versus | Dropped. |
| Monetization | None in v1. |

### Still open
1. Controls: tap-to-queue (proposed) or virtual joystick. Decided at the M1 go/no-go.
2. Chill mode and the generator: does the fuse still blow in Chill (it is a puzzle, not a timer), or is power disabled?
3. Scoring numbers: base points per dish, tip curve over patience, perfect-timing bonus, star thresholds. To be set during M2 and tuned in playtests.

# Level design proposals: Office Park (levels 1-4)

These are proposals from the art pass. They are not implemented. The code agent owns
`packages/shared/src/content/levels.ts` and decides what to take.

## Conventions

- The grid is 7 columns (x 0-6) by 9 rows (y 0-8). Row 0 is the serving hatch at the top of the
  screen, and the cab is below row 8.
- Legend: `H` hatch, `Cb/Cp/Cl/Ct/Cc/Cf` crate (bun, patty, lettuce, tomato, cheese, fries),
  `G` grill, `F` fryer, `B` board, `P` plate rack, `K` counter, `T` trash, `.` floor, `@` spawn.
- Each map cell is two characters wide. A chef works a station from a neighbouring floor tile.
- Walking distance means floor tiles walked for one dish of the level's main recipe, counted
  between the tiles the chef stands on (Manhattan distance, ignoring the wait at the heat). The
  numbers are approximate and only meant for comparing layouts.
- Shared goals: the hatch is never blocked; every station has at least one free neighbour; the
  middle island leaves a walking loop round both sides; one star stays reachable with no
  upgrades.

---

## Level 1: classic burger (bun + grilled patty)

Teaches: tap, grill, plate, serve.

Current:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  . . . . . . .
2  Cb. . . . . G
3  . . . . . . .
4  Cp. K K K . G
5  . . . . . . .
6  P . . . . . K
7  . @ @ @ @ . T
8  . . . . . . .
```
Main loop: plates, counter, bun, counter, patty, grill, back to the plate, then the hatch. That is
about 17 tiles. The grills sit on the opposite wall from the patty crate, so every patty crosses
the whole truck. That is a good thing to teach later, but it is heavy for the very first level.

Proposed:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  . . . . . . .
2  Cb. K K K . G
3  Cp. . . . . G
4  P . . . . . .
5  . . . . . . K
6  . . . . . . T
7  . . @ @ @ . .
8  . . . . . . .
```
- The island moves up to row 2, so a finished plate is one step from the hatch.
- The crates and the plate rack sit together top-left, and the grills top-right, so the whole
  loop happens in the top half of the screen. The thumb zone stays clear and the chef stays in
  view.
- Loop: about 11 tiles (down from about 17). The first level should feel snappy; distance
  comes in later levels as the source of pressure.
- 2 players: chef A works crates and plating on the left, chef B works the grills on the right,
  and the island in the middle is the natural hand-off.

---

## Level 2: cutting board (lettuce, tomato)

Teaches: chopping pins the chef while the grill keeps cooking (the first juggle).

Current:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  Cb. . . . . .
2  Cp. . . . . G
3  . . . . . . .
4  Cl. K K K . G
5  Ct. . . . . .
6  . . @ @ @ . K
7  P . . . . . T
8  . . B . B . .
```
Lettuce burger loop: about 24 tiles. The boards at the bottom are far from both the crates and
the grills, so chopping feels like a detour instead of a choice. The plate rack at the bottom-left
corner adds a long first walk.

Proposed:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  . . . . . . .
2  Cb. K K K . G
3  Cp. . . . . G
4  P . . . . . .
5  Cl. B . B . K
6  Ct. . . . . T
7  . . @ @ @ . .
8  . . . . . . .
```
- The boards move into a second island row (row 5), between the produce crates and the grill
  side. The chef can drop a patty on the grill and chop while it cooks, with both visible at
  once. That visibility is the lesson.
- The gap between the two boards keeps a vertical lane through the middle.
- The plating island stays one step from the hatch, as in level 1, so the only new thing is the
  board.
- Lettuce burger loop: about 16 tiles (down from about 24).
- 2 players: one chef chops (bottom half), one grills and plates (top half). Chopped toppings
  travel up through the lane, which is a natural place for passing.

---

## Level 3: cheeseburger variants (cheese, lettuce, deluxe)

Teaches: reading the ticket. There is no new equipment, only one extra topping per variant.

Current: the same shell as level 2, with a cheese crate at (0,3) and only a lettuce crate below.
Deluxe loop: about 26 tiles. Cheese needs no prep but sits in the middle of the crate wall, so
every variant still walks the full wall.

Proposed:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  . . . . . . .
2  Cb. K K K . G
3  Cp. . . . . G
4  Cc. . . . . .
5  P . B . . . K
6  Cl. . . . . T
7  . . @ @ @ . .
8  . . . . . . .
```
- The no-prep crates (bun, patty, cheese) form one block next to the plating island, so a
  plain or cheese burger is quick to build. The difference between variants is then one short
  detour, which makes the ticket matter.
- Lettuce, the only prep topping, sits next to a single board. Level 3 has one board because
  the level is about reading, not chopping volume, and a single board frees a tile of floor.
- Deluxe loop: about 18 tiles (down from about 26). A plain burger is about 11 tiles.
- 2 players: the "topping runner" owns lettuce and the board, and the "line cook" owns the grills
  and cheese. Deluxe tickets need both.

---

## Level 4: fryer (fries)

Teaches: two timers at once (grill and fryer), with no prep station in the way.

Current:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  Cb. . . . . G
2  Cp. . . . . G
3  Cc. . . . . .
4  . . K K K . F
5  Cf. . . . . F
6  . . @ @ @ . .
7  P . . . . . K
8  . . . . . . T
```
Burger plus fries (two tickets): about 28 tiles. The fries crate is on the left wall and the fryers
are on the right, so each fries order crosses the truck twice.

Proposed:
```
   0 1 2 3 4 5 6
0  . . H H H . .
1  . . . . . . .
2  Cb. K K K . G
3  Cp. . . . . G
4  Cc. . . . . .
5  P . . . . . K
6  . . . . . . F
7  . . @ @ @ . F
8  T . . . . . Cf
```
- The fries crate sits right beside the fryers in the bottom-right corner, so fries are a short,
  self-contained loop: crate, fryer, then the hatch (fries are served without a plate).
- Grills top-right and fryers bottom-right put the two timers at opposite ends of one wall.
  The player has to choose which one to check, which is exactly the "two clocks" lesson, and
  both cook bars stay on screen.
- The trash moves to the bottom-left, away from the busy right wall, so a burnt item costs a
  real trip. Burning should sting a little by level 4.
- Burger plus fries loop: about 20 tiles (down from about 28).
- 2 players: this is the cleanest split so far. One chef runs the fryer corner and serves fries,
  and the other builds burgers at the top. They pass only for cleanup and for help in the rush.

---

## Notes for the code agent

- All proposals keep 3 hatch tiles at x 2-4, the same spawn area (row 7) and the same recipe
  lists, so only `stations` and `chefSpawns` change.
- If the levels move toward these layouts, the E2E specs tap stations by coordinates and need
  their coordinates updated (or a helper that looks stations up by id from `host.level`).
- Suggested content addition, unrelated to layout: a `stop` (or `theme`) field on `LevelDef`, so
  the renderer can pick the Office Park, Beach, Night Market or Festival theme from data instead
  of a constant.

# 0004 Chef animation layers

Status: accepted. Rendering layer only: none of this touches the engine, the protocol or game state, and nothing extra is sent over the network. Every phone animates every chef locally from the state it already has.

## Parts

A chef is up to four meshes (merged, vertex coloured, one shared material):

- **body**: boots, jacket, arms. Posed by the work pose.
- **head**: head ball, hair, hat. A group pivoting at the neck (`NECK_Y`), child of the body group so it rides on the body.
- **eyes**: whites, pupils, glints. Built around the eye line, so scaling Y blinks in place and sliding X/Y looks around. Robot eyes are lit screens with a lens.
- **appendage** (child of the head group, own pivot, `APP_PIVOT`): what swings by itself, per skin (toque pleats, pom-poms, feather, headband tails, pizza peel, braids, antenna, tassel). On low-end phones, and in teams of three or four, it is merged into the head mesh (static) to save draw calls.

Only body and head cast shadows. Cost per chef: 6 draw calls (5 merged), against 2 before.

## Layers, bottom to top

1. **Engine position and heading** (`useChefMotion`): group position and turn.
2. **Work pose** (`pose.ts`): walk bob and lean, reach, chop, refusal shake. Written to the body group.
3. **Life** (`life.ts`, `stepLife`): additive offsets. Breathing, weight shift, hop at the start of a walk and settle at the stop, idle acts after 5 s of standing (stretch, brow wipe, peek at the hatch, foot tap, plus one act per skin), reactions (cheer, wince, impatient fidget, 3-star celebration).
4. **Look**: gaze and blink. Eyes jump fast to a target (saccade every 1 to 3 s), the head follows slowly with about half the turn. Targets: ahead while walking or working, the hatch while carrying a dish or when a customer is about to leave, a teammate, or a random glance. Blink every 2 to 5 s, sometimes twice.
5. **Secondary motion**: two springs (head lag, appendage) driven by how the body moved this frame, so hats sway and antennas wobble behind the walk.
6. **Skin character** (`SKIN_LIFE`, `SPECIAL_ACT`): data per skin: float (astronaut), squint (pirate), swing and hat-sway strength, and the special idle act (kiss, moustache twirl, spyglass, bow, roar, float, glitch, hat tip).

Output of layers 3 to 5 is one `LifeOut` object. The caller adds it to the pose (body) and applies it to head, eyes and appendage (`applyLife`). Nothing allocates per frame: inputs, outputs and state are reused objects.

## Where reactions come from

`Director` (read only on game state) records times on `ChefFx`: `cheerAt` when a chef hands a dish over the hatch, `winceAt` for the chef nearest burnt food and for everybody when a customer walks out (streak break). `stepLife` turns a new time into a one-shot (hop, wide eyes, or shake, squint and a sweat particle). Impatience is read from ticket patience; the celebration from the finished state with 3 stars.

## Randomness and determinism

No `Math.random`. Each chef has a seeded `decoRandom` stream (chef index plus level), so chefs are never in sync and a replay looks the same.

## Reduced motion and quality

- `prefers-reduced-motion`: blinking and a very slow breath only. No hops, acts, gaze, springs or particles.
- Low quality (`deviceQuality() === 'low'`): no idle acts and no springs, appendage merged into the head.

## Other places chefs appear

`LiveChef` runs the same life layer from a time-only input: the lobby seat canvas (one shared canvas, four chefs) and the skin carousel (selected chef only; its eyes follow the swipe, it wiggles when picked; the neighbours are static merged meshes).

## Known limits

- Arms are part of the body mesh, so there is no arm swing; the walk uses body roll, bob and stretch.
- From the top-down game camera, wide hats (sombrero, viking horns) hide the face, so gaze mostly reads through head turns and hat motion there.

# 0008 Postcard

Status: built, needs a real-phone check. Presentation only: the engine, the protocol and the server are untouched. Postcards read the finished run (level, stars, score, the seats' looks) and nothing else.

## What it is

After a run with at least one star (results screen) and from the map for any stop with stars, the player can make a portrait picture of their truck: the real truck model, every chef of the run in their skin, hat and seat colour, the stop's street scenery, sky and light (from `content/envs.ts`), the stars earned, and a small wordless stamp. The only text on the card is the game name and the stop name, in the game's title font and palette.

## How it works

- **Content and pure rules** live in `packages/shared/src/content/postcard.ts` (tested in `postcard.test.ts`): size, frames, frame choice, chef poses, stamp data, alt text, file name. Nothing there is read by the engine.
- **Frames**: `stamp` (perforated edge), `ticket` (navy band), `sunburst` (rays). The default comes from data: a 3-star run gets the sunburst, otherwise the frame is chosen by the stop's scenery (`FRAME_BY_SCENERY`). The player can cycle frames; the last choice is remembered.
- **Poses**: `choosePoses(seed, retake, count)` is deterministic. The seed mixes the level id with the run's final score (co-op phones see the same score, so they make the same picture); each Retake press changes the pose set. Poses are whole-body (slot, depth row, yaw, lean, hop); chef models are static meshes.
- **Rendering** (`apps/web/src/features/postcard/`): `postcardScene.ts` builds a tiny imperative three.js scene (truck, chefs, scenery, two ground planes, soft blob shadows, no shadow maps, no weather, no people), renders it once into an offscreen WebGL canvas, copies it to a 2D canvas, paints the frame, title, stars and stamp (`postcardPaint.ts`), and encodes PNG. It is a separate lazy chunk behind the sheet, which is itself lazy, so none of it is in the first-play download. The GL context is released when the sheet closes (iOS allows very few live contexts).
- **Stamp animation**: the picture lands with a short thud (scale and rotation, plus a ring) through the shared motion helper, so it is off under reduced motion.
- **Entry points**: a camera button in its own block in `PlayScreen.tsx` (`ResultsPostcard`, top-right, separate from the results card) and a camera button on the map's start card for stops with stars. A dev-only `?postcard=N&stars=S&chefs=C` URL opens the sheet over Home.

## Tunables

- `POSTCARD_SIZE` = 1080 x 1350 px (4:5 portrait), PNG, fixed regardless of screen. About 450 KB.
- `POSTCARD_MAX_CHEFS` = 4. Frame data, stamp shapes and emblems are tables in the same file.
- Camera, chef spread and size: constants at the top of `postcardScene.ts`.

## Privacy stance

Everything happens on the device: no backend, no upload, no analytics, no account. The picture contains no personal data: no nicknames are drawn (the party has none today, so no setting was added), and the file name carries only the stop number. Nothing is shared automatically: Share, Save and Copy each run only from the player's tap. The only thing stored is the last frame id, under its own key `lochatch.postcard` (`{ version: 1, frame }`, with a migration function and tests), so the main progress blob did not need a version bump. No image is stored.

## Browser support and fallbacks

| Outlet | Needs | Where | Fallback |
| --- | --- | --- | --- |
| Share (Web Share with files) | `navigator.canShare({ files })` | iOS Safari 15+, Android Chrome, some desktop | Save button |
| Save | `<a download>` on a blob URL | Android Chrome, desktop, current iOS Safari | Browsers without `download` open the image in a tab (long-press to save) |
| Copy image | `ClipboardItem` + `clipboard.write`, secure context | Chrome, Safari 13.1+ | Button hidden |
| PNG encode | `canvas.toBlob`, else `toDataURL` | all | |

The WebGL canvas uses `preserveDrawingBuffer` and is copied straight into a 2D canvas, which is what gets encoded; this avoids blank pictures from cleared buffers. Not tested on real devices yet: only a desktop browser was used, which cannot show the real share sheet.

## Open questions

- Real-phone check of share, save and copy on iOS Safari and Android Chrome, and of render time on a mid-range phone (the 2D/3D pass is one frame but compiles shaders once per sheet).
- Festival and Beach stops do not exist as environments yet; they get a frame by their scenery when added (extend `FRAME_BY_SCENERY` and `EMBLEM_BY_SCENERY`).
- Should party nicknames ever appear (off by default, behind a setting)? Not built.
- Chefs are static poses; arm poses (wave, cheer) would need the chef rig in the scene.

## Fix 2026-12-28: chefs cut off, too small, or hidden behind the truck

Player feedback: the shared postcard did not show the player's chef, and not every chef in a party.

**Verified cause.** The data path was fine: solo passes `host.looks` (one red seat with the saved skin and hat), a party passes the `game:start` looks of every seat (host and guest alike), the map passes the party's looks, and `chefsFromLooks` keeps one chef per seat up to four. The shared PNG is the same canvas as the preview. The defect was in the picture: chef positions came from fixed world offsets (`CHEF.spread` of 1.7 units times the pose slot, one scale of 1.0 for everyone). Screenshots at 390 x 844 (`design-refs/before/`) showed (1) with two to four chefs the outermost chef stood past the safe edge and was cut by the frame border (a viking at the left edge with four chefs; the left chef half out of frame with two chefs on the stop 3 street), (2) every chef about a third of the truck's height, so a lone chef read as a speck beside the truck, and (3) chefs overlapping the truck and each other with no rule. Which pose set a run got depended on the score seed, so some runs looked fine and others lost a chef, which matches "sometimes the player is missing".

**Fix.** New pure module `apps/web/src/features/postcard/postcardFraming.ts` holds the camera and truck constants and `placeChefs`. Chefs are placed in screen space: each chef's real size comes from its own geometry bounding box (hats, horns, sombreros), centres run evenly between the safe edges pulled in by that chef's own width (re-measured after perspective), and the shared scale starts large for small parties (1.7 for one chef down to 1.1 for four) and shrinks until every head clears the title block. A lone chef stands left of centre so the truck and its hatch stay readable. The pose logic (`choosePoses`) is unchanged and still gives each retake a different order, row, yaw, lean and hop. `postcardScene.ts` now only builds meshes and calls the helper. Tests (`postcardFraming.test.ts`) check, for 1 to 4 chefs, every skin, many seeds and retakes, that each chef's whole screen box stays inside the safe box; `postcardChefs.test.ts` gained look-count cases.

**Draw calls.** Unchanged: the same meshes (truck 4, scenery 2, two ground planes, one chef and one shadow per seat), about 20 to 25 for the postcard pass, well under 100.

**Not covered.** Real-phone check of the shared image, and a live co-op room (only the code path and a simulated-looks dev preview were exercised).

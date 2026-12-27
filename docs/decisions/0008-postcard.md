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

# Co-op protocol

Socket.IO messages between phones and the server. Every client message is validated with the Zod schemas in `packages/shared/src/protocol/messages.ts` and rate-limited per socket. Clients send intents only; the server decides seats, rules and state.

## Client to server

| Event | Payload | Notes |
| --- | --- | --- |
| `room:create` | `{ color, token, skin?, hat?, contentVersion? }` | Opens a room, caller is host in seat 0. |
| `room:join` | `{ code, color, token, skin?, hat?, contentVersion? }` | Same token reclaims a seat; skin and hat are ignored on reconnect. `color` is a preference: if it is taken the server seats the guest in the first free colour (no `colorTaken`), and the guest changes it with `room:color`. |
| `room:ready` | `{ ready }` | Lobby only. Optional: the host may start whether or not guests are ready. |
| `room:color` | `{ color }` | Seat colour (jacket). Unique per room; `colorTaken` if used. |
| `room:skin` | `{ skin, hat? }` | Cosmetic chef skin and hat colour. Lobby only. Not unique: several players may wear the same skin. A missing `hat` becomes the skin's default. |
| `room:start` | `{ levelId }` | Host only (`notHost`). Starts the level for everyone seated; `unknownLevel` if the id is not a real level. |
| `room:browse` | `{ levelId \| null }` | Host only, lobby only. The level highlighted on the host's map; shown to guests as a live preview in `room:state.browsing`. Cleared on start. |
| `room:drive` | `{ at, levelId | null }` | Host only, lobby only. Drives the party's truck on the map. `at` is a road position in pad units (0 = first level's pad; fractions lie between pads); with a `levelId` the server uses that pad's exact position. `unknownLevel` for a bad id or a position past the last level. |
| `room:suggest` | `{ levelId | null }` | Guests only (`notGuest` for the host), lobby only. Suggests a level to the host; null withdraws. One suggestion per player. |
| `room:close` | `{}` | Host only. Ends the party for everyone. |
| `room:leave` | `{}` | A guest leaves. From the host it is the same as `room:close`: the party ends for everyone and the game stops. |
| `game:pause` | `{ paused }` | Host only (`notHost` for a guest), in a running game. Pauses (true) or resumes (false) the level for everyone. |
| `game:introDone` | `{}` | The sender closed the level's intro tutorial. Ignored unless the game is holding for intros. |
| `game:afk` | `{ afk }` | Presentation only: this player has the lesson open again mid-match. Broadcast to the room as `game:afk { seat, afk }`; nothing pauses or holds and the engine never sees it. Ignored while the start hold is on (that uses `game:introDone`). Cleared when the player disconnects or rejoins. |
| `game:intent` | tapStation / tapFloor / clearQueue / dash | The chef index is filled in by the server. |
| `game:emote` | `{ emote }` | |

### Skins

`skin` is one of `CHEF_SKIN_IDS` and `hat` one of `HAT_COLOR_IDS` (`packages/shared/src/content/skins.ts`). Both are optional on `room:create` / `room:join` so older clients keep working; the server stores `classic` with the skin's default hat. Unknown ids fail validation (`invalid`). Skins are cosmetic: the engine never reads them.

### Content version

`contentVersion` is the `CONTENT_VERSION` number (`packages/shared/src/content/version.ts`) the phone was built with. It is optional on `room:create` / `room:join`, so builds that predate it keep working. If it is present and differs from the server's, the server answers `error { code: 'contentMismatch' }` and does not seat the phone; the app shows a short "Update needed" notice. Bump the constant whenever level, recipe or machine data changes in a way the two sides would disagree on. Open item: the server does not yet tell the phone its own version, so a phone cannot warn before the first create/join (a `hello` event or a field on `room:joined` would do it).

## Server to client

| Event | Payload | Notes |
| --- | --- | --- |
| `room:state` | `{ code, hostSeat, phase, browsing?, truck?, suggestions?, players[] }` | Each player: `seat, color, skin, hat, ready, connected`. Never tokens. `truck = { at, levelId | null }` (null until the host first drives); `suggestions = [{ seat, levelId }]`. |
| `room:joined` | `{ code, seat }` | To one socket. |
| `room:closed` | `{ reason: 'host' \| 'expired' }` | The party is gone; the socket has left the room. |
| `game:start` | `{ levelId, seed, players, countdownMs, looks?, hold? }` | `looks[seat] = { color, skin, hat }` so every phone draws every chef. Also sent to a phone that rejoins mid-game. |
| `game:go` | `{ countdownMs }` | Follows a `game:start` with `hold: true`: every connected player closed the intro (or the hold timed out), so the countdown starts now. |
| `game:afk` | `{ seat, afk }` | A seat opened or closed its lesson mid-match; phones draw a "Zzz" bubble over that chef. A rejoining phone gets one per AFK seat. |
| `game:paused` | `{ paused }` | The host paused or resumed. Also sent to a phone that rejoins a paused game. |
| `game:snapshot` | `{ tick, state }` | Full engine state, 10 Hz. `state.plates` is the shared plate pool (decision 0011). |
| `game:events` | `{ tick, events }` | The `levelEnd` event is `{ type, score, stars, awards? }`; `awards = [{ id, seat }]` is optional (older servers omit it), decided by the server from per-chef tallies in the engine state (`LevelEndEventSchema`). Clients never send stats. See `docs/decisions/0007-coop-awards.md`. |
| `game:emote` | `{ seat, emote }` | |
| `error` | `{ code }` | `invalid`, `rateLimited`, `roomNotFound`, `roomFull`, `colorTaken`, `notHost`, `notReady`, `notInRoom`, `alreadyPlaying`, `unknownLevel`, `notGuest`, `contentMismatch`. |

## Party lifecycle

- Phases are `lobby` and `playing`. A room is created in `lobby`; the host's `room:start` moves it to `playing`; when the level ends the server returns it to `lobby` (ready flags and preview cleared), so the same room plays again without being recreated.
- The client keeps the party across screens; a reconnect re-sends `room:join` with the same token, which reclaims the seat for 30 s.
- Host: a host who leaves on purpose closes the party for everyone (one exit, same as close). If the host's phone merely drops offline for 10 s the role moves to a connected player and the old host returns as a guest.
- Joining a room that is playing fails with `alreadyPlaying`. A full room fails with `roomFull`.
- Seats whose reconnect window ran out during a game are freed when the game ends. A room with nobody connected is deleted after the 30 s window.

## Pause and intro hold

- Pause is server-side: `GameSession.advance` returns early while `paused`, so `step` is simply not called. The 50 ms tick and determinism are untouched, and patience, power and wave timers (all in game state) freeze with it. Taps while paused are dropped. Only the host's `game:pause` counts; every phone then shows the paused state (guests an overlay with no pause control, the host Resume or Quit).
- Intro tutorial: a level that introduces something (`introCards(levelId)` is non-empty) is shown on every phone on every start, solo and co-op. In co-op the server sets `holdMs` (90 s) on the session and marks `game:start` with `hold: true`; the countdown and engine do not run until every connected player sent `game:introDone`, or the hold times out, then `game:go` starts the 3-2-1. A phone that disconnects stops being waited for. Phones that already closed the intro show "Waiting for friends" until `game:go`.
- Reopening the lesson mid-match (pause menu's lesson key) never holds or pauses anyone: it sends `game:afk`, and every phone shows a "Zzz" bubble over that chef while it is open.

## Map: shared truck and suggestions

- The host's truck is the party's truck. The host sends `room:drive`; the server stores it on the room and every `room:state` carries it, so guests render the same truck, and a late joiner or reconnecting phone gets it in its first `room:state`. The truck survives levels: it stays where the host left it.
- Guests cannot drive. Tapping a level on their map sends `room:suggest`; the server keeps one suggestion per player (on the player, so seat renumbering and leaving clean it up) and publishes them in `room:state.suggestions`. The host sees a pin per suggestion (chef colour and shape) and accepts by driving there and pressing Play. A promoted guest's own suggestion is hidden.
- Suggestions are cleared when a level starts and when it ends. Both messages are lobby-only (`alreadyPlaying` otherwise).
- Which levels are open is progress kept on each phone, so the server validates only that the level exists and the position is on the road; the host's map decides what it may drive to, and a host ignores pins on levels not open for them.
- Rate limits: besides the general per-socket bucket, `room:drive` and `room:suggest` share a tighter bucket (burst 8, 4 per second).
- Solo play never touches any of this: with no party the map is local only.

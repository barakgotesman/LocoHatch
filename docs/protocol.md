# Co-op protocol

Socket.IO messages between phones and the server. Every client message is validated with the Zod schemas in `packages/shared/src/protocol/messages.ts` and rate-limited per socket. Clients send intents only; the server decides seats, rules and state.

## Client to server

| Event | Payload | Notes |
| --- | --- | --- |
| `room:create` | `{ color, token, skin?, hat? }` | Opens a room, caller is host in seat 0. |
| `room:join` | `{ code, color, token, skin?, hat? }` | Same token reclaims a seat; skin and hat are ignored on reconnect. |
| `room:ready` | `{ ready }` | Lobby only. Optional: the host may start whether or not guests are ready. |
| `room:color` | `{ color }` | Seat colour (jacket). Unique per room; `colorTaken` if used. |
| `room:skin` | `{ skin, hat? }` | Cosmetic chef skin and hat colour. Lobby only. Not unique: several players may wear the same skin. A missing `hat` becomes the skin's default. |
| `room:start` | `{ levelId }` | Host only (`notHost`). Starts the level for everyone seated; `unknownLevel` if the id is not a real level. |
| `room:browse` | `{ levelId \| null }` | Host only, lobby only. The level highlighted on the host's map; shown to guests as a live preview in `room:state.browsing`. Cleared on start. |
| `room:close` | `{}` | Host only. Ends the party for everyone. |
| `room:leave` | `{}` | |
| `game:intent` | tapStation / tapFloor / clearQueue / dash | The chef index is filled in by the server. |
| `game:emote` | `{ emote }` | |

### Skins

`skin` is one of `CHEF_SKIN_IDS` and `hat` one of `HAT_COLOR_IDS` (`packages/shared/src/content/skins.ts`). Both are optional on `room:create` / `room:join` so older clients keep working; the server stores `classic` with the skin's default hat. Unknown ids fail validation (`invalid`). Skins are cosmetic: the engine never reads them.

## Server to client

| Event | Payload | Notes |
| --- | --- | --- |
| `room:state` | `{ code, hostSeat, phase, browsing?, players[] }` | Each player: `seat, color, skin, hat, ready, connected`. Never tokens. |
| `room:joined` | `{ code, seat }` | To one socket. |
| `room:closed` | `{ reason: 'host' \| 'expired' }` | The party is gone; the socket has left the room. |
| `game:start` | `{ levelId, seed, players, countdownMs, looks? }` | `looks[seat] = { color, skin, hat }` so every phone draws every chef. Also sent to a phone that rejoins mid-game. |
| `game:snapshot` | `{ tick, state }` | Full engine state, 10 Hz. |
| `game:events` | `{ tick, events }` | |
| `game:emote` | `{ seat, emote }` | |
| `error` | `{ code }` | `invalid`, `rateLimited`, `roomNotFound`, `roomFull`, `colorTaken`, `notHost`, `notReady`, `notInRoom`, `alreadyPlaying`, `unknownLevel`. |

## Party lifecycle

- Phases are `lobby` and `playing`. A room is created in `lobby`; the host's `room:start` moves it to `playing`; when the level ends the server returns it to `lobby` (ready flags and preview cleared), so the same room plays again without being recreated.
- The client keeps the party across screens; a reconnect re-sends `room:join` with the same token, which reclaims the seat for 30 s.
- Host: if the host leaves, the next connected player becomes host. If the host's phone is offline for 10 s the role moves to a connected player; the old host returns as a guest. A host who leaves mid-game hands over at once.
- Joining a room that is playing fails with `alreadyPlaying`. A full room fails with `roomFull`.
- Seats whose reconnect window ran out during a game are freed when the game ends. A room with nobody connected is deleted after the 30 s window.

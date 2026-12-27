# Co-op protocol

Socket.IO messages between phones and the server. Every client message is validated with the Zod schemas in `packages/shared/src/protocol/messages.ts` and rate-limited per socket. Clients send intents only; the server decides seats, rules and state.

## Client to server

| Event | Payload | Notes |
| --- | --- | --- |
| `room:create` | `{ color, token, skin?, hat? }` | Opens a room, caller is host in seat 0. |
| `room:join` | `{ code, color, token, skin?, hat? }` | Same token reclaims a seat; skin and hat are ignored on reconnect. |
| `room:ready` | `{ ready }` | Lobby only. |
| `room:color` | `{ color }` | Seat colour (jacket). Unique per room; `colorTaken` if used. |
| `room:skin` | `{ skin, hat? }` | Cosmetic chef skin and hat colour. Lobby only. Not unique: several players may wear the same skin. A missing `hat` becomes the skin's default. |
| `room:start` | `{ levelId }` | Host only. |
| `room:leave` | `{}` | |
| `game:intent` | tapStation / tapFloor / clearQueue / dash | The chef index is filled in by the server. |
| `game:emote` | `{ emote }` | |

### Skins

`skin` is one of `CHEF_SKIN_IDS` and `hat` one of `HAT_COLOR_IDS` (`packages/shared/src/content/skins.ts`). Both are optional on `room:create` / `room:join` so older clients keep working; the server stores `classic` with the skin's default hat. Unknown ids fail validation (`invalid`). Skins are cosmetic: the engine never reads them.

## Server to client

| Event | Payload | Notes |
| --- | --- | --- |
| `room:state` | `{ code, hostSeat, phase, players[] }` | Each player: `seat, color, skin, hat, ready, connected`. Never tokens. |
| `room:joined` | `{ code, seat }` | To one socket. |
| `game:start` | `{ levelId, seed, players, countdownMs, looks? }` | `looks[seat] = { color, skin, hat }` so every phone draws every chef. Also sent to a phone that rejoins mid-game. |
| `game:snapshot` | `{ tick, state }` | Full engine state, 10 Hz. |
| `game:events` | `{ tick, events }` | |
| `game:emote` | `{ seat, emote }` | |
| `error` | `{ code }` | `invalid`, `rateLimited`, `roomNotFound`, `roomFull`, `colorTaken`, `notHost`, `notReady`, `notInRoom`, `alreadyPlaying`, `unknownLevel`. |

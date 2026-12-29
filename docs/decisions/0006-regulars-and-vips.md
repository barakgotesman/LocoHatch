# 0006: Regulars and VIPs (engine and content, off everywhere)

Status: built, disabled on every level. Spec reference: section 1 (Regulars row), section 2 (streak, tips).

## What was built

Engine and content support only. No level uses it, and there is no UI or art.

- `LevelDef.regulars?: RegularsConfig` (`content/types.ts`). Present means on; absent means the engine does nothing extra.
- `content/regulars.ts`: the roster (`REGULAR_PERSONAS`, `VIP_PERSONAS`, plain data with a `look` id for the future renderer), the tunables (`REGULARS_TUNING`) and `validateRegularsConfig(level)`.
- `engine/regulars.ts`: spawn choice, tip bonus, loyalty and events. `step.ts` and the station modules only have small hook calls.
- Tickets get an optional `customer: { personaId, kind: 'regular' | 'vip' }`.
- `GameState.customers?: { loyalty, vipsArrived }` and `stats.regularsServed?` / `stats.vipsServed?` exist only on levels that enable the feature.
- Events: `customerArrived`, `regularServed`, `vipServed`, `vipLeft`. The existing `served` event still fires; its `tip` includes the bonus.
- Protocol: optional `CustomerRefSchema` and `TicketViewSchema` (customer optional) in `protocol/messages.ts`. Nothing existing changed, so old messages stay valid.

## Rules

- Spawn: when an order spawns on an enabled level, the engine first rolls a VIP (only if none is open and `maxPerLevel` is not reached), then a regular (only among roster personas who are not already waiting and whose favourite is on the level menu). Otherwise the order is an ordinary random one.
- Regular: orders their favourite. Serving it pays a bonus tip.
- VIP: any recipe of the level, patience times `patienceMult`, max one open at a time, optional cap per level.
- Bonus tip is a share of the normal tip (which already scales with patience left, and doubles in rush), so it only rewards fast serves. Regular bonus = `round(tip * (regularTipMult + tierExtra - 1))`; VIP bonus = `round(tip * (vipTipMult - 1))`. The bonus is added to the points before the streak multiplier, like the normal tip.
- Loyalty: each correct serve of a regular adds 1 to their count for the run. The tier applies from the next serve, using the count before it.
- Streak: unchanged. A VIP or regular walking out resets it (existing walk-out rule). An out-of-order serve of either pays base rate with multiplier 1 and resets the streak; the bonus tip is still paid.
- RNG: no draw happens unless the level has a `regulars` block, so levels 1-4 replay exactly as before (covered by a test that replays the original draw order).

## Tunables

All in `content/regulars.ts` / level data:

| Name | Where | Value |
| --- | --- | --- |
| `regularTipMult` | `REGULARS_TUNING` | 1.5 |
| `loyaltyTiers` | `REGULARS_TUNING` | 2 served: +0.25, 4: +0.5, 7: +0.75 |
| `vipTipMult` | `REGULARS_TUNING` | 4 |
| `regularChance`, `regulars` | level `regulars` | per level |
| `vip.chance`, `vip.personas`, `vip.maxPerLevel`, `vip.patienceMult` | level `regulars.vip` | per level |

## Enabling it in a level

```ts
// in a LevelDef in content/campaign/levelNN.ts (recipes must include each regular's favourite)
recipes: ['burger', 'cheeseburger', 'fries'],
regulars: {
  regulars: ['mrBen', 'dana'],      // favourites: burger, cheeseburger
  regularChance: 0.25,              // per spawned order
  vip: { personas: ['critic'], chance: 0.06, maxPerLevel: 2, patienceMult: 0.6 },
},
```

Then re-check star thresholds with the balance test, since tips add score. `validateRegularsConfig` reports unknown ids, bad chances and favourites missing from the menu.

## Still needed (not built)

- UI: show a regular's face and name on the ticket, a VIP highlight and a shorter-fuse cue, a loyalty badge, tip pop-ups for `regularServed` / `vipServed`, a results line using `stats.regularsServed` / `vipsServed`.
- Art: customer looks for each `look` id (`regular-*`, `vip-*`), arrival and walk-out animation.
- Sound and haptics for the new events (also must be handled in `services/feedback.ts`, which ignores them for now).
- Persistence of loyalty across runs (today it lasts one run only).

## Open questions

- Should loyalty carry across levels or sessions? It would need a storage migration.
- Should a regular walking out have its own event (only VIPs do now) or lose loyalty?
- Should a perfect-plate serve or a VIP in rush time add extra? Not done, to avoid inventing rules.
- Co-op: is one VIP open for the whole room right, or one per chef? Currently one per game.
- Should regulars be pinned to a level by data (so a level has a fixed cast) rather than rolled? Rolled for now.

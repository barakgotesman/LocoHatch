# 0005 - Order modifiers (ticket twists)

Status: engine and content built, **off for every shipped level**. No UI yet.

## What was built

A ticket can carry one optional twist (`Ticket.modifier`). Levels switch the system on through
`LevelDef.modifiers`; without it nothing changes, no extra random numbers are drawn, and tickets,
items and events keep their exact old shape (a golden-value test pins level 3's RNG stream).

| Kind | Ticket asks for | Value | Patience |
|------|-----------------|-------|----------|
| `extra` | recipe plus one extra ingredient from the level's `extraIngredients` | +40 | x1 |
| `remove` | recipe minus one `removable` topping; the plate WITH the topping is a wrong dish (rejected) | +20 | x1 |
| `wellDone` | the recipe's cooked ingredient must be pulled in the last 3 s before it burns | +50 | x1 |
| `special` | the plain recipe | x1.5 | x0.6 |

Tunables live in `packages/shared/src/content/modifiers.ts` (`MODIFIERS`). Spawn chance, which kinds
are allowed, the cap and the ingredient pools live in level data (`ModifierConfig`).

Engine pieces: `engine/tickets.ts` (matching, value, patience, the seeded roll) and small hooks in
`step.ts`. `wellDone` is tracked by tagging the pulled item (`IngredientItem.wellDone`, set only on
levels with modifiers). It is disjoint from the perfect window, so one pull is never both.

Events: `ticketNew` and `served` carry `modifier` only when the ticket has one.

Randomness: only on levels with a config, per new ticket, after the recipe pick: one float for the
chance (skipped when the open-twist cap is reached), then one int for the kind, then one int for
the ingredient where needed. Same seed plus same commands is the same game.

Protocol: tickets are not described by a Zod schema (snapshots carry `state: unknown`), so nothing
changed there. Old and new snapshots stay valid; clients just see an optional `modifier`.

## Turning it on in a level

```ts
export const LEVEL_X: LevelDef = {
  // ...
  recipes: ['burger', 'cheeseburger', 'deluxe'],
  modifiers: {
    allowed: ['extra', 'remove', 'special'],
    chance: 0.3,          // 30% of new tickets get a twist
    maxOpen: 2,           // at most two twisted tickets open at once
    extraIngredients: ['cheese'],
    removable: ['cheese', 'lettuce'], // only used when the recipe contains it
  },
};
```

Rules of thumb: `remove` needs a removable topping that some recipe in the level contains;
`wellDone` needs a recipe with a cooked ingredient; `extra` ingredients must be reachable on that
truck. A kind with no valid recipe/ingredient is silently skipped for that ticket.
Check the star scores after enabling it (twists raise the ceiling).

## Skipped

- `critic` (serve one ticket flawlessly): needs a "once per level" flag in state and a definition
  of flawless (no trash, no remake) that is not clean in the current engine. Revisit with the UI.
- Removing the ingredient from plate after the fact (swap rules) and multiple twists per ticket:
  not needed yet.

## UI work still needed

- Ticket card badges/icons for each kind (not colour alone), including which ingredient.
- A "well done" cue on food in the last window on the heat (sound and motion, not colour only).
- A reaction to a rejected twisted plate so players learn "no tomato" means no tomato.
- Show the shortened patience of `special` tickets; hook `ticketNew`/`served` `modifier` to sound.
- Level intro text for the first level that uses a kind.

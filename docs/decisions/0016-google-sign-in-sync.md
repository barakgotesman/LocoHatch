# 0016 Google sign-in and progress sync

**Status:** accepted. **Area:** Platform.

## Decision
A player can sign in with Google from Settings to keep their level stars, best scores and chef look
(skin and hat) in sync between phones. Nothing else is synced: settings, volumes and tutorial flags
stay on the device. The game never needs an account: signed out, everything works exactly as before.

## How
- Firebase project `locohatch-game` (web app, Google sign-in, Firestore in eur3).
- One document per player, `players/{uid}`: `{ levels, look, updatedAt }`. Security rules let a player
  read and write only their own document and only those keys (`firestore.rules`).
- Signing in **merges**: per level the higher stars and higher best score win; the account's chef look
  wins when it has one, else the device's. Nothing is ever lost. Later saves upload after a short
  debounce. Signing out keeps the progress on the device and stops syncing.
- The Firebase SDK is loaded lazily, only when the player signs in or a device that was signed in
  starts, so the first paint does not pay for it.
- Config comes from `VITE_FIREBASE_*` (public client config). With it empty, the Account card is hidden.

## Why
Playtesters wanted their progress and chef on a second phone. A device-only save cannot do that, and
the sync is small, optional and needs no game server.

## Consequences
- Replaces "no database in v1". The co-op server still holds no player data.
- Deploying needs the `VITE_FIREBASE_*` variables in Vercel and the site's domain added to Firebase
  Authentication's authorised domains.
- The cloud copy is not authoritative for scores: a client could upload any stars. Acceptable while
  there are no leaderboards or rewards; revisit before adding either.

# 0013 - Master volume replaces the Sound switch

Status: accepted (owner decision, from player feedback).

## Problem
In Settings the "Sound" switch could be off while the Music and Effects sliders stayed live, which read as broken.

## Decision
- The persisted boolean `sound` becomes `master`, a whole percent 0-100. Music and Effects keep their own values.
- Audible level of a bus = `MIX[bus] x scale(master) x scale(bus volume)`, with the existing squared percent-to-gain curve. Master 100 is identical to the old "sound on" mix; master 0 is silent. In the audio graph the master factor is the existing master GainNode (`audio/volume.ts: masterGain()`), so no bus code changed.
- Settings: the first row is a Sound slider with a speaker button. The button toggles mute (master 0) and restores the previous non-zero level, remembered in memory for the session only (`services/masterVolume.ts`), so no extra persisted field. After a reload, unmuting from 0 goes to 100.
- Muted look: when master is 0, the Music and Effects rows are dimmed (60% opacity) and show a speaker-off icon with the word "Muted". They stay adjustable (not disabled): a level can be set before unmuting, and a disabled slider would hide the value. The speaker icon and label change too, so it never relies on colour or opacity alone.
- Home's sound button maps to the same toggle (master 0 / restore). The pause menu's sound button is replaced by a Settings (gear) button; Settings opens over the pause menu like the guide does and only covers this phone's screen (co-op is not paused or left). Terms and Privacy links are hidden there.
- Haptics and sound effects are skipped when master is 0, as they were when the switch was off.

## Migration (progress version 4 -> 5)
`sound: true` -> `master: 100`, `sound: false` -> `master: 0`; every other setting is kept. Versions 1-3 go through `upgradeSettings` straight to version 5, so the whole chain works. The v4 schemas are kept for reading only. Anything that fails validation (corrupt `sound`, out-of-range or fractional `master`, unknown version) still falls back to defaults rather than crashing. Tests: `storage/progress.test.ts`.

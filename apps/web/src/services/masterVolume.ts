import { loadProgress, saveSettings } from '../storage/progress';
import type { Settings } from '../storage/settingsModel';
import { applySettings } from './applySettings';

/** Level a mute button restores when nothing louder was heard this session. */
const FALLBACK_LEVEL = 100;

/**
 * The last audible master level, kept in memory only (no extra persisted field). A player who
 * mutes and unmutes gets their level back; after a reload it starts at full volume.
 */
let lastAudible = FALLBACK_LEVEL;

/**
 * Save a new master volume and apply it at once, remembering it if audible.
 * @param master - whole percent, 0 is muted
 * @returns the saved settings
 */
export function setMaster(master: number): Settings {
  if (master > 0) lastAudible = master;
  const next = saveSettings({ master });
  applySettings(next);
  return next;
}

/**
 * Mute, or restore the previous non-zero level. Used by the Settings speaker icon and by the
 * mute buttons on Home and in the pause menu.
 * @returns the saved settings
 */
export function toggleMute(): Settings {
  const current = loadProgress().settings.master;
  if (current > 0) {
    lastAudible = current;
    return setMaster(0);
  }
  return setMaster(lastAudible);
}

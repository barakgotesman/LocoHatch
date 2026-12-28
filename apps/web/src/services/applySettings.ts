import { setQualityChoice } from '../rendering/quality';
import type { Settings } from '../storage/settingsModel';
import { setHapticsOn, setMusicVolume, setSfxVolume, setMasterVolume } from './feedback';
import { setMotionChoice } from './motionPref';

/**
 * Push saved settings into the services that act on them (audio buses, haptics, motion, quality).
 * Called once at startup and again whenever the player changes a setting; every setter is cheap
 * and idempotent. Persisting is the caller's job (storage/progress.ts).
 * @param settings - the full settings block
 */
export function applySettings(settings: Settings): void {
  setMasterVolume(settings.master);
  setMusicVolume(settings.music);
  setSfxVolume(settings.sfx);
  setHapticsOn(settings.haptics);
  setMotionChoice(settings.reduceMotion);
  setQualityChoice(settings.quality);
}

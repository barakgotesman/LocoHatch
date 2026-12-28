import { z } from 'zod';

/** How the app treats the operating system's reduced-motion preference. */
export const MOTION_CHOICES = ['system', 'on', 'off'] as const;
/** Render quality: let the device decide, or force a tier. */
export const QUALITY_CHOICES = ['auto', 'low', 'high'] as const;

/** Settings as saved by progress version 4: `sound` was an on/off switch. Kept only to migrate from. */
export const SettingsV4Schema = z.object({
  sound: z.boolean(),
  music: z.number().int().min(0).max(100),
  sfx: z.number().int().min(0).max(100),
  haptics: z.boolean(),
  reduceMotion: z.enum(MOTION_CHOICES),
  quality: z.enum(QUALITY_CHOICES),
});

/**
 * The player's settings (progress version 5). `master` replaced the version 1-4 `sound` switch:
 * it scales both buses, so 0 is silent and 100 is the mix the game was balanced at.
 */
export const SettingsV5Schema = z.object({
  /** Master volume over music and effects, whole percent. 0 is muted. */
  master: z.number().int().min(0).max(100),
  /** Music volume, whole percent. */
  music: z.number().int().min(0).max(100),
  /** Sound effects volume, whole percent. */
  sfx: z.number().int().min(0).max(100),
  haptics: z.boolean(),
  /** 'system' follows the OS; 'on' always reduces motion; 'off' never does. */
  reduceMotion: z.enum(MOTION_CHOICES),
  quality: z.enum(QUALITY_CHOICES),
});

export type Settings = z.infer<typeof SettingsV5Schema>;
export type SettingsV4 = z.infer<typeof SettingsV4Schema>;
export type MotionChoice = (typeof MOTION_CHOICES)[number];
export type QualityChoice = (typeof QUALITY_CHOICES)[number];

/** What a new player (or an older save) gets. */
export const DEFAULT_SETTINGS: Settings = { master: 100, music: 100, sfx: 100, haptics: true, reduceMotion: 'system', quality: 'auto' };

/**
 * Turn the old on/off sound switch into a master volume: on keeps full volume, off is muted.
 * @param sound - the old switch
 * @returns master volume, whole percent
 */
export function masterFromSound(sound: boolean): number {
  return sound ? 100 : 0;
}

/**
 * Lift a version 1-3 settings block (sound only) to the current shape.
 * @param old - the old block
 * @returns full settings with the old sound choice kept as master 100 or 0
 */
export function upgradeSettings(old: { sound: boolean }): Settings {
  return { ...DEFAULT_SETTINGS, master: masterFromSound(old.sound) };
}

/**
 * Lift a version 4 settings block to the current shape: only `sound` changes.
 * @param old - the version 4 block
 * @returns the same settings with `master` in place of `sound`
 */
export function upgradeSettingsV4(old: SettingsV4): Settings {
  const { sound, ...rest } = old;
  return { ...rest, master: masterFromSound(sound) };
}

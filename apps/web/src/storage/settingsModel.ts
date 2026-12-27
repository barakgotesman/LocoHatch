import { z } from 'zod';

/** How the app treats the operating system's reduced-motion preference. */
export const MOTION_CHOICES = ['system', 'on', 'off'] as const;
/** Render quality: let the device decide, or force a tier. */
export const QUALITY_CHOICES = ['auto', 'low', 'high'] as const;

/**
 * The player's settings (progress version 4). `sound` is the master switch that has been here
 * since version 1; the rest are new in version 4 and each has a default in DEFAULT_SETTINGS.
 */
export const SettingsV4Schema = z.object({
  sound: z.boolean(),
  /** Music volume, whole percent. */
  music: z.number().int().min(0).max(100),
  /** Sound effects volume, whole percent. */
  sfx: z.number().int().min(0).max(100),
  haptics: z.boolean(),
  /** 'system' follows the OS; 'on' always reduces motion; 'off' never does. */
  reduceMotion: z.enum(MOTION_CHOICES),
  quality: z.enum(QUALITY_CHOICES),
});

export type Settings = z.infer<typeof SettingsV4Schema>;
export type MotionChoice = (typeof MOTION_CHOICES)[number];
export type QualityChoice = (typeof QUALITY_CHOICES)[number];

/** What a new player (or an older save) gets. */
export const DEFAULT_SETTINGS: Settings = { sound: true, music: 100, sfx: 100, haptics: true, reduceMotion: 'system', quality: 'auto' };

/**
 * Lift a version 1-3 settings block (sound only) to the current shape.
 * @param old - the old block
 * @returns full settings with the old sound choice kept
 */
export function upgradeSettings(old: { sound: boolean }): Settings {
  return { ...DEFAULT_SETTINGS, sound: old.sound };
}

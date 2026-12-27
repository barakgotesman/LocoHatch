import type { LevelEnvDef } from '@loco/shared';
import { OFFICE_PARK } from '../theme';
import type { Theme } from '../theme';

const cache = new Map<string, Theme>();

/**
 * The truck theme for one level's environment: the shared kitchen look with that level's sky,
 * ground colours and lighting. Cached per environment because textures are keyed by theme
 * identity, so a new object on every render would rebuild every floor and street texture.
 * @param env - environment data
 * @returns a stable theme for that environment
 */
export function levelTheme(env: LevelEnvDef): Theme {
  let t = cache.get(env.id);
  if (!t) {
    const l = env.light;
    const light = { sun: l.sun, sunIntensity: l.sunIntensity, hemiSky: l.hemiSky, hemiGround: l.hemiGround, hemiIntensity: l.hemiIntensity, rim: l.rim, rimIntensity: l.rimIntensity, bulb: l.bulb, bulbIntensity: l.bulbIntensity, envIntensity: l.envIntensity };
    t = {
      ...OFFICE_PARK,
      sky: env.sky,
      street: env.street,
      sidewalk: env.sidewalk,
      grass: env.grass,
      shadowTint: env.shadowTint,
      light,
    };
    cache.set(env.id, t);
  }
  return t;
}

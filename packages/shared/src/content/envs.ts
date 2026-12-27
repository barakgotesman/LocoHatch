/**
 * Per-level environments: the time of day, weather, street scenery and ambient life around the
 * truck. This is presentation data only. The engine never reads it and no rule may depend on it;
 * the renderer (apps/web/src/rendering/env) turns it into a sky, lights, props and decorative
 * people. Colors are CSS strings so the data stays free of any 3D library.
 */

/** Street scenery set the renderer knows how to build. */
export type SceneryKind = 'officePark' | 'boulevard' | 'cityStreet' | 'nightMarket';

/** Particles that drift through the whole scene. */
export type WeatherKind = 'none' | 'leaves' | 'rain' | 'fireflies' | 'dust';

/** Lighting of one stop, in the same roles the truck theme uses. */
export interface EnvLight {
  sun: string;
  sunIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rim: string;
  rimIntensity: number;
  /** Warm bulbs inside the truck. 0 skips them (two per-pixel lights saved). */
  bulb: string;
  bulbIntensity: number;
  envIntensity: number;
  /** Where the sun sits relative to the kitchen centre [x, height, z]; low = long shadows. */
  sunOffset: [number, number, number];
}

export interface LevelEnvDef {
  /** Level id this environment belongs to. */
  id: string;
  /** Short label for docs and dev tools: time of day and mood. */
  mood: string;
  scenery: SceneryKind;
  /** Background and fog colour, and where the fog starts and ends (world units from the camera). */
  sky: string;
  fogNear: number;
  fogFar: number;
  /** Ground colours around the truck. */
  street: string;
  sidewalk: string;
  grass: string;
  shadowTint: string;
  light: EnvLight;
  weather: WeatherKind;
  /** Particle count on a capable phone; low-end devices draw a fraction of it. */
  weatherCount: number;
  /** Rare gentle sky flashes (never strobing, off under reduced motion). */
  lightning: boolean;
  /** Decorative life, all cosmetic. */
  ambient: {
    /** Pedestrians strolling along the pavement. */
    walkers: number;
    /** Cars and bikes passing on the road. */
    vehicles: number;
    /** Birds hopping on the pavement. */
    birds: number;
    /** A dog on a lead beside one walker. */
    dog: boolean;
  };
}

export const LEVEL_ENVS: Record<string, LevelEnvDef> = {
  // Bright office-park noon: crisp sun, glass towers, parked cars, a few lunch-break walkers.
  '1': {
    id: '1',
    mood: 'Bright noon',
    scenery: 'officePark',
    sky: '#9FC4EE',
    fogNear: 34,
    fogFar: 70,
    street: '#5E6AA3',
    sidewalk: '#F3D9BC',
    grass: '#7DB86A',
    shadowTint: '#7A5AB8',
    light: {
      sun: '#FFF0D2',
      sunIntensity: 2.5,
      hemiSky: '#D8E8FF',
      hemiGround: '#B3A0D8',
      hemiIntensity: 0.85,
      rim: '#A9CCFF',
      rimIntensity: 0.55,
      bulb: '#FFC98A',
      bulbIntensity: 0,
      envIntensity: 0.35,
      sunOffset: [-4.5, 9, 3.5],
    },
    weather: 'dust',
    weatherCount: 28,
    lightning: false,
    ambient: { walkers: 4, vehicles: 1, birds: 3, dog: false },
  },
  // Golden late afternoon: low warm sun with long shadows, a tree-lined boulevard, drifting leaves.
  '2': {
    id: '2',
    mood: 'Golden afternoon',
    scenery: 'boulevard',
    sky: '#F6C98E',
    fogNear: 30,
    fogFar: 64,
    street: '#7B6AA0',
    sidewalk: '#F1CFA4',
    grass: '#9DBE55',
    shadowTint: '#9A5A8E',
    light: {
      sun: '#FFC27A',
      sunIntensity: 2.7,
      hemiSky: '#FFE2B8',
      hemiGround: '#C48AA8',
      hemiIntensity: 0.8,
      rim: '#FFB5A0',
      rimIntensity: 0.6,
      bulb: '#FFC98A',
      bulbIntensity: 0,
      envIntensity: 0.35,
      sunOffset: [-7.5, 5.5, 2.5],
    },
    weather: 'leaves',
    weatherCount: 34,
    lightning: false,
    ambient: { walkers: 5, vehicles: 2, birds: 4, dog: true },
  },
  // Rainy overcast: grey-blue light, wet road and puddles, shop fronts, traffic, warm kitchen glow.
  '3': {
    id: '3',
    mood: 'Rainy overcast',
    scenery: 'cityStreet',
    sky: '#6B7899',
    fogNear: 26,
    fogFar: 56,
    street: '#3F4666',
    sidewalk: '#B9B3C6',
    grass: '#5E8A66',
    shadowTint: '#4C4A86',
    light: {
      sun: '#C4D0EE',
      sunIntensity: 1.1,
      hemiSky: '#AEBBDC',
      hemiGround: '#5E5A88',
      hemiIntensity: 0.8,
      rim: '#9CB8E8',
      rimIntensity: 0.5,
      bulb: '#FFB36B',
      bulbIntensity: 5,
      envIntensity: 0.3,
      sunOffset: [-3, 10, 2],
    },
    weather: 'rain',
    weatherCount: 320,
    lightning: true,
    ambient: { walkers: 5, vehicles: 3, birds: 0, dog: false },
  },
  // Night market: dark blue sky, string lights and lanterns, neon, glowing fryers, fireflies.
  '4': {
    id: '4',
    mood: 'Neon night',
    scenery: 'nightMarket',
    sky: '#1B1838',
    fogNear: 30,
    fogFar: 62,
    street: '#2A2650',
    sidewalk: '#5A5490',
    grass: '#2E5A4E',
    shadowTint: '#2A1C5E',
    light: {
      sun: '#B8B4FF',
      sunIntensity: 1.9,
      hemiSky: '#9690D8',
      hemiGround: '#3A3470',
      hemiIntensity: 1.05,
      rim: '#7FD0FF',
      rimIntensity: 0.9,
      bulb: '#FFB36B',
      bulbIntensity: 7,
      envIntensity: 0.35,
      sunOffset: [4.5, 9, 3.5],
    },
    weather: 'fireflies',
    weatherCount: 26,
    lightning: false,
    ambient: { walkers: 6, vehicles: 1, birds: 0, dog: true },
  },
  // Beach promenade at midday: turquoise sky, sand-coloured pavement, strollers and gulls. There
  // is no beach scenery set yet, so it reuses the boulevard props under a seaside palette.
  '5': {
    id: '5',
    mood: 'Seaside noon',
    scenery: 'boulevard',
    sky: '#8ED6F2',
    fogNear: 36,
    fogFar: 74,
    street: '#B9A27A',
    sidewalk: '#F6E7C4',
    grass: '#A8CC74',
    shadowTint: '#5E7FB8',
    light: {
      sun: '#FFF4D6',
      sunIntensity: 2.6,
      hemiSky: '#CDEBFF',
      hemiGround: '#D9C49A',
      hemiIntensity: 0.9,
      rim: '#BFE4FF',
      rimIntensity: 0.5,
      bulb: '#FFC98A',
      bulbIntensity: 0,
      envIntensity: 0.38,
      sunOffset: [-4, 9, 3.5],
    },
    weather: 'dust',
    weatherCount: 22,
    lightning: false,
    ambient: { walkers: 5, vehicles: 1, birds: 4, dog: true },
  },
  // Beach at sunset: the same promenade under a low pink sun and long shadows.
  '6': {
    id: '6',
    mood: 'Seaside sunset',
    scenery: 'boulevard',
    sky: '#F2A98C',
    fogNear: 32,
    fogFar: 68,
    street: '#9A7F8A',
    sidewalk: '#EBCBB0',
    grass: '#8FB86A',
    shadowTint: '#7A4A8E',
    light: {
      sun: '#FFC58A',
      sunIntensity: 2.3,
      hemiSky: '#FFD6C0',
      hemiGround: '#B68AA8',
      hemiIntensity: 0.85,
      rim: '#FF9FB0',
      rimIntensity: 0.7,
      bulb: '#FFB36B',
      bulbIntensity: 2,
      envIntensity: 0.35,
      sunOffset: [-6.5, 5, 3.5],
    },
    weather: 'none',
    weatherCount: 0,
    lightning: false,
    ambient: { walkers: 5, vehicles: 0, birds: 3, dog: false },
  },
};

/**
 * Look up a level's environment, falling back to the first stop for unknown ids so a new level
 * without art still draws.
 * @param levelId - level id
 * @returns the environment definition
 */
export function getLevelEnv(levelId: string): LevelEnvDef {
  return LEVEL_ENVS[levelId] ?? LEVEL_ENVS['1']!;
}

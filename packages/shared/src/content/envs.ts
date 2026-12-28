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

/** Environments of levels 1-6, written out in full. */
const EARLY_ENVS: Record<string, LevelEnvDef> = {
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

/** The parts of an environment that differ from one level of the later districts to the next. */
interface EnvSpec {
  mood: string;
  scenery: SceneryKind;
  sky: string;
  /** Fog distance; shorter fog feels closer and moodier. */
  fog: [number, number];
  /** Street, sidewalk, grass and shadow tint. */
  ground: [string, string, string, string];
  /** Sun colour, intensity and offset. */
  sun: [string, number, [number, number, number]];
  /** Hemisphere sky colour, ground colour and intensity. */
  hemi: [string, string, number];
  /** Rim colour and intensity. */
  rim: [string, number];
  /** Truck bulb intensity: 0 by day, warm and strong at night. */
  bulb: number;
  weather: [WeatherKind, number];
  ambient: LevelEnvDef['ambient'];
}

/**
 * Expand a compact spec into a full environment (same shape as the hand-written ones above).
 * @param id - level id
 * @param s - what differs for this level
 * @returns the environment definition
 */
function env(id: string, s: EnvSpec): LevelEnvDef {
  return {
    id,
    mood: s.mood,
    scenery: s.scenery,
    sky: s.sky,
    fogNear: s.fog[0],
    fogFar: s.fog[1],
    street: s.ground[0],
    sidewalk: s.ground[1],
    grass: s.ground[2],
    shadowTint: s.ground[3],
    light: {
      sun: s.sun[0],
      sunIntensity: s.sun[1],
      hemiSky: s.hemi[0],
      hemiGround: s.hemi[1],
      hemiIntensity: s.hemi[2],
      rim: s.rim[0],
      rimIntensity: s.rim[1],
      bulb: '#FFB36B',
      bulbIntensity: s.bulb,
      envIntensity: 0.35,
      sunOffset: s.sun[2],
    },
    weather: s.weather[0],
    weatherCount: s.weather[1],
    lightning: false,
    ambient: s.ambient,
  };
}

/**
 * Environments of levels 7-20, one district at a time. Only the scenery sets that exist are used
 * (boulevard for the beach and the White City, nightMarket for the market, cityStreet for the old
 * port); the sky, light, ground and ambient life make each level its own moment. Dedicated beach
 * and port scenery sets would be a rendering change, not a data one.
 */
const LATER_ENVS: readonly LevelEnvDef[] = [
  // Gordon Beach: afternoon, then sunset.
  env('7', { mood: 'Seaside afternoon', scenery: 'boulevard', sky: '#9ADDF5', fog: [36, 74], ground: ['#B9A27A', '#F6E7C4', '#A8CC74', '#5E7FB8'], sun: ['#FFE9B8', 2.5, [-5, 7, 3.5]], hemi: ['#CDEBFF', '#D9C49A', 0.9], rim: ['#BFE4FF', 0.5], bulb: 0, weather: ['dust', 20], ambient: { walkers: 6, vehicles: 0, birds: 5, dog: true } }),
  env('8', { mood: 'Sunset glow', scenery: 'boulevard', sky: '#F59A7C', fog: [30, 66], ground: ['#9A7F8A', '#EBCBB0', '#8FB86A', '#7A4A8E'], sun: ['#FFB070', 2.2, [-7, 3.8, 3.5]], hemi: ['#FFC9B0', '#B68AA8', 0.85], rim: ['#FF8FA8', 0.8], bulb: 2.5, weather: ['none', 0], ambient: { walkers: 6, vehicles: 0, birds: 3, dog: false } }),
  // White City: golden hour on Dizengoff and Rothschild, ending in early-evening theatre lights.
  env('9', { mood: 'Golden hour', scenery: 'boulevard', sky: '#F8D9A0', fog: [32, 68], ground: ['#8C86A6', '#F6E9D2', '#8DBA62', '#8A5A8E'], sun: ['#FFD08A', 2.6, [-7, 5, 3]], hemi: ['#FFE6BC', '#C9A0A8', 0.85], rim: ['#FFC0A0', 0.6], bulb: 0.5, weather: ['dust', 18], ambient: { walkers: 6, vehicles: 2, birds: 2, dog: true } }),
  env('10', { mood: 'Cafe light', scenery: 'boulevard', sky: '#F5C98C', fog: [30, 66], ground: ['#8A82A2', '#F3E2C8', '#86B45E', '#8A4F8A'], sun: ['#FFC37A', 2.5, [-7.5, 4.6, 3]], hemi: ['#FFE0B0', '#C49AA8', 0.85], rim: ['#FFB8A0', 0.65], bulb: 1, weather: ['leaves', 14], ambient: { walkers: 7, vehicles: 2, birds: 2, dog: true } }),
  env('11', { mood: 'Late golden hour', scenery: 'boulevard', sky: '#F2BE86', fog: [30, 64], ground: ['#867EA0', '#F0DCC0', '#82B05A', '#8A4A88'], sun: ['#FFB66E', 2.4, [-8, 4, 3]], hemi: ['#FFD8A8', '#BE96A8', 0.85], rim: ['#FFA89C', 0.7], bulb: 1.5, weather: ['dust', 16], ambient: { walkers: 6, vehicles: 2, birds: 1, dog: false } }),
  env('12', { mood: 'Theatre evening', scenery: 'boulevard', sky: '#C98FB0', fog: [28, 60], ground: ['#6A6290', '#D9C4D0', '#6E9A6A', '#5E3E86'], sun: ['#FFB27A', 1.5, [-6, 3, 3.5]], hemi: ['#E4B5D0', '#8E7AA8', 0.9], rim: ['#FF9FC0', 0.8], bulb: 4, weather: ['none', 0], ambient: { walkers: 8, vehicles: 1, birds: 0, dog: false } }),
  // Carmel Market and Florentin: dusk deepening to a neon night.
  env('13', { mood: 'Market dusk', scenery: 'nightMarket', sky: '#B77C9E', fog: [28, 60], ground: ['#4A3F70', '#8E7AA8', '#4E7A5A', '#4A2C7E'], sun: ['#FFB78A', 1.7, [-5.5, 6, 3.5]], hemi: ['#D9A0C0', '#5A4A88', 1], rim: ['#FF9FB0', 0.8], bulb: 4, weather: ['fireflies', 18], ambient: { walkers: 7, vehicles: 1, birds: 0, dog: true } }),
  env('14', { mood: 'Market blue hour', scenery: 'nightMarket', sky: '#5E4F86', fog: [28, 60], ground: ['#3A3368', '#6E6AA0', '#3E6A56', '#3A2A76'], sun: ['#C4A8FF', 1.7, [4.5, 8, 3.5]], hemi: ['#A89AE0', '#4A4480', 1], rim: ['#8FC8FF', 0.85], bulb: 5.5, weather: ['fireflies', 22], ambient: { walkers: 7, vehicles: 1, birds: 0, dog: false } }),
  env('15', { mood: 'Wired night', scenery: 'nightMarket', sky: '#2C2A58', fog: [28, 60], ground: ['#2E2A5A', '#5A5490', '#2E5A4E', '#2E1E6A'], sun: ['#B4B0FF', 1.8, [4.5, 9, 3.5]], hemi: ['#9690D8', '#3A3470', 1.05], rim: ['#7FD0FF', 0.9], bulb: 6.5, weather: ['fireflies', 26], ambient: { walkers: 6, vehicles: 1, birds: 0, dog: true } }),
  env('16', { mood: 'Neon night', scenery: 'nightMarket', sky: '#17142F', fog: [26, 56], ground: ['#24204A', '#4E4888', '#264A44', '#24166A'], sun: ['#A8A4FF', 1.7, [4.5, 9, 3.5]], hemi: ['#8A84D0', '#322C68', 1.05], rim: ['#FF5FB0', 1], bulb: 8, weather: ['fireflies', 30], ambient: { walkers: 6, vehicles: 1, birds: 0, dog: false } }),
  // Jaffa Port: sunset over the old town, ending in festival lights.
  env('17', { mood: 'Port sunset', scenery: 'cityStreet', sky: '#F7A66E', fog: [30, 64], ground: ['#8A7A86', '#E8C794', '#8FA85E', '#7A4A7E'], sun: ['#FFB070', 2.4, [-7, 4, 3.5]], hemi: ['#FFD2A8', '#B88A98', 0.85], rim: ['#FF9A90', 0.7], bulb: 1.5, weather: ['dust', 16], ambient: { walkers: 6, vehicles: 1, birds: 4, dog: true } }),
  env('18', { mood: 'Harbour glow', scenery: 'cityStreet', sky: '#F28F5E', fog: [28, 62], ground: ['#847486', '#E0BA88', '#8AA45A', '#76467A'], sun: ['#FFA060', 2.3, [-7.5, 3.6, 3.5]], hemi: ['#FFC49A', '#B08498', 0.85], rim: ['#FF8A88', 0.75], bulb: 2.5, weather: ['dust', 14], ambient: { walkers: 6, vehicles: 1, birds: 5, dog: false } }),
  env('19', { mood: 'Clock-tower dusk', scenery: 'cityStreet', sky: '#E0786E', fog: [28, 60], ground: ['#7A6C86', '#D6AE86', '#84A058', '#6E4278'], sun: ['#FF9060', 2, [-8, 3.2, 3.5]], hemi: ['#F0B0A0', '#A07C9C', 0.85], rim: ['#FF7F9A', 0.8], bulb: 3.5, weather: ['none', 0], ambient: { walkers: 7, vehicles: 1, birds: 3, dog: true } }),
  env('20', { mood: 'Festival lights', scenery: 'cityStreet', sky: '#5B4A8C', fog: [26, 58], ground: ['#4A3F78', '#9A82B0', '#4E7A5E', '#442C84'], sun: ['#D0A8FF', 1.6, [4.5, 7, 3.5]], hemi: ['#B8A0E8', '#4E4686', 1], rim: ['#FFB060', 0.9], bulb: 7, weather: ['fireflies', 28], ambient: { walkers: 8, vehicles: 0, birds: 0, dog: false } }),
];

/** Environments by level id: 1-6 written out, 7-20 expanded from compact specs. */
export const LEVEL_ENVS: Record<string, LevelEnvDef> = { ...EARLY_ENVS, ...Object.fromEntries(LATER_ENVS.map((e) => [e.id, e])) };

/**
 * Look up a level's environment, falling back to the first stop for unknown ids so a new level
 * without art still draws.
 * @param levelId - level id
 * @returns the environment definition
 */
export function getLevelEnv(levelId: string): LevelEnvDef {
  return LEVEL_ENVS[levelId] ?? LEVEL_ENVS['1']!;
}

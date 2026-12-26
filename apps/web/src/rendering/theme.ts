/**
 * Colors are set per role, never per object, so a new theme (a stop on the road trip, or a
 * truck paint job) is one more entry here. Models read roles, never hex values of their own.
 */
export interface Theme {
  /** Background and fog. */
  sky: string;
  /** Truck paint. */
  body: string;
  /** Stripe along the truck walls, hatch ledge, queue dots. */
  trim: string;
  /** Awning stripes and small pops of color in the dressing. */
  accent: string;
  /** Two floor tones; the checker gives a sense of the grid and of distance. */
  floorA: string;
  floorB: string;
  /** Asphalt around the truck. */
  street: string;
  /** Pavement on the customer side of the truck. */
  sidewalk: string;
  /** Planters, lawn strips. */
  grass: string;
  /** Stainless steel of counters and appliances. */
  steel: string;
  /** Dark steel: grill bodies, kick plates, handles. */
  steelDark: string;
  /** Light wood: crates, cutting boards. */
  wood: string;
  /** Dark wood: crate slats, bench legs. */
  woodDark: string;
  /** Lighting. Day themes lean on the sun; night themes lean on the warm bulbs. */
  light: {
    sun: string;
    sunIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    bulb: string;
    bulbIntensity: number;
    /** Strength of the soft environment reflections on steel. */
    envIntensity: number;
  };
}

/** Night market stop: dark street, warm bulbs carry the scene. */
export const NIGHT: Theme = {
  sky: '#141128',
  body: '#1F8A91',
  trim: '#FFC857',
  accent: '#FF4F81',
  floorA: '#CFC8E0',
  floorB: '#6D648F',
  street: '#242040',
  sidewalk: '#3A3560',
  grass: '#2E5A4E',
  steel: '#B9C0CC',
  steelDark: '#3A3F4B',
  wood: '#C98F52',
  woodDark: '#8A5A31',
  light: {
    sun: '#CFC8FF',
    sunIntensity: 2.2,
    hemiSky: '#8C86C9',
    hemiGround: '#2A2548',
    hemiIntensity: 0.9,
    bulb: '#FFB36B',
    bulbIntensity: 8,
    envIntensity: 0.35,
  },
};

/**
 * Office Park stop (daytime lunch): the "painted truck" row of the spec, with a calmer floor. The spec's
 * red floor tone would compete with tomatoes and raw patties, and the design rules say food must
 * be the most saturated thing on screen, so the second tone is a cool grey-blue instead.
 */
export const OFFICE_PARK: Theme = {
  sky: '#9FC4EE',
  body: '#2547C9',
  trim: '#F4A81D',
  accent: '#E8432E',
  floorA: '#F5F7F6',
  floorB: '#C5CFDA',
  street: '#8D93A6',
  sidewalk: '#D9D4CB',
  grass: '#7DB86A',
  steel: '#C4CBD6',
  steelDark: '#4A505E',
  wood: '#D9A066',
  woodDark: '#9C6B3E',
  light: {
    sun: '#FFF1DC',
    sunIntensity: 2.2,
    hemiSky: '#CFE3FF',
    hemiGround: '#8A8F7A',
    hemiIntensity: 0.75,
    bulb: '#FFC98A',
    // Bulbs are invisible at noon; skipping them saves two per-pixel lights on every surface.
    bulbIntensity: 0,
    envIntensity: 0.35,
  },
};

/**
 * Theme the scene draws with. Levels do not name a stop yet; once content gets a stop or theme
 * field, the scene should pick from it instead of this constant.
 */
export const ACTIVE_THEME: Theme = OFFICE_PARK;

/** Food colors: the most saturated things on screen, so they pop against the calm environment. */
export const FOOD = {
  bun: '#E8A33D',
  bunTop: '#D98A2B',
  bunCrumb: '#F6DDB0',
  sesame: '#FFF4DA',
  pattyRaw: '#F07C8E',
  pattyRawFat: '#FFD3DA',
  pattyCooked: '#7A4528',
  pattyGrillMark: '#3B1F12',
  pattyBurnt: '#1A1616',
  pattyEmber: '#4A2A22',
  lettuce: '#5FCB4E',
  lettuceDark: '#3E9E3A',
  lettuceRib: '#C8F0A8',
  tomato: '#E63B2E',
  tomatoFlesh: '#FF7A5C',
  tomatoSeed: '#FFD27A',
  stem: '#3F8F2F',
  cheese: '#FFC629',
  cheeseHole: '#F2AE10',
  friesRaw: '#F3E6B5',
  friesCooked: '#F5B731',
  friesBurnt: '#4A3020',
  friesCarton: '#E8432E',
  plate: '#FFFFFF',
  plateRim: '#E3E9F0',
  unknown: '#B8A6E8',
  /** Emissive glow on food pulled inside its golden window. */
  perfectGlow: '#FFC857',
} as const;

/** Per-kind accent colors not covered by a theme role (bins, knobs, heat). */
export const STATION_COLOR = {
  crate: '#B4783C',
  counter: '#B9C0CC',
  grill: '#3A3F4B',
  board: '#D9A066',
  fryer: '#9AA3B2',
  plateRack: '#6F7FA3',
  hatch: '#FFC857',
  trash: '#3C6B4D',
  knob: '#E8432E',
  heatIdle: '#5A1E10',
  heatHot: '#FF6B2C',
  oilIdle: '#8A6A1E',
  oilHot: '#F2B630',
} as const;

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
  /** Two floor tones; the pattern gives a sense of the grid and of distance. */
  floorA: string;
  floorB: string;
  /** Floor pattern: patterned tiles with a diamond inlay, or warm wood planks. */
  floorStyle: 'tile' | 'plank';
  /** Painted interior walls and the wainscot band under them. */
  wall: string;
  wainscot: string;
  /** Painted counter cabinets (the chunky colored base under the wood top). */
  cabinet: string;
  /** Rug lane through the kitchen: body and border colors. */
  rug: string;
  rugTrim: string;
  /** Pale plaster and a deep shadow tint, used for baked contact shadows (never black). */
  shadowTint: string;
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
    /** Cool back light that separates chefs and stations from the floor. */
    rim: string;
    rimIntensity: number;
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
  floorA: '#D9A066',
  floorB: '#B97B45',
  floorStyle: 'plank',
  wall: '#6E5AB8',
  wainscot: '#FF4F81',
  cabinet: '#FF4F81',
  rug: '#1F8A91',
  rugTrim: '#FFC857',
  shadowTint: '#2A1C5E',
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
    rim: '#7FD0FF',
    rimIntensity: 0.9,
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
  accent: '#D8452F',
  floorA: '#FFF1D0',
  floorB: '#F6C98E',
  floorStyle: 'tile',
  wall: '#FFE08A',
  wainscot: '#1FA79B',
  cabinet: '#1FA79B',
  rug: '#4C5FD0',
  rugTrim: '#FFC857',
  shadowTint: '#7A5AB8',
  street: '#5E6AA3',
  sidewalk: '#F3D9BC',
  grass: '#7DB86A',
  steel: '#D4DAE4',
  steelDark: '#4A505E',
  wood: '#F2C486',
  woodDark: '#A86F3A',
  light: {
    sun: '#FFE6C2',
    sunIntensity: 2.35,
    hemiSky: '#D8E8FF',
    hemiGround: '#B3A0D8',
    hemiIntensity: 0.88,
    rim: '#A9CCFF',
    rimIntensity: 0.55,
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
  bun: '#D99A45',
  bunTop: '#C27A2C',
  bunCrumb: '#F6DDB0',
  sesame: '#FFF4DA',
  pattyRaw: '#E0707A',
  pattyRawFat: '#FFD3DA',
  pattyCooked: '#7A4528',
  pattyGrillMark: '#3B1F12',
  pattyBurnt: '#1A1616',
  pattyEmber: '#4A2A22',
  lettuce: '#6DB84A',
  lettuceDark: '#4A9A3A',
  lettuceRib: '#C8F0A8',
  tomato: '#D9402F',
  tomatoFlesh: '#FF7A5C',
  tomatoSeed: '#FFD27A',
  stem: '#3F8F2F',
  cheese: '#F2B92E',
  cheeseHole: '#F2AE10',
  friesRaw: '#F3E6B5',
  friesCooked: '#EDB033',
  friesBurnt: '#4A3020',
  friesCarton: '#E8432E',
  onionSkin: '#A8449A',
  onionFlesh: '#FBF4F8',
  onionInner: '#E3C4E8',
  onionRidge: '#D9A0CF',
  onionDry: '#C98A3E',
  onionRoot: '#EFE3C8',
  steakRaw: '#C4473A',
  steakFat: '#F7DCCB',
  steakCooked: '#6B3A24',
  steakBone: '#F3EBDD',
  steakBurnt: '#1C1717',
  toastRaw: '#EFD9A8',
  toastCooked: '#B8782A',
  toastBurnt: '#2A1D16',
  sauceRed: '#E2362B',
  pita: '#E9C98A',
  pitaToast: '#C9893A',
  pitaBurnt: '#2A1D16',
  pitaPocket: '#F7E6BD',
  hummus: '#EBD3A0',
  hummusDark: '#D2B070',
  paprika: '#C8441E',
  falafel: '#8A5A2A',
  falafelDark: '#5A3416',
  falafelBurnt: '#1C1410',
  falafelHerb: '#5E9E34',
  eggplant: '#5B2A6E',
  eggplantFried: '#9A5A2E',
  eggplantFlesh: '#E8D49A',
  eggplantCap: '#3F8F2F',
  eggWhite: '#FFFDF4',
  eggRaw: '#F3EEDC',
  eggYolk: '#FFB81F',
  tahini: '#D8BF8E',
  fishRaw: '#C9D6DC',
  fishBelly: '#F2F5F6',
  fishCooked: '#D9902F',
  fishCookedLight: '#F2C46A',
  fishBurnt: '#1C1410',
  cup: '#FFF8EA',
  cupBand: '#4FB3E8',
  lemon: '#FFE14D',
  lemonRind: '#E8C21E',
  lemonade: '#FFE96B',
  straw: '#E8432E',
  iceCream: '#FFF0F5',
  cone: '#E3AE5B',
  strawberry: '#FF4D5E',
  strawberryLeaf: '#4FA844',
  chocolate: '#7A4A2B',
  chocolateDark: '#4E2C16',
  strawberryShake: '#FF8AA3',
  chocolateShake: '#8B5A3B',
  cream: '#FFF8EA',
  cherry: '#E8432E',
  dough: '#F6E7C1',
  doughShade: '#E3CF9C',
  crustRaw: '#F1DDB0',
  crustCooked: '#D9923F',
  crustBurnt: '#2A1D16',
  cheeseRaw: '#F7E7A0',
  pepperoni: '#B5301F',
  pepperoniDark: '#7E1F14',
  mushroom: '#D8C3A0',
  mushroomCap: '#B89A72',
  ham: '#F29A9A',
  pineapple: '#FFD84A',
  pineappleLeaf: '#4F9D3A',
  basil: '#3E9A3A',
  mozzarella: '#FFFBEF',
  sliceCut: '#7A5530',
  plate: '#FFFFFF',
  plateRim: '#E3E9F0',
  unknown: '#B8A6E8',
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

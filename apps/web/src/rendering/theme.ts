/** Colors are set per role, never per object, so a new theme is one more entry here. */
export interface Theme {
  sky: string;
  body: string;
  trim: string;
  accent: string;
  floorA: string;
  floorB: string;
  street: string;
}

export const NIGHT: Theme = {
  sky: '#141128',
  body: '#1F8A91',
  trim: '#FFC857',
  accent: '#FF4F81',
  floorA: '#CFC8E0',
  floorB: '#6D648F',
  street: '#242040',
};

/** Food colors: the most saturated things on screen, so they pop against the calm environment. */
export const FOOD = {
  bun: '#E8A33D',
  pattyRaw: '#F07C8E',
  pattyCooked: '#7A4528',
  pattyBurnt: '#1A1616',
  plate: '#FFFFFF',
  lettuce: '#5FCB4E',
  tomato: '#E63B2E',
  cheese: '#FFD23F',
} as const;

/** Per-kind station colors (steel, crate wood, etc.). */
export const STATION_COLOR = {
  crate: '#B4783C',
  counter: '#B9C0CC',
  grill: '#3A3F4B',
  board: '#D9A066',
  plateRack: '#6F7FA3',
  hatch: '#FFC857',
  trash: '#3C6B4D',
} as const;

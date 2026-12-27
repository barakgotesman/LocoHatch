import type { ChefColor } from '@loco/shared';

/**
 * Jacket colour of each co-op seat colour, as drawn on the 3D chefs. Matches the lobby's red,
 * blue, green and yellow swatches. Shared by the kitchen scene and the skin UI so a seat looks
 * the same everywhere.
 */
export const SEAT_JACKET: Record<ChefColor, string> = { red: '#E8432E', blue: '#3B8ED0', green: '#2BA84A', yellow: '#F2B632' };

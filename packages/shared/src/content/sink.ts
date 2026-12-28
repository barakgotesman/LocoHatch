/**
 * Tunables of the sink and dirty plates (decision 0014). A sink is an attended wash station: the
 * chef stands there and the wash only advances while they do (like chopping), then one dirty plate
 * goes back into the racks clean.
 */
export const SINK = {
  /** Seconds of a chef standing at the sink to wash one plate. */
  washSec: 2.2,
} as const;

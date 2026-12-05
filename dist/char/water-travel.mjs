export const WATER_DRY = 0;
export const WATER_WADE = 1;
export const WATER_SWIM = 2;

export function waterTravelMode(surface, support, feet, wasSwimming = false) {
  if (!Number.isFinite(surface) || feet > surface + 0.12 || surface - support < 0.14) return WATER_DRY;
  return surface - support >= (wasSwimming ? 0.68 : 0.9) ? WATER_SWIM : WATER_WADE;
}

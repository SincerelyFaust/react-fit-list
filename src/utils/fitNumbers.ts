export const DEFAULT_SPACING = 8;
export const FALLBACK_DISCLOSURE_WIDTH = 44;

export function toNonNegativeNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : fallback;
}

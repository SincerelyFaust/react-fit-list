import type { TrimFrom } from "../types";

type CalculateFitOptions = {
  containerWidth: number;
  itemWidths: readonly number[];
  largestAllowedCount: number;
  spacing: number;
  trimFrom: TrimFrom;
  reserveDisclosureSpace: boolean;
  getDisclosureWidth: (hiddenCount: number) => number;
  skipImpossibleDisclosureMeasurements?: boolean;
};

type FitResult = {
  visibleCount: number;
  reservedDisclosureWidth?: number;
};

// Inputs are normalized by the hook. This calculation has no React or DOM
// dependencies; the caller supplies disclosure widths for each candidate.
export function calculateFit({
  containerWidth,
  itemWidths,
  largestAllowedCount,
  spacing,
  trimFrom,
  reserveDisclosureSpace,
  getDisclosureWidth,
  skipImpossibleDisclosureMeasurements = false,
}: CalculateFitOptions): FitResult {
  const prefixWidths = [0];
  let totalItemWidth = 0;
  for (const width of itemWidths) {
    totalItemWidth += width;
    prefixWidths.push(totalItemWidth);
  }

  const getVisibleItemsWidth = (count: number) => {
    if (count <= 0) return 0;
    // Reject a missing sum rather than treating it as zero-width content.
    if (trimFrom === "end") return prefixWidths[count] ?? Number.NaN;

    const startIndex = itemWidths.length - count;
    return totalItemWidth - (prefixWidths[startIndex] ?? Number.NaN);
  };

  // Prefix sums make each candidate check O(1), so the entire search is O(n).
  // Count-dependent disclosure widths need not be monotonic: check every
  // candidate in descending order until a valid fit is found.
  for (let count = largestAllowedCount; count >= 0; count -= 1) {
    const hiddenCount = itemWidths.length - count;
    const itemsWidth = getVisibleItemsWidth(count);
    const itemsGap = count > 1 ? spacing * (count - 1) : 0;
    const needsDisclosure = hiddenCount > 0 || reserveDisclosureSpace;
    const disclosureGap = needsDisclosure && count > 0 ? spacing : 0;
    const minimumWidth = itemsWidth + itemsGap + disclosureGap;

    // A nonnegative disclosure width cannot make an already-too-wide row fit.
    // Only opt in for internal measurements, preserving user callback calls.
    if (skipImpossibleDisclosureMeasurements && minimumWidth > containerWidth) continue;

    const currentDisclosureWidth = needsDisclosure ? getDisclosureWidth(hiddenCount) : 0;
    const total = minimumWidth + currentDisclosureWidth;

    if (total <= containerWidth) {
      return hiddenCount === 0 && reserveDisclosureSpace
        ? { visibleCount: count, reservedDisclosureWidth: currentDisclosureWidth }
        : { visibleCount: count };
    }
  }

  // If even the disclosure cannot fit, keep all items in the overflow.
  return { visibleCount: 0 };
}

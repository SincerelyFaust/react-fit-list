import type * as React from "react";
import { useCallback, useMemo, useRef, useState } from "react";

import type { UseFitListOptions, UseFitListResult } from "../types";
import { calculateFit } from "../utils/calculateFit";
import {
  DEFAULT_SPACING,
  FALLBACK_DISCLOSURE_WIDTH,
  toNonNegativeNumber,
} from "../utils/fitNumbers";
import { measureBorderBoxWidth, measureContainerContentWidth } from "../utils/measureWidth";
import { useControllableState } from "./useControllableState";
import { useMeasurementLifecycle } from "./useMeasurementLifecycle";

function getEstimatedWidth<T>(
  item: T,
  index: number,
  estimateItemWidth: number | ((item: T, index: number) => number) | undefined,
  fallback: number,
) {
  if (typeof estimateItemWidth === "function") {
    return toNonNegativeNumber(estimateItemWidth(item, index), fallback);
  }

  return toNonNegativeNumber(estimateItemWidth, fallback);
}

/**
 * Headless hook that calculates which items can fit in a single horizontal row.
 *
 * The hook measures the container and item widths, then returns visible/hidden
 * slices plus refs and callbacks needed to wire the calculation into your own UI.
 * Use this when you need the fitting logic without the default `FitList`
 * renderer.
 *
 * @example
 * ```tsx
 * const fit = useFitList({
 *   items: tags,
 *   getItemKey: (tag) => tag.id,
 *   spacing: 8,
 * });
 * ```
 */
export function useFitList<T>(options: UseFitListOptions<T>): UseFitListResult<T> {
  return useFitListInternal(options);
}

// The component can reuse the selected reservation width without exposing it
// through the public hook or invoking the measurement callback during render.
export function useFitListInternal<T>(
  {
    items,
    getItemKey,
    reserveDisclosureSpace = false,
    disclosureWidth,
    spacing = DEFAULT_SPACING,
    trimFrom = "end",
    maxVisibleItems,
    estimateItemWidth,
    measurementMode = "actual",
    open,
    defaultOpen = false,
    onOpenChange,
    measureDisclosureWidth,
  }: UseFitListOptions<T>,
  onReservedDisclosureWidth?: (width: number) => void,
  skipImpossibleDisclosureMeasurements = false,
): UseFitListResult<T> {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const disclosureRef = useRef<HTMLElement | null>(null);
  const itemNodeMap = useRef(new Map<React.Key, HTMLElement>());
  const measureNodeMap = useRef(new Map<React.Key, HTMLElement>());
  const largestAllowedCount = Math.min(
    items.length,
    typeof maxVisibleItems === "number" && Number.isFinite(maxVisibleItems)
      ? Math.max(0, Math.floor(maxVisibleItems))
      : items.length,
  );
  const [visibleCount, setVisibleCount] = useState(largestAllowedCount);
  const [isOpen, setOpen] = useControllableState<boolean>({
    value: open,
    defaultValue: defaultOpen,
    onChange: onOpenChange,
  });

  const normalizedSpacing = toNonNegativeNumber(spacing, DEFAULT_SPACING);
  const normalizedDisclosureWidth =
    typeof disclosureWidth === "number" ? toNonNegativeNumber(disclosureWidth) : undefined;

  const compute = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      setVisibleCount(largestAllowedCount);
      return;
    }

    const clientWidth = container.clientWidth;
    if (!clientWidth) {
      setVisibleCount(largestAllowedCount);
      return;
    }

    const containerWidth = measureContainerContentWidth(container, clientWidth);

    const keys = items.map(getItemKey);
    const itemWidths = items.map((item, index) => {
      const key = keys[index];
      if (measurementMode === "actual" && key !== undefined) {
        const measureNode = measureNodeMap.current.get(key);
        const liveNode = itemNodeMap.current.get(key);
        if (measureNode) return toNonNegativeNumber(measureBorderBoxWidth(measureNode), 0);
        if (liveNode) return toNonNegativeNumber(measureBorderBoxWidth(liveNode), 0);
      }
      return getEstimatedWidth(item, index, estimateItemWidth, 96);
    });

    const automaticDisclosureWidth =
      normalizedDisclosureWidth === undefined && !measureDisclosureWidth
        ? disclosureRef.current
          ? toNonNegativeNumber(
              measureBorderBoxWidth(disclosureRef.current),
              FALLBACK_DISCLOSURE_WIDTH,
            )
          : FALLBACK_DISCLOSURE_WIDTH
        : undefined;

    // Remember automatic widths while overflowing as well: removing items can
    // replace the real disclosure with its placeholder before the next compute.
    if (reserveDisclosureSpace && automaticDisclosureWidth !== undefined) {
      onReservedDisclosureWidth?.(automaticDisclosureWidth);
    }

    const getDisclosureWidth = (hiddenCount: number) => {
      if (typeof normalizedDisclosureWidth === "number") {
        return normalizedDisclosureWidth;
      }

      if (measureDisclosureWidth) {
        return toNonNegativeNumber(measureDisclosureWidth(hiddenCount), FALLBACK_DISCLOSURE_WIDTH);
      }

      return automaticDisclosureWidth ?? FALLBACK_DISCLOSURE_WIDTH;
    };

    const { visibleCount: nextVisible, reservedDisclosureWidth } = calculateFit({
      containerWidth,
      itemWidths,
      largestAllowedCount,
      spacing: normalizedSpacing,
      trimFrom,
      reserveDisclosureSpace,
      getDisclosureWidth,
      skipImpossibleDisclosureMeasurements,
    });

    if (reservedDisclosureWidth !== undefined && automaticDisclosureWidth === undefined) {
      onReservedDisclosureWidth?.(reservedDisclosureWidth);
    }

    setVisibleCount((prev) => (prev === nextVisible ? prev : nextVisible));
  }, [
    trimFrom,
    estimateItemWidth,
    normalizedSpacing,
    getItemKey,
    items,
    measurementMode,
    largestAllowedCount,
    measureDisclosureWidth,
    normalizedDisclosureWidth,
    reserveDisclosureSpace,
    onReservedDisclosureWidth,
    skipImpossibleDisclosureMeasurements,
  ]);

  const { registerItem, registerMeasureItem } = useMeasurementLifecycle({
    containerRef,
    itemNodeMap,
    measureNodeMap,
    measurementMode,
    compute,
  });

  const registerDisclosure = useCallback((node: HTMLElement | null) => {
    disclosureRef.current = node;
  }, []);

  const clampedVisibleCount = Math.max(0, Math.min(visibleCount, largestAllowedCount));

  const closedVisibleItems = useMemo(() => {
    if (trimFrom === "end") return items.slice(0, clampedVisibleCount);
    return items.slice(items.length - clampedVisibleCount);
  }, [clampedVisibleCount, trimFrom, items]);

  const closedHiddenItems = useMemo(() => {
    if (trimFrom === "end") return items.slice(clampedVisibleCount);
    return items.slice(0, items.length - clampedVisibleCount);
  }, [clampedVisibleCount, trimFrom, items]);

  const visibleItems = useMemo(() => {
    if (isOpen) return [...items];
    return closedVisibleItems;
  }, [closedVisibleItems, isOpen, items]);

  const hiddenItems = useMemo(() => {
    if (isOpen) return [];
    return closedHiddenItems;
  }, [closedHiddenItems, isOpen]);

  const toggleOpen = useCallback(() => {
    setOpen(!isOpen);
  }, [isOpen, setOpen]);

  return {
    containerRef,
    registerItem,
    registerMeasureItem,
    registerDisclosure,
    visibleItems,
    hiddenItems,
    hiddenCount: hiddenItems.length,
    closedVisibleItems,
    closedHiddenItems,
    closedHiddenCount: closedHiddenItems.length,
    isOverflowing: closedHiddenItems.length > 0,
    isOpen,
    setOpen,
    toggleOpen,
    recompute: compute,
  };
}

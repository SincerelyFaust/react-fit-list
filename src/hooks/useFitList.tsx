import type * as React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import type { UseFitListOptions, UseFitListResult } from "../types";
import { measureBorderBoxWidth, measureContainerContentWidth } from "../utils/measureWidth";
import { useControllableState } from "./useControllableState";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function toNonNegativeNumber(value: unknown, fallback = 0) {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, value) : fallback;
}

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
    spacing = 8,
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
): UseFitListResult<T> {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const disclosureRef = useRef<HTMLElement | null>(null);
  const itemNodeMap = useRef(new Map<React.Key, HTMLElement>());
  const measureNodeMap = useRef(new Map<React.Key, HTMLElement>());
  const animationFrameRef = useRef<number | null>(null);
  const itemObserverRef = useRef<ResizeObserver | null>(null);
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

  const normalizedSpacing = toNonNegativeNumber(spacing, 8);
  const normalizedDisclosureWidth =
    typeof disclosureWidth === "number" ? toNonNegativeNumber(disclosureWidth, 0) : undefined;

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

    // If even the disclosure cannot fit, keep all items in the overflow.
    let nextVisible = 0;

    const prefixWidths = [0];
    let totalItemWidth = 0;
    for (const width of itemWidths) {
      totalItemWidth += width;
      prefixWidths.push(totalItemWidth);
    }

    const getVisibleItemsWidth = (count: number) => {
      if (count <= 0) return 0;
      // The indices are bounded by the item count; reject a missing sum rather
      // than treating it as zero-width content.
      if (trimFrom === "end") return prefixWidths[count] ?? Number.NaN;

      const startIndex = items.length - count;
      return totalItemWidth - (prefixWidths[startIndex] ?? Number.NaN);
    };

    const automaticDisclosureWidth =
      normalizedDisclosureWidth === undefined && !measureDisclosureWidth
        ? disclosureRef.current
          ? toNonNegativeNumber(measureBorderBoxWidth(disclosureRef.current), 44)
          : 44
        : undefined;

    // Remember automatic widths while overflowing as well: removing items can
    // replace the real disclosure with its placeholder before the next compute.
    if (reserveDisclosureSpace && automaticDisclosureWidth !== undefined) {
      onReservedDisclosureWidth?.(automaticDisclosureWidth);
    }

    const getDisclosureWidth = (hiddenCount: number) => {
      const needsDisclosure = hiddenCount > 0 || reserveDisclosureSpace;
      if (!needsDisclosure) return 0;

      if (typeof normalizedDisclosureWidth === "number") {
        return normalizedDisclosureWidth;
      }

      if (measureDisclosureWidth) {
        return toNonNegativeNumber(measureDisclosureWidth(hiddenCount), 44);
      }

      return automaticDisclosureWidth ?? 44;
    };

    // Walk down from the maximum allowed visible count until the row fits.
    // Prefix sums keep each candidate check O(1) instead of repeatedly slicing
    // and reducing item widths. This makes recomputes scale linearly with the
    // number of items.
    for (let count = largestAllowedCount; count >= 0; count -= 1) {
      const hiddenCount = items.length - count;
      const itemsWidth = getVisibleItemsWidth(count);
      const itemsGap = count > 1 ? normalizedSpacing * (count - 1) : 0;
      const currentDisclosureWidth = getDisclosureWidth(hiddenCount);
      const disclosureGap =
        (hiddenCount > 0 || reserveDisclosureSpace) && count > 0 ? normalizedSpacing : 0;
      const total = itemsWidth + itemsGap + disclosureGap + currentDisclosureWidth;

      if (total <= containerWidth) {
        nextVisible = count;
        if (hiddenCount === 0 && reserveDisclosureSpace && automaticDisclosureWidth === undefined) {
          onReservedDisclosureWidth?.(currentDisclosureWidth);
        }
        break;
      }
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
  ]);

  const requestRecompute = useCallback(() => {
    if (typeof window === "undefined") {
      compute();
      return;
    }

    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    animationFrameRef.current = requestAnimationFrame(() => {
      animationFrameRef.current = null;
      compute();
    });
  }, [compute]);

  useIsoLayoutEffect(() => {
    compute();
  }, [compute]);

  useIsoLayoutEffect(() => {
    const container = containerRef.current;
    const observer =
      container && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(requestRecompute)
        : null;

    if (container && observer) observer.observe(container);

    if (observer && measurementMode === "actual") {
      itemObserverRef.current = observer;
      // Match the width lookup: prefer measurement nodes, falling back to live items.
      for (const node of measureNodeMap.current.values()) {
        observer.observe(node, { box: "border-box" });
      }
      for (const [key, node] of itemNodeMap.current) {
        if (!measureNodeMap.current.has(key)) {
          observer.observe(node, { box: "border-box" });
        }
      }
    }

    return () => {
      itemObserverRef.current = null;
      observer?.disconnect();
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [measurementMode, requestRecompute]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.addEventListener("resize", requestRecompute);
    return () => window.removeEventListener("resize", requestRecompute);
  }, [requestRecompute]);

  const updateItemNode = useCallback(
    (key: React.Key, node: HTMLElement | null, nodes: Map<React.Key, HTMLElement>) => {
      const previous = measureNodeMap.current.get(key) ?? itemNodeMap.current.get(key);

      if (node) {
        nodes.set(key, node);
      } else {
        nodes.delete(key);
      }

      const next = measureNodeMap.current.get(key) ?? itemNodeMap.current.get(key);
      const observer = itemObserverRef.current;
      if (!observer || previous === next) return;

      if (previous) observer.unobserve(previous);
      if (next) observer.observe(next, { box: "border-box" });
    },
    [],
  );

  const registerItem = useCallback(
    (key: React.Key) => (node: HTMLElement | null) => {
      updateItemNode(key, node, itemNodeMap.current);
    },
    [updateItemNode],
  );

  const registerMeasureItem = useCallback(
    (key: React.Key) => (node: HTMLElement | null) => {
      updateItemNode(key, node, measureNodeMap.current);
    },
    [updateItemNode],
  );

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

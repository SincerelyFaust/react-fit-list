import type * as React from "react";
import { useCallback, useEffect, useLayoutEffect, useRef } from "react";

import type { FitListMeasurementMode } from "../types";

const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

type ItemNodeMapRef = React.RefObject<Map<React.Key, HTMLElement>>;

type MeasurementLifecycleOptions = {
  containerRef: React.RefObject<HTMLDivElement | null>;
  itemNodeMap: ItemNodeMapRef;
  measureNodeMap: ItemNodeMapRef;
  measurementMode: FitListMeasurementMode;
  compute: () => void;
};

// Owns resize subscriptions, frame scheduling and observed item registration.
export function useMeasurementLifecycle({
  containerRef,
  itemNodeMap,
  measureNodeMap,
  measurementMode,
  compute,
}: MeasurementLifecycleOptions) {
  const animationFrameRef = useRef<number | null>(null);
  const itemObserverRef = useRef<ResizeObserver | null>(null);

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
  }, [containerRef, itemNodeMap, measureNodeMap, measurementMode, requestRecompute]);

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
    [itemNodeMap, measureNodeMap],
  );

  const registerItem = useCallback(
    (key: React.Key) => (node: HTMLElement | null) => {
      updateItemNode(key, node, itemNodeMap.current);
    },
    [itemNodeMap, updateItemNode],
  );

  const registerMeasureItem = useCallback(
    (key: React.Key) => (node: HTMLElement | null) => {
      updateItemNode(key, node, measureNodeMap.current);
    },
    [measureNodeMap, updateItemNode],
  );

  return { registerItem, registerMeasureItem };
}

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

type Observation = {
  container: HTMLDivElement;
  measurementMode: FitListMeasurementMode;
  observer: ResizeObserver;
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
  const observationRef = useRef<Observation | null>(null);
  const computeRef = useRef(compute);

  const cancelPendingFrame = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  const requestRecompute = useCallback(() => {
    if (typeof window === "undefined") {
      computeRef.current();
      return;
    }

    cancelPendingFrame();
    animationFrameRef.current = requestAnimationFrame(() => {
      animationFrameRef.current = null;
      computeRef.current();
    });
  }, [cancelPendingFrame]);

  useIsoLayoutEffect(() => {
    // Publish only committed calculations, not callbacks from abandoned renders.
    computeRef.current = compute;
    compute();
    return cancelPendingFrame;
  }, [compute, cancelPendingFrame]);

  const disconnectObserver = useCallback(() => {
    const observation = observationRef.current;
    observationRef.current = null;
    observation?.observer.disconnect();
  }, []);

  // Check the committed container ref each render: headless consumers can replace
  // their container without changing any fitting options.
  useIsoLayoutEffect(() => {
    const container = containerRef.current;
    const observation = observationRef.current;

    if (observation?.container === container && observation.measurementMode === measurementMode) {
      return;
    }

    disconnectObserver();
    if (!container || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      if (observationRef.current?.observer === observer) requestRecompute();
    });
    observationRef.current = { container, measurementMode, observer };
    observer.observe(container);

    if (measurementMode === "actual") {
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
  });

  useIsoLayoutEffect(() => {
    return () => {
      disconnectObserver();
      cancelPendingFrame();
    };
  }, [disconnectObserver, cancelPendingFrame]);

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
      const observation = observationRef.current;
      if (!observation || observation.measurementMode !== "actual" || previous === next) return;

      const { observer } = observation;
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

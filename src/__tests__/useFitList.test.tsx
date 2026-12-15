import { StrictMode } from "react";

import { act, render, renderHook } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { FitList } from "../components/FitList";
import { useFitList } from "../hooks/useFitList";
import type { FitListMeasurementMode } from "../types";

const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientWidth", {
    configurable: true,
    get() {
      return 220;
    },
  });
});

afterAll(() => {
  if (originalClientWidth) {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", originalClientWidth);
    return;
  }

  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function createContainer(width: number) {
  const container = document.createElement("div");
  Object.defineProperty(container, "clientWidth", { configurable: true, value: width });
  return container;
}

function createItemNode(width: number) {
  const node = document.createElement("span");
  Object.defineProperty(node, "offsetWidth", { configurable: true, value: width });
  return node;
}

function mockResizeObserver() {
  const observers: TestResizeObserver[] = [];
  let frameId = 0;
  let pendingFrame: { id: number; callback: FrameRequestCallback } | undefined;

  class TestResizeObserver implements ResizeObserver {
    readonly targets = new Map<Element, ResizeObserverOptions | undefined>();

    private readonly callback: ResizeObserverCallback;

    constructor(callback: ResizeObserverCallback) {
      this.callback = callback;
      observers.push(this);
    }

    observe = vi.fn((target: Element, options?: ResizeObserverOptions) => {
      this.targets.set(target, options);
    });

    unobserve = vi.fn((target: Element) => {
      this.targets.delete(target);
    });

    disconnect = vi.fn(() => this.targets.clear());

    notify(target: Element) {
      if (this.targets.has(target)) this.callback([], this);
    }
  }

  const requestFrame = vi.fn((callback: FrameRequestCallback) => {
    frameId += 1;
    pendingFrame = { id: frameId, callback };
    return frameId;
  });
  const cancelFrame = vi.fn((id: number) => {
    if (pendingFrame?.id === id) pendingFrame = undefined;
  });

  vi.stubGlobal("ResizeObserver", TestResizeObserver);
  vi.stubGlobal("requestAnimationFrame", requestFrame);
  vi.stubGlobal("cancelAnimationFrame", cancelFrame);

  return {
    observers,
    getObserver: () => {
      const observer = observers[observers.length - 1];
      if (!observer) throw new Error("Expected a ResizeObserver to be registered");
      return observer;
    },
    requestFrame,
    cancelFrame,
    flushFrame: () => {
      const frame = pendingFrame;
      expect(frame).toBeDefined();
      pendingFrame = undefined;
      act(() => frame?.callback(0));
    },
  };
}

const observedItems = ["A", "B", "C"];
const getObservedItemKey = (item: string) => item;

function ObservedList() {
  const { containerRef, visibleItems, registerItem, registerMeasureItem } = useFitList({
    items: observedItems,
    getItemKey: getObservedItemKey,
    disclosureWidth: 40,
  });

  return (
    <div ref={containerRef} data-testid="observed-container">
      <div data-testid="visible-items">
        {visibleItems.map((item) => (
          <span key={item} ref={registerItem(item)} data-testid={`live-${item}`}>
            {item}
          </span>
        ))}
      </div>
      {observedItems.map((item) => (
        <span key={item} ref={registerMeasureItem(item)} data-testid={`measure-${item}`}>
          {item}
        </span>
      ))}
    </div>
  );
}

describe("useFitList", () => {
  it("computes visible and hidden items in estimated mode", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C", "D"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
      }),
    );

    const container = document.createElement("div");
    result.current.containerRef.current = container;

    act(() => {
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B"]);
    expect(result.current.hiddenItems).toEqual(["C", "D"]);
    expect(result.current.hiddenCount).toBe(2);
    expect(result.current.closedVisibleItems).toEqual(["A", "B"]);
    expect(result.current.closedHiddenItems).toEqual(["C", "D"]);
    expect(result.current.isOverflowing).toBe(true);
  });

  it("respects reserveDisclosureSpace even when everything fits", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 80,
        reserveDisclosureSpace: true,
      }),
    );

    const container = document.createElement("div");
    result.current.containerRef.current = container;

    act(() => {
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A"]);
    expect(result.current.hiddenItems).toEqual(["B"]);
    expect(result.current.hiddenCount).toBe(1);
  });

  it("limits the closed list with maxVisibleItems", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C", "D"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 20,
        disclosureWidth: 40,
        maxVisibleItems: 2,
      }),
    );

    const container = document.createElement("div");
    result.current.containerRef.current = container;

    act(() => {
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B"]);
    expect(result.current.hiddenItems).toEqual(["C", "D"]);
  });

  it("supports controlled open state", () => {
    const onOpenChange = vi.fn();

    const { result, rerender } = renderHook(
      ({ open }: { open?: boolean }) =>
        useFitList({
          items: ["A", "B", "C"],
          getItemKey: (item) => item,
          measurementMode: "estimated",
          estimateItemWidth: 80,
          disclosureWidth: 40,
          open,
          onOpenChange,
        }),
      {
        initialProps: { open: false },
      },
    );

    const container = document.createElement("div");
    result.current.containerRef.current = container;

    act(() => {
      result.current.toggleOpen();
    });

    expect(onOpenChange).toHaveBeenCalledWith(true);

    rerender({ open: true });

    act(() => {
      result.current.recompute();
    });

    expect(result.current.isOpen).toBe(true);
    expect(result.current.visibleItems).toEqual(["A", "B", "C"]);
    expect(result.current.hiddenItems).toEqual([]);
  });

  it("keeps closed overflow details available while open", () => {
    const { result, rerender } = renderHook(
      ({ open }: { open?: boolean }) =>
        useFitList({
          items: ["A", "B", "C", "D"],
          getItemKey: (item) => item,
          measurementMode: "estimated",
          estimateItemWidth: 80,
          disclosureWidth: 40,
          open,
        }),
      {
        initialProps: { open: false },
      },
    );

    const container = document.createElement("div");
    result.current.containerRef.current = container;

    act(() => {
      result.current.recompute();
    });

    expect(result.current.closedHiddenItems).toEqual(["C", "D"]);
    expect(result.current.closedHiddenCount).toBe(2);
    expect(result.current.isOverflowing).toBe(true);

    rerender({ open: true });

    act(() => {
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B", "C", "D"]);
    expect(result.current.hiddenItems).toEqual([]);
    expect(result.current.hiddenCount).toBe(0);
    expect(result.current.closedHiddenItems).toEqual(["C", "D"]);
    expect(result.current.closedHiddenCount).toBe(2);
  });

  it("keeps the original trim, spacing, and measurement defaults", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        estimateItemWidth: 100,
        disclosureWidth: 40,
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(127);
      result.current.registerMeasureItem("A")(createItemNode(40));
      result.current.registerMeasureItem("B")(createItemNode(40));
      result.current.registerMeasureItem("C")(createItemNode(100));
      result.current.registerItem("A")(createItemNode(100));
      result.current.recompute();
    });

    // Two 40px items, two 8px gaps and a 40px disclosure require 136px.
    expect(result.current.visibleItems).toEqual(["A"]);
    expect(result.current.hiddenItems).toEqual(["B", "C"]);
    expect(result.current.isOpen).toBe(false);

    act(() => {
      result.current.containerRef.current = createContainer(136);
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B"]);
  });

  it("uses live item widths and estimates when measurement nodes are missing", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        estimateItemWidth: 80,
        disclosureWidth: 40,
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(146);
      result.current.registerMeasureItem("A")(createItemNode(30));
      result.current.registerItem("B")(createItemNode(60));
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B"]);
    expect(result.current.hiddenItems).toEqual(["C"]);
  });

  it("uses fractional layout widths for both measured and live items", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C", "D"],
        getItemKey: (item) => item,
        disclosureWidth: 40,
      }),
    );
    const container = createContainer(220);
    render(null, { container: document.body.appendChild(container) });

    act(() => {
      result.current.containerRef.current = container;
      for (const item of ["A", "B", "C", "D"]) {
        const node = createItemNode(49);
        node.style.display = "block";
        node.style.boxSizing = "content-box";
        node.style.width = "43.4px";
        node.style.paddingLeft = "2px";
        node.style.paddingRight = "2px";
        node.style.border = "1px solid";
        node.style.transform = "scale(2)";
        container.appendChild(node);
        if (item === "D") {
          result.current.registerItem(item)(node);
        } else {
          result.current.registerMeasureItem(item)(node);
        }
      }
      result.current.recompute();
    });

    // Four 49.4px items and three 8px gaps need 221.6px, not 220px.
    expect(result.current.visibleItems).toEqual(["A", "B", "C"]);
    expect(result.current.hiddenItems).toEqual(["D"]);
  });

  it("allows items to fit when rounding their widths up would hide them", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C", "D"],
        getItemKey: (item) => item,
        disclosureWidth: 40,
        trimFrom: "start",
      }),
    );
    const container = createContainer(219);
    render(null, { container: document.body.appendChild(container) });

    act(() => {
      result.current.containerRef.current = container;
      for (const item of ["A", "B", "C", "D"]) {
        const node = createItemNode(49);
        node.style.display = "block";
        node.style.boxSizing = "border-box";
        node.style.width = "48.6px";
        node.style.paddingLeft = "2px";
        node.style.paddingRight = "2px";
        container.appendChild(node);
        result.current.registerMeasureItem(item)(node);
      }
      result.current.recompute();
    });

    // 4 * 48.6 + 24 = 218.4px, but rounded widths require 220px.
    expect(result.current.visibleItems).toEqual(["A", "B", "C", "D"]);
  });

  it("accounts for fractional container width without counting padding or borders", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 96,
        disclosureWidth: 40,
      }),
    );
    const container = createContainer(220);
    render(null, { container: document.body.appendChild(container) });
    container.style.boxSizing = "border-box";
    container.style.width = "223.6px";
    container.style.paddingLeft = "10px";
    container.style.paddingRight = "10px";
    container.style.border = "2px solid";

    act(() => {
      result.current.containerRef.current = container;
      result.current.recompute();
    });

    // Available width is 199.6px, not 200px.
    expect(result.current.visibleItems).toEqual(["A"]);
  });

  it("falls back to DOM widths when the computed CSS boxes disagree", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B"],
        getItemKey: (item) => item,
        disclosureWidth: 40,
      }),
    );
    const container = createContainer(220);
    render(null, { container: document.body.appendChild(container) });
    container.style.width = "240px";

    act(() => {
      result.current.containerRef.current = container;
      for (const item of ["A", "B"]) {
        const node = createItemNode(110);
        node.style.display = "block";
        node.style.width = "80px";
        container.appendChild(node);
        result.current.registerMeasureItem(item)(node);
      }
      result.current.recompute();
    });

    // DOM widths require 228px; trusting either inconsistent CSS width would fit both.
    expect(result.current.visibleItems).toEqual(["A"]);
  });

  it("uses fractional widths for automatically measured custom disclosures", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
      }),
    );
    const container = createContainer(220);
    render(null, { container: document.body.appendChild(container) });
    const disclosure = createItemNode(44);
    disclosure.style.display = "block";
    disclosure.style.width = "44.4px";
    container.appendChild(disclosure);

    act(() => {
      result.current.containerRef.current = container;
      result.current.registerDisclosure(disclosure);
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A"]);
  });

  it("trims from the start and clamps negative spacing to zero", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
        spacing: -8,
        trimFrom: "start",
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(199);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["C"]);
    expect(result.current.hiddenItems).toEqual(["A", "B"]);

    act(() => {
      result.current.containerRef.current = createContainer(200);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["B", "C"]);
  });

  it("preserves explicit disclosure width precedence", () => {
    const measureDisclosureWidth = vi.fn(() => 200);
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
        measureDisclosureWidth,
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(216);
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B"]);
    expect(measureDisclosureWidth).not.toHaveBeenCalled();
  });

  it("applies and normalizes maxVisibleItems without a container", () => {
    const { result, rerender } = renderHook(
      ({ maxVisibleItems }: { maxVisibleItems?: number }) =>
        useFitList({
          items: observedItems,
          getItemKey: getObservedItemKey,
          trimFrom: "start",
          maxVisibleItems,
        }),
      { initialProps: { maxVisibleItems: 2 } },
    );

    expect(result.current.visibleItems).toEqual(["B", "C"]);
    expect(result.current.closedHiddenItems).toEqual(["A"]);

    rerender({ maxVisibleItems: 1.9 });
    expect(result.current.visibleItems).toEqual(["C"]);

    rerender({ maxVisibleItems: -1 });
    expect(result.current.visibleItems).toEqual([]);

    rerender({ maxVisibleItems: 10 });
    expect(result.current.visibleItems).toEqual(observedItems);

    rerender({ maxVisibleItems: Number.NaN });
    expect(result.current.visibleItems).toEqual(observedItems);

    rerender({ maxVisibleItems: Number.POSITIVE_INFINITY });
    expect(result.current.visibleItems).toEqual(observedItems);
  });

  it("respects maxVisibleItems at zero width and refits when measurable again", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: observedItems,
        getItemKey: getObservedItemKey,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
        maxVisibleItems: 2,
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(128);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["A"]);

    act(() => {
      result.current.containerRef.current = createContainer(0);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["A", "B"]);
    expect(result.current.closedHiddenCount).toBe(1);

    act(() => {
      result.current.containerRef.current = createContainer(220);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["A", "B"]);
  });

  it("preserves the unmeasurable zero-width container fallback", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(0);
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual(["A", "B"]);
  });

  it("hides every item when even the disclosure cannot fit, and recovers when widened", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
      }),
    );

    act(() => {
      result.current.containerRef.current = createContainer(20);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual([]);
    expect(result.current.hiddenItems).toEqual(["A", "B", "C"]);
    expect(result.current.isOverflowing).toBe(true);

    act(() => {
      result.current.containerRef.current = createContainer(128);
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["A"]);
  });

  it("subtracts horizontal container padding without subtracting vertical padding", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A", "B", "C"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 80,
        disclosureWidth: 40,
      }),
    );
    const container = createContainer(220);
    render(null, { container: document.body.appendChild(container) });
    container.style.paddingTop = "40px";
    container.style.paddingRight = "10px";
    container.style.paddingBottom = "40px";
    container.style.paddingLeft = "14px";

    act(() => {
      result.current.containerRef.current = container;
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["A"]);

    container.style.paddingLeft = "0px";
    container.style.paddingRight = "0px";
    act(() => {
      result.current.recompute();
    });
    expect(result.current.visibleItems).toEqual(["A", "B"]);
  });

  it("treats a measurable container with only padding as having no available space", () => {
    const { result } = renderHook(() =>
      useFitList({
        items: ["A"],
        getItemKey: (item) => item,
        measurementMode: "estimated",
        estimateItemWidth: 10,
        disclosureWidth: 40,
      }),
    );
    const container = createContainer(20);
    render(null, { container: document.body.appendChild(container) });
    container.style.paddingLeft = "10px";
    container.style.paddingRight = "10px";

    act(() => {
      result.current.containerRef.current = container;
      result.current.recompute();
    });

    expect(result.current.visibleItems).toEqual([]);
    expect(result.current.hiddenItems).toEqual(["A"]);
  });

  it("cancels a pending resize frame when unmounted without ResizeObserver", () => {
    const requestFrame = vi.fn(() => 123);
    const cancelFrame = vi.fn();
    vi.stubGlobal("ResizeObserver", undefined);
    vi.stubGlobal("requestAnimationFrame", requestFrame);
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);

    const { unmount } = renderHook(() =>
      useFitList({
        items: ["A", "B"],
        getItemKey: (item) => item,
      }),
    );

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(requestFrame).toHaveBeenCalledTimes(1);

    unmount();
    expect(cancelFrame).toHaveBeenCalledWith(123);

    window.dispatchEvent(new Event("resize"));
    expect(requestFrame).toHaveBeenCalledTimes(1);
  });

  it("cancels a pending resize frame when fitting options change without ResizeObserver", () => {
    const requestFrame = vi.fn(() => 123);
    const cancelFrame = vi.fn();
    vi.stubGlobal("ResizeObserver", undefined);
    vi.stubGlobal("requestAnimationFrame", requestFrame);
    vi.stubGlobal("cancelAnimationFrame", cancelFrame);
    const items = ["A", "B"];
    const getItemKey = (item: string) => item;

    const { rerender } = renderHook(
      ({ spacing }: { spacing: number }) => useFitList({ items, getItemKey, spacing }),
      { initialProps: { spacing: 8 } },
    );

    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(requestFrame).toHaveBeenCalledTimes(1);

    rerender({ spacing: 12 });
    expect(cancelFrame).toHaveBeenCalledWith(123);
  });

  it("keeps resize subscriptions stable and uses the latest fitting options", () => {
    const { observers, getObserver, requestFrame, cancelFrame, flushFrame } = mockResizeObserver();
    const { result, rerender } = renderHook(
      ({ width }: { width: number }) =>
        useFitList({
          items: observedItems,
          getItemKey: getObservedItemKey,
          estimateItemWidth: width,
          disclosureWidth: 40,
        }),
      { initialProps: { width: 80 } },
    );
    const container = createContainer(220);
    act(() => {
      result.current.containerRef.current = container;
    });
    rerender({ width: 80 });
    const observer = getObserver();
    act(() => result.current.recompute());
    expect(result.current.visibleItems).toEqual(["A", "B"]);

    observer.notify(container);
    expect(requestFrame).toHaveBeenCalledTimes(1);
    rerender({ width: 100 });
    expect(cancelFrame).toHaveBeenCalledWith(1);
    expect(observers).toHaveLength(1);
    expect(observer.disconnect).not.toHaveBeenCalled();
    expect(result.current.visibleItems).toEqual(["A"]);

    Object.defineProperty(container, "clientWidth", { configurable: true, value: 270 });
    observer.notify(container);
    flushFrame();
    expect(result.current.visibleItems).toEqual(["A", "B"]);

    Object.defineProperty(container, "clientWidth", { configurable: true, value: 330 });
    act(() => window.dispatchEvent(new Event("resize")));
    expect(requestFrame).toHaveBeenCalledTimes(3);
    flushFrame();
    expect(result.current.visibleItems).toEqual(observedItems);
    expect(observers).toHaveLength(1);
  });

  it("rebinds observation when the committed container changes without new fitting options", () => {
    const { observers, getObserver, flushFrame, requestFrame } = mockResizeObserver();
    const { result, rerender, unmount } = renderHook(() =>
      useFitList({
        items: observedItems,
        getItemKey: getObservedItemKey,
        estimateItemWidth: 80,
        disclosureWidth: 40,
      }),
    );
    const first = createContainer(220);
    const second = createContainer(270);
    const item = createItemNode(80);

    act(() => {
      result.current.containerRef.current = first;
      result.current.registerMeasureItem("A")(item);
    });
    rerender();
    const firstObserver = getObserver();
    expect(firstObserver.targets.has(first)).toBe(true);
    expect(firstObserver.targets.has(item)).toBe(true);

    act(() => {
      result.current.containerRef.current = second;
    });
    rerender();
    const secondObserver = getObserver();
    expect(observers).toHaveLength(2);
    expect(firstObserver.disconnect).toHaveBeenCalledTimes(1);
    expect(secondObserver.targets.has(first)).toBe(false);
    expect(secondObserver.targets.has(second)).toBe(true);
    expect(secondObserver.targets.has(item)).toBe(true);
    firstObserver.notify(first);
    expect(requestFrame).not.toHaveBeenCalled();
    secondObserver.notify(second);
    flushFrame();
    expect(result.current.visibleItems).toEqual(observedItems);

    unmount();
    expect(secondObserver.disconnect).toHaveBeenCalledTimes(1);
  });

  it("cleans up and restores observation during StrictMode effect replay", () => {
    const { observers, getObserver, requestFrame, cancelFrame } = mockResizeObserver();
    const { getByTestId, unmount } = render(
      <StrictMode>
        <ObservedList />
      </StrictMode>,
    );
    const observer = getObserver();
    expect(observer.targets.has(getByTestId("observed-container"))).toBe(true);
    expect(observer.targets.has(getByTestId("measure-A"))).toBe(true);
    for (const previous of observers.slice(0, -1)) {
      expect(previous.disconnect).toHaveBeenCalledTimes(1);
      expect(previous.targets.size).toBe(0);
    }

    act(() => window.dispatchEvent(new Event("resize")));
    expect(requestFrame).toHaveBeenCalledTimes(1);
    unmount();
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(cancelFrame).toHaveBeenCalledWith(1);
    window.dispatchEvent(new Event("resize"));
    expect(requestFrame).toHaveBeenCalledTimes(1);
  });

  it("recalculates when a measurement node changes width without a container resize", () => {
    const { getObserver, flushFrame } = mockResizeObserver();
    const { getByTestId } = render(<ObservedList />);
    const observer = getObserver();
    const container = getByTestId("observed-container");
    const measurementNodes = observedItems.map((item) => getByTestId(`measure-${item}`));
    const measureB = getByTestId("measure-B");

    expect(observer.targets.has(container)).toBe(true);
    for (const node of measurementNodes) {
      expect(observer.targets.get(node)).toEqual({ box: "border-box" });
      Object.defineProperty(node, "offsetWidth", { configurable: true, value: 80 });
    }
    expect(observer.targets.has(getByTestId("live-A"))).toBe(false);

    observer.notify(measureB);
    flushFrame();
    expect(getByTestId("visible-items").textContent).toBe("AB");

    Object.defineProperty(measureB, "offsetWidth", { configurable: true, value: 100 });
    observer.notify(measureB);
    flushFrame();
    expect(getByTestId("visible-items").textContent).toBe("A");

    Object.defineProperty(measureB, "offsetWidth", { configurable: true, value: 80 });
    observer.notify(measureB);
    flushFrame();
    expect(getByTestId("visible-items").textContent).toBe("AB");
    expect(container.clientWidth).toBe(220);
  });

  it("observes late registrations, replacements, and live item fallbacks", () => {
    const { getObserver, flushFrame, requestFrame } = mockResizeObserver();
    const { result, rerender } = renderHook(
      ({ items }: { items: string[] }) =>
        useFitList({
          items,
          getItemKey: getObservedItemKey,
          disclosureWidth: 40,
          estimateItemWidth: 80,
        }),
      { initialProps: { items: observedItems } },
    );
    result.current.containerRef.current = createContainer(220);
    rerender({ items: [...observedItems] });
    const observer = getObserver();
    const live = createItemNode(80);
    const measure = createItemNode(80);
    const replacement = createItemNode(100);

    act(() => {
      result.current.registerItem("B")(live);
      result.current.recompute();
    });
    expect(observer.targets.get(live)).toEqual({ box: "border-box" });
    expect(result.current.visibleItems).toEqual(["A", "B"]);

    act(() => result.current.registerMeasureItem("B")(measure));
    expect(observer.targets.has(live)).toBe(false);
    expect(observer.targets.has(measure)).toBe(true);

    act(() => result.current.registerMeasureItem("B")(replacement));
    expect(observer.targets.has(measure)).toBe(false);
    expect(observer.targets.has(replacement)).toBe(true);
    observer.notify(measure);
    expect(requestFrame).not.toHaveBeenCalled();

    observer.notify(replacement);
    flushFrame();
    expect(result.current.visibleItems).toEqual(["A"]);

    act(() => result.current.registerMeasureItem("B")(null));
    expect(observer.targets.has(replacement)).toBe(false);
    expect(observer.targets.has(live)).toBe(true);
    observer.notify(live);
    flushFrame();
    expect(result.current.visibleItems).toEqual(["A", "B"]);

    act(() => result.current.registerItem("B")(null));
    expect(observer.targets.has(live)).toBe(false);
  });

  it("observes only the container in estimated mode and restores item observation in actual mode", () => {
    const { getObserver } = mockResizeObserver();
    const { result, rerender } = renderHook(
      ({ mode }: { mode: FitListMeasurementMode }) =>
        useFitList({
          items: observedItems,
          getItemKey: getObservedItemKey,
          measurementMode: mode,
          estimateItemWidth: 80,
          disclosureWidth: 40,
        }),
      { initialProps: { mode: "estimated" } },
    );
    const container = createContainer(220);
    const measure = createItemNode(80);
    const live = createItemNode(80);

    act(() => {
      result.current.containerRef.current = container;
      result.current.registerMeasureItem("A")(measure);
    });
    rerender({ mode: "actual" });
    const actualObserver = getObserver();
    expect(actualObserver.targets.has(measure)).toBe(true);

    rerender({ mode: "estimated" });
    const estimatedObserver = getObserver();
    expect(actualObserver.disconnect).toHaveBeenCalledTimes(1);
    expect([...estimatedObserver.targets.keys()]).toEqual([container]);

    act(() => result.current.registerItem("B")(live));
    expect([...estimatedObserver.targets.keys()]).toEqual([container]);

    rerender({ mode: "actual" });
    const nextActualObserver = getObserver();
    expect(estimatedObserver.disconnect).toHaveBeenCalledTimes(1);
    expect(nextActualObserver.targets.has(container)).toBe(true);
    expect(nextActualObserver.targets.has(measure)).toBe(true);
    expect(nextActualObserver.targets.has(live)).toBe(true);
  });

  it("keeps FitList measurement refs attached across fitting and open-state changes", () => {
    const { getObserver, flushFrame } = mockResizeObserver();
    const renderList = (open: boolean) => (
      <FitList
        items={observedItems}
        getItemKey={getObservedItemKey}
        renderItem={(item) => item}
        rootProps={{ id: "fit-root" }}
        itemClassName="live-item"
        sizerClassName="measure-item"
        disclosureWidth={40}
        open={open}
      />
    );
    const { container, rerender, unmount } = render(renderList(false));
    const root = container.querySelector("#fit-root");
    if (!(root instanceof HTMLDivElement)) throw new Error("Expected a list root div");
    const observer = getObserver();
    const measurements = [...container.querySelectorAll(".measure-item")];
    expect(measurements).toHaveLength(3);
    for (const node of measurements) {
      Object.defineProperty(node, "offsetWidth", { configurable: true, value: 80 });
    }
    observer.observe.mockClear();
    observer.unobserve.mockClear();

    observer.notify(root);
    flushFrame();
    expect(root.textContent).toBe("AB+1");
    expect(container.querySelectorAll(".live-item")).toHaveLength(2);
    rerender(renderList(true));
    expect(container.querySelectorAll(".live-item")).toHaveLength(3);
    rerender(renderList(false));
    expect(container.querySelectorAll(".live-item")).toHaveLength(2);
    expect([...container.querySelectorAll(".measure-item")]).toEqual(measurements);
    expect(observer.observe).not.toHaveBeenCalled();
    expect(observer.unobserve).not.toHaveBeenCalled();
    expect([...observer.targets.keys()]).toEqual([root, ...measurements]);

    unmount();
    expect(observer.targets.size).toBe(0);
  });

  it("preserves keyed measurement nodes on reorder and releases removed items", () => {
    const { getObserver } = mockResizeObserver();
    const renderList = (items: string[], measurementMode: FitListMeasurementMode = "actual") => (
      <StrictMode>
        <FitList
          items={items}
          getItemKey={getObservedItemKey}
          renderItem={(item) => item}
          sizerClassName="measure-item"
          disclosureWidth={40}
          measurementMode={measurementMode}
          estimateItemWidth={20}
        />
      </StrictMode>
    );
    const { container, rerender, unmount } = render(renderList(observedItems));
    const observer = getObserver();
    const [a, b, c] = [...container.querySelectorAll(".measure-item")];
    if (!a || !b || !c) throw new Error("Expected three measurement nodes");
    observer.observe.mockClear();
    observer.unobserve.mockClear();

    rerender(renderList(["C", "A", "B"]));
    expect([...container.querySelectorAll(".measure-item")]).toEqual([c, a, b]);
    expect(observer.observe).not.toHaveBeenCalled();
    expect(observer.unobserve).not.toHaveBeenCalled();

    rerender(renderList(["C", "A"]));
    expect(observer.targets.has(b)).toBe(false);
    expect(observer.targets.has(a)).toBe(true);
    expect(observer.targets.has(c)).toBe(true);
    expect(observer.unobserve).not.toHaveBeenCalledWith(a);
    expect(observer.unobserve).not.toHaveBeenCalledWith(c);

    rerender(renderList(["B", "C", "A"]));
    const replacement = container.querySelector(".measure-item");
    if (!replacement) throw new Error("Expected a replacement measurement node");
    expect(replacement).not.toBe(b);
    expect(observer.targets.has(replacement)).toBe(true);
    expect(observer.targets.has(b)).toBe(false);

    rerender(renderList(["B", "C", "A"], "estimated"));
    expect(observer.targets.size).toBe(0);
    expect(container.querySelectorAll(".measure-item")).toHaveLength(0);
    const estimatedObserver = getObserver();
    expect(estimatedObserver.targets.size).toBe(1);

    rerender(renderList(["B", "C", "A"]));
    const actualObserver = getObserver();
    expect(actualObserver.targets.size).toBe(4);
    expect(actualObserver.targets.has(replacement)).toBe(false);
    unmount();
    expect(actualObserver.targets.size).toBe(0);
  });

  it("coalesces resize notifications and cancels pending item recomputes on unmount", () => {
    const { getObserver, requestFrame, cancelFrame } = mockResizeObserver();
    const { getByTestId, unmount } = render(<ObservedList />);
    const observer = getObserver();

    observer.notify(getByTestId("measure-A"));
    observer.notify(getByTestId("measure-B"));
    expect(requestFrame).toHaveBeenCalledTimes(2);
    expect(cancelFrame).toHaveBeenCalledWith(1);

    unmount();
    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(observer.targets.size).toBe(0);
    expect(cancelFrame).toHaveBeenCalledWith(2);
  });
});

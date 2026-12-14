import { act, render, renderHook } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { useFitList } from "../hooks/useFitList";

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
});

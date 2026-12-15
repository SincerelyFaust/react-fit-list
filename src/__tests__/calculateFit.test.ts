// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

import { calculateFit } from "../utils/calculateFit";

function fit(overrides: Partial<Parameters<typeof calculateFit>[0]> = {}) {
  return calculateFit({
    containerWidth: 220,
    itemWidths: [80, 80, 80],
    largestAllowedCount: 3,
    spacing: 8,
    trimFrom: "end",
    reserveDisclosureSpace: false,
    getDisclosureWidth: () => 40,
    ...overrides,
  });
}

describe("calculateFit", () => {
  it("fits all items at the exact boundary without measuring a disclosure", () => {
    const getDisclosureWidth = vi.fn((_hiddenCount: number) => 40);

    expect(fit({ containerWidth: 256, getDisclosureWidth })).toEqual({ visibleCount: 3 });
    expect(getDisclosureWidth).not.toHaveBeenCalled();
  });

  it("accounts for both item and disclosure gaps", () => {
    expect(fit({ containerWidth: 216 })).toEqual({ visibleCount: 2 });
    expect(fit({ containerWidth: 215 })).toEqual({ visibleCount: 1 });
  });

  it("respects the trimming direction for unequal item widths", () => {
    const options = { itemWidths: [50, 50, 100], containerWidth: 160 };

    expect(fit(options)).toEqual({ visibleCount: 2 });
    expect(fit({ ...options, trimFrom: "start" })).toEqual({ visibleCount: 1 });
  });

  it("respects the maximum allowed visible count", () => {
    expect(fit({ containerWidth: 1000, largestAllowedCount: 1 })).toEqual({
      visibleCount: 1,
    });
    expect(fit({ containerWidth: 1000, largestAllowedCount: 0 })).toEqual({
      visibleCount: 0,
    });
  });

  it("returns zero visible items when even the disclosure does not fit", () => {
    const getDisclosureWidth = vi.fn((_hiddenCount: number) => 40);

    expect(fit({ containerWidth: 30, getDisclosureWidth })).toEqual({ visibleCount: 0 });
    expect(getDisclosureWidth.mock.calls).toEqual([[1], [2], [3]]);
  });

  it("returns the selected reservation width when all items fit", () => {
    const getDisclosureWidth = vi.fn((_hiddenCount: number) => 20);

    expect(fit({ containerWidth: 284, reserveDisclosureSpace: true, getDisclosureWidth })).toEqual({
      visibleCount: 3,
      reservedDisclosureWidth: 20,
    });
    expect(getDisclosureWidth.mock.calls).toEqual([[0]]);
  });

  it("does not return a reservation width when items overflow", () => {
    expect(fit({ containerWidth: 256, reserveDisclosureSpace: true })).toEqual({
      visibleCount: 2,
    });
  });

  it("checks count-dependent disclosure widths in descending visible-count order", () => {
    const getDisclosureWidth = vi.fn((hiddenCount: number) => (hiddenCount === 2 ? 80 : 5));

    expect(
      fit({
        itemWidths: [30, 30, 30, 30],
        largestAllowedCount: 4,
        containerWidth: 70,
        spacing: 0,
        getDisclosureWidth,
      }),
    ).toEqual({ visibleCount: 1 });
    expect(getDisclosureWidth.mock.calls).toEqual([[1], [2], [3]]);
  });

  it("skips impossible internal disclosure measurements but preserves candidate order", () => {
    const getDisclosureWidth = vi.fn((hiddenCount: number) => (hiddenCount === 8 ? 50 : 20));

    expect(
      fit({
        itemWidths: Array.from({ length: 10 }, () => 80),
        largestAllowedCount: 10,
        getDisclosureWidth,
        skipImpossibleDisclosureMeasurements: true,
      }),
    ).toEqual({ visibleCount: 1 });
    expect(getDisclosureWidth.mock.calls).toEqual([[8], [9]]);
  });

  it("measures exact lower-bound candidates, including reserved space", () => {
    const getDisclosureWidth = vi.fn((_hiddenCount: number) => 0);
    expect(
      fit({
        containerWidth: 264,
        reserveDisclosureSpace: true,
        getDisclosureWidth,
        skipImpossibleDisclosureMeasurements: true,
      }),
    ).toEqual({ visibleCount: 3, reservedDisclosureWidth: 0 });
    expect(getDisclosureWidth.mock.calls).toEqual([[0]]);
  });

  it("preserves nonmonotonic disclosure widths and fractional start trimming", () => {
    const getDisclosureWidth = vi.fn((hiddenCount: number) => (hiddenCount === 2 ? 80 : 5));
    expect(
      fit({
        itemWidths: [100, 30.5, 30.5, 30.5, 30.5],
        largestAllowedCount: 5,
        containerWidth: 97,
        spacing: 0,
        trimFrom: "start",
        getDisclosureWidth,
        skipImpossibleDisclosureMeasurements: true,
      }),
    ).toEqual({ visibleCount: 2 });
    expect(getDisclosureWidth.mock.calls).toEqual([[2], [3]]);
  });

  it("preserves fractional width boundaries", () => {
    const options = { itemWidths: [49.5, 49.5], largestAllowedCount: 2, spacing: 0 };

    expect(fit({ ...options, containerWidth: 99 })).toEqual({ visibleCount: 2 });
    expect(fit({ ...options, containerWidth: 98.9 })).toEqual({ visibleCount: 1 });
  });

  it("handles an empty list with and without reserved space", () => {
    const options = { itemWidths: [], largestAllowedCount: 0, containerWidth: 40 };

    expect(fit(options)).toEqual({ visibleCount: 0 });
    expect(fit({ ...options, reserveDisclosureSpace: true })).toEqual({
      visibleCount: 0,
      reservedDisclosureWidth: 40,
    });
  });
});

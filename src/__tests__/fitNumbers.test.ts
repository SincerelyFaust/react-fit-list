// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  DEFAULT_SPACING,
  FALLBACK_DISCLOSURE_WIDTH,
  toNonNegativeNumber,
} from "../utils/fitNumbers";

describe("toNonNegativeNumber", () => {
  it("preserves finite non-negative and fractional values", () => {
    expect(toNonNegativeNumber(0, DEFAULT_SPACING)).toBe(0);
    expect(toNonNegativeNumber(12.5)).toBe(12.5);
  });

  it("clamps negative finite values instead of using the fallback", () => {
    expect(toNonNegativeNumber(-8, DEFAULT_SPACING)).toBe(0);
  });

  it("uses the fallback for invalid or non-finite values", () => {
    for (const value of [undefined, null, "8", Number.NaN, Infinity, -Infinity]) {
      expect(toNonNegativeNumber(value)).toBe(0);
      expect(toNonNegativeNumber(value, DEFAULT_SPACING)).toBe(8);
      expect(toNonNegativeNumber(value, FALLBACK_DISCLOSURE_WIDTH)).toBe(44);
    }
  });
});

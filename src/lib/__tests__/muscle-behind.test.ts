import { describe, expect, it } from "@jest/globals";
import { elapsedRatio, isBehind } from "../muscle-behind";

describe("muscolo indietro", () => {
  const from = new Date("2026-12-07T00:00:00Z");
  const to = new Date("2026-12-14T00:00:00Z");

  it("calcola la quota del periodo trascorsa", () => {
    expect(elapsedRatio(from, to, new Date("2026-12-07T12:00:00Z"))).toBeCloseTo(1 / 14);
    expect(elapsedRatio(from, to, new Date("2026-12-20T00:00:00Z"))).toBe(1);
    expect(elapsedRatio(null, null)).toBe(1);
  });

  it("non segnala nulla a inizio periodo", () => {
    expect(isBehind({ value: 0, max: 10, elapsed: 0.1 })).toBe(false);
  });

  it("segnala sotto il 35% del massimo a periodo avanzato", () => {
    expect(isBehind({ value: 3, max: 10, elapsed: 0.6 })).toBe(true);
    expect(isBehind({ value: 4, max: 10, elapsed: 0.6 })).toBe(false);
    expect(isBehind({ value: 0, max: 0, elapsed: 1 })).toBe(false);
  });
});

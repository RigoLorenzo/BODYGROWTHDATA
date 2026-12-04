import { describe, expect, it } from "@jest/globals";
import { formatLoggedSets, loadIncrement, nextLoad } from "../progression";

describe("formatLoggedSets", () => {
  it("usa la virgola decimale e salta le serie vuote", () => {
    expect(
      formatLoggedSets([
        { weight: 82.5, reps: 5 },
        { weight: null, reps: 8 },
        { weight: 80, reps: 6 },
      ])
    ).toBe("82,5×5 · 80×6");
  });
});

describe("nextLoad", () => {
  it("salti di carico proporzionati al peso", () => {
    expect(loadIncrement(8)).toBe(1);
    expect(loadIncrement(22)).toBe(2);
    expect(loadIncrement(80)).toBe(2.5);
    expect(nextLoad([{ weight: 12, reps: 12 }, { weight: 12, reps: 12 }], { repsMin: 10, repsMax: 12 })).toMatchObject({ kind: "up", weight: 14, reps: 10 });
  });

  it("ignora le serie vuote e richiede l'obiettivo massimo", () => {
    expect(nextLoad([{ weight: null, reps: 10 }], { repsMax: 10 })).toBeNull();
    expect(nextLoad([{ weight: 50, reps: 10 }], {})).toBeNull();
  });
});

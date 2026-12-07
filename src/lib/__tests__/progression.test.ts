import { describe, expect, it } from "@jest/globals";
import { formatLoggedSets, loadIncrement, nextLoad, nextTimePlan, recordExerciseCount, sessionVerdict } from "../progression";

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

describe("nextTimePlan e sessionVerdict", () => {
  const ex = (name: string, reps: number[], repsMax?: number) => ({
    name,
    repsMin: 6,
    repsMax,
    sets: [{ weight: 60, reps: 5, type: "WARMUP" }, ...reps.map((r) => ({ weight: 80, reps: r, type: "WORKING" }))],
  });

  it("propone il peso successivo solo dove hai chiuso tutto, ignorando il riscaldamento", () => {
    const next = nextTimePlan([ex("Panca", [8, 8, 8], 8), ex("Rematore", [7, 6], 8), ex("Curl", [12])]);
    expect(next).toEqual([
      { exercise: "Panca", kind: "up", target: "82,5 kg × 6" },
      { exercise: "Rematore", kind: "reps", target: "80 kg × 7" },
    ]);
    expect(sessionVerdict(0, next)).toBe("Hai chiuso tutte le serie su un esercizio: la prossima volta si sale.");
    expect(sessionVerdict(2, next)).toBe("2 record e un esercizio pronto a salire: ottima seduta.");
    expect(sessionVerdict(0, [])).toContain("Seduta registrata");
  });
});

describe("record della seduta", () => {
  it("si contano per esercizio, come nel riepilogo, non per tipo di record", () => {
    const rows = ["WEIGHT", "ONE_RM", "REPS", "VOLUME"].map(() => ({ exerciseId: "panca" }));
    expect(recordExerciseCount([...rows, { exerciseId: "squat" }])).toBe(2);
    expect(recordExerciseCount([])).toBe(0);
  });
});

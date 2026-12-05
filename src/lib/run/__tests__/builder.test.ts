import { describe, expect, it } from "@jest/globals";
import { runWorkoutSchema } from "@/lib/run-workout";
import { BUILDER_KINDS, buildWorkout, defaultState, easyPaceFrom, estimateWorkout } from "../builder";

describe("buildWorkout", () => {
  it("ogni tipo con i valori di partenza è un allenamento valido", () => {
    for (const kind of BUILDER_KINDS) {
      expect(runWorkoutSchema.safeParse(buildWorkout(defaultState(kind, 330))).success).toBe(true);
    }
  });

  it("ripetute: riscaldamento, frazioni, recuperi, defaticamento", () => {
    const w = buildWorkout({ ...defaultState("INTERVALS", 330), reps: 5, repDistanceM: 1000, recoveryS: 90 });
    expect(w.segments.map((s) => [s.type, s.repeat])).toEqual([
      ["WARMUP", 1],
      ["WORK", 5],
      ["RECOVERY", 5],
      ["COOLDOWN", 1],
    ]);
    expect(w.segments[1]).toMatchObject({ distanceM: 1000, pace: { min: 250, max: 260 } });
  });

  it("corsa facile a tempo senza passo", () => {
    expect(buildWorkout({ ...defaultState("EASY"), by: "time", durationMin: 40, pace: null })).toEqual({
      kind: "EASY",
      durationMin: 40,
      pace: null,
      segments: [],
    });
  });
});

describe("stime", () => {
  it("distanza e tempo totali", () => {
    const est = estimateWorkout({ kind: "EASY", distanceKm: 10, pace: { min: 295, max: 305 }, segments: [] });
    expect(est).toEqual({ meters: 10_000, seconds: 3000 });
  });

  it("passo facile dalle corse recenti", () => {
    expect(easyPaceFrom([])).toBe(360);
    expect(easyPaceFrom([{ distance: 10_000, movingTime: 3300 }, { distance: 5000, movingTime: 1500 }])).toBe(330);
  });
});

import { describe, expect, it } from "@jest/globals";
import { setDelta } from "../set-delta";

describe("setDelta: peso × ripetizioni", () => {
  it("confronta il volume", () => {
    // 15 kg × 10 = 150; 6,25 kg × 12 = 75
    expect(setDelta({ weight: 15, reps: 10 }, { weight: 6.25, reps: 12 })).toEqual({ kind: "volume", diff: -75, better: false });
    // meno peso ma più ripetizioni: volume in crescita
    expect(setDelta({ weight: 80, reps: 8 }, { weight: 75, reps: 10 })).toEqual({ kind: "volume", diff: 110, better: true });
    expect(setDelta({ weight: 80, reps: 8 }, { weight: 80, reps: 8 })).toEqual({ kind: "volume", diff: 0, better: null });
  });

  it("a corpo libero le ripetizioni, senza ripetizioni il peso", () => {
    expect(setDelta({ weight: null, reps: 10 }, { reps: 12 })).toMatchObject({ kind: "reps", diff: 2 });
    expect(setDelta({ weight: 80, reps: null }, { weight: 82.5 })).toMatchObject({ kind: "weight", diff: 2.5 });
  });

  it("senza dati confrontabili niente confronto", () => {
    expect(setDelta({ weight: 80, reps: 8 }, {})).toBeNull();
    expect(setDelta({ weight: null, reps: null }, { weight: 80, reps: 8 })).toBeNull();
  });
});

describe("setDelta: metri + tempo", () => {
  it("stessi metri: il tempo, meno è meglio", () => {
    expect(setDelta({ distance: 500, duration: 109 }, { distance: 500, duration: 105 }, "DISTANCE_TIME")).toEqual({
      kind: "time",
      diff: -4,
      better: true,
    });
  });

  it("stesso tempo: i metri", () => {
    expect(setDelta({ distance: 240, duration: 60 }, { distance: 250, duration: 60 }, "DISTANCE_TIME")).toEqual({
      kind: "distance",
      diff: 10,
      better: true,
    });
  });

  it("metri e tempo diversi: il passo ogni 500 m", () => {
    // 1:50/500 m contro 1:45/500 m
    expect(setDelta({ distance: 1000, duration: 220 }, { distance: 500, duration: 105 }, "DISTANCE_TIME")).toEqual({
      kind: "pace",
      diff: -5,
      better: true,
    });
  });

  it("solo i metri", () => {
    expect(setDelta({ distance: 500 }, { distance: 400 }, "DISTANCE_TIME")).toMatchObject({ kind: "distance", better: false });
  });
});

describe("setDelta: altri tipi", () => {
  it("kg + metri: a parità di metri il peso", () => {
    expect(setDelta({ weight: 100, distance: 50 }, { weight: 110, distance: 50 }, "WEIGHT_DISTANCE")).toMatchObject({
      kind: "weight",
      diff: 10,
      better: true,
    });
  });

  it("calorie + tempo: stesso tempo, più calorie", () => {
    expect(setDelta({ calories: 18, duration: 60 }, { calories: 20, duration: 60 }, "CALORIES_TIME")).toMatchObject({
      kind: "calories",
      diff: 2,
      better: true,
    });
  });

  it("calorie e tempo diversi: calorie al minuto, più è meglio", () => {
    // 20 cal in 1:00 = 20 cal/min; 30 cal in 2:00 = 15 cal/min
    expect(setDelta({ calories: 20, duration: 60 }, { calories: 30, duration: 120 }, "CALORIES_TIME")).toEqual({
      kind: "calorieRate",
      diff: -5,
      better: false,
    });
  });

  it("solo tempo: più a lungo è meglio", () => {
    expect(setDelta({ duration: 60 }, { duration: 75 }, "TIME")).toEqual({ kind: "time", diff: 15, better: true });
  });
});

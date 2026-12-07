import { describe, expect, it } from "@jest/globals";
import {
  formatDistance,
  formatDuration,
  formatPace,
  formatPlanTarget,
  formatSet,
  isSetLogged,
  missingRequired,
  pace,
  paceBase,
  parseDuration,
  trackingOf,
} from "../tracking";

describe("tempo", () => {
  it("si scrive in fretta", () => {
    expect(parseDuration("145")).toBe(105);
    expect(parseDuration("1:45")).toBe(105);
    expect(parseDuration("1.45")).toBe(105);
    expect(parseDuration("45")).toBe(45);
    expect(parseDuration("1230")).toBe(750);
    expect(parseDuration("10203")).toBe(3723);
    expect(parseDuration("1:02:03")).toBe(3723);
    expect(parseDuration("")).toBeNull();
    expect(parseDuration("abc")).toBeNull();
    expect(parseDuration("0")).toBeNull();
  });

  it("si legge come un cronometro", () => {
    expect(formatDuration(45)).toBe("0:45");
    expect(formatDuration(105)).toBe("1:45");
    expect(formatDuration(3723)).toBe("1:02:03");
  });
});

describe("distanza e passo", () => {
  it("metri all'italiana", () => {
    expect(formatDistance(500)).toBe("500 m");
    expect(formatDistance(2000)).toBe("2.000 m");
    expect(formatDistance(12.5)).toBe("12,5 m");
  });

  it("passo ogni 500 m per i remoergometri, ogni km per il resto", () => {
    expect(paceBase("SkiErg")).toBe(500);
    expect(paceBase("Rowing Machine")).toBe(500);
    expect(paceBase("Treadmill Run")).toBe(1000);
    expect(pace(1000, 210)).toBe(105);
    expect(formatPace(105)).toBe("1:45/500 m");
    expect(formatPace(300, 1000)).toBe("5:00/km");
  });
});

describe("serie e obiettivi", () => {
  it("una serie in breve secondo il tipo", () => {
    expect(formatSet("WEIGHT_REPS", { weight: 82.5, reps: 8 })).toBe("82,5 kg × 8");
    expect(formatSet("DISTANCE_TIME", { distance: 500, duration: 105 })).toBe("500 m · 1:45");
    expect(formatSet("WEIGHT_DISTANCE", { weight: 100, distance: 50 })).toBe("100 kg · 50 m");
    expect(formatSet("CALORIES_TIME", { calories: 20, duration: 60 })).toBe("20 kcal · 1:00");
    expect(formatSet("TIME", { duration: 90 })).toBe("1:30");
  });

  it("quando una serie conta", () => {
    expect(isSetLogged("DISTANCE_TIME", { distance: 500 })).toBe(true);
    expect(isSetLogged("DISTANCE_TIME", { duration: 105 })).toBe(false);
    expect(isSetLogged("WEIGHT_REPS", { weight: 80 })).toBe(false);
    expect(isSetLogged("WEIGHT_DISTANCE", { distance: 50 })).toBe(true);
  });

  it("obiettivo del piano", () => {
    expect(formatPlanTarget("WEIGHT_REPS", { sets: 3, repsMin: 8, repsMax: 12 })).toBe("3×8-12");
    expect(formatPlanTarget("DISTANCE_TIME", { sets: 4, targetDistance: 500 })).toBe("4 × 500 m");
    expect(formatPlanTarget("TIME", { sets: 3, targetDuration: 60 })).toBe("3 × 1:00");
    expect(formatPlanTarget("DISTANCE_TIME", { sets: 4, repsMin: 8, repsMax: 12 })).toBe("4 serie");
  });

  it("tipo sconosciuto: peso × ripetizioni", () => {
    expect(trackingOf("BOH")).toBe("WEIGHT_REPS");
    expect(trackingOf("TIME")).toBe("TIME");
  });
});

describe("campo obbligatorio mancante", () => {
  it("indica il primo campo da compilare", () => {
    expect(missingRequired("WEIGHT_REPS", {})).toBe("reps");
    expect(missingRequired("WEIGHT_REPS", { weight: 80, reps: 0 })).toBe("reps");
    expect(missingRequired("WEIGHT_REPS", { reps: 8 })).toBeNull();
    expect(missingRequired("DISTANCE_TIME", { duration: 100 })).toBe("distance");
    expect(missingRequired("TIME", { duration: 60 })).toBeNull();
  });
});

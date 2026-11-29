import { describe, expect, it } from "@jest/globals";
import { formatTrackedRecord, recordKey, trackedRecordChecks } from "../tracked-records";

describe("trackedRecordChecks", () => {
  it("SkiErg: miglior tempo sulle distanze fisse e distanza più lunga", () => {
    const checks = trackedRecordChecks("DISTANCE_TIME", [
      { distance: 500, duration: 110 },
      { distance: 500, duration: 105 },
      { distance: 1000, duration: 225 },
      { distance: 750, duration: 170 }, // distanza non standard: solo per la distanza max
    ]);
    expect(checks).toEqual([
      { recordType: "SPEED", value: 4.7619, distance: 500, duration: 105 },
      { recordType: "SPEED", value: 4.4444, distance: 1000, duration: 225 },
      { recordType: "DISTANCE", value: 1000, distance: 1000, duration: 225 },
    ]);
  });

  it("slitta: il peso più alto con la sua distanza", () => {
    expect(trackedRecordChecks("WEIGHT_DISTANCE", [{ weight: 100, distance: 50 }, { weight: 120, distance: 25 }])).toEqual([
      { recordType: "WEIGHT", value: 120, weight: 120, distance: 25 },
    ]);
  });

  it("plank e Assault Bike", () => {
    expect(trackedRecordChecks("TIME", [{ duration: 60 }, { duration: 95 }])).toEqual([
      { recordType: "ENDURANCE", value: 95, duration: 95 },
    ]);
    expect(trackedRecordChecks("CALORIES_TIME", [{ calories: 18, duration: 60 }, { calories: 22, duration: 60 }])).toEqual([
      { recordType: "CALORIES", value: 22, duration: 60 },
    ]);
  });

  it("peso × ripetizioni: niente (ci pensa il calcolo dei massimali)", () => {
    expect(trackedRecordChecks("WEIGHT_REPS", [{ weight: 100, reps: 5 }])).toEqual([]);
  });
});

describe("etichette dei record", () => {
  it("si leggono come sul display della macchina", () => {
    expect(formatTrackedRecord({ recordType: "SPEED", value: 4.7619, distance: 500, duration: 105 })).toEqual({
      label: "Miglior tempo 500 m",
      value: "1:45",
    });
    expect(formatTrackedRecord({ recordType: "DISTANCE", value: 2000 })).toEqual({ label: "Distanza max", value: "2.000 m" });
    expect(formatTrackedRecord({ recordType: "ENDURANCE", value: 95 })).toEqual({ label: "Tempo max", value: "1:35" });
  });

  it("il miglior tempo si confronta solo sulla stessa distanza", () => {
    expect(recordKey({ recordType: "SPEED", distance: 500 })).toBe("SPEED-500");
    expect(recordKey({ recordType: "WEIGHT" })).toBe("WEIGHT");
  });
});

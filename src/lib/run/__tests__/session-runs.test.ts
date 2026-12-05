import { describe, expect, it } from "@jest/globals";
import { runningSportOf, sessionRunTotals } from "../session-runs";

describe("sessionRunTotals", () => {
  it("somma le serie di corsa con metri e tempo", () => {
    const totals = sessionRunTotals([
      { name: "Running (Outdoor)", sets: [{ distance: 1000, duration: 270 }, { distance: 1000, duration: 280 }] },
      { name: "SkiErg", sets: [{ distance: 1000, duration: 240 }] },
      { name: "Barbell Squat", sets: [{ distance: null, duration: null }] },
    ]);
    expect(totals).toEqual({ distance: 2000, movingTime: 550, sportType: "Run" });
  });

  it("ignora serie senza tempo e sedute senza corsa", () => {
    expect(sessionRunTotals([{ name: "Treadmill Run", sets: [{ distance: 3000, duration: null }] }])).toBeNull();
    expect(sessionRunTotals([{ name: "Rowing Machine", sets: [{ distance: 2000, duration: 480 }] }])).toBeNull();
  });

  it("tapis roulant da solo resta tapis roulant", () => {
    expect(sessionRunTotals([{ name: "Treadmill Run", sets: [{ distance: 5000, duration: 1500 }] }])?.sportType).toBe("TreadmillRun");
    expect(runningSportOf("Walking")).toBeNull();
  });
});

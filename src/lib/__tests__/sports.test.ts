import { describe, expect, it } from "@jest/globals";
import { isHyroxProgram, sportFromType, sportOf, sportTotals, suggestedSports, visibleSports, type SportItem } from "../sports";

const item = (sport: SportItem["sport"], extra: Partial<SportItem> = {}): SportItem => ({
  sport,
  duration: 1800,
  volume: 0,
  sets: 0,
  distance: 0,
  ...extra,
});

describe("sportOf", () => {
  it("riconosce corsa, Hyrox, palestra e attività dell'orologio", () => {
    expect(sportOf({ kind: "run" })).toBe("run");
    expect(sportOf({ kind: "gym", hyrox: true })).toBe("hyrox");
    expect(sportOf({ kind: "gym" })).toBe("gym");
    expect(sportOf({ kind: "cardio", sportType: "Ride" })).toBe("ride");
    expect(sportOf({ kind: "cardio", sportType: "VirtualRide" })).toBe("ride");
    expect(sportOf({ kind: "cardio", sportType: "Swim" })).toBe("swim");
    expect(sportOf({ kind: "cardio", sportType: "Hike" })).toBe("walk");
    expect(sportOf({ kind: "cardio", sportType: "Yoga" })).toBe("other");
  });

  it("un allenamento di forza importato è palestra", () => {
    expect(sportFromType("Strength")).toBe("gym");
    expect(sportFromType("WeightTraining")).toBe("gym");
  });
});

describe("isHyroxProgram", () => {
  it("dal nome o dalle etichette", () => {
    expect(isHyroxProgram({ name: "Preparazione Hyrox — 12 settimane" })).toBe(true);
    expect(isHyroxProgram({ name: "Gara", tags: ["HYROX"] })).toBe(true);
    expect(isHyroxProgram({ name: "Push Pull Legs" })).toBe(false);
  });
});

describe("sportTotals", () => {
  it("per Hyrox conta i km corsi dentro le sedute e le stazioni", () => {
    const t = sportTotals([
      item("hyrox", { runDistance: 5010, stationDistance: 1000 }),
      item("hyrox", { runDistance: 2000, stationDistance: 500 }),
    ]);
    expect(t).toMatchObject({ sessions: 2, distance: 7010, stationDistance: 1500, longest: 5010 });
  });

  it("per gli altri sport conta la distanza dell'attività", () => {
    expect(sportTotals([item("ride", { distance: 40_000 }), item("ride", { distance: 25_000 })])).toMatchObject({
      distance: 65_000,
      longest: 40_000,
    });
  });
});

describe("visibleSports", () => {
  it("quelli scelti, in ordine fisso, ignorando valori sconosciuti", () => {
    expect(visibleSports(["ride", "gym", "boh"], [])).toEqual(["gym", "ride"]);
  });

  it("senza scelta, quelli registrati dal più frequente", () => {
    expect(visibleSports([], [item("run"), item("hyrox"), item("run"), item("gym")])).toEqual(["run", "gym", "hyrox"]);
  });
});

describe("suggestedSports", () => {
  it("propone gli sport dallo stile", () => {
    expect(suggestedSports("RUNNING")).toEqual(["run"]);
    expect(suggestedSports("HYBRID")).toEqual(["gym", "run"]);
    expect(suggestedSports(null)).toEqual([]);
  });
});

import { describe, expect, it } from "@jest/globals";
import { parseRace, raceLine, racePlan, taperWeeks } from "../race";

const half = { name: "Mezza di Milano", date: "2027-03-14", distanceKm: 21.1 };

describe("gara", () => {
  it("accetta solo gare complete e valide", () => {
    expect(parseRace(half)).toEqual(half);
    expect(parseRace({ ...half, date: "14/03/2027" })).toBeNull();
    expect(parseRace(null)).toBeNull();
  });

  it("scarico più lungo per le distanze lunghe", () => {
    expect([taperWeeks(10), taperWeeks(21.1), taperWeeks(42.2)]).toEqual([1, 2, 3]);
  });

  it("fasi in base alle settimane mancanti", () => {
    expect(racePlan(half, "2026-11-01").phase).toBe("base");
    expect(racePlan(half, "2027-01-10").phase).toBe("build");
    expect(racePlan(half, "2027-02-14").phase).toBe("peak");
    expect(racePlan(half, "2027-03-01").phase).toBe("taper");
    expect(racePlan(half, "2027-03-10").phase).toBe("race_week");
    expect(racePlan(half, "2027-03-20").phase).toBe("past");
  });

  it("riga per il contesto del Coach", () => {
    expect(raceLine(half, "2027-01-10")).toBe("Mezza di Milano (21,1 km) il 2027-03-14: tra 9 settimane, fase costruzione.");
  });
});

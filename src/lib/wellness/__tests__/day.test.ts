import { describe, expect, it } from "@jest/globals";
import type { SleepJson, WellnessDayJson } from "../types";
import { asOf, daysEnding, readinessOn, upTo, usualResting, usualValue } from "../day";

const NOW = new Date(2026, 11, 16, 12);

const dayRow = (date: string, restingHr: number): WellnessDayJson => ({
  date,
  steps: 8000,
  distance: null,
  activeCalories: null,
  restingHr,
  avgHr: null,
  minHr: null,
  maxHr: null,
  spo2Avg: null,
  spo2Min: null,
  stressAvg: null,
  stressMax: null,
});

const night = (date: string, asleep: number): SleepJson => ({
  id: date,
  date,
  startAt: `${date}T00:00:00.000Z`,
  endAt: `${date}T08:00:00.000Z`,
  duration: 480,
  asleep,
  deep: null,
  light: null,
  rem: null,
  awake: null,
  score: asleep > 400 ? 90 : 40,
  isNap: false,
  avgHr: null,
  minHr: null,
  maxHr: null,
  respRate: null,
  awakeCount: null,
  stages: null,
});

// Novembre e dicembre: FC a riposo 52, il 10 dicembre 60 (giornata storta), poi di nuovo 52
const dates = daysEnding("2026-12-16", 45);
const days = dates.map((d) => dayRow(d, d === "2026-12-10" ? 60 : 52));
const sleeps = dates.map((d) => night(d, d === "2026-12-10" ? 300 : 460));

describe("benessere di un giorno", () => {
  it("giorni che finiscono con la data, compresa", () => {
    expect(daysEnding("2026-03-02", 3)).toEqual(["2026-02-28", "2026-03-01", "2026-03-02"]);
  });

  it("un giorno passato vede solo i dati fino a quel giorno", () => {
    expect(upTo(days, "2026-12-10").at(-1)?.date).toBe("2026-12-10");
    expect(asOf("2026-12-16", NOW)).toBe(NOW);
    expect(asOf("2026-12-10", NOW).getDate()).toBe(10);
  });

  it("la prontezza di un giorno passato usa la sua notte e la sua FC", () => {
    const bad = readinessOn(sleeps, days, [], "2026-12-10", NOW);
    const good = readinessOn(sleeps, days, [], "2026-12-16", NOW);
    expect(bad!.factors.find((f) => f.key === "sleep")!.score).toBe(40);
    expect(bad!.factors.find((f) => f.key === "heart")!.detail).toBe("60 bpm");
    expect(good!.score).toBeGreaterThan(bad!.score);
  });

  it("il solito: FC mediana e media dei 30 giorni prima", () => {
    expect(usualResting(days, "2026-12-16")).toBe(52);
    const steps = new Map(days.map((d) => [d.date, d.steps]));
    expect(usualValue("2026-12-16", (d) => steps.get(d) ?? null)).toBe(8000);
    // Pochi giorni con dati: niente "solito"
    expect(usualValue("2026-11-03", (d) => steps.get(d) ?? null)).toBeNull();
  });
});

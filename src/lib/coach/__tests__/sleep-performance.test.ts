import { describe, expect, it } from "@jest/globals";
import { analyzeSleepPerformance, formatMinutes, median, pearson, type Night } from "../data/sleep-performance";
import type { SessionData } from "../data/training-query";

/** Seduta in palestra alle 18 italiane (17 UTC) con una serie di lavoro */
const gym = (id: string, day: string, weight: number, rpe = 8): SessionData => ({
  id,
  startedAt: new Date(`${day}T17:00:00Z`),
  kind: "gym",
  duration: 3600,
  run: null,
  distance: 0,
  exercises: [
    {
      exerciseId: "squat",
      name: "Squat",
      primaryMuscle: "quadriceps",
      muscleGroups: [],
      muscleContributions: null,
      sets: [
        { type: "WARMUP", weight: 40, reps: 10, rpe: null, distance: null, duration: null, calories: null },
        { type: "NORMAL", weight, reps: 5, rpe, distance: null, duration: null, calories: null },
      ],
    },
  ],
});

const run = (id: string, day: string, secPerKm: number): SessionData => ({
  id,
  startedAt: new Date(`${day}T07:00:00Z`),
  kind: "run",
  duration: secPerKm * 10,
  run: { distance: 10_000, movingTime: secPerKm * 10 },
  distance: 0,
  exercises: [],
});

const night = (date: string, hours: number): Night => ({ date, asleep: hours * 60, score: null });

const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"];

describe("sonno e rendimento", () => {
  it("statistiche di base", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBe(1);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBe(-1);
    expect(formatMinutes(425)).toBe("7h05");
  });

  it("dopo le notti lunghe la forza è più alta", () => {
    // Notti corte (6h) con 100 kg, notti lunghe (8h) con 110 kg
    const sessions = days.map((d, i) => gym(`g${i}`, d, i % 2 ? 110 : 100, i % 2 ? 7 : 9));
    const nights = days.map((d, i) => night(d, i % 2 ? 8 : 6));
    const result = analyzeSleepPerformance({ sessions, nights, restingHr: new Map() });

    expect(result.sessionsWithSleep).toBe(8);
    expect(result.strength?.reliable).toBe(true);
    expect(result.strength?.shorterSleep?.averageSleep).toBe("6h00");
    expect(result.strength?.longerSleep?.averageSleep).toBe("8h00");
    expect(result.strength?.differencePoints).toBeGreaterThan(9);
    expect(result.strength?.correlationSleepPerformance).toBe(1);
    expect(result.strength?.shorterSleep?.averageRpe).toBe(9);
    expect(result.strength?.longerSleep?.averageRpe).toBe(7);
    expect(result.running).toBeNull();
  });

  it("corsa: passo più veloce dopo le notti lunghe; FC a riposo inclusa", () => {
    const sessions = days.map((d, i) => run(`r${i}`, d, i % 2 ? 300 : 330));
    const nights = days.map((d, i) => night(d, i % 2 ? 8 : 6));
    const restingHr = new Map(days.map((d, i) => [d, i % 2 ? 50 : 58]));
    const result = analyzeSleepPerformance({ sessions, nights, restingHr });

    expect(result.running?.differencePoints).toBeGreaterThan(9);
    expect(result.running?.restingHr?.correlationRestingHrPerformance).toBe(-1);
    expect(result.strength).toBeNull();
  });

  it("senza notti registrate non ci sono confronti", () => {
    const sessions = days.map((d, i) => gym(`g${i}`, d, 100));
    const result = analyzeSleepPerformance({ sessions, nights: [], restingHr: new Map() });
    expect(result.sessionsWithSleep).toBe(0);
    expect(result.strength).toBeNull();
  });

  it("pochi dati: confronto non affidabile; la notte più lunga vince sui pisolini", () => {
    const sessions = days.slice(0, 3).map((d, i) => gym(`g${i}`, d, 100 + i));
    const nights = [...days.slice(0, 3).map((d) => night(d, 7)), { date: days[0], asleep: 30, score: null }];
    const result = analyzeSleepPerformance({ sessions, nights, restingHr: new Map() });
    expect(result.strength?.reliable).toBe(false);
    expect(result.sessions[0].sleep).toBe("7h00");
  });
});

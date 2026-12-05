import { describe, expect, it } from "@jest/globals";
import {
  describeSegment,
  evaluateRun,
  plannedSeconds,
  formatPace,
  isPureRunDay,
  isRunningSport,
  parseRunWorkout,
  plannedMeters,
  summarizeRunWorkout,
  type RunWorkout,
} from "../run-workout";

const intervals = parseRunWorkout({
  kind: "INTERVALS",
  distanceKm: 9,
  segments: [
    { type: "WARMUP", durationS: 900 },
    { type: "WORK", repeat: 6, distanceM: 800, pace: { min: 265, max: 275 } },
    { type: "RECOVERY", repeat: 6, durationS: 120, note: "corsa lenta" },
    { type: "COOLDOWN", durationS: 600 },
  ],
}) as RunWorkout;

describe("schema", () => {
  it("valida e scarta i dati incoerenti", () => {
    expect(intervals).not.toBeNull();
    expect(parseRunWorkout({ kind: "EASY" })).toBeNull();
    expect(parseRunWorkout({ kind: "EASY", distanceKm: 8, pace: { min: 330, max: 300 } })).toBeNull();
    expect(parseRunWorkout({ kind: "EASY", segments: [{ type: "WORK" }] })).toBeNull();
    expect(parseRunWorkout("x")).toBeNull();
    expect(parseRunWorkout(null)).toBeNull();
  });
});

describe("testi", () => {
  it("passo e segmenti", () => {
    expect(formatPace(305)).toBe("5'05\"");
    expect(describeSegment(intervals.segments[1])).toBe("6 × 800 m a 4'25\"-4'35\"/km");
    expect(describeSegment(intervals.segments[0])).toBe("Riscaldamento 15'");
    expect(describeSegment(intervals.segments[2])).toBe("Recupero 6 × 2' (corsa lenta)");
  });

  it("riassunto", () => {
    expect(summarizeRunWorkout(intervals)).toBe("Ripetute · 9 km · 6 × 800 m a 4'25\"-4'35\"/km");
    expect(summarizeRunWorkout({ kind: "EASY", distanceKm: 8.5, pace: { min: 330, max: 345 }, segments: [] })).toBe(
      "Corsa facile · 8,5 km · 5'30\"-5'45\"/km"
    );
  });
});

describe("evaluateRun", () => {
  const easy: RunWorkout = { kind: "EASY", distanceKm: 10, pace: { min: 330, max: 345 }, segments: [] };

  it("fatta, parziale e passo", () => {
    expect(evaluateRun(easy, { distance: 10_050, movingTime: 3400 })).toMatchObject({ outcome: "done", paceVsTarget: "inside" });
    expect(evaluateRun(easy, { distance: 6000, movingTime: 1800 })).toMatchObject({ outcome: "partial", paceVsTarget: "faster" });
    expect(evaluateRun(easy, { distance: 10_000, movingTime: 3600 }).paceVsTarget).toBe("slower");
  });

  it("ripetute: niente confronto del passo medio", () => {
    expect(evaluateRun(intervals, { distance: 9200, movingTime: 2900 }).paceVsTarget).toBeNull();
  });

  it("a durata", () => {
    expect(evaluateRun({ kind: "EASY", durationMin: 40, segments: [] }, { distance: 4500, movingTime: 1500 }).outcome).toBe("partial");
    expect(plannedMeters({ kind: "TEMPO", segments: [{ type: "WORK", repeat: 2, distanceM: 3000 }] })).toBe(6000);
  });

  it("solo segmenti a tempo (tempo a durata, fartlek)", () => {
    const fartlek = {
      kind: "FARTLEK" as const,
      segments: [
        { type: "WORK" as const, repeat: 8, durationS: 60 },
        { type: "RECOVERY" as const, repeat: 8, durationS: 90 },
      ],
    };
    expect(plannedSeconds(fartlek)).toBe(1200);
    expect(evaluateRun(fartlek, { distance: 2000, movingTime: 600 }).outcome).toBe("partial");
    expect(evaluateRun(fartlek, { distance: 4000, movingTime: 1200 }).outcome).toBe("done");
  });
});

describe("abbinamento", () => {
  it("solo corse e solo giorni di sola corsa", () => {
    expect(isRunningSport("TrailRun")).toBe(true);
    expect(isRunningSport("Ride")).toBe(false);
    expect(isPureRunDay({ exercises: [], run: { kind: "EASY", distanceKm: 5 } })).toBe(true);
    expect(isPureRunDay({ exercises: [{}], run: { kind: "EASY", distanceKm: 5 } })).toBe(false);
    expect(isPureRunDay({ exercises: [], run: null })).toBe(false);
  });
});

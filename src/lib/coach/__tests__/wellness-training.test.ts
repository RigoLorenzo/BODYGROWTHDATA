import { describe, expect, it } from "@jest/globals";
import {
  WELLNESS_FACTORS,
  analyzeWellnessTraining,
  balancedSplit,
  formatMinutes,
  median,
  pearson,
  shiftDay,
  type Night,
  type WellnessDayData,
  type WellnessTrainingQuery,
} from "../data/wellness-training";
import type { SessionData } from "../data/training-query";
import { wellnessTrainingSchema, wellnessDaysSchema } from "../tools/schemas";

const set = (weight: number, rpe: number | null = 8, type = "NORMAL") => ({ type, weight, reps: 5, rpe, distance: null, duration: null, calories: null });

/** Seduta in palestra; hourUtc 17 = le 18 italiane d'inverno */
const gym = (id: string, day: string, lifts: Record<string, number>, opts: { hourUtc?: number; rpe?: number; kind?: "gym" | "hyrox"; minutes?: number } = {}): SessionData => ({
  id,
  startedAt: new Date(`${day}T${String(opts.hourUtc ?? 17).padStart(2, "0")}:00:00Z`),
  kind: opts.kind ?? "gym",
  duration: (opts.minutes ?? 60) * 60,
  run: null,
  distance: 0,
  exercises: Object.entries(lifts).map(([exerciseId, weight]) => ({
    exerciseId,
    name: exerciseId,
    primaryMuscle: null,
    muscleGroups: [],
    muscleContributions: null,
    sets: [set(40, null, "WARMUP"), set(weight, opts.rpe ?? 8)],
  })),
});

const run = (id: string, day: string, secPerKm: number, heartRate: number | null = null): SessionData => ({
  id,
  startedAt: new Date(`${day}T07:00:00Z`),
  kind: "run",
  duration: secPerKm * 10,
  run: { distance: 10_000, movingTime: secPerKm * 10, heartRate, maxHeartRate: heartRate ? heartRate + 20 : null },
  distance: 0,
  exercises: [],
});

const ride = (id: string, day: string, kmh: number): SessionData => ({
  id,
  startedAt: new Date(`${day}T08:00:00Z`),
  kind: "cardio",
  sportType: "Ride",
  duration: 3600,
  run: null,
  distance: kmh * 1000,
  exercises: [],
});

const night = (date: string, good: boolean): Night => ({
  date,
  asleep: good ? 480 : 360,
  deep: good ? 100 : 50,
  rem: good ? 110 : 60,
  awake: good ? 10 : 50,
  score: good ? 85 : 60,
  awakeCount: good ? 1 : 5,
  avgHr: good ? 50 : 60,
  respRate: good ? 13 : 16,
});

const wellnessDay = (date: string, good: boolean): WellnessDayData => ({
  date,
  restingHr: good ? 48 : 58,
  stressAvg: good ? 20 : 50,
  steps: good ? 12_000 : 3_000,
  spo2Avg: good ? 98 : 94,
});

const DAYS = Array.from({ length: 10 }, (_, i) => shiftDay("2026-12-01", i));
const query = (q: Partial<WellnessTrainingQuery>): WellnessTrainingQuery => ({ factor: "sleep_duration", direction: "before", activity: "all", exerciseIds: [], ...q });

/** Giorni alterni buoni e cattivi; il dato "del giorno prima" (passi, stress) segue lo stesso schema spostato di un giorno */
function alternating(sessionFor: (day: string, i: number, good: boolean) => SessionData) {
  const good = (i: number) => i % 2 === 1;
  return {
    sessions: DAYS.map((d, i) => sessionFor(d, i, good(i))),
    nights: DAYS.map((d, i) => night(d, good(i))),
    days: [shiftDay(DAYS[0], -1), ...DAYS].map((d, i) => wellnessDay(d, i === 0 ? true : good(i - 1))),
    periodDays: DAYS,
  };
}

describe("statistiche", () => {
  it("mediana, correlazione, formati", () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(pearson([1, 2, 3, 4], [2, 4, 6, 8])).toBe(1);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBe(-1);
    expect(formatMinutes(425)).toBe("7h05");
    expect(formatMinutes(59.6)).toBe("1h00");
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("soglia bilanciata anche con valori ripetuti", () => {
    // La mediana (20) lascerebbe vuoto il gruppo sotto
    expect(balancedSplit([20, 20, 20, 20, 20, 50, 50, 50, 50])).toBe(20);
    expect(balancedSplit([1, 2, 3, 4])).toBe(2);
    expect(balancedSplit([5, 5, 5])).toBeNull();
  });
});

describe("prima della seduta → rendimento", () => {
  // Giorni buoni 110 kg, cattivi 100 kg
  const input = alternating((d, i, good) => gym(`g${i}`, d, { squat: good ? 110 : 100 }, { rpe: good ? 7 : 9 }));

  it.each(WELLNESS_FACTORS.filter((f) => f !== "steps" && f !== "stress"))("%s: più forza quando il dato è migliore", (factor) => {
    const r = analyzeWellnessTraining(input, query({ factor }));
    if (r.direction !== "before") throw new Error();
    expect(r.strength?.reliable).toBe(true);
    expect(r.strength?.gainWhenBetter).toBeGreaterThan(9);
    expect(r.running).toBeNull();
  });

  it.each(["steps", "stress"] as const)("%s: si guarda il giorno prima della seduta", (factor) => {
    const shifted = { ...input, days: input.days.map((d) => ({ ...d, date: shiftDay(d.date, 1) })) };
    const r = analyzeWellnessTraining(shifted, query({ factor }));
    if (r.direction !== "before") throw new Error();
    expect(r.strength?.gainWhenBetter).toBeGreaterThan(9);
  });

  it("RPE e periodo: durata del sonno", () => {
    const r = analyzeWellnessTraining(input, query({}));
    if (r.direction !== "before") throw new Error();
    expect(r.strength?.lowerValues?.average).toBe("6h00");
    expect(r.strength?.higherValues?.average).toBe("8h00");
    expect(r.strength?.lowerValues?.averageRpe).toBe(9);
    expect(r.strength?.higherValues?.averageRpe).toBe(7);
    expect(r.strength?.correlation).toBe(1);
    expect(r.factor.daysWithData).toBe(10);
  });

  it("filtro per esercizio: conta solo quello", () => {
    // La panca segue il sonno, lo squat no
    const mixed = alternating((d, i, good) => gym(`g${i}`, d, { bench: good ? 90 : 80, squat: good ? 100 : 120 }));
    const all = analyzeWellnessTraining(mixed, query({}));
    const bench = analyzeWellnessTraining(mixed, query({ exerciseIds: ["bench"] }));
    if (all.direction !== "before" || bench.direction !== "before") throw new Error();
    expect(bench.strength?.gainWhenBetter).toBeGreaterThan(10);
    expect(all.strength?.gainWhenBetter).toBeLessThan(bench.strength!.gainWhenBetter!);
  });

  it("corsa: passo e FC della corsa", () => {
    const runs = alternating((d, i, good) => run(`r${i}`, d, good ? 300 : 330, good ? 150 : 160));
    const r = analyzeWellnessTraining(runs, query({ factor: "resting_hr", activity: "run" }));
    if (r.direction !== "before") throw new Error();
    expect(r.running?.gainWhenBetter).toBeGreaterThan(9);
    expect(r.running?.lowerValues?.averageRunHeartRate).toBe(150);
    expect(r.running?.correlation).toBe(-1);
    expect(r.strength).toBeNull();
  });

  it("cardio: velocità rispetto allo stesso sport", () => {
    const rides = alternating((d, i, good) => ride(`b${i}`, d, good ? 30 : 25));
    const r = analyzeWellnessTraining(rides, query({ activity: "cardio" }));
    if (r.direction !== "before") throw new Error();
    expect(r.cardio?.gainWhenBetter).toBeGreaterThan(15);
  });

  it("filtro hyrox: le sedute in palestra non contano", () => {
    const mixed = alternating((d, i, good) => gym(`g${i}`, d, { sled: good ? 110 : 100 }, { kind: i < 4 ? "gym" : "hyrox" }));
    const r = analyzeWellnessTraining(mixed, query({ activity: "hyrox" }));
    if (r.direction !== "before") throw new Error();
    expect(r.strength?.sessions).toBe(6);
  });

  it("senza dati dell'orologio o con pochi dati", () => {
    const none = analyzeWellnessTraining({ ...input, nights: [] }, query({}));
    if (none.direction !== "before") throw new Error();
    expect(none.sessionsWithFactor).toBe(0);
    expect(none.strength).toBeNull();

    const few = analyzeWellnessTraining({ ...input, sessions: input.sessions.slice(0, 3) }, query({}));
    if (few.direction !== "before") throw new Error();
    expect(few.strength?.reliable).toBe(false);
  });

  it("la notte principale è la più lunga, non il pisolino", () => {
    const withNap = { ...input, nights: [...input.nights, { ...night(DAYS[0], false), asleep: 30 }] };
    const r = analyzeWellnessTraining(withNap, query({}));
    if (r.direction !== "before") throw new Error();
    expect(r.sessions[0].factor).toBe("6h00");
  });
});

describe("allenamento → la notte e la giornata dopo", () => {
  // Si allena nei giorni pari; notti dopo l'allenamento cattive, dopo il riposo buone
  const trainingDays = DAYS.filter((_, i) => i % 2 === 0);
  const nights = DAYS.map((d, i) => night(shiftDay(d, 1), i % 2 === 1));
  const days = DAYS.map((d, i) => wellnessDay(shiftDay(d, 1), i % 2 === 1));

  it("allenamento contro riposo", () => {
    const sessions = trainingDays.map((d, i) => gym(`g${i}`, d, { squat: 100 }));
    const r = analyzeWellnessTraining({ sessions, nights, days, periodDays: DAYS }, query({ direction: "after" }));
    if (r.direction !== "after") throw new Error();
    expect(r.afterTrainingDays?.average).toBe("6h00");
    expect(r.afterRestDays?.average).toBe("8h00");
    expect(r.trainingVsRest.difference).toBe(-120);
    expect(r.trainingVsRest.reliable).toBe(true);
    expect(r.byActivity.gym?.days).toBe(5);

    const rhr = analyzeWellnessTraining({ sessions, nights, days, periodDays: DAYS }, query({ direction: "after", factor: "resting_hr" }));
    if (rhr.direction !== "after") throw new Error();
    expect(rhr.trainingVsRest.difference).toBe(10);
  });

  it("sedute serali e lunghe", () => {
    // Sedute serali (21 italiane) e lunghe nei primi 3 giorni di allenamento
    const sessions = DAYS.map((d, i) => gym(`g${i}`, d, { squat: 100 }, i < 6 ? { hourUtc: 20, minutes: 120 } : { hourUtc: 8, minutes: 45 }));
    const after = DAYS.map((d, i) => night(shiftDay(d, 1), i >= 6));
    const r = analyzeWellnessTraining({ sessions, nights: after, days: [], periodDays: DAYS }, query({ direction: "after" }));
    if (r.direction !== "after") throw new Error();
    expect(r.afterEveningSessions.days).toBe(6);
    expect(r.eveningVsEarlier.difference).toBe(-120);
    expect(r.longerVsShorter.difference).toBeLessThan(0);
    expect(r.afterRestDays).toBeNull();
  });

  it("i giorni con un altro sport non contano come riposo", () => {
    const sessions = [gym("g", DAYS[0], { squat: 100 }), run("r", DAYS[1], 300)];
    const r = analyzeWellnessTraining({ sessions, nights, days, periodDays: DAYS }, query({ direction: "after", activity: "gym" }));
    if (r.direction !== "after") throw new Error();
    expect(r.afterTrainingDays?.days).toBe(1);
    expect(r.afterRestDays?.days).toBe(8);
  });
});

describe("schemi dei tool", () => {
  it("valori predefiniti e periodi", () => {
    const parsed = wellnessTrainingSchema.parse({ factor: "stress" });
    expect(parsed).toMatchObject({ direction: "before", activity: "all", exerciseIds: [], period: { preset: "last_n_days", n: 90 } });
    expect(() => wellnessTrainingSchema.parse({ factor: "hrv" })).toThrow();
    expect(wellnessDaysSchema.parse({ period: { preset: "custom", from: "2026-12-16", to: "2026-12-16" } }).period.preset).toBe("custom");
  });
});

import { describe, expect, it } from "@jest/globals";
import {
  buildWorkoutShareStats,
  combinedTitle,
  mergeShareWorkouts,
  runTotals,
  showsActivityList,
  withRunParts,
  type ShareWorkoutLike,
} from "../workout-share";
import { shareMetrics } from "@/components/session/share/share-image-kit";

const tapis = { name: "Corsa su tapis roulant", distance: 5010, movingTime: 1892, avgHeartRate: 184 };

// Hyrox H1 del 15/12: corsa dall'orologio 20:56 (31:32), SkiErg in app alle 21:30 per 7 minuti
const skiErg: ShareWorkoutLike = {
  startedAt: "2026-12-15T20:30:00Z",
  duration: 7 * 60,
  exercises: [
    {
      exercise: { name: "SkiErg", primaryMuscle: "FULL_BODY", trackingType: "DISTANCE_TIME" },
      sets: [1, 2, 3, 4].map(() => ({ type: "WORKING", distance: 250, duration: 60 })),
    },
  ],
};
const runPart = { startedAt: "2026-12-15T19:56:00Z", duration: 1892, run: tapis };

describe("corsa da sola", () => {
  const stats = buildWorkoutShareStats({ startedAt: runPart.startedAt, duration: 1892, exercises: [], runs: [tapis] });

  it("mostra distanza, passo, tempo e FC come una corsa", () => {
    expect(shareMetrics(stats).map((m) => [m.label, m.value, m.unit])).toEqual([
      ["Distanza", "5,01", "km"],
      ["Passo medio", "6'18\"", "/km"],
      ["Tempo", "31:32", undefined],
      ["FC media", "184", "bpm"],
    ]);
  });

  it("non ripete la corsa nell'elenco", () => {
    expect(showsActivityList(stats)).toBe(false);
  });
});

describe("Hyrox con la corsa dell'orologio", () => {
  const stats = buildWorkoutShareStats(withRunParts(skiErg, [runPart]));

  it("somma la durata della corsa e della seduta", () => {
    expect(stats.durationSeconds).toBe(1892 + 7 * 60);
  });

  it("mette la corsa tra le attività, prima degli esercizi", () => {
    expect(stats.exercises.map((e) => e.name)).toEqual(["Corsa su tapis roulant", "SkiErg"]);
    expect(stats.exercises[0].summary).toBe("5,01 km · 6'18\"/km");
    expect(showsActivityList(stats)).toBe(true);
  });

  it("mostra i km corsi al posto di zero kg", () => {
    expect(shareMetrics(stats).map((m) => m.label)).toEqual(["Durata", "Corsa", "Serie", "Metri"]);
  });
});

describe("mergeShareWorkouts", () => {
  it("conta una volta sola il tempo sovrapposto", () => {
    const a: ShareWorkoutLike = { startedAt: "2026-12-15T10:00:00Z", duration: 3600, exercises: [] };
    const b: ShareWorkoutLike = { startedAt: "2026-12-15T10:30:00Z", duration: 3600, exercises: [] };
    const c: ShareWorkoutLike = { startedAt: "2026-12-15T18:00:00Z", duration: 600, exercises: [] };
    expect(mergeShareWorkouts([c, a, b])).toMatchObject({ startedAt: a.startedAt, duration: 5400 + 600 });
  });
});

describe("giornata", () => {
  it("tiene corse ed esercizi in ordine di tempo", () => {
    const gym: ShareWorkoutLike = {
      startedAt: "2026-12-15T17:00:00Z",
      duration: 3000,
      exercises: [{ exercise: { name: "Military Press", primaryMuscle: "SHOULDERS" }, sets: [{ type: "WORKING", weight: 50, reps: 8 }] }],
    };
    const day = buildWorkoutShareStats(mergeShareWorkouts([withRunParts(skiErg, [runPart]), gym]));
    expect(day.exercises.map((e) => e.name)).toEqual(["Military Press", "Corsa su tapis roulant", "SkiErg"]);
  });
});

describe("runTotals", () => {
  it("pesa la FC media sul tempo e ignora le corse vuote", () => {
    const totals = runTotals([
      { distance: 1000, movingTime: 300, avgHeartRate: 150 },
      { distance: 2000, movingTime: 900, avgHeartRate: 170 },
      { distance: 0, movingTime: 60, avgHeartRate: 90 },
    ]);
    expect(totals).toMatchObject({ distance: 3000, movingTime: 1200, pace: 400, avgHeartRate: 165 });
    expect(runTotals([])).toBeNull();
  });
});

describe("combinedTitle", () => {
  it("unisce i codici dei giorni, oppure conta gli allenamenti", () => {
    expect(combinedTitle(["H1", "G3"])).toBe("H1 + G3");
    expect(combinedTitle(["Corsa su tapis roulant", "G3"])).toBe("2 allenamenti");
    expect(combinedTitle(["G1"])).toBe("G1");
  });
});

describe("giornata divisa per sport", () => {
  const gym: ShareWorkoutLike = {
    sport: "gym",
    startedAt: "2026-12-15T07:00:00Z",
    duration: 3600,
    exercises: ["Bench Press", "Military Press", "Lat Machine", "Pulley", "Curl", "French Press", "Crunch", "Plank"].map(
      (name) => ({ exercise: { name, primaryMuscle: "CHEST" }, sets: [1, 2, 3].map(() => ({ type: "WORKING", weight: 50, reps: 10 })) })
    ),
  };
  const hyrox = withRunParts({ ...skiErg, sport: "hyrox" }, [runPart]);
  const run: ShareWorkoutLike = {
    sport: "run",
    startedAt: "2026-12-15T12:30:00Z",
    duration: 1800,
    exercises: [],
    runs: [{ name: "Corsa pranzo", distance: 6200, movingTime: 1800 }],
  };

  it("una colonna per sport, nell'ordine della giornata, con tutte le attività", () => {
    const stats = buildWorkoutShareStats(mergeShareWorkouts([gym, run, hyrox]));
    expect(stats.groups.map((g) => g.sport)).toEqual(["gym", "run", "hyrox"]);
    const [palestra, corsa, hyroxGroup] = stats.groups;
    expect(palestra.rows).toHaveLength(8);
    expect(palestra.metrics).toEqual(["12,0 t", "24 serie"]);
    expect(corsa.rows.map((r) => r.name)).toEqual(["Corsa pranzo"]);
    // La corsa dell'orologio resta nella seduta Hyrox, prima dello SkiErg
    expect(hyroxGroup.rows.map((r) => r.name)).toEqual(["Corsa su tapis roulant", "SkiErg"]);
    expect(hyroxGroup.metrics).toEqual(["5,01 km", "1.000 m stazioni"]);
  });

  it("con un solo sport resta l'elenco unico", () => {
    expect(buildWorkoutShareStats(hyrox).groups).toEqual([]);
    expect(buildWorkoutShareStats(gym).groups).toEqual([]);
  });

  it("palestra con una corsa dell'orologio: due colonne", () => {
    const stats = buildWorkoutShareStats(withRunParts(gym, [runPart]));
    expect(stats.groups.map((g) => g.label)).toEqual(["Palestra", "Corsa"]);
  });
});

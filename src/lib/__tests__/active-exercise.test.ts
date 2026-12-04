import { describe, expect, it } from "@jest/globals";
import { buildActiveExercise } from "../active-exercise";

const seed = { id: "x", exerciseId: "e1", exerciseName: "Squat", orderIndex: 0, sets: 3, repsMin: 5, repsMax: 8 };

describe("buildActiveExercise", () => {
  it("senza storico crea le serie del piano vuote", () => {
    const ex = buildActiveExercise(seed);
    expect(ex.sets).toHaveLength(3);
    expect(ex.sets.every((s) => s.weight == null && !s.prefilled)).toBe(true);
    expect(ex.lastSets).toBeUndefined();
  });

  it("con tutte le serie al massimo propone il peso successivo sulle serie più pesanti", () => {
    const ex = buildActiveExercise(seed, {
      date: "2026-10-10",
      sets: [
        { weight: 100, reps: 8 },
        { weight: 100, reps: 8 },
        { weight: 97.5, reps: 7 },
      ],
    });
    expect(ex.lastDate).toBe("2026-10-10");
    expect(ex.sets.map((s) => [s.weight, s.reps])).toEqual([[102.5, 5], [102.5, 5], [97.5, 7]]);
    expect(ex.sets[0]).toMatchObject({ prefilled: true, completed: false });
    expect(ex.progression).toEqual({ kind: "up", text: "+2,5 kg: l'ultima volta hai chiuso 2×8 a 100 kg" });
  });

  it("dentro la forbice resta il peso e propone una ripetizione in più", () => {
    const ex = buildActiveExercise(seed, { date: "2026-10-10", sets: [{ weight: 100, reps: 6 }, { weight: 100, reps: 7 }, { weight: 100, reps: 6 }] });
    expect(ex.sets.map((s) => [s.weight, s.reps])).toEqual([[100, 6], [100, 7], [100, 6]]);
    expect(ex.progression).toEqual({ kind: "reps", text: "Stesso peso, cerca 7 ripetizioni in ogni serie" });
  });

  it("sotto il minimo o senza obiettivo del piano nessuna proposta", () => {
    expect(buildActiveExercise(seed, { date: "2026-10-10", sets: [{ weight: 100, reps: 4 }] }).progression).toBeUndefined();
    const free = buildActiveExercise({ id: "y", exerciseId: "e2", exerciseName: "Curl", orderIndex: 1 }, { date: "2026-10-10", sets: [{ weight: 14, reps: 12 }] });
    expect(free.progression).toBeUndefined();
    expect(free.sets[0]).toMatchObject({ weight: 14, reps: 12 });
  });

  it("per un esercizio fuori piano riprende il numero di serie dell'ultima volta", () => {
    const ex = buildActiveExercise(
      { id: "y", exerciseId: "e2", exerciseName: "Curl", orderIndex: 1 },
      { date: "2026-10-10", sets: [{ weight: 14, reps: 10 }, { weight: 14, reps: 9 }] }
    );
    expect(ex.sets).toHaveLength(2);
    expect(ex.sets[1]).toMatchObject({ weight: 14, reps: 9 });
  });

  it("segnala se lo storico viene dallo stesso giorno del piano", () => {
    const ex = buildActiveExercise(seed, { date: "2026-10-10", sameDay: true, sets: [{ weight: 60, reps: 6 }] });
    expect(ex.lastSameDay).toBe(true);
  });
});

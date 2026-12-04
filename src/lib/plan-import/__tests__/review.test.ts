import { describe, expect, it } from "@jest/globals";
import { answerError, buildQuestions, parseReps, resolvePlan, unanswered } from "../review";
import { CUSTOM_EXERCISE } from "../types";
import { draft, exercise } from "./fixtures";

describe("buildQuestions", () => {
  it("non chiede nulla se il piano è completo", () => {
    expect(buildQuestions(draft())).toEqual([]);
  });

  it("con la divisione in giorni non chiara chiede solo quella", () => {
    const qs = buildQuestions(
      draft({ splitClear: false, days: [], unassigned: [exercise(), exercise()], sessionsPerWeek: null, durationWeeks: null })
    );
    expect(qs.map((q) => q.kind)).toEqual(["split"]);
    expect(qs[0].detail).toContain("2 esercizi");
  });

  it("chiede frequenza, durata e recupero quando mancano", () => {
    const qs = buildQuestions(
      draft({ sessionsPerWeek: null, durationWeeks: null, days: [{ name: "A", workoutType: "CUSTOM", exercises: [exercise({ restSeconds: null })] }] })
    );
    expect(qs.map((q) => q.id)).toEqual(["frequency", "duration", "rest"]);
  });

  it("chiede conferma degli esercizi incerti o non trovati, con l'opzione di crearli", () => {
    const qs = buildQuestions(
      draft({
        days: [
          {
            name: "A",
            workoutType: "CUSTOM",
            exercises: [
              exercise({ confident: false, candidates: [{ id: "ex-incline", name: "Panca inclinata", trackingType: "WEIGHT_REPS" }] }),
              exercise({ originalName: "Spinte strane", exerciseId: null, exerciseName: null, confident: false }),
            ],
          },
        ],
      })
    );
    expect(qs.map((q) => q.id)).toEqual(["match:0:0", "match:0:1"]);
    expect(qs[0].options?.map((o) => o.value)).toEqual(["ex-bench", "ex-incline", CUSTOM_EXERCISE]);
    expect(qs[1].options?.map((o) => o.value)).toEqual([CUSTOM_EXERCISE]);
  });

  it("chiede serie e ripetizioni mancanti solo per esercizi a ripetizioni", () => {
    const qs = buildQuestions(
      draft({
        days: [
          {
            name: "A",
            workoutType: "CUSTOM",
            exercises: [
              exercise({ sets: null, repsMin: null, repsMax: null }),
              exercise({ originalName: "Tapis", trackingType: "DISTANCE_TIME", sets: null, repsMin: null, repsMax: null, targetDuration: 1200 }),
            ],
          },
        ],
      })
    );
    expect(qs.map((q) => q.id)).toEqual(["sets:0:0", "reps:0:0"]);
  });
});

describe("parseReps", () => {
  it.each([
    ["8", { min: 8, max: 8 }],
    ["8-12", { min: 8, max: 12 }],
    ["12–8", { min: 8, max: 12 }],
    ["6/10", { min: 6, max: 10 }],
  ])("%s", (raw, expected) => expect(parseReps(raw)).toEqual(expected));

  it("rifiuta testi e valori fuori scala", () => {
    expect(parseReps("tanti")).toBeNull();
    expect(parseReps("0")).toBeNull();
    expect(parseReps("10-150")).toBeNull();
  });
});

describe("answerError", () => {
  const q = buildQuestions(draft({ sessionsPerWeek: null }))[0];
  it("accetta solo valori nel range", () => {
    expect(answerError(q, "3")).toBeNull();
    expect(answerError(q, "9")).not.toBeNull();
    expect(answerError(q, "")).not.toBeNull();
    expect(answerError(q, "3.5")).not.toBeNull();
  });
});

describe("resolvePlan", () => {
  it("non crea il piano finché manca una risposta", () => {
    const d = draft({ durationWeeks: null });
    const result = resolvePlan(d, {});
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.missing.map((q) => q.id)).toEqual(["duration"]);
    expect(unanswered(buildQuestions(d), { duration: "12" })).toEqual([]);
  });

  it("usa le risposte per completare il piano", () => {
    const d = draft({
      sessionsPerWeek: null,
      durationWeeks: null,
      days: [
        {
          name: "A",
          workoutType: "PUSH",
          exercises: [
            exercise({ sets: null, repsMin: null, repsMax: null, restSeconds: null }),
            exercise({ originalName: "Spinte strane", exerciseId: null, exerciseName: null, confident: false, suggestedMuscle: "SHOULDERS" }),
          ],
        },
      ],
    });
    const result = resolvePlan(d, {
      frequency: "4",
      duration: "10",
      rest: "75",
      "sets:0:0": "3",
      "reps:0:0": "10-12",
      "match:0:1": CUSTOM_EXERCISE,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.plan.frequency).toBe(4);
    expect(result.plan.durationWeeks).toBe(10);
    const [first, second] = result.plan.days[0].exercises;
    expect(first).toMatchObject({ ref: { exerciseId: "ex-bench" }, sets: 3, repsMin: 10, repsMax: 12, restSeconds: 75 });
    expect(second.ref).toEqual({ custom: { name: "Spinte strane", primaryMuscle: "SHOULDERS", trackingType: "WEIGHT_REPS" } });
    expect(result.plan.description).toBe("Importato da file.");
  });

  it("un esercizio scelto dalla ricerca sostituisce quello letto", () => {
    const d = draft({ days: [{ name: "A", workoutType: "PUSH", exercises: [exercise({ confident: false })] }] });
    const result = resolvePlan(d, { "match:0:0": "ex-other" });
    expect(result.ok && result.plan.days[0].exercises[0].ref).toEqual({ exerciseId: "ex-other" });
  });
});

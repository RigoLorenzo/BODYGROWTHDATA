import { describe, expect, it } from "@jest/globals";
import type { Extraction, ExtractedExercise } from "../schema";
import { sanitizeExercise, toDraft, type LibraryItem } from "../sanitize";

const library: LibraryItem[] = [
  { id: "a", name: "Panca piana con bilanciere", trackingType: "WEIGHT_REPS", primaryMuscle: "CHEST" },
  { id: "b", name: "Panca inclinata con manubri", trackingType: "WEIGHT_REPS", primaryMuscle: "CHEST" },
  { id: "c", name: "Plank", trackingType: "TIME", primaryMuscle: "CORE" },
];

const raw = (over: Partial<ExtractedExercise> = {}): ExtractedExercise => ({
  originalName: "Panca",
  libraryNumber: 1,
  matchConfidence: "high",
  alternativeNumbers: [],
  sets: 4,
  repsMin: 8,
  repsMax: 10,
  rpe: null,
  restSeconds: 90,
  targetDistanceMeters: null,
  targetDurationSeconds: null,
  targetCalories: null,
  notes: null,
  primaryMuscle: "CHEST",
  trackingType: "WEIGHT_REPS",
  ...over,
});

const extraction = (over: Partial<Extraction> = {}): Extraction => ({
  isTrainingPlan: true,
  notPlanReason: null,
  planName: "Scheda",
  transcript: "…",
  generalNotes: null,
  durationWeeks: null,
  sessionsPerWeek: null,
  splitClear: true,
  days: [{ name: "Giorno A", workoutType: "PUSH", exercises: [raw()] }],
  unassignedExercises: [],
  ...over,
});

describe("sanitizeExercise", () => {
  it("trasforma il numero della libreria nell'id", () => {
    expect(sanitizeExercise(raw(), library)).toMatchObject({ exerciseId: "a", confident: true, trackingType: "WEIGHT_REPS" });
  });

  it("un numero inesistente non diventa mai un esercizio", () => {
    const ex = sanitizeExercise(raw({ libraryNumber: 99, alternativeNumbers: [2, 42] }), library);
    expect(ex).toMatchObject({ exerciseId: null, confident: false });
    expect(ex.candidates.map((c) => c.id)).toEqual(["b"]);
  });

  it("confidenza bassa: si chiede, con il match tra le opzioni", () => {
    const ex = sanitizeExercise(raw({ matchConfidence: "low", alternativeNumbers: [2, 1] }), library);
    expect(ex.confident).toBe(false);
    expect(ex.candidates.map((c) => c.id)).toEqual(["a", "b"]);
  });

  it("valori fuori scala diventano null, il recupero lungo si limita a 10 minuti", () => {
    const ex = sanitizeExercise(raw({ sets: 50, repsMin: 0, repsMax: 0, rpe: 14, restSeconds: 900 }), library);
    expect(ex).toMatchObject({ sets: null, repsMin: null, repsMax: null, rpe: null, restSeconds: 600 });
  });

  it("ripetizioni invertite o solo massimo", () => {
    expect(sanitizeExercise(raw({ repsMin: 12, repsMax: 8 }), library)).toMatchObject({ repsMin: 8, repsMax: 12 });
    expect(sanitizeExercise(raw({ repsMin: null, repsMax: 10 }), library)).toMatchObject({ repsMin: 10, repsMax: 10 });
  });

  it("il tipo di misura è quello dell'esercizio della libreria", () => {
    expect(sanitizeExercise(raw({ libraryNumber: 3, trackingType: "WEIGHT_REPS" }), library).trackingType).toBe("TIME");
  });
});

describe("toDraft", () => {
  it("divisione chiara", () => {
    const d = toDraft(extraction({ durationWeeks: 8, sessionsPerWeek: 3 }), library);
    expect(d).toMatchObject({ splitClear: true, splitInferred: false, durationWeeks: 8, sessionsPerWeek: 3 });
  });

  it("esercizi non assegnati: divisione non chiara anche se il modello dice il contrario", () => {
    const d = toDraft(extraction({ unassignedExercises: [raw()] }), library);
    expect(d.splitClear).toBe(false);
  });

  it("dopo la risposta dell'utente i giorni devono essere quelli indicati", () => {
    expect(toDraft(extraction(), library, 2).splitClear).toBe(false);
    expect(toDraft(extraction(), library, 1)).toMatchObject({ splitClear: true, splitInferred: true });
  });

  it("scarta i giorni vuoti e i valori di piano fuori scala", () => {
    const d = toDraft(
      extraction({ sessionsPerWeek: 9, durationWeeks: 0, days: [{ name: "Riposo", workoutType: "CUSTOM", exercises: [] }, { name: " ", workoutType: "PUSH", exercises: [raw()] }] }),
      library
    );
    expect(d.days.map((x) => x.name)).toEqual(["Giorno 1"]);
    expect(d).toMatchObject({ sessionsPerWeek: null, durationWeeks: null });
  });
});

import type { DraftExercise, PlanDraft } from "../types";

export const exercise = (over: Partial<DraftExercise> = {}): DraftExercise => ({
  originalName: "Panca piana",
  exerciseId: "ex-bench",
  exerciseName: "Panca piana con bilanciere",
  confident: true,
  candidates: [],
  trackingType: "WEIGHT_REPS",
  suggestedMuscle: "CHEST",
  sets: 4,
  repsMin: 8,
  repsMax: 10,
  rpe: null,
  restSeconds: 120,
  targetDistance: null,
  targetDuration: null,
  targetCalories: null,
  notes: null,
  ...over,
});

export const draft = (over: Partial<PlanDraft> = {}): PlanDraft => ({
  planName: "Scheda A/B",
  generalNotes: null,
  durationWeeks: 8,
  sessionsPerWeek: 3,
  splitClear: true,
  splitInferred: false,
  days: [{ name: "Giorno A", workoutType: "PUSH", exercises: [exercise()] }],
  unassigned: [],
  ...over,
});

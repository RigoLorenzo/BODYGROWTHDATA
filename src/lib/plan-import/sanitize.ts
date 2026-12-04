import type { Extraction, ExtractedExercise } from "./schema";
import { WORKOUT_VALUES } from "./schema";
import type { DraftDay, DraftExercise, ExerciseOption, PlanDraft } from "./types";

/**
 * Estrazione del modello → bozza dell'app. Ogni valore fuori scala diventa
 * null (e quindi una domanda), i numeri della libreria diventano id veri.
 * Funzioni pure, testate.
 */

export interface LibraryItem extends ExerciseOption {
  primaryMuscle: string | null;
}

const MAX_DAYS = 14;
const MAX_EXERCISES_PER_DAY = 30;
const MAX_CANDIDATES = 4;

const intIn = (value: number | null | undefined, min: number, max: number): number | null =>
  value != null && Number.isFinite(value) && Number.isInteger(value) && value >= min && value <= max ? value : null;

const numIn = (value: number | null | undefined, min: number, max: number): number | null =>
  value != null && Number.isFinite(value) && value >= min && value <= max ? value : null;

const text = (value: string | null | undefined, max: number): string | null => {
  const clean = value?.trim();
  return clean ? clean.slice(0, max) : null;
};

const byNumber = (library: LibraryItem[], n: number | null | undefined): LibraryItem | null =>
  n != null && Number.isInteger(n) && n >= 1 && n <= library.length ? library[n - 1] : null;

function reps(ex: ExtractedExercise): { repsMin: number | null; repsMax: number | null } {
  const a = intIn(ex.repsMin, 1, 100);
  const b = intIn(ex.repsMax, 1, 100);
  if (a == null && b == null) return { repsMin: null, repsMax: null };
  const lo = Math.min(a ?? b!, b ?? a!);
  const hi = Math.max(a ?? b!, b ?? a!);
  return { repsMin: lo, repsMax: hi };
}

function toOption(item: LibraryItem): ExerciseOption {
  return { id: item.id, name: item.name, trackingType: item.trackingType };
}

export function sanitizeExercise(ex: ExtractedExercise, library: LibraryItem[]): DraftExercise {
  const match = byNumber(library, ex.libraryNumber);
  const alternatives = ex.alternativeNumbers.map((n) => byNumber(library, n)).filter((i): i is LibraryItem => i !== null);
  const candidates = [match, ...alternatives]
    .filter((i): i is LibraryItem => i !== null)
    .filter((item, index, all) => all.findIndex((o) => o.id === item.id) === index)
    .slice(0, MAX_CANDIDATES)
    .map(toOption);
  const rest = ex.restSeconds != null && ex.restSeconds > 600 ? 600 : intIn(ex.restSeconds, 0, 600);

  return {
    originalName: text(ex.originalName, 100) ?? "Esercizio",
    exerciseId: match?.id ?? null,
    exerciseName: match?.name ?? null,
    confident: Boolean(match) && ex.matchConfidence === "high",
    candidates,
    trackingType: match?.trackingType ?? ex.trackingType,
    suggestedMuscle: match?.primaryMuscle ?? ex.primaryMuscle,
    sets: intIn(ex.sets, 1, 20),
    ...reps(ex),
    rpe: numIn(ex.rpe, 1, 10),
    restSeconds: rest,
    targetDistance: numIn(ex.targetDistanceMeters, 1, 100_000),
    targetDuration: intIn(ex.targetDurationSeconds, 1, 36_000),
    targetCalories: intIn(ex.targetCalories, 1, 2_000),
    notes: text(ex.notes, 300),
  };
}

function sanitizeDay(day: Extraction["days"][number], index: number, library: LibraryItem[]): DraftDay {
  return {
    name: text(day.name, 100) ?? `Giorno ${index + 1}`,
    workoutType: (WORKOUT_VALUES as readonly string[]).includes(day.workoutType) ? day.workoutType : "CUSTOM",
    exercises: day.exercises.slice(0, MAX_EXERCISES_PER_DAY).map((ex) => sanitizeExercise(ex, library)),
  };
}

/**
 * @param expectedDays giorni indicati dall'utente: se il modello non li
 *   rispetta la divisione resta "non chiara" e si richiede.
 */
export function toDraft(extraction: Extraction, library: LibraryItem[], expectedDays?: number): PlanDraft {
  const days = extraction.days
    .filter((day) => day.exercises.length > 0)
    .slice(0, MAX_DAYS)
    .map((day, i) => sanitizeDay(day, i, library));
  const unassigned = extraction.unassignedExercises.map((ex) => sanitizeExercise(ex, library));
  const daysMatch = expectedDays == null || days.length === expectedDays;

  return {
    planName: text(extraction.planName, 100) ?? "Piano importato",
    generalNotes: text(extraction.generalNotes, 1800),
    durationWeeks: intIn(extraction.durationWeeks, 1, 52),
    sessionsPerWeek: intIn(extraction.sessionsPerWeek, 1, 7),
    splitClear: extraction.splitClear && days.length > 0 && unassigned.length === 0 && daysMatch,
    splitInferred: expectedDays != null,
    days,
    unassigned,
  };
}

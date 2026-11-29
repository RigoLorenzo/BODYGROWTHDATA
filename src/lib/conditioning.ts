/**
 * Esercizi a metri, tempo o calorie (SkiErg, vogatore, slitta, Assault Bike,
 * plank…) nel periodo: totali per esercizio, per la scheda Palestra.
 */
import { trackingOf, type TrackingType } from "./tracking";

interface Row {
  exerciseId: string;
  sessionId: string;
  exercise: { name: string; nameIt: string | null; trackingType: string };
  sets: { distance: number | null; duration: number | null; calories: number | null; weight: number | null }[];
}

export interface ConditioningTotal {
  exerciseId: string;
  name: string;
  trackingType: TrackingType;
  sessions: number;
  sets: number;
  distance: number;
  duration: number;
  calories: number;
  maxWeight: number;
}

export function conditioningTotals(rows: Row[]): ConditioningTotal[] {
  const byExercise = new Map<string, ConditioningTotal & { sessionIds: Set<string> }>();
  for (const row of rows) {
    let total = byExercise.get(row.exerciseId);
    if (!total) {
      total = {
        exerciseId: row.exerciseId,
        name: row.exercise.nameIt ?? row.exercise.name,
        trackingType: trackingOf(row.exercise.trackingType),
        sessions: 0,
        sets: 0,
        distance: 0,
        duration: 0,
        calories: 0,
        maxWeight: 0,
        sessionIds: new Set(),
      };
      byExercise.set(row.exerciseId, total);
    }
    if (!row.sets.length) continue;
    total.sessionIds.add(row.sessionId);
    for (const s of row.sets) {
      total.sets++;
      total.distance += s.distance ?? 0;
      total.duration += s.duration ?? 0;
      total.calories += s.calories ?? 0;
      total.maxWeight = Math.max(total.maxWeight, s.weight ?? 0);
    }
  }
  return Array.from(byExercise.values())
    .filter((t) => t.sets > 0)
    .map(({ sessionIds, ...t }) => ({ ...t, sessions: sessionIds.size }))
    .sort((a, b) => b.sets - a.sets);
}

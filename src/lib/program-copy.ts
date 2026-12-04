import type { Prisma } from "@prisma/client";
import type { ProgramInput } from "./program-schema";
import { parseRunWorkout } from "./run-workout";

/** Piano letto dal database con giorni ed esercizi, nel formato per crearne una copia */
export type ProgramWithDays = Prisma.ProgramGetPayload<{ include: { days: { include: { exercises: true } } } }>;

export const PROGRAM_WITH_DAYS = {
  days: { orderBy: { dayIndex: "asc" as const }, include: { exercises: { orderBy: { orderIndex: "asc" as const } } } },
};

export function copyInput(source: ProgramWithDays, name: string): ProgramInput {
  return {
    name: name.slice(0, 100),
    description: source.description,
    frequency: source.frequency,
    durationWeeks: source.durationWeeks,
    splitType: source.splitType,
    days: source.days.map((day) => ({
      name: day.name,
      workoutType: day.workoutType,
      run: parseRunWorkout(day.run),
      exercises: day.exercises.map((ex) => ({
        exerciseId: ex.exerciseId,
        sets: ex.sets,
        repsMin: ex.repsMin,
        repsMax: ex.repsMax,
        rpe: ex.rpe,
        restSeconds: ex.restSeconds,
        notes: ex.notes,
        targetDistance: ex.targetDistance,
        targetDuration: ex.targetDuration,
        targetCalories: ex.targetCalories,
      })),
    })),
  };
}

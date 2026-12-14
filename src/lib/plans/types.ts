import type { SplitType, WorkoutType } from "@prisma/client";
import type { RunWorkout } from "../run-workout";

export interface PlanExercise {
  /** Nome inglese dell'esercizio nella libreria di sistema. */
  name: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  rpe?: number;
  restSeconds: number;
  notes?: string;
  /** Obiettivo per serie degli esercizi a distanza o a tempo (metri, secondi) */
  targetDistance?: number;
  targetDuration?: number;
}

export interface PlanDay {
  name: string;
  workoutType: WorkoutType;
  exercises: PlanExercise[];
  /** Corsa del giorno (giorni di corsa o sedute miste) */
  run?: RunWorkout;
}

export interface PlanDefinition {
  name: string;
  description: string;
  frequency: number;
  durationWeeks: number;
  splitType: SplitType;
  days: PlanDay[];
}

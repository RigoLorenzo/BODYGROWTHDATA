import type { TrackingType } from "@/lib/tracking";
import type { LoggedSet } from "@/lib/progression";
import type { Session, User, WorkoutSession, Exercise, Set, WorkoutExercise, PersonalRecord } from "@prisma/client";

export type { Session, User };

export interface ExtendedUser extends User {
  id: string;
}

export interface WorkoutSessionWithExercises extends WorkoutSession {
  exercises: WorkoutExerciseWithSets[];
  personalRecords?: PersonalRecord[];
  _count?: { personalRecords: number };
}

export interface WorkoutExerciseWithSets extends WorkoutExercise {
  exercise: Pick<Exercise, "id" | "name" | "primaryMuscle" | "category">;
  sets: Set[];
}

export interface ExerciseSearchResult {
  id: string;
  name: string;
  nameIt?: string | null;
  aliases: string[];
  category: string;
  muscleGroups: string[];
  primaryMuscle: string | null;
  equipment: string[];
  difficulty: number;
  isCustom: boolean;
  /** Cosa si misura: peso × ripetizioni, metri + tempo… (lib/tracking) */
  trackingType?: string;
}

export interface AnalyticsOverview {
  thisWeek: { volume: number; workouts: number; gymWorkouts?: number; runs?: number; runDistance?: number };
  lastWeek: { volume: number; workouts: number };
  total: { volume: number; workouts: number };
  volumeChange: number;
  streak: number;
  longestStreak: number;
  /** obiettivo settimanale: avanzamento e settimane di fila */
  goal?: import("@/lib/weekly-goal").WeeklyGoalSummary;
}

export interface HeatmapData {
  [date: string]: {
    volume: number;
    count: number;
    duration: number;
  };
}

export interface ActiveSession {
  id: string;
  startedAt: Date;
  exercises: ActiveExercise[];
  programDayId?: string;
  programDayName?: string;
}

export interface ActiveExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  exerciseNameIt?: string | null;
  /** Cosa si misura (lib/tracking); assente = peso × ripetizioni */
  trackingType?: TrackingType;
  orderIndex: number;
  restTimerSeconds: number;
  fromPlan?: boolean;
  targetSets?: number;
  targetRepsMin?: number;
  targetRepsMax?: number;
  /** Obiettivo per serie degli esercizi a distanza, tempo o calorie */
  targetDistance?: number;
  targetDuration?: number;
  targetCalories?: number;
  /** Nota dell'esercizio: dal piano o dall'ultima volta, modificabile in allenamento */
  notes?: string;
  /** Serie di lavoro dell'ultima volta che hai fatto l'esercizio */
  lastSets?: LoggedSet[];
  /** Data di quelle serie (ISO) */
  lastDate?: string;
  /** true se vengono dall'ultima volta che hai fatto lo stesso giorno del piano */
  lastSameDay?: boolean;
  /** Proposta di progressione rispetto all'ultima volta (doppia progressione) */
  progression?: { kind: "up" | "reps"; text: string };
  /** In superset con questo esercizio (id della sessione): serie alternate */
  supersetWith?: string;
  sets: ActiveSet[];
}

export interface ActiveSet {
  id?: string;
  setNumber: number;
  /** Valori solo proposti (copiati dalla serie precedente), non ancora inseriti dall'utente */
  prefilled?: boolean;
  type: "WARMUP" | "WORKING" | "DROPSET" | "FAILURE" | "MYOREP";
  weight?: number;
  reps?: number;
  rpe?: number;
  tempo?: string;
  /** metri */
  distance?: number;
  /** secondi */
  duration?: number;
  calories?: number;
  completed: boolean;
  /** Quando è stata spuntata (ISO): serve a capire se l'allenamento è stato dimenticato aperto */
  completedAt?: string;
}

/** Esercizio programmato in un giorno del piano */
export interface PlanExercise {
  exerciseId: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  restSeconds?: number;
  notes?: string | null;
  targetDistance?: number | null;
  targetDuration?: number | null;
  targetCalories?: number | null;
  exercise: { id: string; name: string; nameIt?: string | null; primaryMuscle: string | null; trackingType?: string } | null;
}

/** Giorno del piano di allenamento */
export interface PlanDay {
  id: string;
  name: string;
  dayIndex: number;
  workoutType: string;
  exercises: PlanExercise[];
  /** Allenamento di corsa del giorno (RunWorkout), se c'è */
  run?: unknown;
  /** Ultima corsa fatta per questo giorno (solo nel dettaglio del piano) */
  lastRun?: LastRunResult | null;
}

export interface LastRunResult {
  date: string;
  distance: number;
  movingTime: number;
  outcome: "done" | "partial";
  paceSecPerKm: number | null;
  paceVsTarget: "faster" | "inside" | "slower" | null;
}

/** Risposta di GET /api/programs/active */
export interface ActiveProgramResponse {
  programId: string;
  currentDay: number;
  totalDays: number;
  weekProgress: number;
  suggestedDayIndex: number;
  program: { name: string; durationWeeks: number; frequency: number };
  days: PlanDay[];
  todayDay: PlanDay | null;
}

/** Giorno di una preparazione: come un giorno del piano, con la data in cui è stato fatto */
export interface PrepDay extends PlanDay {
  exercises: (PlanExercise & { id: string; orderIndex: number; rpe: number | null; restSeconds: number })[];
  /** Data locale "yyyy-MM-dd" della prima seduta completata; null se ancora da fare */
  doneOn: string | null;
}

/** Risposta di GET /api/prep/[kind] */
export interface PrepResponse {
  kind: string;
  programId: string;
  currentDay: number;
  startedAt: string;
  /** "yyyy-MM-dd" */
  raceDate: string | null;
  /** Oggi, data locale "yyyy-MM-dd" */
  today: string;
  /** Oggi come giorno della settimana ISO (1 lunedì … 7 domenica) */
  todayWeekday: number;
  /** Giorno previsto per ogni seduta della settimana tipo; vuoto = senza giorni fissi */
  weekdays: number[];
  program: { name: string; description: string | null; frequency: number; durationWeeks: number };
  nextDayIndex: number | null;
  week: number;
  completed: boolean;
  phase: { name: string; deload: boolean } | null;
  days: PrepDay[];
}

/** Allenamento ancora aperto sul server (GET /api/sessions/active) */
export interface ServerActiveSession {
  id: string;
  startedAt: string;
  programDayId: string | null;
  /** Bozza salvata durante l'allenamento (vedi lib/session-draft) */
  draft?: unknown;
  workoutType: string;
  exercises: {
    id: string;
    exerciseId: string;
    orderIndex: number;
    restTimerSeconds: number;
    exercise: { id: string; name: string; nameIt: string | null; trackingType?: string };
    sets: {
      setNumber: number;
      type: string;
      weight: number | null;
      reps: number | null;
      rpe: number | null;
      distance?: number | null;
      duration?: number | null;
      calories?: number | null;
    }[];
  }[];
}

/** Risposta di GET /api/analytics?type=weekly */
export interface WeeklyAnalytics {
  weeks: {
    weekStart: string;
    label: string;
    /** Volume Load: peso × ripetizioni */
    tonnage: number;
    /** Serie di lavoro totali (escluse le warm-up) */
    workingSets: number;
    sessions: number;
    effectiveSetsByMuscle: Record<string, number>;
    directSetsByMuscle: Record<string, number>;
  }[];
  /** Allenamenti a settimana, sulle settimane in cui ti sei allenato */
  trainingFrequency: number;
  weeklyAverageWorkingSets: number;
}

/** Esercizio di un giorno del piano, completo di tutti i parametri */
export interface ProgramDetailExercise extends Omit<PlanExercise, "exercise"> {
  id: string;
  exercise:
    | (NonNullable<PlanExercise["exercise"]> & { muscleGroups?: string[]; muscleContributions?: unknown })
    | null;
  orderIndex: number;
  restSeconds: number;
  rpe: number | null;
}

/** Risposta di GET /api/programs/[id] */
export interface ProgramDetail {
  id: string;
  name: string;
  description: string | null;
  frequency: number;
  durationWeeks: number;
  splitType: string;
  isActive: boolean;
  /** Tipo di preparazione (es. "hyrox") se il piano è usato come tale */
  prepKind?: string | null;
  /** Link pubblico di sola lettura, se condiviso */
  shareToken?: string | null;
  days: (Omit<PlanDay, "exercises"> & { exercises: ProgramDetailExercise[] })[];
}

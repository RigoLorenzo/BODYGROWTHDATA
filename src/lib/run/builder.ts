import type { RunKind, RunSegment, RunWorkout } from "@/lib/run-workout";

/**
 * Costruttore dell'allenamento di corsa: poche scelte (tipo, quanto, a che
 * passo) diventano un RunWorkout completo di riscaldamento e defaticamento.
 * Modulo puro, i passi sono in secondi al km.
 */

export type BuilderKind = Exclude<RunKind, "RACE">;
export const BUILDER_KINDS: BuilderKind[] = ["EASY", "LONG", "TEMPO", "INTERVALS", "FARTLEK", "RECOVERY"];

export const KIND_HINTS: Record<BuilderKind, string> = {
  EASY: "Passo comodo, si parla",
  LONG: "L'uscita lunga della settimana",
  TEMPO: "Tratto a ritmo sostenuto",
  INTERVALS: "Frazioni veloci con recupero",
  FARTLEK: "Cambi di ritmo a tempo",
  RECOVERY: "Molto lenta, per scaricare",
};

export interface BuilderState {
  kind: BuilderKind;
  /** Corsa continua: a distanza o a tempo */
  by: "distance" | "time";
  distanceKm: number;
  durationMin: number;
  /** Passo obiettivo (null: libero) */
  pace: number | null;
  /** Riscaldamento e defaticamento (ritmo, ripetute, fartlek) */
  warmup: boolean;
  reps: number;
  repDistanceM: number;
  /** secondi di recupero tra le ripetute */
  recoveryS: number;
  /** fartlek: secondi veloci e lenti */
  fastS: number;
  slowS: number;
}

const PACE_MIN = 150;
const PACE_MAX = 900;
const PACE_TOLERANCE = 5;

export const clampPace = (pace: number) => Math.min(PACE_MAX, Math.max(PACE_MIN, Math.round(pace)));
const range = (pace: number) => ({ min: clampPace(pace - PACE_TOLERANCE), max: clampPace(pace + PACE_TOLERANCE) });

/** Passo di partenza per tipo, dal passo delle corse facili recenti */
export function defaultPace(kind: BuilderKind, easyPace: number): number {
  const offset: Record<BuilderKind, number> = { EASY: 0, LONG: 10, TEMPO: -45, INTERVALS: -75, FARTLEK: -60, RECOVERY: 30 };
  return clampPace(easyPace + offset[kind]);
}

export function defaultState(kind: BuilderKind, easyPace = 360): BuilderState {
  const base: BuilderState = {
    kind,
    by: "distance",
    distanceKm: 8,
    durationMin: 45,
    pace: defaultPace(kind, easyPace),
    warmup: true,
    reps: 6,
    repDistanceM: 800,
    recoveryS: 120,
    fastS: 60,
    slowS: 60,
  };
  switch (kind) {
    case "LONG":
      return { ...base, distanceKm: 16 };
    case "TEMPO":
      return { ...base, distanceKm: 5 };
    case "RECOVERY":
      return { ...base, by: "time", durationMin: 30 };
    case "FARTLEK":
      return { ...base, reps: 10 };
    default:
      return base;
  }
}

const WARMUP_S = { TEMPO: 600, INTERVALS: 900, FARTLEK: 600 } as const;
const COOLDOWN_S = 600;

function withWarmup(state: BuilderState, main: RunSegment[]): RunSegment[] {
  if (!state.warmup) return main;
  const warm = WARMUP_S[state.kind as keyof typeof WARMUP_S] ?? 600;
  return [{ type: "WARMUP", repeat: 1, durationS: warm }, ...main, { type: "COOLDOWN", repeat: 1, durationS: COOLDOWN_S }];
}

export function buildWorkout(state: BuilderState): RunWorkout {
  const pace = state.pace != null ? range(state.pace) : null;
  const continuous = state.by === "distance" ? { distanceKm: state.distanceKm } : { durationMin: state.durationMin };
  switch (state.kind) {
    case "TEMPO": {
      const work: RunSegment =
        state.by === "distance"
          ? { type: "WORK", repeat: 1, distanceM: state.distanceKm * 1000, pace }
          : { type: "WORK", repeat: 1, durationS: state.durationMin * 60, pace };
      return { kind: "TEMPO", segments: withWarmup(state, [work]) };
    }
    case "INTERVALS":
      return {
        kind: "INTERVALS",
        segments: withWarmup(state, [
          { type: "WORK", repeat: state.reps, distanceM: state.repDistanceM, pace },
          { type: "RECOVERY", repeat: state.reps, durationS: state.recoveryS, note: "corsa lenta" },
        ]),
      };
    case "FARTLEK":
      return {
        kind: "FARTLEK",
        segments: withWarmup(state, [
          { type: "WORK", repeat: state.reps, durationS: state.fastS, pace },
          { type: "RECOVERY", repeat: state.reps, durationS: state.slowS, note: "corsa lenta" },
        ]),
      };
    default:
      return { kind: state.kind, ...continuous, pace, segments: [] };
  }
}

/** Stima di distanza e tempo totali (i tratti senza passo valgono al passo facile) */
export function estimateWorkout(workout: RunWorkout, easyPace = 360): { meters: number; seconds: number } {
  const mid = (p?: { min: number; max: number } | null) => (p ? (p.min + p.max) / 2 : easyPace);
  if (workout.segments.length === 0) {
    const pace = mid(workout.pace);
    if (workout.distanceKm) return { meters: workout.distanceKm * 1000, seconds: workout.distanceKm * pace };
    const seconds = (workout.durationMin ?? 0) * 60;
    return { meters: (seconds / pace) * 1000, seconds };
  }
  let meters = 0;
  let seconds = 0;
  for (const s of workout.segments) {
    const pace = mid(s.pace);
    const segSeconds = s.durationS ?? ((s.distanceM ?? 0) / 1000) * pace;
    const segMeters = s.distanceM ?? (segSeconds / pace) * 1000;
    meters += segMeters * s.repeat;
    seconds += segSeconds * s.repeat;
  }
  return { meters, seconds };
}

/** Passo medio delle corse facili: mediana delle corse recenti, 6'00" se non ce ne sono */
export function easyPaceFrom(runs: { distance: number; movingTime: number }[]): number {
  const paces = runs
    .filter((r) => r.distance >= 2000 && r.movingTime > 0)
    .map((r) => r.movingTime / (r.distance / 1000))
    .filter((p) => p >= PACE_MIN && p <= PACE_MAX)
    .sort((a, b) => a - b);
  if (paces.length === 0) return 360;
  // Le corse facili sono le più lente: si prende il 60° percentile
  return clampPace(paces[Math.min(paces.length - 1, Math.floor(paces.length * 0.6))]);
}

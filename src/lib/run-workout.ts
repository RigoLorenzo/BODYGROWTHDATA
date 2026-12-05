import { z } from "zod";

/**
 * Allenamento di corsa dentro un giorno del piano: tipo di uscita, distanza o
 * durata, passo obiettivo e segmenti (riscaldamento, ripetute, recuperi,
 * defaticamento). Modulo puro: schema, testo da mostrare, esito della corsa.
 * Il passo è sempre in secondi al km.
 */

export const RUN_KINDS = ["EASY", "LONG", "TEMPO", "INTERVALS", "FARTLEK", "RECOVERY", "RACE"] as const;
export const SEGMENT_TYPES = ["WARMUP", "WORK", "RECOVERY", "COOLDOWN"] as const;
export type RunKind = (typeof RUN_KINDS)[number];

export const RUN_KIND_LABELS: Record<RunKind, string> = {
  EASY: "Corsa facile",
  LONG: "Lungo",
  TEMPO: "Ritmo",
  INTERVALS: "Ripetute",
  FARTLEK: "Fartlek",
  RECOVERY: "Rigenerante",
  RACE: "Gara",
};

const paceRange = z
  .object({ min: z.number().int().min(150).max(900), max: z.number().int().min(150).max(900) })
  .refine((p) => p.max >= p.min, { message: "max deve essere ≥ min (secondi al km)" });

export const runSegmentSchema = z
  .object({
    type: z.enum(SEGMENT_TYPES),
    /** Volte che si ripete il segmento (es. 6 × 800 m) */
    repeat: z.number().int().min(1).max(30).default(1),
    distanceM: z.number().positive().max(50_000).nullish(),
    durationS: z.number().int().positive().max(18_000).nullish(),
    pace: paceRange.nullish(),
    note: z.string().trim().max(120).nullish(),
  })
  .refine((s) => s.distanceM != null || s.durationS != null, { message: "Ogni segmento ha una distanza o una durata" });

export const runWorkoutSchema = z
  .object({
    kind: z.enum(RUN_KINDS),
    /** Totale previsto dell'uscita */
    distanceKm: z.number().positive().max(100).nullish(),
    durationMin: z.number().int().positive().max(600).nullish(),
    /** Passo dell'uscita intera (per le ripetute vale quello dei segmenti) */
    pace: paceRange.nullish(),
    segments: z.array(runSegmentSchema).max(20).default([]),
    notes: z.string().trim().max(300).nullish(),
  })
  .refine((w) => w.distanceKm != null || w.durationMin != null || w.segments.length > 0, {
    message: "Indica distanza, durata o segmenti",
  });

export type RunSegment = z.infer<typeof runSegmentSchema>;
export type RunWorkout = z.infer<typeof runWorkoutSchema>;

/** Dal JSON salvato: null se assente o non valido (mai fidarsi del contenuto) */
export function parseRunWorkout(value: unknown): RunWorkout | null {
  if (value == null) return null;
  const parsed = runWorkoutSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** 305 → 5'05" */
export function formatPace(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}'${String(s % 60).padStart(2, "0")}"`;
}

export function formatPaceRange(pace: { min: number; max: number }): string {
  return pace.min === pace.max ? `${formatPace(pace.min)}/km` : `${formatPace(pace.min)}-${formatPace(pace.max)}/km`;
}

function formatDistance(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1).replace(".", ",")} km`;
  }
  return `${Math.round(meters)} m`;
}

function formatDuration(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  if (!min) return `${sec}"`;
  return sec ? `${min}'${String(sec).padStart(2, "0")}"` : `${min}'`;
}

const SEGMENT_LABELS: Record<RunSegment["type"], string> = {
  WARMUP: "Riscaldamento",
  WORK: "",
  RECOVERY: "Recupero",
  COOLDOWN: "Defaticamento",
};

/** "6 × 800 m a 4'25"-4'35"/km", "Riscaldamento 15'" */
export function describeSegment(segment: RunSegment): string {
  const size = segment.distanceM != null ? formatDistance(segment.distanceM) : formatDuration(segment.durationS!);
  const head = segment.repeat > 1 ? `${segment.repeat} × ${size}` : size;
  const label = SEGMENT_LABELS[segment.type];
  const pace = segment.pace ? ` a ${formatPaceRange(segment.pace)}` : "";
  const note = segment.note ? ` (${segment.note})` : "";
  return `${label ? `${label} ` : ""}${head}${pace}${note}`;
}

/** Riga breve per Home e Piano: "Ripetute · 9 km · 6 × 800 m a 4'30"/km" */
export function summarizeRunWorkout(workout: RunWorkout): string {
  const parts: string[] = [RUN_KIND_LABELS[workout.kind]];
  if (workout.distanceKm) parts.push(formatDistance(workout.distanceKm * 1000));
  else if (workout.durationMin) parts.push(formatDuration(workout.durationMin * 60));
  const main = workout.segments.find((s) => s.type === "WORK");
  if (main) parts.push(describeSegment(main));
  else if (workout.pace) parts.push(formatPaceRange(workout.pace));
  return parts.join(" · ");
}

export type RunOutcome = "done" | "partial";

export interface RunResult {
  outcome: RunOutcome;
  /** Passo medio della corsa e confronto col passo previsto (null se non c'è) */
  paceSecPerKm: number | null;
  paceVsTarget: "faster" | "inside" | "slower" | null;
}

/** Totale previsto in metri: distanza dichiarata, altrimenti somma dei segmenti a distanza */
export function plannedMeters(workout: RunWorkout): number | null {
  if (workout.distanceKm) return workout.distanceKm * 1000;
  const fromSegments = workout.segments.reduce((sum, s) => sum + (s.distanceM ?? 0) * s.repeat, 0);
  return fromSegments > 0 ? fromSegments : null;
}

/** Totale previsto in secondi: durata dichiarata, altrimenti somma dei segmenti a tempo */
export function plannedSeconds(workout: RunWorkout): number | null {
  if (workout.durationMin) return workout.durationMin * 60;
  const fromSegments = workout.segments.reduce((sum, s) => sum + (s.durationS ?? 0) * s.repeat, 0);
  return fromSegments > 0 ? fromSegments : null;
}

/** Quanto la corsa fatta corrisponde a quella prevista: fatta se copre almeno l'80% */
export function evaluateRun(workout: RunWorkout, run: { distance: number; movingTime: number }): RunResult {
  const meters = plannedMeters(workout);
  const seconds = plannedSeconds(workout);
  const coverage = meters ? run.distance / meters : seconds ? run.movingTime / seconds : 1;
  const pace = run.distance > 0 ? run.movingTime / (run.distance / 1000) : null;
  // Per le ripetute il passo medio non è confrontabile con quello delle frazioni
  const target = workout.kind === "INTERVALS" || workout.kind === "FARTLEK" ? null : workout.pace ?? null;
  const tolerance = 5;
  const paceVsTarget =
    pace == null || !target ? null : pace < target.min - tolerance ? "faster" : pace > target.max + tolerance ? "slower" : "inside";
  return { outcome: coverage >= 0.8 ? "done" : "partial", paceSecPerKm: pace, paceVsTarget };
}

const RUNNING_SPORTS = /run/i;

/** Una corsa importata si può abbinare a un giorno di corsa? (non bici, nuoto, camminata) */
export const isRunningSport = (sportType: string | null | undefined) => RUNNING_SPORTS.test(sportType ?? "Run");

/** Il giorno è solo corsa: nessun esercizio di palestra (quelli ibridi si registrano a mano) */
export const isPureRunDay = (day: { exercises: unknown[]; run: unknown }) => day.exercises.length === 0 && parseRunWorkout(day.run) != null;

import { nextLoad, type LoggedSet } from "./progression";
import { isSetLogged, targetMetrics, trackingOf, type SetMetrics } from "./tracking";
import type { ActiveExercise, ActiveSet } from "@/types";

export type ExerciseHistory = Record<
  string,
  {
    date: string;
    sets: LoggedSet[];
    /** true se viene dall'ultima volta che hai fatto lo stesso giorno del piano */
    sameDay?: boolean;
    /** nota dell'esercizio quella volta */
    notes?: string | null;
  }
>;

export interface ExerciseSeed {
  id: string;
  exerciseId: string;
  exerciseName: string;
  exerciseNameIt?: string | null;
  /** Cosa si misura (default peso × ripetizioni) */
  trackingType?: string | null;
  orderIndex: number;
  restSeconds?: number;
  sets?: number;
  repsMin?: number;
  repsMax?: number;
  targetDistance?: number | null;
  targetDuration?: number | null;
  targetCalories?: number | null;
  notes?: string;
  fromPlan?: boolean;
}

/**
 * Ultima esecuzione degli esercizi, preferendo lo stesso giorno del piano;
 * in caso di errore si parte senza storico.
 */
export async function fetchExerciseHistory(ids: string[], programDayId?: string): Promise<ExerciseHistory> {
  if (!ids.length) return {};
  const params = new URLSearchParams({ ids: ids.join(",") });
  if (programDayId) params.set("day", programDayId);
  try {
    const res = await fetch(`/api/exercises/history?${params}`);
    return res.ok ? await res.json() : {};
  } catch {
    return {};
  }
}

/** Solo i valori presenti, senza null: è il formato delle serie in allenamento */
function proposalValues(s: SetMetrics): Pick<ActiveSet, "weight" | "reps" | "distance" | "duration" | "calories"> {
  const out: Pick<ActiveSet, "weight" | "reps" | "distance" | "duration" | "calories"> = {};
  for (const key of ["weight", "reps", "distance", "duration", "calories"] as const) {
    const v = s[key];
    if (v != null) out[key] = v;
  }
  return out;
}

/**
 * Esercizio pronto per l'allenamento: le serie sono già compilate con i
 * numeri dell'ultima volta, serie per serie, in grigio finché non le
 * confermi. Con un obiettivo di ripetizioni del piano si applica la doppia
 * progressione (nextLoad): peso più alto se l'ultima volta hai chiuso tutto.
 * Resta una proposta: la cambi toccando.
 */
export function buildActiveExercise(seed: ExerciseSeed, history?: ExerciseHistory[string]): ActiveExercise {
  const trackingType = trackingOf(seed.trackingType);
  const last = history?.sets ?? [];
  const count = Math.max(1, seed.sets ?? last.length ?? 1);
  // Peso × ripetizioni: solo le serie con entrambi (come sempre); gli altri tipi secondo i loro campi
  const logged = last.filter((s) =>
    trackingType === "WEIGHT_REPS" ? (s.weight ?? 0) > 0 && (s.reps ?? 0) > 0 : isSetLogged(trackingType, s)
  );
  // Senza storico, l'obiettivo del piano (es. 500 m) come proposta
  const target = targetMetrics(trackingType, seed);

  const tip = trackingType === "WEIGHT_REPS" ? nextLoad(logged, { repsMin: seed.repsMin, repsMax: seed.repsMax }) : null;
  const top = logged.length ? Math.max(...logged.map((s) => s.weight ?? 0)) : 0;

  const sets: ActiveSet[] = Array.from({ length: count }, (_, i) => {
    // Oltre le serie dell'ultima volta si ripete l'ultima
    const previous: SetMetrics | null = logged.length ? logged[Math.min(i, logged.length - 1)] : target;
    // Si sale di peso solo sulle serie che erano al peso più alto
    const proposal =
      tip?.kind === "up" && previous && previous.weight === top ? { ...previous, weight: tip.weight, reps: tip.reps } : previous;
    return {
      setNumber: i + 1,
      type: "WORKING",
      completed: false,
      ...(proposal ? { ...proposalValues(proposal), prefilled: true } : {}),
    };
  });

  return {
    id: seed.id,
    exerciseId: seed.exerciseId,
    exerciseName: seed.exerciseName,
    exerciseNameIt: seed.exerciseNameIt ?? null,
    ...(trackingType !== "WEIGHT_REPS" ? { trackingType } : {}),
    orderIndex: seed.orderIndex,
    restTimerSeconds: seed.restSeconds ?? 90,
    fromPlan: seed.fromPlan,
    targetSets: seed.sets,
    targetRepsMin: seed.repsMin,
    targetRepsMax: seed.repsMax,
    ...(seed.targetDistance ? { targetDistance: seed.targetDistance } : {}),
    ...(seed.targetDuration ? { targetDuration: seed.targetDuration } : {}),
    ...(seed.targetCalories ? { targetCalories: seed.targetCalories } : {}),
    // Senza nota del piano resta quella dell'ultima volta, finché non la cambi
    notes: seed.notes ?? history?.notes ?? undefined,
    lastSets: last.length ? last : undefined,
    lastDate: last.length ? history?.date : undefined,
    lastSameDay: last.length ? history?.sameDay : undefined,
    ...(tip ? { progression: { kind: tip.kind, text: tip.text } } : {}),
    sets,
  };
}

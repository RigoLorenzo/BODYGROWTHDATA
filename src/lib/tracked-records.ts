/**
 * Record degli esercizi che non sono peso × ripetizioni.
 * - metri + tempo: il miglior tempo su distanze fisse (500 m, 1000 m…) e la distanza più lunga;
 * - calorie + tempo: le calorie più alte in una serie;
 * - kg + metri (slitta, trasporti): il peso più alto;
 * - solo tempo (plank): la durata più lunga.
 * Tutti i valori sono "più alto è meglio": il tempo su distanza si salva come velocità (m/s).
 */
import { formatDistance, formatDuration, type SetMetrics, type TrackingType } from "./tracking";

export type TrackedRecordType = "SPEED" | "DISTANCE" | "CALORIES" | "ENDURANCE" | "WEIGHT";

export interface RecordCheck {
  recordType: TrackedRecordType;
  value: number;
  distance?: number;
  duration?: number;
  weight?: number;
}

/** Distanze su cui ha senso un miglior tempo (vogatore e SkiErg: 500, 1000, 2000 m) */
export const STANDARD_DISTANCES = [100, 250, 500, 1000, 2000, 5000, 10000];

const positive = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;

function best<T>(items: T[], score: (item: T) => number): T | null {
  let top: T | null = null;
  for (const item of items) if (top == null || score(item) > score(top)) top = item;
  return top;
}

/** Controlli da fare a fine seduta per un esercizio (solo i tipi non di forza) */
export function trackedRecordChecks(type: TrackingType, sets: SetMetrics[]): RecordCheck[] {
  const checks: RecordCheck[] = [];
  switch (type) {
    case "DISTANCE_TIME": {
      for (const distance of STANDARD_DISTANCES) {
        const fastest = best(
          sets.filter((s) => s.distance === distance && positive(s.duration)),
          (s) => -(s.duration as number)
        );
        if (fastest) {
          checks.push({ recordType: "SPEED", value: round(distance / fastest.duration!, 4), distance, duration: fastest.duration! });
        }
      }
      const longest = best(sets.filter((s) => positive(s.distance)), (s) => s.distance!);
      if (longest) checks.push({ recordType: "DISTANCE", value: longest.distance!, distance: longest.distance!, duration: longest.duration ?? undefined });
      break;
    }
    case "CALORIES_TIME": {
      const top = best(sets.filter((s) => positive(s.calories)), (s) => s.calories!);
      if (top) checks.push({ recordType: "CALORIES", value: top.calories!, duration: top.duration ?? undefined });
      break;
    }
    case "WEIGHT_DISTANCE": {
      const top = best(sets.filter((s) => positive(s.weight) && positive(s.distance)), (s) => s.weight!);
      if (top) checks.push({ recordType: "WEIGHT", value: top.weight!, weight: top.weight!, distance: top.distance! });
      break;
    }
    case "TIME": {
      const top = best(sets.filter((s) => positive(s.duration)), (s) => s.duration!);
      if (top) checks.push({ recordType: "ENDURANCE", value: top.duration!, duration: top.duration! });
      break;
    }
  }
  return checks;
}

const round = (n: number, decimals: number) => Math.round(n * 10 ** decimals) / 10 ** decimals;

export interface RecordLike {
  recordType: string;
  value: number;
  distance?: number | null;
  duration?: number | null;
  weight?: number | null;
}

/** Il record da confrontare: per il tempo su distanza conta anche la distanza */
export const recordKey = (r: Pick<RecordLike, "recordType" | "distance">) =>
  r.recordType === "SPEED" ? `SPEED-${r.distance ?? 0}` : r.recordType;

/** Etichetta e valore per le liste: "1.000 m" → "3:45", "Distanza max" → "2.000 m" */
export function formatTrackedRecord(r: RecordLike): { label: string; value: string } | null {
  switch (r.recordType) {
    case "SPEED":
      if (!r.distance) return null;
      return { label: `Miglior tempo ${formatDistance(r.distance)}`, value: formatDuration(r.duration ?? r.distance / r.value) };
    case "DISTANCE":
      return { label: "Distanza max", value: formatDistance(r.value) };
    case "CALORIES":
      return { label: "Calorie max", value: `${Math.round(r.value)} kcal` };
    case "ENDURANCE":
      return { label: "Tempo max", value: formatDuration(r.value) };
    default:
      return null;
  }
}

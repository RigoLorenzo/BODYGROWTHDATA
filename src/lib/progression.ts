import { formatSetCompact, isSetLogged, type TrackingType } from "./tracking";

/** Serie registrate l'ultima volta che hai fatto un esercizio */
export interface LoggedSet {
  weight: number | null;
  reps: number | null;
  /** metri, secondi, calorie: esercizi non a peso × ripetizioni */
  distance?: number | null;
  duration?: number | null;
  calories?: number | null;
}

const isLogged = (s: LoggedSet): s is { weight: number; reps: number } =>
  typeof s.weight === "number" && s.weight > 0 && typeof s.reps === "number" && s.reps > 0;

/** "80×6 · 80×6 · 77,5×8"; per gli altri tipi "500 m 1:45 · 500 m 1:47" */
export const formatLoggedSets = (sets: LoggedSet[], type: TrackingType = "WEIGHT_REPS"): string =>
  type === "WEIGHT_REPS"
    ? sets
        .filter(isLogged)
        .map((s) => `${String(s.weight).replace(".", ",")}×${s.reps}`)
        .join(" · ")
    : sets
        .filter((s) => isSetLogged(type, s))
        .map((s) => formatSetCompact(type, s))
        .join(" · ");

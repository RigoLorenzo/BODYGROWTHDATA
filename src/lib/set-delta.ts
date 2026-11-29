/**
 * Confronto di una serie con la stessa serie dell'ultima volta, secondo cosa
 * si misura nell'esercizio:
 * - peso × ripetizioni: il volume (meno peso ma più ripetizioni non è per forza un calo);
 * - solo ripetizioni: le ripetizioni;
 * - metri + tempo: a parità di metri il tempo, a parità di tempo i metri, altrimenti il passo;
 * - calorie + tempo: come sopra con le calorie;
 * - kg + metri: a parità di metri il peso, a parità di peso i metri;
 * - solo tempo: il tempo (più a lungo è meglio, come nel plank).
 */
import { pace, type SetMetrics, type TrackingType } from "./tracking";

export type SetDeltaKind = "volume" | "reps" | "weight" | "time" | "distance" | "pace" | "calories" | "calorieRate";

export interface SetDelta {
  kind: SetDeltaKind;
  /** oggi meno l'ultima volta, nell'unità del tipo (kg, ripetizioni, secondi, metri, s/500 m, cal) */
  diff: number;
  /** true se va meglio, false se va peggio, null se uguale */
  better: boolean | null;
}

const positive = (n: number | null | undefined): n is number => typeof n === "number" && Number.isFinite(n) && n > 0;
const round = (n: number) => Math.round(n * 100) / 100;

function delta(kind: SetDeltaKind, diff: number, lowerIsBetter = false): SetDelta {
  const d = round(diff);
  return { kind, diff: d, better: d === 0 ? null : lowerIsBetter ? d < 0 : d > 0 };
}

function strength(previous: SetMetrics, current: SetMetrics): SetDelta | null {
  const weighted = positive(previous.weight) && positive(current.weight);
  const withReps = positive(previous.reps) && positive(current.reps);
  if (weighted && withReps) return delta("volume", current.weight! * current.reps! - previous.weight! * previous.reps!);
  if (withReps && !positive(previous.weight) && !positive(current.weight)) return delta("reps", current.reps! - previous.reps!);
  if (weighted) return delta("weight", current.weight! - previous.weight!);
  return null;
}

/** Quantità (metri o calorie) + tempo: si confronta ciò che è cambiato */
function amountAndTime(
  kind: "distance" | "calories",
  prevAmount: number | null | undefined,
  amount: number | null | undefined,
  prevTime: number | null | undefined,
  time: number | null | undefined,
  base: number
): SetDelta | null {
  const amounts = positive(prevAmount) && positive(amount);
  const times = positive(prevTime) && positive(time);
  if (amounts && times) {
    if (amount === prevAmount) return delta("time", time! - prevTime!, true);
    if (time === prevTime) return delta(kind, amount! - prevAmount!);
    // Quantità e tempo diversi: il ritmo. Metri: secondi ogni `base` metri (meno è meglio);
    // calorie: calorie al minuto (più è meglio)
    if (kind === "calories") return delta("calorieRate", (amount! / time! - prevAmount! / prevTime!) * 60);
    return delta("pace", pace(amount, time, base)! - pace(prevAmount, prevTime, base)!, true);
  }
  if (amounts) return delta(kind, amount! - prevAmount!);
  return null;
}

/** `paceBase`: metri del passo (500 per vogatore e SkiErg, 1000 per il resto) */
export function setDelta(
  previous: SetMetrics,
  current: SetMetrics,
  type: TrackingType = "WEIGHT_REPS",
  paceBase = 500
): SetDelta | null {
  switch (type) {
    case "WEIGHT_REPS":
    case "REPS":
      return strength(previous, current);
    case "DISTANCE_TIME":
      return amountAndTime("distance", previous.distance, current.distance, previous.duration, current.duration, paceBase);
    case "CALORIES_TIME":
      return amountAndTime("calories", previous.calories, current.calories, previous.duration, current.duration, paceBase);
    case "WEIGHT_DISTANCE": {
      const distances = positive(previous.distance) && positive(current.distance);
      const weights = positive(previous.weight) && positive(current.weight);
      if (distances && weights && current.distance === previous.distance) return delta("weight", current.weight! - previous.weight!);
      if (distances && (!weights || current.weight === previous.weight)) return delta("distance", current.distance! - previous.distance!);
      if (weights) return delta("weight", current.weight! - previous.weight!);
      return null;
    }
    case "TIME":
      return positive(previous.duration) && positive(current.duration) ? delta("time", current.duration! - previous.duration!) : null;
  }
}

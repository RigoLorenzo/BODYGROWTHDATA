/**
 * Corsa dentro un allenamento in palestra (seduta ibrida, Hyrox): i metri di
 * corsa registrati come serie diventano anche una corsa vera, che finisce
 * con le altre corse. Modulo puro: quali esercizi sono corsa e quanto vale.
 */

/** Esercizi del catalogo che sono corsa (nome inglese del catalogo) */
const RUNNING_EXERCISES: Record<string, string> = {
  "Running (Outdoor)": "Run",
  "Treadmill Run": "TreadmillRun",
  "Interval Sprints": "Run",
  "Hill Sprints": "Run",
};

export const runningSportOf = (exerciseName: string): string | null => RUNNING_EXERCISES[exerciseName] ?? null;

export interface RunSetLike {
  distance: number | null;
  duration: number | null;
}

export interface SessionRunTotals {
  /** metri */
  distance: number;
  /** secondi */
  movingTime: number;
  sportType: string;
}

/**
 * Somma delle serie di corsa della seduta. Contano solo le serie con metri e
 * tempo: senza tempo non c'è passo e la corsa non sarebbe confrontabile.
 * Corsa all'aperto e tapis roulant insieme valgono come corsa all'aperto.
 */
export function sessionRunTotals(exercises: { name: string; sets: RunSetLike[] }[]): SessionRunTotals | null {
  let distance = 0;
  let movingTime = 0;
  const sports = new Set<string>();
  for (const ex of exercises) {
    const sport = runningSportOf(ex.name);
    if (!sport) continue;
    for (const set of ex.sets) {
      if (!set.distance || !set.duration || set.distance <= 0 || set.duration <= 0) continue;
      distance += set.distance;
      movingTime += set.duration;
      sports.add(sport);
    }
  }
  if (distance <= 0) return null;
  const sportType = sports.size === 1 ? Array.from(sports)[0] : "Run";
  return { distance, movingTime, sportType };
}

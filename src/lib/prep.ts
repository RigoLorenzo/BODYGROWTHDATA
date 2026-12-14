/**
 * Preparazioni affiancate al piano attivo (es. Hyrox). Modulo puro: tipi,
 * settimana e fase a partire dai giorni completati, giorni alla gara.
 * Una preparazione è lineare: i giorni sono tutti diversi (settimana per
 * settimana) e si fanno in ordine; finita l'ultima è completata.
 */

export const PREP_KINDS = ["hyrox"] as const;
export type PrepKind = (typeof PREP_KINDS)[number];

export const isPrepKind = (value: unknown): value is PrepKind =>
  typeof value === "string" && (PREP_KINDS as readonly string[]).includes(value);

export const PREP_LABELS: Record<PrepKind, string> = { hyrox: "Hyrox" };

export interface PrepPhase {
  name: string;
  /** Settimana di scarico */
  deload: boolean;
}

/** Fasi della preparazione Hyrox in 12 settimane */
export function hyroxPhase(week: number): PrepPhase {
  if (week >= 12) return { name: "Scarico e gara", deload: true };
  if (week >= 9) return { name: "Picco", deload: false };
  if (week >= 5) return { name: "Costruzione", deload: week === 8 };
  return { name: "Base", deload: week === 4 };
}

export interface PrepProgress {
  /** Indice del prossimo giorno da fare; null a preparazione completata */
  nextDayIndex: number | null;
  /** Settimana in corso (1-based, al massimo l'ultima) */
  week: number;
  completed: boolean;
}

export function prepProgress(currentDay: number, dayCount: number, frequency: number, durationWeeks: number): PrepProgress {
  const completed = dayCount > 0 && currentDay >= dayCount;
  const done = Math.max(0, Math.min(currentDay, dayCount));
  const perWeek = Math.max(1, frequency);
  const week = Math.min(durationWeeks, Math.floor((completed ? done - 1 : done) / perWeek) + 1);
  return { nextDayIndex: completed || dayCount === 0 ? null : done, week: Math.max(1, week), completed };
}

/**
 * Completato il giorno `index`, il contatore va al giorno dopo. Si può fare
 * un giorno in anticipo (il contatore salta avanti) ma rifare un giorno già
 * fatto non fa tornare indietro.
 */
export function nextPrepDay(currentDay: number, dayCount: number, index: number): number {
  if (index < 0 || index >= dayCount) return currentDay;
  return Math.max(currentDay, index + 1);
}

/** Giorni di calendario da oggi alla gara (date "yyyy-MM-dd"); negativo se passata */
export function daysToRace(raceDate: string, today: string): number {
  const toUtc = (d: string) => {
    const [y, m, day] = d.split("-").map(Number);
    return Date.UTC(y, m - 1, day);
  };
  return Math.round((toUtc(raceDate) - toUtc(today)) / 86_400_000);
}

/** Sedute che contano come allenamento in palestra in una settimana tipo */
export function prepGymSessionsPerWeek(
  days: { exercises: unknown[] }[],
  frequency: number
): number {
  if (!days.length) return 0;
  const withExercises = days.filter((d) => d.exercises.length > 0).length;
  return Math.round((frequency * withExercises) / days.length);
}

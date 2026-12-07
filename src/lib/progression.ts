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

/**
 * Doppia progressione: chiuse tutte le serie al massimo delle ripetizioni del
 * piano, la volta dopo si sale di peso e si riparte dal minimo; dentro la
 * forbice si cerca una ripetizione in più; sotto il minimo si resta.
 */
export interface ProgressionTip {
  kind: "up" | "reps";
  /** Peso proposto per le serie al peso più alto */
  weight: number;
  /** Ripetizioni proposte con quel peso */
  reps: number;
  text: string;
}

/** Salto di carico: piccolo sui pesi leggeri (manubri, isolamento), 2,5 kg sopra i 40 */
export function loadIncrement(weight: number): number {
  if (weight < 10) return 1;
  if (weight < 40) return 2;
  return 2.5;
}

const kg = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")} kg`;

export function nextLoad(last: LoggedSet[], target: { repsMin?: number | null; repsMax?: number | null }): ProgressionTip | null {
  const sets = last.filter(isLogged);
  const repsMax = target.repsMax ?? null;
  if (!sets.length || !repsMax) return null;
  const repsMin = Math.min(target.repsMin ?? repsMax, repsMax);
  const top = Math.max(...sets.map((s) => s.weight));
  const topSets = sets.filter((s) => s.weight === top);

  if (topSets.every((s) => s.reps >= repsMax)) {
    const weight = Math.round((top + loadIncrement(top)) * 2) / 2;
    return { kind: "up", weight, reps: repsMin, text: `+${kg(weight - top)}: l'ultima volta hai chiuso ${topSets.length}×${repsMax} a ${kg(top)}` };
  }
  if (topSets.every((s) => s.reps >= repsMin)) {
    const reps = Math.min(repsMax, Math.min(...topSets.map((s) => s.reps)) + 1);
    return { kind: "reps", weight: top, reps, text: `Stesso peso, cerca ${reps} ripetizioni in ogni serie` };
  }
  return null;
}

export interface NextTimeItem {
  exercise: string;
  kind: ProgressionTip["kind"];
  /** "82,5 kg × 6" */
  target: string;
}

/** A fine seduta: cosa proporre la prossima volta, esercizio per esercizio (solo con obiettivo del piano) */
export function nextTimePlan(
  exercises: { name: string; sets: (LoggedSet & { type?: string })[]; repsMin?: number | null; repsMax?: number | null }[]
): NextTimeItem[] {
  return exercises.flatMap((ex) => {
    const tip = nextLoad(
      ex.sets.filter((s) => s.type !== "WARMUP"),
      { repsMin: ex.repsMin, repsMax: ex.repsMax }
    );
    return tip ? [{ exercise: ex.name, kind: tip.kind, target: `${kg(tip.weight)} × ${tip.reps}` }] : [];
  });
}

/**
 * Esercizi con almeno un record nella seduta. Un esercizio può battere più
 * record insieme (peso, 1RM, ripetizioni, volume): conta una volta, come nel riepilogo.
 */
export const recordExerciseCount = (records: { exerciseId: string }[]): number =>
  new Set(records.map((r) => r.exerciseId)).size;

/** Frase di chiusura della seduta, dai fatti (record e progressi) */
export function sessionVerdict(records: number, next: NextTimeItem[]): string {
  const ups = next.filter((n) => n.kind === "up").length;
  if (records > 0 && ups > 0) return `${records === 1 ? "Un record" : `${records} record`} e ${ups === 1 ? "un esercizio pronto" : `${ups} esercizi pronti`} a salire: ottima seduta.`;
  if (records > 0) return records === 1 ? "Nuovo record: giornata da ricordare." : `${records} record in una seduta: giornata da ricordare.`;
  if (ups > 0) return ups === 1 ? "Hai chiuso tutte le serie su un esercizio: la prossima volta si sale." : `Hai chiuso tutte le serie su ${ups} esercizi: la prossima volta si sale.`;
  if (next.length > 0) return "Stessi pesi la prossima volta, con qualche ripetizione in più.";
  return "Seduta registrata. La costanza è quella che fa la differenza.";
}

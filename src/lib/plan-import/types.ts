/**
 * Importazione di un piano da file: tipi condivisi tra server e interfaccia.
 * La bozza (PlanDraft) è ciò che l'AI ha letto, già collegato alla libreria;
 * le domande sono generate in codice da ciò che manca, mai lasciate al modello.
 */

export interface ExerciseOption {
  id: string;
  name: string;
  trackingType: string;
}

export interface DraftExercise {
  /** Nome come scritto nel file */
  originalName: string;
  /** Esercizio della libreria riconosciuto (null: nessuno) */
  exerciseId: string | null;
  exerciseName: string | null;
  /** true solo se il riconoscimento è sicuro: altrimenti si chiede conferma */
  confident: boolean;
  /** Alternative proposte all'utente */
  candidates: ExerciseOption[];
  /** Cosa si misura: dell'esercizio riconosciuto o quello suggerito per uno nuovo */
  trackingType: string;
  suggestedMuscle: string | null;
  sets: number | null;
  repsMin: number | null;
  repsMax: number | null;
  rpe: number | null;
  restSeconds: number | null;
  targetDistance: number | null;
  targetDuration: number | null;
  targetCalories: number | null;
  notes: string | null;
}

export interface DraftDay {
  name: string;
  workoutType: string;
  exercises: DraftExercise[];
}

export interface PlanDraft {
  planName: string;
  generalNotes: string | null;
  /** Solo se scritti nel file: altrimenti si chiedono */
  durationWeeks: number | null;
  sessionsPerWeek: number | null;
  /** false: non si capisce come gli esercizi sono divisi nei giorni */
  splitClear: boolean;
  /** true: divisione fatta dopo la risposta dell'utente, da controllare */
  splitInferred: boolean;
  days: DraftDay[];
  /** Esercizi letti ma non assegnati a un giorno (divisione non chiara) */
  unassigned: DraftExercise[];
}

export type QuestionKind = "split" | "frequency" | "duration" | "rest" | "match" | "sets" | "reps";

export interface ImportQuestion {
  id: string;
  kind: QuestionKind;
  title: string;
  detail?: string;
  /** Risposte rapide; per "match" sono gli esercizi candidati */
  options?: { value: string; label: string }[];
  /** Si può anche scrivere un numero (o un intervallo per le ripetizioni) */
  input?: "number" | "reps";
  /** Per "match": si può cercare un esercizio qualsiasi o crearne uno nuovo */
  allowSearch?: boolean;
  /** Giorno ed esercizio a cui si riferisce */
  ref?: { day: number; exercise: number };
}

export type ImportAnswers = Record<string, string>;

/** Risposta di "match" che crea un esercizio personalizzato col nome del file */
export const CUSTOM_EXERCISE = "custom";

export interface PlanImportView {
  id: string;
  status: "needs_input" | "applied" | "invalid";
  fileNames: string[];
  draft: PlanDraft | null;
  questions: ImportQuestion[];
  answers: ImportAnswers;
  invalidReason: string | null;
  programId: string | null;
  canResplit: boolean;
}

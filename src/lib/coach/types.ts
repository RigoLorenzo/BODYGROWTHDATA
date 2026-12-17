/**
 * Tipi condivisi tra server e interfaccia del Coach (nessun import lato server).
 */

export interface CoachQuestion {
  id: string;
  question: string;
  options: string[];
  multiSelect: boolean;
  allowFreeText: boolean;
}

export interface ProposalExercise {
  name: string;
  sets: number;
  repsMin: number;
  repsMax: number;
  rpe: number | null;
  restSeconds: number;
  notes: string | null;
}

export interface ProposalDay {
  name: string;
  workoutType: string;
  exercises: ProposalExercise[];
  /** Corsa del giorno in una riga e i suoi segmenti, se c'è */
  run: string | null;
  runDetails: string[];
}

export interface ProposalChangeItem {
  kind: "added" | "removed" | "changed";
  text: string;
}

/** Differenze di un giorno (o del piano) rispetto al piano attivo */
export interface ProposalChange {
  day: string;
  status: "added" | "removed" | "changed";
  items: ProposalChangeItem[];
}

export interface ProposalView {
  id: string;
  /** new = piano nuovo; update = modifica del piano attivo */
  kind: "new" | "update";
  name: string;
  description: string | null;
  durationWeeks: number;
  frequency: number;
  rationale: string;
  status: "pending" | "applied" | "rejected";
  programId: string | null;
  days: ProposalDay[];
  warnings: string[];
  /** Solo per le modifiche: cosa cambia e da quale settimana vale */
  changes: ProposalChange[];
  fromWeek: number | null;
}

/** Eventi inviati al browser durante una risposta (Server-Sent Events) */
export type CoachEvent =
  | { type: "thread"; threadId: string }
  | { type: "text"; delta: string }
  | { type: "tool"; name: string; label: string; status: "start" | "end" }
  | { type: "ask_user"; questions: CoachQuestion[] }
  | { type: "proposal"; proposal: ProposalView }
  | { type: "memory"; fields: string[] }
  | { type: "done" }
  | { type: "error"; message: string };

/** Un messaggio come lo mostra la chat */
export type DisplayMessage =
  | { id: string; role: "user"; text: string }
  | {
      id: string;
      role: "assistant";
      text: string;
      tools: string[];
      questions: CoachQuestion[] | null;
      proposalIds: string[];
    };

export interface ThreadSummary {
  id: string;
  title: string | null;
  lastMessageAt: string;
}

/** Etichette leggibili dei tool, mostrate mentre il Coach lavora */
export const TOOL_LABELS: Record<string, string> = {
  get_athlete_overview: "Leggo il tuo profilo",
  get_coaching_guide: "Ripasso la teoria",
  get_program: "Guardo il tuo piano",
  get_imported_plan: "Leggo il piano che hai caricato",
  query_training_data: "Conto i tuoi dati",
  get_exercise_history: "Guardo lo storico dell'esercizio",
  get_recovery_summary: "Controllo sonno e recupero",
  compare_wellness_and_training: "Confronto orologio e allenamenti",
  get_wellness_days: "Guardo i dati dell'orologio",
  search_exercises: "Cerco gli esercizi",
  update_athlete_brief: "Annoto le tue preferenze",
  propose_program: "Preparo il piano",
  propose_program_changes: "Preparo le modifiche al piano",
  ask_user: "Ti faccio qualche domanda",
  web_search: "Cerco fonti affidabili",
  web_fetch: "Leggo una fonte",
};

export const toolLabel = (name: string) => TOOL_LABELS[name] ?? "Ci penso";

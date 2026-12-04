import {
  CUSTOM_EXERCISE,
  type DraftExercise,
  type ImportAnswers,
  type ImportQuestion,
  type PlanDraft,
} from "./types";

/**
 * Dalla bozza letta dall'AI alle domande per l'utente, e dalle risposte al
 * piano. Funzioni pure e testate: ciò che manca si chiede sempre, non si
 * inventa mai un valore.
 */

const REP_TRACKING = new Set(["WEIGHT_REPS", "REPS"]);
export const needsReps = (trackingType: string) => REP_TRACKING.has(trackingType);

const DAY_CHOICES = [1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: String(n) }));
const WEEK_CHOICES = [4, 6, 8, 10, 12, 16].map((n) => ({ value: String(n), label: `${n} sett.` }));
const REST_CHOICES = [60, 90, 120, 180].map((s) => ({ value: String(s), label: formatRest(s) }));
const SET_CHOICES = [2, 3, 4, 5].map((n) => ({ value: String(n), label: String(n) }));
const REP_CHOICES = ["6-8", "8-10", "8-12", "10-12", "12-15"].map((r) => ({ value: r, label: r }));

export function formatRest(seconds: number): string {
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  if (!min) return `${sec}"`;
  return sec ? `${min}'${sec}"` : `${min}'`;
}

const exerciseKey = (kind: string, day: number, exercise: number) => `${kind}:${day}:${exercise}`;

const allExercises = (draft: PlanDraft) =>
  draft.days.flatMap((day, d) => day.exercises.map((ex, e) => ({ ex, d, e, dayName: day.name })));

function splitQuestion(draft: PlanDraft): ImportQuestion {
  const count = draft.unassigned.length + draft.days.reduce((n, day) => n + day.exercises.length, 0);
  return {
    id: "split",
    kind: "split",
    title: "In quanti giorni di allenamento è diviso il piano?",
    detail: `Ho letto ${count} esercizi, ma dal file non si capisce come sono divisi nei giorni. Dimmi quanti giorni sono e li rileggo.`,
    options: DAY_CHOICES,
  };
}

function planQuestions(draft: PlanDraft): ImportQuestion[] {
  const questions: ImportQuestion[] = [];
  if (draft.sessionsPerWeek == null) {
    questions.push({
      id: "frequency",
      kind: "frequency",
      title: "Quante volte a settimana ti alleni con questo piano?",
      detail: `Il piano ha ${draft.days.length} ${draft.days.length === 1 ? "giorno" : "giorni"}, ma non è scritto quante volte a settimana li fai.`,
      options: DAY_CHOICES,
    });
  }
  if (draft.durationWeeks == null) {
    questions.push({
      id: "duration",
      kind: "duration",
      title: "Per quante settimane vuoi seguirlo?",
      detail: "Nel file non è indicata la durata. Potrai cambiarla quando vuoi.",
      options: WEEK_CHOICES,
      input: "number",
    });
  }
  const missingRest = allExercises(draft).filter(({ ex }) => ex.restSeconds == null).length;
  if (missingRest > 0) {
    questions.push({
      id: "rest",
      kind: "rest",
      title: "Quanto recuperi tra una serie e l'altra?",
      detail: `Il recupero non è indicato per ${missingRest} ${missingRest === 1 ? "esercizio" : "esercizi"}: userò questo valore (in secondi).`,
      options: REST_CHOICES,
      input: "number",
    });
  }
  return questions;
}

function matchQuestion(ex: DraftExercise, d: number, e: number, dayName: string): ImportQuestion {
  const options = ex.candidates.map((c) => ({ value: c.id, label: c.name }));
  if (ex.exerciseId && !options.some((o) => o.value === ex.exerciseId)) {
    options.unshift({ value: ex.exerciseId, label: ex.exerciseName ?? "Esercizio" });
  }
  options.push({ value: CUSTOM_EXERCISE, label: `Crea «${ex.originalName}» come nuovo esercizio` });
  return {
    id: exerciseKey("match", d, e),
    kind: "match",
    title: `«${ex.originalName}»`,
    detail: ex.exerciseId
      ? `${dayName}: non sono sicuro di quale esercizio sia. Scegli quello giusto.`
      : `${dayName}: non l'ho trovato nella libreria. Cercalo o crealo come nuovo.`,
    options,
    allowSearch: true,
    ref: { day: d, exercise: e },
  };
}

function exerciseQuestions(draft: PlanDraft): ImportQuestion[] {
  const questions: ImportQuestion[] = [];
  for (const { ex, d, e, dayName } of allExercises(draft)) {
    const label = ex.exerciseName ?? ex.originalName;
    if (!ex.confident || !ex.exerciseId) questions.push(matchQuestion(ex, d, e, dayName));
    if (ex.sets == null && needsReps(ex.trackingType)) {
      questions.push({
        id: exerciseKey("sets", d, e),
        kind: "sets",
        title: `${label}: quante serie?`,
        detail: `${dayName}: il numero di serie non è indicato.`,
        options: SET_CHOICES,
        input: "number",
        ref: { day: d, exercise: e },
      });
    }
    if (ex.repsMin == null && needsReps(ex.trackingType)) {
      questions.push({
        id: exerciseKey("reps", d, e),
        kind: "reps",
        title: `${label}: quante ripetizioni?`,
        detail: `${dayName}: le ripetizioni non sono indicate. Scrivi un numero (8) o un intervallo (8-12).`,
        options: REP_CHOICES,
        input: "reps",
        ref: { day: d, exercise: e },
      });
    }
  }
  return questions;
}

/**
 * Domande per completare la bozza. Se la divisione in giorni non è chiara si
 * chiede solo quella: il resto dipende da come gli esercizi vengono divisi.
 */
export function buildQuestions(draft: PlanDraft): ImportQuestion[] {
  if (!draft.splitClear || draft.days.length === 0) return [splitQuestion(draft)];
  return [...planQuestions(draft), ...exerciseQuestions(draft)];
}

/** "8", "8-12", "8–12", "8/12" → intervallo; null se non leggibile */
export function parseReps(raw: string): { min: number; max: number } | null {
  const match = raw.trim().match(/^(\d{1,3})(?:\s*[-–/]\s*(\d{1,3}))?$/);
  if (!match) return null;
  const a = Number(match[1]);
  const b = match[2] ? Number(match[2]) : a;
  const [min, max] = a <= b ? [a, b] : [b, a];
  return min >= 1 && max <= 100 ? { min, max } : null;
}

const intIn = (raw: string | undefined, min: number, max: number): number | null => {
  if (raw == null || !/^\d+$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  return value >= min && value <= max ? value : null;
};

/** Una risposta è valida per la sua domanda? (null = valida) */
export function answerError(question: ImportQuestion, raw: string | undefined): string | null {
  if (raw == null || raw.trim() === "") return "Rispondi per continuare.";
  switch (question.kind) {
    case "split":
    case "frequency":
      return intIn(raw, 1, 7) == null ? "Scegli da 1 a 7." : null;
    case "duration":
      return intIn(raw, 1, 52) == null ? "Da 1 a 52 settimane." : null;
    case "rest":
      return intIn(raw, 0, 600) == null ? "Da 0 a 600 secondi." : null;
    case "sets":
      return intIn(raw, 1, 20) == null ? "Da 1 a 20 serie." : null;
    case "reps":
      return parseReps(raw) == null ? "Scrivi un numero (8) o un intervallo (8-12), fino a 100." : null;
    case "match":
      return raw.length > 64 ? "Scelta non valida." : null;
  }
}

/** Le domande ancora senza una risposta valida */
export function unanswered(questions: ImportQuestion[], answers: ImportAnswers): ImportQuestion[] {
  return questions.filter((q) => answerError(q, answers[q.id]) != null);
}

/** Esercizio del piano: della libreria, oppure da creare col nome del file */
export type ResolvedExerciseRef =
  | { exerciseId: string }
  | { custom: { name: string; primaryMuscle: string; trackingType: string } };

export interface ResolvedExercise {
  ref: ResolvedExerciseRef;
  sets: number;
  repsMin: number;
  repsMax: number;
  rpe: number | null;
  restSeconds: number;
  notes: string | null;
  targetDistance: number | null;
  targetDuration: number | null;
  targetCalories: number | null;
}

export interface ResolvedPlan {
  name: string;
  description: string | null;
  frequency: number;
  durationWeeks: number;
  days: { name: string; workoutType: string; exercises: ResolvedExercise[] }[];
}

const DESCRIPTION_MAX = 2000;

function resolveExercise(ex: DraftExercise, d: number, e: number, answers: ImportAnswers, rest: number | null): ResolvedExercise {
  const match = answers[exerciseKey("match", d, e)];
  const ref: ResolvedExerciseRef =
    match === CUSTOM_EXERCISE
      ? { custom: { name: ex.originalName, primaryMuscle: ex.suggestedMuscle ?? "FULL_BODY", trackingType: ex.trackingType } }
      : { exerciseId: match ?? ex.exerciseId! };
  const reps = answers[exerciseKey("reps", d, e)] ? parseReps(answers[exerciseKey("reps", d, e)]) : null;
  const repsMin = reps?.min ?? ex.repsMin ?? 1;
  const repsMax = reps?.max ?? Math.max(ex.repsMax ?? repsMin, repsMin);
  return {
    ref,
    sets: intIn(answers[exerciseKey("sets", d, e)], 1, 20) ?? ex.sets ?? 1,
    repsMin,
    repsMax,
    rpe: ex.rpe,
    restSeconds: ex.restSeconds ?? rest ?? 90,
    notes: ex.notes,
    targetDistance: ex.targetDistance,
    targetDuration: ex.targetDuration,
    targetCalories: ex.targetCalories,
  };
}

/**
 * Bozza + risposte → piano. Restituisce le domande ancora aperte se manca
 * qualcosa: il piano si crea solo quando ogni dato è noto.
 */
export function resolvePlan(
  draft: PlanDraft,
  answers: ImportAnswers
): { ok: true; plan: ResolvedPlan } | { ok: false; missing: ImportQuestion[] } {
  const missing = unanswered(buildQuestions(draft), answers);
  if (missing.length > 0) return { ok: false, missing };

  const rest = intIn(answers.rest, 0, 600);
  const notes = draft.generalNotes ? `${draft.generalNotes.slice(0, DESCRIPTION_MAX - 40)}\n\n` : "";
  return {
    ok: true,
    plan: {
      name: draft.planName.slice(0, 100),
      description: `${notes}Importato da file.`,
      frequency: draft.sessionsPerWeek ?? intIn(answers.frequency, 1, 7)!,
      durationWeeks: draft.durationWeeks ?? intIn(answers.duration, 1, 52)!,
      days: draft.days.map((day, d) => ({
        name: day.name.slice(0, 100),
        workoutType: day.workoutType,
        exercises: day.exercises.map((ex, e) => resolveExercise(ex, d, e, answers, rest)),
      })),
    },
  };
}

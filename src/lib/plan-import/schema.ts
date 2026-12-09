import { z } from "zod/v4";

/**
 * Cosa restituisce il modello (structured output). Niente vincoli numerici
 * nello schema inviato: i valori si ripuliscono in codice (sanitize.ts).
 * Gli esercizi della libreria si indicano col numero della lista, non con l'id.
 */

export const MUSCLE_VALUES = [
  "CHEST",
  "BACK",
  "SHOULDERS",
  "BICEPS",
  "TRICEPS",
  "FOREARMS",
  "CORE",
  "QUADS",
  "HAMSTRINGS",
  "GLUTES",
  "CALVES",
  "FULL_BODY",
] as const;

export const TRACKING_VALUES = ["WEIGHT_REPS", "REPS", "DISTANCE_TIME", "CALORIES_TIME", "WEIGHT_DISTANCE", "TIME"] as const;
export const WORKOUT_VALUES = ["PUSH", "PULL", "LEGS", "UPPER", "LOWER", "FULL_BODY", "CARDIO", "CUSTOM"] as const;

/**
 * Lo schema inviato al modello non ha campi nullable: gli structured output
 * ammettono al massimo 16 parametri con unioni (anyOf/null), e ogni esercizio
 * ne avrebbe 11. "Non scritto nel file" si indica con -1 (numeri), "" (testi)
 * e NONE (muscolo); toExtraction li riporta a null.
 */
const MISSING = "-1 se non è scritto nel file";

const wireExercise = z.strictObject({
  originalName: z.string().describe("Nome dell'esercizio esattamente come scritto nel file"),
  libraryNumber: z.number().int().describe("Numero dell'esercizio nella libreria, -1 se nessuno corrisponde davvero"),
  matchConfidence: z.enum(["high", "low", "none"]),
  alternativeNumbers: z.array(z.number().int()).describe("Fino a 3 altri esercizi della libreria plausibili"),
  sets: z.number().int().describe(MISSING),
  repsMin: z.number().int().describe(MISSING),
  repsMax: z.number().int().describe(MISSING),
  rpe: z.number().describe(MISSING),
  restSeconds: z.number().int().describe(MISSING),
  targetDistanceMeters: z.number().describe(MISSING),
  targetDurationSeconds: z.number().int().describe(MISSING),
  targetCalories: z.number().int().describe(MISSING),
  notes: z.string().describe("Carico, tempo, tecniche, superserie, progressioni: tutto ciò che non entra negli altri campi. Vuoto se non c'è niente"),
  primaryMuscle: z.enum([...MUSCLE_VALUES, "NONE"]).describe("NONE se non è chiaro"),
  trackingType: z.enum(TRACKING_VALUES),
});

const wireDay = z.strictObject({
  name: z.string(),
  workoutType: z.enum(WORKOUT_VALUES),
  exercises: z.array(wireExercise),
});

const EMPTY_TEXT = "stringa vuota se non c'è";

export const wireSchema = z.strictObject({
  isTrainingPlan: z.boolean(),
  notPlanReason: z.string().describe(EMPTY_TEXT),
  planName: z.string().describe(EMPTY_TEXT),
  transcript: z.string().describe("Trascrizione fedele e completa del piano, in testo semplice"),
  generalNotes: z.string().describe(EMPTY_TEXT),
  durationWeeks: z.number().int().describe(MISSING),
  sessionsPerWeek: z.number().int().describe(MISSING),
  splitClear: z.boolean(),
  days: z.array(wireDay),
  unassignedExercises: z.array(wireExercise),
});

type WireExercise = z.infer<typeof wireExercise>;
type Wire = z.infer<typeof wireSchema>;

export interface ExtractedExercise {
  originalName: string;
  libraryNumber: number | null;
  matchConfidence: "high" | "low" | "none";
  alternativeNumbers: number[];
  sets: number | null;
  repsMin: number | null;
  repsMax: number | null;
  rpe: number | null;
  restSeconds: number | null;
  targetDistanceMeters: number | null;
  targetDurationSeconds: number | null;
  targetCalories: number | null;
  notes: string | null;
  primaryMuscle: (typeof MUSCLE_VALUES)[number] | null;
  trackingType: (typeof TRACKING_VALUES)[number];
}

export interface Extraction {
  isTrainingPlan: boolean;
  notPlanReason: string | null;
  planName: string | null;
  transcript: string;
  generalNotes: string | null;
  durationWeeks: number | null;
  sessionsPerWeek: number | null;
  splitClear: boolean;
  days: { name: string; workoutType: (typeof WORKOUT_VALUES)[number]; exercises: ExtractedExercise[] }[];
  unassignedExercises: ExtractedExercise[];
}

/** Numeri negativi = non scritto (0 resta un valore: es. recupero 0 in superserie) */
const num = (n: number) => (n < 0 ? null : n);
const str = (t: string) => (t.trim() ? t : null);

const toExercise = (e: WireExercise): ExtractedExercise => ({
  ...e,
  libraryNumber: num(e.libraryNumber),
  sets: num(e.sets),
  repsMin: num(e.repsMin),
  repsMax: num(e.repsMax),
  rpe: num(e.rpe),
  restSeconds: num(e.restSeconds),
  targetDistanceMeters: num(e.targetDistanceMeters),
  targetDurationSeconds: num(e.targetDurationSeconds),
  targetCalories: num(e.targetCalories),
  notes: str(e.notes),
  primaryMuscle: e.primaryMuscle === "NONE" ? null : e.primaryMuscle,
});

export function toExtraction(w: Wire): Extraction {
  return {
    ...w,
    notPlanReason: str(w.notPlanReason),
    planName: str(w.planName),
    generalNotes: str(w.generalNotes),
    durationWeeks: num(w.durationWeeks),
    sessionsPerWeek: num(w.sessionsPerWeek),
    days: w.days.map((d) => ({ ...d, exercises: d.exercises.map(toExercise) })),
    unassignedExercises: w.unassignedExercises.map(toExercise),
  };
}

/** Risposta grezza del modello → Extraction, o null se non rispetta lo schema */
export function parseExtraction(raw: unknown): { data: Extraction } | { issues: unknown[] } {
  const parsed = wireSchema.safeParse(raw);
  return parsed.success ? { data: toExtraction(parsed.data) } : { issues: parsed.error.issues.slice(0, 5) };
}

/** Limiti numerici che gli structured output non accettano (zod li aggiunge agli interi) */
const UNSUPPORTED_KEYS = new Set(["$schema", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum"]);

function stripUnsupported(node: unknown): unknown {
  if (Array.isArray(node)) return node.map(stripUnsupported);
  if (!node || typeof node !== "object") return node;
  return Object.fromEntries(
    Object.entries(node)
      .filter(([key]) => !UNSUPPORTED_KEYS.has(key))
      .map(([key, value]) => [key, stripUnsupported(value)])
  );
}

export function extractionJsonSchema(): Record<string, unknown> {
  return stripUnsupported(z.toJSONSchema(wireSchema, { io: "output" })) as Record<string, unknown>;
}

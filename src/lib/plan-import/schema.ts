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

const extractedExercise = z.strictObject({
  originalName: z.string().describe("Nome dell'esercizio esattamente come scritto nel file"),
  libraryNumber: z.number().int().nullable().describe("Numero dell'esercizio nella libreria, null se nessuno corrisponde davvero"),
  matchConfidence: z.enum(["high", "low", "none"]),
  alternativeNumbers: z.array(z.number().int()).describe("Fino a 3 altri esercizi della libreria plausibili"),
  sets: z.number().int().nullable(),
  repsMin: z.number().int().nullable(),
  repsMax: z.number().int().nullable(),
  rpe: z.number().nullable(),
  restSeconds: z.number().int().nullable(),
  targetDistanceMeters: z.number().nullable(),
  targetDurationSeconds: z.number().int().nullable(),
  targetCalories: z.number().int().nullable(),
  notes: z.string().nullable().describe("Carico, tempo, tecniche, superserie, progressioni: tutto ciò che non entra negli altri campi"),
  primaryMuscle: z.enum(MUSCLE_VALUES).nullable(),
  trackingType: z.enum(TRACKING_VALUES),
});

const extractedDay = z.strictObject({
  name: z.string(),
  workoutType: z.enum(WORKOUT_VALUES),
  exercises: z.array(extractedExercise),
});

export const extractionSchema = z.strictObject({
  isTrainingPlan: z.boolean(),
  notPlanReason: z.string().nullable(),
  planName: z.string().nullable(),
  transcript: z.string().describe("Trascrizione fedele e completa del piano, in testo semplice"),
  generalNotes: z.string().nullable(),
  durationWeeks: z.number().int().nullable(),
  sessionsPerWeek: z.number().int().nullable(),
  splitClear: z.boolean(),
  days: z.array(extractedDay),
  unassignedExercises: z.array(extractedExercise),
});

export type Extraction = z.infer<typeof extractionSchema>;
export type ExtractedExercise = z.infer<typeof extractedExercise>;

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
  return stripUnsupported(z.toJSONSchema(extractionSchema, { io: "output" })) as Record<string, unknown>;
}

import { z } from "zod/v4";
import { PERIOD_PRESETS } from "../data/periods";
import { ACTIVITY_KINDS, GROUP_BY, TRAINING_METRICS } from "../data/training-query";
import { WELLNESS_DIRECTIONS, WELLNESS_FACTORS } from "../data/wellness-training";
import { GUIDE_TOPICS } from "../knowledge";

/**
 * Input dei tool: uno schema solo, usato sia per descrivere il tool al modello
 * (JSON Schema) sia per validare ogni chiamata prima di eseguirla.
 */

export const MUSCLES = [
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

export const EQUIPMENT = [
  "BARBELL",
  "DUMBBELL",
  "MACHINE",
  "CABLE",
  "BODYWEIGHT",
  "KETTLEBELL",
  "BANDS",
  "SMITH_MACHINE",
  "TRAP_BAR",
  "OTHER",
] as const;

const WORKOUT_TYPES = ["PUSH", "PULL", "LEGS", "UPPER", "LOWER", "FULL_BODY", "CARDIO", "CUSTOM"] as const;
const SPLIT_TYPES = ["PPL", "UPPER_LOWER", "BRO_SPLIT", "FULL_BODY", "ARNOLD", "CUSTOM"] as const;

export const emptySchema = z.object({}).strict();

export const guideSchema = z
  .object({
    topic: z.enum(GUIDE_TOPICS).describe("La guida da leggere"),
  })
  .strict();

export const getProgramSchema = z
  .object({
    programId: z.string().optional().describe("Id del piano; se assente, il piano attivo"),
  })
  .strict();

export const periodSchema = z
  .object({
    preset: z.enum(PERIOD_PRESETS).describe(
      "this_week/last_week, this_month/last_month (mesi di calendario), this_year/last_year, last_n_weeks/last_n_days (con n), since_start (da quando usa l'app), custom (con from/to)"
    ),
    n: z.number().int().min(1).max(1825).optional().describe("Numero di settimane o giorni per last_n_*"),
    from: z.string().optional().describe("Solo per custom: primo giorno incluso, yyyy-MM-dd"),
    to: z.string().optional().describe("Solo per custom: ultimo giorno incluso, yyyy-MM-dd (default oggi)"),
  })
  .strict();

export const trainingQuerySchema = z
  .object({
    metric: z.enum(TRAINING_METRICS).describe(
      "sessions = numero di allenamenti; sets = serie di lavoro; reps; volume_kg = peso × ripetizioni; training_time = ore; max_weight / e1rm = serie più pesante / massimale stimato (richiedono exerciseIds o groupBy 'exercise'); run_distance, run_time, run_pace, run_heart_rate = FC media e massima delle corse"
    ),
    period: periodSchema,
    groupBy: z.enum(GROUP_BY).default("none").describe("Dettaglio: week, month, plan (per piano seguito), exercise, muscle"),
    activity: z.enum(ACTIVITY_KINDS).default("all").describe(
        "gym = palestra, run = corsa (uscite a sé), hyrox = sedute Hyrox (stazioni e la loro corsa), cardio = bici, nuoto, camminata e altre attività importate"
      ),
    muscles: z.array(z.enum(MUSCLES)).max(12).default([]).describe("Filtra per muscoli (serie dirette e indirette)"),
    exerciseIds: z.array(z.string()).max(20).default([]).describe("Filtra per esercizi: gli id vengono da search_exercises o get_program"),
  })
  .strict();

export const exerciseHistorySchema = z
  .object({
    exerciseId: z.string().describe("Id dell'esercizio"),
    lastSessions: z.number().int().min(1).max(20).default(6).describe("Quante sedute recenti mostrare"),
  })
  .strict();

export const recoverySchema = z
  .object({
    days: z.number().int().min(3).max(90).default(14).describe("Giorni da analizzare"),
  })
  .strict();

export const wellnessTrainingSchema = z
  .object({
    factor: z.enum(WELLNESS_FACTORS).describe(
      "Dato dell'orologio: sleep_duration, sleep_score, deep_sleep, rem_sleep, awake_time (sveglio a letto), awakenings (risvegli), sleep_heart_rate (FC nel sonno), respiration_rate, resting_hr (FC a riposo), stress, steps (passi), spo2"
    ),
    direction: z.enum(WELLNESS_DIRECTIONS).default("before").describe(
      "before = il dato della notte/giornata prima → rendimento della seduta ('rendo di più quando dormo bene?'); after = l'allenamento → la notte e la giornata dopo ('dormo peggio dopo le sedute serali?', 'la FC a riposo sale dopo i lunghi?')"
    ),
    period: periodSchema.default({ preset: "last_n_days", n: 90 }).describe("Periodo da analizzare (massimo 365 giorni): più è lungo, più il confronto è affidabile"),
    activity: z.enum(ACTIVITY_KINDS).default("all").describe("all, gym, run, hyrox, cardio (bici, nuoto, camminata…)"),
    exerciseIds: z.array(z.string()).max(20).default([]).describe("Solo questi esercizi di forza (id da search_exercises), es. la panca"),
  })
  .strict();

export const wellnessDaysSchema = z
  .object({
    period: periodSchema.describe("Giorni da mostrare (massimo 31): un giorno solo con custom from = to"),
  })
  .strict();

export const searchExercisesSchema = z
  .object({
    query: z.string().max(80).optional().describe("Nome o parte del nome (italiano o inglese)"),
    muscles: z.array(z.enum(MUSCLES)).max(6).default([]),
    equipment: z.array(z.enum(EQUIPMENT)).max(10).default([]),
    limit: z.number().int().min(1).max(60).default(25),
  })
  .strict();

export const injurySchema = z
  .object({
    area: z.string().max(60).describe("Zona, es. spalla destra, ginocchio, lombare"),
    note: z.string().max(300).optional(),
    avoid: z.array(z.string().max(60)).max(10).default([]).describe("Movimenti da evitare, es. 'spinte sopra la testa'"),
  })
  .strict();

export const briefSchema = z
  .object({
    primaryGoal: z.string().max(120).optional().describe("Obiettivo principale in poche parole"),
    goalDetails: z.string().max(1000).optional(),
    daysPerWeek: z.number().int().min(1).max(7).optional(),
    preferredDays: z.array(z.number().int().min(1).max(7)).max(7).optional().describe("1 = lunedì … 7 = domenica"),
    sessionMinutes: z.number().int().min(15).max(240).optional().describe("Durata disponibile per seduta, in minuti"),
    equipment: z
      .array(z.enum([...EQUIPMENT, "FULL_GYM"]))
      .max(11)
      .optional()
      .describe("Attrezzatura disponibile; FULL_GYM = palestra completa"),
    likedExerciseIds: z.array(z.string()).max(60).optional().describe("Lista COMPLETA aggiornata degli esercizi graditi"),
    dislikedExerciseIds: z.array(z.string()).max(60).optional().describe("Lista COMPLETA aggiornata degli esercizi da evitare"),
    injuries: z.array(injurySchema).max(10).optional().describe("Lista COMPLETA aggiornata; [] = nessun infortunio"),
    notes: z.string().max(2000).optional().describe("Altre informazioni utili, sostituisce le note precedenti"),
    race: z
      .object({
        name: z.string().min(1).max(100).describe("Nome della gara, es. 'Mezza maratona di Milano'"),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).describe("Data della gara, yyyy-MM-dd"),
        distanceKm: z.number().positive().max(250),
        targetTimeMin: z.number().positive().max(2000).optional().describe("Tempo obiettivo in minuti, se l'utente ne ha uno"),
      })
      .strict()
      .nullable()
      .optional()
      .describe("SOLO se l'utente ti dice che ha una gara in programma; null se la gara è annullata o non c'è più"),
  })
  .strict();

export const askUserSchema = z
  .object({
    questions: z
      .array(
        z
          .object({
            id: z.string().max(40).describe("Identificativo breve, es. 'giorni'"),
            question: z.string().max(200),
            options: z.array(z.string().max(60)).max(8).default([]).describe("Risposte rapide da toccare"),
            multiSelect: z.boolean().default(false),
            allowFreeText: z.boolean().default(true),
          })
          .strict()
      )
      .min(1)
      .max(4),
  })
  .strict();

const RUN_KINDS = ["EASY", "LONG", "TEMPO", "INTERVALS", "FARTLEK", "RECOVERY", "RACE"] as const;
const SEGMENT_TYPES = ["WARMUP", "WORK", "RECOVERY", "COOLDOWN"] as const;

const paceSchema = z
  .object({
    min: z.number().int().min(150).max(900).describe("Passo più veloce, secondi al km (4'30\" = 270)"),
    max: z.number().int().min(150).max(900).describe("Passo più lento, secondi al km"),
  })
  .strict();

/** Corsa del giorno: tipo, volume, passo obiettivo e segmenti (ripetute) */
export const coachRunSchema = z
  .object({
    kind: z.enum(RUN_KINDS).describe("EASY facile, LONG lungo, TEMPO ritmo/soglia, INTERVALS ripetute, FARTLEK, RECOVERY rigenerante, RACE gara o test"),
    distanceKm: z.number().positive().max(100).optional().describe("Distanza totale prevista"),
    durationMin: z.number().int().positive().max(600).optional().describe("Durata totale prevista, se si corre a tempo"),
    pace: paceSchema.optional().describe("Passo dell'uscita intera; per ripetute e fartlek usa il passo dei segmenti"),
    segments: z
      .array(
        z
          .object({
            type: z.enum(SEGMENT_TYPES),
            repeat: z.number().int().min(1).max(30).default(1).describe("Ripetizioni del segmento, es. 6 per 6 × 800 m"),
            distanceM: z.number().positive().max(50000).optional(),
            durationS: z.number().int().positive().max(18000).optional(),
            pace: paceSchema.optional(),
            note: z.string().max(120).optional(),
          })
          .strict()
      )
      .max(20)
      .default([])
      .describe("Riscaldamento, frazioni (WORK) e recuperi, defaticamento. Ogni segmento ha distanceM o durationS. Il recupero tra le ripetute è un segmento RECOVERY con lo stesso repeat"),
    notes: z.string().max(300).optional(),
  })
  .strict();

const proposalExerciseSchema = z
  .object({
    exerciseId: z.string().describe("Id da search_exercises o get_program"),
    sets: z.number().int().min(1).max(10),
    repsMin: z.number().int().min(1).max(100),
    repsMax: z.number().int().min(1).max(100),
    rpe: z.number().min(5).max(10).optional(),
    restSeconds: z.number().int().min(15).max(600),
    notes: z.string().max(300).optional().describe("Indicazioni, anche il carico (es. '85 kg')"),
  })
  .strict();

const dayFields = {
  name: z.string().min(1).max(100),
  workoutType: z.enum(WORKOUT_TYPES).describe("CARDIO per i giorni di sola corsa"),
  exercises: z.array(proposalExerciseSchema).max(15).default([]).describe("Vuoto nei giorni di sola corsa"),
  run: coachRunSchema.optional().describe("Corsa del giorno (giorni di corsa o ibridi)"),
};

export const proposeProgramSchema = z
  .object({
    name: z.string().min(1).max(100),
    description: z.string().max(2000).optional(),
    durationWeeks: z.number().int().min(1).max(52),
    splitType: z.enum(SPLIT_TYPES),
    rationale: z.string().min(1).max(2000).describe("Perché questo piano, in parole semplici, collegato a obiettivo e dati"),
    days: z.array(z.object(dayFields).strict()).min(1).max(7),
  })
  .strict();

export const proposeProgramChangesSchema = z
  .object({
    rationale: z.string().min(1).max(2000).describe("Cosa cambia e perché, in parole semplici"),
    fromWeek: z
      .number()
      .int()
      .min(1)
      .max(52)
      .optional()
      .describe("Settimana del piano da cui vale la modifica, se l'utente la vuole più avanti (l'utente la applica quando arriva)"),
    name: z.string().min(1).max(100).optional().describe("Nuovo nome, solo se cambia"),
    durationWeeks: z.number().int().min(1).max(52).optional().describe("Nuova durata, solo se cambia"),
    days: z
      .array(
        z
          .object({
            dayId: z.string().optional().describe("Id del giorno da get_program; assente = giorno nuovo, aggiunto in fondo"),
            ...dayFields,
          })
          .strict()
      )
      .max(7)
      .default([])
      .describe("Solo i giorni che cambiano o si aggiungono, ognuno COMPLETO di tutti i suoi esercizi. I giorni non elencati restano uguali"),
    removeDayIds: z.array(z.string()).max(7).default([]).describe("Giorni da togliere"),
  })
  .strict();

export type TrainingQueryInput = z.infer<typeof trainingQuerySchema>;
export type BriefInput = z.infer<typeof briefSchema>;
export type AskUserInput = z.infer<typeof askUserSchema>;
export type ProposeProgramInput = z.infer<typeof proposeProgramSchema>;
export type ProposeProgramChangesInput = z.infer<typeof proposeProgramChangesSchema>;
export type ProposalDayInput = ProposeProgramInput["days"][number];
export type CoachRunInput = z.infer<typeof coachRunSchema>;

/** JSON Schema da inviare all'API (senza la chiave $schema) */
export function inputSchemaOf(schema: z.ZodType) {
  const json = z.toJSONSchema(schema, { io: "input" }) as Record<string, unknown>;
  delete json.$schema;
  return json as { type: "object"; [key: string]: unknown };
}

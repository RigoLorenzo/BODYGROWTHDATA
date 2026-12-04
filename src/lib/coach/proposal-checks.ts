import type { AthleteBrief } from "@prisma/client";
import { programInputSchema, type ProgramInput } from "@/lib/program-schema";
import { getEquipmentLabel, getMuscleLabel } from "@/lib/utils";
import type { CoachRunInput, ProposalDayInput, ProposeProgramInput } from "./tools/schemas";

/**
 * Controlli in codice sui piani proposti dal Coach: esercizi esistenti,
 * preferenze, attrezzatura, giorni e durata. Funzioni pure, testate.
 */

export interface ExerciseMeta {
  id: string;
  name: string;
  primaryMuscle: string | null;
  muscleGroups: string[];
  equipment: string[];
}

type BriefLike = Pick<
  AthleteBrief,
  "primaryGoal" | "daysPerWeek" | "sessionMinutes" | "equipment" | "dislikedExerciseIds" | "injuries"
> | null;

/** Informazioni indispensabili prima di proporre un piano */
export function missingBriefSlots(brief: BriefLike): string[] {
  const missing: string[] = [];
  if (!brief?.primaryGoal) missing.push("obiettivo principale (primaryGoal)");
  if (!brief?.daysPerWeek) missing.push("giorni di allenamento a settimana (daysPerWeek)");
  if (!brief?.sessionMinutes) missing.push("durata disponibile per seduta (sessionMinutes)");
  if (!brief?.equipment?.length) missing.push("attrezzatura disponibile (equipment)");
  if (brief?.injuries == null) missing.push("infortuni o fastidi, anche 'nessuno' (injuries: [])");
  return missing;
}

/** Minuti di corsa previsti: durata dichiarata, altrimenti distanza × passo (6'/km se manca) */
export function estimateRunMinutes(run: CoachRunInput | undefined): number {
  if (!run) return 0;
  if (run.durationMin) return run.durationMin;
  const pace = run.pace ? (run.pace.min + run.pace.max) / 2 : 360;
  if (run.distanceKm) return Math.round((run.distanceKm * pace) / 60);
  const seconds = run.segments.reduce((sum, s) => {
    const each = s.durationS ?? ((s.distanceM ?? 0) / 1000) * (s.pace ? (s.pace.min + s.pace.max) / 2 : pace);
    return sum + each * s.repeat;
  }, 0);
  return Math.round(seconds / 60);
}

/** Minuti stimati di una seduta: serie × (ripetizioni + recupero) + riscaldamento, più la corsa */
export function estimateDayMinutes(exercises: ProposalDayInput["exercises"], run?: CoachRunInput): number {
  const runMinutes = estimateRunMinutes(run);
  if (exercises.length === 0) return runMinutes;
  const seconds = exercises.reduce((total, ex) => {
    const avgReps = (ex.repsMin + ex.repsMax) / 2;
    return total + ex.sets * (avgReps * 4 + ex.restSeconds) + 60;
  }, 0);
  return Math.round(seconds / 60 + 8) + runMinutes;
}

/** Errori della corsa che lo schema non può esprimere */
function runErrors(day: ProposalDayInput): string[] {
  const run = day.run;
  if (!run) return day.exercises.length === 0 ? [`"${day.name}" non ha né esercizi né corsa.`] : [];
  const errors: string[] = [];
  if (!run.distanceKm && !run.durationMin && run.segments.length === 0) {
    errors.push(`"${day.name}": la corsa deve avere distanceKm, durationMin o segmenti.`);
  }
  const paces = [run.pace, ...run.segments.map((s) => s.pace)].filter(Boolean) as { min: number; max: number }[];
  if (paces.some((p) => p.max < p.min)) errors.push(`"${day.name}": nel passo max deve essere ≥ min (secondi al km).`);
  if (run.segments.some((s) => s.distanceM == null && s.durationS == null)) {
    errors.push(`"${day.name}": ogni segmento di corsa ha distanceM o durationS.`);
  }
  return errors;
}

const MAJOR_MUSCLES = ["CHEST", "BACK", "SHOULDERS", "QUADS", "HAMSTRINGS", "GLUTES"];

export function checkProposal(
  input: { days: ProposalDayInput[] },
  brief: BriefLike,
  exercises: Map<string, ExerciseMeta>,
  trainingStyle: string | null,
  /** update = solo i giorni cambiati di un piano esistente: niente controlli sull'intera settimana */
  mode: "new" | "update" = "new"
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const disliked = new Set(brief?.dislikedExerciseIds ?? []);
  const equipment = new Set(brief?.equipment ?? []);
  const fullGym = equipment.has("FULL_GYM");
  const weeklySets: Record<string, number> = {};

  if (mode === "new" && brief?.daysPerWeek && input.days.length !== brief.daysPerWeek) {
    errors.push(`Il piano ha ${input.days.length} giorni ma l'utente si allena ${brief.daysPerWeek} giorni a settimana.`);
  }

  for (const day of input.days) {
    errors.push(...runErrors(day));
    for (const ex of day.exercises) {
      const meta = exercises.get(ex.exerciseId);
      if (!meta) {
        errors.push(`Esercizio inesistente o non disponibile: ${ex.exerciseId}. Usa gli id di search_exercises.`);
        continue;
      }
      if (ex.repsMax < ex.repsMin) errors.push(`${meta.name}: repsMax deve essere ≥ repsMin.`);
      if (disliked.has(ex.exerciseId)) errors.push(`${meta.name} è tra gli esercizi che l'utente vuole evitare.`);
      const needs = meta.equipment.filter((e) => e !== "BODYWEIGHT" && e !== "OTHER");
      if (!fullGym && equipment.size > 0 && needs.length > 0 && !needs.some((e) => equipment.has(e))) {
        errors.push(`${meta.name} richiede ${needs.map(getEquipmentLabel).join(", ")}, attrezzatura che l'utente non ha.`);
      }
      if (meta.primaryMuscle) weeklySets[meta.primaryMuscle] = (weeklySets[meta.primaryMuscle] ?? 0) + ex.sets;
    }

    const minutes = estimateDayMinutes(day.exercises, day.run);
    if (brief?.sessionMinutes && minutes > brief.sessionMinutes + 10) {
      warnings.push(`"${day.name}" dura circa ${minutes} minuti, oltre i ${brief.sessionMinutes} disponibili.`);
    }
  }

  for (const [muscle, sets] of Object.entries(weeklySets)) {
    if (sets > 25) warnings.push(`${getMuscleLabel(muscle)}: ${sets} serie dirette a settimana, molte per la maggior parte delle persone.`);
  }
  const gymDays = input.days.filter((d) => d.exercises.length > 0).length;
  if (mode === "new" && trainingStyle !== "RUNNING" && gymDays > 0) {
    const missing = MAJOR_MUSCLES.filter((m) => !weeklySets[m]);
    if (missing.length > 0) warnings.push(`Nessuna serie diretta per: ${missing.map(getMuscleLabel).join(", ")}. Va bene solo se è voluto.`);
  }

  return { errors, warnings };
}

/** Un giorno proposto nel formato dei piani (id solo per i giorni esistenti) */
export function toDayInput(day: ProposalDayInput, id?: string) {
  return {
    ...(id ? { id } : {}),
    name: day.name,
    workoutType: day.workoutType,
    exercises: day.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      sets: ex.sets,
      repsMin: ex.repsMin,
      repsMax: ex.repsMax,
      rpe: ex.rpe ?? null,
      restSeconds: ex.restSeconds,
      notes: ex.notes ?? null,
    })),
    // In modifica un giorno senza corsa la perde: il giorno arriva sempre completo
    run: day.run ?? null,
  };
}

/** Converte la proposta nel formato dei piani dell'app */
export function toProgramInput(input: ProposeProgramInput): ProgramInput {
  return programInputSchema.parse({
    name: input.name,
    description: input.description ?? null,
    frequency: input.days.length,
    durationWeeks: input.durationWeeks,
    splitType: input.splitType,
    days: input.days.map((day) => toDayInput(day)),
  });
}

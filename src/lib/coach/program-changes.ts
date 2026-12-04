import { programInputSchema, type ProgramInput } from "@/lib/program-schema";
import { toDayInput } from "./proposal-checks";
import type { ProposeProgramChangesInput } from "./tools/schemas";

/**
 * Nuova versione del piano attivo a partire dalle modifiche del Coach: i
 * giorni elencati sostituiscono quelli con lo stesso id, i nuovi vanno in
 * fondo, gli altri restano com'erano. Funzione pura, testata.
 */

export const exerciseIdsIn = (program: ProgramInput) => program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));

const MAX_DAYS = 7;

export function buildChangedProgram(
  base: ProgramInput,
  changes: ProposeProgramChangesInput
): { program: ProgramInput } | { error: string } {
  const baseIds = new Set(base.days.map((d) => d.id).filter(Boolean));
  const touched = changes.days.map((d) => d.dayId).filter((id): id is string => !!id);

  const unknown = [...touched, ...changes.removeDayIds].filter((id) => !baseIds.has(id));
  if (unknown.length > 0) return { error: `Giorni inesistenti nel piano attivo: ${unknown.join(", ")}. Usa i dayId di get_program.` };
  if (new Set(touched).size !== touched.length) return { error: "Lo stesso giorno compare più volte in days." };
  if (touched.some((id) => changes.removeDayIds.includes(id))) return { error: "Un giorno non può essere sia modificato sia tolto." };

  const removed = new Set(changes.removeDayIds);
  const byId = new Map(changes.days.filter((d) => d.dayId).map((d) => [d.dayId!, d]));

  const days = base.days
    .filter((day) => !removed.has(day.id!))
    .map((day) => {
      const change = byId.get(day.id!);
      if (!change) return day;
      const next = toDayInput(change, day.id);
      // Gli obiettivi a distanza, tempo o calorie non passano dal Coach: si tengono quelli di prima
      return {
        ...next,
        exercises: next.exercises.map((ex) => {
          const previous = day.exercises.find((b) => b.exerciseId === ex.exerciseId);
          return previous
            ? { ...ex, targetDistance: previous.targetDistance, targetDuration: previous.targetDuration, targetCalories: previous.targetCalories }
            : ex;
        }),
      };
    });
  days.push(...changes.days.filter((d) => !d.dayId).map((d) => toDayInput(d)));

  if (days.length === 0) return { error: "Il piano resterebbe senza giorni." };
  if (days.length > MAX_DAYS) return { error: `Il piano avrebbe ${days.length} giorni: al massimo ${MAX_DAYS}.` };

  const parsed = programInputSchema.safeParse({
    ...base,
    name: changes.name ?? base.name,
    durationWeeks: changes.durationWeeks ?? base.durationWeeks,
    frequency: days.length,
    days,
  });
  if (!parsed.success) return { error: `Piano non valido: ${parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}` };
  return { program: parsed.data };
}

import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { describeSegment, parseRunWorkout, summarizeRunWorkout } from "./run-workout";
import { formatPlanTarget, trackingOf } from "./tracking";

/**
 * Il piano in forma di scheda da leggere, stampare o condividere: solo il
 * contenuto del piano, nessun dato personale di chi l'ha creato.
 */

export interface PlanSheet {
  name: string;
  description: string | null;
  frequency: number;
  durationWeeks: number;
  days: {
    name: string;
    run: { summary: string; segments: string[]; notes: string | null } | null;
    exercises: { name: string; target: string; rest: string | null; rpe: number | null; notes: string | null }[];
  }[];
}

const rest = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}'${s % 60 ? `${String(s % 60).padStart(2, "0")}"` : ""}` : `${s}"`);

export async function loadPlanSheet(where: Prisma.ProgramWhereInput): Promise<PlanSheet | null> {
  const program = await prisma.program.findFirst({
    where,
    include: {
      days: {
        orderBy: { dayIndex: "asc" },
        include: { exercises: { orderBy: { orderIndex: "asc" } } },
      },
    },
  });
  if (!program) return null;
  const ids = Array.from(new Set(program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId))));
  const library = await prisma.exercise.findMany({
    where: { id: { in: ids } },
    select: { id: true, name: true, nameIt: true, trackingType: true },
  });
  const byId = new Map(library.map((e) => [e.id, e]));
  return {
    name: program.name,
    description: program.description,
    frequency: program.frequency,
    durationWeeks: program.durationWeeks,
    days: program.days.map((day) => {
      const run = parseRunWorkout(day.run);
      return {
        name: day.name,
        run: run ? { summary: summarizeRunWorkout(run), segments: run.segments.map(describeSegment), notes: run.notes ?? null } : null,
        exercises: day.exercises.map((ex) => {
          const info = byId.get(ex.exerciseId);
          const type = trackingOf(info?.trackingType);
          return {
            name: info?.nameIt ?? info?.name ?? "Esercizio",
            target: formatPlanTarget(type, ex),
            rest: type === "WEIGHT_REPS" ? rest(ex.restSeconds) : null,
            rpe: ex.rpe,
            notes: ex.notes,
          };
        }),
      };
    }),
  };
}

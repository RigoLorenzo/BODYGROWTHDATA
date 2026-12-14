import { prisma } from "./prisma";
import { lastRunsByDay } from "./run-plan-results";
import { hyroxPhase, isoWeekday, prepProgress, type PrepKind } from "./prep";
import { localDayKey } from "./coach/data/periods";
import type { PrepResponse } from "@/types";

/**
 * La preparazione di un tipo come la mostra la sua sezione: giorni con nomi
 * degli esercizi, ultima corsa e data di completamento, settimana e fase.
 */
export async function prepView(userId: string, kind: PrepKind): Promise<PrepResponse | null> {
  const prep = await prisma.prepProgram.findUnique({
    where: { userId_kind: { userId, kind } },
    include: {
      program: {
        include: { days: { orderBy: { dayIndex: "asc" }, include: { exercises: { orderBy: { orderIndex: "asc" } } } } },
      },
    },
  });
  if (!prep) return null;

  const { program } = prep;
  const dayIds = program.days.map((d) => d.id);
  const exerciseIds = program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
  const [exercises, lastRuns, sessions] = await Promise.all([
    prisma.exercise.findMany({
      where: { id: { in: exerciseIds } },
      select: { id: true, name: true, nameIt: true, primaryMuscle: true, trackingType: true },
    }),
    lastRunsByDay(userId, program.days),
    // Fatto = una seduta completata per quel giorno dall'inizio della preparazione
    prisma.workoutSession.findMany({
      where: { userId, status: "COMPLETED", programDayId: { in: dayIds }, startedAt: { gte: prep.startedAt } },
      select: { programDayId: true, startedAt: true },
      orderBy: { startedAt: "asc" },
    }),
  ]);
  const exerciseMap = new Map(exercises.map((e) => [e.id, e]));
  const doneOn = new Map<string, string>();
  for (const s of sessions) if (s.programDayId && !doneOn.has(s.programDayId)) doneOn.set(s.programDayId, localDayKey(s.startedAt));

  const progress = prepProgress(prep.currentDay, program.days.length, program.frequency, program.durationWeeks);
  const today = localDayKey(new Date());

  return {
    kind,
    programId: program.id,
    currentDay: prep.currentDay,
    startedAt: prep.startedAt.toISOString(),
    raceDate: prep.raceDate ? prep.raceDate.toISOString().slice(0, 10) : null,
    today,
    todayWeekday: isoWeekday(today),
    weekdays: prep.weekdays,
    program: {
      name: program.name,
      description: program.description,
      frequency: program.frequency,
      durationWeeks: program.durationWeeks,
    },
    ...progress,
    phase: kind === "hyrox" ? hyroxPhase(progress.week) : null,
    days: program.days.map((day) => ({
      id: day.id,
      name: day.name,
      dayIndex: day.dayIndex,
      workoutType: day.workoutType,
      run: day.run,
      lastRun: lastRuns.get(day.id) ?? null,
      doneOn: doneOn.get(day.id) ?? null,
      exercises: day.exercises.map((ex) => ({ ...ex, exercise: exerciseMap.get(ex.exerciseId) ?? null })),
    })),
  };
}

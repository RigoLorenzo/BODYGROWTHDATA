import { prisma } from "./prisma";
import { advanceActiveProgram } from "./program-progress";
import { suggestedDayIndex } from "./plan-cycle";
import { isPureRunDay, isRunningSport } from "./run-workout";

/**
 * Una corsa appena registrata (orologio, Strava, a mano) segna come fatto il
 * giorno di corsa previsto dal piano attivo. Solo corse recenti: la
 * rilettura dello storico non deve far avanzare il piano.
 */
const RECENT_MS = 36 * 60 * 60 * 1000;

export async function linkRunToPlan(
  userId: string,
  run: { sessionId: string; startedAt: Date; sportType: string | null },
  now = new Date()
): Promise<string | null> {
  if (!isRunningSport(run.sportType)) return null;
  if (now.getTime() - run.startedAt.getTime() > RECENT_MS) return null;

  const active = await prisma.activeProgram.findUnique({
    where: { userId },
    select: {
      currentDay: true,
      startedAt: true,
      program: {
        select: { days: { orderBy: { dayIndex: "asc" }, select: { id: true, run: true, exercises: { select: { id: true } } } } },
      },
    },
  });
  if (!active || run.startedAt < active.startedAt) return null;
  const days = active.program.days;
  if (!days.length) return null;
  const day = days[suggestedDayIndex(active.currentDay, days.length)];
  if (!isPureRunDay(day)) return null;

  // Solo se la seduta non è già legata a un giorno (stessa corsa arrivata due volte)
  const linked = await prisma.workoutSession.updateMany({
    where: { id: run.sessionId, userId, programDayId: null },
    data: { programDayId: day.id },
  });
  if (linked.count === 0) return null;
  await advanceActiveProgram(userId, day.id);
  return day.id;
}

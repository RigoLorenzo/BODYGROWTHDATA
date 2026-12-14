import { prisma } from "./prisma";
import { advanceActiveProgram, advancePlans } from "./program-progress";
import { suggestedDayIndex } from "./plan-cycle";
import { isPureRunDay, isRunningSport } from "./run-workout";
import { nextPrepRunDay } from "./prep-program";

/**
 * Una corsa appena registrata (orologio, Strava, a mano) segna come fatto il
 * giorno di corsa previsto dal piano attivo o, se lì non c'è, dalla
 * preparazione (Hyrox). Solo corse recenti: la rilettura dello storico non
 * deve far avanzare il piano.
 */
const RECENT_MS = 36 * 60 * 60 * 1000;

interface RunRef {
  sessionId: string;
  startedAt: Date;
  sportType: string | null;
}

/** Solo se la seduta non è già legata a un giorno (stessa corsa arrivata due volte) */
async function linkSession(userId: string, sessionId: string, dayId: string): Promise<boolean> {
  const linked = await prisma.workoutSession.updateMany({
    where: { id: sessionId, userId, programDayId: null },
    data: { programDayId: dayId },
  });
  return linked.count > 0;
}

async function activeRunDay(userId: string, startedAt: Date) {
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
  if (!active || startedAt < active.startedAt) return null;
  const days = active.program.days;
  if (!days.length) return null;
  const day = days[suggestedDayIndex(active.currentDay, days.length)];
  return isPureRunDay(day) ? day : null;
}

export async function linkRunToPlan(userId: string, run: RunRef, now = new Date()): Promise<string | null> {
  if (!isRunningSport(run.sportType)) return null;
  if (now.getTime() - run.startedAt.getTime() > RECENT_MS) return null;

  const mainDay = await activeRunDay(userId, run.startedAt);
  if (mainDay) {
    if (!(await linkSession(userId, run.sessionId, mainDay.id))) return null;
    await advanceActiveProgram(userId, mainDay.id);
    return mainDay.id;
  }

  // Preparazione: la corsa si lega al giorno; avanza solo se il giorno è
  // tutto corsa. In una seduta mista (corsa + SkiErg) avanza la seduta in app.
  const prepDay = await nextPrepRunDay(userId, run.startedAt);
  if (!prepDay) return null;
  if (!(await linkSession(userId, run.sessionId, prepDay.id))) return null;
  if (isPureRunDay(prepDay)) await advancePlans(userId, prepDay.id);
  return prepDay.id;
}

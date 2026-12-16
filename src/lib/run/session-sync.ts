import { prisma } from "@/lib/prisma";
import { saveRun } from "./repository";
import { sessionRunTotals } from "./session-runs";

/** Margine attorno alla seduta: una corsa dell'orologio in questo intervallo è la stessa */
const WATCH_MARGIN_MS = 15 * 60_000;

/**
 * Dopo un allenamento in palestra con corsa dentro (es. 4 × 1 km in una
 * seduta ibrida): i metri corsi diventano anche una corsa, con passo, nella
 * sezione Corsa e per il Coach. Ripetibile: la corsa ricavata si ricrea a
 * ogni salvataggio. Se l'orologio ha già registrato la corsa vale quella.
 */
export async function syncSessionRun(userId: string, sessionId: string): Promise<void> {
  const session = await prisma.workoutSession.findFirst({
    where: { id: sessionId, userId, status: "COMPLETED" },
    select: {
      startedAt: true,
      endedAt: true,
      title: true,
      exercises: {
        select: { exercise: { select: { name: true } }, sets: { select: { distance: true, duration: true } } },
      },
    },
  });
  // Le corse ricavate prima (salvataggio ripetuto o seduta modificata)
  await prisma.workoutSession.deleteMany({ where: { userId, parentSessionId: sessionId, run: { source: "MANUAL" } } });
  if (!session) return;

  const totals = sessionRunTotals(session.exercises.map((e) => ({ name: e.exercise.name, sets: e.sets })));
  if (!totals) return;

  const end = session.endedAt ?? new Date(session.startedAt.getTime() + totals.movingTime * 1000);
  // Corsa dell'orologio già parte della seduta, o registrata in quegli orari
  const fromWatch = await prisma.runActivity.findFirst({
    where: {
      userId,
      source: { not: "MANUAL" },
      OR: [
        { session: { parentSessionId: sessionId } },
        {
          startedAt: {
            gte: new Date(session.startedAt.getTime() - WATCH_MARGIN_MS),
            lte: new Date(end.getTime() + WATCH_MARGIN_MS),
          },
        },
      ],
    },
    select: { id: true },
  });
  if (fromWatch) return;

  await saveRun(
    userId,
    {
      source: "MANUAL",
      name: session.title ? `Corsa · ${session.title}` : "Corsa nell'allenamento",
      sportType: totals.sportType,
      startedAt: session.startedAt,
      distance: totals.distance,
      movingTime: totals.movingTime,
      elapsedTime: totals.movingTime,
    },
    { parentSessionId: sessionId, updateStreak: false }
  );
}

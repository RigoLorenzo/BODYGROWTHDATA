import { prisma } from "@/lib/prisma";
import { localDate, localMidnight } from "@/lib/coach/data/periods";
import { isRunningSport } from "@/lib/run-workout";

/**
 * Corsa dell'orologio che fa parte di una seduta del piano (es. Hyrox:
 * "Test 5 km + SkiErg"). La corsa diventa una parte della seduta
 * (parentSessionId): un solo allenamento in storico, statistiche e
 * condivisione, mentre resta visibile nella sezione Corsa.
 *
 * Regola: stesso giorno locale, la seduta segue un giorno del piano che
 * prevede una corsa, e non ha già una corsa dell'orologio collegata.
 */

const DAY_RANGE_HOURS = 25;

/** [mezzanotte, mezzanotte successiva) del giorno locale di `instant` */
export function localDayRange(instant: Date, timeZone?: string): { start: Date; end: Date } {
  const start = localMidnight(localDate(instant, timeZone), timeZone);
  // +25 ore cade sempre nel giorno dopo, anche nei giorni di cambio dell'ora
  const end = localMidnight(localDate(new Date(start.getTime() + DAY_RANGE_HOURS * 3_600_000), timeZone), timeZone);
  return { start, end };
}

/** Parti già collegate dall'orologio (non le corse ricavate dagli esercizi) */
const watchPart = { run: { source: { not: "MANUAL" as const } } };

const closest = <T extends { startedAt: Date }>(items: T[], to: Date): T | undefined =>
  items.reduce<T | undefined>(
    (best, item) =>
      !best || Math.abs(item.startedAt.getTime() - to.getTime()) < Math.abs(best.startedAt.getTime() - to.getTime())
        ? item
        : best,
    undefined
  );

/** Giorni dello stesso piano: una corsa legata al giorno sbagliato si può correggere */
async function sameProgramDayIds(dayId: string): Promise<string[]> {
  const day = await prisma.programDay.findUnique({
    where: { id: dayId },
    select: { program: { select: { days: { select: { id: true } } } } },
  });
  return day?.program.days.map((d) => d.id) ?? [dayId];
}

async function attach(userId: string, runSessionId: string, parent: { id: string }) {
  const { count } = await prisma.workoutSession.updateMany({
    where: { id: runSessionId, userId, parentSessionId: null },
    // Il giorno del piano lo conta la seduta: la parte non lo ripete
    data: { parentSessionId: parent.id, programDayId: null },
  });
  return count > 0;
}

/**
 * Corsa appena arrivata: se quel giorno c'è una seduta del piano che prevede
 * la corsa, ne diventa parte. Restituisce la seduta, o null.
 */
export async function attachRunToPlanSession(
  userId: string,
  run: { sessionId: string; startedAt: Date; sportType: string | null }
): Promise<{ id: string; programDayId: string | null } | null> {
  if (!isRunningSport(run.sportType)) return null;
  const { start, end } = localDayRange(run.startedAt);
  const candidates = await prisma.workoutSession.findMany({
    where: {
      userId,
      id: { not: run.sessionId },
      status: { in: ["COMPLETED", "ACTIVE"] },
      parentSessionId: null,
      run: null,
      programDayId: { not: null },
      startedAt: { gte: start, lt: end },
      parts: { none: watchPart },
    },
    select: { id: true, startedAt: true, programDayId: true },
  });
  if (!candidates.length) return null;

  const days = await prisma.programDay.findMany({
    where: { id: { in: candidates.map((c) => c.programDayId!) } },
    select: { id: true, run: true },
  });
  const withRun = new Set(days.filter((d) => d.run != null).map((d) => d.id));
  const parent = closest(
    candidates.filter((c) => withRun.has(c.programDayId!)),
    run.startedAt
  );
  if (!parent) return null;
  return (await attach(userId, run.sessionId, parent)) ? parent : null;
}

/**
 * Seduta del piano appena completata: la corsa dell'orologio dello stesso
 * giorno (arrivata prima) ne diventa parte. Restituisce l'id della corsa.
 */
export async function attachDayRunToSession(userId: string, sessionId: string): Promise<string | null> {
  const session = await prisma.workoutSession.findFirst({
    where: { id: sessionId, userId, status: "COMPLETED", parentSessionId: null, run: null, programDayId: { not: null } },
    select: { id: true, startedAt: true, programDayId: true, parts: { where: watchPart, select: { id: true } } },
  });
  if (!session || session.parts.length) return null;
  const day = await prisma.programDay.findUnique({ where: { id: session.programDayId! }, select: { run: true } });
  if (day?.run == null) return null;

  const { start, end } = localDayRange(session.startedAt);
  const dayIds = await sameProgramDayIds(session.programDayId!);
  const runs = await prisma.runActivity.findMany({
    where: {
      userId,
      source: { not: "MANUAL" },
      startedAt: { gte: start, lt: end },
      session: {
        parentSessionId: null,
        // Libera, o legata a un giorno dello stesso piano (anche quello sbagliato)
        OR: [{ programDayId: null }, { programDayId: { in: dayIds } }],
      },
    },
    select: { id: true, sessionId: true, startedAt: true, sportType: true },
  });
  const run = closest(
    runs.filter((r) => isRunningSport(r.sportType)),
    session.startedAt
  );
  if (!run) return null;
  return (await attach(userId, run.sessionId, session)) ? run.id : null;
}

/**
 * Seduta eliminata: le corse ricavate dagli esercizi se ne vanno con lei,
 * quelle dell'orologio restano come corse a sé.
 */
export async function releaseSessionParts(userId: string, sessionId: string): Promise<void> {
  await prisma.workoutSession.updateMany({
    where: { userId, parentSessionId: sessionId, ...watchPart },
    data: { parentSessionId: null },
  });
  await prisma.workoutSession.deleteMany({ where: { userId, parentSessionId: sessionId } });
}

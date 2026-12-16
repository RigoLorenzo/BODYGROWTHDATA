import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";
import { splitDayName } from "./plan-format";
import { localDayRange } from "./run/session-parts";
import {
  combinedTitle,
  mergeShareWorkouts,
  timeOfDayTitle,
  withRunParts,
  zonedDateParts,
  type ShareWorkoutLike,
} from "./workout-share";

/**
 * Cosa finisce nell'immagine condivisa: una seduta (con le sue parti, es. la
 * corsa dell'orologio di un Hyrox) oppure tutte le sedute di un giorno.
 */
export type ShareScope = "session" | "day";

export interface ShareSubject {
  workout: ShareWorkoutLike;
  title: string;
}

const runSelect = { name: true, distance: true, movingTime: true, avgHeartRate: true, elevationGain: true } as const;

const sessionInclude = {
  exercises: {
    include: { exercise: true, sets: { orderBy: { setNumber: "asc" as const } } },
    orderBy: { orderIndex: "asc" as const },
  },
  personalRecords: { include: { exercise: true } },
  run: { select: runSelect },
  // Solo le corse dell'orologio: quelle ricavate dagli esercizi sono già negli esercizi
  parts: {
    where: { status: "COMPLETED" as const, run: { source: { not: "MANUAL" as const } } },
    select: { startedAt: true, endedAt: true, duration: true, run: { select: runSelect } },
  },
};

type Row = NonNullable<Awaited<ReturnType<typeof loadSessions>>>[number];

function loadSessions(where: Prisma.WorkoutSessionWhereInput) {
  return prisma.workoutSession.findMany({ where, include: sessionInclude, orderBy: { startedAt: "asc" } });
}

/** La seduta con le sue parti, come un allenamento solo */
const sessionWorkout = (row: Row): ShareWorkoutLike =>
  withRunParts({ ...row, runs: row.run ? [row.run] : [] }, row.parts);

async function dayNames(rows: Row[]) {
  const ids = Array.from(new Set(rows.map((r) => r.programDayId).filter((id): id is string => !!id)));
  if (!ids.length) return new Map<string, { name: string; dayIndex: number }>();
  const days = await prisma.programDay.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, dayIndex: true } });
  return new Map(days.map((d) => [d.id, d]));
}

/** Titolo come nell'app: il giorno del piano, il nome della corsa o l'ora del giorno */
function titleOf(row: Row, days: Map<string, { name: string; dayIndex: number }>, timeZone: string, short = false) {
  const day = row.programDayId ? days.get(row.programDayId) : undefined;
  if (day) {
    const split = splitDayName(day.name, day.dayIndex);
    return short ? split.code : split.title;
  }
  if (row.run) return row.run.name || "Corsa";
  if (row.title) return row.title;
  return timeOfDayTitle(zonedDateParts(row.startedAt, timeZone).hour);
}

/** Null se la seduta non è dell'utente */
export async function loadShareSubject(
  userId: string,
  sessionId: string,
  scope: ShareScope,
  timeZone: string
): Promise<ShareSubject | null> {
  const [anchor] = await loadSessions({ id: sessionId, userId });
  if (!anchor) return null;
  if (scope === "session") {
    const days = await dayNames([anchor]);
    return { workout: sessionWorkout(anchor), title: titleOf(anchor, days, timeZone) };
  }

  // La giornata: le sedute principali completate (le parti viaggiano con la loro seduta)
  const { start, end } = localDayRange(anchor.startedAt, timeZone);
  const rows = await loadSessions({
    userId,
    status: "COMPLETED",
    parentSessionId: null,
    startedAt: { gte: start, lt: end },
  });
  if (!rows.length) rows.push(anchor);
  const days = await dayNames(rows);
  const short = rows.length > 1;
  return {
    workout: mergeShareWorkouts(rows.map(sessionWorkout)),
    title: combinedTitle(rows.map((r) => titleOf(r, days, timeZone, short))),
  };
}

/** Quante sedute principali completate ci sono nel giorno della seduta (per "Condividi la giornata") */
export async function daySessionCount(userId: string, startedAt: Date, timeZone?: string): Promise<number> {
  const { start, end } = localDayRange(startedAt, timeZone);
  return prisma.workoutSession.count({
    where: { userId, status: "COMPLETED", parentSessionId: null, startedAt: { gte: start, lt: end } },
  });
}

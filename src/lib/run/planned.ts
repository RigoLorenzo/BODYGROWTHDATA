import { prisma } from "@/lib/prisma";
import { localDayKey } from "@/lib/coach/data/periods";
import { evaluateRun, isRunningSport, parseRunWorkout, summarizeRunWorkout, type RunResult, type RunWorkout } from "@/lib/run-workout";

/** "2026-12-05" → data salvata (mezzanotte UTC, colonna @db.Date) */
export const dayDate = (key: string) => new Date(`${key}T00:00:00.000Z`);
export const dateKey = (date: Date) => date.toISOString().slice(0, 10);

const DAY_MS = 86_400_000;

export interface PlannedRunView {
  id: string;
  date: string;
  name: string;
  workout: RunWorkout;
  sentAt: string | null;
  /** Corsa che l'ha completato, con l'esito rispetto al previsto */
  result: (RunResult & { runId: string; distance: number; movingTime: number; startedAt: string }) | null;
}

const viewSelect = {
  id: true,
  date: true,
  name: true,
  workout: true,
  sentAt: true,
  run: { select: { id: true, distance: true, movingTime: true, startedAt: true } },
} as const;

type Row = {
  id: string;
  date: Date;
  name: string;
  workout: unknown;
  sentAt: Date | null;
  run: { id: string; distance: number; movingTime: number; startedAt: Date } | null;
};

function toView(row: Row): PlannedRunView | null {
  const workout = parseRunWorkout(row.workout);
  if (!workout) return null;
  return {
    id: row.id,
    date: dateKey(row.date),
    name: row.name,
    workout,
    sentAt: row.sentAt?.toISOString() ?? null,
    result: row.run
      ? {
          runId: row.run.id,
          distance: row.run.distance,
          movingTime: row.run.movingTime,
          startedAt: row.run.startedAt.toISOString(),
          ...evaluateRun(workout, row.run),
        }
      : null,
  };
}

const views = (rows: Row[]) => rows.map(toView).filter((v): v is PlannedRunView => v !== null);

export async function createPlannedRun(userId: string, input: { date: string; workout: RunWorkout; name?: string | null }) {
  const row = await prisma.plannedRun.create({
    data: {
      userId,
      date: dayDate(input.date),
      name: (input.name?.trim() || summarizeRunWorkout(input.workout)).slice(0, 120),
      workout: input.workout,
    },
    select: viewSelect,
  });
  return toView(row)!;
}

export async function getPlannedRun(userId: string, id: string): Promise<PlannedRunView | null> {
  const row = await prisma.plannedRun.findFirst({ where: { id, userId }, select: viewSelect });
  return row ? toView(row) : null;
}

/** Da oggi in avanti, più quelli recenti (ultimi 14 giorni) già fatti o no */
export async function listPlannedRuns(userId: string, today = localDayKey(new Date())): Promise<PlannedRunView[]> {
  const rows = await prisma.plannedRun.findMany({
    where: { userId, date: { gte: new Date(dayDate(today).getTime() - 14 * DAY_MS) } },
    orderBy: [{ date: "asc" }, { createdAt: "asc" }],
    take: 60,
    select: viewSelect,
  });
  return views(rows);
}

/** Allenamento di corsa di oggi ancora da fare (il primo), per la Home */
export async function todayPlannedRun(userId: string, today = localDayKey(new Date())): Promise<PlannedRunView | null> {
  const row = await prisma.plannedRun.findFirst({
    where: { userId, date: dayDate(today) },
    orderBy: [{ runId: { sort: "asc", nulls: "first" } }, { createdAt: "asc" }],
    select: viewSelect,
  });
  return row ? toView(row) : null;
}

export async function deletePlannedRun(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.plannedRun.deleteMany({ where: { id, userId } });
  return count > 0;
}

export async function markPlannedRunSent(userId: string, id: string) {
  await prisma.plannedRun.updateMany({ where: { id, userId }, data: { sentAt: new Date() } });
}

/**
 * Una corsa appena arrivata (orologio, Strava, a mano) completa l'allenamento
 * previsto per quel giorno, o per il giorno prima se non era stato fatto.
 * Vale la corsa vera: se è diversa dal previsto, l'esito lo dice.
 */
export async function matchPlannedRun(
  userId: string,
  run: { id: string; startedAt: Date; sportType: string | null }
): Promise<string | null> {
  if (!isRunningSport(run.sportType)) return null;
  const day = dayDate(localDayKey(run.startedAt));
  const candidate = await prisma.plannedRun.findFirst({
    where: { userId, runId: null, date: { gte: new Date(day.getTime() - DAY_MS), lte: day } },
    orderBy: [{ date: "desc" }, { createdAt: "asc" }],
    select: { id: true },
  });
  if (!candidate) return null;
  // Solo se nel frattempo nessun'altra corsa l'ha preso (stessa corsa da due fonti)
  const { count } = await prisma.plannedRun.updateMany({ where: { id: candidate.id, runId: null }, data: { runId: run.id } });
  return count ? candidate.id : null;
}

import type { ActivitySource, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { shownWellnessSource } from "@/lib/devices/source";
import { updateUserStreak } from "@/lib/streak-calculator";
import { DEFAULT_MAX_HR, DEFAULT_RESTING_HR, trimp } from "./load";
import type { BestEffort, RunSplit } from "./track";
import { linkRunToPlan } from "@/lib/run-plan-link";
import { matchPlannedRun } from "./planned";
import { attachRunToPlanSession } from "./session-parts";
import { localDayKey } from "@/lib/coach/data/periods";
import { runSyncedMessage } from "@/lib/notifications/policy";
import { deliverSafely } from "@/lib/notifications/send";

/** Dati di una corsa, da qualsiasi fonte */
export interface RunInput {
  source: ActivitySource;
  externalId?: string | null;
  name: string;
  sportType?: string;
  startedAt: Date;
  distance: number;
  movingTime: number;
  elapsedTime: number;
  elevationGain?: number | null;
  avgHeartRate?: number | null;
  maxHeartRate?: number | null;
  avgCadence?: number | null;
  calories?: number | null;
  polyline?: string | null;
  splits?: RunSplit[] | null;
  bestEfforts?: BestEffort[] | null;
  detailed?: boolean;
  notes?: string | null;
  /** Nome generato (la fonte non ne ha uno): non sostituisce quello scelto nell'app */
  generatedName?: boolean;
}

/** FC a riposo misurata dallo smartwatch: mediana degli ultimi 30 giorni */
async function measuredRestingHr(userId: string): Promise<number | null> {
  const days = await prisma.wellnessDay.findMany({
    where: { userId, source: await shownWellnessSource(userId), restingHr: { not: null } },
    orderBy: { date: "desc" },
    take: 30,
    select: { restingHr: true },
  });
  const values = days.map((d) => d.restingHr!).sort((a, b) => a - b);
  return values.length >= 5 ? values[values.length >> 1] : null;
}

async function heartRateProfile(userId: string) {
  const profile = await prisma.profile.findUnique({
    where: { userId },
    select: { maxHeartRate: true, restingHeartRate: true },
  });
  return {
    max: profile?.maxHeartRate ?? DEFAULT_MAX_HR,
    // Senza valore impostato vale quello dell'orologio
    resting: profile?.restingHeartRate ?? (await measuredRestingHr(userId)) ?? DEFAULT_RESTING_HR,
  };
}

const DUPLICATE_WINDOW_MS = 2 * 60_000;
const SYNCED_SOURCES = new Set<ActivitySource>(["STRAVA", "MI_FITNESS", "GARMIN"]);

/**
 * Nuovo arrivo della stessa corsa dalla stessa fonte: un riepilogo non
 * cancella percorso e parziali già scaricati, e nome e note modificati
 * nell'app restano quando la fonte non li fornisce.
 */
function preserveOnUpdate<T extends Record<string, unknown>>(data: T, input: RunInput, wasDetailed: boolean): Partial<T> {
  const out: Partial<T> = { ...data };
  if (wasDetailed && !input.detailed) {
    for (const key of ["polyline", "splits", "bestEfforts", "detailed"]) delete out[key];
  }
  if (input.notes === undefined) delete out.notes;
  if (input.generatedName) delete out.name;
  return out;
}

const json = (v: unknown) => (v == null ? undefined : (v as Prisma.InputJsonValue));

/**
 * Salva (o aggiorna) una corsa e la sua seduta di allenamento: così conta per
 * streak, calendario e settimana come un allenamento in palestra.
 * Con externalId l'operazione è idempotente (stessa corsa Strava = stessa riga).
 */
export async function saveRun(
  userId: string,
  input: RunInput,
  opts: { updateStreak?: boolean; /** seduta in palestra da cui viene la corsa */ parentSessionId?: string } = {}
) {
  const hr = await heartRateProfile(userId);
  const load = trimp(input.movingTime, input.avgHeartRate, hr.max, hr.resting);
  const endedAt = new Date(input.startedAt.getTime() + input.elapsedTime * 1000);

  const runData = {
    name: input.name.slice(0, 200),
    sportType: input.sportType ?? "Run",
    startedAt: input.startedAt,
    distance: input.distance,
    movingTime: input.movingTime,
    elapsedTime: input.elapsedTime,
    elevationGain: input.elevationGain ?? null,
    avgHeartRate: input.avgHeartRate ?? null,
    maxHeartRate: input.maxHeartRate ?? null,
    avgCadence: input.avgCadence ?? null,
    calories: input.calories ?? null,
    polyline: input.polyline ?? null,
    splits: json(input.splits),
    bestEfforts: json(input.bestEfforts),
    detailed: input.detailed ?? false,
    trainingLoad: load,
    notes: input.notes ?? null,
  };
  const sessionData = {
    startedAt: input.startedAt,
    endedAt,
    duration: input.elapsedTime,
    activeSeconds: input.movingTime,
    status: "COMPLETED" as const,
    workoutType: "CARDIO" as const,
  };

  const sameExternal = input.externalId
    ? await prisma.runActivity.findUnique({
        where: { userId_source_externalId: { userId, source: input.source, externalId: input.externalId } },
        select: { id: true, sessionId: true, source: true, detailed: true },
      })
    : null;
  // Stessa corsa da un'altra fonte (es. Strava e file GPX): partenza entro 2 minuti
  const sameStart =
    sameExternal ??
    (await prisma.runActivity.findFirst({
      where: {
        userId,
        startedAt: {
          gte: new Date(input.startedAt.getTime() - DUPLICATE_WINDOW_MS),
          lte: new Date(input.startedAt.getTime() + DUPLICATE_WINDOW_MS),
        },
      },
      select: { id: true, sessionId: true, source: true, detailed: true },
    }));
  // Corsa registrata dentro un allenamento in palestra e arrivata anche dall'orologio
  const existing =
    sameStart ?? (SYNCED_SOURCES.has(input.source) ? await derivedRunDuring(userId, input.startedAt, endedAt) : null);
  // Le fonti collegate vincono su GPX e manuale: hanno più dati e si aggiornano
  const takeOver =
    !!existing && !sameExternal && SYNCED_SOURCES.has(input.source) && !SYNCED_SOURCES.has(existing.source);
  if (existing && !sameExternal && !takeOver) {
    return prisma.runActivity.findUniqueOrThrow({ where: { id: existing.id } });
  }

  const run = await prisma.$transaction(async (tx) => {
    if (existing) {
      // Presa dall'orologio, la corsa resta parte della seduta in palestra:
      // diventa una corsa dell'orologio e non si cancella più con lei
      await tx.workoutSession.update({ where: { id: existing.sessionId }, data: sessionData });
      return tx.runActivity.update({
        where: { id: existing.id },
        data: takeOver
          ? { ...runData, source: input.source, externalId: input.externalId ?? null }
          : preserveOnUpdate(runData, input, existing.detailed),
      });
    }
    const session = await tx.workoutSession.create({
      data: { ...sessionData, userId, parentSessionId: opts.parentSessionId ?? null },
    });
    return tx.runActivity.create({
      data: { ...runData, userId, sessionId: session.id, source: input.source, externalId: input.externalId ?? null },
    });
  });

  // Corsa nuova: può essere il giorno di corsa previsto dal piano. Non quella
  // ricavata da una seduta in palestra: il giorno lo conta già la seduta, e
  // segnarla su un giorno di corsa lo farebbe saltare.
  if (!existing) {
    await matchPlannedRun(userId, run).catch((error) => console.error("planned run match", error));
    const dayId = opts.parentSessionId ? null : await linkToPlan(userId, run);
    if (SYNCED_SOURCES.has(input.source)) await notifyRun(userId, run, dayId);
  }
  if (opts.updateStreak !== false) await updateUserStreak(userId);
  return run;
}

/**
 * Una corsa dell'orologio nel giorno di una seduta del piano che la prevede
 * (es. Hyrox "5 km + SkiErg") ne diventa parte; altrimenti segna il giorno
 * di corsa previsto. Restituisce il giorno del piano.
 */
async function linkToPlan(userId: string, run: { sessionId: string; startedAt: Date; sportType: string | null }) {
  try {
    const parent = await attachRunToPlanSession(userId, run);
    if (parent) return parent.programDayId;
    return await linkRunToPlan(userId, run);
  } catch (error) {
    console.error("run plan link", error);
    return null;
  }
}

/** Margine attorno alla seduta in palestra entro cui una corsa dell'orologio è la stessa */
const DERIVED_MARGIN_MS = 15 * 60_000;

/** Corsa ricavata da una seduta in palestra che si sovrappone a [start, end] */
function derivedRunDuring(userId: string, start: Date, end: Date) {
  return prisma.runActivity.findFirst({
    where: {
      userId,
      source: "MANUAL",
      session: {
        parent: {
          startedAt: { lte: new Date(end.getTime() + DERIVED_MARGIN_MS) },
          OR: [{ endedAt: null }, { endedAt: { gte: new Date(start.getTime() - DERIVED_MARGIN_MS) } }],
        },
      },
    },
    select: { id: true, sessionId: true, source: true, detailed: true },
  });
}

const NOTIFY_RECENT_MS = 36 * 60 * 60 * 1000;

/** Push per una corsa arrivata dall'orologio o da Strava (non per lo storico riletto) */
async function notifyRun(userId: string, run: { distance: number; movingTime: number; startedAt: Date }, dayId: string | null) {
  if (Date.now() - run.startedAt.getTime() > NOTIFY_RECENT_MS) return;
  const day = dayId ? await prisma.programDay.findUnique({ where: { id: dayId }, select: { name: true } }) : null;
  await deliverSafely(userId, runSyncedMessage({ ...run, day: localDayKey(run.startedAt), planDay: day?.name ?? null }));
}

/** Elimina la corsa insieme alla sua seduta */
export async function deleteRun(userId: string, runId: string): Promise<boolean> {
  const run = await prisma.runActivity.findFirst({ where: { id: runId, userId }, select: { sessionId: true } });
  if (!run) return false;
  await prisma.workoutSession.delete({ where: { id: run.sessionId } });
  await updateUserStreak(userId);
  return true;
}

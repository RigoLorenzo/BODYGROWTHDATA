export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withProgramDayNames } from "@/lib/program-day-names";
import { sportOf } from "@/lib/sports";
import { runningSportOf } from "@/lib/run/session-runs";

/** Massimo di sedute restituite: anni di allenamenti in poche decine di KB */
const LIMIT = 3000;

/**
 * Tutte le sedute completate in forma compatta (palestra, corsa, bici e
 * altre attività importate): le
 * statistiche si calcolano nel browser, nel fuso orario di chi guarda.
 */
export async function GET() {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sessions = await prisma.workoutSession.findMany({
    where: { userId: session.user.id, status: "COMPLETED", parentSessionId: null },
    orderBy: { startedAt: "desc" },
    take: LIMIT,
    select: {
      id: true,
      startedAt: true,
      endedAt: true,
      duration: true,
      totalVolume: true,
      totalSets: true,
      programDayId: true,
      workoutType: true,
      title: true,
      sportType: true,
      distance: true,
      run: { select: { id: true, name: true, distance: true, elapsedTime: true } },
      // Corsa dell'orologio unita alla seduta (es. Hyrox): km e tempo contano qui
      parts: {
        where: { status: "COMPLETED", run: { source: { not: "MANUAL" } } },
        select: { run: { select: { distance: true, elapsedTime: true } } },
      },
      exercises: { take: 1, orderBy: { orderIndex: "asc" }, select: { exercise: { select: { name: true } } } },
    },
  });
  const named = await withProgramDayNames(sessions);
  const hyroxDays = await hyroxDayIds(session.user.id);
  const meters = await sessionMeters(session.user.id);

  const items = named.map((s) => {
    const wall = s.endedAt ? Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 1000) : 0;
    const partRuns = s.parts.flatMap((p) => (p.run ? [p.run] : []));
    const partTime = partRuns.reduce((sum, r) => sum + r.elapsedTime, 0);
    // Bici e altre attività importate dall'orologio sono una terza categoria
    const kind = s.run ? "run" : s.workoutType === "CARDIO" && s.sportType ? "cardio" : "gym";
    const hyrox = !!s.programDayId && hyroxDays.has(s.programDayId);
    return {
      id: s.id,
      startedAt: s.startedAt.toISOString(),
      kind,
      sport: sportOf({ kind, sportType: s.sportType, hyrox }),
      stationDistance: meters.get(s.id)?.stations ?? 0,
      duration: (s.run?.elapsedTime ?? s.duration ?? wall) + partTime,
      volume: Math.round(s.totalVolume),
      sets: s.totalSets,
      distance: s.run?.distance ?? s.distance ?? 0,
      // Corsa dell'orologio unita alla seduta; senza, i metri di corsa registrati come serie
      runDistance: partRuns.length ? partRuns.reduce((sum, r) => sum + r.distance, 0) : meters.get(s.id)?.run ?? 0,
      title: s.run?.name ?? s.title ?? s.programDayName ?? s.exercises[0]?.exercise.name ?? "Allenamento",
      runId: s.run?.id ?? null,
    };
  });

  return NextResponse.json(items, { headers: { "Cache-Control": "private, max-age=60" } });
}

/** Giorni dei piani Hyrox dell'utente: preparazioni attive o piani con Hyrox nel nome */
async function hyroxDayIds(userId: string): Promise<Set<string>> {
  const days = await prisma.programDay.findMany({
    where: {
      program: {
        OR: [
          { preps: { some: { userId, kind: "hyrox" } } },
          { creatorId: userId, name: { contains: "hyrox", mode: "insensitive" } },
        ],
      },
    },
    select: { id: true },
  });
  return new Set(days.map((d) => d.id));
}

/**
 * Metri per seduta registrati come serie (riscaldamento escluso): corsa
 * (corsa, tapis roulant) e stazioni a distanza (SkiErg, vogatore, slitta…)
 */
async function sessionMeters(userId: string): Promise<Map<string, { run: number; stations: number }>> {
  const rows = await prisma.workoutExercise.findMany({
    where: {
      session: { userId, status: "COMPLETED", parentSessionId: null },
      sets: { some: { distance: { gt: 0 } } },
    },
    select: {
      sessionId: true,
      exercise: { select: { name: true } },
      sets: { where: { type: { not: "WARMUP" }, distance: { gt: 0 } }, select: { distance: true } },
    },
  });
  const totals = new Map<string, { run: number; stations: number }>();
  for (const row of rows) {
    const meters = row.sets.reduce((sum, set) => sum + (set.distance ?? 0), 0);
    const entry = totals.get(row.sessionId) ?? { run: 0, stations: 0 };
    if (runningSportOf(row.exercise.name)) entry.run += meters;
    else entry.stations += meters;
    totals.set(row.sessionId, entry);
  }
  return totals;
}

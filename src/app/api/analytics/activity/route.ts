export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withProgramDayNames } from "@/lib/program-day-names";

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

  const items = named.map((s) => {
    const wall = s.endedAt ? Math.round((s.endedAt.getTime() - s.startedAt.getTime()) / 1000) : 0;
    const partRuns = s.parts.flatMap((p) => (p.run ? [p.run] : []));
    const partTime = partRuns.reduce((sum, r) => sum + r.elapsedTime, 0);
    return {
      id: s.id,
      startedAt: s.startedAt.toISOString(),
      // Bici e altre attività importate dall'orologio sono una terza categoria
      kind: s.run ? "run" : s.workoutType === "CARDIO" && s.sportType ? "cardio" : "gym",
      duration: (s.run?.elapsedTime ?? s.duration ?? wall) + partTime,
      volume: Math.round(s.totalVolume),
      sets: s.totalSets,
      distance: s.run?.distance ?? s.distance ?? 0,
      runDistance: partRuns.reduce((sum, r) => sum + r.distance, 0),
      title: s.run?.name ?? s.title ?? s.programDayName ?? s.exercises[0]?.exercise.name ?? "Allenamento",
      runId: s.run?.id ?? null,
    };
  });

  return NextResponse.json(items, { headers: { "Cache-Control": "private, max-age=60" } });
}

import type { LastRunResult } from "@/types";
import { prisma } from "./prisma";
import { evaluateRun, parseRunWorkout } from "./run-workout";

/** Per ogni giorno di corsa: l'ultima corsa abbinata e com'è andata rispetto al previsto */
export async function lastRunsByDay(userId: string, days: { id: string; run: unknown }[]): Promise<Map<string, LastRunResult>> {
  const workouts = new Map(
    days.flatMap((d) => {
      const w = parseRunWorkout(d.run);
      return w ? [[d.id, w] as const] : [];
    })
  );
  if (workouts.size === 0) return new Map();

  const sessions = await prisma.workoutSession.findMany({
    where: { userId, programDayId: { in: Array.from(workouts.keys()) }, run: { isNot: null } },
    orderBy: { startedAt: "desc" },
    take: 50,
    select: { programDayId: true, startedAt: true, run: { select: { distance: true, movingTime: true } } },
  });

  const result = new Map<string, LastRunResult>();
  for (const s of sessions) {
    if (!s.programDayId || !s.run || result.has(s.programDayId)) continue;
    const evaluation = evaluateRun(workouts.get(s.programDayId)!, s.run);
    result.set(s.programDayId, {
      date: s.startedAt.toISOString(),
      distance: s.run.distance,
      movingTime: s.run.movingTime,
      ...evaluation,
    });
  }
  return result;
}

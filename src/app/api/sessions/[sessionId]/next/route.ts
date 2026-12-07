export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { nextTimePlan, recordExerciseCount, sessionVerdict } from "@/lib/progression";

interface Params {
  params: Promise<{ sessionId: string }>;
}

/** Dopo la seduta: frase di chiusura e pesi proposti per la prossima volta (doppia progressione sul piano) */
export async function GET(_req: Request, { params }: Params) {
  const { sessionId } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const workout = await prisma.workoutSession.findUnique({
    where: { id: sessionId, userId: session.user.id },
    select: {
      programDayId: true,
      personalRecords: { select: { exerciseId: true } },
      exercises: {
        orderBy: { orderIndex: "asc" },
        select: {
          exerciseId: true,
          exercise: { select: { name: true, nameIt: true } },
          sets: { select: { weight: true, reps: true, type: true } },
        },
      },
    },
  });
  if (!workout) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const targets = workout.programDayId
    ? await prisma.programExercise.findMany({
        where: { dayId: workout.programDayId },
        select: { exerciseId: true, repsMin: true, repsMax: true },
      })
    : [];
  const byExercise = new Map(targets.map((t) => [t.exerciseId, t]));
  const next = nextTimePlan(
    workout.exercises.map((ex) => ({
      name: ex.exercise.nameIt ?? ex.exercise.name,
      sets: ex.sets,
      repsMin: byExercise.get(ex.exerciseId)?.repsMin,
      repsMax: byExercise.get(ex.exerciseId)?.repsMax,
    }))
  );
  return NextResponse.json({ verdict: sessionVerdict(recordExerciseCount(workout.personalRecords), next), next }, { headers: { "Cache-Control": "no-store" } });
}

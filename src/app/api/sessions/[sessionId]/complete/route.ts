export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { recordEvent } from "@/lib/events/record";
import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { finalizeSession } from "@/lib/session-manager";
import { advancePlans } from "@/lib/program-progress";
import { cleanNote } from "@/lib/exercise-notes";
import { syncSessionRun } from "@/lib/run/session-sync";
import { attachDayRunToSession } from "@/lib/run/session-parts";
import { daySessionCount } from "@/lib/share-subject";

interface Params { params: Promise<{ sessionId: string }> }

interface IncomingSet {
  setNumber: number;
  type?: string;
  weight?: number;
  reps?: number;
  rpe?: number;
  restSeconds?: number;
  /** metri, secondi, calorie (esercizi non a peso × ripetizioni) */
  distance?: number;
  duration?: number;
  calories?: number;
}

/** Valore positivo e plausibile, altrimenti null */
const metric = (value: unknown, max: number, integer = false) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 && value <= max ? (integer ? Math.round(value) : value) : null;

interface IncomingExercise {
  exerciseId: string;
  orderIndex: number;
  restTimerSeconds?: number;
  restAfterSeconds?: number;
  workSeconds?: number;
  notes?: string | null;
  /** esercizio del catalogo con cui era in superset */
  supersetWith?: string | null;
  sets: IncomingSet[];
}

export async function POST(req: Request, { params }: Params) {
  const { sessionId } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Prima di toccare qualsiasi dato: l'allenamento deve essere dell'utente
  const owned = await prisma.workoutSession.findFirst({
    where: { id: sessionId, userId: session.user.id },
    select: { id: true, status: true, programDayId: true },
  });
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const wasActive = owned.status === "ACTIVE";

  try {
    const body = await req.json().catch(() => ({}));
    const exercises: IncomingExercise[] = body.exercises ?? [];
    const totalRestSeconds = Number.isFinite(body.totalRestSeconds)
      ? Math.max(0, Math.round(body.totalRestSeconds))
      : 0;

    if (exercises.length > 0) {
      await prisma.$transaction(async (tx) => {
        // Remove any pre-existing exercises (idempotent re-submit)
        await tx.workoutExercise.deleteMany({ where: { sessionId } });

        for (const ex of exercises) {
          const workoutEx = await tx.workoutExercise.create({
            data: {
              sessionId,
              exerciseId: ex.exerciseId,
              orderIndex: ex.orderIndex,
              restTimerSeconds: ex.restTimerSeconds ?? 90,
              restAfterSeconds: ex.restAfterSeconds ?? null,
              workSeconds: ex.workSeconds ?? null,
              notes: typeof ex.notes === "string" ? cleanNote(ex.notes) : null,
              supersetWith: typeof ex.supersetWith === "string" ? ex.supersetWith.slice(0, 60) : null,
            },
          });

          for (const s of ex.sets) {
            const weight = s.weight ?? 0;
            const reps = s.reps ?? 0;
            await tx.set.create({
              data: {
                workoutExerciseId: workoutEx.id,
                setNumber: s.setNumber,
                type: (s.type as "WARMUP" | "WORKING" | "DROPSET" | "FAILURE" | "MYOREP") ?? "WORKING",
                weight: weight || null,
                reps: reps || null,
                rpe: s.rpe ?? null,
                restSeconds: s.restSeconds ?? null,
                distance: metric(s.distance, 1_000_000),
                duration: metric(s.duration, 86_400, true),
                calories: metric(s.calories, 10_000, true),
                volume: weight * reps,
              },
            });
          }
        }
      });
    }

    // Deviation tracking: compare actual vs. planned if session was linked to a plan day
    if (owned.programDayId) {
      const planDay = await prisma.programDay.findUnique({
        where: { id: owned.programDayId },
        include: { exercises: { select: { exerciseId: true } } },
      });
      if (planDay) {
        const plannedIds = new Set(planDay.exercises.map((e) => e.exerciseId));
        const doneIds = new Set(exercises.map((e) => e.exerciseId));
        const missing = Array.from(plannedIds).filter((id) => !doneIds.has(id));
        const extra = Array.from(doneIds).filter((id) => !plannedIds.has(id));
        if (missing.length > 0 || extra.length > 0) {
          const current = await prisma.workoutSession.findUnique({ where: { id: sessionId }, select: { notes: true } });
          const deviationNote = `[DEVIAZIONE: mancanti=${missing.length}, extra=${extra.length}]`;
          await prisma.workoutSession.update({
            where: { id: sessionId },
            data: { notes: current?.notes ? `${current.notes}\n${deviationNote}` : deviationNote },
          });
        }
      }
    }

    await finalizeSession(sessionId, session.user.id, {
      restSeconds: totalRestSeconds,
      endedAt: typeof body.endedAt === "string" ? body.endedAt.slice(0, 40) : null,
      estimate: body.estimate === true,
    });

    // La corsa dell'orologio prevista dal giorno (es. Hyrox) diventa parte della seduta
    await attachDayRunToSession(session.user.id, sessionId).catch((error) => console.error("session run part", error));
    // I metri di corsa della seduta finiscono anche tra le corse
    await syncSessionRun(session.user.id, sessionId).catch((error) => console.error("session run", error));

    // La bozza non serve più: l'allenamento ora è nelle tabelle definitive
    await prisma.workoutSession.update({ where: { id: sessionId }, data: { draft: Prisma.DbNull } });

    // Il piano avanza solo a allenamento completato (e una volta sola)
    if (wasActive && owned.programDayId) {
      await advancePlans(session.user.id, owned.programDayId);
    }
    if (wasActive) {
      await recordEvent(session.user.id, "session_completed", {
        fromPlan: Boolean(owned.programDayId),
        exercises: exercises.length,
        sets: exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
      });
    }

    const fullWorkout = await prisma.workoutSession.findUnique({
      where: { id: sessionId },
      include: {
        exercises: {
          include: {
            exercise: true,
            sets: { orderBy: { setNumber: "asc" } },
          },
          orderBy: { orderIndex: "asc" },
        },
        personalRecords: { include: { exercise: true } },
        // Corsa dell'orologio unita alla seduta: il riepilogo la mostra subito
        parts: {
          where: { status: "COMPLETED", run: { source: { not: "MANUAL" } } },
          select: {
            id: true,
            startedAt: true,
            endedAt: true,
            duration: true,
            run: { select: { id: true, name: true, distance: true, movingTime: true, avgHeartRate: true, elevationGain: true } },
          },
        },
      },
    });
    const daySessions = fullWorkout ? await daySessionCount(session.user.id, fullWorkout.startedAt) : 1;
    return NextResponse.json({ ...fullWorkout, daySessions });
  } catch (err) {
    console.error("complete session error", err);
    return NextResponse.json({ error: "Failed to finalize session" }, { status: 500 });
  }
}

export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { recordEvent } from "@/lib/events/record";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { withProgramDayNames } from "@/lib/program-day-names";
import { z } from "zod";
import type { MuscleGroup } from "@prisma/client";
import { clampInt, parseInstant } from "@/lib/query-params";
import { draftProgress } from "@/lib/session-draft";

const createSessionSchema = z.object({
  workoutType: z.enum(["PUSH", "PULL", "LEGS", "UPPER", "LOWER", "FULL_BODY", "CARDIO", "CUSTOM"]).optional(),
  templateId: z.string().optional(),
  programDayId: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const data = createSessionSchema.parse(body);

  const existing = await prisma.workoutSession.findFirst({
    where: { userId: session.user.id, status: "ACTIVE" },
    select: {
      id: true,
      startedAt: true,
      workoutType: true,
      programDayId: true,
      draft: true,
      _count: { select: { exercises: true } },
    },
  });
  if (existing) {
    // Finché la seduta è aperta le serie vivono nella bozza, non negli esercizi salvati
    const progress = draftProgress(existing.draft);
    // Il client usa questi dati per proporre di riprendere o scartare
    // l'allenamento rimasto aperto (magari su un altro dispositivo).
    return NextResponse.json(
      {
        error: "Workout already in progress",
        activeSession: {
          id: existing.id,
          startedAt: existing.startedAt,
          workoutType: existing.workoutType,
          programDayId: existing.programDayId,
          exerciseCount: Math.max(existing._count.exercises, progress.exercises),
          doneSets: progress.doneSets,
        },
      },
      { status: 409 }
    );
  }

  const workout = await prisma.workoutSession.create({
    data: {
      userId: session.user.id,
      status: "ACTIVE",
      workoutType: data.workoutType ?? "CUSTOM",
      notes: data.notes,
      templateId: data.templateId,
      programDayId: data.programDayId,
    },
  });
  await recordEvent(session.user.id, "session_started", {
    fromPlan: Boolean(data.programDayId),
    workoutType: workout.workoutType,
  });

  return NextResponse.json(workout, { status: 201 });
}

export async function GET(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  // Limiti espliciti: niente pagine enormi né offset negativi
  const limit = clampInt(searchParams.get("limit"), 20, 1, 100);
  const offset = clampInt(searchParams.get("offset"), 0, 0, 100_000);
  const muscle = searchParams.get("muscle") ?? undefined;
  // Periodo opzionale [from, to) in ISO 8601: lo storico filtrato dal Riepilogo.
  // Il client manda gli istanti della sua mezzanotte locale, non quella del server.
  const from = parseInstant(searchParams.get("from"));
  const to = parseInstant(searchParams.get("to"));

  const workouts = await prisma.workoutSession.findMany({
    where: {
      userId: session.user.id,
      status: { not: "ABANDONED" },
      // Le parti (corsa di un Hyrox, metri corsi in palestra) stanno nella loro seduta
      parentSessionId: null,
      ...(from || to ? { startedAt: { ...(from ? { gte: from } : {}), ...(to ? { lt: to } : {}) } } : {}),
      ...(muscle ? { exercises: { some: { exercise: { primaryMuscle: muscle as MuscleGroup } } } } : {}),
    },
    orderBy: { startedAt: "desc" },
    take: limit,
    skip: offset,
    include: {
      exercises: {
        include: {
          exercise: { select: { name: true, primaryMuscle: true } },
          sets: { where: { type: "WORKING" } },
        },
      },
      run: { select: { id: true, name: true, distance: true, movingTime: true } },
      parts: {
        where: { status: "COMPLETED", run: { source: { not: "MANUAL" } } },
        select: { run: { select: { distance: true } } },
      },
      _count: { select: { personalRecords: true } },
    },
  });

  return NextResponse.json(await withProgramDayNames(workouts));
}


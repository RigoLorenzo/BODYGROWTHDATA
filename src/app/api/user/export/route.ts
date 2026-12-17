export const runtime = "nodejs";
export const maxDuration = 60;
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PRIVACY_VERSION } from "@/lib/legal";

/**
 * Tutti i dati dell'utente in JSON (diritto di accesso e portabilità, art. 15
 * e 20 GDPR). Esclusi i segreti: password, token dei servizi collegati e
 * chiavi delle notifiche.
 */
export async function GET() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const userId = session.user.id;
  const where = { userId };

  const [
    user,
    profile,
    preferences,
    goals,
    workouts,
    records,
    measurements,
    programs,
    customExercises,
    runs,
    plannedRuns,
    wellnessDays,
    sleepSessions,
    coachThreads,
    athleteBrief,
    planImports,
    productEvents,
    devices,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        name: true,
        email: true,
        image: true,
        createdAt: true,
        trainingStyle: true,
        wellnessSource: true,
        notificationPrefs: true,
        privacyAcceptedAt: true,
        privacyVersion: true,
        coachConsentAt: true,
      },
    }),
    prisma.profile.findUnique({ where }),
    prisma.preferences.findUnique({ where }),
    prisma.goal.findMany({ where }),
    prisma.workoutSession.findMany({
      where,
      orderBy: { startedAt: "asc" },
      include: { exercises: { include: { sets: true, exercise: { select: { name: true, nameIt: true } } } } },
    }),
    prisma.personalRecord.findMany({ where }),
    prisma.bodyMeasurement.findMany({ where }),
    prisma.program.findMany({ where: { creatorId: userId }, include: { days: { include: { exercises: true } } } }),
    prisma.exercise.findMany({ where: { createdById: userId } }),
    prisma.runActivity.findMany({ where, orderBy: { startedAt: "asc" } }),
    prisma.plannedRun.findMany({ where, orderBy: { date: "asc" } }),
    prisma.wellnessDay.findMany({ where, orderBy: { date: "asc" } }),
    prisma.sleepSession.findMany({ where }),
    prisma.coachThread.findMany({ where, include: { messages: { orderBy: { createdAt: "asc" } }, proposals: true } }),
    prisma.athleteBrief.findUnique({ where }),
    prisma.planImport.findMany({ where }),
    prisma.productEvent.findMany({ where, orderBy: { createdAt: "asc" } }),
    Promise.all([
      prisma.stravaConnection.findUnique({ where, select: { createdAt: true } }),
      prisma.miFitnessConnection.findUnique({ where, select: { createdAt: true } }),
      prisma.garminConnection.findUnique({ where, select: { createdAt: true } }),
    ]),
  ]);

  const [strava, miFitness, garmin] = devices;
  const body = {
    exportedAt: new Date().toISOString(),
    privacyVersion: PRIVACY_VERSION,
    user,
    profile,
    preferences,
    goals,
    workouts,
    personalRecords: records,
    bodyMeasurements: measurements,
    programs,
    customExercises,
    runs,
    plannedRuns,
    wellnessDays,
    sleepSessions,
    coach: { threads: coachThreads, athleteBrief },
    planImports,
    productEvents,
    connectedServices: { strava: Boolean(strava), miFitness: Boolean(miFitness), garmin: Boolean(garmin) },
  };

  const date = new Date().toISOString().slice(0, 10);
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bodygrowth-dati-${date}.json"`,
      "Cache-Control": "no-store",
    },
  });
}

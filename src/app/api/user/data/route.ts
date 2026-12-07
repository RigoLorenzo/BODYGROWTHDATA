export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DELETE_CONFIRMATION } from "@/lib/legal";

const bodySchema = z.object({ confirm: z.literal(DELETE_CONFIRMATION) });

/** Elimina i dati di allenamento e di salute; l'account resta. Serve la parola di conferma. */
export async function DELETE(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Scrivi ${DELETE_CONFIRMATION} per confermare` }, { status: 400 });

  const userId = session.user.id;

  // Delete in dependency order
  await prisma.$transaction([
    prisma.personalRecord.deleteMany({ where: { userId } }),
    prisma.bodyMeasurement.deleteMany({ where: { userId } }),
    prisma.streak.deleteMany({ where: { userId } }),
    prisma.userAchievement.deleteMany({ where: { userId } }),
    prisma.notification.deleteMany({ where: { userId } }),
    prisma.workoutShare.deleteMany({ where: { userId } }),
    prisma.activeProgram.deleteMany({ where: { userId } }),
    prisma.workoutSession.deleteMany({ where: { userId } }),
    // Dati salute dello smartwatch: sensibili, vanno via con il resto
    prisma.wellnessDay.deleteMany({ where: { userId } }),
    prisma.sleepSession.deleteMany({ where: { userId } }),
    // Conversazioni con il Coach (con messaggi e proposte) e la sua memoria dell'atleta
    prisma.coachThread.deleteMany({ where: { userId } }),
    prisma.athleteBrief.deleteMany({ where: { userId } }),
    prisma.miFitnessConnection.updateMany({
      where: { userId },
      data: { wellnessSyncedUntil: null, wellnessSyncedFrom: null, wellnessHrFrom: null, wellnessHrUntil: null },
    }),
    prisma.garminConnection.updateMany({
      where: { userId },
      data: { wellnessSyncedUntil: null, wellnessSyncedFrom: null, wellnessHrFrom: null, wellnessHrUntil: null },
    }),
  ]);

  return NextResponse.json({ success: true });
}

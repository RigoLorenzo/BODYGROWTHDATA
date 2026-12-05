export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DELETE_CONFIRMATION } from "@/lib/legal";

const bodySchema = z.object({ confirm: z.literal(DELETE_CONFIRMATION) });

/**
 * Elimina l'account e tutti i dati (diritto alla cancellazione). Le tabelle
 * dell'utente si cancellano a cascata; i piani vanno tolti prima perché il
 * piano attivo li referenzia senza cascata.
 */
export async function DELETE(req: Request) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: `Scrivi ${DELETE_CONFIRMATION} per confermare` }, { status: 400 });

  const userId = session.user.id;
  await prisma.$transaction(
    async (tx) => {
      await tx.activeProgram.deleteMany({ where: { userId } });
      await tx.program.deleteMany({ where: { creatorId: userId } });
      await tx.workoutSession.deleteMany({ where: { userId } });
      await tx.personalRecord.deleteMany({ where: { userId } });
      await deleteOwnExercises(tx, userId);
      await tx.user.delete({ where: { id: userId } });
    },
    { timeout: 20_000 }
  );
  return NextResponse.json({ ok: true });
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

/**
 * Esercizi creati dall'utente: si cancellano, tranne quelli che compaiono nei
 * piani o negli allenamenti di altri (piani condivisi e copiati), che restano
 * senza autore per non rompere i loro dati.
 */
async function deleteOwnExercises(tx: Tx, userId: string) {
  const own = await tx.exercise.findMany({ where: { createdById: userId }, select: { id: true } });
  if (own.length === 0) return;
  const ids = own.map((e) => e.id);
  const where = { exerciseId: { in: ids } };
  const [inWorkouts, inRecords, inPrograms] = await Promise.all([
    tx.workoutExercise.findMany({ where, select: { exerciseId: true }, distinct: ["exerciseId"] }),
    tx.personalRecord.findMany({ where, select: { exerciseId: true }, distinct: ["exerciseId"] }),
    tx.programExercise.findMany({ where, select: { exerciseId: true }, distinct: ["exerciseId"] }),
  ]);
  const shared = new Set([...inWorkouts, ...inRecords, ...inPrograms].map((r) => r.exerciseId));
  await tx.exercise.deleteMany({ where: { id: { in: ids.filter((id) => !shared.has(id)) } } });
}

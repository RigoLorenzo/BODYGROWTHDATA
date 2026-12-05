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
  await prisma.$transaction([
    prisma.activeProgram.deleteMany({ where: { userId } }),
    prisma.program.deleteMany({ where: { creatorId: userId } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
  return NextResponse.json({ ok: true });
}

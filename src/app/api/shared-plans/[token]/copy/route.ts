export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createProgram } from "@/lib/program-writer";
import { copyInput, PROGRAM_WITH_DAYS } from "@/lib/program-copy";

interface Params { params: Promise<{ token: string }> }

/** Salva tra i propri piani (non attivo) un piano ricevuto con un link */
export async function POST(_req: Request, { params }: Params) {
  const { token } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Accedi per salvare il piano" }, { status: 401 });
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(token)) return NextResponse.json({ error: "Link non valido" }, { status: 404 });

  const source = await prisma.program.findUnique({ where: { shareToken: token }, include: PROGRAM_WITH_DAYS });
  if (!source) return NextResponse.json({ error: "Questo link non è più attivo" }, { status: 404 });

  // Esercizi personalizzati di chi condivide: non sono visibili a chi riceve, quindi restano fuori
  const ids = Array.from(new Set(source.days.flatMap((d) => d.exercises.map((e) => e.exerciseId))));
  const usable = new Set(
    (
      await prisma.exercise.findMany({
        where: { id: { in: ids }, OR: [{ isPublic: true }, { createdById: session.user.id }, { isCustom: false }] },
        select: { id: true },
      })
    ).map((e) => e.id)
  );
  const input = copyInput(source, source.name);
  const skipped = input.days.reduce((n, d) => n + d.exercises.filter((e) => !usable.has(e.exerciseId)).length, 0);
  input.days = input.days.map((d) => ({ ...d, exercises: d.exercises.filter((e) => usable.has(e.exerciseId)) }));

  const copy = await prisma.$transaction((tx) => createProgram(tx, session.user.id, input));
  return NextResponse.json({ id: copy.id, skipped }, { status: 201 });
}

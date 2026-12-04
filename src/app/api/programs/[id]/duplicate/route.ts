export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { createProgram } from "@/lib/program-writer";
import { copyInput, PROGRAM_WITH_DAYS } from "@/lib/program-copy";

interface Params { params: Promise<{ id: string }> }

const copyName = (name: string) => {
  const suffix = " (copia)";
  return name.slice(0, 100 - suffix.length) + suffix;
};

/** Crea una copia indipendente del piano (non attiva), da modificare liberamente */
export async function POST(_req: Request, { params }: Params) {
  const { id } = await params;
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const source = await prisma.program.findFirst({ where: { id, creatorId: session.user.id }, include: PROGRAM_WITH_DAYS });
  if (!source) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const copy = await prisma.$transaction((tx) => createProgram(tx, session.user.id, copyInput(source, copyName(source.name))));
  return NextResponse.json({ id: copy.id, name: copy.name }, { status: 201 });
}

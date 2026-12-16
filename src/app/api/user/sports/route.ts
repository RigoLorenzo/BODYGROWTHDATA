export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { SPORTS } from "@/lib/sports";

const bodySchema = z.object({ sports: z.array(z.enum(SPORTS)).max(SPORTS.length) });

/** Sport scelti dall'utente (vuoto: si deducono dagli allenamenti) */
export async function GET() {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { sports: true } });
  return NextResponse.json({ sports: user?.sports ?? [] });
}

/** Sceglie gli sport: cambia solo cosa mostra il Riepilogo, i dati restano tutti */
export async function PUT(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Sport non validi" }, { status: 400 });
  const sports = SPORTS.filter((s) => parsed.data.sports.includes(s));
  await prisma.user.update({ where: { id: session.user.id }, data: { sports } });
  return NextResponse.json({ sports });
}

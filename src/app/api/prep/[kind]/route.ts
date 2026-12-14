export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isPrepKind } from "@/lib/prep";
import { activatePrep } from "@/lib/prep-program";
import { prepView } from "@/lib/prep-view";

interface Params { params: Promise<{ kind: string }> }

async function context(params: Params["params"]) {
  const { kind } = await params;
  const session = await auth().catch(() => null);
  if (!session) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  if (!isPrepKind(kind)) return { error: NextResponse.json({ error: "Not found" }, { status: 404 }) } as const;
  return { userId: session.user.id, kind } as const;
}

export async function GET(_req: Request, { params }: Params) {
  const ctx = await context(params);
  if ("error" in ctx) return ctx.error;
  return NextResponse.json(await prepView(ctx.userId, ctx.kind));
}

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)));

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("raceDate"), raceDate: isoDay.nullable() }),
  z.object({ action: z.literal("activate"), programId: z.string().min(1) }),
  z.object({ action: z.literal("restart") }),
  z.object({ action: z.literal("deactivate") }),
]);

export async function POST(req: Request, { params }: Params) {
  const ctx = await context(params);
  if ("error" in ctx) return ctx.error;
  const { userId, kind } = ctx;

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dati non validi" }, { status: 400 });
  const body = parsed.data;
  const where = { userId_kind: { userId, kind } };

  if (body.action === "deactivate") {
    await prisma.prepProgram.deleteMany({ where: { userId, kind } });
    return NextResponse.json({ success: true });
  }

  if (body.action === "activate") {
    const program = await prisma.program.findFirst({ where: { id: body.programId, creatorId: userId }, select: { id: true } });
    if (!program) return NextResponse.json({ error: "Program not found" }, { status: 404 });
    // Un piano è o il piano attivo o una preparazione, non entrambi
    const isMain = await prisma.activeProgram.findFirst({ where: { userId, programId: program.id }, select: { id: true } });
    if (isMain) return NextResponse.json({ error: "È già il piano attivo" }, { status: 409 });
    await activatePrep(prisma, userId, kind, program.id);
    return NextResponse.json({ success: true });
  }

  const prep = await prisma.prepProgram.findUnique({ where, select: { id: true } });
  if (!prep) return NextResponse.json({ error: "Nessuna preparazione attiva" }, { status: 404 });

  if (body.action === "restart") {
    await prisma.prepProgram.update({ where, data: { currentDay: 0, startedAt: new Date() } });
  } else {
    const raceDate = body.raceDate ? new Date(`${body.raceDate}T00:00:00Z`) : null;
    await prisma.prepProgram.update({ where, data: { raceDate } });
  }
  return NextResponse.json({ success: true });
}

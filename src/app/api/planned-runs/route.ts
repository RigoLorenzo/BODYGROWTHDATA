export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { runWorkoutSchema } from "@/lib/run-workout";
import { createPlannedRun, listPlannedRuns } from "@/lib/run/planned";

const bodySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  name: z.string().trim().max(120).nullish(),
  workout: runWorkoutSchema,
});

/** Allenamenti di corsa preparati: da oggi in avanti più gli ultimi 14 giorni */
export async function GET() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json(await listPlannedRuns(session.user.id));
}

export async function POST(req: Request) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Allenamento non valido" }, { status: 400 });
  return NextResponse.json(await createPlannedRun(session.user.id, parsed.data), { status: 201 });
}

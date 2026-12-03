export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { importErrorResponse } from "@/lib/plan-import/http";
import { applyImport } from "@/lib/plan-import/store";

const bodySchema = z.object({
  answers: z
    .record(z.string().max(64), z.string().max(64))
    .refine((a) => Object.keys(a).length <= 500, "Troppe risposte"),
});

/** Risposte alle domande → piano creato e attivato */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Risposte non valide." }, { status: 400 });
  try {
    return NextResponse.json(await applyImport(session.user.id, (await params).id, parsed.data.answers));
  } catch (error) {
    return importErrorResponse(error);
  }
}

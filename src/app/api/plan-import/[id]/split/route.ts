export const runtime = "nodejs";
export const maxDuration = 300;
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { importErrorResponse } from "@/lib/plan-import/http";
import { resplitImport } from "@/lib/plan-import/store";

const bodySchema = z.object({ days: z.number().int().min(1).max(7) });

/** L'utente ha detto in quanti giorni è diviso il piano: si rilegge */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Scegli da 1 a 7 giorni." }, { status: 400 });
  try {
    return NextResponse.json(await resplitImport(session.user.id, (await params).id, parsed.data.days));
  } catch (error) {
    return importErrorResponse(error);
  }
}

export const runtime = "nodejs";
export const maxDuration = 300;
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { hasCoachConsent } from "@/lib/coach/access";
import { AI_CONSENT_REQUIRED } from "@/lib/legal";
import { importErrorResponse } from "@/lib/plan-import/http";
import { resplitImport } from "@/lib/plan-import/store";

const bodySchema = z.object({ days: z.number().int().min(1).max(7) });

/** L'utente ha detto in quanti giorni è diviso il piano: si rilegge */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!(await hasCoachConsent(session.user.id))) {
    return NextResponse.json(
      { error: "Per leggere il piano con l'AI serve il tuo consenso all'invio dei dati.", code: AI_CONSENT_REQUIRED },
      { status: 403 }
    );
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Scegli da 1 a 7 giorni." }, { status: 400 });
  try {
    return NextResponse.json(await resplitImport(session.user.id, (await params).id, parsed.data.days));
  } catch (error) {
    return importErrorResponse(error);
  }
}

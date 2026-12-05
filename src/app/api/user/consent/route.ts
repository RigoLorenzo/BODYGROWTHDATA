export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { PRIVACY_VERSION } from "@/lib/legal";

const bodySchema = z.discriminatedUnion("scope", [
  // Informativa + consenso esplicito ai dati sulla salute: entrambi obbligatori
  z.object({ scope: z.literal("privacy"), privacy: z.literal(true), health: z.literal(true) }),
  // Coach: facoltativo e revocabile in ogni momento
  z.object({ scope: z.literal("coach"), granted: z.boolean() }),
]);

/** Stato dei consensi dell'utente collegato */
export async function GET() {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, privacyAcceptedAt: true, privacyVersion: true, coachConsentAt: true },
  });
  if (!user) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json(user);
}

/** Registra o revoca un consenso */
export async function POST(req: Request) {
  const session = await auth().catch(() => null);
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Consenso non valido" }, { status: 400 });

  const now = new Date();
  const data =
    parsed.data.scope === "privacy"
      ? { privacyAcceptedAt: now, privacyVersion: PRIVACY_VERSION }
      : { coachConsentAt: parsed.data.granted ? now : null };
  await prisma.user.update({ where: { id: session.user.id }, data });
  return NextResponse.json({ ok: true });
}

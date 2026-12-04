export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAllowedEndpoint } from "@/lib/notifications/send";

const MAX_DEVICES = 10;

const subscriptionSchema = z.object({
  endpoint: z.string().url().max(1000).refine(isAllowedEndpoint, "Servizio push non riconosciuto"),
  keys: z.object({
    p256dh: z.string().min(20).max(200),
    auth: z.string().min(8).max(100),
  }),
});

/** Iscrive questo browser alle notifiche push dell'utente */
export async function POST(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = subscriptionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Iscrizione non valida" }, { status: 400 });
  const userId = session.user.id;
  const { endpoint, keys } = parsed.data;
  const userAgent = req.headers.get("user-agent")?.slice(0, 200) ?? null;

  // Lo stesso browser con un altro account passa al nuovo utente
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    update: { userId, p256dh: keys.p256dh, auth: keys.auth, userAgent },
    create: { userId, endpoint, p256dh: keys.p256dh, auth: keys.auth, userAgent },
  });
  // Tiene solo i dispositivi più recenti
  const stale = await prisma.pushSubscription.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    skip: MAX_DEVICES,
    select: { id: true },
  });
  if (stale.length) await prisma.pushSubscription.deleteMany({ where: { id: { in: stale.map((s) => s.id) } } });
  return NextResponse.json({ ok: true });
}

/** Disiscrive questo browser */
export async function DELETE(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = z.object({ endpoint: z.string().max(1000) }).safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "Richiesta non valida" }, { status: 400 });
  await prisma.pushSubscription.deleteMany({ where: { endpoint: body.data.endpoint, userId: session.user.id } });
  return NextResponse.json({ ok: true });
}

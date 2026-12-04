export const runtime = "nodejs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { NOTIFICATION_KINDS, parsePrefs } from "@/lib/notifications/kinds";
import { isPushConfigured, vapidPublicKey } from "@/lib/notifications/send";

const prefsSchema = z.object(Object.fromEntries(NOTIFICATION_KINDS.map((k) => [k, z.boolean().optional()]))).strict();

/** Preferenze delle notifiche e chiave pubblica per iscrivere il browser */
export async function GET() {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const [user, devices] = await Promise.all([
    prisma.user.findUnique({ where: { id: session.user.id }, select: { notificationPrefs: true } }),
    prisma.pushSubscription.count({ where: { userId: session.user.id } }),
  ]);
  return NextResponse.json({
    configured: isPushConfigured(),
    publicKey: vapidPublicKey(),
    prefs: parsePrefs(user?.notificationPrefs),
    devices,
  });
}

/** Attiva o disattiva singoli tipi di notifica */
export async function PUT(req: Request) {
  const session = await auth().catch(() => null);
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = prefsSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Preferenze non valide" }, { status: 400 });

  const user = await prisma.user.findUnique({ where: { id: session.user.id }, select: { notificationPrefs: true } });
  const changes = Object.fromEntries(Object.entries(parsed.data).filter(([, v]) => v !== undefined));
  const prefs = { ...parsePrefs(user?.notificationPrefs), ...changes };
  await prisma.user.update({ where: { id: session.user.id }, data: { notificationPrefs: prefs } });
  return NextResponse.json({ prefs });
}

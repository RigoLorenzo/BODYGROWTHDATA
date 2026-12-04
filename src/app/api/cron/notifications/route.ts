export const runtime = "nodejs";
export const maxDuration = 300;
import { NextResponse } from "next/server";
import { isCronRequest } from "@/lib/cron-auth";
import { parsePrefs } from "@/lib/notifications/kinds";
import { scheduledCandidates } from "@/lib/notifications/policy";
import { deliver, isPushConfigured } from "@/lib/notifications/send";
import { userFacts } from "@/lib/notifications/facts";
import { prisma } from "@/lib/prisma";

/** Tempo massimo del giro, sotto i 300 s della funzione */
const BUDGET_MS = 240_000;

/**
 * Notifiche programmate, una volta al giorno dopo la sincronizzazione dei
 * dispositivi: per ogni utente iscritto al massimo una, la più importante.
 */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isPushConfigured()) return NextResponse.json({ skipped: "VAPID non configurato" });

  const started = Date.now();
  const now = new Date();
  const users = await prisma.user.findMany({
    where: { pushSubscriptions: { some: {} } },
    select: { id: true, notificationPrefs: true },
  });
  const sent: Record<string, number> = {};
  let processed = 0;
  for (const user of users) {
    if (Date.now() - started > BUDGET_MS) break;
    processed++;
    try {
      const prefs = parsePrefs(user.notificationPrefs);
      if (!Object.values(prefs).some(Boolean)) continue;
      const candidates = scheduledCandidates(await userFacts(user.id, now), prefs);
      const message = await deliver(user.id, candidates, now);
      if (message) sent[message.kind] = (sent[message.kind] ?? 0) + 1;
    } catch (error) {
      console.error("cron notifiche", user.id, error);
    }
  }
  return NextResponse.json({ users: users.length, processed, sent });
}

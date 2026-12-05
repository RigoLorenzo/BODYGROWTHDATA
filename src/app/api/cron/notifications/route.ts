export const runtime = "nodejs";
export const maxDuration = 300;
import { NextResponse } from "next/server";
import { CONSENTED_USER } from "@/lib/legal";
import { isCronRequest } from "@/lib/cron-auth";
import { parsePrefs } from "@/lib/notifications/kinds";
import { scheduledCandidates } from "@/lib/notifications/policy";
import { deliver, isPushConfigured } from "@/lib/notifications/send";
import { userFacts } from "@/lib/notifications/facts";
import { prisma } from "@/lib/prisma";
import { runWeeklyReview, weeklyReviewCandidates } from "@/lib/coach/weekly-review";
import { localDate } from "@/lib/coach/data/periods";

/** Tempo massimo del giro, sotto i 300 s della funzione */
const BUDGET_MS = 240_000;
/** Un check-in del Coach può durare un paio di minuti: si parte solo con questo margine */
const REVIEW_MARGIN_MS = 120_000;

/** Lunedì, martedì o mercoledì nel fuso di Roma: i check-in non fatti lunedì si recuperano */
function isReviewDay(now: Date) {
  const { year, month, day } = localDate(now);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday >= 1 && weekday <= 3;
}

/**
 * Una volta al giorno, dopo la sincronizzazione dei dispositivi: notifiche
 * programmate (per ogni utente al massimo una, la più importante) e, a inizio
 * settimana, i check-in del Coach.
 */
export async function GET(req: Request) {
  if (!isCronRequest(req)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const started = Date.now();
  const now = new Date();
  const sent = isPushConfigured() ? await scheduledNotifications(now, started) : { skipped: "VAPID non configurato" };
  const reviews = isReviewDay(now) ? await weeklyReviews(now, started) : 0;
  return NextResponse.json({ notifications: sent, coachReviews: reviews });
}

async function scheduledNotifications(now: Date, started: number) {
  const users = await prisma.user.findMany({
    where: { pushSubscriptions: { some: {} }, ...CONSENTED_USER },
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
  return { users: users.length, processed, sent };
}

/** Check-in settimanali del Coach, finché resta tempo; gli altri al giro di domani */
async function weeklyReviews(now: Date, started: number): Promise<number> {
  let done = 0;
  for (const userId of await weeklyReviewCandidates(now)) {
    if (Date.now() - started > BUDGET_MS - REVIEW_MARGIN_MS) break;
    try {
      await runWeeklyReview(userId, now);
      done++;
    } catch (error) {
      console.error("check-in Coach", userId, error);
    }
  }
  return done;
}

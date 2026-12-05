import { prisma } from "@/lib/prisma";
import { parsePrefs } from "@/lib/notifications/kinds";
import { deliverSafely } from "@/lib/notifications/send";
import { hasCoachAccess, isCoachConfigured } from "./access";
import { formatDayIt, localMidnight, weekKey } from "./data/periods";
import { coachTurn } from "./loop";
import { claimTurn, releaseTurn } from "./store";

/**
 * Check-in settimanale del Coach: il lunedì (fino a mercoledì, se il cron
 * non ce l'ha fatta) analizza la settimana passata in una conversazione
 * nuova e avvisa l'utente. Solo per chi ha il Coach, lo usa già, si è
 * allenato e non l'ha disattivato.
 */

const TITLE_PREFIX = "Check-in della settimana";
export const WEEKLY_REVIEW_TEXT =
  "Check-in settimanale automatico: analizza la mia ultima settimana (allenamenti, corse, recupero e obiettivo settimanale) rispetto al piano, alla memoria e alla gara se c'è. In breve: cosa è andato bene, cosa migliorare questa settimana. Proponi una modifica al piano con propose_program_changes solo se serve davvero. Non farmi domande: se manca un dato, dillo in una riga.";

const DAY_MS = 86_400_000;

const weekStart = (key: string) => {
  const [year, month, day] = key.split("-").map(Number);
  return localMidnight({ year, month, day });
};

/** Chi riceve il check-in questa settimana */
export async function weeklyReviewCandidates(now: Date): Promise<string[]> {
  if (!isCoachConfigured()) return [];
  const start = weekStart(weekKey(now));
  const lastWeek = new Date(start.getTime() - 7 * DAY_MS);
  const users = await prisma.user.findMany({
    where: {
      // Solo chi ha acconsentito a inviare i propri dati al Coach
      coachConsentAt: { not: null },
      coachThreads: { some: {}, none: { title: { startsWith: TITLE_PREFIX }, createdAt: { gte: start } } },
      OR: [
        { workoutSessions: { some: { status: "COMPLETED", startedAt: { gte: lastWeek, lt: start } } } },
        { runActivities: { some: { startedAt: { gte: lastWeek, lt: start } } } },
      ],
    },
    select: { id: true, notificationPrefs: true },
  });
  const allowed = await Promise.all(
    users.map(async (u) => (parsePrefs(u.notificationPrefs).coach_weekly && (await hasCoachAccess(u.id)) ? u.id : null))
  );
  return allowed.filter((id): id is string => id != null);
}

/** Esegue il check-in per un utente e lo avvisa con una notifica */
export async function runWeeklyReview(userId: string, now: Date): Promise<void> {
  const week = weekKey(now);
  const thread = await prisma.coachThread.create({
    data: { userId, title: `${TITLE_PREFIX} del ${formatDayIt(week)}` },
    select: { id: true },
  });
  if (!(await claimTurn(thread.id, now))) return;
  let reply = "";
  let proposal = false;
  try {
    for await (const event of coachTurn({ userId, threadId: thread.id, text: WEEKLY_REVIEW_TEXT, now })) {
      if (event.type === "text") reply += event.delta;
      if (event.type === "proposal") proposal = true;
    }
  } finally {
    await releaseTurn(thread.id);
  }
  const preview = reply.replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim();
  await deliverSafely(userId, {
    kind: "coach_weekly",
    title: proposal ? "Il Coach propone una modifica al piano" : "Il check-in della settimana è pronto",
    body: preview.length > 140 ? `${preview.slice(0, 137)}…` : preview || "Apri il Coach per leggerlo.",
    url: `/coach?t=${encodeURIComponent(thread.id)}`,
    dedupeKey: `coach-weekly:${week}`,
  });
}

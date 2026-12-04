import { Prisma } from "@prisma/client";
import webpush from "web-push";
import { localDate, localMidnight } from "@/lib/coach/data/periods";
import { prisma } from "@/lib/prisma";
import { KIND_TYPE, parsePrefs, type PushMessage } from "./kinds";

export { isAllowedEndpoint } from "./endpoints";

/**
 * Invio delle notifiche push (Web Push con chiavi VAPID). Ogni notifica viene
 * prima registrata con una chiave unica: un doppione non parte mai, anche se
 * cron ed eventi arrivano insieme.
 */

/** Notifiche push al giorno per utente, di qualsiasi tipo */
export const DAILY_PUSH_CAP = 3;
const TEST_DAILY_CAP = 5;

export const vapidPublicKey = () => process.env.VAPID_PUBLIC_KEY ?? null;
export const isPushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);

let configured = false;
function configure() {
  if (configured) return;
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:noreply@bodygrowth.app",
    process.env.VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!
  );
  configured = true;
}

const todayStart = (now: Date) => localMidnight(localDate(now));

interface Payload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Invia a tutti i dispositivi dell'utente; toglie le iscrizioni scadute. Torna quanti l'hanno ricevuta */
async function pushToUser(userId: string, payload: Payload): Promise<number> {
  configure();
  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
  let delivered = 0;
  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(payload),
          { TTL: 12 * 3600, urgency: "normal", timeout: 10_000 }
        );
        delivered++;
        await prisma.pushSubscription.update({ where: { id: sub.id }, data: { lastUsedAt: new Date() } });
      } catch (error) {
        const status = (error as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => undefined);
        else console.error("push", status ?? error);
      }
    })
  );
  return delivered;
}

const isDuplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

/**
 * Prova le notifiche in ordine e ne invia al massimo una: la prima attiva
 * nelle preferenze, non già inviata e sotto il tetto giornaliero.
 */
export async function deliver(userId: string, candidates: PushMessage[], now = new Date()): Promise<PushMessage | null> {
  if (!isPushConfigured() || candidates.length === 0) return null;
  const [user, subscriptions, sentToday] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { notificationPrefs: true } }),
    prisma.pushSubscription.count({ where: { userId } }),
    prisma.notification.count({ where: { userId, pushed: true, createdAt: { gte: todayStart(now) } } }),
  ]);
  if (!user || subscriptions === 0 || sentToday >= DAILY_PUSH_CAP) return null;
  const prefs = parsePrefs(user.notificationPrefs);

  for (const message of candidates.filter((m) => prefs[m.kind])) {
    let id: string;
    try {
      const row = await prisma.notification.create({
        data: {
          userId,
          type: KIND_TYPE[message.kind],
          title: message.title,
          body: message.body,
          data: { url: message.url },
          dedupeKey: message.dedupeKey,
        },
        select: { id: true },
      });
      id = row.id;
    } catch (error) {
      if (isDuplicate(error)) continue;
      throw error;
    }
    const delivered = await pushToUser(userId, { title: message.title, body: message.body, url: message.url, tag: message.kind });
    if (delivered > 0) await prisma.notification.update({ where: { id }, data: { pushed: true } });
    return message;
  }
  return null;
}

/** Invio di un evento senza mai far fallire chi lo chiama (sync, Coach) */
export function deliverSafely(userId: string, message: PushMessage): Promise<void> {
  return deliver(userId, [message])
    .then(() => undefined)
    .catch((error) => console.error("notifica", message.kind, error));
}

export class TestLimitError extends Error {}

/** Notifica di prova dalle impostazioni: ignora preferenze e tetto, ma al massimo 5 al giorno */
export async function sendTest(userId: string, now = new Date()): Promise<number> {
  const count = await prisma.notification.count({
    where: { userId, type: "REMINDER", dedupeKey: { startsWith: "test:" }, createdAt: { gte: todayStart(now) } },
  });
  if (count >= TEST_DAILY_CAP) throw new TestLimitError();
  const title = "Le notifiche funzionano";
  const body = "Da qui riceverai solo gli avvisi che hai scelto.";
  await prisma.notification.create({
    data: { userId, type: "REMINDER", title, body, dedupeKey: `test:${now.getTime()}` },
  });
  return pushToUser(userId, { title, body, url: "/profile/settings/notifiche", tag: "test" });
}

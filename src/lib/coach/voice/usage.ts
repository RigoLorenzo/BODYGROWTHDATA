import { prisma } from "@/lib/prisma";
import { localDayKey } from "../data/periods";
import { dailyVoiceLimits } from "./config";

type Level = "owner" | "tester";
type Kind = "sttSeconds" | "ttsChars";

/**
 * Riserva `amount` della quota di oggi: false se si sfora il limite. Il
 * controllo e l'incremento sono un'unica scrittura condizionata, così due
 * richieste in parallelo non superano il limite.
 */
export async function reserveVoice(userId: string, level: Level, kind: Kind, amount: number, now = new Date()): Promise<boolean> {
  const day = localDayKey(now);
  const limit = dailyVoiceLimits(level)[kind];
  if (amount > limit) return false;
  await prisma.coachVoiceUsage.upsert({ where: { userId_day: { userId, day } }, create: { userId, day }, update: {} });
  const { count } = await prisma.coachVoiceUsage.updateMany({
    where: { userId, day, [kind]: { lte: limit - amount } },
    data: { [kind]: { increment: amount } },
  });
  return count === 1;
}

/** Restituisce la quota se il fornitore ha fallito: l'utente non paga gli errori */
export async function refundVoice(userId: string, kind: Kind, amount: number, now = new Date()) {
  await prisma.coachVoiceUsage
    .updateMany({ where: { userId, day: localDayKey(now), [kind]: { gte: amount } }, data: { [kind]: { decrement: amount } } })
    .catch(() => undefined);
}

/** Aggiunge un consumo già avvenuto (senza controllo del limite) */
export async function chargeVoice(userId: string, kind: Kind, amount: number, now = new Date()) {
  const day = localDayKey(now);
  await prisma.coachVoiceUsage
    .upsert({ where: { userId_day: { userId, day } }, create: { userId, day, [kind]: amount }, update: { [kind]: { increment: amount } } })
    .catch(() => undefined);
}

import { addDays, endOfDay, format, parseISO, subDays } from "date-fns";
import type { ActivityItem } from "@/lib/insights";
import { readiness, restingTrend, type Readiness } from "./insights";
import type { SleepJson, WellnessDayJson } from "./types";

/**
 * Benessere di un giorno preciso (oggi o un giorno passato): i dati come
 * erano quel giorno, senza quelli arrivati dopo. Funzioni pure.
 */

const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/** Gli `n` giorni che finiscono con `date` (incluso), anche quelli senza dati */
export function daysEnding(date: string, n: number): string[] {
  const end = parseISO(date);
  return Array.from({ length: n }, (_, i) => dayKey(addDays(subDays(end, n - 1), i)));
}

/** Solo ciò che era già successo alla fine del giorno */
export const upTo = <T extends { date: string }>(items: T[], date: string) => items.filter((i) => i.date <= date);

/** L'istante "di riferimento" del giorno: adesso se è oggi, altrimenti la sua fine */
export const asOf = (date: string, now: Date) => (date >= dayKey(now) ? now : endOfDay(parseISO(date)));

/** La prontezza come risultava quel giorno */
export function readinessOn(
  sleeps: SleepJson[],
  days: WellnessDayJson[],
  activity: ActivityItem[],
  date: string,
  now: Date
): Readiness | null {
  const at = asOf(date, now);
  return readiness(upTo(sleeps, date), upTo(days, date), activity.filter((a) => a.startedAt <= at), at);
}

/** FC a riposo abituale fino a quel giorno (mediana del mese prima) */
export const usualResting = (days: WellnessDayJson[], date: string) => restingTrend(upTo(days, date)).baseline;

/**
 * Valore abituale di una misura: media dei 30 giorni prima di `date`
 * (escluso), se ce ne sono almeno 5 con un dato.
 */
export function usualValue(date: string, value: (date: string) => number | null, window = 30): number | null {
  const values = daysEnding(date, window + 1)
    .slice(0, -1)
    .map(value)
    .filter((v): v is number => v != null);
  return values.length >= 5 ? values.reduce((s, v) => s + v, 0) / values.length : null;
}

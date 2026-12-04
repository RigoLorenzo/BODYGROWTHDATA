import { addDays, format, parseISO, startOfDay } from "date-fns";
import { periodWindow, type Period } from "@/lib/insights";

/**
 * Il periodo scelto in Benessere tradotto in giorni (yyyy-MM-dd): quelli del
 * periodo, fino a oggi, e quelli del periodo prima per il confronto.
 * Funzioni pure: i dati sono già nel browser, si filtra e si fa la media.
 */

export interface PeriodDays {
  dates: string[];
  /** null per "Sempre" */
  prevDates: string[] | null;
}

export type SeriesStep = "day" | "week" | "month";

export interface SeriesPoint {
  /** primo giorno del punto */
  date: string;
  value: number | null;
  step: SeriesStep;
}

const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/** Giorni in [from, to), al massimo fino a oggi */
function daysBetween(from: Date, to: Date, now: Date): string[] {
  const end = Math.min(to.getTime(), addDays(startOfDay(now), 1).getTime());
  const out: string[] = [];
  for (let d = startOfDay(from); d.getTime() < end; d = addDays(d, 1)) out.push(dayKey(d));
  return out;
}

export function periodDays(period: Period, anchor: Date, now: Date, firstDate: string | null): PeriodDays {
  if (period === "all") {
    return { dates: daysBetween(firstDate ? parseISO(firstDate) : now, addDays(now, 1), now), prevDates: null };
  }
  const span = periodWindow(period, anchor, now);
  return {
    dates: daysBetween(span.from!, span.to!, now),
    prevDates: span.prevFrom && span.prevTo ? daysBetween(span.prevFrom, span.prevTo, now) : null,
  };
}

export interface Average {
  value: number;
  /** giorni con un valore */
  days: number;
}

/** Media sui soli giorni con un dato */
export function averageOver(dates: string[], value: (date: string) => number | null): Average | null {
  const values = dates.map(value).filter((v): v is number => v != null);
  return values.length ? { value: values.reduce((s, v) => s + v, 0) / values.length, days: values.length } : null;
}

/** Un punto al giorno fino a 3 mesi, poi medie settimanali, oltre l'anno medie mensili */
export function seriesStep(days: number): SeriesStep {
  return days <= 92 ? "day" : days <= 400 ? "week" : "month";
}

export function periodSeries(dates: string[], value: (date: string) => number | null): SeriesPoint[] {
  const step = seriesStep(dates.length);
  if (step === "day") return dates.map((date) => ({ date, value: value(date), step }));
  const groups = new Map<string, string[]>();
  dates.forEach((date, i) => {
    const key = step === "week" ? dates[i - (i % 7)] : date.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), date]);
  });
  return [...groups.values()].map((group) => ({ date: group[0], value: averageOver(group, value)?.value ?? null, step }));
}

/** Differenza col periodo prima, arrotondata come si mostra: sotto la precisione è "uguale" */
export function averageDiff(current: Average | null, previous: Average | null, digits = 0): number | null {
  if (!current || !previous) return null;
  const factor = 10 ** digits;
  return Math.round(current.value * factor) / factor - Math.round(previous.value * factor) / factor;
}

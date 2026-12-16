import type { Sport } from "./sports";
import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarWeeks,
  format,
  getDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subMonths,
  subWeeks,
} from "date-fns";
import { it } from "date-fns/locale";

/**
 * Statistiche dell'attività (palestra + corsa) calcolate nel browser:
 * giorni e orari seguono il fuso orario di chi guarda.
 */

export interface ActivityItem {
  id: string;
  startedAt: Date;
  /** palestra, corsa, oppure bici e altre attività importate dall'orologio */
  kind: "gym" | "run" | "cardio";
  /** secondi */
  duration: number;
  volume: number;
  sets: number;
  /** metri, solo corse */
  distance: number;
  /** metri corsi dentro una seduta (es. la corsa dell'orologio di un Hyrox) */
  runDistance?: number;
  /** sport (palestra, corsa, Hyrox, bici…): le schede del Riepilogo */
  sport?: Sport;
  /** metri alle stazioni a distanza (SkiErg, slitta…) nelle sedute Hyrox */
  stationDistance?: number;
  title: string;
  /** corsa collegata: la pagina di dettaglio è /run/[runId] */
  runId?: string | null;
}

export interface Totals {
  sessions: number;
  gym: number;
  runs: number;
  duration: number;
  /** bici, camminate, nuoto… */
  other: number;
  /** secondi per tipo */
  gymDuration: number;
  runDuration: number;
  otherDuration: number;
  volume: number;
  sets: number;
  /** metri di corsa (bici e altro a parte) */
  distance: number;
  otherDistance: number;
  activeDays: number;
}

const WEEK = { weekStartsOn: 1 } as const;
const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

const sum = (list: ActivityItem[], value: (i: ActivityItem) => number) => list.reduce((s, i) => s + value(i), 0);

export function totals(items: ActivityItem[]): Totals {
  const gym = items.filter((i) => i.kind === "gym");
  const runs = items.filter((i) => i.kind === "run");
  const other = items.filter((i) => i.kind === "cardio");
  return {
    sessions: items.length,
    gym: gym.length,
    runs: runs.length,
    other: other.length,
    duration: sum(items, (i) => i.duration),
    gymDuration: sum(gym, (i) => i.duration),
    runDuration: sum(runs, (i) => i.duration),
    otherDuration: sum(other, (i) => i.duration),
    volume: Math.round(sum(gym, (i) => i.volume)),
    sets: sum(gym, (i) => i.sets),
    distance: sum(runs, (i) => i.distance) + sum(gym, (i) => i.runDistance ?? 0),
    otherDistance: sum(other, (i) => i.distance),
    activeDays: new Set(items.map((i) => dayKey(i.startedAt))).size,
  };
}

export type Period = "day" | "week" | "month" | "year" | "all";

/** Inizio del periodo (giorno, settimana, mese, anno) che contiene `date` */
export function periodStart(period: Exclude<Period, "all">, date: Date): Date {
  if (period === "day") return startOfDay(date);
  return period === "week" ? startOfWeek(date, WEEK) : period === "month" ? startOfMonth(date) : startOfYear(date);
}

/** Lo stesso giorno spostato di `delta` periodi */
export function shiftPeriod(period: Exclude<Period, "all">, date: Date, delta: number): Date {
  if (period === "day") return addDays(date, delta);
  return period === "week" ? addWeeks(date, delta) : period === "month" ? addMonths(date, delta) : addYears(date, delta);
}

export interface PeriodWindow {
  /** null per "sempre" */
  from: Date | null;
  /** fine esclusa */
  to: Date | null;
  prevFrom: Date | null;
  /** fine esclusa del confronto */
  prevTo: Date | null;
  /** il periodo contiene oggi */
  isCurrent: boolean;
}

/**
 * Il periodo che contiene `anchor` e quello prima, per i confronti. Il
 * periodo in corso si confronta col precedente fino allo stesso punto (il
 * mese scorso fino al giorno di oggi); uno passato con il precedente intero.
 */
export function periodWindow(period: Period, anchor: Date, now: Date): PeriodWindow {
  if (period === "all") return { from: null, to: null, prevFrom: null, prevTo: null, isCurrent: true };
  const from = periodStart(period, anchor);
  const to = shiftPeriod(period, from, 1);
  const isCurrent = now >= from && now < to;
  const prevFrom = shiftPeriod(period, from, -1);
  // Fine esclusa: +1 ms include le sedute iniziate proprio "adesso" un periodo fa
  const prevTo = isCurrent ? new Date(shiftPeriod(period, now, -1).getTime() + 1) : from;
  return { from, to, prevFrom, prevTo, isCurrent };
}

/** Compatibile con prima: il periodo in corso e il precedente alla stessa data */
export function periodRange(period: Period, now: Date): { from: Date | null; prevFrom: Date | null; prevTo: Date | null } {
  const { from, prevFrom, prevTo } = periodWindow(period, now, now);
  return { from, prevFrom, prevTo };
}

/** Sedute nel periodo [from, to) */
export function itemsInPeriod<T extends { startedAt: Date }>(items: T[], window: Pick<PeriodWindow, "from" | "to">): T[] {
  return items.filter((i) => (!window.from || i.startedAt >= window.from) && (!window.to || i.startedAt < window.to));
}

export function periodTotals(items: ActivityItem[], period: Period, now: Date, anchor: Date = now) {
  const window = periodWindow(period, anchor, now);
  const current = totals(itemsInPeriod(items, window));
  const previous =
    window.prevFrom && window.prevTo ? totals(itemsInPeriod(items, { from: window.prevFrom, to: window.prevTo })) : null;
  return { current, previous, window };
}

/** "Oggi", "Ieri", "lunedì 14 dic 2026" */
export function dayLabel(day: Date, now: Date = new Date()): string {
  const diff = differenceInCalendarDays(now, day);
  if (diff === 0) return "Oggi";
  if (diff === 1) return "Ieri";
  return format(day, day.getFullYear() === now.getFullYear() ? "EEEE d MMM" : "EEE d MMM yyyy", { locale: it });
}

/** "Oggi", "27 ott – 2 nov 2026", "ottobre 2026", "2026", "Da sempre" */
export function periodLabel(period: Period, anchor: Date, now: Date = new Date()): string {
  if (period === "all") return "Da sempre";
  if (period === "day") return dayLabel(anchor, now);
  const from = periodStart(period, anchor);
  if (period === "month") return format(from, "MMMM yyyy", { locale: it });
  if (period === "year") return format(from, "yyyy");
  const end = addDays(from, 6);
  const sameYear = from.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && from.getMonth() === end.getMonth();
  const start = format(from, sameMonth ? "d" : sameYear ? "d MMM" : "d MMM yyyy", { locale: it });
  return `${start} – ${format(end, "d MMM yyyy", { locale: it })}`;
}

export const WEEKDAYS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"];

/** Per giorno della settimana (0 = lunedì): sedute, tempo totale e medio */
export function weekdayStats(items: ActivityItem[]) {
  const days = WEEKDAYS.map((name) => ({ name, sessions: 0, gym: 0, runs: 0, other: 0, duration: 0, avgDuration: 0 }));
  for (const i of items) {
    const d = days[(getDay(i.startedAt) + 6) % 7];
    d.sessions++;
    d[i.kind === "gym" ? "gym" : i.kind === "run" ? "runs" : "other"]++;
    d.duration += i.duration;
  }
  for (const d of days) d.avgDuration = d.sessions ? Math.round(d.duration / d.sessions) : 0;
  return days;
}

export const TIME_SLOTS = [
  { key: "morning", label: "Mattina", range: "5-12", from: 5, to: 12 },
  { key: "afternoon", label: "Pomeriggio", range: "12-18", from: 12, to: 18 },
  { key: "evening", label: "Sera", range: "18-23", from: 18, to: 23 },
  { key: "night", label: "Notte", range: "23-5", from: 23, to: 5 },
] as const;

export function timeOfDay(items: ActivityItem[]) {
  const slots = TIME_SLOTS.map((s) => ({ ...s, sessions: 0 }));
  for (const i of items) {
    const h = i.startedAt.getHours();
    const slot = slots.find((s) => (s.from < s.to ? h >= s.from && h < s.to : h >= s.from || h < s.to))!;
    slot.sessions++;
  }
  return slots;
}

export interface Bucket extends Totals {
  start: Date;
}

function bucketize(items: ActivityItem[], starts: Date[], end: (start: Date) => Date): Bucket[] {
  return starts.map((start) => {
    const stop = end(start);
    return { start, ...totals(items.filter((i) => i.startedAt >= start && i.startedAt < stop)) };
  });
}

/** Ultime `count` settimane (lunedì-domenica), dalla più vecchia */
export function weeklySeries(items: ActivityItem[], count: number, now: Date): Bucket[] {
  const current = startOfWeek(now, WEEK);
  const starts = Array.from({ length: count }, (_, i) => subWeeks(current, count - 1 - i));
  return bucketize(items, starts, (s) => addWeeks(s, 1));
}

/** Ultimi `count` mesi, dal più vecchio */
export function monthlySeries(items: ActivityItem[], count: number, now: Date): Bucket[] {
  const current = startOfMonth(now);
  const starts = Array.from({ length: count }, (_, i) => subMonths(current, count - 1 - i));
  return bucketize(items, starts, (s) => addMonths(s, 1));
}

/** Tutte le settimane con almeno un allenamento */
function activeWeeks(items: ActivityItem[]): Bucket[] {
  const groups = new Map<string, ActivityItem[]>();
  for (const i of items) {
    const key = dayKey(startOfWeek(i.startedAt, WEEK));
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  return Array.from(groups.values()).map((g) => ({ start: startOfWeek(g[0].startedAt, WEEK), ...totals(g) }));
}

function activeMonths(items: ActivityItem[]): Bucket[] {
  const groups = new Map<string, ActivityItem[]>();
  for (const i of items) {
    const key = format(i.startedAt, "yyyy-MM");
    groups.set(key, [...(groups.get(key) ?? []), i]);
  }
  return Array.from(groups.values()).map((g) => ({ start: startOfMonth(g[0].startedAt), ...totals(g) }));
}

/** Il massimo per una metrica; a parità vince il tempo totale, poi il più recente */
function best<T extends { duration: number; start?: Date; startedAt?: Date }>(list: T[], metric: (x: T) => number): T | null {
  return list.reduce<T | null>((top, x) => {
    if (metric(x) <= 0) return top;
    if (!top || metric(x) > metric(top)) return x;
    if (metric(x) === metric(top) && x.duration >= top.duration) return x;
    return top;
  }, null);
}

/** Costanza: settimane con almeno un allenamento sulle ultime `weeks` */
export function consistency(items: ActivityItem[], weeks: number, now: Date) {
  const series = weeklySeries(items, weeks, now);
  // La settimana in corso conta solo se c'è già un allenamento
  const considered = series[series.length - 1].sessions ? series : series.slice(0, -1);
  const active = considered.filter((w) => w.sessions > 0).length;
  const sessions = considered.reduce((s, w) => s + w.sessions, 0);
  return {
    weeks: considered.length,
    activeWeeks: active,
    percent: considered.length ? Math.round((active / considered.length) * 100) : 0,
    avgPerWeek: considered.length ? Math.round((sessions / considered.length) * 10) / 10 : 0,
  };
}

export interface Records {
  bestWeekSessions: Bucket | null;
  bestWeekDuration: Bucket | null;
  bestWeekVolume: Bucket | null;
  bestWeekDistance: Bucket | null;
  bestMonth: Bucket | null;
  longestSession: ActivityItem | null;
  heaviestSession: ActivityItem | null;
  mostSetsSession: ActivityItem | null;
  longestRun: ActivityItem | null;
  favoriteDay: ReturnType<typeof weekdayStats>[number] | null;
  longestDay: ReturnType<typeof weekdayStats>[number] | null;
  favoriteSlot: ReturnType<typeof timeOfDay>[number] | null;
  avgGymDuration: number;
  activeDays: number;
  firstDate: Date | null;
}

export function records(items: ActivityItem[]): Records {
  const weeks = activeWeeks(items);
  const gym = items.filter((i) => i.kind === "gym");
  const runs = items.filter((i) => i.kind === "run");
  const days = weekdayStats(items);
  const slots = timeOfDay(items);
  return {
    bestWeekSessions: best(weeks, (w) => w.sessions),
    bestWeekDuration: best(weeks, (w) => w.duration),
    bestWeekVolume: best(weeks, (w) => w.volume),
    bestWeekDistance: best(weeks, (w) => w.distance),
    bestMonth: best(activeMonths(items), (m) => m.sessions),
    longestSession: best(items, (i) => i.duration),
    heaviestSession: best(gym, (i) => i.volume),
    mostSetsSession: best(gym, (i) => i.sets),
    longestRun: best(runs, (i) => i.distance),
    favoriteDay: best(days, (d) => d.sessions),
    // Il giorno con più tempo in media, ma solo se ci si allena con una certa regolarità
    longestDay: best(
      days.filter((d) => d.sessions >= Math.max(2, Math.ceil(items.length / 20))),
      (d) => d.avgDuration
    ),
    favoriteSlot: slots.reduce<(typeof slots)[number] | null>((t, s) => (s.sessions > (t?.sessions ?? 0) ? s : t), null),
    avgGymDuration: gym.length ? Math.round(gym.reduce((s, i) => s + i.duration, 0) / gym.length) : 0,
    activeDays: new Set(items.map((i) => dayKey(i.startedAt))).size,
    firstDate: items.length ? items.reduce((a, i) => (i.startedAt < a ? i.startedAt : a), items[0].startedAt) : null,
  };
}

/** Settimane dall'inizio, per "da N settimane" */
export const weeksSince = (from: Date, now: Date) => differenceInCalendarWeeks(now, from, WEEK) + 1;

/** Attività per giorno (chiave yyyy-MM-dd locale) per calendario e heatmap */
export function byDay(items: ActivityItem[]): Map<string, ActivityItem[]> {
  const map = new Map<string, ActivityItem[]>();
  for (const i of items) {
    const key = dayKey(i.startedAt);
    map.set(key, [...(map.get(key) ?? []), i]);
  }
  return map;
}

export type SeriesUnit = "day" | "week" | "month" | "year";

/**
 * L'andamento dentro il periodo scelto, un livello più in giù:
 * settimana → 7 giorni, mese → le sue settimane (solo i giorni del mese),
 * anno → 12 mesi, sempre → anni (o mesi, se la storia è più corta di due anni).
 */
export function periodSeries(
  items: ActivityItem[],
  period: Period,
  anchor: Date,
  now: Date
): { unit: SeriesUnit; buckets: Bucket[] } {
  // Un giorno: la sua settimana, giorno per giorno
  if (period === "week" || period === "day") {
    const start = periodStart("week", anchor);
    const starts = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    return { unit: "day", buckets: bucketize(items, starts, (s) => addDays(s, 1)) };
  }
  if (period === "month") {
    const from = periodStart("month", anchor);
    const to = addMonths(from, 1);
    const inMonth = itemsInPeriod(items, { from, to });
    const starts: Date[] = [];
    for (let w = startOfWeek(from, WEEK); w < to; w = addWeeks(w, 1)) starts.push(w);
    return { unit: "week", buckets: bucketize(inMonth, starts, (s) => addWeeks(s, 1)) };
  }
  if (period === "year") {
    const start = periodStart("year", anchor);
    const starts = Array.from({ length: 12 }, (_, i) => addMonths(start, i));
    return { unit: "month", buckets: bucketize(items, starts, (s) => addMonths(s, 1)) };
  }
  const first = items.reduce<Date | null>((min, i) => (!min || i.startedAt < min ? i.startedAt : min), null) ?? now;
  const years = now.getFullYear() - first.getFullYear() + 1;
  if (years >= 2) {
    const starts = Array.from({ length: years }, (_, i) => new Date(first.getFullYear() + i, 0, 1));
    return { unit: "year", buckets: bucketize(items, starts, (s) => addYears(s, 1)) };
  }
  const months = Math.max(1, (now.getFullYear() - first.getFullYear()) * 12 + now.getMonth() - first.getMonth() + 1);
  return { unit: "month", buckets: monthlySeries(items, Math.max(months, 6), now) };
}

export interface PeriodConsistency {
  /** settimana: giorni; altrimenti settimane */
  unit: "days" | "weeks";
  active: number;
  total: number;
  percent: number;
  /** allenamenti a settimana nel periodo trascorso */
  avgPerWeek: number;
  /** un elemento per giorno (settimana) o per settimana, dal più vecchio; al massimo 52 */
  cells: { start: Date; active: boolean }[];
}

/**
 * Costanza nel periodo scelto, contando solo il tempo già trascorso: nella
 * settimana i giorni attivi, altrimenti le settimane con almeno un allenamento.
 */
export function periodConsistency(items: ActivityItem[], period: Period, anchor: Date, now: Date): PeriodConsistency {
  const window = periodWindow(period, anchor, now);
  const first = items.reduce<Date | null>((min, i) => (!min || i.startedAt < min ? i.startedAt : min), null);
  const from = window.from ?? (first ? startOfWeek(first, WEEK) : startOfWeek(now, WEEK));
  const end = window.to && window.to < now ? window.to : now;
  const inside = itemsInPeriod(items, { from, to: window.to });

  if (period === "week") {
    const total = Math.max(1, Math.min(7, Math.floor((end.getTime() - from.getTime()) / 86_400_000) + (window.isCurrent ? 1 : 0)));
    const activeDays = new Set(inside.map((i) => dayKey(i.startedAt)));
    const active = activeDays.size;
    const cells = Array.from({ length: total }, (_, i) => addDays(from, i)).map((d) => ({ start: d, active: activeDays.has(dayKey(d)) }));
    return { unit: "days", active, total, percent: Math.round((active / total) * 100), avgPerWeek: inside.length, cells };
  }

  const weekStarts: Date[] = [];
  for (let w = startOfWeek(from, WEEK); w < end; w = addWeeks(w, 1)) weekStarts.push(w);
  const activeWeeks = new Set(inside.map((i) => dayKey(startOfWeek(i.startedAt, WEEK))));
  // La settimana in corso conta solo se c'è già un allenamento
  const current = dayKey(startOfWeek(now, WEEK));
  const considered = weekStarts.filter((w) => dayKey(w) !== current || activeWeeks.has(current));
  const total = Math.max(1, considered.length);
  const active = considered.filter((w) => activeWeeks.has(dayKey(w))).length;
  return {
    unit: "weeks",
    active,
    total,
    percent: Math.round((active / total) * 100),
    avgPerWeek: Math.round((inside.length / total) * 10) / 10,
    cells: considered.slice(-52).map((w) => ({ start: w, active: activeWeeks.has(dayKey(w)) })),
  };
}

import { calculateOneRM } from "@/lib/one-rm-calculator";
import { formatDayIt, localDayKey } from "./periods";
import type { SessionData } from "./training-query";

/**
 * Sonno della notte prima e rendimento della seduta del giorno dopo.
 * Ogni seduta si confronta con la propria norma, non in assoluto:
 * - palestra: massimale stimato di ogni esercizio rispetto alla sua mediana
 *   nel periodo (100 = normale, 105 = 5% sopra)
 * - corsa: passo rispetto al passo mediano del periodo (100 = normale, 105 = 5% più veloce)
 */

export interface Night {
  /** giorno locale del risveglio (yyyy-MM-dd) */
  date: string;
  /** minuti addormentato */
  asleep: number;
  score: number | null;
}

export interface SleepPerformanceInput {
  sessions: SessionData[];
  nights: Night[];
  /** FC a riposo per giorno locale */
  restingHr: Map<string, number>;
}

type Kind = "strength" | "running";

interface Pair {
  day: string;
  kind: Kind;
  asleep: number;
  sleepScore: number | null;
  restingHr: number | null;
  /** 100 = rendimento normale della persona */
  index: number;
  avgRpe: number | null;
}

/** Sotto questo numero di sedute il confronto non è affidabile */
export const MIN_PAIRS = 6;
const MIN_RUN_METERS = 1000;

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (list: number[]) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null);

export function median(list: number[]): number | null {
  if (!list.length) return null;
  const sorted = [...list].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function pearson(xs: number[], ys: number[]): number | null {
  if (xs.length !== ys.length || xs.length < 3) return null;
  const mx = mean(xs)!;
  const my = mean(ys)!;
  let num = 0;
  let dx = 0;
  let dy = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (ys[i] - my);
    dx += (x - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  });
  return dx && dy ? Math.round((num / Math.sqrt(dx * dy)) * 100) / 100 : null;
}

export const formatMinutes = (minutes: number) => `${Math.floor(minutes / 60)}h${String(Math.round(minutes % 60)).padStart(2, "0")}`;

/** La notte principale per giorno di risveglio (la più lunga) */
function nightsByDay(nights: Night[]) {
  const map = new Map<string, Night>();
  for (const n of nights) {
    const current = map.get(n.date);
    if (!current || n.asleep > current.asleep) map.set(n.date, n);
  }
  return map;
}

const workingSets = (session: SessionData) =>
  session.exercises.map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => s.type !== "WARMUP") }));

/** Miglior massimale stimato per esercizio in una seduta */
function bestE1rmByExercise(session: SessionData) {
  const best = new Map<string, number>();
  for (const { exerciseId, sets } of workingSets(session)) {
    for (const s of sets) {
      if (!s.weight || !s.reps) continue;
      const e1rm = calculateOneRM(s.weight, s.reps);
      if (e1rm > (best.get(exerciseId) ?? 0)) best.set(exerciseId, e1rm);
    }
  }
  return best;
}

function averageRpe(session: SessionData) {
  const rpes = workingSets(session).flatMap(({ sets }) => sets.map((s) => s.rpe).filter((r): r is number => typeof r === "number"));
  const avg = mean(rpes);
  return avg === null ? null : round1(avg);
}

/** Indice di forza per seduta: media degli esercizi rispetto alla loro mediana */
function strengthIndexes(sessions: SessionData[]) {
  const perSession = sessions.map((s) => ({ session: s, best: bestE1rmByExercise(s) }));
  const history = new Map<string, number[]>();
  for (const { best } of perSession) for (const [id, v] of best) history.set(id, [...(history.get(id) ?? []), v]);
  // Solo esercizi ripetuti: con una seduta sola non c'è una norma
  const baseline = new Map([...history].filter(([, v]) => v.length >= 2).map(([id, v]) => [id, median(v)!]));

  const result = new Map<string, number>();
  for (const { session, best } of perSession) {
    const ratios = [...best].filter(([id]) => baseline.has(id)).map(([id, v]) => v / baseline.get(id)!);
    if (ratios.length) result.set(session.id, mean(ratios)! * 100);
  }
  return result;
}

/** Indice di passo per corsa: passo mediano / passo (più alto = più veloce) */
function runningIndexes(sessions: SessionData[]) {
  const paces = sessions
    .filter((s) => s.kind === "run" && s.run && s.run.distance >= MIN_RUN_METERS && s.run.movingTime > 0)
    .map((s) => ({ id: s.id, pace: s.run!.movingTime / (s.run!.distance / 1000) }));
  const norm = median(paces.map((p) => p.pace));
  return new Map(norm ? paces.map((p) => [p.id, (norm / p.pace) * 100]) : []);
}

function buildPairs({ sessions, nights, restingHr }: SleepPerformanceInput): Pair[] {
  const byDay = nightsByDay(nights);
  const gym = sessions.filter((s) => s.kind === "gym" || s.kind === "hyrox");
  const indexes: [Kind, Map<string, number>][] = [
    ["strength", strengthIndexes(gym)],
    ["running", runningIndexes(sessions)],
  ];

  return sessions.flatMap((session) => {
    const day = localDayKey(session.startedAt);
    const night = byDay.get(day);
    if (!night) return [];
    return indexes.flatMap(([kind, map]) => {
      const index = map.get(session.id);
      if (index === undefined) return [];
      return [
        {
          day,
          kind,
          asleep: night.asleep,
          sleepScore: night.score,
          restingHr: restingHr.get(day) ?? null,
          index,
          avgRpe: kind === "strength" ? averageRpe(session) : null,
        },
      ];
    });
  });
}

function group(pairs: Pair[]) {
  if (!pairs.length) return null;
  const sleeps = pairs.map((p) => p.asleep);
  const rpes = pairs.map((p) => p.avgRpe).filter((r): r is number => r !== null);
  return {
    sessions: pairs.length,
    sleepRange: `${formatMinutes(Math.min(...sleeps))}–${formatMinutes(Math.max(...sleeps))}`,
    averageSleep: formatMinutes(mean(sleeps)!),
    performanceIndex: round1(mean(pairs.map((p) => p.index))!),
    averageRpe: rpes.length ? round1(mean(rpes)!) : null,
  };
}

/** Confronto tra le notti più corte e più lunghe (divise alla mediana) */
function compare(pairs: Pair[]) {
  const split = median(pairs.map((p) => p.asleep));
  if (split === null) return null;
  const shorter = group(pairs.filter((p) => p.asleep < split));
  const longer = group(pairs.filter((p) => p.asleep >= split));
  const withHr = pairs.filter((p) => p.restingHr !== null);
  const hrSplit = median(withHr.map((p) => p.restingHr!));
  return {
    sessions: pairs.length,
    reliable: pairs.length >= MIN_PAIRS && !!shorter && shorter.sessions >= 3 && !!longer && longer.sessions >= 3,
    splitAt: formatMinutes(split),
    shorterSleep: shorter,
    longerSleep: longer,
    /** punti di indice: positivo = rendi di più dopo le notti lunghe */
    differencePoints: shorter && longer ? round1(longer.performanceIndex - shorter.performanceIndex) : null,
    correlationSleepPerformance: pearson(
      pairs.map((p) => p.asleep),
      pairs.map((p) => p.index)
    ),
    restingHr:
      hrSplit === null
        ? null
        : {
            splitAt: hrSplit,
            lowerHr: group(withHr.filter((p) => p.restingHr! <= hrSplit)),
            higherHr: group(withHr.filter((p) => p.restingHr! > hrSplit)),
            correlationRestingHrPerformance: pearson(
              withHr.map((p) => p.restingHr!),
              withHr.map((p) => p.index)
            ),
          },
  };
}

export function analyzeSleepPerformance(input: SleepPerformanceInput) {
  const pairs = buildPairs(input);
  const of = (kind: Kind) => pairs.filter((p) => p.kind === kind);
  const sessionsWithSleep = new Set(pairs.map((p) => p.day)).size;
  return {
    nightsRecorded: input.nights.length,
    sessionsInPeriod: input.sessions.length,
    sessionsWithSleep,
    method:
      "performanceIndex 100 = rendimento normale della persona nel periodo. Palestra: massimale stimato di ogni esercizio rispetto alla sua mediana. Corsa: passo rispetto al passo mediano (sopra 100 = più veloce). Notte = sonno che termina il giorno della seduta.",
    strength: compare(of("strength")),
    running: compare(of("running")),
    sessions: pairs.slice(-30).map((p) => ({
      day: formatDayIt(p.day),
      kind: p.kind,
      sleep: formatMinutes(p.asleep),
      sleepScore: p.sleepScore,
      restingHr: p.restingHr,
      performanceIndex: round1(p.index),
      avgRpe: p.avgRpe,
    })),
  };
}

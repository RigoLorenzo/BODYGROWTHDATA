import { calculateOneRM } from "@/lib/one-rm-calculator";
import { COACH_TIME_ZONE, formatDayIt, localDayKey } from "./periods";
import type { ActivityKind, SessionData } from "./training-query";

/**
 * Dati dell'orologio (sonno, battito, stress, passi, SpO2) incrociati con gli
 * allenamenti, nelle due direzioni:
 * - before: il fattore della notte/giornata prima della seduta → rendimento
 * - after: l'allenamento del giorno → la notte e la giornata dopo
 *
 * Il rendimento si misura rispetto alla norma della persona (100):
 * - forza: massimale stimato di ogni esercizio rispetto alla sua mediana
 * - corsa: passo rispetto al passo mediano (sopra 100 = più veloce)
 * - cardio (bici, nuoto…): velocità rispetto alla mediana dello stesso sport
 */

export const WELLNESS_FACTORS = [
  "sleep_duration",
  "sleep_score",
  "deep_sleep",
  "rem_sleep",
  "awake_time",
  "awakenings",
  "sleep_heart_rate",
  "respiration_rate",
  "resting_hr",
  "stress",
  "steps",
  "spo2",
] as const;
export type WellnessFactor = (typeof WELLNESS_FACTORS)[number];

export const WELLNESS_DIRECTIONS = ["before", "after"] as const;
export type WellnessDirection = (typeof WELLNESS_DIRECTIONS)[number];

export interface Night {
  /** giorno locale del risveglio (yyyy-MM-dd) */
  date: string;
  asleep: number;
  deep: number | null;
  rem: number | null;
  awake: number | null;
  score: number | null;
  awakeCount: number | null;
  avgHr: number | null;
  respRate: number | null;
}

export interface WellnessDayData {
  date: string;
  restingHr: number | null;
  stressAvg: number | null;
  steps: number | null;
  spo2Avg: number | null;
}

export interface WellnessTrainingInput {
  sessions: SessionData[];
  nights: Night[];
  days: WellnessDayData[];
  /** giorni del periodo (yyyy-MM-dd), per contare i giorni di riposo */
  periodDays: string[];
}

export interface WellnessTrainingQuery {
  factor: WellnessFactor;
  direction: WellnessDirection;
  activity: ActivityKind;
  exerciseIds: string[];
}

type Source = "night" | "day";
type Better = "higher" | "lower";

interface FactorInfo {
  label: string;
  unit: string;
  source: Source;
  better: Better;
  /** il fattore della giornata prima della seduta, non dello stesso giorno (passi e stress includono la seduta) */
  previousDay?: boolean;
  minutes?: boolean;
  night?: (n: Night) => number | null;
  day?: (d: WellnessDayData) => number | null;
}

const FACTORS: Record<WellnessFactor, FactorInfo> = {
  sleep_duration: { label: "Sonno", unit: "ore", source: "night", better: "higher", minutes: true, night: (n) => n.asleep },
  sleep_score: { label: "Punteggio del sonno", unit: "punti", source: "night", better: "higher", night: (n) => n.score },
  deep_sleep: { label: "Sonno profondo", unit: "ore", source: "night", better: "higher", minutes: true, night: (n) => n.deep },
  rem_sleep: { label: "Sonno REM", unit: "ore", source: "night", better: "higher", minutes: true, night: (n) => n.rem },
  awake_time: { label: "Tempo sveglio a letto", unit: "ore", source: "night", better: "lower", minutes: true, night: (n) => n.awake },
  awakenings: { label: "Risvegli", unit: "risvegli", source: "night", better: "lower", night: (n) => n.awakeCount },
  sleep_heart_rate: { label: "FC media nel sonno", unit: "bpm", source: "night", better: "lower", night: (n) => n.avgHr },
  respiration_rate: { label: "Respiri nel sonno", unit: "atti/min", source: "night", better: "lower", night: (n) => n.respRate },
  resting_hr: { label: "FC a riposo", unit: "bpm", source: "day", better: "lower", day: (d) => d.restingHr },
  stress: { label: "Stress medio", unit: "punti", source: "day", better: "lower", previousDay: true, day: (d) => d.stressAvg },
  steps: { label: "Passi", unit: "passi", source: "day", better: "higher", previousDay: true, day: (d) => d.steps },
  spo2: { label: "SpO2 media", unit: "%", source: "day", better: "higher", day: (d) => d.spo2Avg },
};

/** Sotto questo numero di valori per gruppo il confronto non è affidabile */
export const MIN_PER_GROUP = 3;
const MIN_RUN_METERS = 1000;
const EVENING_HOUR = 19;

const round1 = (n: number) => Math.round(n * 10) / 10;
const mean = (list: number[]) => (list.length ? list.reduce((s, v) => s + v, 0) / list.length : null);
const isNum = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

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

export const formatMinutes = (minutes: number) => {
  const total = Math.round(minutes);
  return `${Math.floor(total / 60)}h${String(total % 60).padStart(2, "0")}`;
};

export const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

const localHour = (instant: Date) =>
  Number(new Intl.DateTimeFormat("en-GB", { timeZone: COACH_TIME_ZONE, hour: "2-digit", hourCycle: "h23" }).format(instant));

/* ---------- Valori del fattore per giorno ---------- */

/** La notte principale per giorno di risveglio (la più lunga) */
function mainNights(nights: Night[]) {
  const map = new Map<string, Night>();
  for (const n of nights) if (!map.get(n.date) || n.asleep > map.get(n.date)!.asleep) map.set(n.date, n);
  return map;
}

/** Fattore per giorno: per le notti il giorno del risveglio, per le giornate il giorno stesso */
function factorByDay(info: FactorInfo, input: WellnessTrainingInput) {
  const values = new Map<string, number>();
  if (info.source === "night") {
    for (const [day, n] of mainNights(input.nights)) {
      const v = info.night!(n);
      if (isNum(v)) values.set(day, v);
    }
  } else {
    for (const d of input.days) {
      const v = info.day!(d);
      if (isNum(v) && v > 0) values.set(d.date, v);
    }
  }
  return values;
}

const formatValue = (info: FactorInfo, v: number) => (info.minutes ? formatMinutes(v) : info.unit === "passi" ? Math.round(v) : round1(v));

/* ---------- Rendimento per seduta ---------- */

type Kind = "strength" | "running" | "cardio";

interface Performance {
  sessionId: string;
  kind: Kind;
  index: number;
  avgRpe: number | null;
  heartRate: number | null;
}

const workingSets = (session: SessionData, exerciseIds: string[]) =>
  session.exercises
    .filter((e) => !exerciseIds.length || exerciseIds.includes(e.exerciseId))
    .map((e) => ({ exerciseId: e.exerciseId, sets: e.sets.filter((s) => s.type !== "WARMUP") }));

function bestE1rmByExercise(session: SessionData, exerciseIds: string[]) {
  const best = new Map<string, number>();
  for (const { exerciseId, sets } of workingSets(session, exerciseIds)) {
    for (const s of sets) {
      if (!s.weight || !s.reps) continue;
      const e1rm = calculateOneRM(s.weight, s.reps);
      if (e1rm > (best.get(exerciseId) ?? 0)) best.set(exerciseId, e1rm);
    }
  }
  return best;
}

function averageRpe(session: SessionData, exerciseIds: string[]) {
  const rpes = workingSets(session, exerciseIds).flatMap(({ sets }) => sets.map((s) => s.rpe).filter(isNum));
  const avg = mean(rpes);
  return avg === null ? null : round1(avg);
}

function strengthPerformance(sessions: SessionData[], exerciseIds: string[]): Performance[] {
  const perSession = sessions.map((s) => ({ session: s, best: bestE1rmByExercise(s, exerciseIds) }));
  const history = new Map<string, number[]>();
  for (const { best } of perSession) for (const [id, v] of best) history.set(id, [...(history.get(id) ?? []), v]);
  // Solo esercizi ripetuti: con una seduta sola non c'è una norma
  const baseline = new Map([...history].filter(([, v]) => v.length >= 2).map(([id, v]) => [id, median(v)!]));

  return perSession.flatMap(({ session, best }) => {
    const ratios = [...best].filter(([id]) => baseline.has(id)).map(([id, v]) => v / baseline.get(id)!);
    if (!ratios.length) return [];
    return [{ sessionId: session.id, kind: "strength" as const, index: mean(ratios)! * 100, avgRpe: averageRpe(session, exerciseIds), heartRate: null }];
  });
}

/** Velocità rispetto alla mediana del gruppo (più alto = più veloce) */
function speedPerformance(items: { session: SessionData; group: string; metersPerSecond: number }[], kind: Kind): Performance[] {
  const groups = new Map<string, number[]>();
  for (const i of items) groups.set(i.group, [...(groups.get(i.group) ?? []), i.metersPerSecond]);
  return items.flatMap((i) => {
    const speeds = groups.get(i.group)!;
    if (speeds.length < 2) return [];
    return [{ sessionId: i.session.id, kind, index: (i.metersPerSecond / median(speeds)!) * 100, avgRpe: null, heartRate: i.session.run?.heartRate ?? null }];
  });
}

function runningPerformance(sessions: SessionData[]) {
  const items = sessions
    .filter((s) => s.kind === "run" && s.run && s.run.distance >= MIN_RUN_METERS && s.run.movingTime > 0)
    .map((s) => ({ session: s, group: "run", metersPerSecond: s.run!.distance / s.run!.movingTime }));
  return speedPerformance(items, "running");
}

function cardioPerformance(sessions: SessionData[]) {
  const items = sessions
    .filter((s) => s.kind === "cardio" && s.distance > 0 && s.duration > 0)
    .map((s) => ({ session: s, group: s.sportType ?? "cardio", metersPerSecond: s.distance / s.duration }));
  return speedPerformance(items, "cardio");
}

function performances(sessions: SessionData[], query: WellnessTrainingQuery): Performance[] {
  const { activity, exerciseIds } = query;
  const strengthKinds = activity === "all" ? ["gym", "hyrox"] : [activity];
  const strength = strengthPerformance(
    sessions.filter((s) => strengthKinds.includes(s.kind)),
    exerciseIds
  );
  // Con esercizi scelti conta solo la forza su quegli esercizi
  if (exerciseIds.length) return strength;
  return [
    ...strength,
    ...(activity === "all" || activity === "run" ? runningPerformance(sessions) : []),
    ...(activity === "all" || activity === "cardio" ? cardioPerformance(sessions) : []),
  ];
}

/* ---------- Gruppi ---------- */

interface Point {
  value: number;
  index: number;
  avgRpe: number | null;
  heartRate: number | null;
}

function summarize(info: FactorInfo, points: Point[]) {
  if (!points.length) return null;
  const values = points.map((p) => p.value);
  const rpes = points.map((p) => p.avgRpe).filter(isNum);
  const hrs = points.map((p) => p.heartRate).filter(isNum);
  return {
    sessions: points.length,
    range: `${formatValue(info, Math.min(...values))}–${formatValue(info, Math.max(...values))}`,
    average: formatValue(info, mean(values)!),
    performanceIndex: round1(mean(points.map((p) => p.index))!),
    averageRpe: rpes.length ? round1(mean(rpes)!) : null,
    averageRunHeartRate: hrs.length ? Math.round(mean(hrs)!) : null,
  };
}

/**
 * Soglia che divide i valori in due gruppi il più possibile uguali. Con valori
 * ripetuti (risvegli, punteggi) la mediana lascerebbe un gruppo vuoto: si
 * taglia tra due valori distinti. Null se i valori sono tutti uguali.
 */
export function balancedSplit(values: number[]): number | null {
  const distinct = Array.from(new Set(values)).sort((a, b) => a - b);
  let best: { threshold: number; gap: number } | null = null;
  for (const threshold of distinct.slice(0, -1)) {
    const low = values.filter((v) => v <= threshold).length;
    const gap = Math.abs(values.length - 2 * low);
    if (!best || gap < best.gap) best = { threshold, gap };
  }
  return best?.threshold ?? null;
}

/** Gruppi divisi alla soglia più bilanciata, con differenza e correlazione */
function splitByFactor(info: FactorInfo, points: Point[]) {
  if (!points.length) return null;
  const split = balancedSplit(points.map((p) => p.value));
  const low = split === null ? null : summarize(info, points.filter((p) => p.value <= split));
  const high = split === null ? null : summarize(info, points.filter((p) => p.value > split));
  const better = info.better === "higher" ? high : low;
  const worse = info.better === "higher" ? low : high;
  return {
    sessions: points.length,
    reliable: !!low && !!high && low.sessions >= MIN_PER_GROUP && high.sessions >= MIN_PER_GROUP,
    /** lowerValues: fino a questo valore incluso; higherValues: sopra */
    splitAt: split === null ? null : formatValue(info, split),
    lowerValues: low,
    higherValues: high,
    /** punti di indice: positivo = rendi di più quando il fattore è migliore */
    gainWhenBetter: better && worse ? round1(better.performanceIndex - worse.performanceIndex) : null,
    correlation: pearson(
      points.map((p) => p.value),
      points.map((p) => p.index)
    ),
  };
}

/* ---------- Direzione: fattore prima → rendimento ---------- */

function before(info: FactorInfo, input: WellnessTrainingInput, query: WellnessTrainingQuery) {
  const values = factorByDay(info, input);
  const byId = new Map(input.sessions.map((s) => [s.id, s]));
  const perf = performances(input.sessions, query);
  const pairs = perf.flatMap((p) => {
    const day = localDayKey(byId.get(p.sessionId)!.startedAt);
    const value = values.get(info.previousDay ? shiftDay(day, -1) : day);
    return isNum(value) ? [{ day, kind: p.kind, point: { value, index: p.index, avgRpe: p.avgRpe, heartRate: p.heartRate } }] : [];
  });
  const of = (kind: Kind) => splitByFactor(info, pairs.filter((p) => p.kind === kind).map((p) => p.point));

  return {
    sessionsMeasured: perf.length,
    sessionsWithFactor: pairs.length,
    strength: of("strength"),
    running: of("running"),
    cardio: of("cardio"),
    sessions: pairs.slice(-30).map((p) => ({
      day: formatDayIt(p.day),
      kind: p.kind,
      factor: formatValue(info, p.point.value),
      performanceIndex: round1(p.point.index),
      avgRpe: p.point.avgRpe,
      runHeartRate: p.point.heartRate,
    })),
  };
}

/* ---------- Direzione: allenamento → notte e giornata dopo ---------- */

function groupValues(info: FactorInfo, values: number[]) {
  if (!values.length) return null;
  return { days: values.length, average: formatValue(info, mean(values)!), averageRaw: round1(mean(values)!) };
}

function compareGroups(info: FactorInfo, a: number[], b: number[]) {
  const ga = groupValues(info, a);
  const gb = groupValues(info, b);
  return {
    reliable: a.length >= MIN_PER_GROUP && b.length >= MIN_PER_GROUP,
    difference: ga && gb ? round1(ga.averageRaw - gb.averageRaw) : null,
  };
}

function after(info: FactorInfo, input: WellnessTrainingInput, query: WellnessTrainingQuery) {
  const values = factorByDay(info, input);
  // La notte dopo si chiude il giorno dopo; FC a riposo e SpO2 del mattino dopo; passi e stress del giorno dopo
  const nextValue = (day: string) => values.get(shiftDay(day, 1));
  const sessions = input.sessions.filter((s) => query.activity === "all" || s.kind === query.activity);

  const byDay = new Map<string, SessionData[]>();
  for (const s of sessions) {
    const day = localDayKey(s.startedAt);
    byDay.set(day, [...(byDay.get(day) ?? []), s]);
  }
  // I giorni con altre attività (fuori dal filtro) non contano come riposo
  const anyTraining = new Set(input.sessions.map((s) => localDayKey(s.startedAt)));

  const collect = (days: string[]) => days.map(nextValue).filter(isNum);
  const trainingDays = [...byDay.keys()];
  const restDays = input.periodDays.filter((d) => !anyTraining.has(d));
  const training = collect(trainingDays);
  const rest = collect(restDays);

  const lastStart = (day: string) => Math.max(...byDay.get(day)!.map((s) => localHour(s.startedAt)));
  const evening = collect(trainingDays.filter((d) => lastStart(d) >= EVENING_HOUR));
  const earlier = collect(trainingDays.filter((d) => lastStart(d) < EVENING_HOUR));

  const minutes = (day: string) => byDay.get(day)!.reduce((s, x) => s + x.duration, 0) / 60;
  const durationSplit = balancedSplit(trainingDays.map(minutes));
  const longer = durationSplit === null ? [] : collect(trainingDays.filter((d) => minutes(d) > durationSplit));
  const shorter = durationSplit === null ? [] : collect(trainingDays.filter((d) => minutes(d) <= durationSplit));

  const kinds = Array.from(new Set(sessions.map((s) => s.kind)));
  return {
    afterTrainingDays: groupValues(info, training),
    afterRestDays: groupValues(info, rest),
    trainingVsRest: compareGroups(info, training, rest),
    afterEveningSessions: { startFrom: `${EVENING_HOUR}:00`, ...groupValues(info, evening) },
    afterEarlierSessions: groupValues(info, earlier),
    eveningVsEarlier: compareGroups(info, evening, earlier),
    afterLongerSessions: durationSplit === null ? null : { overMinutes: Math.round(durationSplit), ...groupValues(info, longer) },
    afterShorterSessions: groupValues(info, shorter),
    longerVsShorter: compareGroups(info, longer, shorter),
    byActivity: Object.fromEntries(kinds.map((k) => [k, groupValues(info, collect(trainingDays.filter((d) => byDay.get(d)!.some((s) => s.kind === k))))])),
  };
}

/* ---------- Ingresso ---------- */

export function analyzeWellnessTraining(input: WellnessTrainingInput, query: WellnessTrainingQuery) {
  const info = FACTORS[query.factor];
  const values = factorByDay(info, input);
  const common = {
    factor: { name: query.factor, label: info.label, unit: info.unit, better: info.better, daysWithData: values.size },
  };

  if (query.direction === "after") {
    return {
      ...common,
      direction: "after" as const,
      method: `${info.label} della notte o della giornata dopo ogni giorno di allenamento, confrontata con i giorni di riposo, le sedute serali (dalle ${EVENING_HOUR}) e quelle più lunghe. 'difference' = primo gruppo meno secondo, in ${info.unit === "ore" ? "minuti" : info.unit}.`,
      ...after(info, input, query),
    };
  }
  return {
    ...common,
    direction: "before" as const,
    method: `performanceIndex 100 = rendimento normale della persona nel periodo (forza: massimale stimato per esercizio rispetto alla sua mediana; corsa: passo rispetto al passo mediano; cardio: velocità rispetto alla mediana dello stesso sport; sopra 100 = meglio). ${info.label} ${info.previousDay ? "del giorno prima della seduta" : info.source === "night" ? "della notte prima della seduta" : "del giorno della seduta, misurata al mattino"}. Le sedute sono divise alla mediana del fattore; 'gainWhenBetter' = punti di indice in più quando il fattore è migliore.`,
    ...before(info, input, query),
  };
}

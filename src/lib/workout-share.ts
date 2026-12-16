/**
 * Dati della scheda condivisibile di un allenamento (stile Strava).
 *
 * Logica pura, senza database né rendering: riceve la seduta già caricata e
 * restituisce numeri e testi pronti da impaginare nell'immagine.
 * Le serie di riscaldamento non contano, come nel resto dell'app.
 */

import { getMuscleColor, getMuscleLabel } from "./utils";
import { formatDistance, formatDuration, isStrengthTracking, trackingOf, type TrackingType } from "./tracking";
import { formatTrackedRecord } from "./tracked-records";
import { formatDuration as formatClock, formatKm, formatPace, paceSecondsPerKm } from "./run/format";
import { SPORT_INFO, type Sport } from "./sports";
import { runningSportOf } from "./run/session-runs";

export interface ShareSetLike {
  type?: string | null;
  weight?: number | null;
  reps?: number | null;
  duration?: number | null;
  distance?: number | null;
  calories?: number | null;
}

export interface ShareExerciseLike {
  /** Sport della seduta da cui viene (nella giornata: palestra, Hyrox…) */
  sport?: Sport;
  exercise: { name: string; nameIt?: string | null; primaryMuscle?: string | null; trackingType?: string | null } | null;
  sets: ShareSetLike[];
}

export interface SharePersonalRecordLike {
  recordType: string;
  value: number;
  distance?: number | null;
  duration?: number | null;
  improvementPercent?: number | null;
  exercise: { name: string; nameIt?: string | null } | null;
}

/** Corsa della seduta: la seduta stessa (corsa) o una sua parte (Hyrox) */
export interface ShareRunLike {
  name?: string | null;
  /** metri */
  distance: number;
  /** secondi in movimento */
  movingTime: number;
  avgHeartRate?: number | null;
  elevationGain?: number | null;
  /** Posizione tra gli esercizi (quanti ne vengono prima): l'elenco resta in ordine di tempo */
  afterExercises?: number;
  /** "run" per una corsa a sé, "hyrox" per la corsa dentro la seduta Hyrox */
  sport?: Sport;
}

export interface ShareWorkoutLike {
  /** Sport della seduta; senza, palestra (o corsa per le corse) */
  sport?: Sport;
  startedAt: Date | string;
  endedAt?: Date | string | null;
  duration?: number | null;
  exercises: ShareExerciseLike[];
  personalRecords?: SharePersonalRecordLike[];
  runs?: ShareRunLike[];
}

export interface ShareMuscle {
  muscle: string;
  label: string;
  color: string;
  sets: number;
  /** Quota delle serie totali, da 0 a 1 */
  share: number;
}

export interface ShareExercise {
  name: string;
  color: string;
  /** Es. "4 × 8 · 100 kg" oppure "4 serie · top 100 kg × 6" */
  summary: string;
  pr: string | null;
  sport?: Sport;
}

/** Colonna di uno sport nella giornata: i suoi numeri e le sue attività */
export interface ShareSportGroup {
  sport: Sport;
  label: string;
  /** null = colore del testo */
  color: string | null;
  /** Es. ["6,2 t", "21 serie"] o ["5,01 km", "6'17\"/km"] */
  metrics: string[];
  rows: ShareExercise[];
}

export interface ShareRecord {
  exerciseName: string;
  label: string;
}

export interface ShareRunTotals {
  /** metri */
  distance: number;
  movingTime: number;
  /** secondi al km */
  pace: number | null;
  avgHeartRate: number | null;
  elevationGain: number | null;
}

export interface WorkoutShareStats {
  /** Corse della seduta, sommate; null se non ce ne sono */
  run: ShareRunTotals | null;
  tonnage: number;
  /** metri di SkiErg, vogatore, slitta… (esercizi a distanza) */
  distance: number;
  workingSets: number;
  reps: number;
  exerciseCount: number;
  durationSeconds: number | null;
  topSet: { exerciseName: string; weight: number; reps: number } | null;
  muscles: ShareMuscle[];
  exercises: ShareExercise[];
  /** Con più sport (la giornata, o palestra + corsa): una colonna per sport; vuoto con uno solo */
  groups: ShareSportGroup[];
  records: ShareRecord[];
}

const isWorking = (set: ShareSetLike) => (set.type ?? "WORKING") !== "WARMUP";

const setTonnage = (set: ShareSetLike) => (set.weight ?? 0) * (set.reps ?? 0);

/** 82,5 · 1.250 — decimali e migliaia all'italiana */
export function formatNumberIt(value: number, decimals = 0): string {
  const fixed = value.toFixed(decimals).replace(/\.0+$/, "");
  const [int, dec] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return dec ? `${grouped},${dec}` : grouped;
}

export const formatKg = (kg: number) => `${formatNumberIt(kg, 1)} kg`;

/** Tonnellaggio diviso in valore e unità, per impaginarli con pesi diversi */
export function splitTonnage(kg: number): { value: string; unit: string } {
  // In tonnellate il decimale resta sempre: "6,0 t" si legge meglio di "6 t"
  if (kg >= 1000) return { value: (kg / 1000).toFixed(1).replace(".", ","), unit: "t" };
  return { value: formatNumberIt(kg), unit: "kg" };
}

/** 1h 12m · 48 min */
export function formatShareDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h}h` : `${h}h ${m.toString().padStart(2, "0")}m`;
}

export function workoutDurationSeconds(workout: ShareWorkoutLike): number | null {
  if (workout.duration && workout.duration > 0) return workout.duration;
  if (!workout.endedAt) return null;
  const diff = (new Date(workout.endedAt).getTime() - new Date(workout.startedAt).getTime()) / 1000;
  return diff > 0 ? Math.round(diff) : null;
}

/** Intervallo [inizio, fine] in ms di un allenamento con durata nota */
function interval(workout: ShareWorkoutLike): [number, number] | null {
  const seconds = workoutDurationSeconds(workout);
  if (!seconds) return null;
  const start = new Date(workout.startedAt).getTime();
  return [start, start + seconds * 1000];
}

/** Secondi coperti da almeno un allenamento: le sovrapposizioni contano una volta */
function unionSeconds(workouts: ShareWorkoutLike[]): number | null {
  const ranges = workouts.map(interval).filter((r): r is [number, number] => r !== null).sort((a, b) => a[0] - b[0]);
  if (!ranges.length) return null;
  let total = 0;
  let [start, end] = ranges[0];
  for (const [s, e] of ranges.slice(1)) {
    if (s > end) {
      total += end - start;
      [start, end] = [s, e];
    } else end = Math.max(end, e);
  }
  total += end - start;
  return Math.round(total / 1000);
}

/**
 * Più allenamenti come uno solo: una seduta Hyrox con la sua corsa
 * dell'orologio, o l'intera giornata (palestra + Hyrox + corsa).
 */
export function mergeShareWorkouts(workouts: ShareWorkoutLike[]): ShareWorkoutLike {
  if (workouts.length === 1) return workouts[0];
  const sorted = [...workouts].sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime());
  // Le corse restano al loro posto tra gli esercizi delle sedute precedenti
  let before = 0;
  const runs = sorted.flatMap((w) => {
    const placed = (w.runs ?? []).map((r) => ({
      ...r,
      sport: r.sport ?? runSportOf(w),
      afterExercises: before + (r.afterExercises ?? 0),
    }));
    before += w.exercises.length;
    return placed;
  });
  return {
    sport: sorted[0].sport,
    startedAt: sorted[0].startedAt,
    endedAt: null,
    duration: unionSeconds(sorted),
    exercises: sorted.flatMap((w) => w.exercises.map((e) => ({ ...e, sport: e.sport ?? w.sport ?? "gym" }))),
    personalRecords: sorted.flatMap((w) => w.personalRecords ?? []),
    runs,
  };
}

/** La corsa resta nella colonna Hyrox se fa parte della seduta Hyrox, altrimenti è Corsa */
const runSportOf = (workout: ShareWorkoutLike): Sport => (workout.sport === "hyrox" ? "hyrox" : "run");

/** Corsa dell'orologio che fa parte della seduta (es. la corsa di un Hyrox) */
export interface ShareRunPart {
  startedAt: Date | string;
  endedAt?: Date | string | null;
  duration?: number | null;
  run: ShareRunLike | null;
}

/** La seduta e le sue corse come un allenamento solo: durata, km e attività insieme */
export function withRunParts(workout: ShareWorkoutLike, parts: ShareRunPart[] = []): ShareWorkoutLike {
  const runParts: ShareWorkoutLike[] = parts
    .filter((p) => p.run)
    .map((p) => ({
      startedAt: p.startedAt,
      endedAt: p.endedAt,
      duration: p.duration,
      exercises: [],
      runs: [{ ...p.run!, sport: p.run!.sport ?? runSportOf(workout) }],
    }));
  return mergeShareWorkouts([workout, ...runParts]);
}

/** "H1 + G3"; con titoli lunghi o troppe sedute, "3 allenamenti" */
export function combinedTitle(titles: string[], maxLength = 24): string {
  if (titles.length === 1) return titles[0];
  const joined = titles.join(" + ");
  return joined.length <= maxLength ? joined : `${titles.length} allenamenti`;
}

export const DEFAULT_TIME_ZONE = "Europe/Rome";

/** Fuso orario valido per Intl, altrimenti quello di default */
export function safeTimeZone(timeZone?: string | null): string {
  if (!timeZone) return DEFAULT_TIME_ZONE;
  try {
    new Intl.DateTimeFormat("it-IT", { timeZone });
    return timeZone;
  } catch {
    return DEFAULT_TIME_ZONE;
  }
}

/**
 * Data e ora nel fuso di chi condivide: il server gira in UTC, quindi
 * senza fuso un allenamento serale risulterebbe pomeridiano.
 */
export function zonedDateParts(date: Date | string, timeZone: string) {
  const when = new Date(date);
  const dateLabel = new Intl.DateTimeFormat("it-IT", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(when);
  const timeLabel = new Intl.DateTimeFormat("it-IT", { timeZone, hour: "2-digit", minute: "2-digit" }).format(when);
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(when));
  return { dateLabel, timeLabel, hour };
}

/** Titolo di riserva alla Strava: "Allenamento serale" */
export function timeOfDayTitle(hour: number): string {
  if (hour >= 5 && hour < 12) return "Allenamento mattutino";
  if (hour >= 12 && hour < 18) return "Allenamento pomeridiano";
  if (hour >= 18 && hour < 23) return "Allenamento serale";
  return "Allenamento notturno";
}

const uniformValues = (values: number[]) => values.length > 0 && values.every((v) => v === values[0]);

/** SkiErg, slitta, Assault Bike, plank: metri, calorie o tempo al posto di kg × ripetizioni */
function summarizeTracked(type: TrackingType, sets: ShareSetLike[]): string {
  const count = sets.length;
  const distances = sets.map((s) => s.distance ?? 0).filter((d) => d > 0);
  const durations = sets.map((s) => s.duration ?? 0).filter((d) => d > 0);
  switch (type) {
    case "DISTANCE_TIME": {
      if (!distances.length) return `${count} serie`;
      if (uniformValues(distances)) {
        const best = durations.length ? ` · migliore ${formatDuration(Math.min(...durations))}` : "";
        return `${count} × ${formatDistance(distances[0])}${best}`;
      }
      return `${formatDistance(distances.reduce((a, b) => a + b, 0))} in ${count} serie`;
    }
    case "CALORIES_TIME": {
      const cals = sets.map((s) => s.calories ?? 0).filter((c) => c > 0);
      if (!cals.length) return `${count} serie`;
      return uniformValues(cals) ? `${count} × ${cals[0]} kcal` : `${cals.reduce((a, b) => a + b, 0)} kcal in ${count} serie`;
    }
    case "WEIGHT_DISTANCE": {
      const maxWeight = Math.max(0, ...sets.map((s) => s.weight ?? 0));
      const distance = uniformValues(distances) ? `${count} × ${formatDistance(distances[0])}` : `${count} serie`;
      return maxWeight > 0 ? `${distance} · ${formatKg(maxWeight)}` : distance;
    }
    case "TIME": {
      if (!durations.length) return `${count} serie`;
      return uniformValues(durations)
        ? `${count} × ${formatDuration(durations[0])}`
        : `${count} serie · max ${formatDuration(Math.max(...durations))}`;
    }
    default:
      return `${count} serie`;
  }
}

function summarizeSets(sets: ShareSetLike[], type: TrackingType = "WEIGHT_REPS"): string {
  if (!isStrengthTracking(type)) return summarizeTracked(type, sets);
  const count = sets.length;
  const weights = sets.map((s) => s.weight ?? 0);
  const reps = sets.map((s) => s.reps ?? 0);
  const maxWeight = Math.max(...weights);
  const maxReps = Math.max(...reps);
  const uniform = (values: number[]) => values.every((v) => v === values[0]);

  if (maxReps === 0) {
    const maxDuration = Math.max(...sets.map((s) => s.duration ?? 0));
    return maxDuration > 0 ? `${count} × ${maxDuration}s` : `${count} serie`;
  }
  if (maxWeight === 0) {
    return uniform(reps) ? `${count} × ${maxReps}` : `${count} serie · max ${maxReps} rip.`;
  }
  if (uniform(weights)) {
    const minReps = Math.min(...reps);
    const repsLabel = minReps === maxReps ? `${maxReps}` : `${minReps}-${maxReps}`;
    return `${count} × ${repsLabel} · ${formatKg(maxWeight)}`;
  }

  // Serie top: il carico più alto, a parità di carico più ripetizioni
  const top = sets.reduce((best, s) =>
    (s.weight ?? 0) > (best.weight ?? 0) ||
    ((s.weight ?? 0) === (best.weight ?? 0) && (s.reps ?? 0) > (best.reps ?? 0))
      ? s
      : best
  );
  return `${count} serie · top ${formatKg(top.weight ?? 0)} × ${top.reps ?? 0}`;
}

// Il record più parlante per esercizio: carico prima del 1RM stimato, poi volume e ripetizioni;
// per gli esercizi a metri il miglior tempo, poi distanza, calorie e durata
const RECORD_PRIORITY = ["WEIGHT", "ONE_RM", "SPEED", "VOLUME", "REPS", "DISTANCE", "CALORIES", "ENDURANCE"];

function recordLabel(record: SharePersonalRecordLike): string {
  switch (record.recordType) {
    case "WEIGHT":
      return `${formatKg(record.value)}`;
    case "ONE_RM":
      return `1RM ${formatKg(record.value)}`;
    case "VOLUME":
      return `Volume ${formatKg(record.value)}`;
    case "REPS":
      return `${formatNumberIt(record.value)} rip.`;
    case "SPEED":
      return record.distance ? `${formatDistance(record.distance)} in ${formatDuration(record.duration ?? record.distance / record.value)}` : "";
    default: {
      const tracked = formatTrackedRecord(record);
      return tracked ? tracked.value : formatNumberIt(record.value, 1);
    }
  }
}

/** Nome mostrato: italiano se c'è, come nel resto dell'app */
const displayName = (exercise: { name: string; nameIt?: string | null } | null | undefined) =>
  exercise?.nameIt || exercise?.name || "Esercizio";

/** Record migliore per esercizio, indicizzato per nome inglese (identificativo stabile) */
export function bestRecordsByExercise(records: SharePersonalRecordLike[]): Map<string, ShareRecord> {
  const rank = (type: string) => {
    const index = RECORD_PRIORITY.indexOf(type);
    return index === -1 ? RECORD_PRIORITY.length : index;
  };
  const best = new Map<string, SharePersonalRecordLike>();
  for (const record of records) {
    const name = record.exercise?.name;
    if (!name) continue;
    const current = best.get(name);
    if (!current || rank(record.recordType) < rank(current.recordType)) best.set(name, record);
  }
  return new Map(
    Array.from(best.entries()).map(([name, record]) => [name, { exerciseName: displayName(record.exercise), label: recordLabel(record) }])
  );
}

function aggregateMuscles(exercises: { muscle: string; sets: number }[]): ShareMuscle[] {
  const totals = new Map<string, number>();
  for (const { muscle, sets } of exercises) totals.set(muscle, (totals.get(muscle) ?? 0) + sets);
  const all = Array.from(totals.values()).reduce((sum, v) => sum + v, 0);
  return Array.from(totals.entries())
    .filter(([, sets]) => sets > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([muscle, sets]) => ({
      muscle,
      label: getMuscleLabel(muscle),
      color: getMuscleColor(muscle),
      sets,
      share: all > 0 ? sets / all : 0,
    }));
}

/** Colore delle corse, come nel resto dell'app (--run) */
export const RUN_COLOR = "#a3e635";

/** Media pesata sul tempo: una corsa lunga conta più di un riscaldamento */
function weightedHeartRate(runs: ShareRunLike[]): number | null {
  const withHr = runs.filter((r) => r.avgHeartRate && r.movingTime > 0);
  const time = withHr.reduce((sum, r) => sum + r.movingTime, 0);
  if (!time) return null;
  return Math.round(withHr.reduce((sum, r) => sum + r.avgHeartRate! * r.movingTime, 0) / time);
}

export function runTotals(runs: ShareRunLike[]): ShareRunTotals | null {
  const valid = runs.filter((r) => r.distance > 0);
  if (!valid.length) return null;
  const distance = valid.reduce((sum, r) => sum + r.distance, 0);
  const movingTime = valid.reduce((sum, r) => sum + r.movingTime, 0);
  const elevations = valid.map((r) => r.elevationGain).filter((e): e is number => e != null);
  return {
    distance,
    movingTime,
    pace: paceSecondsPerKm(distance, movingTime),
    avgHeartRate: weightedHeartRate(valid),
    elevationGain: elevations.length ? Math.round(elevations.reduce((a, b) => a + b, 0)) : null,
  };
}

/** "5,01 km · 6'17"/km" */
export const runSummary = (run: Pick<ShareRunLike, "distance" | "movingTime">) =>
  `${formatKm(run.distance)} km · ${formatPace(paceSecondsPerKm(run.distance, run.movingTime))}/km`;

/** 31:32 · 1:02:05 */
export const formatRunTime = (seconds: number) => formatClock(seconds);

const runRow = (r: ShareRunLike): ShareExercise => ({
  name: r.name?.trim() || "Corsa",
  color: RUN_COLOR,
  summary: runSummary(r),
  pr: null,
  sport: r.sport ?? "run",
});

/** Corse ed esercizi nell'ordine in cui sono stati fatti (esercizi senza serie esclusi) */
function activityRows(runs: ShareRunLike[], exercises: (ShareExercise | null)[]): ShareExercise[] {
  const valid = runs.filter((r) => r.distance > 0);
  const rows: ShareExercise[] = [];
  exercises.forEach((exercise, index) => {
    valid.filter((r) => (r.afterExercises ?? 0) === index).forEach((r) => rows.push(runRow(r)));
    if (exercise) rows.push(exercise);
  });
  valid.filter((r) => (r.afterExercises ?? 0) >= exercises.length).forEach((r) => rows.push(runRow(r)));
  return rows;
}

export function buildWorkoutShareStats(workout: ShareWorkoutLike, withGroups = true): WorkoutShareStats {
  const records = bestRecordsByExercise(workout.personalRecords ?? []);
  const all = workout.exercises.map((ex) => ({
    sport: ex.sport,
    key: ex.exercise?.name ?? "Esercizio",
    name: displayName(ex.exercise),
    muscle: ex.exercise?.primaryMuscle ?? "FULL_BODY",
    trackingType: trackingOf(ex.exercise?.trackingType),
    sets: ex.sets.filter(isWorking),
  }));
  const performed = all.filter((ex) => ex.sets.length > 0);

  let topSet: WorkoutShareStats["topSet"] = null;
  for (const ex of performed) {
    for (const set of ex.sets) {
      const weight = set.weight ?? 0;
      const reps = set.reps ?? 0;
      if (weight <= 0 || reps <= 0) continue;
      if (!topSet || weight > topSet.weight || (weight === topSet.weight && reps > topSet.reps)) {
        topSet = { exerciseName: ex.name, weight, reps };
      }
    }
  }

  const tonnage = performed.reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + setTonnage(set), 0), 0);

  const distance = performed
    .filter((ex) => ex.trackingType === "DISTANCE_TIME" || ex.trackingType === "WEIGHT_DISTANCE")
    .reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.distance ?? 0), 0), 0);

  const runs = workout.runs ?? [];
  return {
    run: runTotals(runs),
    tonnage,
    distance,
    workingSets: performed.reduce((sum, ex) => sum + ex.sets.length, 0),
    reps: performed.reduce((sum, ex) => sum + ex.sets.reduce((s, set) => s + (set.reps ?? 0), 0), 0),
    exerciseCount: performed.length,
    durationSeconds: workoutDurationSeconds(workout),
    topSet,
    // SkiErg & co. non sono serie di forza per il muscolo
    muscles: aggregateMuscles(
      performed.filter((ex) => isStrengthTracking(ex.trackingType)).map((ex) => ({ muscle: ex.muscle, sets: ex.sets.length }))
    ),
    // In ordine di tempo: nella seduta la corsa viene prima delle stazioni
    exercises: activityRows(
      runs,
      all.map((ex) =>
        ex.sets.length
          ? {
              name: ex.name,
              color: getMuscleColor(ex.muscle),
              summary: summarizeSets(ex.sets, ex.trackingType),
              pr: records.get(ex.key)?.label ?? null,
              sport: ex.sport,
            }
          : null
      )
    ),
    groups: withGroups ? sportGroups(workout) : [],
    records: Array.from(records.values()),
  };
}

/* ─── Colonne per sport ─── */

export const SPORT_SHARE_COLOR: Partial<Record<Sport, string>> = {
  run: RUN_COLOR,
  hyrox: "#fb923c",
  ride: "#38bdf8",
  swim: "#22d3ee",
  walk: "#fbbf24",
  other: "#a78bfa",
};

const exerciseSport = (e: ShareExerciseLike): Sport => e.sport ?? "gym";
const runSport = (r: ShareRunLike): Sport => r.sport ?? "run";

/** Sport presenti, nell'ordine in cui sono stati fatti */
function sportsInOrder(workout: ShareWorkoutLike): Sport[] {
  const order: Sport[] = [];
  const add = (sport: Sport) => !order.includes(sport) && order.push(sport);
  const runs = (workout.runs ?? []).filter((r) => r.distance > 0);
  workout.exercises.forEach((e, index) => {
    runs.filter((r) => (r.afterExercises ?? 0) === index).forEach((r) => add(runSport(r)));
    if (e.sets.some(isWorking)) add(exerciseSport(e));
  });
  runs.filter((r) => (r.afterExercises ?? 0) >= workout.exercises.length).forEach((r) => add(runSport(r)));
  return order;
}

/** La parte dell'allenamento di uno sport: i suoi esercizi e le sue corse, in ordine */
function sportSlice(workout: ShareWorkoutLike, sport: Sport): ShareWorkoutLike {
  const kept = workout.exercises.map((e) => exerciseSport(e) === sport);
  const keptBefore = (index: number) => kept.slice(0, index).filter(Boolean).length;
  return {
    sport,
    startedAt: workout.startedAt,
    exercises: workout.exercises.filter((_, i) => kept[i]),
    personalRecords: workout.personalRecords,
    runs: (workout.runs ?? [])
      .filter((r) => runSport(r) === sport)
      .map((r) => ({ ...r, afterExercises: keptBefore(r.afterExercises ?? 0) })),
  };
}

const setsLabel = (sets: number) => `${sets} serie`;

/** Metri alle serie, divisi tra corsa e stazioni (SkiErg, slitta, vogatore…) */
function exerciseMeters(workout: ShareWorkoutLike) {
  let run = 0;
  let stations = 0;
  for (const e of workout.exercises) {
    const meters = e.sets.filter(isWorking).reduce((sum, set) => sum + (set.distance ?? 0), 0);
    if (runningSportOf(e.exercise?.name ?? "")) run += meters;
    else stations += meters;
  }
  return { run, stations };
}

const kmLabel = (meters: number) => `${formatKm(meters)} km`;

/** Corsa e stazioni: la corsa dell'orologio vale più dei metri scritti nelle serie */
function hyroxMetrics(slice: ShareWorkoutLike, stats: WorkoutShareStats): string[] {
  const meters = exerciseMeters(slice);
  const runMeters = stats.run?.distance || meters.run;
  const stations = meters.stations > 0 ? `${formatNumberIt(meters.stations)} m` : null;
  const sets = setsLabel(stats.workingSets);
  if (runMeters > 0) return [kmLabel(runMeters), stations ? `${stations} stazioni` : sets];
  return stations ? [stations, `stazioni · ${sets}`] : [sets];
}

/** I numeri in testa alla colonna */
function groupMetrics(sport: Sport, slice: ShareWorkoutLike, stats: WorkoutShareStats): string[] {
  const run = stats.run;
  if (sport === "run" && run) return [kmLabel(run.distance), `${formatPace(run.pace)}/km`];
  if (sport === "hyrox") return hyroxMetrics(slice, stats);
  const metrics: string[] = [];
  if (stats.tonnage > 0) {
    const t = splitTonnage(stats.tonnage);
    metrics.push(`${t.value} ${t.unit}`);
  }
  if (stats.workingSets > 0) metrics.push(setsLabel(stats.workingSets));
  if (run) metrics.push(kmLabel(run.distance));
  return metrics.slice(0, 2);
}

function sportGroups(workout: ShareWorkoutLike): ShareSportGroup[] {
  const sports = sportsInOrder(workout);
  if (sports.length < 2) return [];
  return sports.map((sport) => {
    const slice = sportSlice(workout, sport);
    const stats = buildWorkoutShareStats(slice, false);
    return {
      sport,
      label: SPORT_INFO[sport].label,
      color: SPORT_SHARE_COLOR[sport] ?? null,
      metrics: groupMetrics(sport, slice, stats),
      rows: stats.exercises,
    };
  });
}

/** Solo corsa: i numeri dicono già tutto, l'elenco ripeterebbe la stessa riga */
export const showsActivityList = (stats: WorkoutShareStats) =>
  stats.exercises.length > 0 && !(stats.run && stats.exerciseCount === 0 && stats.exercises.length === 1);

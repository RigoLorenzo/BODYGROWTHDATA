import { subDays } from "date-fns";
import { prisma } from "@/lib/prisma";
import { parseRunWorkout, summarizeRunWorkout } from "@/lib/run-workout";
import { listPlannedRuns } from "@/lib/run/planned";
import { STYLE_INFO, isTrainingStyle } from "@/lib/training-style";
import { calculateOneRM } from "@/lib/one-rm-calculator";
import { prepProgramIds } from "@/lib/prep-program";
import { COACH_TIME_ZONE, formatDayIt, localDayKey, localMidnight, resolvePeriod, type PeriodRequest } from "../data/periods";
import type { DeviceProvider } from "@prisma/client";
import { firstActivity, loadPlanBlocks, loadSessions } from "../data/repository";
import { analyzeWellnessTraining, formatMinutes, shiftDay, type WellnessTrainingQuery } from "../data/wellness-training";
import { wellnessSourceState } from "@/lib/devices/source";
import { missingBriefSlots } from "../proposal-checks";
import { parseRace, racePlan } from "../race";
import { hyroxDayIds } from "@/lib/hyrox-days";
import { PREP_LABELS, daysToRace, hyroxPhase, isPrepKind, prepProgress } from "@/lib/prep";
import { SPORT_INFO, isSport, sportOf, type Sport } from "@/lib/sports";

/** Tool di lettura del profilo, del piano, dello storico di un esercizio e del recupero */

const ageFrom = (birthDate: Date | null, now: Date) =>
  birthDate ? Math.floor((now.getTime() - birthDate.getTime()) / (365.25 * 86_400_000)) : null;

const day = (date: Date) => formatDayIt(localDayKey(date));

export async function athleteOverview(userId: string, now: Date) {
  const since = subDays(now, 28);
  const [user, goals, brief, active, recent, measurement, records, blocks, planned, preps, hyroxDays, wellness] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        name: true,
        trainingStyle: true,
        sports: true,
        profile: {
          select: { weight: true, height: true, birthDate: true, experienceLevel: true, weeklyRunKmGoal: true, maxHeartRate: true, restingHeartRate: true },
        },
      },
    }),
    prisma.goal.findMany({ where: { userId, achieved: false }, orderBy: { createdAt: "desc" }, take: 5 }),
    prisma.athleteBrief.findUnique({ where: { userId } }),
    prisma.activeProgram.findUnique({
      where: { userId },
      select: {
        startedAt: true,
        currentDay: true,
        program: { select: { id: true, name: true, frequency: true, durationWeeks: true, splitType: true, _count: { select: { days: true } } } },
      },
    }),
    prisma.workoutSession.findMany({
      where: { userId, status: "COMPLETED", parentSessionId: null, startedAt: { gte: since } },
      select: {
        startedAt: true,
        workoutType: true,
        sportType: true,
        programDayId: true,
        run: { select: { distance: true } },
        // La corsa dell'orologio unita alla seduta (es. Hyrox)
        parts: { where: { status: "COMPLETED", run: { source: { not: "MANUAL" } } }, select: { run: { select: { distance: true } } } },
      },
      orderBy: { startedAt: "desc" },
    }),
    prisma.bodyMeasurement.findFirst({ where: { userId }, orderBy: { date: "desc" }, select: { date: true, weight: true, bodyFat: true } }),
    prisma.personalRecord.findMany({
      where: { userId, dateAchieved: { gte: subDays(now, 60) } },
      orderBy: { dateAchieved: "desc" },
      take: 5,
      select: { dateAchieved: true, recordType: true, value: true, weight: true, reps: true, exercise: { select: { name: true, nameIt: true } } },
    }),
    loadPlanBlocks(userId),
    listPlannedRuns(userId, localDayKey(now)),
    prisma.prepProgram.findMany({
      where: { userId },
      select: {
        kind: true,
        currentDay: true,
        startedAt: true,
        raceDate: true,
        program: { select: { id: true, name: true, frequency: true, durationWeeks: true, _count: { select: { days: true } } } },
      },
    }),
    hyroxDayIds(userId),
    wellnessSource(userId),
  ]);

  const style = isTrainingStyle(user?.trainingStyle) ? STYLE_INFO[user.trainingStyle] : null;
  const sportOfSession = (s: (typeof recent)[number]): Sport =>
    sportOf({
      kind: s.run ? "run" : s.workoutType === "CARDIO" && s.sportType ? "cardio" : "gym",
      sportType: s.sportType,
      hyrox: !!s.programDayId && hyroxDays.has(s.programDayId),
    });
  const runs = recent.filter((s) => s.run);
  return {
    today: day(now),
    name: user?.name ?? null,
    trainingStyle: style ? { value: style.value, name: style.name, goal: style.goal } : null,
    // Sport scelti nell'app; vuoto = non ancora scelti
    sports: (user?.sports ?? []).filter(isSport).map((s) => SPORT_INFO[s].label),
    prepPrograms: preps.map((p) => prepInfo(p, now)),
    profile: user?.profile
      ? {
          weightKg: user.profile.weight,
          heightCm: user.profile.height,
          age: ageFrom(user.profile.birthDate, now),
          experienceLevel: user.profile.experienceLevel,
          weeklyRunKmGoal: user.profile.weeklyRunKmGoal,
        }
      : null,
    latestBodyMeasurement: measurement ? { day: day(measurement.date), weightKg: measurement.weight, bodyFat: measurement.bodyFat } : null,
    goals: goals.map((g) => ({
      targetBodyWeight: g.targetBodyWeight,
      weeklyFrequency: g.weeklyFrequency,
      targetLift: g.targetLift,
      targetLiftWeight: g.targetLiftWeight,
      deadline: g.deadline ? day(g.deadline) : null,
    })),
    athleteBrief: brief
      ? {
          primaryGoal: brief.primaryGoal,
          goalDetails: brief.goalDetails,
          daysPerWeek: brief.daysPerWeek,
          preferredDays: brief.preferredDays,
          sessionMinutes: brief.sessionMinutes,
          equipment: brief.equipment,
          likedExerciseIds: brief.likedExerciseIds,
          dislikedExerciseIds: brief.dislikedExerciseIds,
          injuries: brief.injuries,
          notes: brief.notes,
        }
      : null,
    race: raceInfo(brief?.race, now),
    missingForNewPlan: missingBriefSlots(brief),
    activeProgram: active
      ? {
          id: active.program.id,
          name: active.program.name,
          daysInPlan: active.program._count.days,
          frequencyPerWeek: active.program.frequency,
          durationWeeks: active.program.durationWeeks,
          splitType: active.program.splitType,
          activeSince: day(active.startedAt),
          workoutsDoneOnPlan: active.currentDay,
        }
      : null,
    planHistory: blocks.map((b) => ({ plan: b.name, from: day(b.from), to: b.to ? day(new Date(b.to.getTime() - 1)) : "oggi", current: b.current })),
    // Allenamenti di corsa preparati nell'app (e inviati all'orologio) con la corsa vera, se c'è
    plannedRuns: planned.map((p) => ({
      day: formatDayIt(p.date),
      name: p.name,
      planned: summarizeRunWorkout(p.workout),
      status: p.result ? (p.result.outcome === "done" ? "fatto" : "parziale") : "da fare",
      actual: p.result
        ? {
            km: Math.round(p.result.distance / 100) / 10,
            paceSecPerKm: p.result.paceSecPerKm ? Math.round(p.result.paceSecPerKm) : null,
            paceVsTarget: p.result.paceVsTarget,
          }
        : null,
    })),
    last4Weeks: {
      workouts: recent.length,
      gym: recent.length - runs.length,
      runs: runs.length,
      runKm: Math.round(runs.reduce((s, r) => s + (r.run?.distance ?? 0), 0) / 100) / 10,
      bySport: bySport(recent.map((s) => ({ sport: sportOfSession(s), partKm: partMeters(s.parts) }))),
      lastWorkout: recent[0] ? day(recent[0].startedAt) : null,
    },
    recentRecords: records.map((r) => ({
      day: day(r.dateAchieved),
      exercise: r.exercise.nameIt ?? r.exercise.name,
      type: r.recordType,
      value: r.value,
      weight: r.weight,
      reps: r.reps,
    })),
    wellnessConnected: wellness !== null,
  };
}

const partMeters = (parts: { run: { distance: number } | null }[]) => parts.reduce((s, p) => s + (p.run?.distance ?? 0), 0);

/** Allenamenti per sport nelle ultime 4 settimane; per Hyrox anche i km corsi dentro le sedute */
function bySport(sessions: { sport: Sport; partKm: number }[]) {
  const totals = new Map<Sport, { workouts: number; meters: number }>();
  for (const { sport, partKm } of sessions) {
    const entry = totals.get(sport) ?? { workouts: 0, meters: 0 };
    entry.workouts += 1;
    entry.meters += partKm;
    totals.set(sport, entry);
  }
  return Array.from(totals.entries()).map(([sport, t]) => ({
    sport: SPORT_INFO[sport].label,
    workouts: t.workouts,
    ...(t.meters > 0 ? { runKmInsideSessions: Math.round(t.meters / 100) / 10 } : {}),
  }));
}

interface PrepRow {
  kind: string;
  currentDay: number;
  startedAt: Date;
  raceDate: Date | null;
  program: { id: string; name: string; frequency: number; durationWeeks: number; _count: { days: number } };
}

/** Preparazione attiva (es. Hyrox): settimana, fase e gara */
function prepInfo(p: PrepRow, now: Date) {
  const progress = prepProgress(p.currentDay, p.program._count.days, p.program.frequency, p.program.durationWeeks);
  const raceDay = p.raceDate ? p.raceDate.toISOString().slice(0, 10) : null;
  return {
    kind: isPrepKind(p.kind) ? PREP_LABELS[p.kind] : p.kind,
    programId: p.program.id,
    name: p.program.name,
    startedOn: day(p.startedAt),
    week: progress.week,
    durationWeeks: p.program.durationWeeks,
    sessionsPerWeek: p.program.frequency,
    completed: progress.completed,
    ...(p.kind === "hyrox" ? { phase: hyroxPhase(progress.week) } : {}),
    raceDate: raceDay ? formatDayIt(raceDay) : null,
    daysToRace: raceDay ? daysToRace(raceDay, localDayKey(now)) : null,
  };
}

/** Gara dichiarata e fase della preparazione (null se non c'è) */
function raceInfo(value: unknown, now: Date) {
  const race = parseRace(value);
  return race ? { ...race, ...racePlan(race, localDayKey(now)) } : null;
}

export async function programDetail(userId: string, programId?: string) {
  const active = await prisma.activeProgram.findUnique({ where: { userId }, select: { programId: true, currentDay: true } });
  const id = programId ?? active?.programId;
  if (!id) return { error: "Nessun piano attivo. Puoi proporne uno nuovo con propose_program." };

  // Piani dell'utente e quelli delle sue preparazioni (es. Hyrox, che sono modelli dell'app)
  const preps = await prepProgramIds(userId);
  const program = await prisma.program.findFirst({
    where: preps.has(id) ? { id } : { id, creatorId: userId },
    include: { days: { orderBy: { dayIndex: "asc" }, include: { exercises: { orderBy: { orderIndex: "asc" } } } } },
  });
  if (!program) return { error: "Piano non trovato." };

  const exerciseIds = program.days.flatMap((d) => d.exercises.map((e) => e.exerciseId));
  const exercises = await prisma.exercise.findMany({
    where: { id: { in: exerciseIds } },
    select: { id: true, name: true, nameIt: true, primaryMuscle: true },
  });
  const byId = new Map(exercises.map((e) => [e.id, e]));

  return {
    id: program.id,
    name: program.name,
    description: program.description,
    frequencyPerWeek: program.frequency,
    durationWeeks: program.durationWeeks,
    splitType: program.splitType,
    isActive: active?.programId === program.id,
    // Settimana in corso e prossimo giorno da fare (solo per il piano attivo)
    progress:
      active?.programId === program.id && program.days.length > 0
        ? {
            week: Math.floor(active.currentDay / program.days.length) + 1,
            nextDayId: program.days[active.currentDay % program.days.length].id,
          }
        : null,
    days: program.days.map((d) => ({
      dayId: d.id,
      name: d.name,
      workoutType: d.workoutType,
      run: parseRunWorkout(d.run),
      exercises: d.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        name: byId.get(e.exerciseId)?.nameIt ?? byId.get(e.exerciseId)?.name ?? "Esercizio",
        primaryMuscle: byId.get(e.exerciseId)?.primaryMuscle ?? null,
        sets: e.sets,
        reps: e.repsMin === e.repsMax ? `${e.repsMin}` : `${e.repsMin}-${e.repsMax}`,
        rpe: e.rpe,
        restSeconds: e.restSeconds,
        notes: e.notes,
        ...(e.targetDistance ? { targetDistanceM: e.targetDistance } : {}),
        ...(e.targetDuration ? { targetDurationS: e.targetDuration } : {}),
      })),
    })),
  };
}

export async function exerciseHistory(userId: string, exerciseId: string, lastSessions: number) {
  const exercise = await prisma.exercise.findFirst({
    where: { id: exerciseId, OR: [{ isPublic: true }, { createdById: userId }, { isCustom: false }] },
    select: { name: true, nameIt: true },
  });
  if (!exercise) return { error: "Esercizio non trovato. Usa search_exercises per l'id." };

  const rows = await prisma.workoutExercise.findMany({
    where: { exerciseId, session: { userId, status: "COMPLETED" } },
    orderBy: { session: { startedAt: "desc" } },
    take: lastSessions,
    select: {
      session: { select: { startedAt: true } },
      sets: { orderBy: { setNumber: "asc" }, select: { type: true, weight: true, reps: true, rpe: true } },
    },
  });

  return {
    exercise: exercise.nameIt ?? exercise.name,
    sessions: rows.map((r) => {
      const working = r.sets.filter((s) => s.type !== "WARMUP");
      const best = working.reduce((max, s) => (s.weight && s.reps ? Math.max(max, calculateOneRM(s.weight, s.reps)) : max), 0);
      return {
        day: day(r.session.startedAt),
        sets: working.map((s) => `${s.weight ?? 0}kg×${s.reps ?? 0}${s.rpe ? ` @RPE ${s.rpe}` : ""}`),
        warmupSets: r.sets.length - working.length,
        bestE1rm: best ? Math.round(best * 10) / 10 : null,
      };
    }),
  };
}

const avg = (values: (number | null | undefined)[]) => {
  const list = values.filter((v): v is number => typeof v === "number");
  return list.length ? Math.round((list.reduce((s, v) => s + v, 0) / list.length) * 10) / 10 : null;
};

/**
 * Fonte del benessere con la stessa regola della sezione Benessere: la scelta
 * dell'utente, altrimenti il primo orologio collegato, altrimenti quello da cui
 * sono già arrivati dati. Chi ha collegato l'orologio prima della scelta della
 * fonte ha la colonna vuota: leggerla da sola fa dire al Coach "non collegato".
 */
async function wellnessSource(userId: string) {
  const state = await wellnessSourceState(userId);
  if (state.active) return state.active;
  const stored = await prisma.sleepSession.findFirst({ where: { userId, source: state.shown }, select: { id: true } });
  return stored ? state.shown : null;
}

const NO_WATCH = { error: "Nessun dato di sonno e battito: nessun orologio collegato e nessun dato già sincronizzato." };

export async function recoverySummary(userId: string, days: number, now: Date) {
  const source = await wellnessSource(userId);
  if (!source) return NO_WATCH;

  const fromDay = localDayKey(subDays(now, days));
  const [wellness, sleep] = await Promise.all([
    prisma.wellnessDay.findMany({
      where: { userId, source, date: { gte: fromDay } },
      orderBy: { date: "asc" },
      select: { date: true, steps: true, restingHr: true, stressAvg: true, spo2Avg: true },
    }),
    prisma.sleepSession.findMany({
      where: { userId, source, isNap: false, date: { gte: fromDay } },
      orderBy: { date: "asc" },
      select: { date: true, asleep: true, deep: true, rem: true, score: true },
    }),
  ]);

  const half = <T,>(list: T[]) => [list.slice(0, Math.floor(list.length / 2)), list.slice(Math.floor(list.length / 2))];
  const [hrEarly, hrLate] = half(wellness);
  return {
    days,
    source,
    restingHr: { average: avg(wellness.map((w) => w.restingHr)), firstHalf: avg(hrEarly.map((w) => w.restingHr)), secondHalf: avg(hrLate.map((w) => w.restingHr)) },
    stressAverage: avg(wellness.map((w) => w.stressAvg)),
    stepsAverage: avg(wellness.map((w) => w.steps)),
    sleep: {
      nights: sleep.length,
      averageAsleepMinutes: avg(sleep.map((s) => s.asleep)),
      averageDeepMinutes: avg(sleep.map((s) => s.deep)),
      averageRemMinutes: avg(sleep.map((s) => s.rem)),
      averageScore: avg(sleep.map((s) => s.score)),
    },
    lastDays: wellness.slice(-3).map((w) => ({
      day: formatDayIt(w.date),
      restingHr: w.restingHr,
      stress: w.stressAvg,
      sleepMinutes: sleep.find((s) => s.date === w.date)?.asleep ?? null,
    })),
  };
}

const MAX_ANALYSIS_DAYS = 365;
const MAX_DETAIL_DAYS = 31;
const parseDay = (day: string) => {
  const [year, month, date] = day.split("-").map(Number);
  return { year, month, day: date };
};

/** Giorni locali da fromDay a toDay inclusi */
function daysBetween(fromDay: string, toDay: string) {
  const out: string[] = [];
  for (let d = fromDay; d <= toDay; d = shiftDay(d, 1)) out.push(d);
  return out;
}

/** Il periodo chiesto, limitato a oggi e a una durata massima (gli ultimi giorni) */
async function wellnessPeriod(userId: string, request: PeriodRequest, now: Date, maxDays: number) {
  const period = resolvePeriod(request, now, await firstActivity(userId));
  const today = localDayKey(now);
  const toDay = period.toDay < today ? period.toDay : today;
  const minFrom = shiftDay(toDay, -(maxDays - 1));
  const fromDay = period.fromDay > minFrom ? period.fromDay : minFrom;
  return {
    ...period,
    fromDay,
    toDay,
    from: fromDay === period.fromDay ? period.from : localMidnight(parseDay(fromDay)),
    truncated: fromDay !== period.fromDay ? `Periodo limitato agli ultimi ${maxDays} giorni.` : undefined,
  };
}

async function loadWellness(userId: string, source: DeviceProvider, fromDay: string, toDay: string) {
  const range = { gte: fromDay, lte: toDay };
  return Promise.all([
    prisma.sleepSession.findMany({
      where: { userId, source, date: range },
      orderBy: { startAt: "asc" },
      select: {
        date: true,
        startAt: true,
        endAt: true,
        isNap: true,
        asleep: true,
        deep: true,
        light: true,
        rem: true,
        awake: true,
        score: true,
        awakeCount: true,
        avgHr: true,
        minHr: true,
        respRate: true,
      },
    }),
    prisma.wellnessDay.findMany({
      where: { userId, source, date: range },
      orderBy: { date: "asc" },
      select: {
        date: true,
        steps: true,
        restingHr: true,
        avgHr: true,
        minHr: true,
        maxHr: true,
        stressAvg: true,
        stressMax: true,
        spo2Avg: true,
        spo2Min: true,
      },
    }),
  ]);
}

export interface WellnessTrainingRequest extends WellnessTrainingQuery {
  period: PeriodRequest;
}

/** Dati dell'orologio incrociati con gli allenamenti (prima → rendimento, oppure allenamento → dopo) */
export async function wellnessVsTraining(userId: string, request: WellnessTrainingRequest, now: Date) {
  const source = await wellnessSource(userId);
  if (!source) return NO_WATCH;

  const period = await wellnessPeriod(userId, request.period, now, MAX_ANALYSIS_DAYS);
  // Un giorno in più per lato: il giorno prima della prima seduta e la notte dopo l'ultima
  const [sessions, [sleeps, days]] = await Promise.all([
    loadSessions(userId, period.from, period.to),
    loadWellness(userId, source, shiftDay(period.fromDay, -1), shiftDay(period.toDay, 1)),
  ]);

  const result = analyzeWellnessTraining(
    {
      sessions,
      nights: sleeps.filter((n) => !n.isNap),
      days,
      periodDays: daysBetween(period.fromDay, period.toDay),
    },
    request
  );
  return {
    period: { from: period.fromDay, to: period.toDay, label: period.label, note: period.truncated },
    source,
    activity: request.activity,
    exerciseIds: request.exerciseIds.length ? request.exerciseIds : undefined,
    ...result,
  };
}

const clock = (instant: Date) =>
  new Intl.DateTimeFormat("it-IT", { timeZone: COACH_TIME_ZONE, hour: "2-digit", minute: "2-digit" }).format(instant);

/** Giorno per giorno: notte, battito, stress, passi, SpO2 e allenamenti */
export async function wellnessDays(userId: string, request: PeriodRequest, now: Date) {
  const source = await wellnessSource(userId);
  if (!source) return NO_WATCH;

  const period = await wellnessPeriod(userId, request, now, MAX_DETAIL_DAYS);
  const [sessions, [sleeps, days]] = await Promise.all([
    loadSessions(userId, period.from, period.to),
    loadWellness(userId, source, period.fromDay, period.toDay),
  ]);

  const dayRows = new Map(days.map((d) => [d.date, d]));
  const rows = daysBetween(period.fromDay, period.toDay).map((date) => {
    const d = dayRows.get(date);
    const nights = sleeps.filter((s) => s.date === date);
    const main = nights.filter((s) => !s.isNap).sort((a, b) => b.asleep - a.asleep)[0];
    const naps = nights.filter((s) => s.isNap);
    const training = sessions.filter((s) => localDayKey(s.startedAt) === date);
    return {
      day: formatDayIt(date),
      date,
      night: main
        ? {
            bedtime: clock(main.startAt),
            wakeUp: clock(main.endAt),
            asleep: formatMinutes(main.asleep),
            deep: main.deep === null ? null : formatMinutes(main.deep),
            light: main.light === null ? null : formatMinutes(main.light),
            rem: main.rem === null ? null : formatMinutes(main.rem),
            awake: main.awake === null ? null : formatMinutes(main.awake),
            score: main.score,
            awakenings: main.awakeCount,
            avgHr: main.avgHr,
            minHr: main.minHr,
            respirationRate: main.respRate,
          }
        : null,
      naps: naps.length ? { count: naps.length, asleep: formatMinutes(naps.reduce((s, n) => s + n.asleep, 0)) } : null,
      restingHr: d?.restingHr ?? null,
      heartRate: d && (d.avgHr || d.maxHr) ? { avg: d.avgHr, min: d.minHr, max: d.maxHr } : null,
      stress: d && d.stressAvg !== null ? { avg: d.stressAvg, max: d.stressMax } : null,
      steps: d?.steps ?? null,
      spo2: d && d.spo2Avg !== null ? { avg: d.spo2Avg, min: d.spo2Min } : null,
      training: training.map((s) => ({
        kind: s.kind,
        sport: s.sportType ?? undefined,
        start: clock(s.startedAt),
        minutes: Math.round(s.duration / 60),
        km: s.run ? Math.round(s.run.distance / 100) / 10 : s.distance ? Math.round(s.distance / 100) / 10 : undefined,
        runHeartRate: s.run?.heartRate ?? undefined,
        runMaxHeartRate: s.run?.maxHeartRate ?? undefined,
        exercises: s.exercises.length ? s.exercises.map((e) => e.name) : undefined,
      })),
    };
  });

  return {
    period: { from: period.fromDay, to: period.toDay, label: period.label, note: period.truncated },
    source,
    daysWithSleep: rows.filter((r) => r.night).length,
    days: rows,
  };
}

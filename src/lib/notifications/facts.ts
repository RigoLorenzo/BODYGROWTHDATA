import { localDate, localDayKey, localMidnight } from "@/lib/coach/data/periods";
import { wellnessSourceState } from "@/lib/devices/source";
import { prisma } from "@/lib/prisma";
import { weeklyGoalHistory } from "@/lib/weekly-goal-server";
import { readiness } from "@/lib/wellness/insights";
import type { SleepJson } from "@/lib/wellness/types";
import { KIND_TYPE, NOTIFICATION_KINDS, type NotificationKind } from "./kinds";
import type { MonthTotals, UserFacts } from "./policy";

/** Lettura dei dati che servono alle notifiche programmate di un utente */

const MONTHS = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
const DAY_MS = 86_400_000;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

async function monthTotals(userId: string, now: Date): Promise<MonthTotals> {
  const today = localDate(now);
  const year = today.month === 1 ? today.year - 1 : today.year;
  const month = today.month === 1 ? 12 : today.month - 1;
  const from = localMidnight({ year, month, day: 1 });
  const to = localMidnight({ year: today.year, month: today.month, day: 1 });
  const [gymSessions, runs, records] = await Promise.all([
    prisma.workoutSession.count({ where: { userId, status: "COMPLETED", startedAt: { gte: from, lt: to }, workoutType: { not: "CARDIO" } } }),
    prisma.runActivity.findMany({ where: { userId, startedAt: { gte: from, lt: to } }, select: { distance: true } }),
    prisma.personalRecord.count({ where: { userId, dateAchieved: { gte: from, lt: to } } }),
  ]);
  return {
    label: MONTHS[month - 1],
    key: `${year}-${String(month).padStart(2, "0")}`,
    gymSessions,
    runs: runs.length,
    km: runs.reduce((s, r) => s + r.distance, 0) / 1000,
    records,
  };
}

async function lastActivity(userId: string, now: Date) {
  const since = new Date(now.getTime() - 60 * DAY_MS);
  const [session, run, sessions, runs] = await Promise.all([
    prisma.workoutSession.findFirst({ where: { userId, status: "COMPLETED" }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
    prisma.runActivity.findFirst({ where: { userId }, orderBy: { startedAt: "desc" }, select: { startedAt: true } }),
    prisma.workoutSession.count({ where: { userId, status: "COMPLETED", parentSessionId: null, startedAt: { gte: since } } }),
    prisma.runActivity.count({ where: { userId, startedAt: { gte: since } } }),
  ]);
  const latest = [session?.startedAt, run?.startedAt].filter((d): d is Date => !!d).sort((a, b) => b.getTime() - a.getTime())[0];
  const day = latest ? localDayKey(latest) : null;
  return { day, daysSince: day ? daysBetween(day, localDayKey(now)) : null, recent: sessions + runs };
}

/** Prontezza di stamattina da sonno e FC a riposo (senza orologio: null) */
async function todayReadiness(userId: string, now: Date): Promise<UserFacts["readiness"]> {
  const source = await wellnessSourceState(userId);
  if (!source.active) return null;
  const [days, sleeps] = await Promise.all([
    prisma.wellnessDay.findMany({
      where: { userId, source: source.active, date: { gte: isoDay(new Date(now.getTime() - 35 * DAY_MS)) } },
      orderBy: { date: "asc" },
      select: {
        date: true,
        steps: true,
        distance: true,
        activeCalories: true,
        restingHr: true,
        avgHr: true,
        minHr: true,
        maxHr: true,
        spo2Avg: true,
        spo2Min: true,
        stressAvg: true,
        stressMax: true,
      },
    }),
    prisma.sleepSession.findMany({
      where: { userId, source: source.active, date: { gte: isoDay(new Date(now.getTime() - 3 * DAY_MS)) } },
      orderBy: { startAt: "asc" },
    }),
  ]);
  const nights: SleepJson[] = sleeps.map((s) => ({
    id: s.id,
    date: s.date,
    startAt: s.startAt.toISOString(),
    endAt: s.endAt.toISOString(),
    duration: s.duration,
    asleep: s.asleep,
    deep: s.deep,
    light: s.light,
    rem: s.rem,
    awake: s.awake,
    score: s.score,
    isNap: s.isNap,
    avgHr: s.avgHr,
    minHr: s.minHr,
    maxHr: s.maxHr,
    respRate: s.respRate,
    awakeCount: s.awakeCount,
    stages: null,
  }));
  const ready = readiness(nights, days, [], now);
  return ready ? { score: ready.score, tone: ready.tone } : null;
}

async function sentRecently(userId: string, now: Date): Promise<Set<NotificationKind>> {
  const rows = await prisma.notification.findMany({
    where: { userId, pushed: true, createdAt: { gte: new Date(now.getTime() - 3 * DAY_MS) } },
    select: { type: true },
  });
  const types = new Set<string>(rows.map((r) => r.type));
  return new Set(NOTIFICATION_KINDS.filter((k) => types.has(KIND_TYPE[k])));
}

export async function userFacts(userId: string, now: Date): Promise<UserFacts> {
  const today = localDate(now);
  const weekdayJs = new Date(Date.UTC(today.year, today.month - 1, today.day)).getUTCDay();
  const [weekly, lastMonth, activity, ready, recent] = await Promise.all([
    weeklyGoalHistory(userId, now),
    today.day === 1 ? monthTotals(userId, now) : null,
    lastActivity(userId, now),
    todayReadiness(userId, now),
    sentRecently(userId, now),
  ]);
  return {
    today: localDayKey(now),
    weekday: weekdayJs === 0 ? 7 : weekdayJs,
    dayOfMonth: today.day,
    goals: weekly.goals,
    weeks: weekly.history,
    lastMonth,
    lastActivityDay: activity.day,
    daysSinceLastActivity: activity.daysSince,
    recentActivities: activity.recent,
    readiness: ready,
    sentRecently: recent,
  };
}

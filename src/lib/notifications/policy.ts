import { FITNESS_PATH, PLAN_PATH, RUN_HOME } from "@/lib/routes";
import { formatPace } from "@/lib/run-workout";
import { goalText, hasGoals, sessionsDone, weekProgress, type WeekTotals, type WeeklyGoals } from "@/lib/weekly-goal";
import type { NotificationKind, NotificationPrefs, PushMessage } from "./kinds";

/**
 * Quali notifiche programmate merita oggi un utente. Funzioni pure: i dati
 * arrivano già letti (facts.ts), l'invio e i limiti sono in send.ts.
 * Il risultato è in ordine di importanza: se ne invia al massimo una.
 */

export interface MonthTotals {
  /** "novembre" */
  label: string;
  /** "2026-11" */
  key: string;
  gymSessions: number;
  runs: number;
  km: number;
  records: number;
}

export interface UserFacts {
  /** yyyy-MM-dd nel fuso di Roma */
  today: string;
  /** 1 = lunedì … 7 = domenica */
  weekday: number;
  dayOfMonth: number;
  goals: WeeklyGoals;
  /** Settimane in ordine cronologico, l'ultima è quella in corso */
  weeks: WeekTotals[];
  lastMonth: MonthTotals | null;
  /** Ultimo giorno con un allenamento o una corsa e quanti in tutto negli ultimi 60 giorni */
  lastActivityDay: string | null;
  daysSinceLastActivity: number | null;
  recentActivities: number;
  readiness: { score: number; tone: "good" | "neutral" | "warn" | "bad" } | null;
  /** Tipi già inviati negli ultimi 3 giorni */
  sentRecently: Set<NotificationKind>;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace(".", ","));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Settimane di fila raggiunte prima di quella in corso */
export function previousStreak(weeks: WeekTotals[], goals: WeeklyGoals): number {
  let count = 0;
  for (let i = weeks.length - 2; i >= 0; i--) {
    if (!weekProgress(weeks[i], goals).reached) break;
    count++;
  }
  return count;
}

/** Cosa manca alla settimana in corso per ciascun obiettivo non ancora raggiunto */
function missing(week: WeekTotals, goals: WeeklyGoals) {
  return weekProgress(week, goals)
    .items.filter((i) => !i.reached)
    .map((i) => ({ kind: i.kind, left: Math.round((i.target - i.done) * 10) / 10, item: i }));
}

const leftText = (left: { kind: "sessions" | "km"; left: number }) =>
  left.kind === "sessions" ? plural(left.left, "seduta", "sedute") : `${fmt(left.left)} km`;

function recovery(f: UserFacts): PushMessage | null {
  if (!f.readiness || f.readiness.tone !== "bad" || f.sentRecently.has("recovery")) return null;
  return {
    kind: "recovery",
    title: "Oggi meglio andare piano",
    body: `Prontezza ${f.readiness.score}/100: sonno e battito dicono che hai bisogno di recupero. Allenamento leggero o riposo.`,
    url: "/wellness",
    dedupeKey: `recovery:${f.today}`,
  };
}

function streakAtRisk(f: UserFacts): PushMessage | null {
  if (f.weekday !== 7 || !hasGoals(f.goals)) return null;
  const streak = previousStreak(f.weeks, f.goals);
  const current = f.weeks.at(-1);
  if (streak < 2 || !current) return null;
  const left = missing(current, f.goals);
  // Solo se si può ancora salvare oggi: una seduta o pochi km
  if (left.length === 0 || left.some((l) => (l.kind === "sessions" ? l.left > 1 : l.left > 12))) return null;
  return {
    kind: "streak_at_risk",
    title: `${streak} settimane di fila: non fermarti ora`,
    body: `Ti manca ${left.map(leftText).join(" e ")} per tenere viva la serie. Hai tempo fino a stasera.`,
    url: "/dashboard",
    dedupeKey: `streak:${current.week}`,
  };
}

function goalAtRisk(f: UserFacts): PushMessage | null {
  if (f.weekday !== 4 || !hasGoals(f.goals)) return null;
  const current = f.weeks.at(-1);
  if (!current) return null;
  const left = missing(current, f.goals);
  const daysLeft = 8 - f.weekday;
  // Indietro (meno di metà fatta) ma ancora raggiungibile
  const behind = left.filter((l) => l.item.ratio < 0.5);
  if (behind.length === 0 || left.some((l) => l.kind === "sessions" && l.left > daysLeft)) return null;
  return {
    kind: "goal_at_risk",
    title: "Obiettivo della settimana: sei ancora in tempo",
    body: `Ti ${left.length === 1 && left[0].left === 1 && left[0].kind === "sessions" ? "manca" : "mancano"} ${left.map(leftText).join(" e ")} in ${daysLeft} giorni.`,
    url: PLAN_PATH,
    dedupeKey: `goal:${current.week}`,
  };
}

function comeback(f: UserFacts): PushMessage | null {
  const days = f.daysSinceLastActivity;
  if (days == null || days < 7 || days > 10 || f.recentActivities < 3 || !f.lastActivityDay) return null;
  return {
    kind: "comeback",
    title: "Si riparte?",
    body: `Sono ${days} giorni dall'ultimo allenamento. Una seduta facile basta per ripartire: il piano ti aspetta da dove l'hai lasciato.`,
    url: PLAN_PATH,
    dedupeKey: `comeback:${f.lastActivityDay}`,
  };
}

function monthlyReport(f: UserFacts): PushMessage | null {
  const m = f.lastMonth;
  if (f.dayOfMonth !== 1 || !m || m.gymSessions + m.runs === 0) return null;
  const parts = [
    m.gymSessions ? plural(m.gymSessions, "seduta in palestra", "sedute in palestra") : "",
    m.runs ? `${plural(m.runs, "corsa", "corse")} (${fmt(Math.round(m.km * 10) / 10)} km)` : "",
    m.records ? plural(m.records, "record personale", "record personali") : "",
  ].filter(Boolean);
  return {
    kind: "monthly_report",
    title: `Il tuo ${m.label}`,
    body: `${parts.join(", ")}. Guarda i dettagli e confronta con il mese prima.`,
    url: FITNESS_PATH,
    dedupeKey: `monthly:${m.key}`,
  };
}

function weeklyReport(f: UserFacts): PushMessage | null {
  const last = f.weeks.at(-2);
  if (f.weekday !== 1 || !last || last.gymSessions + last.runs === 0) return null;
  const sessions = sessionsDone(last, f.goals);
  const parts = [plural(f.goals.runsCount ? sessions : last.gymSessions, "seduta", "sedute")];
  if (last.km > 0) parts.push(`${fmt(Math.round(last.km * 10) / 10)} km di corsa`);
  let goal = "";
  if (hasGoals(f.goals)) {
    const progress = weekProgress(last, f.goals);
    const streak = previousStreak(f.weeks, f.goals);
    goal = progress.reached
      ? ` Obiettivo raggiunto${streak >= 2 ? `: ${streak} settimane di fila` : ""}.`
      : ` Obiettivo: ${progress.items.map(goalText).join(", ")}.`;
  }
  return {
    kind: "weekly_report",
    title: "La tua settimana",
    body: `${parts.join(" e ")}.${goal} Nuova settimana, si riparte.`,
    url: "/dashboard",
    dedupeKey: `weekly:${last.week}`,
  };
}

const RULES = [recovery, streakAtRisk, goalAtRisk, comeback, monthlyReport, weeklyReport];

/** Candidate di oggi, attive nelle preferenze, dalla più importante */
export function scheduledCandidates(facts: UserFacts, prefs: NotificationPrefs): PushMessage[] {
  return RULES.map((rule) => rule(facts)).filter((m): m is PushMessage => m != null && prefs[m.kind]);
}

/** Notifica di una corsa appena arrivata dall'orologio o da Strava */
export function runSyncedMessage(run: { distance: number; movingTime: number; startedAt: Date; day: string; planDay: string | null }): PushMessage {
  const km = run.distance / 1000;
  const pace = km > 0 ? ` a ${formatPace(run.movingTime / km)}/km` : "";
  return {
    kind: "run_synced",
    title: run.planDay ? `Corsa fatta: ${run.planDay}` : "Corsa sincronizzata",
    body: `${km.toFixed(2).replace(/\.?0+$/, "").replace(".", ",")} km${pace}. ${run.planDay ? "Segnata nel piano." : "Guarda i dettagli e i tuoi record."}`,
    url: RUN_HOME,
    dedupeKey: `run:${run.day}`,
  };
}

/** Il Coach ha finito di rispondere mentre l'utente non era più nella chat */
export function coachMessage(input: { threadId: string; proposal: boolean; preview: string; day: string }): PushMessage {
  const preview = input.preview.replace(/[#*_`>]/g, "").replace(/\s+/g, " ").trim();
  return {
    kind: "coach",
    title: input.proposal ? "Il Coach ti ha preparato una proposta" : "Il Coach ti ha risposto",
    body: input.proposal ? "Guarda l'anteprima e decidi tu se applicarla." : preview.length > 140 ? `${preview.slice(0, 137)}…` : preview || "Apri la chat per leggere la risposta.",
    url: `/coach?t=${encodeURIComponent(input.threadId)}`,
    dedupeKey: `coach:${input.threadId}:${input.day}:${input.proposal ? "p" : "r"}`,
  };
}

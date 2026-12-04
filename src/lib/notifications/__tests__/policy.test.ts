import { describe, expect, it } from "@jest/globals";
import type { WeekTotals, WeeklyGoals } from "@/lib/weekly-goal";
import { isAllowedEndpoint } from "../endpoints";
import { DEFAULT_PREFS, parsePrefs, type NotificationPrefs } from "../kinds";
import { coachMessage, previousStreak, runSyncedMessage, scheduledCandidates, type UserFacts } from "../policy";

const goals: WeeklyGoals = { sessions: 4, km: null, runsCount: false };
const week = (w: string, gymSessions: number, km = 0, runs = 0): WeekTotals => ({ week: w, gymSessions, runs, km });
const allOn = Object.fromEntries(Object.keys(DEFAULT_PREFS).map((k) => [k, true])) as NotificationPrefs;

const facts = (over: Partial<UserFacts>): UserFacts => ({
  today: "2026-12-03",
  weekday: 3,
  dayOfMonth: 3,
  goals,
  weeks: [week("2026-11-16", 4), week("2026-11-23", 4), week("2026-11-30", 1)],
  lastMonth: null,
  lastActivityDay: "2026-12-01",
  daysSinceLastActivity: 2,
  recentActivities: 12,
  readiness: null,
  sentRecently: new Set(),
  ...over,
});

const kinds = (f: UserFacts, prefs = allOn) => scheduledCandidates(f, prefs).map((m) => m.kind);

describe("preferenze", () => {
  it("default prudenti e valori salvati che vincono", () => {
    expect(DEFAULT_PREFS.run_synced).toBe(false);
    expect(DEFAULT_PREFS.recovery).toBe(false);
    expect(DEFAULT_PREFS.weekly_report).toBe(true);
    expect(parsePrefs({ run_synced: true, weekly_report: false, bogus: true })).toMatchObject({ run_synced: true, weekly_report: false });
    expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  });
});

describe("notifiche programmate", () => {
  it("in un mercoledì normale non c'è niente", () => {
    expect(kinds(facts({}))).toEqual([]);
  });

  it("giovedì: obiettivo a rischio solo se indietro ma ancora raggiungibile", () => {
    expect(kinds(facts({ weekday: 4 }))).toEqual(["goal_at_risk"]);
    expect(scheduledCandidates(facts({ weekday: 4 }), allOn)[0].body).toBe("Ti mancano 3 sedute in 4 giorni.");
    // Già a metà: nessun avviso
    expect(kinds(facts({ weekday: 4, weeks: [week("2026-11-30", 2)] }))).toEqual([]);
    // Ormai irraggiungibile: nessun avviso
    expect(kinds(facts({ weekday: 4, goals: { ...goals, sessions: 6 }, weeks: [week("2026-11-30", 1)] }))).toEqual([]);
  });

  it("domenica: serie in pericolo solo se basta una seduta", () => {
    const sunday = facts({ weekday: 7, weeks: [week("2026-11-16", 4), week("2026-11-23", 4), week("2026-11-30", 3)] });
    expect(kinds(sunday)).toEqual(["streak_at_risk"]);
    expect(scheduledCandidates(sunday, allOn)[0].title).toBe("2 settimane di fila: non fermarti ora");
    expect(kinds(facts({ weekday: 7, weeks: [week("2026-11-23", 4), week("2026-11-30", 3)] }))).toEqual([]);
    expect(kinds(facts({ weekday: 7 }))).toEqual([]);
  });

  it("lunedì: riepilogo della settimana passata, mai se era vuota", () => {
    const monday = facts({ weekday: 1, weeks: [week("2026-11-16", 4), week("2026-11-23", 4), week("2026-11-30", 0)] });
    const [message] = scheduledCandidates(monday, allOn);
    expect(message.kind).toBe("weekly_report");
    expect(message.body).toContain("Obiettivo raggiunto: 2 settimane di fila");
    expect(message.dedupeKey).toBe("weekly:2026-11-23");
    expect(kinds(facts({ weekday: 1, weeks: [week("2026-11-23", 0), week("2026-11-30", 0)] }))).toEqual([]);
  });

  it("il primo del mese il riepilogo del mese viene prima di quello della settimana", () => {
    const lastMonth = { label: "novembre", key: "2026-11", gymSessions: 14, runs: 3, km: 21.4, records: 2 };
    const first = facts({ weekday: 1, dayOfMonth: 1, lastMonth, weeks: [week("2026-11-23", 4), week("2026-11-30", 0)] });
    expect(kinds(first)).toEqual(["monthly_report", "weekly_report"]);
    expect(scheduledCandidates(first, allOn)[0].body).toBe(
      "14 sedute in palestra, 3 corse (21,4 km), 2 record personali. Guarda i dettagli e confronta con il mese prima."
    );
  });

  it("ripartenza dopo 7-10 giorni, una volta per pausa e solo per chi si allenava", () => {
    const pause = facts({ daysSinceLastActivity: 8, lastActivityDay: "2026-11-25" });
    expect(scheduledCandidates(pause, allOn)[0]).toMatchObject({ kind: "comeback", dedupeKey: "comeback:2026-11-25" });
    expect(kinds(facts({ daysSinceLastActivity: 14 }))).toEqual([]);
    expect(kinds(facts({ daysSinceLastActivity: 8, recentActivities: 1 }))).toEqual([]);
  });

  it("recupero solo con prontezza scarsa e non più di una volta ogni 3 giorni, prima di tutto", () => {
    const tired = facts({ weekday: 4, readiness: { score: 32, tone: "bad" } });
    expect(kinds(tired)).toEqual(["recovery", "goal_at_risk"]);
    expect(kinds(facts({ readiness: { score: 50, tone: "warn" } }))).toEqual([]);
    expect(kinds(facts({ readiness: { score: 32, tone: "bad" }, sentRecently: new Set(["recovery"]) }))).toEqual([]);
  });

  it("rispetta le preferenze", () => {
    expect(kinds(facts({ weekday: 4, readiness: { score: 32, tone: "bad" } }), DEFAULT_PREFS)).toEqual(["goal_at_risk"]);
  });

  it("serie precedente: settimane raggiunte prima di quella in corso", () => {
    expect(previousStreak([week("a", 4), week("b", 2), week("c", 4), week("d", 4), week("e", 0)], goals)).toBe(2);
  });
});

describe("notifiche a evento", () => {
  it("corsa sincronizzata con passo e giorno del piano", () => {
    const message = runSyncedMessage({ distance: 8240, movingTime: 2575, startedAt: new Date(), day: "2026-12-03", planDay: "Lungo" });
    expect(message).toMatchObject({ title: "Corsa fatta: Lungo", body: "8,24 km a 5'13\"/km. Segnata nel piano.", dedupeKey: "run:2026-12-03" });
  });

  it("Coach: anteprima pulita dal markdown", () => {
    const message = coachMessage({ threadId: "t1", proposal: false, preview: "**Ottimo** lavoro:\n\nhai fatto 12 serie", day: "2026-12-03" });
    expect(message.body).toBe("Ottimo lavoro: hai fatto 12 serie");
    expect(message.url).toBe("/coach?t=t1");
  });
});

describe("endpoint push ammessi", () => {
  it("solo i servizi push dei browser in https", () => {
    expect(isAllowedEndpoint("https://fcm.googleapis.com/fcm/send/abc")).toBe(true);
    expect(isAllowedEndpoint("https://web.push.apple.com/QK")).toBe(true);
    expect(isAllowedEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true);
    expect(isAllowedEndpoint("https://wns2-db5p.notify.windows.com/w/?token=x")).toBe(true);
    expect(isAllowedEndpoint("http://fcm.googleapis.com/x")).toBe(false);
    expect(isAllowedEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false);
    expect(isAllowedEndpoint("https://169.254.169.254/latest")).toBe(false);
    expect(isAllowedEndpoint("https://fcm.googleapis.com:8443/x")).toBe(false);
    expect(isAllowedEndpoint("not a url")).toBe(false);
  });
});

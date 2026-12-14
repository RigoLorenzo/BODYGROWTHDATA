import { describe, expect, it } from "@jest/globals";
import { daysToRace, hyroxPhase, isPrepKind, isoWeekday, nextPrepDay, prepGymSessionsPerWeek, prepProgress, prepSchedule } from "../prep";

describe("prepProgress", () => {
  it("parte dalla settimana 1 con il primo giorno", () => {
    expect(prepProgress(0, 36, 3, 12)).toEqual({ nextDayIndex: 0, week: 1, completed: false });
  });

  it("passa di settimana ogni `frequency` giorni", () => {
    expect(prepProgress(2, 36, 3, 12)).toMatchObject({ nextDayIndex: 2, week: 1 });
    expect(prepProgress(3, 36, 3, 12)).toMatchObject({ nextDayIndex: 3, week: 2 });
  });

  it("a giorni finiti è completata e resta all'ultima settimana", () => {
    expect(prepProgress(36, 36, 3, 12)).toEqual({ nextDayIndex: null, week: 12, completed: true });
  });
});

describe("nextPrepDay", () => {
  it("va al giorno dopo quello fatto", () => {
    expect(nextPrepDay(0, 36, 0)).toBe(1);
  });

  it("un giorno fatto in anticipo fa saltare avanti", () => {
    expect(nextPrepDay(3, 36, 5)).toBe(6);
  });

  it("rifare un giorno già fatto non torna indietro", () => {
    expect(nextPrepDay(10, 36, 2)).toBe(10);
  });

  it("un giorno fuori dal piano non cambia nulla", () => {
    expect(nextPrepDay(4, 36, 40)).toBe(4);
  });
});

describe("hyroxPhase", () => {
  it.each([
    [1, "Base", false],
    [4, "Base", true],
    [5, "Costruzione", false],
    [8, "Costruzione", true],
    [9, "Picco", false],
    [12, "Scarico e gara", true],
  ] as [number, string, boolean][])("settimana %i → %s", (week, name, deload) => {
    expect(hyroxPhase(week)).toEqual({ name, deload });
  });
});

describe("daysToRace", () => {
  it("conta i giorni di calendario", () => {
    expect(daysToRace("2027-03-14", "2027-03-01")).toBe(13);
    expect(daysToRace("2027-03-01", "2027-03-01")).toBe(0);
    expect(daysToRace("2027-02-28", "2027-03-01")).toBe(-1);
  });
});

describe("prepGymSessionsPerWeek", () => {
  it("conta solo i giorni con esercizi", () => {
    const days = [{ exercises: [1] }, { exercises: [] }, { exercises: [1, 2] }];
    expect(prepGymSessionsPerWeek(days, 3)).toBe(2);
    expect(prepGymSessionsPerWeek([], 3)).toBe(0);
  });
});

it("riconosce i tipi di preparazione", () => {
  expect(isPrepKind("hyrox")).toBe(true);
  expect(isPrepKind("marathon")).toBe(false);
});

describe("isoWeekday", () => {
  it("lunedì 1, domenica 7", () => {
    expect(isoWeekday("2026-12-14")).toBe(1);
    expect(isoWeekday("2026-12-20")).toBe(7);
  });
});

describe("prepSchedule", () => {
  const weekdays = [2, 4, 7];
  it("H1 il martedì è di oggi", () => {
    expect(prepSchedule(0, 3, weekdays, 2)).toEqual({ status: "today", weekday: 2 });
  });
  it("H1 non fatta martedì, di mercoledì è da recuperare", () => {
    expect(prepSchedule(0, 3, weekdays, 3)).toEqual({ status: "overdue", weekday: 2 });
  });
  it("H3 della settimana 2 è prevista domenica", () => {
    expect(prepSchedule(5, 3, weekdays, 5)).toEqual({ status: "upcoming", weekday: 7 });
  });
  it("senza giorni fissi non c'è programma", () => {
    expect(prepSchedule(0, 3, [], 2)).toEqual({ status: "unscheduled", weekday: null });
  });
});

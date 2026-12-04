import { describe, expect, it } from "@jest/globals";
import { averageDiff, averageOver, periodDays, periodSeries, seriesStep } from "../period";

const NOW = new Date(2026, 11, 4, 9, 0); // 4 dicembre 2026, mattina

describe("giorni del periodo", () => {
  it("mese in corso: fino a oggi, confronto col mese prima allo stesso giorno", () => {
    const { dates, prevDates } = periodDays("month", NOW, NOW, null);
    expect(dates).toEqual(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(prevDates).toEqual(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"]);
  });

  it("mese passato intero, confrontato col precedente intero", () => {
    const { dates, prevDates } = periodDays("month", new Date(2026, 9, 15), NOW, null);
    expect(dates[0]).toBe("2026-10-01");
    expect(dates).toHaveLength(31);
    expect(prevDates).toHaveLength(30);
  });

  it("anno passato: 365 giorni; sempre: dal primo dato, senza confronto", () => {
    expect(periodDays("year", new Date(2025, 5, 1), NOW, null).dates).toHaveLength(365);
    const all = periodDays("all", NOW, NOW, "2026-11-30");
    expect(all.dates).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]);
    expect(all.prevDates).toBeNull();
  });
});

describe("medie", () => {
  const values: Record<string, number> = { "2026-12-01": 80, "2026-12-03": 70 };
  const value = (d: string) => values[d] ?? null;

  it("solo sui giorni con un dato", () => {
    expect(averageOver(["2026-12-01", "2026-12-02", "2026-12-03"], value)).toEqual({ value: 75, days: 2 });
    expect(averageOver(["2026-12-02"], value)).toBeNull();
  });

  it("differenza arrotondata come si mostra", () => {
    expect(averageDiff({ value: 75.4, days: 3 }, { value: 74.6, days: 3 })).toBe(0);
    expect(averageDiff({ value: 75.4, days: 3 }, { value: 73.2, days: 3 })).toBe(2);
    expect(averageDiff({ value: 75, days: 3 }, null)).toBeNull();
  });
});

describe("andamento", () => {
  it("giornaliero fino a 3 mesi, settimanale fino a un anno, poi mensile", () => {
    expect(seriesStep(31)).toBe("day");
    expect(seriesStep(365)).toBe("week");
    expect(seriesStep(800)).toBe("month");
  });

  it("le medie settimanali usano solo i giorni con dati", () => {
    const year = periodDays("year", new Date(2025, 0, 1), NOW, null).dates;
    const points = periodSeries(year, (d) => (d.endsWith("-01") ? null : 7));
    expect(points).toHaveLength(53);
    expect(points.every((p) => p.value === 7 && p.step === "week")).toBe(true);
  });
});

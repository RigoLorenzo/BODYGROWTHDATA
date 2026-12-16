"use client";

import { useMemo } from "react";
import { format as formatDate, parseISO } from "date-fns";
import { it } from "date-fns/locale";
import { PeriodBar, type PeriodSelection } from "@/components/analytics/period-bar";
import { PERIODS_WITH_DAY, PERIOD_OPTIONS_WITH_DAY, usePeriodSelection } from "@/components/analytics/period-picker";
import { Stat } from "@/components/analytics/ui";
import { compareContext, diffTone, type CompareContext } from "@/lib/compare";
import { periodLabel } from "@/lib/insights";
import { averageDiff, averageOver, periodDays, periodSeries, type Average, type PeriodDays } from "@/lib/wellness/period";
import { mainSleeps } from "@/lib/wellness/insights";
import type { WellnessResponse } from "@/lib/wellness/types";
import { TrendLine } from "./charts";
import { dayLabel } from "./queries";

/** Il periodo scelto in Benessere, uguale in tutte le schede (nell'URL come in Fitness) */
export interface WellnessPeriod extends PeriodDays {
  /** Un giorno solo (scelta di base: oggi): i valori del giorno, senza medie */
  daily: boolean;
  /** Il giorno guardato (yyyy-MM-dd): quello scelto, oppure oggi se il periodo è più lungo */
  date: string;
  /** Il giorno guardato è oggi */
  isToday: boolean;
  /** Va a un giorno preciso (es. tocco su una notte o una barra) */
  showDay: (date: string) => void;
  selection: PeriodSelection;
  now: Date;
  /** "dicembre 2026", "2026", "Da sempre" */
  label: string;
  compare: CompareContext | null;
}

/** Primo giorno con dati: fin dove si può tornare indietro */
const firstDate = (data: WellnessResponse) => [data.days[0]?.date, data.sleeps[0]?.date].filter(Boolean).sort()[0] ?? null;

const dayKey = (d: Date) => formatDate(d, "yyyy-MM-dd");

export function useWellnessPeriod(data: WellnessResponse | undefined): WellnessPeriod {
  const now = useMemo(() => new Date(), []);
  // Senza periodo nell'URL si guarda oggi; un giorno passato o un periodo restano scritti
  const selection = usePeriodSelection(now, "day", PERIODS_WITH_DAY);
  const { period, anchor } = selection;
  const first = data ? firstDate(data) : null;
  const days = useMemo(() => periodDays(period, anchor, now, first), [period, anchor, now, first]);
  const daily = period === "day";
  const date = dayKey(daily ? anchor : now);
  return {
    ...days,
    daily,
    date,
    isToday: date === dayKey(now),
    showDay: (day) => selection.select("day", parseISO(day)),
    selection,
    now,
    label: periodLabel(period, anchor),
    compare: compareContext(period, anchor, now),
  };
}

const NIGHTS = {
  noun: "notti registrate",
  short: "notti",
  hint: "Più è acceso, più notti hai registrato.",
  dayHint: "I giorni segnati hanno una notte registrata dall'orologio.",
};

const DAY_ONLY = [{ value: "day", label: "Giorno" }] as const;

/**
 * Filtro del periodo in cima alla pagina; mesi e giorni sono colorati dalle
 * notti registrate. `dayOnly` (Panoramica): solo il giorno, senza scelta del periodo.
 */
export function WellnessPeriodBar({ data, period, dayOnly = false }: { data: WellnessResponse; period: WellnessPeriod; dayOnly?: boolean }) {
  const nights = useMemo(() => mainSleeps(data.sleeps).map((n) => ({ startedAt: parseISO(n.date) })), [data.sleeps]);
  const first = firstDate(data);
  // La Panoramica guarda sempre un giorno: con un mese scelto altrove parte da oggi
  const selection = useMemo<PeriodSelection>(() => {
    if (!dayOnly) return period.selection;
    const { select } = period.selection;
    return {
      period: "day",
      anchor: parseISO(period.date),
      setPeriod: () => undefined,
      setAnchor: (d) => select("day", d),
      select,
    };
  }, [dayOnly, period.selection, period.date]);
  return (
    <PeriodBar
      selection={selection}
      now={period.now}
      first={first ? parseISO(first) : null}
      pickerItems={nights}
      counting={NIGHTS}
      options={dayOnly ? DAY_ONLY : PERIOD_OPTIONS_WITH_DAY}
    />
  );
}

interface AverageStatProps {
  label: string;
  period: WellnessPeriod;
  value: (date: string) => number | null;
  unit?: string;
  digits?: number;
  format?: (v: number) => string;
  /** FC a riposo, stress: scendere è meglio */
  lowerIsBetter?: boolean;
  /** Variazioni senza giudizio (né verde né rosso) */
  neutral?: boolean;
  detail?: React.ReactNode;
}

const writeNumber = (digits: number) => (v: number) => v.toFixed(digits).replace(".", ",");

/** Media del periodo con il confronto col periodo prima */
export function AverageStat({ label, period, value, unit, digits = 0, format, lowerIsBetter, neutral, detail }: AverageStatProps) {
  const current = averageOver(period.dates, value);
  const previous = period.prevDates ? averageOver(period.prevDates, value) : null;
  const write = format ?? writeNumber(digits);
  const diff = period.compare?.early ? null : averageDiff(current, previous, digits);
  const tone = diff != null && previous ? diffTone(previous.value + diff, previous.value, { lowerIsBetter }) : null;
  return (
    <Stat
      label={label}
      value={current ? write(current.value) : "—"}
      unit={current && unit ? unit : undefined}
      compare={diff != null && tone ? { diff, format: write, tone: neutral && tone !== "same" ? "soft" : tone } : null}
      detail={detail ?? (current ? `${current.days} ${current.days === 1 ? "giorno" : "giorni"} con dati` : "nessun dato")}
    />
  );
}

/** Media del periodo (per i testi) */
export const periodAverage = (period: WellnessPeriod, value: (date: string) => number | null): Average | null =>
  averageOver(period.dates, value);

const STEP_HINT = { day: "", week: "Media settimanale", month: "Media mensile" } as const;

/** Andamento nel periodo scelto: giornaliero fino a 3 mesi, poi medie settimanali o mensili */
export function PeriodTrend({
  period,
  value,
  unit,
  tone,
  digits = 0,
  reference,
  referenceLabel,
  format,
}: {
  period: WellnessPeriod;
  value: (date: string) => number | null;
  unit: string;
  tone?: React.ComponentProps<typeof TrendLine>["tone"];
  digits?: number;
  reference?: number | null;
  referenceLabel?: string;
  format?: (v: number) => string;
}) {
  const points = useMemo(() => periodSeries(period.dates, value), [period.dates, value]);
  const step = points[0]?.step ?? "day";
  return (
    <div className="space-y-2">
      <TrendLine
        points={points.map((p) => ({
          key: p.date,
          label: step === "month" ? formatDate(parseISO(p.date), "MMM yyyy", { locale: it }) : step === "week" ? `sett. ${dayLabel(p.date)}` : dayLabel(p.date),
          value: p.value,
        }))}
        unit={unit}
        tone={tone}
        digits={digits}
        reference={reference}
        referenceLabel={referenceLabel}
        format={format}
      />
      {STEP_HINT[step] && <p className="text-[11px] text-muted-foreground">{STEP_HINT[step]}</p>}
    </div>
  );
}

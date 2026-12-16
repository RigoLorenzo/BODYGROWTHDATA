"use client";

import { useMemo } from "react";
import { useActivity } from "@/components/analytics/use-activity";
import { cn } from "@/lib/utils";
import { readinessOn, usualResting, usualValue } from "@/lib/wellness/day";
import { formatMinutes, mainSleeps, sleepScore, type Tone } from "@/lib/wellness/insights";
import { averageOver } from "@/lib/wellness/period";
import type { WellnessResponse } from "@/lib/wellness/types";
import { stressLabel } from "./format";
import { stepsNote, versusUsual } from "./notes";
import { dayLabel, nightsByDate, useDayIndex } from "./queries";
import type { WellnessPeriod } from "./period";
import { DOMAIN, ScoreRing, type Domain, type MetricNote } from "./visuals";

/** Le schede che il riepilogo apre */
export type SummaryTab = "sonno" | "battiti" | "attivita" | "vitali";

interface Fact {
  tab: SummaryTab;
  domain: Domain;
  label: string;
  value: string;
  unit?: string;
  note: MetricNote | null;
}

const NOTE_TONE = { good: "text-success", bad: "text-destructive-strong", neutral: "text-muted-foreground" } as const;
const RING_TONE: Record<Tone, string> = {
  good: "stroke-success",
  neutral: "stroke-foreground",
  warn: "stroke-amber-500",
  bad: "stroke-destructive",
};
const ADVICE: Record<Tone, string> = {
  good: "Via libera a qualità o carichi pesanti",
  neutral: "Allenati come da piano, senza forzare",
  warn: "Meglio tenere bassa l'intensità",
  bad: "Giorno da riposo o attività leggera",
};

const it = (n: number) => Math.round(n).toLocaleString("it-IT");

/** "+3 sul precedente": il colore solo oltre la soglia e se c'è un giudizio */
function versusBefore(
  current: number | null,
  previous: number | null,
  { threshold, lowerIsBetter = false, format = it }: { threshold: number; lowerIsBetter?: boolean; format?: (n: number) => string }
): MetricNote | null {
  if (current == null || previous == null) return null;
  // Come nelle schede: si confrontano i valori già arrotondati
  const diff = Math.round(current) - Math.round(previous);
  if (Math.abs(diff) < threshold / 2) return { text: "come il precedente" };
  const text = `${diff > 0 ? "+" : "−"}${format(Math.abs(diff))} sul precedente`;
  if (Math.abs(diff) < threshold) return { text };
  return { text, tone: diff > 0 !== lowerIsBetter ? "good" : "bad" };
}

/** Un giorno: i valori del giorno contro il tuo solito */
function dayFacts(data: WellnessResponse, index: ReturnType<typeof useDayIndex>, date: string): Fact[] {
  const night = nightsByDate(mainSleeps(data.sleeps)).get(date);
  const day = index.get(date);
  const score = night ? sleepScore(night) : null;
  const usualStress = usualValue(date, (d) => index.get(d)?.stressAvg ?? null);
  return [
    {
      tab: "sonno",
      domain: "sleep",
      label: "Sonno",
      value: night ? formatMinutes(night.asleep) : "—",
      note: score ? { text: `punteggio ${score.score} · ${score.label.toLowerCase()}`, tone: score.score >= 75 ? "good" : score.score < 55 ? "bad" : "neutral" } : null,
    },
    {
      tab: "battiti",
      domain: "heart",
      label: "FC a riposo",
      value: day?.restingHr != null ? String(day.restingHr) : "—",
      unit: day?.restingHr != null ? "bpm" : undefined,
      note: versusUsual(day?.restingHr ?? null, usualResting(data.days, date)),
    },
    {
      tab: "attivita",
      domain: "steps",
      label: "Passi",
      value: day?.steps ? it(day.steps) : "—",
      note: stepsNote(day?.steps ?? null),
    },
    {
      tab: "vitali",
      domain: "stress",
      label: "Stress",
      value: day?.stressAvg != null ? String(day.stressAvg) : "—",
      note:
        day?.stressAvg != null
          ? {
              text: stressLabel(day.stressAvg).toLowerCase(),
              tone: day.stressAvg >= 60 ? "bad" : usualStress != null && day.stressAvg < usualStress - 5 ? "good" : "neutral",
            }
          : null,
    },
  ];
}

/** Un periodo: le medie contro il periodo prima */
function periodFacts(data: WellnessResponse, index: ReturnType<typeof useDayIndex>, period: WellnessPeriod): Fact[] {
  const nights = nightsByDate(mainSleeps(data.sleeps));
  const compare = !!period.prevDates && !period.compare?.early;
  // Periodo appena iniziato: un peggioramento non è ancora un giudizio
  const settle = (note: MetricNote | null) => (period.compare?.settling && note?.tone === "bad" ? { text: note.text } : note);
  const avg = (value: (d: string) => number | null) => {
    const now = averageOver(period.dates, value)?.value ?? null;
    const before = compare && period.prevDates ? (averageOver(period.prevDates, value)?.value ?? null) : null;
    return { now, before };
  };
  const sleep = avg((d) => nights.get(d)?.asleep ?? null);
  const rest = avg((d) => index.get(d)?.restingHr ?? null);
  const steps = avg((d) => index.get(d)?.steps || null);
  const stress = avg((d) => index.get(d)?.stressAvg ?? null);
  return [
    {
      tab: "sonno",
      domain: "sleep",
      label: "Sonno medio",
      value: sleep.now != null ? formatMinutes(Math.round(sleep.now)) : "—",
      note: settle(versusBefore(sleep.now, sleep.before, { threshold: 15, format: (m) => `${Math.round(m)} min` })),
    },
    {
      tab: "battiti",
      domain: "heart",
      label: "FC a riposo",
      value: rest.now != null ? String(Math.round(rest.now)) : "—",
      unit: rest.now != null ? "bpm" : undefined,
      note: settle(versusBefore(rest.now, rest.before, { threshold: 2, lowerIsBetter: true })),
    },
    {
      tab: "attivita",
      domain: "steps",
      label: "Passi al giorno",
      value: steps.now != null ? it(steps.now) : "—",
      note: settle(versusBefore(steps.now, steps.before, { threshold: 1000 })),
    },
    {
      tab: "vitali",
      domain: "stress",
      label: "Stress medio",
      value: stress.now != null ? String(Math.round(stress.now)) : "—",
      note: settle(versusBefore(stress.now, stress.before, { threshold: 5, lowerIsBetter: true })),
    },
  ];
}

function FactCell({ fact, active, onSelect }: { fact: Fact; active: boolean; onSelect: () => void }) {
  const { icon: Icon, tile } = DOMAIN[fact.domain];
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={active ? "page" : undefined}
      className={cn("rounded-2xl p-3 text-left transition active:scale-[0.98]", active ? "bg-muted" : "active:bg-muted/60")}
    >
      <span className="flex items-center gap-1.5">
        <span className={cn("flex h-5 w-5 items-center justify-center rounded-md", tile)}>
          <Icon className="h-3 w-3" aria-hidden />
        </span>
        <span className="truncate text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{fact.label}</span>
      </span>
      <span className="mt-2 flex items-baseline gap-1 font-display text-[28px] font-bold leading-none tabular-nums">
        {fact.value}
        {fact.unit && <span className="font-sans text-xs font-medium text-muted-foreground">{fact.unit}</span>}
      </span>
      <span className={cn("mt-1 block min-h-4 text-xs leading-tight", NOTE_TONE[fact.note?.tone ?? "neutral"])}>{fact.note?.text ?? ""}</span>
    </button>
  );
}

/** La prontezza del giorno in una riga: anello, punteggio e cosa fare */
function ReadinessLine({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const { data: activity = [] } = useActivity();
  const ready = useMemo(
    () => readinessOn(data.sleeps, data.days, activity, period.date, period.now),
    [data, activity, period.date, period.now]
  );
  if (!ready) return null;
  return (
    <div className="flex items-center gap-3 border-b border-border/60 px-1 pb-3">
      <ScoreRing value={ready.score} size={44} stroke={5} strokeClass={RING_TONE[ready.tone]} trackClass="stroke-muted" label={`Prontezza ${ready.score}`}>
        <span className="font-display text-base font-bold leading-none tabular-nums">{ready.score}</span>
      </ScoreRing>
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          {period.isToday ? "Prontezza di oggi" : `Prontezza · ${dayLabel(period.date)}`}
        </p>
        <p className="text-sm font-semibold leading-snug">{ready.label}</p>
        {period.isToday && <p className="text-xs leading-snug text-muted-foreground">{ADVICE[ready.tone]}</p>}
      </div>
    </div>
  );
}

/**
 * In cima a ogni scheda: il fattore che conta di più per ogni area, nel
 * giorno o nel periodo scelto. Toccandone uno si apre la sua scheda.
 */
export function WellnessSummary({
  data,
  period,
  tab,
  onSelect,
}: {
  data: WellnessResponse;
  period: WellnessPeriod;
  tab: SummaryTab;
  onSelect: (tab: SummaryTab) => void;
}) {
  const index = useDayIndex(data.days);
  const facts = useMemo(
    () => (period.daily ? dayFacts(data, index, period.date) : periodFacts(data, index, period)),
    [data, index, period]
  );
  return (
    <section aria-label="In breve" className="rounded-3xl border border-border/60 bg-card p-2 pt-3">
      {period.daily ? (
        <ReadinessLine data={data} period={period} />
      ) : (
        <p className="border-b border-border/60 px-2 pb-3 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
          Medie · {period.label}
        </p>
      )}
      <div className="mt-1 grid grid-cols-2 gap-1">
        {facts.map((f) => (
          <FactCell key={f.tab} fact={f} active={f.tab === tab} onSelect={() => onSelect(f.tab)} />
        ))}
      </div>
    </section>
  );
}

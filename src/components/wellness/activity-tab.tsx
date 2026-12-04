"use client";

import { useCallback, useMemo } from "react";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { formatKm } from "@/lib/run/format";
import { STEPS_GOAL, lastDays, stepsSummary } from "@/lib/wellness/insights";
import type { WellnessResponse } from "@/lib/wellness/types";
import { DayBars } from "./charts";
import { dayLabel, useDayIndex } from "./queries";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";

const steps = (n: number) => Math.round(n).toLocaleString("it-IT");
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function ActivityTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const index = useDayIndex(data.days);
  const summary = useMemo(() => stepsSummary(data.days), [data.days]);
  const stepsOf = useCallback((d: string) => index.get(d)?.steps || null, [index]);
  const inPeriod = useMemo(() => period.dates.map((d) => ({ date: d, day: index.get(d) })), [index, period.dates]);

  if (!data.days.some((d) => (d.steps ?? 0) > 0)) return <EmptyState>Nessun passo registrato ancora.</EmptyState>;

  const today = index.get(lastDays(1)[0]);
  const withSteps = inPeriod.filter((d) => (d.day?.steps ?? 0) > 0);
  const best = withSteps.reduce<(typeof withSteps)[number] | null>((b, d) => (!b || d.day!.steps! > b.day!.steps! ? d : b), null);
  const goalDays = withSteps.filter((d) => d.day!.steps! >= STEPS_GOAL).length;

  return (
    <div className="space-y-5">
      {period.today && (
        <Section title="Oggi">
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Passi" value={summary.today != null ? steps(summary.today) : "—"} />
            <Stat label="Distanza" value={today?.distance ? formatKm(today.distance) : "—"} unit={today?.distance ? "km" : undefined} />
            <Stat label="Calorie" value={today?.activeCalories ? Math.round(today.activeCalories) : "—"} unit={today?.activeCalories ? "kcal" : undefined} />
          </div>
          <p className="mb-2 mt-5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Ultimi 7 giorni</p>
          <DayBars
            goal={STEPS_GOAL}
            labelEvery={1}
            bars={lastDays(7).map((date) => {
              const day = index.get(date);
              return {
                key: date,
                label: dayLabel(date),
                value: day?.steps ?? null,
                caption: day?.steps != null ? `${steps(day.steps)} passi` : "nessun dato",
                highlight: (day?.steps ?? 0) >= STEPS_GOAL,
              };
            })}
          />
        </Section>
      )}

      {!period.today && (
        <Section title="Nel periodo" hint={capitalize(period.label)}>
          <div className="mb-4 grid grid-cols-3 gap-3">
            <AverageStat label="Media" period={period} value={stepsOf} format={steps} detail="passi al giorno" />
            <Stat label="Obiettivo" value={goalDays} detail={`giorni su ${withSteps.length}`} />
            <Stat label="Record" value={best ? steps(best.day!.steps!) : "—"} detail={best ? dayLabel(best.date) : undefined} />
          </div>
          {inPeriod.length <= 31 ? (
            <DayBars
              goal={STEPS_GOAL}
              bars={inPeriod.map(({ date, day }) => ({
                key: date,
                label: dayLabel(date),
                value: day?.steps ?? null,
                caption: day?.steps != null ? `${steps(day.steps)} passi` : "nessun dato",
                highlight: (day?.steps ?? 0) >= STEPS_GOAL,
              }))}
            />
          ) : (
            <PeriodTrend period={period} value={stepsOf} unit="passi" tone="ink" reference={STEPS_GOAL} referenceLabel="obiettivo" format={steps} />
          )}
        </Section>
      )}
    </div>
  );
}

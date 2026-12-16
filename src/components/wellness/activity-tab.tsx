"use client";

import { useCallback, useMemo } from "react";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { formatKm } from "@/lib/run/format";
import { daysEnding, usualValue } from "@/lib/wellness/day";
import { STEPS_GOAL } from "@/lib/wellness/insights";
import type { WellnessDayJson, WellnessResponse } from "@/lib/wellness/types";
import { DayBars } from "./charts";
import { dayLabel, useDayIndex } from "./queries";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";
import { stepsNote } from "./notes";
import { DomainIcon, DayFocus } from "./visuals";

const steps = (n: number) => Math.round(n).toLocaleString("it-IT");
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Un giorno: passi verso l'obiettivo, distanza e calorie, e la settimana fino a quel giorno */
function DaySteps({ index, period }: { index: Map<string, WellnessDayJson>; period: WellnessPeriod }) {
  const day = index.get(period.date);
  const usual = usualValue(period.date, (d) => index.get(d)?.steps || null);
  return (
    <DayFocus
      domain="steps"
      title="Passi"
      value={day?.steps ? steps(day.steps) : "—"}
      note={stepsNote(day?.steps ?? null)}
      stats={[
        { label: "Distanza", value: day?.distance ? formatKm(day.distance) : "—", unit: day?.distance ? "km" : undefined },
        { label: "Calorie", value: day?.activeCalories ? Math.round(day.activeCalories) : "—", unit: day?.activeCalories ? "kcal" : undefined },
        { label: "Il tuo solito", value: usual != null ? steps(usual) : "—", detail: "media 30 giorni" },
      ]}
    >
      <p className="mb-2 mt-5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">La settimana</p>
      <DayBars
        goal={STEPS_GOAL}
        labelEvery={1}
        barClassName="bg-brand/45"
        highlightClassName="bg-brand"
        bars={daysEnding(period.date, 7).map((date) => {
          const d = index.get(date);
          return {
            key: date,
            label: dayLabel(date),
            value: d?.steps ?? null,
            caption: d?.steps != null ? `${steps(d.steps)} passi` : "nessun dato",
            highlight: (d?.steps ?? 0) >= STEPS_GOAL,
          };
        })}
      />
    </DayFocus>
  );
}

export function ActivityTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const index = useDayIndex(data.days);
  const stepsOf = useCallback((d: string) => index.get(d)?.steps || null, [index]);
  const inPeriod = useMemo(() => period.dates.map((d) => ({ date: d, day: index.get(d) })), [index, period.dates]);

  if (!data.days.some((d) => (d.steps ?? 0) > 0)) return <EmptyState>Nessun passo registrato ancora.</EmptyState>;

  const withSteps = inPeriod.filter((d) => (d.day?.steps ?? 0) > 0);
  const best = withSteps.reduce<(typeof withSteps)[number] | null>((b, d) => (!b || d.day!.steps! > b.day!.steps! ? d : b), null);
  const goalDays = withSteps.filter((d) => d.day!.steps! >= STEPS_GOAL).length;

  return (
    <div className="space-y-5">
      {period.daily && <DaySteps index={index} period={period} />}

      {!period.daily && (
        <Section icon={<DomainIcon domain="steps" />} title="Nel periodo" hint={capitalize(period.label)}>
          <div className="mb-4 grid grid-cols-3 gap-3">
            <AverageStat label="Media" period={period} value={stepsOf} format={steps} detail="passi al giorno" />
            <Stat label="Obiettivo" value={goalDays} detail={`giorni su ${withSteps.length}`} />
            <Stat label="Record" value={best ? steps(best.day!.steps!) : "—"} detail={best ? dayLabel(best.date) : undefined} />
          </div>
          {inPeriod.length <= 31 ? (
            <DayBars
              goal={STEPS_GOAL}
              barClassName="bg-brand/45"
              highlightClassName="bg-brand"
              onOpen={period.showDay}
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

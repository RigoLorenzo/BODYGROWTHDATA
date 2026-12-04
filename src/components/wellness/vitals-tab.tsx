"use client";

import { useCallback, useMemo } from "react";
import { MONITORING_TIP } from "@/components/devices/labels";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { lastDays } from "@/lib/wellness/insights";
import type { WellnessResponse } from "@/lib/wellness/types";
import { DayBars } from "./charts";
import { stressLabel } from "./format";
import { dayLabel, useDayIndex } from "./queries";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const average = (values: number[]) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);

export function VitalsTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const index = useDayIndex(data.days);
  const tip = MONITORING_TIP[data.source ?? "MI_FITNESS"];
  const month = useMemo(() => period.dates.map((d) => ({ date: d, day: index.get(d) })), [index, period.dates]);
  const spo2Of = useCallback((d: string) => index.get(d)?.spo2Avg ?? null, [index]);
  const stressOf = useCallback((d: string) => index.get(d)?.stressAvg ?? null, [index]);
  const todayDay = index.get(lastDays(1)[0]);
  const stress = month.map((m) => m.day?.stressAvg).filter((v): v is number => v != null);
  const spo2 = month.map((m) => m.day?.spo2Avg).filter((v): v is number => v != null);
  const spo2Mins = month.map((m) => m.day?.spo2Min).filter((v): v is number => v != null);
  const lowSpo2 = spo2Mins.filter((v) => v < 90).length;

  if (!data.days.some((d) => d.stressAvg != null || d.spo2Avg != null)) {
    return (
      <EmptyState>
        Nessun dato di stress o ossigeno. {tip}.
      </EmptyState>
    );
  }
  if (!stress.length && !spo2.length) return <EmptyState>Nessun dato di stress o ossigeno in questo periodo.</EmptyState>;

  // Pochi giorni misurati: quasi sempre il monitoraggio continuo è spento
  const sparse = month.length >= 14 && (stress.length < 7 || spo2.length < 7);

  return (
    <div className="space-y-5">
      {sparse && (
        <p className="rounded-2xl bg-muted/60 p-4 text-xs text-muted-foreground">
          Pochi giorni misurati. {tip}.
        </p>
      )}
      {stress.length > 0 && (
        <Section title="Stress" hint={capitalize(period.label)}>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <Stat label="Oggi" value={todayDay?.stressAvg ?? "—"} detail={todayDay?.stressAvg != null ? stressLabel(todayDay.stressAvg) : undefined} />
            <AverageStat
              label="Media del periodo"
              period={period}
              value={stressOf}
              lowerIsBetter
              detail={stressLabel(average(stress)!)}
            />
          </div>
          {month.length <= 31 ? (
            <DayBars
              barClassName="bg-amber-500/60"
              highlightClassName="bg-amber-500"
              bars={month.map(({ date, day }) => ({
                key: date,
                label: dayLabel(date),
                value: day?.stressAvg ?? null,
                caption: day?.stressAvg != null ? `media ${day.stressAvg}, picco ${day.stressMax ?? "—"}` : "nessun dato",
                highlight: (day?.stressAvg ?? 0) >= 60,
              }))}
            />
          ) : (
            <PeriodTrend period={period} value={stressOf} unit="" tone="amber" />
          )}
        </Section>
      )}

      {spo2.length > 0 && (
        <Section title="Ossigeno nel sangue">
          <div className="mb-4 grid grid-cols-3 gap-3">
            <AverageStat label="Media" period={period} value={spo2Of} unit="%" digits={1} />
            <Stat label="Minimo" value={spo2Mins.length ? Math.min(...spo2Mins) : "—"} unit={spo2Mins.length ? "%" : undefined} />
            <Stat label="Sotto 90%" value={lowSpo2} detail="giorni" />
          </div>
          <PeriodTrend period={period} value={spo2Of} unit="%" tone="sky" digits={1} />
        </Section>
      )}
    </div>
  );
}

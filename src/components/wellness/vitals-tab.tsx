"use client";

import { useCallback, useMemo } from "react";
import { MONITORING_TIP } from "@/components/devices/labels";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { daysEnding, usualValue } from "@/lib/wellness/day";
import type { WellnessDayJson, WellnessResponse } from "@/lib/wellness/types";
import { DayBars } from "./charts";
import { stressLabel } from "./format";
import { dayLabel, useDayIndex } from "./queries";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";
import { DomainIcon, DayFocus } from "./visuals";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const average = (values: number[]) => (values.length ? values.reduce((s, v) => s + v, 0) / values.length : null);

const STRESS_BARS = { barClassName: "bg-amber-500/50", highlightClassName: "bg-amber-500" };

/** Un giorno: stress e ossigeno, con la settimana di stress fino a quel giorno */
function DayVitals({ index, period }: { index: Map<string, WellnessDayJson>; period: WellnessPeriod }) {
  const day = index.get(period.date);
  const usual = usualValue(period.date, (d) => index.get(d)?.stressAvg ?? null);
  const spo2Usual = usualValue(period.date, (d) => index.get(d)?.spo2Avg ?? null);
  const stressNote =
    day?.stressAvg != null
      ? { text: `${stressLabel(day.stressAvg)} · scala 0–100`, tone: day.stressAvg >= 60 ? ("bad" as const) : undefined }
      : null;
  return (
    <div className="space-y-4">
      <DayFocus
        domain="stress"
        title="Stress"
        value={day?.stressAvg ?? "—"}
        note={stressNote}
        stats={[
          { label: "Picco", value: day?.stressMax ?? "—", detail: "il momento più teso" },
          { label: "Il tuo solito", value: usual != null ? Math.round(usual) : "—", detail: "media 30 giorni" },
        ]}
      >
        <p className="mb-2 mt-5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">La settimana</p>
        <DayBars
          {...STRESS_BARS}
          labelEvery={1}
          bars={daysEnding(period.date, 7).map((date) => {
            const d = index.get(date);
            return {
              key: date,
              label: dayLabel(date),
              value: d?.stressAvg ?? null,
              caption: d?.stressAvg != null ? `media ${d.stressAvg}, picco ${d.stressMax ?? "—"}` : "nessun dato",
              highlight: (d?.stressAvg ?? 0) >= 60,
            };
          })}
        />
      </DayFocus>

      <DayFocus
        domain="spo2"
        title="Ossigeno nel sangue"
        value={day?.spo2Avg != null ? Math.round(day.spo2Avg) : "—"}
        unit={day?.spo2Avg != null ? "%" : undefined}
        note={day?.spo2Avg != null ? (day.spo2Avg >= 95 ? { text: "nella norma (95–100%)" } : { text: "sotto il 95%", tone: "bad" }) : null}
        spark={daysEnding(period.date, 14).map((d) => index.get(d)?.spo2Avg ?? null)}
        stats={[
          {
            label: "Minimo",
            value: day?.spo2Min ?? "—",
            unit: day?.spo2Min != null ? "%" : undefined,
            detail: day?.spo2Min != null ? (day.spo2Min < 90 ? "sotto il 90%: da tenere d'occhio" : "nella norma") : undefined,
          },
          { label: "Il tuo solito", value: spo2Usual != null ? Math.round(spo2Usual) : "—", unit: spo2Usual != null ? "%" : undefined, detail: "media 30 giorni" },
        ]}
      />
    </div>
  );
}

export function VitalsTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const index = useDayIndex(data.days);
  const tip = MONITORING_TIP[data.source ?? "MI_FITNESS"];
  const month = useMemo(() => period.dates.map((d) => ({ date: d, day: index.get(d) })), [index, period.dates]);
  const spo2Of = useCallback((d: string) => index.get(d)?.spo2Avg ?? null, [index]);
  const stressOf = useCallback((d: string) => index.get(d)?.stressAvg ?? null, [index]);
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
  if (period.daily) return <DayVitals index={index} period={period} />;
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
        <Section icon={<DomainIcon domain="stress" />} title="Stress" hint={capitalize(period.label)}>
          <div className="mb-4 grid grid-cols-2 gap-3">
            <Stat label="Giorni stressanti" value={month.filter((m) => (m.day?.stressAvg ?? 0) >= 60).length} detail={`media ≥ 60 su ${stress.length}`} />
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
              {...STRESS_BARS}
              onOpen={period.showDay}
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
        <Section icon={<DomainIcon domain="spo2" />} title="Ossigeno nel sangue">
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

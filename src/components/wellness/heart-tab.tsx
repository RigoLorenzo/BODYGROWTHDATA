"use client";

import { useCallback, useMemo } from "react";
import { useActivity } from "@/components/analytics/use-activity";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { daysEnding, usualResting } from "@/lib/wellness/day";
import { mainSleeps, restingTrend, sleepByTraining } from "@/lib/wellness/insights";
import type { WellnessResponse } from "@/lib/wellness/types";
import { nightsByDate, useDayIndex } from "./queries";
import { versusUsual } from "./notes";
import { DomainIcon, DayFocus } from "./visuals";
import { TrainingFormCard } from "./training-form";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";

/** Un giorno: la FC a riposo contro il tuo solito, con il resto della giornata e della notte */
function DayHeart({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const index = useDayIndex(data.days);
  const nights = useMemo(() => nightsByDate(mainSleeps(data.sleeps)), [data.sleeps]);
  const { date } = period;
  const day = index.get(date);
  const night = nights.get(date);
  const usual = usualResting(data.days, date);

  return (
    <DayFocus
      domain="heart"
      title="FC a riposo"
      value={day?.restingHr ?? "—"}
      unit={day?.restingHr != null ? "bpm" : undefined}
      note={versusUsual(day?.restingHr ?? null, usual)}
      spark={daysEnding(date, 14).map((d) => index.get(d)?.restingHr ?? null)}
      stats={[
        { label: "Media", value: day?.avgHr ?? "—", unit: day?.avgHr != null ? "bpm" : undefined, detail: "del giorno" },
        { label: "Massima", value: day?.maxHr ?? "—", unit: day?.maxHr != null ? "bpm" : undefined, detail: day?.minHr != null ? `minima ${day.minHr}` : undefined },
        { label: "Nel sonno", value: night?.avgHr ?? "—", unit: night?.avgHr != null ? "bpm" : undefined, detail: "media notte" },
      ]}
    >
      {usual != null && (
        <p className="mt-4 text-xs text-muted-foreground">
          Il tuo solito a riposo: {Math.round(usual)} bpm (mediana del mese prima). Più basso del solito di solito vuol dire
          recupero buono; più alto di 5 o più, stanchezza, stress o un malanno in arrivo.
        </p>
      )}
    </DayFocus>
  );
}

export function HeartTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const { data: activity = [] } = useActivity();
  const index = useDayIndex(data.days);

  const trend = useMemo(() => restingTrend(data.days), [data.days]);
  const nights = useMemo(() => new Map(mainSleeps(data.sleeps).map((n) => [n.date, n])), [data.sleeps]);
  const restingOf = useCallback((d: string) => index.get(d)?.restingHr ?? null, [index]);
  const dailyAvgOf = useCallback((d: string) => index.get(d)?.avgHr ?? null, [index]);
  const sleepHrOf = useCallback((d: string) => nights.get(d)?.avgHr ?? null, [nights]);
  const recovery = useMemo(
    () => sleepByTraining(data.sleeps, activity, data.days).filter((g) => g.restingHr != null && g.nights >= 2),
    [data, activity]
  );
  const rest = recovery.find((g) => g.key === "rest");

  if (!data.days.some((d) => d.restingHr != null || d.avgHr != null)) {
    return <EmptyState>Nessun battito registrato ancora: tieni l&apos;orologio al polso con il monitoraggio continuo attivo.</EmptyState>;
  }

  return (
    <div className="space-y-5">
      {period.daily ? (
        <DayHeart data={data} period={period} />
      ) : (
      <>
        <Section icon={<DomainIcon domain="heart" />} title="FC a riposo">
          <div className="grid grid-cols-2 gap-3">
            <AverageStat label="Media del periodo" period={period} value={restingOf} unit="bpm" lowerIsBetter />
            <Stat label="Il tuo solito" value={trend.baseline != null ? Math.round(trend.baseline) : "—"} unit={trend.baseline != null ? "bpm" : undefined} detail="ultimi 30 giorni" />
          </div>
          {period.compare && !period.compare.early && <p className="mt-3 text-xs text-muted-foreground">Variazioni {period.compare.against}</p>}
          <div className="mt-4">
            <PeriodTrend period={period} value={restingOf} unit="bpm" reference={trend.baseline} />
          </div>
        </Section>

        {data.days.some((d) => d.avgHr != null) && (
          <Section icon={<DomainIcon domain="heart" />} title="FC media del giorno">
            <div className="mb-4">
              <AverageStat label="Media del periodo" period={period} value={dailyAvgOf} unit="bpm" neutral />
            </div>
            <PeriodTrend period={period} value={dailyAvgOf} unit="bpm" />
          </Section>
        )}

        {[...nights.values()].some((n) => n.avgHr != null) && (
          <Section icon={<DomainIcon domain="sleep" />} title="FC durante il sonno">
            <div className="mb-4">
              <AverageStat label="Media del periodo" period={period} value={sleepHrOf} unit="bpm" lowerIsBetter />
            </div>
            <PeriodTrend period={period} value={sleepHrOf} unit="bpm" tone="indigo" />
          </Section>
        )}

      </>
      )}

      {rest && recovery.length > 1 && (
        <Section icon={<DomainIcon domain="heart" />} title="FC a riposo dopo l'allenamento">
          <ul className="space-y-2.5">
            {recovery.map((g) => {
              const diff = g.key === "rest" ? null : g.restingHr! - rest.restingHr!;
              return (
                <li key={g.key} className="flex items-center justify-between text-sm">
                  <span>
                    {g.label} <span className="text-xs text-muted-foreground">· {g.nights} notti</span>
                  </span>
                  <span className="tabular-nums">
                    <span className="font-semibold">{Math.round(g.restingHr!)} bpm</span>
                    {diff != null && Math.abs(diff) >= 1 && (
                      <span className="ml-1.5 text-xs text-muted-foreground">
                        {diff > 0 ? "+" : "−"}
                        {Math.round(Math.abs(diff))}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </Section>
      )}

      {/* La forma di corsa è di oggi: nei giorni passati confonderebbe */}
      {period.isToday && <TrainingFormCard />}
    </div>
  );
}
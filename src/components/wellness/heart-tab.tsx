"use client";

import { useCallback, useMemo } from "react";
import { format, parseISO } from "date-fns";
import { it } from "date-fns/locale";
import { useActivity } from "@/components/analytics/use-activity";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { lastDays, mainSleeps, restingTrend, sleepByTraining } from "@/lib/wellness/insights";
import type { WellnessResponse } from "@/lib/wellness/types";
import { useDayIndex } from "./queries";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";

/** "Oggi": i battiti di oggi e di stanotte, confrontati con il tuo solito */
function TodayHeart({
  restingToday,
  baseline,
  dailyAvg,
  lastNightHr,
}: {
  restingToday: number | null;
  baseline: number | null;
  dailyAvg: number | null;
  lastNightHr: { value: number | null; detail: string } | null;
}) {
  const diff = restingToday != null && baseline != null ? Math.round(restingToday - baseline) : null;
  return (
    <Section title="Oggi">
      <div className="grid grid-cols-3 gap-3">
        <Stat
          label="A riposo"
          value={restingToday ?? "—"}
          unit={restingToday != null ? "bpm" : undefined}
          detail={diff == null ? undefined : diff === 0 ? "come al solito" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)} sul solito`}
        />
        <Stat label="Media del giorno" value={dailyAvg ?? "—"} unit={dailyAvg != null ? "bpm" : undefined} />
        <Stat
          label="Nel sonno"
          value={lastNightHr?.value ?? "—"}
          unit={lastNightHr?.value != null ? "bpm" : undefined}
          detail={lastNightHr?.detail}
        />
      </div>
      {baseline != null && (
        <p className="mt-3 text-xs text-muted-foreground">
          Il tuo solito a riposo: {Math.round(baseline)} bpm (mediana dell&apos;ultimo mese). Scegli un periodo per vedere l&apos;andamento.
        </p>
      )}
    </Section>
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

  const todayKey = lastDays(1)[0];
  // Solo il sonno di stanotte è "di oggi": se l'orologio non l'ha ancora
  // sincronizzato, mostra l'ultimo con la sua data invece di spacciarlo per attuale
  const latestNight = [...nights.values()].at(-1);
  const lastNightHr = latestNight
    ? {
        value: latestNight.avgHr ?? null,
        detail: latestNight.date === todayKey ? "stanotte" : `notte del ${format(parseISO(latestNight.date), "d MMM", { locale: it })}`,
      }
    : null;

  if (!data.days.some((d) => d.restingHr != null || d.avgHr != null)) {
    return <EmptyState>Nessun battito registrato ancora: tieni l&apos;orologio al polso con il monitoraggio continuo attivo.</EmptyState>;
  }

  return (
    <div className="space-y-5">
      {period.today ? (
        <TodayHeart restingToday={trend.latest} baseline={trend.baseline} dailyAvg={dailyAvgOf(todayKey)} lastNightHr={lastNightHr} />
      ) : (
      <>
        <Section title="FC a riposo">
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
          <Section title="FC media del giorno">
            <div className="mb-4">
              <AverageStat label="Media del periodo" period={period} value={dailyAvgOf} unit="bpm" neutral />
            </div>
            <PeriodTrend period={period} value={dailyAvgOf} unit="bpm" />
          </Section>
        )}

        {[...nights.values()].some((n) => n.avgHr != null) && (
          <Section title="FC durante il sonno">
            <div className="mb-4">
              <AverageStat label="Media del periodo" period={period} value={sleepHrOf} unit="bpm" lowerIsBetter />
            </div>
            <PeriodTrend period={period} value={sleepHrOf} unit="bpm" tone="indigo" />
          </Section>
        )}

      </>
      )}

      {rest && recovery.length > 1 && (
        <Section title="FC a riposo dopo l'allenamento">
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
    </div>
  );
}

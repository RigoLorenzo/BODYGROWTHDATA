"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronRight, Gauge } from "lucide-react";
import { DEVICE_APP, type DeviceProvider } from "@/components/devices/labels";
import { useActivity } from "@/components/analytics/use-activity";
import { Section } from "@/components/analytics/ui";
import { cn } from "@/lib/utils";
import { daysEnding, readinessOn, usualResting, usualValue } from "@/lib/wellness/day";
import {
  formatMinutes,
  mainSleeps,
  sleepByTraining,
  sleepScore,
  sleepTrainingFindings,
  type Readiness,
  type Tone,
} from "@/lib/wellness/insights";
import type { SleepJson, WellnessResponse } from "@/lib/wellness/types";
import { StageBar, StageLegend } from "./charts";
import { TrainingFormCard } from "./training-form";
import { FindingList } from "./finding-list";
import { ScoreHero } from "./score-hero";
import { stressLabel } from "./format";
import { dayLabel, nightsByDate, timeLabel, useDayIndex } from "./queries";
import type { WellnessPeriod } from "./period";
import { DomainIcon, MetricCard, ScoreRing } from "./visuals";
import { stepsNote, versusUsual } from "./notes";

const MISSING: Record<Readiness["missing"][number], string> = { sleep: "il sonno della notte", heart: "la FC a riposo del giorno" };

/** Cosa fare con quel punteggio, in una riga */
const ADVICE: Record<Tone, string> = {
  good: "Buon giorno per qualità, ripetute o carichi pesanti.",
  neutral: "Allenati come da piano, senza forzare.",
  warn: "Tieni bassa l'intensità o accorcia la seduta.",
  bad: "Riposo o attività leggera: oggi si recupera.",
};

/** Il link a una scheda resta sullo stesso giorno */
function useTabHref(period: WellnessPeriod) {
  const params = useSearchParams();
  return (tab: string) => {
    const query = new URLSearchParams(params);
    query.set("tab", tab);
    query.delete("periodo");
    if (period.isToday) query.delete("del");
    else query.set("del", period.date);
    return `/wellness?${query}`;
  };
}

/** Senza sonno né FC a riposo il punteggio non si calcola */
function ReadinessPending({ isToday, lastDate, source }: { isToday: boolean; lastDate: string | null; source: DeviceProvider | null }) {
  return (
    <section className="rounded-3xl border border-dashed border-border p-5">
      <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
        <Gauge className="h-4 w-4" aria-hidden /> Prontezza
      </div>
      {isToday ? (
        <>
          <p className="mt-2 text-sm font-medium">In attesa dei dati di stanotte.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {lastDate ? `Ultimi dati: ${dayLabel(lastDate)}. ` : ""}Apri {source ? DEVICE_APP[source] : "l'app dell'orologio"} per sincronizzare.
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Né sonno né FC a riposo registrati per questo giorno.</p>
      )}
    </section>
  );
}

/** La notte del giorno in breve: punteggio, ore dormite e fasi */
function NightCard({ night, href }: { night: SleepJson | null; href: string }) {
  if (!night) {
    return (
      <div className="flex items-center gap-3 rounded-3xl border border-dashed border-border p-4">
        <DomainIcon domain="sleep" />
        <p className="text-sm text-muted-foreground">Nessuna notte registrata per questo giorno.</p>
      </div>
    );
  }
  const score = sleepScore(night);
  return (
    <Link href={href} scroll={false} className="block rounded-3xl border border-border/60 bg-card p-4 transition active:scale-[0.99] active:bg-muted/40">
      <div className="flex items-center gap-2">
        <DomainIcon domain="sleep" />
        <span className="flex-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">La notte</span>
        <span className="text-xs tabular-nums text-muted-foreground">
          {timeLabel(night.startAt)} → {timeLabel(night.endAt)}
        </span>
        <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />
      </div>
      <div className="mt-3 flex items-center gap-4">
        <ScoreRing value={score.score} size={68} stroke={7} strokeClass="stroke-indigo-500" trackClass="stroke-muted" label={`Punteggio sonno ${score.score}`}>
          <span className="font-display text-2xl font-bold leading-none tabular-nums">{score.score}</span>
        </ScoreRing>
        <div className="min-w-0">
          <p className="font-display text-[32px] font-bold leading-none tabular-nums">{formatMinutes(night.asleep)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Sonno {score.label.toLowerCase()}
            {night.avgHr ? ` · FC ${night.avgHr} bpm` : ""}
          </p>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <StageBar
          parts={[
            { stage: "deep", minutes: night.deep },
            { stage: "light", minutes: night.light },
            { stage: "rem", minutes: night.rem },
            { stage: "awake", minutes: night.awake },
          ]}
        />
        <StageLegend />
      </div>
    </Link>
  );
}

export function OverviewTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const { data: activity = [] } = useActivity();
  const tabHref = useTabHref(period);
  const index = useDayIndex(data.days);
  const { date, isToday } = period;

  const view = useMemo(() => {
    const nights = nightsByDate(mainSleeps(data.sleeps));
    const pick = (key: "restingHr" | "steps" | "stressAvg" | "spo2Avg") => (d: string) => index.get(d)?.[key] ?? null;
    const week = daysEnding(date, 7);
    const lastData = [data.sleeps.at(-1)?.date, data.days.filter((d) => d.restingHr != null).at(-1)?.date].filter(Boolean).sort().at(-1);
    return {
      ready: readinessOn(data.sleeps, data.days, activity, date, period.now),
      night: nights.get(date) ?? null,
      day: index.get(date) ?? null,
      usualRest: usualResting(data.days, date),
      usualStress: usualValue(date, pick("stressAvg")),
      spark: {
        rest: week.map(pick("restingHr")),
        steps: week.map(pick("steps")),
        stress: week.map(pick("stressAvg")),
        spo2: week.map(pick("spo2Avg")),
      },
      lastData: lastData ?? null,
      findings: sleepTrainingFindings(sleepByTraining(data.sleeps, activity, data.days)),
    };
  }, [data, activity, index, date, period.now]);
  const { ready, night, day, spark } = view;
  const missing = ready?.missing.length ? `Senza ${ready.missing.map((m) => MISSING[m]).join(" e ")}.` : undefined;

  return (
    <div className="space-y-4">
      {ready ? (
        <ScoreHero
          icon={Gauge}
          title={isToday ? "Prontezza di oggi" : `Prontezza · ${dayLabel(date)}`}
          value={ready}
          advice={isToday ? ADVICE[ready.tone] : undefined}
          note={missing}
        />
      ) : (
        <ReadinessPending isToday={isToday} lastDate={view.lastData} source={data.source} />
      )}

      <NightCard night={night} href={tabHref("sonno")} />

      <div className="grid grid-cols-2 gap-3">
        <MetricCard
          domain="heart"
          label="FC a riposo"
          value={day?.restingHr ?? "—"}
          unit={day?.restingHr != null ? "bpm" : undefined}
          note={versusUsual(day?.restingHr ?? null, view.usualRest)}
          spark={spark.rest}
          href={tabHref("battiti")}
        />
        <MetricCard
          domain="steps"
          label="Passi"
          value={day?.steps ? day.steps.toLocaleString("it-IT") : "—"}
          note={stepsNote(day?.steps ?? null)}
          spark={spark.steps}
          href={tabHref("attivita")}
        />
        <MetricCard
          domain="stress"
          label="Stress"
          value={day?.stressAvg ?? "—"}
          note={
            day?.stressAvg != null
              ? { text: stressLabel(day.stressAvg), tone: day.stressAvg >= 60 ? "bad" : view.usualStress != null && day.stressAvg < view.usualStress - 5 ? "good" : "neutral" }
              : null
          }
          spark={spark.stress}
          href={tabHref("vitali")}
        />
        <MetricCard
          domain="spo2"
          label="SpO₂"
          value={day?.spo2Avg != null ? Math.round(day.spo2Avg) : "—"}
          unit={day?.spo2Avg != null ? "%" : undefined}
          note={day?.spo2Min != null ? { text: `minimo ${day.spo2Min}%`, tone: day.spo2Min < 90 ? "bad" : "neutral" } : null}
          spark={spark.spo2}
          href={tabHref("vitali")}
        />
      </div>

      {/* La forma di corsa è di oggi: nei giorni passati confonderebbe */}
      {isToday && <TrainingFormCard />}

      {view.findings.length > 0 && (
        <Section icon={<DomainIcon domain="sleep" />} title="Sonno e allenamento" className={cn(!isToday && "mt-2")}>
          <FindingList findings={view.findings.slice(0, 4)} />
        </Section>
      )}
    </div>
  );
}

"use client";

import { useCallback, useMemo } from "react";
import { Moon } from "lucide-react";
import { useActivity } from "@/components/analytics/use-activity";
import { formatDecimal } from "@/components/analytics/format";
import { EmptyState, Section, Stat } from "@/components/analytics/ui";
import { cn } from "@/lib/utils";
import {
  SLEEP_NEED_MIN,
  deepShare,
  sleepEfficiency,
  formatMinutes,
  mainSleeps,
  sleepByTraining,
  sleepRoutine,
  sleepQuality,
  sleepScore,
  sleepTrainingFindings,
  type SleepGroup,
} from "@/lib/wellness/insights";
import type { SleepJson, WellnessResponse } from "@/lib/wellness/types";
import { asOf, upTo } from "@/lib/wellness/day";
import { Hypnogram, NightBars, StageBar, StageLegend } from "./charts";
import { FindingList } from "./finding-list";
import { dayLabel, longDayLabel, nightsByDate, timeLabel } from "./queries";
import { QualityStat } from "./quality-stat";
import { DomainIcon } from "./visuals";
import { AverageStat, PeriodTrend, type WellnessPeriod } from "./period";
import { ScoreHero } from "./score-hero";

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pct = (part: number | null, total: number) => (part != null && total > 0 ? `${Math.round((part / total) * 100)}%` : "—");

function NightDetail({ night }: { night: SleepJson }) {
  const start = new Date(night.startAt).getTime() / 1000;
  const end = new Date(night.endAt).getTime() / 1000;
  return (
    <>
      <div className="grid grid-cols-3 gap-x-3 gap-y-4">
        <Stat label="Dormito" value={formatMinutes(night.asleep)} detail={`${timeLabel(night.startAt)} → ${timeLabel(night.endAt)}`} />
        <QualityStat night={night} />
        <Stat
          label="FC notte"
          value={night.avgHr ?? "—"}
          unit={night.avgHr ? "bpm" : undefined}
          detail={night.minHr ? `min ${night.minHr}${night.maxHr ? ` · max ${night.maxHr}` : ""}` : undefined}
        />
        <Stat
          label="Respiro"
          value={night.respRate != null ? formatDecimal(night.respRate) : "—"}
          unit={night.respRate != null ? "/min" : undefined}
          detail={night.respRate != null ? "atti al minuto" : undefined}
        />
        <Stat label="Risvegli" value={night.awakeCount ?? "—"} detail={night.awake != null ? `${formatMinutes(night.awake)} svegli` : undefined} />
        <Stat label="A letto" value={formatMinutes(inBedMinutes(night))} />
      </div>
      <div className="mt-4">
        {night.stages?.length ? (
          <Hypnogram stages={night.stages} start={start} end={end} />
        ) : (
          <StageBar
            parts={[
              { stage: "deep", minutes: night.deep },
              { stage: "light", minutes: night.light },
              { stage: "rem", minutes: night.rem },
              { stage: "awake", minutes: night.awake },
            ]}
          />
        )}
      </div>
      <dl className="mt-4 grid grid-cols-4 gap-2 text-center">
        {(
          [
            ["Profondo", night.deep],
            ["Leggero", night.light],
            ["REM", night.rem],
            ["Sveglio", night.awake],
          ] as const
        ).map(([label, minutes]) => (
          <div key={label} className="rounded-xl bg-muted/50 px-1 py-2">
            <dt className="text-[11px] uppercase tracking-wider text-muted-foreground">{label}</dt>
            <dd className="text-sm font-semibold tabular-nums">{minutes != null ? formatMinutes(minutes) : "—"}</dd>
            <dd className="text-[11px] text-muted-foreground">{label === "Sveglio" ? "" : pct(minutes, night.asleep)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

const inBedMinutes = (n: SleepJson) => (new Date(n.endAt).getTime() - new Date(n.startAt).getTime()) / 60_000;

/** "7h 32m · punteggio 81 · efficienza 93%" per il dettaglio della barra */
function nightCaption(n: SleepJson) {
  const efficiency = sleepEfficiency(n);
  return [formatMinutes(n.asleep), `punteggio ${sleepScore(n).score}`, efficiency != null && `efficienza ${Math.round(efficiency * 100)}%`]
    .filter(Boolean)
    .join(" · ");
}

function TrainingComparison({ groups }: { groups: SleepGroup[] }) {
  const columns = [
    { label: "Sonno", get: (g: SleepGroup) => (g.asleep != null ? formatMinutes(g.asleep) : "—") },
    { label: "Profondo", get: (g: SleepGroup) => (g.deepPct != null ? `${Math.round(g.deepPct)}%` : "—") },
    { label: "FC notte", get: (g: SleepGroup) => (g.sleepHr != null ? `${Math.round(g.sleepHr)}` : "—") },
  ];
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-muted-foreground">
            <th className="pb-2 font-medium">Giorno prima</th>
            {columns.map((c) => (
              <th key={c.label} className="pb-2 text-right font-medium">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <tr key={g.key} className="border-t border-border/60">
              <td className="py-2.5">
                {g.short}
                <span className="block text-[11px] text-muted-foreground">{g.nights} notti</span>
              </td>
              {columns.map((c) => (
                <td key={c.label} className="py-2.5 text-right tabular-nums">
                  {c.get(g)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Il periodo in un numero: punteggio sonno medio, con le tre cose che lo spiegano */
function PeriodSleepHero({ nights, label }: { nights: SleepJson[]; label: string }) {
  if (!nights.length) {
    return (
      <section className="rounded-3xl bg-foreground p-5 text-background">
        <p className="text-xs font-medium uppercase tracking-wider text-background/70">Punteggio sonno medio · {label}</p>
        <p className="mt-2 text-sm">Nessuna notte registrata in questo periodo.</p>
      </section>
    );
  }
  const avg = (values: number[]) => values.reduce((s, v) => s + v, 0) / values.length;
  const score = Math.round(avg(nights.map((n) => sleepScore(n).score)));
  const [quality, tone] = sleepQuality(score);
  const asleep = avg(nights.map((n) => n.asleep));
  const enough = nights.filter((n) => n.asleep >= 420).length;
  const deepValues = nights.map(deepShare).filter((v): v is number => v != null);
  const deep = deepValues.length ? avg(deepValues) * 100 : null;
  const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));
  return (
    <ScoreHero
      icon={Moon}
      title={`Punteggio sonno medio · ${label}`}
      value={{
        score,
        label: quality,
        tone,
        factors: [
          { key: "duration", label: "Sonno medio", score: clamp((asleep / SLEEP_NEED_MIN) * 100), detail: formatMinutes(asleep) },
          { key: "enough", label: "Notti ≥ 7 ore", score: clamp((enough / nights.length) * 100), detail: `${enough} su ${nights.length}` },
          ...(deep != null ? [{ key: "deep", label: "Profondo medio", score: clamp((deep / 20) * 100), detail: `${Math.round(deep)}%` }] : []),
        ],
      }}
      note={`Media di ${nights.length} ${nights.length === 1 ? "notte" : "notti"} con l'orologio`}
    />
  );
}

export function SleepTab({ data, period }: { data: WellnessResponse; period: WellnessPeriod }) {
  const { data: activity = [] } = useActivity();
  const nights = useMemo(() => mainSleeps(data.sleeps), [data.sleeps]);
  const byDate = useMemo(() => nightsByDate(nights), [nights]);
  const respOf = useCallback((d: string) => byDate.get(d)?.respRate ?? null, [byDate]);
  const asleepOf = useCallback((d: string) => byDate.get(d)?.asleep ?? null, [byDate]);
  // Un giorno: la notte che finisce quel mattino
  const night = byDate.get(period.date) ?? null;

  const scoreOf = useCallback((d: string) => {
    const n = byDate.get(d);
    return n ? sleepScore(n).score : null;
  }, [byDate]);
  const deepOf = useCallback((d: string) => {
    const n = byDate.get(d);
    const share = n ? deepShare(n) : null;
    return share != null ? share * 100 : null;
  }, [byDate]);

  // Barre notte per notte fino a un mese; oltre conta l'andamento
  const bars = useMemo(() => {
    if (period.dates.length > 31) return null;
    return period.dates.map((d) => {
      const n = byDate.get(d);
      const staged = n ? (n.deep ?? 0) + (n.light ?? 0) + (n.rem ?? 0) : 0;
      return {
        key: d,
        label: dayLabel(d),
        deep: n?.deep ?? 0,
        light: n?.light ?? 0,
        rem: n?.rem ?? 0,
        other: n ? Math.max(0, n.asleep - staged) : 0,
        caption: n ? nightCaption(n) : "nessun dato",
      };
    });
  }, [byDate, period.dates]);
  const inPeriod = period.dates.map((d) => byDate.get(d)).filter((n): n is SleepJson => !!n);

  const routine = useMemo(
    () => sleepRoutine(upTo(data.sleeps, period.date), asOf(period.date, period.now)),
    [data.sleeps, period.date, period.now]
  );
  const groups = useMemo(() => sleepByTraining(data.sleeps, activity, data.days), [data, activity]);
  const findings = useMemo(() => sleepTrainingFindings(groups), [groups]);
  const naps = upTo(data.sleeps, period.date).filter((s) => s.isNap).slice(-5).reverse();

  if (!nights.length) return <EmptyState>Nessuna notte registrata: dormi con l&apos;orologio al polso per vedere le fasi del sonno.</EmptyState>;

  if (!period.daily) {
    return (
      <div className="space-y-5">
        <PeriodSleepHero nights={inPeriod} label={period.label} />

        <Section icon={<DomainIcon domain="sleep" />} title="Nel periodo" hint={capitalize(period.label)}>
          <div className="grid grid-cols-2 gap-x-3 gap-y-4">
            <AverageStat label="Punteggio medio" period={period} value={scoreOf} unit="/100" detail={`${inPeriod.length} ${inPeriod.length === 1 ? "notte" : "notti"}`} />
            <AverageStat label="Sonno medio" period={period} value={asleepOf} format={formatMinutes} detail="a notte" />
            <AverageStat label="Profondo" period={period} value={deepOf} unit="%" detail="ideale 15-25%" neutral />
            <Stat label="Notti ≥ 7h" value={inPeriod.filter((n) => n.asleep >= 420).length} detail={`su ${inPeriod.length}`} />
          </div>
          {period.compare && !period.compare.early && <p className="mt-3 text-xs text-muted-foreground">Variazioni {period.compare.against}</p>}
          {bars && (
            <div className="mt-4">
              <NightBars onOpen={period.showDay} nights={bars} target={SLEEP_NEED_MIN} labelEvery={bars.length > 7 ? 5 : 1} />
              <div className="mt-3">
                <StageLegend stages={["deep", "light", "rem"]} />
              </div>
            </div>
          )}
        </Section>

        <Section icon={<DomainIcon domain="sleep" />} title="Punteggio sonno">
          <PeriodTrend period={period} value={scoreOf} unit="/100" tone="indigo" />
        </Section>

        <Section icon={<DomainIcon domain="sleep" />} title="Ore di sonno">
          <PeriodTrend period={period} value={asleepOf} unit="min" tone="indigo" format={formatMinutes} reference={SLEEP_NEED_MIN} referenceLabel="consigliate" />
        </Section>

        {nights.some((n) => n.respRate != null) && (
          <Section icon={<DomainIcon domain="sleep" />} title="Respirazione nel sonno">
            <PeriodTrend period={period} value={respOf} unit="/min" tone="sky" digits={1} />
          </Section>
        )}

      {groups.length > 1 && (
          <Section icon={<DomainIcon domain="sleep" />} title="Sonno e allenamento">
            <TrainingComparison groups={groups} />
            {findings.length > 0 && (
              <div className="mt-4">
                <FindingList findings={findings} />
              </div>
            )}
          </Section>
        )}

      </div>
    );
  }

  const recent = upTo(nights, period.date).slice(-7).reverse();
  const score = night ? sleepScore(night) : null;
  return (
    <div className="space-y-5">
      {night && score ? (
        <ScoreHero
          icon={Moon}
          title={period.isToday ? "Punteggio sonno di stanotte" : `Punteggio sonno · ${dayLabel(night.date)}`}
          value={score}
          note={score.source === "watch" ? "Punteggio dell'orologio, lo stesso della sua app" : "Calcolato dall'app: l'orologio non ha dato un punteggio"}
        />
      ) : (
        <div className="rounded-3xl border border-dashed border-border p-5 text-sm text-muted-foreground">
          Nessuna notte registrata per {period.isToday ? "stanotte" : longDayLabel(period.date)}.
        </div>
      )}

      {night && (
        <Section icon={<DomainIcon domain="sleep" />} title="La notte" hint={longDayLabel(night.date)}>
          <NightDetail night={night} />
          <div className="mt-3">
            <StageLegend />
          </div>
        </Section>
      )}

      {recent.length > 1 && (
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" aria-label="Notti recenti">
          {recent.map((n) => {
            const s = sleepScore(n);
            const active = n.date === period.date;
            return (
              <button
                key={n.date}
                type="button"
                onClick={() => period.showDay(n.date)}
                aria-pressed={active}
                className={cn(
                  "flex min-h-11 shrink-0 flex-col items-start rounded-2xl border px-3 py-2 text-left transition active:scale-95",
                  active ? "border-foreground bg-foreground text-background" : "border-border/60 bg-card"
                )}
              >
                <span className={cn("text-[11px] font-medium uppercase tracking-wider", active ? "text-background/70" : "text-muted-foreground")}>
                  {dayLabel(n.date)}
                </span>
                <span className="font-display text-lg font-bold tabular-nums leading-tight">
                  {s.score} <span className={cn("font-sans text-xs font-medium", active ? "text-background/70" : "text-muted-foreground")}>· {formatMinutes(n.asleep)}</span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      <Section icon={<DomainIcon domain="sleep" />} title="Abitudini" hint="Ultime due settimane">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="A letto" value={routine.bedtime ?? "—"} />
          <Stat label="Sveglia" value={routine.wake ?? "—"} />
          <Stat label="Debito 7 gg" value={formatMinutes(routine.debt)} />
        </div>
        {routine.label && (
          <p className="mt-3 text-sm">
            <span className="font-medium">{routine.label}</span>
            <span className="text-muted-foreground"> · ±{Math.round(routine.variation!)} min</span>
          </p>
        )}
      </Section>

      {naps.length > 0 && (
        <Section icon={<DomainIcon domain="sleep" />} title="Pisolini">
          <ul className="space-y-2 text-sm">
            {naps.map((n) => (
              <li key={n.id} className="flex justify-between">
                <span>
                  {dayLabel(n.date)} · {timeLabel(n.startAt)}
                </span>
                <span className="font-medium tabular-nums">{formatMinutes(n.asleep)}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

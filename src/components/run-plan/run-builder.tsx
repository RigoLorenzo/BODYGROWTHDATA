"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Footprints, Watch } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatPace, RUN_KIND_LABELS, summarizeRunWorkout } from "@/lib/run-workout";
import { BUILDER_KINDS, buildWorkout, defaultPace, defaultState, estimateWorkout, KIND_HINTS, type BuilderKind, type BuilderState } from "@/lib/run/builder";
import { PrimaryAction } from "@/components/ui/primary-action";
import { RunWorkoutCard } from "./run-workout-card";
import { Stepper } from "./stepper";
import { dayLabel, localDateKey, useCreatePlannedRun } from "./queries";

const REP_DISTANCES = [200, 400, 800, 1000, 1600, 2000];
const km = (meters: number) => `${(meters / 1000).toFixed(1).replace(".", ",")} km`;
const minutes = (seconds: number) => `${Math.round(seconds / 60)} min`;
const clock = (seconds: number) => (seconds >= 60 ? `${Math.floor(seconds / 60)}'${seconds % 60 ? String(seconds % 60).padStart(2, "0") : ""}` : `${seconds}"`);

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Segmented<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-xl bg-muted p-1" role="radiogroup">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="radio"
          aria-checked={value === key}
          onClick={() => onChange(key)}
          className={cn("h-10 flex-1 rounded-lg text-sm font-medium", value === key ? "bg-background shadow-sm" : "text-muted-foreground")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Nuovo allenamento di corsa in tre scelte: tipo, quanto e a che passo,
 * quando. Il resto (riscaldamento, recuperi) lo mette l'app.
 */
export function RunBuilder({ easyPace }: { easyPace: number }) {
  const router = useRouter();
  const create = useCreatePlannedRun();
  const [state, setState] = useState<BuilderState>(() => defaultState("EASY", easyPace));
  const [date, setDate] = useState(localDateKey());
  const workout = useMemo(() => buildWorkout(state), [state]);
  const estimate = estimateWorkout(workout, easyPace);
  const update = (patch: Partial<BuilderState>) => setState((s) => ({ ...s, ...patch }));
  const continuous = state.kind === "EASY" || state.kind === "LONG" || state.kind === "RECOVERY" || state.kind === "TEMPO";
  const dates = [0, 1, 2].map((d) => localDateKey(d));

  const save = () =>
    create.mutate(
      { date, workout },
      {
        onSuccess: (planned) => router.replace(`/run/plan/${planned.id}?invia=1`),
        onError: (e) => toast({ title: "Non salvato", description: e.message, variant: "destructive" }),
      }
    );

  return (
    <div className="space-y-6">
      <Section title="Che corsa">
        <div className="grid grid-cols-2 gap-2">
          {BUILDER_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={state.kind === kind}
              onClick={() => setState(defaultState(kind as BuilderKind, easyPace))}
              className={cn(
                "rounded-2xl p-3 text-left ring-1 transition-colors",
                state.kind === kind ? "bg-foreground text-background ring-foreground" : "bg-card ring-border/60 active:bg-muted"
              )}
            >
              <span className="block text-sm font-semibold">{RUN_KIND_LABELS[kind]}</span>
              <span className={cn("block text-xs", state.kind === kind ? "opacity-70" : "text-muted-foreground")}>{KIND_HINTS[kind]}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title={state.kind === "TEMPO" ? "Tratto a ritmo" : "Quanto"}>
        {continuous && (
          <>
            <Segmented
              value={state.by}
              options={[
                ["distance", "Distanza"],
                ["time", "Tempo"],
              ]}
              onChange={(by) => update({ by })}
            />
            {state.by === "distance" ? (
              <Stepper label="Distanza" value={state.distanceKm} display={km(state.distanceKm * 1000)} step={0.5} min={1} max={42} onChange={(distanceKm) => update({ distanceKm })} />
            ) : (
              <Stepper label="Durata" value={state.durationMin} display={`${state.durationMin}'`} step={5} min={10} max={240} onChange={(durationMin) => update({ durationMin })} />
            )}
          </>
        )}
        {state.kind === "INTERVALS" && (
          <>
            <Stepper label="Ripetute" value={state.reps} display={`${state.reps} ×`} step={1} min={2} max={20} onChange={(reps) => update({ reps })} />
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Distanza di ogni ripetuta">
              {REP_DISTANCES.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={state.repDistanceM === m}
                  onClick={() => update({ repDistanceM: m })}
                  className={cn(
                    "h-10 rounded-full px-4 text-sm font-medium tabular-nums",
                    state.repDistanceM === m ? "bg-foreground text-background" : "bg-muted"
                  )}
                >
                  {m >= 1000 ? `${String(m / 1000).replace(".", ",")} km` : `${m} m`}
                </button>
              ))}
            </div>
            <Stepper label="Recupero" value={state.recoveryS} display={clock(state.recoveryS)} step={15} min={30} max={300} onChange={(recoveryS) => update({ recoveryS })} />
          </>
        )}
        {state.kind === "FARTLEK" && (
          <>
            <Stepper label="Cambi" value={state.reps} display={`${state.reps} ×`} step={1} min={3} max={20} onChange={(reps) => update({ reps })} />
            <Stepper label="Veloce" value={state.fastS} display={clock(state.fastS)} step={15} min={15} max={300} onChange={(fastS) => update({ fastS })} />
            <Stepper label="Lento" value={state.slowS} display={clock(state.slowS)} step={15} min={15} max={300} onChange={(slowS) => update({ slowS })} />
          </>
        )}
      </Section>

      <Section title={state.kind === "INTERVALS" ? "Passo delle ripetute" : state.kind === "FARTLEK" ? "Passo veloce" : "Passo"}>
        <Segmented
          value={state.pace == null ? "free" : "target"}
          options={[
            ["target", "Con obiettivo"],
            ["free", "Libero"],
          ]}
          onChange={(v) => update({ pace: v === "free" ? null : defaultPace(state.kind, easyPace) })}
        />
        {state.pace != null && (
          <Stepper label="Al km" value={state.pace} display={formatPace(state.pace)} step={5} min={150} max={900} onChange={(pace) => update({ pace })} />
        )}
        {!continuous || state.kind === "TEMPO" ? (
          <label className="flex min-h-11 items-center justify-between gap-3 rounded-2xl bg-muted/60 px-4">
            <span className="text-sm text-muted-foreground">Riscaldamento e defaticamento</span>
            <input type="checkbox" className="h-5 w-5 accent-foreground" checked={state.warmup} onChange={(e) => update({ warmup: e.target.checked })} />
          </label>
        ) : null}
      </Section>

      <Section title="Quando">
        <div className="flex gap-2">
          {dates.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={date === key}
              onClick={() => setDate(key)}
              className={cn("h-10 flex-1 rounded-full text-sm font-medium capitalize", date === key ? "bg-foreground text-background" : "bg-muted")}
            >
              {dayLabel(key)}
            </button>
          ))}
          <input
            type="date"
            aria-label="Altra data"
            value={dates.includes(date) ? "" : date}
            min={localDateKey()}
            onChange={(e) => e.target.value && setDate(e.target.value)}
            className="h-10 w-[7.5rem] rounded-full bg-muted px-3 text-base"
          />
        </div>
      </Section>

      <section className="overflow-hidden rounded-3xl bg-card ring-1 ring-border/60">
        <div className="flex items-start gap-3 px-5 pt-4">
          <Footprints className="mt-0.5 h-5 w-5 text-run-strong" aria-hidden />
          <div className="min-w-0">
            <p className="font-semibold">{summarizeRunWorkout(workout)}</p>
            <p className="text-sm text-muted-foreground tabular-nums">
              circa {km(estimate.meters)} · {minutes(estimate.seconds)}
            </p>
          </div>
        </div>
        <RunWorkoutCard run={workout} />
      </section>

      <div className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] -mx-4 bg-background/95 px-4 pb-2 pt-2 backdrop-blur md:bottom-0" data-keyboard-dock>
        <PrimaryAction variant="brand" onClick={save} loading={create.isPending}>
          <Watch className="h-5 w-5" aria-hidden /> Salva e invia all&apos;orologio
        </PrimaryAction>
      </div>
    </div>
  );
}

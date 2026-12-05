"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronRight, CircleDashed, PenLine, Trash2, Watch } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { formatDuration, formatKm, formatPace } from "@/lib/run/format";
import { estimateWorkout } from "@/lib/run/builder";
import { RUN_HOME } from "@/lib/routes";
import { Skeleton } from "@/components/ui/skeleton";
import { PrimaryAction } from "@/components/ui/primary-action";
import { RunWorkoutCard } from "./run-workout-card";
import { SendToWatch } from "./send-to-watch";
import { dayLabel, useDeletePlannedRun, usePlannedRun, type PlannedRunView } from "./queries";

const PACE_LABELS = { faster: "più veloce del previsto", inside: "nel passo previsto", slower: "più lento del previsto" } as const;

export function StatusBadge({ planned }: { planned: PlannedRunView }) {
  const r = planned.result;
  const [label, tone, Icon] = !r
    ? (["Da fare", "bg-muted text-muted-foreground", CircleDashed] as const)
    : r.outcome === "done"
      ? (["Fatto", "bg-success/15 text-success", CheckCircle2] as const)
      : (["Parziale", "bg-amber-500/15 text-amber-700 dark:text-amber-400", CheckCircle2] as const);
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold", tone)}>
      <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
    </span>
  );
}

/** La corsa vera rispetto al previsto */
function Result({ result }: { result: NonNullable<PlannedRunView["result"]> }) {
  return (
    <Link href={`/run/${result.runId}`} className="flex items-center gap-3 rounded-3xl bg-card p-5 ring-1 ring-border/60 active:bg-muted/50">
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Com&apos;è andata</p>
        <p className="mt-1 font-display text-2xl font-bold tabular-nums">
          {formatKm(result.distance)} km · {formatDuration(result.movingTime)}
        </p>
        <p className="text-sm text-muted-foreground">
          {result.paceSecPerKm ? `${formatPace(result.paceSecPerKm)}/km` : ""}
          {result.paceVsTarget ? ` · ${PACE_LABELS[result.paceVsTarget]}` : ""}
          {result.outcome === "partial" ? " · più corta del previsto" : ""}
        </p>
      </div>
      <ChevronRight className="h-5 w-5 text-muted-foreground" aria-hidden />
    </Link>
  );
}

export function PlannedRunDetail({ id, openSend }: { id: string; openSend: boolean }) {
  const router = useRouter();
  const { data: planned, isLoading, isError } = usePlannedRun(id);
  const remove = useDeletePlannedRun();
  const [sending, setSending] = useState(openSend);

  useEffect(() => {
    if (sending && planned) document.getElementById("invia")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [sending, planned]);

  if (isLoading) return <Skeleton className="h-96 rounded-3xl" />;
  if (isError || !planned) return <p className="text-sm text-muted-foreground">Allenamento non trovato.</p>;

  const estimate = estimateWorkout(planned.workout);
  const onDelete = () =>
    remove.mutate(planned.id, {
      onSuccess: () => {
        toast({ title: "Allenamento eliminato" });
        router.replace(RUN_HOME);
      },
    });

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium capitalize text-muted-foreground">{dayLabel(planned.date)}</span>
          <StatusBadge planned={planned} />
        </div>
        <h1 className="mt-1 font-display text-3xl font-bold uppercase leading-tight">{planned.name}</h1>
        <p className="text-sm text-muted-foreground tabular-nums">
          circa {formatKm(estimate.meters)} km · {formatDuration(Math.round(estimate.seconds))}
        </p>
      </div>

      {planned.result && <Result result={planned.result} />}

      <section className="overflow-hidden rounded-3xl bg-card ring-1 ring-border/60">
        <RunWorkoutCard run={planned.workout} />
      </section>

      {!planned.result && (
        <div className="space-y-2">
          {!sending && (
            <PrimaryAction variant="brand" onClick={() => setSending(true)}>
              <Watch className="h-5 w-5" aria-hidden /> Invia all&apos;orologio
            </PrimaryAction>
          )}
          <Link href="/run/new" className="flex h-11 items-center justify-center gap-2 text-sm text-muted-foreground active:text-foreground">
            <PenLine className="h-4 w-4" aria-hidden /> Corsa già fatta? Registrala a mano
          </Link>
        </div>
      )}

      {sending && !planned.result && <SendToWatch id={planned.id} name={planned.name} workout={planned.workout} />}

      <button
        type="button"
        onClick={onDelete}
        disabled={remove.isPending}
        className="flex h-11 w-full items-center justify-center gap-2 text-sm text-red-600 active:opacity-70 dark:text-red-400"
      >
        <Trash2 className="h-4 w-4" aria-hidden /> Elimina allenamento
      </button>
    </div>
  );
}
